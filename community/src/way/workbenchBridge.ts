/**
 * 阿吉社区 ↔ ArgiAI 智能工作台 同源全栈桥接模块
 *
 * 与工作台（/workbench/）共享同一源、同一标准 HS256 JWT（`argiai_auth_token`）与同一套后端用户档案/收藏/会话数据。
 */

import { readUiLang, type UiLang } from "./i18n";
import { navigateToPortalPath } from "../lib/ssoBridge";

const TOKEN_KEY = "argiai_auth_token";
const LEGACY_TOKEN_KEY = "argiai_token";
const LAST_ACCOUNT_KEY = "argiai_last_account";
const COMMUNITY_SESSION_KEY = "argiai_community_session_id";

export function getAuthToken(): string {
  try {
    return (
      window.localStorage.getItem(TOKEN_KEY) ||
      window.sessionStorage.getItem(TOKEN_KEY) ||
      window.localStorage.getItem(LEGACY_TOKEN_KEY) ||
      window.sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
      ""
    );
  } catch {
    return "";
  }
}

export function setAuthToken(token: string, remember = true): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.sessionStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    if (token) {
      const store = remember ? window.localStorage : window.sessionStorage;
      store.setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore
  }
}

export function clearAuthToken(): void {
  setAuthToken("");
}

export function getSavedAccount(): string {
  try {
    return window.localStorage.getItem(LAST_ACCOUNT_KEY) || "";
  } catch {
    return "";
  }
}

export function setSavedAccount(account: string): void {
  try {
    if (account) window.localStorage.setItem(LAST_ACCOUNT_KEY, account);
    else window.localStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // ignore
  }
}

export interface AuthState {
  authenticated: boolean;
  subject: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string;
  roleTitle: string;
  canAccessAdmin?: boolean;
  tenantName?: string;
  creditsBalance?: number;
  billingEnabled?: boolean;
  features?: Record<string, boolean>;
  permissions?: string[];
}

export const EMPTY_AUTH: AuthState = {
  authenticated: false,
  subject: "",
  displayName: "",
  avatarColor: "#7C3AED",
  avatarUrl: "",
  roleTitle: "",
  canAccessAdmin: false,
  tenantName: "",
  features: undefined,
  permissions: [],
};

export interface PublicCmsItem {
  id: string;
  module: string;
  section_route?: string;
  source_route?: string;
  kind: string;
  title: string;
  summary: string;
  body?: string;
  body_format?: string;
  cover_url: string;
  link_url: string;
  tags: string[];
  status_label?: string;
  pinned: boolean;
  sort_order?: number;
  author: string;
  created_at: string;
  updated_at: string;
  cms_edited?: boolean;
  has_body?: boolean;
  orig_title?: string;
  orig_summary?: string;
  orig_body?: string;
  translated_lang?: string;
}

