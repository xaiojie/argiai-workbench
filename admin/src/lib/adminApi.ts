import { readUiLang } from './i18n';

const TOKEN_KEY = 'argiai_auth_token';
const LEGACY_TOKEN_KEY = 'argiai_token';
const LAST_ACCOUNT_KEY = 'argiai_last_account';

let unauthorizedCb: (() => void) | null = null;
let activeScopeTenant = '*';

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedCb = fn;
}

export function setAdminScopeTenant(tid: string) {
  activeScopeTenant = tid || '*';
}

export function getAdminScopeTenant(): string {
  return activeScopeTenant;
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
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore
  }
}

export function getSavedAccount(): string {
  try {
    return localStorage.getItem(LAST_ACCOUNT_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedAccount(acc: string): void {
  try {
    if (acc) localStorage.setItem(LAST_ACCOUNT_KEY, acc);
    else localStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // ignore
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

async function req<T>(path: string, init: RequestInit = {}, skipTenantHeader = false): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  headers.set('X-Argi-Lang', readUiLang());
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!skipTenantHeader && activeScopeTenant && activeScopeTenant !== '*') {
    headers.set('X-Tenant-Id', activeScopeTenant);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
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
      unauthorizedCb?.();
    }
    const issue = Array.isArray(data?.detail) ? data.detail[0] : null;
    const validation = issue?.msg && [Array.isArray(issue.loc) && issue.loc.slice(1).join('.'), issue.msg].filter(Boolean).join(' · ');
    throw new ApiError(data?.message || validation || `请求失败 (${resp.status})`, resp.status, data?.code || 'HTTP_ERROR');
  }
  return data as T;
}

export function downloadFileUrl(path: string): string {
  const qs = new URLSearchParams({ path });
  const tok = getToken();
  if (tok) qs.set('token', tok);
  return `/api/files/download?${qs.toString()}`;
}

export interface AuthMe {
  authenticated: boolean;
  user_id: string;
  subject: string;
  tenant_id: string;
  tenant_name: string;
  role_id: string;
  role_name: string;
  permissions: string[];
  is_super_admin: boolean;
  can_access_admin: boolean;
  display_name: string;
  avatar_color: string;
  avatar_url?: string;
  role_title: string;
  features: Record<string, boolean>;
}

export interface TenantItem {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended';
  plan: 'starter' | 'pro' | 'enterprise';
  quota: Record<string, number>;
  features: Record<string, boolean>;
  raw_features: Record<string, boolean>;
  effective_features?: Record<string, boolean>;
  config: Record<string, any>;
  notes: string;
  created_at: string;
  updated_at: string;
  stats?: Record<string, number>;
}

export interface UserItem {
  id: string;
  username: string;
  tenant_id: string;
  tenant_name?: string;
  role_id: string;
  role_name?: string;
  display_name: string;
  role_title: string;
  bio: string;
  avatar_color: string;
  avatar_url?: string;
  email: string;
  status: 'active' | 'disabled';
  last_login_at: string;
  created_at: string;
  updated_at: string;
}

export interface RoleItem {
  id: string;
  tenant_id: string;
  name: string;
  description: string;
  permissions: string[];
  is_system: boolean;
  user_count?: number;
  created_at: string;
  updated_at: string;
}

export interface PermissionDef {
  code: string;
  group: string;
  label: string;
}

export interface FeatureDef {
  key: string;
  label: string;
  category: string;
  description: string;
  default: boolean;
}

export interface PackManifest {
  menus: string[];
  roles: string[];
  knowledge_scopes: ('site' | 'workspace' | 'instance')[];
  connectors: ('csv' | 'manual')[];
  workflows: Array<{ id: string; name: string; action: 'preview' | 'manual_handoff'; template: string }>;
}

export interface PackVersion {
  version: string;
  manifest: PackManifest;
}

export interface IndustryPack {
  id: string;
  slug: string;
  name: string;
  description: string;
  listed: boolean;
  active_version: string;
  versions: PackVersion[];
}

export interface PackGrant {
  id: string;
  tenant_id: string;
  pack_id: string;
  version: string;
  kind: 'trial' | 'contract';
  expires_at: string | null;
  status: 'active' | 'revoked' | 'expired';
}

export interface PackCatalog {
  packs: IndustryPack[];
  entitlements: PackGrant[];
  tenants: Array<Pick<TenantItem, 'id' | 'name' | 'status'>>;
}

type GrantBody = Pick<PackGrant, 'tenant_id' | 'pack_id' | 'version' | 'kind'> &
  ({ preserve_expiry: true } | { days: number });

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export interface SolutionRequest {
  id: string;
  kind: 'consult' | 'publish';
  status: 'pending' | 'processing' | 'withdrawn' | 'completed';
  tenant_id: string;
  created_at: string;
  updated_at: string;
  reply: string;
  details: Record<string, string>;
}

export const adminApi = {
  solutionRequests: (offset: number, signal: AbortSignal) =>
    req<{ items: SolutionRequest[]; has_more: boolean }>(`/api/admin/solution-requests${qs({ offset, limit: 20 })}`, { signal, cache: 'no-store' }),
  handleSolutionRequest: (id: string, status: 'processing' | 'completed', reply: string) =>
    req<{ item: SolutionRequest }>(`/api/admin/solution-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH', body: JSON.stringify({ status, reply }),
    }),

  // Community Ops (Events, Circles + Auto-IM, Submissions)
  listCommunityCircles: (status = '') =>
    req<{ items: any[]; total: number }>(`/api/admin/community-ops/circles${qs({ status: status || undefined })}`, { cache: 'no-store' }),
  decideCommunityCircle: (id: string, decision: 'approve' | 'reject' | 'remove', review_note = '') =>
    req<{ item: any }>(`/api/admin/community-ops/circles/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, review_note }),
    }),
  listCommunityEvents: (status = '') =>
    req<{ items: any[]; total: number }>(`/api/admin/community-ops/events${qs({ status: status || undefined })}`, { cache: 'no-store' }),
  updateCommunityEvent: (id: string, status: 'checked_in' | 'cancelled') =>
    req<{ item: any }>(`/api/admin/community-ops/events/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  listCommunitySubmissions: (status = '') =>
    req<{ items: any[]; total: number }>(`/api/admin/community-ops/submissions${qs({ status: status || undefined })}`, { cache: 'no-store' }),
  decideCommunitySubmission: (id: string, decision: 'approve' | 'reject', publish_to_cms = false, review_note = '') =>
    req<{ item: any; published_cms_id: string }>(`/api/admin/community-ops/submissions/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, publish_to_cms, review_note }),
    }),
  testImCompliance: (text: string, direction: 'input' | 'output' = 'input') =>
    req<{ allowed: boolean; status: string; provider: string; matched_rule: string; reason: string; latency_ms: number }>(
      '/api/im/admin/compliance/test',
      { method: 'POST', body: JSON.stringify({ text, direction }) },
    ),

  // Auth
  me: () => req<AuthMe>('/api/auth/me', {}, true),
  login: (account: string, password: string, remember = true) =>
    req<AuthMe & { token: string; ttl_hours: number }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ account, password, remember }),
    }, true),
  logout: () => req<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, true),

  // Overview
  overview: (tenant_id?: string) => req<any>(`/api/admin/overview${qs({ tenant_id })}`),

  // Industry packs · platform catalog and tenant-scoped entitlements
  packCatalog: () => req<PackCatalog>('/api/admin/packs'),
  createPack: (body: Pick<IndustryPack, 'slug' | 'name' | 'description'> & PackVersion) =>
    req('/api/admin/packs', { method: 'POST', body: JSON.stringify(body) }),
  addPackVersion: (id: string, body: PackVersion) =>
    req(`/api/admin/packs/${encodeURIComponent(id)}/versions`, { method: 'POST', body: JSON.stringify(body) }),
  publishPack: (id: string, version: string, listed: boolean) =>
    req(`/api/admin/packs/${encodeURIComponent(id)}/publish`, {
      method: 'POST', body: JSON.stringify({ version, listed }),
    }),
  grantPack: (body: GrantBody) =>
    req('/api/admin/packs/grants', { method: 'POST', body: JSON.stringify(body) }),
  revokePack: (id: string) =>
    req(`/api/admin/packs/grants/${encodeURIComponent(id)}/revoke`, { method: 'POST', body: '{}' }),

  // Tenants
  listTenants: (params?: { status?: string; q?: string }) =>
    req<{ items: TenantItem[]; total: number; default_quotas: Record<string, number> }>(`/api/admin/tenants${qs(params || {})}`),
  createTenant: (body: any) => req<{ tenant: TenantItem; init_admin: UserItem | null }>('/api/admin/tenants', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  updateTenant: (tid: string, body: any) => req<{ tenant: TenantItem }>(`/api/admin/tenants/${encodeURIComponent(tid)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }),
  deleteTenant: (tid: string, force = false) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/tenants/${encodeURIComponent(tid)}${qs({ force })}`, {
      method: 'DELETE',
    }),

  // Users
  listUsers: (params?: { tenant_id?: string; role_id?: string; status?: string; q?: string }) =>
    req<{ items: UserItem[]; total: number }>(`/api/admin/users${qs(params || {})}`),
  createUser: (body: any) => req<{ user: UserItem }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  updateUser: (uid: string, body: any) => req<{ user: UserItem }>(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }),
  resetUserPassword: (uid: string, new_password: string) =>
    req<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ new_password }),
    }),
  forceLogoutUser: (uid: string) =>
    req<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}/force-logout`, { method: 'POST' }),
  deleteUser: (uid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}`, { method: 'DELETE' }),

  // Roles
  listRoles: (tenant_id?: string) =>
    req<{ items: RoleItem[]; total: number; permission_catalog: PermissionDef[] }>(`/api/admin/roles${qs({ tenant_id })}`),
  createRole: (body: any) => req<{ role: RoleItem }>('/api/admin/roles', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  updateRole: (rid: string, body: any) => req<{ role: RoleItem }>(`/api/admin/roles/${encodeURIComponent(rid)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }),
  deleteRole: (rid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/roles/${encodeURIComponent(rid)}`, { method: 'DELETE' }),

  // Features & Security Policy
  getFeatures: (tenant_id?: string) => req<{
    catalog: FeatureDef[];
    global_features: Record<string, boolean>;
    tenant_id: string;
    tenant_name: string;
    tenant_overrides: Record<string, boolean>;
    effective_features: Record<string, boolean>;
    security_policy: Record<string, any>;
  }>(`/api/admin/features${qs({ tenant_id })}`),
  updateGlobalFeatures: (features: Record<string, boolean>) =>
    req('/api/admin/features/global', { method: 'PUT', body: JSON.stringify({ features }) }),
  updateTenantFeatures: (tid: string, body: { features?: Record<string, boolean>; reset?: boolean }) =>
    req(`/api/admin/features/tenant/${encodeURIComponent(tid)}`, { method: 'PUT', body: JSON.stringify(body) }),
  updatePolicy: (body: any) => req('/api/admin/policy', { method: 'PUT', body: JSON.stringify(body) }),

  // Capabilities: Models, Skills, MCP, Hermes
  getModelConfig: () => req<{ config: any; presets: any[] }>('/api/models/config'),
  saveModelConfig: (body: any) => req('/api/models/config', { method: 'PUT', body: JSON.stringify(body) }),
  probeModel: (body?: any) => req<any>('/api/models/probe', { method: 'POST', body: JSON.stringify(body || {}) }),

  listSkills: () => req<{ items: any[]; total: number; enabled: number }>('/api/skills'),
  getSkillDetail: (name: string) => req<any>(`/api/skills/${encodeURIComponent(name)}`),
  importSkill: (body: { name?: string; url?: string; content?: string }) =>
    req('/api/skills/import', { method: 'POST', body: JSON.stringify(body) }),
  toggleSkill: (name: string, enabled: boolean) =>
    req(`/api/skills/${encodeURIComponent(name)}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) }),
  uninstallSkill: (name: string) =>
    req(`/api/skills/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  listMcpServers: () => req<{ items: any[]; total: number }>('/api/mcp/servers'),
  upsertMcpServer: (body: any) => req('/api/mcp/servers', { method: 'POST', body: JSON.stringify(body) }),
  toggleMcpServer: (name: string, enabled: boolean) =>
    req(`/api/mcp/servers/${encodeURIComponent(name)}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) }),
  deleteMcpServer: (name: string) => req(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  testMcpServer: (name: string) => req<any>(`/api/mcp/servers/${encodeURIComponent(name)}/test`, { method: 'POST' }),

  hermesStatus: () => req<any>('/api/hermes/status'),
  hermesParams: () => req<any>('/api/hermes/params'),
  patchHermesParams: (values: Record<string, any>) =>
    req<any>('/api/hermes/params', { method: 'PATCH', body: JSON.stringify({ values }) }),
  hermesLogs: (lines = 100) => req<any>(`/api/hermes/logs?lines=${lines}`),

  // Business Records & Approvals
  listSessions: (params?: { tenant_id?: string; q?: string; include_deleted?: boolean }) =>
    req<{ items: any[]; total: number }>(`/api/admin/records/sessions${qs(params || {})}`),
  getSessionDetail: (sid: string) => req<any>(`/api/admin/records/sessions/${encodeURIComponent(sid)}`),
  restoreSession: (sid: string) => req(`/api/admin/records/sessions/${encodeURIComponent(sid)}/restore`, { method: 'POST' }),
  deleteSession: (sid: string, hard = false) =>
    req(`/api/admin/records/sessions/${encodeURIComponent(sid)}${qs({ hard })}`, { method: 'DELETE' }),

  listTasks: (params?: { tenant_id?: string; status?: string; q?: string; include_deleted?: boolean }) =>
    req<{ items: any[]; total: number }>(`/api/admin/records/tasks${qs(params || {})}`),
  restoreTask: (tid: string) => req(`/api/admin/records/tasks/${encodeURIComponent(tid)}/restore`, { method: 'POST' }),
  deleteTask: (tid: string, hard = false) =>
    req(`/api/admin/records/tasks/${encodeURIComponent(tid)}${qs({ hard })}`, { method: 'DELETE' }),
  exportTaskAudit: (tid: string) => req<{ task_id: string; count: number; jsonl: string }>(`/api/tasks/${encodeURIComponent(tid)}/audit`),

  listRuns: (params?: { tenant_id?: string; status?: string }) =>
    req<{ items: any[]; total: number }>(`/api/admin/records/runs${qs(params || {})}`),
  getRunEvents: (rid: string) => req<{ run: any; events: any[] }>(`/api/admin/records/runs/${encodeURIComponent(rid)}/events`),
  stopRun: (rid: string) => req(`/api/admin/records/runs/${encodeURIComponent(rid)}/stop`, { method: 'POST' }),

  listArtifacts: (params?: { tenant_id?: string }) =>
    req<{ items: any[]; total: number }>(`/api/admin/records/artifacts${qs(params || {})}`),
  deleteArtifact: (aid: string) => req(`/api/admin/records/artifacts/${encodeURIComponent(aid)}`, { method: 'DELETE' }),

  listApprovals: (params?: { tenant_id?: string; status?: string }) =>
    req<{ items: any[]; total: number; pending: number }>(`/api/admin/approvals${qs(params || {})}`),
  decideApproval: (id: string, decision: 'approve' | 'reject', note = '') =>
    req<any>(`/api/approvals/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  // Data Assets: Memories, Tenant Files, Community Records
  listMemories: (params?: { tenant_id?: string; scope?: string; state?: string; q?: string }) =>
    req<{ items: any[]; total: number; scopes: string[] }>(`/api/admin/memories${qs(params || {})}`),
  createMemory: (body: { tenant_id?: string; scope: string; content: string; candidate?: boolean }) =>
    req('/api/admin/memories', { method: 'POST', body: JSON.stringify(body) }),
  updateMemory: (mid: string, body: { scope?: string; content?: string }) =>
    req(`/api/admin/memories/${encodeURIComponent(mid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  memoryAction: (mid: string, action: 'adopt' | 'revoke' | 'restore') =>
    req(`/api/admin/memories/${encodeURIComponent(mid)}/${action}`, { method: 'POST' }),
  deleteMemory: (mid: string) => req(`/api/admin/memories/${encodeURIComponent(mid)}`, { method: 'DELETE' }),

  listFiles: (params?: { tenant_id?: string; path?: string }) =>
    req<{ tenant_id: string; root: string; path: string; items: any[]; total: number }>(`/api/admin/files${qs(params || {})}`),
  readFile: (path: string, tenant_id?: string) =>
    req<any>(`/api/admin/files/read${qs({ path, tenant_id })}`),
  writeFile: (body: { tenant_id?: string; path: string; content: string }) =>
    req('/api/admin/files/write', { method: 'POST', body: JSON.stringify(body) }),
  mkdir: (body: { tenant_id?: string; path: string }) =>
    req('/api/admin/files/mkdir', { method: 'POST', body: JSON.stringify(body) }),
  deleteFile: (path: string, tenant_id?: string) =>
    req(`/api/admin/files${qs({ path, tenant_id })}`, { method: 'DELETE' }),

  communityRecords: (tenant_id?: string) =>
    req<{ bookmarks: any[]; enrollments: any[] }>(`/api/admin/community/records${qs({ tenant_id })}`),

  // System Settings, Tokens & Audit
  systemSettings: () => req<any>('/api/admin/system/settings'),
  updateSystemSettings: (body: any) => req('/api/admin/system/settings', { method: 'PUT', body: JSON.stringify(body) }),
  purgeRevokedTokens: () => req<{ purged: number }>('/api/admin/system/tokens/purge', { method: 'POST' }),

  listAuditLogs: (params?: { tenant_id?: string; action?: string; target_type?: string; actor?: string; q?: string; limit?: number; offset?: number }) =>
    req<{ items: any[]; total: number }>(`/api/admin/audit-logs${qs(params || {})}`),

  // Analytics & Token Usage
  usageAnalytics: (params?: { tenant_id?: string; days?: number }) =>
    req<{
      days: number;
      summary: {
        total_runs: number;
        succeeded_runs: number;
        failed_runs: number;
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
        total_cost_cny: number;
        avg_latency_ms: number;
      };
      daily: Array<{
        date: string;
        runs: number;
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
        cost_cny: number;
      }>;
      by_model: Array<{ model: string; runs: number; total_tokens: number; cost_cny: number }>;
      by_tenant: Array<{ tenant_id: string; runs: number; total_tokens: number; cost_cny: number }>;
    }>(`/api/admin/analytics/usage${qs(params || {})}`),

  // Tenant Independent Model Channel
  getTenantModelConfig: (tid: string) =>
    req<{
      tenant_id: string;
      tenant_name: string;
      feature_enabled: boolean;
      override_enabled: boolean;
      config: any;
      presets: any[];
    }>(`/api/admin/tenants/${encodeURIComponent(tid)}/model-config`),
  saveTenantModelConfig: (tid: string, body: any) =>
    req<any>(`/api/admin/tenants/${encodeURIComponent(tid)}/model-config`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  probeTenantModel: (tid: string, body?: any) =>
    req<any>(`/api/admin/tenants/${encodeURIComponent(tid)}/model-probe`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  // Community CMS Contents (All 5 Modules + Rich Text Media Upload)
  listCmsContents: (params?: {
    module?: string;
    section_route?: string;
    kind?: string;
    status?: string;
    q?: string;
    limit?: number;
    offset?: number;
    lite?: boolean;
  }) =>
    req<{
      items: any[];
      total: number;
      counts_by_module: Record<string, number>;
      counts_by_status: Record<string, number>;
      modules_catalog: Array<{
        id: string;
        label: string;
        route: string;
        sections: Array<{ route: string; label: string; default_kind: string }>;
      }>;
    }>(`/api/admin/community/contents${qs(params || {})}`),
  getCmsContent: (cid: string) =>
    req<{ item: any }>(`/api/admin/community/contents/${encodeURIComponent(cid)}`),
  createCmsContent: (body: any) =>
    req<{ item: any }>('/api/admin/community/contents', { method: 'POST', body: JSON.stringify(body) }),
  updateCmsContent: (cid: string, body: any) =>
    req<{ item: any }>(`/api/admin/community/contents/${encodeURIComponent(cid)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteCmsContent: (cid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/community/contents/${encodeURIComponent(cid)}`, {
      method: 'DELETE',
    }),
  syncCmsCatalog: (restore_deleted = false) =>
    req<{ ok: boolean; total_seed: number; inserted: number; restored: number; skipped: number }>(
      '/api/admin/community/sync-catalog',
      { method: 'POST', body: JSON.stringify({ restore_deleted }) },
    ),
  uploadCmsMedia: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return req<{ url: string; filename: string; size: number }>('/api/admin/community/media', {
      method: 'POST',
      body: fd,
    });
  },

  // Model Providers & Model Catalog (Schema v4)
  listModelProviders: () =>
    req<{ items: any[]; total: number; presets: any[]; icons: Array<{ id: string; label: string }> }>('/api/admin/model-providers'),
  createModelProvider: (body: any) =>
    req<{ item: any }>('/api/admin/model-providers', { method: 'POST', body: JSON.stringify(body) }),
  updateModelProvider: (pid: string, body: any) =>
    req<{ item: any; hermes_sync?: any }>(`/api/admin/model-providers/${encodeURIComponent(pid)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteModelProvider: (pid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/model-providers/${encodeURIComponent(pid)}`, {
      method: 'DELETE',
    }),
  probeModelProvider: (pid: string, body?: any) =>
    req<any>(`/api/admin/model-providers/${encodeURIComponent(pid)}/probe`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  fetchProviderModels: (pid: string, body?: { base_url?: string; api_key?: string; auto_enable?: boolean; chat_only?: boolean }) =>
    req<{
      ok: boolean;
      provider_id: string;
      fetched_count: number;
      added_count: number;
      skipped_non_chat?: number;
      ms: number;
      error?: string;
      items: any[];
    }>(`/api/admin/model-providers/${encodeURIComponent(pid)}/fetch-models`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  listProviderModels: (params?: { provider_id?: string; enabled?: string; q?: string }) =>
    req<{ items: any[]; total: number; icons: Array<{ id: string; label: string }> }>(`/api/admin/models${qs(params || {})}`),
  createProviderModel: (body: any) =>
    req<{ item: any; hermes_sync?: any }>('/api/admin/models', { method: 'POST', body: JSON.stringify(body) }),
  updateProviderModel: (mid: string, body: any) =>
    req<{ item: any; hermes_sync?: any }>(`/api/admin/models/${encodeURI(mid)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  batchProviderModels: (body: { ids: string[]; enabled?: boolean; delete?: boolean }) =>
    req<{ ok: boolean; affected: number }>('/api/admin/models/batch', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteProviderModel: (mid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/models/${encodeURI(mid)}`, {
      method: 'DELETE',
    }),

  // ==================== P1: 平台基础设施开关（注册/手机/邀请码/OSS-R2/方案 B 沙箱） ====================
  getPlatformAuthConfig: () => req<{ config: any }>('/api/admin/platform/auth-config'),
  savePlatformAuthConfig: (body: any) =>
    req<{ config: any }>('/api/admin/platform/auth-config', { method: 'PUT', body: JSON.stringify(body) }),
  listInviteCodes: (params?: { tenant_id?: string; status?: string }) =>
    req<{ items: any[]; total: number }>(`/api/admin/platform/invite-codes${qs(params || {})}`),
  createInviteCode: (body: any) =>
    req<{ item: any }>('/api/admin/platform/invite-codes', { method: 'POST', body: JSON.stringify(body) }),
  updateInviteCode: (iid: string, status: 'active' | 'revoked') =>
    req<{ item: any }>(`/api/admin/platform/invite-codes/${encodeURIComponent(iid)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteInviteCode: (iid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/platform/invite-codes/${encodeURIComponent(iid)}`, {
      method: 'DELETE',
    }),

  getStorageConfig: () => req<{ config: any }>('/api/admin/platform/storage-config'),
  saveStorageConfig: (body: any) =>
    req<{ config: any }>('/api/admin/platform/storage-config', { method: 'PUT', body: JSON.stringify(body) }),
  testStorageConnection: (body?: any) =>
    req<any>('/api/admin/platform/storage-test', { method: 'POST', body: JSON.stringify(body || {}) }),

  getSandboxConfig: () => req<{ config: any; runtime: any }>('/api/admin/platform/sandbox-config'),
  saveSandboxConfig: (body: any) =>
    req<{ config: any; runtime: any }>('/api/admin/platform/sandbox-config', { method: 'PUT', body: JSON.stringify(body) }),
  listSandboxInstances: (params?: { tenant_id?: string; status?: string }) =>
    req<{ items: any[]; total: number; runtime: any }>(`/api/admin/platform/sandbox-instances${qs(params || {})}`),
  provisionSandboxInstance: (body: { tenant_id?: string; username: string }) =>
    req<{ item: any }>('/api/admin/platform/sandbox-instances/provision', { method: 'POST', body: JSON.stringify(body) }),
  stopSandboxInstance: (sid: string) =>
    req<{ item: any }>(`/api/admin/platform/sandbox-instances/${encodeURIComponent(sid)}/stop`, { method: 'POST' }),
  reapSandboxInstances: () =>
    req<{ ok: boolean; reaped: number }>('/api/admin/platform/sandbox-instances/reap', { method: 'POST' }),

  // ==================== 二期：IM 多机器人、群聊、定时推送与消息广播 ====================
  listImBots: (tenant_id?: string) => req<{ items: any[]; total: number }>(`/api/im/bots${qs({ tenant_id })}`),
  createImBot: (body: any) => req<{ item: any }>('/api/im/bots', { method: 'POST', body: JSON.stringify(body) }),
  updateImBot: (bid: string, body: any) =>
    req<{ item: any }>(`/api/im/bots/${encodeURIComponent(bid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteImBot: (bid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/im/bots/${encodeURIComponent(bid)}`, { method: 'DELETE' }),

  listImChannels: (tenant_id?: string) =>
    req<{ items: any[]; total: number }>(`/api/im/channels${qs({ tenant_id, admin_view: '1' })}`),
  createImChannel: (body: any) => req<{ item: any }>('/api/im/channels', { method: 'POST', body: JSON.stringify(body) }),
  deleteImChannel: (cid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/im/channels/${encodeURIComponent(cid)}`, { method: 'DELETE' }),

  // Argi IM P0 合规风控治理（应急静默 / 实名门禁 / 第三方审核 / 敏感词库 / 审核日志 / 举报工单 / 租户与账号状态）
  getImCompliance: (tenant_id?: string) =>
    req<{ config: any; tenants: any[]; users: any[] }>(`/api/im/admin/compliance${qs({ tenant_id })}`),
  saveImCompliance: (body: any) =>
    req<{ config: any }>('/api/im/admin/compliance', { method: 'PUT', body: JSON.stringify(body) }),
  updateTenantImPolicy: (tid: string, body: any) =>
    req<{ tenant: any }>(`/api/im/admin/tenants/${encodeURIComponent(tid)}/im-policy`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateUserImStatus: (uid: string, body: { im_status?: string; real_name_status?: string }) =>
    req<{ user: any }>(`/api/im/admin/users/${encodeURIComponent(uid)}/im-status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  listModerationRules: (tenant_id?: string) =>
    req<{ items: any[]; total: number }>(`/api/im/admin/moderation-rules${qs({ tenant_id })}`),
  createModerationRule: (body: any) =>
    req<{ item: any }>('/api/im/admin/moderation-rules', { method: 'POST', body: JSON.stringify(body) }),
  updateModerationRule: (rid: string, body: any) =>
    req<{ item: any }>(`/api/im/admin/moderation-rules/${encodeURIComponent(rid)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteModerationRule: (rid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/im/admin/moderation-rules/${encodeURIComponent(rid)}`, {
      method: 'DELETE',
    }),
  listModerationLogs: (params?: { tenant_id?: string; limit?: number }) =>
    req<{ items: any[]; total: number }>(`/api/im/admin/moderation-logs${qs(params || {})}`),
  listImReports: (params?: { tenant_id?: string; status?: string }) =>
    req<{ items: any[]; total: number }>(`/api/im/admin/reports${qs(params || {})}`),
  resolveImReport: (rid: string, body: { status: string; action_taken: string; handle_note?: string }) =>
    req<{ item: any }>(`/api/im/admin/reports/${encodeURIComponent(rid)}/resolve`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listScheduledJobs: (tenant_id?: string) => req<{ items: any[]; total: number }>(`/api/im/scheduled-jobs${qs({ tenant_id })}`),
  createScheduledJob: (body: any) => req<{ item: any }>('/api/im/scheduled-jobs', { method: 'POST', body: JSON.stringify(body) }),
  updateScheduledJob: (jid: string, body: any) =>
    req<{ item: any }>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteScheduledJob: (jid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}`, { method: 'DELETE' }),
  runScheduledJobNow: (jid: string) =>
    req<any>(`/api/im/scheduled-jobs/${encodeURIComponent(jid)}/run-now`, { method: 'POST' }),

  broadcastNotification: (body: { title: string; body: string; kind?: string; link?: string; tenant_id?: string }) =>
    req<{ item: any }>('/api/notifications/broadcast', { method: 'POST', body: JSON.stringify(body) }),

  // 外部 IM 渠道治理（飞书 / 企微 / 钉钉 / Telegram / Slack / Discord / 自定义）
  getImConnectorPolicy: () => req<{ policy: any; providers: any[] }>('/api/im/connectors/policy'),
  updateImConnectorPolicy: (body: { allow_personal_connectors: boolean; allowed_providers: string[] }) =>
    req<{ policy: any }>('/api/im/connectors/policy', { method: 'PUT', body: JSON.stringify(body) }),
  listImConnectors: (tenant_id?: string, include_all_personal = true) =>
    req<{ items: any[]; total: number; policy?: any }>(
      `/api/im/connectors${qs({ tenant_id, include_all_personal: include_all_personal ? '1' : undefined })}`,
    ),
  createImConnector: (body: any) => req<{ item: any }>('/api/im/connectors', { method: 'POST', body: JSON.stringify(body) }),
  updateImConnector: (cid: string, body: any) =>
    req<{ item: any }>(`/api/im/connectors/${encodeURIComponent(cid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteImConnector: (cid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/im/connectors/${encodeURIComponent(cid)}`, { method: 'DELETE' }),
  testImConnector: (cid: string, body?: any) =>
    req<any>(`/api/im/connectors/${encodeURIComponent(cid)}/test`, { method: 'POST', body: JSON.stringify(body || {}) }),
  listImConnectorLogs: (cid: string, limit = 40) =>
    req<{ items: any[]; total: number }>(`/api/im/connectors/${encodeURIComponent(cid)}/logs?limit=${limit}`),

  // ==================== 三期：知识库/飞书、邮件管家、Odoo ERP、进化实验室 ====================
  getFeishuConfig: () => req<{ config: any }>('/api/kb/feishu-config'),
  saveFeishuConfig: (body: any) => req<{ config: any }>('/api/kb/feishu-config', { method: 'PUT', body: JSON.stringify(body) }),
  testFeishuConnection: (body?: any) => req<any>('/api/kb/feishu-test', { method: 'POST', body: JSON.stringify(body || {}) }),
  listKbSpaces: (tenant_id?: string, include_all_personal = true) =>
    req<{ items: any[]; total: number; site_articles_count?: number; counts?: Record<string, number> }>(
      `/api/kb/spaces${qs({ tenant_id, include_all_personal: include_all_personal ? '1' : undefined })}`,
    ),
  createKbSpace: (body: any) => req<{ item: any }>('/api/kb/spaces', { method: 'POST', body: JSON.stringify(body) }),
  deleteKbSpace: (sid: string) => req<{ id: string; deleted: boolean }>(`/api/kb/spaces/${encodeURIComponent(sid)}`, { method: 'DELETE' }),
  syncKbSpaceFeishu: (sid: string) => req<any>(`/api/kb/spaces/${encodeURIComponent(sid)}/sync-feishu`, { method: 'POST' }),
  listKbDocuments: (params?: { space_id?: string; q?: string; tenant_id?: string; scope?: string; include_all_personal?: string }) =>
    req<{ items: any[]; total: number }>(`/api/kb/documents${qs(params || {})}`),
  saveKbDocument: (body: any) => req<{ item: any }>('/api/kb/documents', { method: 'POST', body: JSON.stringify(body) }),
  deleteKbDocument: (did: string) => req<{ id: string; deleted: boolean }>(`/api/kb/documents/${encodeURIComponent(did)}`, { method: 'DELETE' }),
  retrieveKb: (body: { query: string; scope?: string; top_k?: number }) =>
    req<{ items: any[]; total: number }>('/api/kb/retrieve', { method: 'POST', body: JSON.stringify(body) }),

  autoDetectMailServer: (email: string) => req<any>('/api/mail/auto-detect', { method: 'POST', body: JSON.stringify({ email }) }),
  getPlatformSmtp: () => req<{ config: any }>('/api/mail/platform-smtp'),
  savePlatformSmtp: (body: any) => req<{ config: any }>('/api/mail/platform-smtp', { method: 'PUT', body: JSON.stringify(body) }),
  testPlatformSmtp: (body?: any) => req<any>('/api/mail/platform-smtp/test', { method: 'POST', body: JSON.stringify(body || {}) }),
  listMailAccounts: (tenant_id?: string) => req<{ items: any[]; total: number }>(`/api/mail/accounts${qs({ tenant_id })}`),
  createMailAccount: (body: any) => req<{ item: any; auto_detected?: any }>('/api/mail/accounts', { method: 'POST', body: JSON.stringify(body) }),
  deleteMailAccount: (aid: string) => req<{ id: string; deleted: boolean }>(`/api/mail/accounts/${encodeURIComponent(aid)}`, { method: 'DELETE' }),
  testMailAccount: (aid: string) => req<any>(`/api/mail/accounts/${encodeURIComponent(aid)}/test`, { method: 'POST' }),
  syncMailAccount: (aid: string) => req<any>(`/api/mail/accounts/${encodeURIComponent(aid)}/sync`, { method: 'POST' }),
  listMailMessages: (params?: { account_id?: string; folder?: string; tenant_id?: string }) =>
    req<{ items: any[]; total: number }>(`/api/mail/messages${qs(params || {})}`),
  approveSendMail: (mid: string, decision: 'approve' | 'reject', note = '') =>
    req<any>(`/api/mail/messages/${encodeURIComponent(mid)}/approve-send`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  getOdooConfig: () => req<{ config: any }>('/api/odoo/config'),
  saveOdooConfig: (body: any) => req<{ config: any }>('/api/odoo/config', { method: 'PUT', body: JSON.stringify(body) }),
  testOdooConnection: (body?: any) => req<any>('/api/odoo/test', { method: 'POST', body: JSON.stringify(body || {}) }),
  queryOdoo: (body: { model: string; domain?: any[]; fields?: string[]; limit?: number }) =>
    req<any>('/api/odoo/query', { method: 'POST', body: JSON.stringify(body) }),
  listOdooWriteApprovals: () => req<{ items: any[]; total: number }>('/api/odoo/write-approvals'),
  decideOdooWrite: (aprId: string, decision: 'approve' | 'reject', note = '') =>
    req<any>(`/api/odoo/write-approve/${encodeURIComponent(aprId)}`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  listEvolutionProposals: (params?: { status?: string; tenant_id?: string }) =>
    req<{ items: any[]; total: number; guardrail: string }>(`/api/evolution/proposals${qs(params || {})}`),
  createEvolutionProposal: (body: any) =>
    req<{ item: any }>('/api/evolution/proposals', { method: 'POST', body: JSON.stringify(body) }),
  runEvolutionRetrospective: (focus?: string) =>
    req<{ item: any; analyzed_runs: number }>('/api/evolution/retrospective', {
      method: 'POST',
      body: JSON.stringify({ focus: focus || '' }),
    }),
  sandboxCompareProposal: (pid: string, sandbox_prompt?: string) =>
    req<{ item: any }>(`/api/evolution/proposals/${encodeURIComponent(pid)}/sandbox-compare`, {
      method: 'POST',
      body: JSON.stringify({ sandbox_prompt: sandbox_prompt || '' }),
    }),
  publishEvolutionProposal: (pid: string) =>
    req<{ item: any }>(`/api/evolution/proposals/${encodeURIComponent(pid)}/publish`, { method: 'POST' }),
  rollbackEvolutionProposal: (pid: string) =>
    req<{ item: any }>(`/api/evolution/proposals/${encodeURIComponent(pid)}/rollback`, { method: 'POST' }),
  deleteEvolutionProposal: (pid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/evolution/proposals/${encodeURIComponent(pid)}`, { method: 'DELETE' }),

  // ==================== 独立沙箱「进化实验室」V2（仅超管） ====================
  getEvoLabOverview: () =>
    req<{
      config: any;
      baseline: any;
      rules_count: number;
      enabled_rules_count: number;
      runs_count: number;
      ready_reviews_count: number;
      guardrails: string[];
    }>('/api/evo-lab/overview'),
  saveEvoLabConfig: (body: Record<string, any>) =>
    req<{ config: any }>('/api/evo-lab/config', { method: 'PUT', body: JSON.stringify(body) }),
  probeEvoLabModel: (body?: Record<string, any>) =>
    req<{ ok: boolean; model?: string; ms?: number; reply?: string; error?: string }>('/api/evo-lab/config/probe', {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  syncEvoLabBaseline: () =>
    req<{ baseline: any }>('/api/evo-lab/baseline/sync', { method: 'POST' }),
  getEvoLabRepoTree: (path = '') =>
    req<{ path: string; items: Array<{ name: string; path: string; type: 'dir' | 'file'; size: number }> }>(
      `/api/evo-lab/repo/tree${qs({ path })}`,
    ),
  getEvoLabRepoFile: (path: string) =>
    req<{ path: string; size: number; truncated: boolean; content: string }>(
      `/api/evo-lab/repo/file${qs({ path })}`,
    ),
  listEvoLabRules: () => req<{ items: any[]; total: number }>('/api/evo-lab/rules'),
  createEvoLabRule: (body: { category: string; title: string; content: string; priority?: number; enabled?: boolean }) =>
    req<{ item: any }>('/api/evo-lab/rules', { method: 'POST', body: JSON.stringify(body) }),
  updateEvoLabRule: (rid: string, body: Record<string, any>) =>
    req<{ item: any }>(`/api/evo-lab/rules/${encodeURIComponent(rid)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteEvoLabRule: (rid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/evo-lab/rules/${encodeURIComponent(rid)}`, { method: 'DELETE' }),
  listEvoLabRuns: (status?: string) =>
    req<{ items: any[]; total: number }>(`/api/evo-lab/runs${qs({ status })}`),
  getEvoLabRun: (runId: string) =>
    req<{ item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}`),
  startEvoLabRun: (body: { title: string; goal: string; scope_paths?: string[]; model_source?: string; model_name?: string }) =>
    req<{ item: any }>('/api/evo-lab/runs', { method: 'POST', body: JSON.stringify(body) }),
  continueEvoLabRun: (runId: string, body: { message: string; scope_paths?: string[]; model_source?: string; model_name?: string }) =>
    req<{ item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}/continue`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  rollbackEvoLabRun: (runId: string, commit_sha = '') =>
    req<{ item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}/rollback`, {
      method: 'POST',
      body: JSON.stringify({ commit_sha }),
    }),
  cancelEvoLabRun: (runId: string) =>
    req<{ item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST' }),
  reviewEvoLabRun: (runId: string, decision: 'approve' | 'discard') =>
    req<{ item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),
  deleteEvoLabRun: (runId: string) =>
    req<{ id: string; deleted: boolean }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}`, { method: 'DELETE' }),
  buildEvoLabPreview: (runId: string, portal: 'workbench' | 'im' | 'community' | 'admin' = 'workbench') =>
    req<{ preview: any; item: any }>(`/api/evo-lab/runs/${encodeURIComponent(runId)}/preview/build`, {
      method: 'POST',
      body: JSON.stringify({ portal }),
    }),
  downloadEvoLabPatch: async (runId: string) => {
    const token = localStorage.getItem('argiai_auth_token') || localStorage.getItem('argiai_token') || '';
    const resp = await fetch(`/api/evo-lab/runs/${encodeURIComponent(runId)}/patch`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) throw new Error('下载补丁失败');
    return await resp.text();
  },

  // ==================== 计费、积分钱包、模型倍率、卡密与多渠道支付（Schema v9） ====================
  getBillingOverview: (params?: { tenant_id?: string; days?: number }) =>
    req<{ summary: any; daily: any[]; billing_config: any; payment_channels: any }>(
      `/api/admin/billing/overview${qs(params || {})}`,
    ),
  getBillingConfig: () =>
    req<{ billing_config: any; payment_channels: any }>('/api/admin/billing/config'),
  saveBillingConfig: (body: { billing_config?: Record<string, any>; payment_channels?: Record<string, any> }) =>
    req<{ billing_config: any; payment_channels: any }>('/api/admin/billing/config', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  autoPriceModels: (profit_margin = 1.5) =>
    req<{ ok: boolean; updated: number; items: any[] }>('/api/admin/billing/models/auto-price', {
      method: 'POST',
      body: JSON.stringify({ profit_margin }),
    }),
  updateModelBilling: (
    modelKey: string,
    body: { billing_mode?: string; input_multiplier?: number; output_multiplier?: number; fixed_credits?: number },
  ) =>
    req<{ item: any }>(`/api/admin/billing/models/${encodeURI(modelKey)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  listBillingPackages: () => req<{ items: any[]; total: number }>('/api/admin/billing/packages'),
  upsertBillingPackage: (body: any) =>
    req<{ item: any }>('/api/admin/billing/packages', { method: 'POST', body: JSON.stringify(body) }),
  deleteBillingPackage: (pid: string) =>
    req<{ id: string; deleted: boolean }>(`/api/admin/billing/packages/${encodeURIComponent(pid)}`, {
      method: 'DELETE',
    }),
  listBillingOrders: (params?: { tenant_id?: string; status?: string; channel?: string; limit?: number }) =>
    req<{ items: any[]; total: number }>(`/api/admin/billing/orders${qs(params || {})}`),
  approveManualOrder: (orderNo: string) =>
    req<any>(`/api/admin/billing/orders/${encodeURIComponent(orderNo)}/approve-manual`, { method: 'POST' }),
  refundBillingOrder: (orderNo: string, note = '') =>
    req<any>(`/api/admin/billing/orders/${encodeURIComponent(orderNo)}/refund`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),
  listBillingWallets: (tenant_id?: string) =>
    req<{ items: any[]; total: number }>(`/api/admin/billing/wallets${qs({ tenant_id })}`),
  adjustUserWallet: (body: { user_id: string; delta_credits: number; bucket: 'grant' | 'paid'; note?: string }) =>
    req<any>('/api/admin/billing/wallets/adjust', { method: 'POST', body: JSON.stringify(body) }),
  listBillingLedger: (params?: { tenant_id?: string; user_id?: string; tx_type?: string; limit?: number }) =>
    req<{ items: any[]; total: number }>(`/api/admin/billing/ledger${qs(params || {})}`),
  listRedemptionCodes: (params?: { batch_no?: string; status?: string; limit?: number }) =>
    req<{ items: any[]; total: number }>(`/api/admin/billing/redemption-codes${qs(params || {})}`),
  createRedemptionCodes: (body: { credits: number; count: number; max_uses?: number; expires_at?: string; note?: string }) =>
    req<{ batch_no: string; items: any[]; total: number; csv: string }>('/api/admin/billing/redemption-codes', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeRedemptionCode: (cid: string) =>
    req<{ id: string; revoked: boolean }>(`/api/admin/billing/redemption-codes/${encodeURIComponent(cid)}/revoke`, {
      method: 'POST',
    }),
  getSecurityMetrics: () => req<any>('/api/admin/security/metrics'),
  unlockSecurityLocks: () => req<{ unlocked: number; metrics: any }>('/api/admin/security/unlock', { method: 'POST' }),
  getEnginesConfig: () => req<{ default_runner: 'hermes' | 'octop' | 'direct'; engines: any[]; octop: { endpoint: string; has_bearer: boolean; timeout_s: number }; memory_shared_across_engines: boolean }>('/api/engines/config'),
  saveEnginesConfig: (body: { default_runner?: string; octop_endpoint?: string; octop_bearer?: string; octop_timeout_s?: number }) =>
    req<any>('/api/engines/config', { method: 'PUT', body: JSON.stringify(body) }),
  listLabBenchmarks: () => req<{ items: any[]; default_runner: string }>('/api/evo-lab/benchmarks'),
  runLabBenchmark: (body: { prompt: string; targets: Array<{ runner: string; model_key?: string; label?: string }>; file_refs?: string[]; use_memory?: boolean }) =>
    req<any>('/api/evo-lab/benchmark', { method: 'POST', body: JSON.stringify(body) }),
};
