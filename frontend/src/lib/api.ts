import type {
  ApprovalItem,
  ApprovalMode,
  Artifact,
  AuthMe,
  AvailableModelsCatalog,
  ChatMessage,
  FileItem,
  HealthSummary,
  HermesParamItem,
  HermesStatus,
  McpServerItem,
  MemoryItem,
  ModelConfig,
  ModelPreset,
  RunEvent,
  RunRecord,
  Session,
  SkillItem,
  TaskItem,
} from '../types/api';

const TOKEN_KEY = 'argiai_auth_token';
const LEGACY_TOKEN_KEY = 'argiai_token';
const LAST_ACCOUNT_KEY = 'argiai_last_account';
let unauthorizedListener: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedListener = fn;
}

export function getToken(): string {
  try {
    return (
      localStorage.getItem(TOKEN_KEY) ||
      sessionStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(LEGACY_TOKEN_KEY) ||
      sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function setToken(token: string, remember = true): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    if (token) {
      const store = remember ? localStorage : sessionStorage;
      store.setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function getSavedAccount(): string {
  try {
    return localStorage.getItem(LAST_ACCOUNT_KEY) || 'owner';
  } catch {
    return 'owner';
  }
}

export function setSavedAccount(account: string): void {
  try {
    if (account) localStorage.setItem(LAST_ACCOUNT_KEY, account);
    else localStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(path, { ...init, headers });
  const text = await resp.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!resp.ok) {
    if (resp.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/me') {
      setToken('');
      unauthorizedListener?.();
    }
    throw new ApiError(data?.message || `请求失败 (${resp.status})`, resp.status, data?.code || 'HTTP_ERROR');
  }
  return data as T;
}

export function downloadFileUrl(path: string): string {
  const tok = getToken();
  const qs = new URLSearchParams({ path });
  if (tok) qs.set('token', tok);
  return `/api/files/download?${qs.toString()}`;
}

export function streamRunEvents(
  runId: string,
  onEvent: (ev: RunEvent) => void,
  onEnd: (status: string) => void,
  onError?: (err: Error) => void,
): () => void {
  const ctrl = new AbortController();
  const token = getToken();
  const headers: Record<string, string> = { Accept: 'text/event-stream' };
  if (token) headers.Authorization = `Bearer ${token}`;

  (async () => {
    try {
      const resp = await fetch(`/api/runs/${encodeURIComponent(runId)}/stream`, {
        headers,
        signal: ctrl.signal,
      });
      if (!resp.ok || !resp.body) {
        throw new Error(`流式连接失败 (HTTP ${resp.status})`);
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          if (!block.trim() || block.startsWith(':')) continue;
          let eventName = '';
          const dataLines: string[] = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (!dataLines.length) continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n'));
            if (eventName === 'end') {
              onEnd(parsed?.status || 'closed');
              return;
            }
            onEvent(parsed as RunEvent);
          } catch {
            // ignore malformed frame
          }
        }
      }
      onEnd('closed');
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return () => ctrl.abort();
}

export const api = {
  // Health & Auth
  health: () => request<HealthSummary>('/health'),
  me: () => request<AuthMe>('/api/auth/me'),
  login: (account: string, password: string, remember = true) =>
    request<{
      token: string;
      token_type?: string;
      jwt?: boolean;
      remember?: boolean;
      subject: string;
      display_name?: string;
      avatar_color?: string;
      expires_at?: number;
      ttl_hours: number;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ account, password, remember }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (old_password: string, new_password: string) =>
    request<{ ok: boolean }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ old_password, new_password }),
    }),
  getProfile: () => request<import('../types/api').UnifiedProfilePayload>('/api/profile'),
  updateProfile: (patch: Partial<import('../types/api').UserProfile>) =>
    request<{ profile: import('../types/api').UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ avatar_url: string; profile: import('../types/api').UserProfile }>('/api/profile/avatar', {
      method: 'POST',
      body: fd,
    });
  },
  toggleBookmark: (route: string, title: string) =>
    request<{ bookmarked: boolean }>('/api/profile/bookmarks/toggle', {
      method: 'POST',
      body: JSON.stringify({ route, title }),
    }),
  removeEnrollment: (route: string) =>
    request<{ enrolled: boolean }>(`/api/profile/enrollments?route=${encodeURIComponent(route)}`, {
      method: 'DELETE',
    }),

  // Sessions & Chat
  listSessions: (q = '') =>
    request<{ items: Session[]; total: number }>(`/api/sessions${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createSession: (title = '新对话', runner?: 'hermes' | 'direct', model_key?: string, approval_mode?: ApprovalMode) =>
    request<Session>('/api/sessions', { method: 'POST', body: JSON.stringify({ title, runner, model_key, approval_mode }) }),
  getSession: (id: string) =>
    request<{
      session: Session;
      messages: ChatMessage[];
      runs: RunRecord[];
      artifacts: Artifact[];
      approvals: ApprovalItem[];
    }>(`/api/sessions/${encodeURIComponent(id)}`),
  updateSession: (id: string, patch: Partial<Pick<Session, 'title' | 'runner' | 'model_key' | 'approval_mode'>>) =>
    request<Session>(`/api/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSession: (id: string) =>
    request<{ deleted: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  sendMessage: (
    sessionId: string,
    prompt: string,
    file_refs: string[] = [],
    runner?: 'hermes' | 'direct',
    model_key?: string,
    approval_mode?: ApprovalMode,
  ) =>
    request<{ run_id: string; status: string; runner: string; model?: string; approval_mode?: ApprovalMode; session_id: string }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/messages`,
      { method: 'POST', body: JSON.stringify({ prompt, file_refs, runner, model_key, approval_mode }) },
    ),
  listAvailableModels: () => request<AvailableModelsCatalog>('/api/models/available'),
  promoteSessionToTask: (sessionId: string, title?: string, run_immediately = false) =>
    request<{ task: TaskItem; run: RunRecord | null }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/promote-task`,
      { method: 'POST', body: JSON.stringify({ title, run_immediately }) },
    ),

  // Tasks & Runs
  listTasks: (status = '', q = '') => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (q) qs.set('q', q);
    const s = qs.toString();
    return request<{ items: TaskItem[]; total: number }>(`/api/tasks${s ? `?${s}` : ''}`);
  },
  createTask: (body: { title: string; description?: string; runner?: 'hermes' | 'direct'; run_immediately?: boolean }) =>
    request<{ task: TaskItem; run: RunRecord | null }>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
  getTask: (id: string) =>
    request<{ task: TaskItem; runs: RunRecord[]; artifacts: Artifact[]; latest_events: RunEvent[] }>(
      `/api/tasks/${encodeURIComponent(id)}`,
    ),
  deleteTask: (id: string) =>
    request<{ deleted: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  runTask: (id: string, prompt?: string, runner?: 'hermes' | 'direct') =>
    request<{ run_id: string; status: string; runner: string }>(`/api/tasks/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: JSON.stringify({ prompt, runner }),
    }),
  getRun: (runId: string) =>
    request<{ run: RunRecord; events: RunEvent[]; artifacts: Artifact[]; approvals: ApprovalItem[] }>(
      `/api/runs/${encodeURIComponent(runId)}`,
    ),
  stopRun: (runId: string) =>
    request<{ stopped: boolean }>(`/api/runs/${encodeURIComponent(runId)}/stop`, { method: 'POST' }),
  exportTaskAudit: (taskId: string) =>
    request<{ task_id: string; count: number; jsonl: string }>(`/api/tasks/${encodeURIComponent(taskId)}/audit`),

  // Approvals (Safety Confirmation Gate)
  listApprovals: (status?: string) =>
    request<{ items: ApprovalItem[]; total: number; pending: number }>(
      `/api/approvals${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),
  decideApproval: (id: string, decision: 'approve' | 'reject', note = '') =>
    request<{ approval: ApprovalItem; hermes_forwarded: boolean }>(
      `/api/approvals/${encodeURIComponent(id)}/decide`,
      { method: 'POST', body: JSON.stringify({ decision, note }) },
    ),

  // Files
  listFiles: (path = '') =>
    request<{ path: string; items: FileItem[]; total: number }>(`/api/files?path=${encodeURIComponent(path)}`),
  listFilesTree: (q = '') =>
    request<{ items: FileItem[]; total: number }>(`/api/files/tree${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  readFile: (path: string) =>
    request<FileItem & { content: string }>(`/api/files/read?path=${encodeURIComponent(path)}`),
  writeFile: (path: string, content: string) =>
    request<{ file: FileItem }>('/api/files/write', { method: 'POST', body: JSON.stringify({ path, content }) }),
  mkdir: (path: string) =>
    request<{ dir: FileItem }>('/api/files/mkdir', { method: 'POST', body: JSON.stringify({ path }) }),
  uploadFile: (file: File, dir = '') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('dir', dir);
    return request<{ file: FileItem }>('/api/files/upload', { method: 'POST', body: fd });
  },
  deleteFile: (path: string) =>
    request<{ deleted: boolean }>(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),
  searchFiles: (q: string) =>
    request<{ items: Array<{ path: string; name: string; score: number; snippet: string }> }>(
      `/api/files/search?q=${encodeURIComponent(q)}`,
    ),

  // Memory
  listMemories: (state = '', q = '') => {
    const qs = new URLSearchParams();
    if (state) qs.set('state', state);
    if (q) qs.set('q', q);
    const s = qs.toString();
    return request<{ items: MemoryItem[]; total: number; scopes: string[] }>(`/api/memory${s ? `?${s}` : ''}`);
  },
  createMemory: (content: string, scope = 'personal', candidate = false) =>
    request<MemoryItem>('/api/memory', { method: 'POST', body: JSON.stringify({ content, scope, candidate }) }),
  updateMemory: (id: string, patch: { content?: string; scope?: string }) =>
    request<MemoryItem>(`/api/memory/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  adoptMemory: (id: string) => request<MemoryItem>(`/api/memory/${encodeURIComponent(id)}/adopt`, { method: 'POST' }),
  revokeMemory: (id: string) => request<MemoryItem>(`/api/memory/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  restoreMemory: (id: string) =>
    request<MemoryItem>(`/api/memory/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
  deleteMemory: (id: string) => request<{ deleted: boolean }>(`/api/memory/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Model & Relay
  getModelConfig: () => request<{ config: ModelConfig; presets: ModelPreset[] }>('/api/models/config'),
  saveModelConfig: (body: {
    provider_id: string;
    base_url: string;
    model: string;
    api_key?: string;
    default_runner?: 'hermes' | 'direct';
    sync_hermes?: boolean;
  }) => request<{ config: ModelConfig; hermes_sync: any }>('/api/models/config', { method: 'PUT', body: JSON.stringify(body) }),
  probeModel: (body: { base_url?: string; model?: string; api_key?: string }) =>
    request<{ ok: boolean; model: string; ms: number; reply?: string; error?: string; base_url: string }>(
      '/api/models/probe',
      { method: 'POST', body: JSON.stringify(body) },
    ),

  // Skills
  listSkills: () => request<{ items: SkillItem[]; total: number; enabled: number }>('/api/skills'),
  getSkillDetail: (name: string) =>
    request<{ name: string; content: string; meta: SkillItem }>(`/api/skills/${encodeURIComponent(name)}`),
  importSkill: (body: { name?: string; url?: string; content?: string }) =>
    request<{ name: string; path: string; hermes_synced?: boolean }>('/api/skills/import', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  toggleSkill: (name: string, enabled: boolean) =>
    request<{ name: string; enabled: boolean; hermes_synced?: boolean }>(`/api/skills/${encodeURIComponent(name)}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  deleteSkill: (name: string) =>
    request<{ removed: boolean }>(`/api/skills/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  // MCP
  listMcpServers: () => request<{ items: McpServerItem[]; total: number }>('/api/mcp/servers'),
  upsertMcpServer: (body: Partial<McpServerItem> & { name: string }) =>
    request<{ name: string; total: number; hermes_sync?: { synced: boolean; count?: number; reason?: string } }>(
      '/api/mcp/servers',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  toggleMcpServer: (name: string, enabled: boolean) =>
    request<{ name: string; enabled: boolean; hermes_sync?: { synced: boolean; count?: number } }>(
      `/api/mcp/servers/${encodeURIComponent(name)}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      },
    ),
  deleteMcpServer: (name: string) =>
    request<{ deleted: boolean; hermes_sync?: { synced: boolean; count?: number } }>(
      `/api/mcp/servers/${encodeURIComponent(name)}`,
      { method: 'DELETE' },
    ),
  testMcpServer: (name: string) =>
    request<{ ok: boolean; server: string; detail: string; tools: Array<{ name: string; description: string }> }>(
      `/api/mcp/servers/${encodeURIComponent(name)}/test`,
      { method: 'POST' },
    ),

  // Hermes Params & Status
  getHermesStatus: () => request<HermesStatus>('/api/hermes/status'),
  getHermesLogs: (lines = 80) => request<{ ok: boolean; text: string }>(`/api/hermes/logs?lines=${lines}`),
  getHermesParams: () =>
    request<{ items: HermesParamItem[]; total: number; available: boolean; config_file_exists: boolean }>('/api/hermes/params'),
  patchHermesParams: (values: Record<string, any>) =>
    request<{ written: any[]; items: HermesParamItem[] }>('/api/hermes/params', {
      method: 'PATCH',
      body: JSON.stringify({ values }),
    }),
};