export async function fetchPublicCmsContents(limit = 12): Promise<PublicCmsItem[]> {
  try {
    const resp = await fetch(`/api/community/contents?limit=${limit}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchCmsCatalogSnapshot(): Promise<{
  items: PublicCmsItem[];
  hidden_routes: string[];
}> {
  try {
    const resp = await fetch("/api/community/contents?limit=600&lite=1&include_hidden=1");
    if (!resp.ok) return { items: [], hidden_routes: [] };
    const data = await resp.json();
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      hidden_routes: Array.isArray(data?.hidden_routes) ? data.hidden_routes : [],
    };
  } catch {
    return { items: [], hidden_routes: [] };
  }
}

export async function fetchCmsContentById(id: string, lang?: UiLang): Promise<PublicCmsItem | null> {
  try {
    const l = lang || readUiLang();
    const qs = l !== "zh" ? `?lang=${encodeURIComponent(l)}` : "";
    const resp = await fetch(`/api/community/contents/${encodeURIComponent(id)}${qs}`, {
      headers: { "X-Argi-Lang": l },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as PublicCmsItem;
  } catch {
    return null;
  }
}

export async function fetchCmsContentByRoute(route: string, lang?: UiLang): Promise<PublicCmsItem | null> {
  try {
    const l = lang || readUiLang();
    const qs = l !== "zh" ? `&lang=${encodeURIComponent(l)}` : "";
    const resp = await fetch(`/api/community/contents/by-route?route=${encodeURIComponent(route)}${qs}`, {
      headers: { "X-Argi-Lang": l },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as PublicCmsItem;
  } catch {
    return null;
  }
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Argi-Lang": readUiLang(),
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(path, { ...init, headers });
  if (resp.status === 401) {
    clearAuthToken();
    const err = new Error("登录状态已过期，请重新登录");
    (err as any).status = 401;
    throw err;
  }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || `请求失败 (${resp.status})`);
  }
  return data as T;
}

export async function checkBackendAuth(): Promise<AuthState> {
  const token = getAuthToken();
  if (!token) return EMPTY_AUTH;
  const headers: Record<string, string> = {
    "X-Argi-Lang": readUiLang(),
    Authorization: `Bearer ${token}`,
  };
  try {
    const resp = await fetch("/api/auth/me", { headers });
    if (!resp.ok) {
      if (resp.status === 401 && token) clearAuthToken();
      return EMPTY_AUTH;
    }
    const data = await resp.json();
    if (!data?.authenticated) return EMPTY_AUTH;
    return {
      authenticated: true,
      subject: String(data.subject || "owner"),
      displayName: String(data.display_name || data.subject || "owner"),
      avatarColor: String(data.avatar_color || "#7C3AED"),
      avatarUrl: String(data.avatar_url || ""),
      roleTitle: String(data.role_title || "ArgiAI 成员"),
      canAccessAdmin: Boolean(data.can_access_admin),
      tenantName: String(data.tenant_name || ""),
      creditsBalance: typeof data.credits_balance === "number" ? data.credits_balance : undefined,
      billingEnabled: typeof data.billing_enabled === "boolean" ? data.billing_enabled : true,
      features: data.features && typeof data.features === "object" ? data.features : undefined,
      permissions: Array.isArray(data.permissions) ? data.permissions : [],
    };
  } catch {
    return EMPTY_AUTH;
  }
}

export interface PublicAuthConfig {
  self_register: boolean;
  require_invite_code: boolean;
  phone_sms_login: boolean;
  sms_provider: string;
}

export async function fetchPublicAuthConfig(): Promise<PublicAuthConfig> {
  try {
    const resp = await fetch("/api/auth/public-config");
    if (!resp.ok) {
      return { self_register: false, require_invite_code: true, phone_sms_login: false, sms_provider: "debug" };
    }
    return (await resp.json()) as PublicAuthConfig;
  } catch {
    return { self_register: false, require_invite_code: true, phone_sms_login: false, sms_provider: "debug" };
  }
}

export async function loginBackend(account: string, password: string, remember = true): Promise<AuthState> {
  const acc = account.trim();
  const resp = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account: acc, password, remember }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || "账号或密码不正确");
  }
  setAuthToken(String(data.token || ""), remember);
  setSavedAccount(remember ? acc : "");
  return {
    authenticated: true,
    subject: String(data.subject || acc),
    displayName: String(data.display_name || data.subject || acc),
    avatarColor: String(data.avatar_color || "#7C3AED"),
    avatarUrl: String(data.avatar_url || ""),
    roleTitle: String(data.role_title || "ArgiAI 工作台成员"),
    canAccessAdmin: Boolean(data.can_access_admin),
    tenantName: String(data.tenant_name || ""),
    creditsBalance: typeof data.credits_balance === "number" ? data.credits_balance : undefined,
    billingEnabled: typeof data.billing_enabled === "boolean" ? data.billing_enabled : true,
    features: data.features && typeof data.features === "object" ? data.features : undefined,
    permissions: Array.isArray(data.permissions) ? data.permissions : [],
  };
}

export async function registerBackend(body: {
  username: string;
  password: string;
  display_name?: string;
  phone?: string;
  invite_code?: string;
  remember?: boolean;
}): Promise<AuthState> {
  const remember = body.remember ?? true;
  const resp = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || "注册失败，请检查输入信息");
  }
  setAuthToken(String(data.token || ""), remember);
  setSavedAccount(remember ? String(data.subject || body.username) : "");
  return checkBackendAuth();
}

export async function sendSmsCodeBackend(phone: string, purpose: "login" | "register" = "login"): Promise<{
  ok: boolean;
  expires_in: number;
  provider: string;
  debug_code?: string;
}> {
  const resp = await fetch("/api/auth/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, purpose }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || "短信验证码发送失败");
  }
  return data;
}

export async function loginPhoneBackend(phone: string, code: string, remember = true): Promise<AuthState> {
  const resp = await fetch("/api/auth/login-phone", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, code, remember }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || "手机号登录失败");
  }
  setAuthToken(String(data.token || ""), remember);
  setSavedAccount(remember ? String(data.subject || "") : "");
  return checkBackendAuth();
}

export async function logoutBackend(): Promise<void> {
  const token = getAuthToken();
  if (token) {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore
    }
  }
  clearAuthToken();
}

export async function changeBackendPassword(oldPassword: string, newPassword: string): Promise<void> {
  await apiJson("/api/auth/password", {
    method: "POST",
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  });
}

export interface UnifiedProfileData {
  profile: {
    account: string;
    display_name: string;
    role_title: string;
    bio: string;
    avatar_color: string;
    avatar_url?: string;
    preferences: Record<string, any>;
  };
  stats: {
    sessions: number;
    tasks: number;
    memories: number;
    files: number;
    pending_approvals: number;
    bookmarks: number;
    enrollments: number;
  };
  recent_sessions: Array<{ id: string; title: string; updated_at: string }>;
  recent_tasks: Array<{ id: string; title: string; status: string; updated_at: string }>;
  recent_memories: Array<{ id: string; scope: string; content: string; updated_at: string }>;
  bookmarks: Array<{ route: string; title: string; kind: string; module: string; saved_at: string }>;
  enrollments: Array<{ route: string; title: string; kind: string; note?: string; state: string; created_at: string }>;
}

export async function fetchUnifiedProfile(): Promise<UnifiedProfileData> {
  return apiJson<UnifiedProfileData>("/api/profile");
}

export async function updateUnifiedProfile(patch: {
  display_name?: string;
  role_title?: string;
  bio?: string;
  avatar_color?: string;
  avatar_url?: string;
}): Promise<UnifiedProfileData["profile"]> {
  const res = await apiJson<{ profile: UnifiedProfileData["profile"] }>("/api/profile", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return res.profile;
}

export async function uploadBackendAvatar(file: File): Promise<{ avatar_url: string; profile: UnifiedProfileData["profile"] }> {
  const token = getAuthToken();
  const fd = new FormData();
  fd.append("file", file);
  const headers: Record<string, string> = { "X-Argi-Lang": readUiLang() };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch("/api/profile/avatar", { method: "POST", headers, body: fd });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || `上传头像失败 (${resp.status})`);
  }
  return data;
}

export async function toggleBackendBookmark(item: {
  route: string;
  title: string;
  kind?: string;
  module?: string;
}): Promise<{ bookmarked: boolean; total: number }> {
  return apiJson("/api/profile/bookmarks/toggle", {
    method: "POST",
    body: JSON.stringify({
      route: item.route,
      title: item.title,
      kind: item.kind || "内容",
      module: item.module || "community",
    }),
  });
}

export async function removeBackendEnrollment(route: string): Promise<void> {
  await apiJson(`/api/profile/enrollments?route=${encodeURIComponent(route)}`, {
    method: "DELETE",
  });
}

export function workbenchUrl(opts?: { sessionId?: string; ask?: string; next?: string; tab?: string; channel?: string; refRoute?: string }): string {
  const params = new URLSearchParams();
  if (opts?.sessionId) params.set("session", opts.sessionId);
  if (opts?.ask) params.set("ask", opts.ask);
  if (opts?.refRoute) params.set("ref_route", opts.refRoute);
  if (opts?.next) params.set("next", opts.next);
  if (opts?.tab) params.set("tab", opts.tab);
  if (opts?.channel) params.set("channel", opts.channel);
  const qs = params.toString();
  return qs ? `/workbench/?${qs}` : "/workbench/";
}

export function openWorkbench(opts?: { sessionId?: string; ask?: string; next?: string; tab?: string; channel?: string; refRoute?: string }): void {
  navigateToPortalPath(workbenchUrl(opts), "community", false);
}

export async function saveArticleToPersonalKb(opts: { contentId?: string; sourceRoute?: string }): Promise<{ ok: boolean; item: any; space: any }> {
  return apiJson("/api/kb/save-from-community", {
    method: "POST",
    body: JSON.stringify({ content_id: opts.contentId || "", source_route: opts.sourceRoute || "" }),
  });
}

// ---------------- Phase 2: Live IM & Unified Notifications Bridge ----------------
export async function fetchImChannels(): Promise<any[]> {
  try {
    const res = await apiJson<{ items: any[] }>("/api/im/channels");
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function fetchImBots(): Promise<any[]> {
  try {
    const res = await apiJson<{ items: any[] }>("/api/im/bots");
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function fetchImMessages(channelId: string, limit = 80): Promise<any[]> {
  const res = await apiJson<{ items: any[] }>(`/api/im/channels/${encodeURIComponent(channelId)}/messages?limit=${limit}`);
  return Array.isArray(res?.items) ? res.items : [];
}

export async function sendImChannelMessage(channelId: string, content: string): Promise<{ message: any; user_message?: any; bot_replies: any[] }> {
  return apiJson(`/api/im/channels/${encodeURIComponent(channelId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export interface ImStreamHandlers {
  onUserMessage?: (message: any, targets: any[]) => void;
  onBotStart?: (info: { temp_id: string; bot_id: string; handle: string; name: string; avatar_color: string; role_title: string }) => void;
  onBotDelta?: (info: { temp_id: string; bot_id: string; handle: string; text: string }) => void;
  onBotDone?: (info: { temp_id: string; bot_id: string; handle: string; message: any }) => void;
  onEnd?: (info: { ok: boolean; bot_count: number }) => void;
  onError?: (message: string, unauthorized?: boolean) => void;
}

export function streamImChannelMessage(
  channelId: string,
  content: string,
  handlers: ImStreamHandlers,
): () => void {
  const ctrl = new AbortController();
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  (async () => {
    try {
      const resp = await fetch(`/api/im/channels/${encodeURIComponent(channelId)}/messages/stream`, {
        method: "POST",
        headers,
        body: JSON.stringify({ content, invoke_bots: true }),
        signal: ctrl.signal,
      });
      if (resp.status === 401) {
        clearAuthToken();
        handlers.onError?.("登录状态已过期，请重新登录。", true);
        return;
      }
      if (!resp.ok || !resp.body) {
        const txt = await resp.text().catch(() => "");
        let msg = `发送失败 (HTTP ${resp.status})`;
        try {
          const parsed = JSON.parse(txt);
          if (parsed?.message) msg = parsed.message;
        } catch {
          // ignore
        }
        handlers.onError?.(msg, false);
        return;
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let ended = false;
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
            if (eventName === "user_message") handlers.onUserMessage?.(parsed.message, parsed.targets || []);
            else if (eventName === "bot_start") handlers.onBotStart?.(parsed);
            else if (eventName === "bot_delta") handlers.onBotDelta?.(parsed);
            else if (eventName === "bot_done") handlers.onBotDone?.(parsed);
            else if (eventName === "end") {
              ended = true;
              handlers.onEnd?.({ ok: Boolean(parsed?.ok ?? true), bot_count: Number(parsed?.bot_count || 0) });
              return;
            }
          } catch {
            // ignore
          }
        }
      }
      if (!ended) handlers.onEnd?.({ ok: true, bot_count: 0 });
    } catch (err: any) {
      if (ctrl.signal.aborted) return;
      handlers.onError?.(err?.message || "连接异常，请稍后重试。", false);
    }
  })();

  return () => ctrl.abort();
}

export async function fetchNotifications(): Promise<{ items: any[]; unread: number }> {
  try {
    const res = await apiJson<{ items: any[]; unread: number }>("/api/notifications");
    return { items: Array.isArray(res?.items) ? res.items : [], unread: Number(res?.unread || 0) };
  } catch {
    return { items: [], unread: 0 };
  }
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  await apiJson("/api/notifications/read", {
    method: "POST",
    body: JSON.stringify({ ids: ids || [] }),
  });
}

export async function ensureCommunitySession(forceNew = false): Promise<string> {
  let saved = "";
  if (!forceNew) {
    try {
      saved = window.localStorage.getItem(COMMUNITY_SESSION_KEY) || "";
    } catch {
      saved = "";
    }
  }
  if (saved) {
    try {
      await apiJson(`/api/sessions/${encodeURIComponent(saved)}`);
      return saved;
    } catch (err: any) {
      if (err?.status === 401) throw err;
      try {
        window.localStorage.removeItem(COMMUNITY_SESSION_KEY);
      } catch {
        // ignore
      }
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

export function clearCommunitySession(): void {
  try {
    window.localStorage.removeItem(COMMUNITY_SESSION_KEY);
  } catch {
    // ignore
  }
}

export interface StreamHandlers {
  onDelta: (chunk: string) => void;
  onTool?: (tool: string, phase: string) => void;
  onConfirmation?: (title: string) => void;
  onEnd: (status: string) => void;
  onError: (message: string, unauthorized?: boolean) => void;
}

export async function uploadCommunityFile(
  file: File,
  dir = "uploads",
  saveToKb = false,
): Promise<{ file: { path: string; name: string; size: number; mime?: string }; preview?: { kind?: string; meta_note?: string }; kb_doc?: any }> {
  const token = getAuthToken();
  const fd = new FormData();
  fd.append("file", file);
  fd.append("dir", dir);
  if (saveToKb) fd.append("save_to_kb", "true");
  const headers: Record<string, string> = { "X-Argi-Lang": readUiLang() };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch("/api/files/upload", { method: "POST", headers, body: fd });
  if (resp.status === 401) {
    clearAuthToken();
    const err = new Error("登录状态已过期，请重新登录");
    (err as any).status = 401;
    throw err;
  }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.message || `上传失败 (${resp.status})`);
  return data;
}

export async function startCommunityChat(
  question: string,
  ctxLabel: string,
  currentPath: string,
  handlers: StreamHandlers,
  fileRefs: string[] = [],
): Promise<{ sessionId: string; runId: string; stop: () => void }> {
  let sessionId = await ensureCommunitySession();
  const contextualPrompt = `[用户在阿吉社区「${ctxLabel}」页面（${currentPath}）提问]\n${question}`;
  let sent: { run_id: string };
  try {
    sent = await apiJson<{ run_id: string }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ prompt: contextualPrompt, file_refs: fileRefs, kb_scope: "all", ref_route: currentPath }),
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (err?.status === 401) throw err;
    if (msg.includes("404") || msg.includes("不存在")) {
      clearCommunitySession();
      sessionId = await ensureCommunitySession(true);
      sent = await apiJson<{ run_id: string }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
        method: "POST",
        body: JSON.stringify({ prompt: contextualPrompt, file_refs: fileRefs, kb_scope: "all", ref_route: currentPath }),
      });
    } else {
      throw err;
    }
  }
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
        handlers.onError("登录状态已过期，请重新登录。", true);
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

export type SolutionTicket = {
  id: string;
  status: "pending" | "processing" | "withdrawn" | "completed";
  kind: "consult" | "publish";
  created_at: string;
  updated_at: string;
  reply: string;
};

const solutionEndpoint = "/api/community/solution-requests";

export async function submitSolution(kind: SolutionTicket["kind"], values: Record<string, string>, source: string, consent: boolean) {
  const { contact, name, scene, budget, provider, title, industry, intro, material, models, how } = values;
  const details = kind === "consult"
    ? { name, description: scene, budget, source }
    : { name: provider, title, description: intro, industry, material, models, how };
  const { item } = await apiJson<{ item: SolutionTicket }>(solutionEndpoint, {
    method: "POST",
    body: JSON.stringify({ kind, consent, contact, ...details }),
  });
  if (!item?.id || item.kind !== kind || !["pending", "processing"].includes(item.status)) {
    throw new Error("没有收到有效受理单，请在个人中心核对后重试");
  }
  return item;
}

export async function fetchSolutions(offset: number, signal: AbortSignal) {
  const result = await apiJson<{ items: SolutionTicket[]; has_more: boolean }>(
    solutionEndpoint + "?limit=20&offset=" + offset, { signal, cache: "no-store" },
  );
  if (!Array.isArray(result.items)) throw new Error("无法读取受理记录，请重试");
  return result;
}

export async function withdrawSolution(id: string) {
  const { item } = await apiJson<{ item: SolutionTicket }>(
    solutionEndpoint + "/" + encodeURIComponent(id) + "/withdraw", { method: "POST" },
  );
  if (item?.id !== id || item.status !== "withdrawn") throw new Error("无法确认撤回结果，请刷新核对");
  return item;
}

/* ==================== 社区真实业务闭环（活动报名 / 圈子审核与入群 / 主理人私信 / 社区投稿） ==================== */

export type CommunityEventRegistration = {
  id: string;
  event_route: string;
  event_title: string;
  event_when: string;
  event_where: string;
  fee_kind: "free" | "paid";
  price_text: string;
  amount_fen: number;
  pay_channel: string;
  payment_status: string;
  ticket_code: string;
  attendee_name: string;
  attendee_phone?: string;
  attendee_phone_masked?: string;
  note: string;
  status: "registered" | "checked_in" | "cancelled";
  checked_in_at?: string;
  created_at: string;
  updated_at: string;
};

export type CommunityCircleMembership = {
  id: string;
  circle_slug: string;
  circle_title: string;
  im_group_title: string;
  review_mode: "open" | "review";
  status: "pending" | "member" | "rejected" | "left";
  role: string;
  apply_note: string;
  im_channel_id: string;
  reviewed_by: string;
  review_note: string;
  created_at: string;
  updated_at: string;
};

export type CommunityCircleDm = {
  id: string;
  circle_slug: string;
  sender_role: string;
  content: string;
  created_at: string;
};

export type CommunitySubmissionItem = {
  id: string;
  form_route: string;
  category: string;
  title: string;
  details: Record<string, string>;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  published_cms_id: string;
  review_note: string;
  reviewed_by: string;
  created_at: string;
  updated_at: string;
};

export async function fetchPublicEventCounts(): Promise<Record<string, number>> {
  try {
    const r = await fetch("/api/community/events/counts");
    if (!r.ok) return {};
    const d = await r.json();
    return d?.counts || {};
  } catch {
    return {};
  }
}

export async function registerEventApi(payload: {
  event_route: string;
  event_title: string;
  event_when: string;
  event_where: string;
  fee_kind: "free" | "paid";
  price_text: string;
  pay_channel: "free" | "wechat" | "alipay" | "mock";
  attendee_name: string;
  attendee_phone: string;
  note?: string;
}): Promise<{ item: CommunityEventRegistration; joined_count: number }> {
  return apiJson<{ item: CommunityEventRegistration; joined_count: number }>("/api/community/events/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchMyEventRegistrations(eventRoute = ""): Promise<{
  items: CommunityEventRegistration[];
  total: number;
  joined_count: number | null;
}> {
  const q = eventRoute ? `?event_route=${encodeURIComponent(eventRoute)}` : "";
  return apiJson(`/api/community/events/registrations${q}`, { cache: "no-store" });
}

export async function cancelEventRegistrationApi(regId: string): Promise<{ item: CommunityEventRegistration }> {
  return apiJson(`/api/community/events/registrations/${encodeURIComponent(regId)}/cancel`, { method: "POST" });
}

export async function fetchPublicCircleCounts(): Promise<Record<string, number>> {
  try {
    const r = await fetch("/api/community/circles/counts");
    if (!r.ok) return {};
    const d = await r.json();
    return d?.counts || {};
  } catch {
    return {};
  }
}

export async function fetchMyCirclesApi(): Promise<{ items: CommunityCircleMembership[]; total: number }> {
  return apiJson("/api/community/circles/my", { cache: "no-store" });
}

export async function fetchCircleStatusApi(slug: string): Promise<{
  slug: string;
  state: "none" | "pending" | "member";
  membership: CommunityCircleMembership | null;
  member_count: number;
  im_channel_id: string;
  dms: CommunityCircleDm[];
  dm_free_limit: number;
  dm_remaining: number | null;
}> {
  return apiJson(`/api/community/circles/${encodeURIComponent(slug)}/status`, { cache: "no-store" });
}

export async function joinCircleApi(
  slug: string,
  payload: { circle_title: string; im_group_title: string; review_mode: "open" | "review"; apply_note?: string },
): Promise<{ state: "none" | "pending" | "member"; membership: CommunityCircleMembership; im_channel_id: string; member_count: number }> {
  return apiJson(`/api/community/circles/${encodeURIComponent(slug)}/join`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function leaveCircleApi(slug: string): Promise<{ state: "none"; membership: CommunityCircleMembership }> {
  return apiJson(`/api/community/circles/${encodeURIComponent(slug)}/leave`, { method: "POST" });
}

export async function sendCircleDmApi(
  slug: string,
  content: string,
): Promise<{ item: CommunityCircleDm; items: CommunityCircleDm[]; remaining: number | null }> {
  return apiJson(`/api/community/circles/${encodeURIComponent(slug)}/dms`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export async function createCommunitySubmissionApi(payload: {
  form_route: string;
  title?: string;
  details: Record<string, string>;
  consent: boolean;
}): Promise<{ item: CommunitySubmissionItem }> {
  return apiJson("/api/community/submissions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchMySubmissionsApi(): Promise<{ items: CommunitySubmissionItem[]; total: number }> {
  return apiJson("/api/community/submissions", { cache: "no-store" });
}

export async function withdrawSubmissionApi(subId: string): Promise<{ item: CommunitySubmissionItem }> {
  return apiJson(`/api/community/submissions/${encodeURIComponent(subId)}/withdraw`, { method: "POST" });
}
