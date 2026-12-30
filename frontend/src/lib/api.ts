import { readUiLang } from './i18n';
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
    const saved = (localStorage.getItem(LAST_ACCOUNT_KEY) || '').trim();
    return saved === 'owner' ? '' : saved;
  } catch {
    return '';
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
  detail?: Record<string, any>;

  constructor(message: string, status: number, code = 'API_ERROR', detail?: Record<string, any>) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  headers.set('X-Argi-Lang', readUiLang());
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
    const publicAuthPaths = [
      '/api/auth/login',
      '/api/auth/me',
      '/api/auth/public-config',
      '/api/auth/register',
      '/api/auth/sms/send',
      '/api/auth/login-phone',
    ];
    if (resp.status === 401 && !publicAuthPaths.includes(path)) {
      setToken('');
      unauthorizedListener?.();
    }
    throw new ApiError(
      data?.message || `请求失败 (${resp.status})`,
      resp.status,
      data?.code || 'HTTP_ERROR',
      data?.detail,
    );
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

export interface ImStreamHandlers {
  onUserMessage?: (message: any, targets: any[]) => void;
  onBotStart?: (info: { temp_id: string; bot_id: string; handle: string; name: string; avatar_color: string; role_title: string }) => void;
  onBotDelta?: (info: { temp_id: string; bot_id: string; handle: string; text: string }) => void;
  onBotDone?: (info: { temp_id: string; bot_id: string; handle: string; message: any }) => void;
  onEnd?: (info: { ok: boolean; bot_count: number }) => void;
  onError?: (err: Error) => void;
}

export function streamImMessage(
  channelId: string,
  content: string,
  handlers: ImStreamHandlers,
): () => void {
  const ctrl = new AbortController();
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  (async () => {
    try {
      const resp = await fetch(`/api/im/channels/${encodeURIComponent(channelId)}/messages/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content, invoke_bots: true }),
        signal: ctrl.signal,
      });
      if (resp.status === 401) {
        setToken('');
        unauthorizedListener?.();
        throw new Error('登录状态已过期，请重新登录');
      }
      if (!resp.ok || !resp.body) {
        const txt = await resp.text().catch(() => '');
        let msg = `发送失败 (HTTP ${resp.status})`;
        try {
          const parsed = JSON.parse(txt);
          if (parsed?.message) msg = parsed.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let ended = false;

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
            if (eventName === 'user_message') handlers.onUserMessage?.(parsed.message, parsed.targets || []);
            else if (eventName === 'bot_start') handlers.onBotStart?.(parsed);
            else if (eventName === 'bot_delta') handlers.onBotDelta?.(parsed);
            else if (eventName === 'bot_done') handlers.onBotDone?.(parsed);
            else if (eventName === 'end') {
              ended = true;
              handlers.onEnd?.({ ok: Boolean(parsed?.ok ?? true), bot_count: Number(parsed?.bot_count || 0) });
              return;
            }
          } catch {
            // ignore malformed frame
          }
        }
      }
      if (!ended) handlers.onEnd?.({ ok: true, bot_count: 0 });
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      handlers.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return () => ctrl.abort();
}

export function streamMailAiAssist(
  mid: string,
  instruction: string,
  handlers: {
    onDelta?: (text: string) => void;
    onDone?: (item: any) => void;
    onEnd?: () => void;
    onError?: (err: Error) => void;
  },
): () => void {
  const ctrl = new AbortController();
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  (async () => {
    try {
      const resp = await fetch(`/api/mail/messages/${encodeURIComponent(mid)}/ai-assist/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ instruction }),
        signal: ctrl.signal,
      });
      if (!resp.ok || !resp.body) {
        throw new Error(`AI 辅助请求失败 (HTTP ${resp.status})`);
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let ended = false;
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
            if (eventName === 'delta' && parsed?.text) handlers.onDelta?.(String(parsed.text));
            else if (eventName === 'done' && parsed?.item) handlers.onDone?.(parsed.item);
            else if (eventName === 'error' && parsed?.message) handlers.onError?.(new Error(String(parsed.message)));
            else if (eventName === 'end') {
              ended = true;
              handlers.onEnd?.();
              return;
            }
          } catch {
            // ignore
          }
        }
      }
      if (!ended) handlers.onEnd?.();
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      handlers.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return () => ctrl.abort();
}

