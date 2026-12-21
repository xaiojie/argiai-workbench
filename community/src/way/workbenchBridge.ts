/**
 * 阿吉社区 ↔ ArgiAI 智能工作台 同源桥接模块
 *
 * 与工作台（/workbench/）共享同一源与同一套后端 Token（localStorage `argiai_token`）：
 * 1. 自动复用工作台登录态（GET /api/auth/me）
 * 2. 在社区右侧栏实时调用真实后端 SSE 对话（POST /api/sessions/{id}/messages + /api/runs/{id}/stream）
 * 3. 一键携带当前会话或问题上下文无缝跳转到 /workbench/ 继续深度工作
 */

const TOKEN_KEY = "argiai_token";
const COMMUNITY_SESSION_KEY = "argiai_community_session_id";

export function getAuthToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export interface AuthState {
  authenticated: boolean;
  subject: string;
}

export async function checkBackendAuth(): Promise<AuthState> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const resp = await fetch("/api/auth/me", { headers });
    if (!resp.ok) {
      if (resp.status === 401 && token) clearAuthToken();
      return { authenticated: false, subject: "" };
    }
    const data = await resp.json();
    return {
      authenticated: Boolean(data?.authenticated),
      subject: String(data?.subject || ""),
    };
  } catch {
    return { authenticated: false, subject: "" };
  }
}

export function workbenchUrl(opts?: { sessionId?: string; ask?: string; next?: string }): string {
  const params = new URLSearchParams();
  if (opts?.sessionId) params.set("session", opts.sessionId);
  if (opts?.ask) params.set("ask", opts.ask);
  if (opts?.next) params.set("next", opts.next);
  const qs = params.toString();
  return qs ? `/workbench/?${qs}` : "/workbench/";
}

export function openWorkbench(opts?: { sessionId?: string; ask?: string; next?: string }): void {
  window.location.href = workbenchUrl(opts);
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(path, { ...init, headers });
  if (resp.status === 401) {
    clearAuthToken();
    const err = new Error("UNAUTHORIZED");
    (err as any).status = 401;
    throw err;
  }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || `请求失败 (${resp.status})`);
  }
  return data as T;
}

export async function ensureCommunitySession(): Promise<string> {
  let saved = "";
  try {
    saved = window.localStorage.getItem(COMMUNITY_SESSION_KEY) || "";
  } catch {
    saved = "";
  }
  if (saved) {
    try {
      await apiJson(`/api/sessions/${encodeURIComponent(saved)}`);
      return saved;
    } catch (err: any) {
      if (err?.status === 401) throw err;
    }
  }
  const created = await apiJson<{ id: string }>("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ title: "阿吉社区随行助理" }),
  });
  try {
    window.localStorage.setItem(COMMUNITY_SESSION_KEY, created.id);
  } catch {
    // ignore
  }
  return created.id;
}

export interface StreamHandlers {
  onDelta: (chunk: string) => void;
  onTool?: (tool: string, phase: string) => void;
  onConfirmation?: (title: string) => void;
  onEnd: (status: string) => void;
  onError: (message: string, unauthorized?: boolean) => void;
}

export async function startCommunityChat(
  question: string,
  ctxLabel: string,
  currentPath: string,
  handlers: StreamHandlers,
): Promise<{ sessionId: string; runId: string; stop: () => void }> {
  const sessionId = await ensureCommunitySession();
  const contextualPrompt = `[用户在阿吉社区「${ctxLabel}」页面（${currentPath}）提问]\n${question}`;
  const sent = await apiJson<{ run_id: string }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ prompt: contextualPrompt, file_refs: [] }),
  });
  const runId = sent.run_id;
  const ctrl = new AbortController();

  (async () => {
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = { Accept: "text/event-stream" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch(`/api/runs/${encodeURIComponent(runId)}/stream`, {
        headers,
        signal: ctrl.signal,
      });
      if (resp.status === 401) {
        clearAuthToken();
        handlers.onError("登录状态已过期，请重新登录工作台。", true);
        return;
      }
      if (!resp.ok || !resp.body) {
        throw new Error(`流式连接失败 (HTTP ${resp.status})`);
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finished = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() || "";
        for (const block of blocks) {
          if (!block.trim() || block.startsWith(":")) continue;
          let eventName = "";
          const dataLines: string[] = [];
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
          }
          if (!dataLines.length) continue;
          try {
            const parsed = JSON.parse(dataLines.join("\n"));
            if (eventName === "end") {
              finished = true;
              handlers.onEnd(String(parsed?.status || "succeeded"));
              return;
            }
            const t = parsed?.type || eventName;
            const payload = parsed?.payload || {};
            if (t === "delta" && payload.text) {
              handlers.onDelta(String(payload.text));
            } else if (t === "tool" && payload.tool) {
              handlers.onTool?.(String(payload.tool), String(payload.phase || "started"));
            } else if (t === "confirmation") {
              handlers.onConfirmation?.(String(payload.title || "需要安全审批确认"));
            } else if (t === "receipt" && payload.status === "failed" && payload.error) {
              handlers.onDelta(`\n⚠️ ${payload.error}`);
            }
          } catch {
            // ignore malformed frame
          }
        }
      }
      if (!finished) handlers.onEnd("succeeded");
    } catch (err: any) {
      if (ctrl.signal.aborted) {
        handlers.onEnd("stopped");
        return;
      }
      handlers.onError(err?.message || "连接异常，请稍后重试。");
    }
  })();

  const stop = () => {
    ctrl.abort();
    apiJson(`/api/runs/${encodeURIComponent(runId)}/stop`, { method: "POST" }).catch(() => {});
  };

  return { sessionId, runId, stop };
}