export const api = {
  // Health & Auth
  health: () => request<HealthSummary>('/health'),
  me: () => request<AuthMe>('/api/auth/me'),
  publicAuthConfig: () =>
    request<{
      self_register: boolean;
      require_invite_code: boolean;
      phone_sms_login: boolean;
      demo_login_enabled?: boolean;
      sms_provider: string;
    }>('/api/auth/public-config'),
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
  register: (body: {
    username: string;
    password: string;
    display_name?: string;
    phone?: string;
    invite_code?: string;
    remember?: boolean;
  }) =>
    request<{
      token: string;
      subject: string;
      display_name?: string;
      avatar_color?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  sendSmsCode: (phone: string, purpose: 'login' | 'register' = 'login') =>
    request<{ ok: boolean; expires_in: number; provider: string; debug_code?: string }>('/api/auth/sms/send', {
      method: 'POST',
      body: JSON.stringify({ phone, purpose }),
    }),
  loginPhone: (phone: string, code: string, remember = true) =>
    request<{
      token: string;
      subject: string;
      display_name?: string;
      avatar_color?: string;
      auto_created?: boolean;
    }>('/api/auth/login-phone', {
      method: 'POST',
      body: JSON.stringify({ phone, code, remember }),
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
  createSession: (title = '新对话', runner?: 'hermes' | 'octop' | 'direct', model_key?: string, approval_mode?: ApprovalMode) =>
    request<Session>('/api/sessions', { method: 'POST', body: JSON.stringify({ title, runner, model_key, approval_mode }) }),
  getSession: (id: string) =>
    request<{
      session: Session;
      messages: ChatMessage[];
      runs: RunRecord[];
      artifacts: Artifact[];
      approvals: ApprovalItem[];
      tool_traces?: Record<string, import('../types/api').ToolTraceItem[]>;
    }>(`/api/sessions/${encodeURIComponent(id)}`),
  updateSession: (id: string, patch: Partial<Pick<Session, 'title' | 'runner' | 'model_key' | 'approval_mode' | 'project_id'>>) =>
    request<Session>(`/api/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSession: (id: string) =>
    request<{ deleted: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  sendMessage: (
    sessionId: string,
    prompt: string,
    file_refs: string[] = [],
    runner?: 'hermes' | 'octop' | 'direct',
    model_key?: string,
    approval_mode?: ApprovalMode,
    kb_scope: 'all' | 'personal' | 'tenant' | 'site' | 'off' = 'all',
    ref_route = '',
  ) =>
    request<{
      run_id: string;
      status: string;
      runner: string;
      model?: string;
      approval_mode?: ApprovalMode;
      session_id: string;
      kb_sources?: Array<{ id: string; title: string; scope: string; scope_label: string; route?: string; score?: number }>;
    }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/messages`,
      { method: 'POST', body: JSON.stringify({ prompt, file_refs, runner, model_key, approval_mode, kb_scope, ref_route }) },
    ),
  listAvailableModels: () => request<AvailableModelsCatalog>('/api/models/available'),
  promoteSessionToTask: (
    sessionId: string,
    titleOrOpts?: string | { title?: string; description?: string; project_id?: string; include_full_context?: boolean; run_immediately?: boolean },
    run_immediately = false,
  ) => {
    const payload =
      typeof titleOrOpts === 'object' && titleOrOpts !== null
        ? titleOrOpts
        : { title: titleOrOpts, include_full_context: true, run_immediately };
    return request<{ task: TaskItem; run: RunRecord | null }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/promote-task`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  // Batch 2: Personal BYOK & 3-Layer Multi-Model Strategy
  getMyModelSettings: () => request<any>('/api/models/my-settings'),
  saveMyModelPreferences: (body: {
    source_mode?: 'platform' | 'tenant' | 'personal';
    strategy?: 'auto' | 'cost' | 'quality' | 'speed' | 'manual' | 'custom';
    manual_model_key?: string;
    allow_platform_fallback?: boolean;
    multimodal_slots?: Record<string, string>;
  }) => request<{ preferences: any }>('/api/models/my-preferences', { method: 'PUT', body: JSON.stringify(body) }),
  createMyModelProvider: (body: {
    name: string;
    provider_type?: string;
    base_url: string;
    api_key?: string;
    default_model?: string;
    models?: string[];
    capabilities?: string[];
    is_default?: boolean;
    enabled?: boolean;
  }) => request<{ provider: any }>('/api/models/my-providers', { method: 'POST', body: JSON.stringify(body) }),
  updateMyModelProvider: (id: string, body: Record<string, any>) =>
    request<{ provider: any }>(`/api/models/my-providers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteMyModelProvider: (id: string) =>
    request<{ id: string; deleted: boolean }>(`/api/models/my-providers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  probeMyModelProvider: (body: { provider_id?: string; base_url?: string; api_key?: string; model?: string; fetch_models?: boolean }) =>
    request<{ ok: boolean; model?: string; ms?: number; error?: string; discovered_models?: string[] }>('/api/models/my-providers/probe', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Batch 3: Unified Projects & Versioned Deliverables
  listProjects: (status = '', q = '') => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (q) qs.set('q', q);
    const s = qs.toString();
    return request<{ items: any[]; total: number }>(`/api/projects${s ? `?${s}` : ''}`);
  },
  createProject: (body: { name: string; description?: string; color?: string; kb_space_id?: string; member_ids?: string[]; bot_ids?: string[] }) =>
    request<{ project: any }>('/api/projects', { method: 'POST', body: JSON.stringify(body) }),
  updateProject: (id: string, body: Record<string, any>) =>
    request<{ project: any }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteProject: (id: string) =>
    request<{ id: string; deleted: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getProjectWorkspace: (id: string) => request<any>(`/api/projects/${encodeURIComponent(id)}/workspace`),
  createProjectSession: (projectId: string, body: { title?: string; runner?: string; model_key?: string }) =>
    request<{ session: Session }>(`/api/projects/${encodeURIComponent(projectId)}/sessions`, { method: 'POST', body: JSON.stringify(body) }),
  addProjectDeliverable: (
    projectId: string,
    body: { title: string; kind?: string; content: string; task_id?: string; session_id?: string; file_path?: string; post_to_session?: boolean },
  ) => request<{ deliverable: any }>(`/api/projects/${encodeURIComponent(projectId)}/deliverables`, { method: 'POST', body: JSON.stringify(body) }),
  bindProjectKbSpace: (projectId: string, body: { space_id?: string; name?: string; description?: string } = {}) =>
    request<{ project: any; kb_space: any }>(`/api/projects/${encodeURIComponent(projectId)}/kb-space`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  addProjectKbDocument: (projectId: string, body: { title: string; content: string; summary?: string; tags?: string[] }) =>
    request<{ document: any; kb_space: any }>(`/api/projects/${encodeURIComponent(projectId)}/kb-documents`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTask: (taskId: string, body: { title?: string; description?: string; project_id?: string; status?: string }) =>
    request<{ task: TaskItem }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Batch 4: Multi-Agent Team Collaboration
  listTeamRuns: (projectId = '', sessionId = '') => {
    const qs = new URLSearchParams();
    if (projectId) qs.set('project_id', projectId);
    if (sessionId) qs.set('session_id', sessionId);
    const s = qs.toString();
    return request<{ items: any[]; total: number }>(`/api/teams/runs${s ? `?${s}` : ''}`);
  },
  collaborateTeam: (body: {
    goal: string;
    lead_bot_id?: string;
    member_bot_ids?: string[];
    project_id?: string;
    session_id?: string;
    channel_id?: string;
    model_key?: string;
    create_task?: boolean;
    save_deliverable?: boolean;
  }) => request<{ run: any }>('/api/teams/collaborate', { method: 'POST', body: JSON.stringify(body) }),

  // Tasks & Runs
  listTasks: (status = '', q = '', opts?: { project_id?: string; include_my_packs?: boolean }) => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (q) qs.set('q', q);
    if (opts?.project_id) qs.set('project_id', opts.project_id);
    if (opts?.include_my_packs) qs.set('include_my_packs', '1');
    const s = qs.toString();
    return request<{ items: TaskItem[]; total: number; pack_tasks?: any[] }>(`/api/tasks${s ? `?${s}` : ''}`);
  },
  createTask: (body: { title: string; description?: string; project_id?: string; runner?: 'hermes' | 'direct'; run_immediately?: boolean }) =>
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
  decideApproval: (id: string, decision: 'approve' | 'reject', note = '', session_auto_approve = false) =>
    request<{ approval: ApprovalItem; hermes_forwarded: boolean; session_auto_approve?: boolean }>(
      `/api/approvals/${encodeURIComponent(id)}/decide`,
      { method: 'POST', body: JSON.stringify({ decision, note, session_auto_approve }) },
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
  uploadFile: (file: File, dir = '', saveToKb = false, kbSpaceId = '') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('dir', dir);
    if (saveToKb) fd.append('save_to_kb', 'true');
    if (kbSpaceId) fd.append('kb_space_id', kbSpaceId);
    return request<{ file: FileItem; preview?: { kind?: string; chars?: number; meta_note?: string; error?: string }; kb_doc?: any }>(
      '/api/files/upload',
      { method: 'POST', body: fd },
    );
  },
  saveFileToKb: (path: string, space_id = '', title = '') =>
    request<{ item: any; preview?: any }>('/api/files/save-to-kb', {
      method: 'POST',
      body: JSON.stringify({ path, space_id, title }),
    }),
  deleteFile: (path: string) =>
    request<{ deleted: boolean }>(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),
  searchFiles: (q: string) =>
    request<{ items: Array<{ path: string; name: string; score: number; snippet: string }> }>(
      `/api/files/search?q=${encodeURIComponent(q)}`,
    ),

  // Memory
  listMemories: (state = '', q = '', scope = '') => {
    const qs = new URLSearchParams();
    if (state) qs.set('state', state);
    if (q) qs.set('q', q);
    if (scope) qs.set('scope', scope);
    const s = qs.toString();
    return request<{ items: MemoryItem[]; total: number; scopes: string[]; scope_labels?: Record<string, string>; auto_extract?: boolean }>(
      `/api/memory${s ? `?${s}` : ''}`,
    );
  },
  createMemory: (content: string, scope = 'personal', candidate = false, extra: { project_id?: string; bot_id?: string; category?: string } = {}) =>
    request<MemoryItem>('/api/memory', { method: 'POST', body: JSON.stringify({ content, scope, candidate, ...extra }) }),
  distillMemory: (text: string, project_id = '') =>
    request<{ items: MemoryItem[]; count: number }>('/api/memory/distill', { method: 'POST', body: JSON.stringify({ text, project_id }) }),
  saveMemorySettings: (auto_extract: boolean) =>
    request<{ auto_extract: boolean }>('/api/memory/settings', { method: 'PUT', body: JSON.stringify({ auto_extract }) }),
  updateMemory: (id: string, patch: { content?: string; scope?: string; category?: string }) =>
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

  // MCP（平台全局 + 租户级外部行业双向 MCP）
  listMcpServers: () =>
    request<{
      items: McpServerItem[];
      total: number;
      can_manage_tenant?: boolean;
      can_manage_platform?: boolean;
      presets?: any[];
    }>('/api/mcp/servers'),
  upsertMcpServer: (body: Partial<McpServerItem> & { name: string }) =>
    request<{ name: string; scope?: string; total: number; hermes_sync?: { synced: boolean; count?: number; reason?: string } }>(
      '/api/mcp/servers',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  toggleMcpServer: (name: string, enabled: boolean, scope = '') =>
    request<{ name: string; scope?: string; enabled: boolean; hermes_sync?: { synced: boolean; count?: number } }>(
      `/api/mcp/servers/${encodeURIComponent(name)}/toggle`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled, scope }),
      },
    ),
  deleteMcpServer: (name: string, scope = '') =>
    request<{ deleted: boolean; scope?: string; hermes_sync?: { synced: boolean; count?: number } }>(
      `/api/mcp/servers/${encodeURIComponent(name)}${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`,
      { method: 'DELETE' },
    ),
  testMcpServer: (name: string, scope = '') =>
    request<{ ok: boolean; server: string; scope?: string; detail: string; tools: Array<{ name: string; description: string; inputSchema?: any; is_write?: boolean }> }>(
      `/api/mcp/servers/${encodeURIComponent(name)}/test${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`,
      { method: 'POST' },
    ),
  invokeMcpTool: (
    name: string,
    body: { tool_name: string; arguments: Record<string, any>; mode?: 'auto' | 'read' | 'write'; reason?: string; scope?: string },
  ) =>
    request<{ ok: boolean; status: string; requires_approval: boolean; result?: any; approval?: any }>(
      `/api/mcp/servers/${encodeURIComponent(name)}/invoke`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  listMcpWriteApprovals: () => request<{ items: any[]; total: number }>('/api/mcp/write-approvals'),
  decideMcpWriteApproval: (approvalId: string, decision: 'approve' | 'reject', note = '') =>
    request<{ ok: boolean; executed?: boolean; result?: any; approval?: any }>(
      `/api/mcp/write-approve/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ decision, note }) },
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

  // Phase 2: IM Multi-Bot Group Chat, Cron Scheduled Push & Notifications
  listImBots: () => request<{ items: any[]; total: number }>('/api/im/bots'),
  listImChannels: () => request<{ items: any[]; total: number }>('/api/im/channels'),
  createImChannel: (body: { name: string; description?: string; bot_ids?: string[] }) =>
    request<{ item: any }>('/api/im/channels', { method: 'POST', body: JSON.stringify(body) }),
  listImMessages: (channelId: string, limit = 120) =>
    request<{ channel: any; items: any[]; bots?: any[]; total: number }>(
      `/api/im/channels/${encodeURIComponent(channelId)}/messages?limit=${limit}`,
    ),
  sendImMessage: (channelId: string, content: string) =>
    request<{ message: any; user_message?: any; bot_replies: any[] }>(
      `/api/im/channels/${encodeURIComponent(channelId)}/messages`,
      { method: 'POST', body: JSON.stringify({ content }) },
    ),
  promoteImMessageToTask: (messageId: string, title?: string, run_immediately = false) =>
    request<{ task: TaskItem; run_id?: string; message_id?: string }>(
      `/api/im/messages/${encodeURIComponent(messageId)}/promote-task`,
      { method: 'POST', body: JSON.stringify({ title: title || '', run_immediately }) },
    ),

  listScheduledJobs: () => request<{ items: any[]; total: number }>('/api/im/scheduled-jobs'),
  createScheduledJob: (body: {
    name: string;
    cron_expr: string;
    target_channel_id?: string;
    target_connector_id?: string;
    target_bot_handle?: string;
    prompt: string;
    webhook_url?: string;
    enabled?: boolean;
  }) => request<{ item: any }>('/api/im/scheduled-jobs', { method: 'POST', body: JSON.stringify(body) }),
  updateScheduledJob: (jid: string, patch: Record<string, any>) =>
    request<{ item: any }>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteScheduledJob: (jid: string) =>
    request<{ id: string; deleted: boolean }>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}`, { method: 'DELETE' }),
  runScheduledJobNow: (jid: string) =>
    request<{ ok: boolean; output?: string; error?: string; message?: any; connector_status?: string }>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}/run-now`, {
      method: 'POST',
    }),

  // External IM Connectors (Per-User Self-Service: Feishu / WeCom / DingTalk / Telegram / Slack / Discord / Custom)
  listImConnectorProviders: () =>
    request<{ items: any[]; policy: { allow_personal_connectors: boolean; allowed_providers: string[] } }>('/api/im/connectors/providers'),
  listImConnectors: (scope = '', provider = '') => {
    const qs = new URLSearchParams();
    if (scope) qs.set('scope', scope);
    if (provider) qs.set('provider', provider);
    const s = qs.toString();
    return request<{ items: any[]; total: number; policy?: any }>(`/api/im/connectors${s ? `?${s}` : ''}`);
  },
  createImConnector: (body: {
    provider: string;
    mode: string;
    scope?: 'personal' | 'tenant';
    name: string;
    description?: string;
    config: Record<string, any>;
    bot_handle?: string;
    model_key?: string;
    kb_scope?: string;
    sync_to_session?: boolean;
    enabled?: boolean;
  }) => request<{ item: any }>('/api/im/connectors', { method: 'POST', body: JSON.stringify(body) }),
  updateImConnector: (cid: string, patch: Record<string, any>) =>
    request<{ item: any }>(`/api/im/connectors/${encodeURIComponent(cid)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteImConnector: (cid: string) =>
    request<{ id: string; deleted: boolean }>(`/api/im/connectors/${encodeURIComponent(cid)}`, { method: 'DELETE' }),
  testImConnector: (cid: string, body?: { title?: string; text?: string; target_chat_id?: string }) =>
    request<{ ok: boolean; status_code?: number; detail?: string; ms?: number }>(
      `/api/im/connectors/${encodeURIComponent(cid)}/test`,
      { method: 'POST', body: JSON.stringify(body || {}) },
    ),
  simulateImConnectorInbound: (cid: string, body: { text: string; sender?: string; send_outbound?: boolean }) =>
    request<{ ok: boolean; reply: string; model?: string; kb_sources?: any[]; session_id?: string; latency_ms?: number }>(
      `/api/im/connectors/${encodeURIComponent(cid)}/simulate-inbound`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  registerTelegramWebhook: (cid: string) =>
    request<{ ok: boolean; detail?: string; url?: string }>(
      `/api/im/connectors/${encodeURIComponent(cid)}/register-telegram`,
      { method: 'POST' },
    ),
  listImConnectorLogs: (cid: string, limit = 40) =>
    request<{ items: any[]; total: number }>(`/api/im/connectors/${encodeURIComponent(cid)}/logs?limit=${limit}`),

  listNotifications: (unreadOnly = false) =>
    request<{ items: any[]; total: number; unread: number }>(
      `/api/notifications${unreadOnly ? '?unread_only=1' : ''}`,
    ),
  markNotificationsRead: (ids?: string[]) =>
    request<{ ok: boolean; affected?: number; unread?: number }>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: ids || [] }),
    }),

  // Phase 3: 3-Tier Knowledge Base (Site / Tenant / Personal) + Feishu Sync + RAG
  listKbSpaces: (scope = '') =>
    request<{ items: any[]; total: number; site_articles_count?: number; counts?: Record<string, number> }>(
      `/api/kb/spaces${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`,
    ),
  createKbSpace: (body: { name: string; description?: string; scope?: 'personal' | 'tenant' | 'site'; source_type?: string; feishu_space_id?: string }) =>
    request<{ item: any }>('/api/kb/spaces', { method: 'POST', body: JSON.stringify(body) }),
  listKbDocuments: (spaceId = '', q = '', scope = '') => {
    const qs = new URLSearchParams();
    if (spaceId) qs.set('space_id', spaceId);
    if (scope) qs.set('scope', scope);
    if (q) qs.set('q', q);
    const s = qs.toString();
    return request<{ items: any[]; total: number }>(`/api/kb/documents${s ? `?${s}` : ''}`);
  },
  listSiteKbArticles: (module = '', q = '') => {
    const qs = new URLSearchParams();
    if (module) qs.set('module', module);
    if (q) qs.set('q', q);
    const s = qs.toString();
    return request<{ items: any[]; total: number }>(`/api/kb/site-articles${s ? `?${s}` : ''}`);
  },
  saveCommunityToPersonalKb: (body: { content_id?: string; source_route?: string; space_id?: string }) =>
    request<{ ok: boolean; item: any; space: any }>('/api/kb/save-from-community', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  retrieveKb: (body: { query: string; scope?: string; ref_route?: string; top_k?: number }) =>
    request<{ items: any[]; total: number }>('/api/kb/retrieve', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  saveKbDocument: (body: { space_id: string; doc_id?: string; title: string; content: string; tags?: string[] }) =>
    request<{ item: any }>('/api/kb/documents', { method: 'POST', body: JSON.stringify(body) }),
  deleteKbDocument: (docId: string) =>
    request<{ id: string; deleted: boolean }>(`/api/kb/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' }),
  uploadKbDocument: (spaceId: string, file: File) => {
    const fd = new FormData();
    fd.append('space_id', spaceId);
    fd.append('file', file);
    return request<{ item: any }>('/api/kb/documents/upload', { method: 'POST', body: fd });
  },
  syncFeishuKb: (spaceId: string) =>
    request<{ ok: boolean; synced: number; space?: any }>(`/api/kb/spaces/${encodeURIComponent(spaceId)}/sync-feishu`, {
      method: 'POST',
    }),

  // Phase 3: Mail Butler
  autoDetectMailServer: (email: string) =>
    request<{
      detected: boolean;
      domain: string;
      matched_by: string;
      mx_hosts: string[];
      provider_id?: string;
      provider_name?: string;
      imap_host?: string;
      imap_port?: number;
      smtp_host?: string;
      smtp_port?: number;
      use_ssl?: boolean;
      auth_tip?: string;
    }>('/api/mail/auto-detect', { method: 'POST', body: JSON.stringify({ email }) }),
  getPlatformSmtp: () => request<{ config: any }>('/api/mail/platform-smtp'),
  listMailAccounts: () => request<{ items: any[]; total: number }>('/api/mail/accounts'),
  createMailAccount: (body: {
    label?: string;
    email: string;
    imap_host?: string;
    imap_port?: number;
    smtp_host?: string;
    smtp_port?: number;
    use_ssl?: boolean;
    password?: string;
  }) => request<{ item: any; auto_detected?: any }>('/api/mail/accounts', { method: 'POST', body: JSON.stringify(body) }),
  listMailMessages: (accountId = '', folder = '') => {
    const qs = new URLSearchParams();
    if (accountId) qs.set('account_id', accountId);
    if (folder) qs.set('folder', folder);
    const s = qs.toString();
    return request<{ items: any[]; total: number }>(`/api/mail/messages${s ? `?${s}` : ''}`);
  },
  createMailDraft: (body: { account_id?: string; to_addrs: string; subject: string; body: string; reply_to?: string }) =>
    request<{ item: any; mode?: string }>('/api/mail/messages/draft', { method: 'POST', body: JSON.stringify(body) }),
  syncMailAccount: (accountId: string) =>
    request<{ ok: boolean; synced: number }>(`/api/mail/accounts/${encodeURIComponent(accountId)}/sync`, {
      method: 'POST',
    }),
  aiAssistMail: (mid: string, instruction = '请总结核心要点并起草专业礼貌的中文回复') =>
    request<{ item: any }>(`/api/mail/messages/${encodeURIComponent(mid)}/ai-assist`, {
      method: 'POST',
      body: JSON.stringify({ instruction }),
    }),
  requestSendMail: (mid: string) =>
    request<{ item: any; approval: any }>(`/api/mail/messages/${encodeURIComponent(mid)}/request-send`, {
      method: 'POST',
    }),
  approveSendMail: (mid: string, decision: 'approve' | 'reject', note = '') =>
    request<{ ok: boolean; sent: boolean; item: any }>(`/api/mail/messages/${encodeURIComponent(mid)}/approve-send`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  // Phase 3: Odoo ERP
  getOdooConfig: () => request<{ config: any }>('/api/odoo/config'),
  queryOdoo: (body: { model: string; domain?: any[]; fields?: string[]; limit?: number }) =>
    request<{ ok: boolean; model: string; count: number; records: any[] }>('/api/odoo/query', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listOdooWriteApprovals: () => request<{ items: any[]; total: number }>('/api/odoo/write-approvals'),
  requestOdooWrite: (body: {
    model: string;
    action: 'create' | 'write';
    record_ids?: number[];
    values: Record<string, any>;
    reason?: string;
  }) => request<{ approval: any; status: string }>('/api/odoo/write-request', { method: 'POST', body: JSON.stringify(body) }),
  approveOdooWrite: (approvalId: string, decision: 'approve' | 'reject', note = '') =>
    request<{ ok: boolean; executed?: boolean; result?: any }>(
      `/api/odoo/write-approve/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ decision, note }) },
    ),

  // ERPNext / Frappe 标准可插拔外部连接器
  getErpNextConfig: () =>
    request<{ config: any; can_manage: boolean; default_doctypes: string[]; doctype_schemas: Record<string, any> }>('/api/erpnext/config'),
  saveErpNextConfig: (body: Record<string, any>) =>
    request<{ config: any }>('/api/erpnext/config', { method: 'PUT', body: JSON.stringify(body) }),
  testErpNext: (body?: Record<string, any>) =>
    request<{ ok: boolean; ms: number; logged_user?: string; versions?: Record<string, string>; error?: string }>('/api/erpnext/test', {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  queryErpNext: (body: { doctype: string; fields?: string[]; filters?: any; limit?: number; order_by?: string }) =>
    request<{ ok: boolean; doctype: string; count: number; records: any[] }>('/api/erpnext/query', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  mapPreviewErpNext: (body: { doctype: string; raw_text: string; field_mapping?: Record<string, string> }) =>
    request<any>('/api/erpnext/map-preview', { method: 'POST', body: JSON.stringify(body) }),
  listErpNextWriteApprovals: () => request<{ items: any[]; total: number }>('/api/erpnext/write-approvals'),
  requestErpNextWrite: (body: {
    doctype: string;
    action: 'create' | 'update' | 'batch_create';
    doc_name?: string;
    values?: Record<string, any>;
    records?: Record<string, any>[];
    reason?: string;
  }) => request<{ approval: any; status: string }>('/api/erpnext/write-request', { method: 'POST', body: JSON.stringify(body) }),
  decideErpNextWrite: (approvalId: string, decision: 'approve' | 'reject', note = '') =>
    request<{ ok: boolean; executed?: boolean; result?: any; approval?: any }>(
      `/api/erpnext/write-approve/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ decision, note }) },
    ),

  // Billing, Credits Wallet & Payment Channels (Schema v9)
  getBillingWallet: () =>
    request<{
      wallet: {
        id: string;
        balance: number;
        paid_credits: number;
        grant_credits: number;
        total_recharged_cny: number;
        total_consumed_credits: number;
        exempt?: boolean;
      };
      config: any;
      channels: Array<{ id: string; name: string; desc: string; badge?: string; is_sandbox?: boolean }>;
      sandbox_enabled: boolean;
      redeem_code_enabled: boolean;
    }>('/api/billing/wallet'),
  getBillingPackages: () =>
    request<{
      packages: any[];
      channels: Array<{ id: string; name: string; desc: string; badge?: string; is_sandbox?: boolean }>;
      sandbox_enabled: boolean;
      redeem_code_enabled: boolean;
      config: any;
      model_rates: any[];
    }>('/api/billing/packages'),
  listCreditLedger: (txType = '', limit = 80) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (txType) qs.set('tx_type', txType);
    return request<{ items: any[]; total: number }>(`/api/billing/ledger?${qs.toString()}`);
  },
  listPaymentOrders: (limit = 50) =>
    request<{ items: any[]; total: number }>(`/api/billing/orders?limit=${limit}`),
  createPaymentOrder: (body: { package_id?: string; custom_amount_cny?: number; channel: string }) =>
    request<{ order: any; pay_info: any }>('/api/billing/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getPaymentOrder: (orderNo: string) =>
    request<{ order: any; wallet: any }>(`/api/billing/orders/${encodeURIComponent(orderNo)}`),
  sandboxPayOrder: (orderNo: string) =>
    request<{ ok: boolean; already_paid: boolean; order: any; wallet: any }>(
      `/api/billing/orders/${encodeURIComponent(orderNo)}/sandbox-pay`,
      { method: 'POST' },
    ),
  submitManualTransfer: (orderNo: string, payerNote: string) =>
    request<{ order: any }>(`/api/billing/orders/${encodeURIComponent(orderNo)}/manual-submit`, {
      method: 'POST',
      body: JSON.stringify({ payer_note: payerNote }),
    }),
  redeemCreditCode: (code: string) =>
    request<{ ok: boolean; code: string; credits: number; wallet: any }>('/api/billing/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
};
