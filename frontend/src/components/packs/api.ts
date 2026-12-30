import { request } from '../../lib/api';

export type Connector = 'csv' | 'manual';
export type Workflow = {
  id: string;
  name: string;
  action: 'preview' | 'manual_handoff';
  template: string;
};
export interface Manifest {
  menus: string[];
  roles: string[];
  knowledge_scopes: ('site' | 'workspace' | 'instance')[];
  connectors: Connector[];
  workflows: Workflow[];
}
type Status = 'active' | 'revoked' | 'expired';
export interface Pack {
  id: string;
  slug: string;
  name: string;
  description: string;
  listed: boolean;
  active_version: string;
  versions: { version: string; manifest: Manifest }[];
}
export interface Installation {
  workspace_id: string;
  entitlement_id: string;
  market: string;
  currency: string;
  connectors: Connector[];
  mapping: { input: string };
  workflow_id: string;
  approver_id: string;
}
export interface Instance extends Installation {
  id: string;
  tenant_id: string;
  pack_id: string;
  name: string;
  version: string;
  manifest: Manifest;
  status: Status;
}
export interface Catalog {
  packs: Pack[];
  entitlements: {
    id: string;
    pack_id: string;
    tenant_id: string;
    version: string;
    grant_id: string;
    kind: 'trial' | 'contract';
    expires_at: string | null;
    status: Status;
  }[];
  workspaces: { id: string; name: string; is_default: boolean; member_ids: string[] }[];
  instances: Instance[];
  members: { id: string; name: string }[];
  approvers: { id: string; name: string }[];
  can_manage: boolean;
}

type TaskStatus = 'WAITING_APPROVAL' | 'SUCCEEDED' | 'REJECTED' | 'INVALIDATED' | 'UNKNOWN_EXTERNAL_RESULT' | 'FAILED';
interface Revision {
  revision: number;
  status: TaskStatus;
  created_at: string;
  decided_at?: string | null;
  note: string;
  payload_hash: string;
}
export interface PackTask extends Revision {
  id: string;
  title: string;
  workflow_id: string;
  action: Workflow['action'];
  version: string;
  target: string;
  input: string;
  budget: number;
  intent_id: string;
  expires_at: string;
  updated_at: string;
  output: string;
  evidence: string;
  can_decide: boolean;
  can_revise: boolean;
  can_reconcile: boolean;
  preview: string;
  history?: Revision[];
}

export interface DemoSkuFactCard {
  verified_claims: string[];
  forbidden_claims: string[];
  assets_ready: string[];
  version: number;
  source: string;
}

export interface DemoSku {
  sku_id: string;
  name: string;
  category: string;
  price: string;
  prior_7d_qty?: number | null;
  sales_7d_qty: number | null;
  sales_7d_cny: number | null;
  sales_change_pct: number | null;
  margin_pct: number | null;
  refund_rate_pct: number | null;
  stock_qty: number;
  dos_days: number | null;
  status: 'sales_drop' | 'low_stock' | 'high_refund' | 'healthy' | 'insufficient_data';
  alerts: string[];
  missing: string[];
  alert_title: string;
  alert_reason: string;
  fact_card: DemoSkuFactCard;
}

export interface DemoDeliverable {
  id: string;
  workflow_id: string;
  sku_id: string;
  sku_name: string;
  title: string;
  target: string;
  actor_name: string;
  status: 'WAITING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'INVALIDATED';
  can_approve: boolean;
  can_revise: boolean;
  can_send: boolean;
  project_id?: string;
  project_version?: number;
  project_deliverable_id?: string;
  custom_note?: string;
  generation_mode?: 'template' | 'live_ai';
  generation?: { model: string; billing_source: string; elapsed_ms: number; credits_charged: number };
  fact_card_snapshot?: DemoSkuFactCard;
  revision: number;
  payload_hash: string;
  content: string;
  note: string;
  decided_by: string;
  decided_at: string;
  im_channel_id: string;
  im_message_id: string;
  is_demo_sample: boolean;
  created_at: string;
  updated_at: string;
  history: Array<{ content?: string; revision: number; status: string; payload_hash: string; note: string; at: string }>;
}

export interface WorkOrder {
  id: string;
  name: string;
  project_id: string;
  project_name: string;
  contract: string;
  material: string;
  drawing: string;
  boq: string;
  budget_cny: number;
  planned_qty: number;
  reported_qty: number;
  accepted_qty: number;
  unit: string;
  team: string;
  status: '待验收' | '材料未齐' | '施工中' | '已验收';
  alert_title: string;
  alert_reason: string;
  workflow_id: string;
}

export interface PackDemoState {
  work_orders?: WorkOrder[];
  can_run: boolean;
  can_reset: boolean;
  can_edit_facts: boolean;
  pack_slug: string;
  pack_name: string;
  is_demo_sample: boolean;
  sample_badge: string;
  brand_name: string;
  channels: string[];
  kpis: Array<{ id: string; label: string; value: string; sub: string; trend: string; highlight?: boolean }>;
  digital_employees: Array<{ id: string; handle: string; name: string; role: string; color: string; status: string }>;
  skus: DemoSku[];
  recent_orders: Array<{
    order_id: string;
    channel: string;
    sku_id: string;
    qty: number;
    refund_cny?: number | null;
    net_cny: number;
    margin_cny: number;
    attribution: string;
    status: string;
  }>;
  workflows: Array<{ id: string; name: string; owner_role: string; badge: string; summary: string; steps: string[] }>;
  deliverables: DemoDeliverable[];
  updated_at?: string;
}

export type Article = { scope: Manifest['knowledge_scopes'][number]; title: string; text: string };
const instances = '/api/packs/instances';
const path = (id: string) => instances + '/' + encodeURIComponent(id);
const action = (id: string, taskId: string, verb: string) => path(id) + '/tasks/' + encodeURIComponent(taskId) + '/' + verb;
const post = <T,>(url: string, body: object) => request<T>(url, { method: 'POST', body: JSON.stringify(body) });

export const packs = {
  catalog: () => request<Catalog>('/api/packs'),
  demo: (slug = 'ai-hardware') =>
    request<{
      demo: PackDemoState;
      im_groups: Array<{ id: string; name: string; kind: string }>;
      projects: Array<{ id: string; name: string }>;
    }>(`/api/packs/demo/${encodeURIComponent(slug)}`),
  demoRun: (
    slug: string,
    body: { workflow_id: string; sku_id: string; custom_note?: string; use_live_ai?: boolean; project_id?: string },
  ) => post<{ deliverable: DemoDeliverable; demo: PackDemoState }>(`/api/packs/demo/${encodeURIComponent(slug)}/run`, body),
  demoRevise: (slug: string, deliverableId: string, content: string, reason: string, payload_hash: string) =>
    post<{ deliverable: DemoDeliverable; demo: PackDemoState }>(
      `/api/packs/demo/${encodeURIComponent(slug)}/deliverables/${encodeURIComponent(deliverableId)}/revise`,
      { content, reason, payload_hash },
    ),
  demoDecide: (slug: string, deliverableId: string, decision: 'approve' | 'reject', payload_hash: string, note = '') =>
    post<{ deliverable: DemoDeliverable; demo: PackDemoState }>(
      `/api/packs/demo/${encodeURIComponent(slug)}/deliverables/${encodeURIComponent(deliverableId)}/decide`,
      { decision, payload_hash, note },
    ),
  demoPushIm: (slug: string, deliverableId: string, channel_id: string, payload_hash: string) =>
    post<{ ok: boolean; channel_id: string; channel_name: string; message_id: string; deliverable: DemoDeliverable; demo: PackDemoState }>(
      `/api/packs/demo/${encodeURIComponent(slug)}/deliverables/${encodeURIComponent(deliverableId)}/push-im`,
      { channel_id, payload_hash },
    ),
  demoUpdateFactCard: (slug: string, skuId: string, verified_claims: string[], forbidden_claims: string[], version: number) =>
    post<{ sku: DemoSku; demo: PackDemoState; invalidated_count: number }>(
      `/api/packs/demo/${encodeURIComponent(slug)}/skus/${encodeURIComponent(skuId)}/fact-card`,
      { verified_claims, forbidden_claims, version },
    ),
  demoReset: (slug = 'ai-hardware') =>
    post<{ demo: PackDemoState }>(`/api/packs/demo/${encodeURIComponent(slug)}/reset`, {}),
  selfTrial: (pack_id: string, version: string, days = 14) =>
    post<{ entitlement: Catalog['entitlements'][number] }>('/api/packs/self-trial', { pack_id, version, days }),
  requestAccess: (pack_id: string, note = '') =>
    post<{ ok: boolean; notified: number }>('/api/packs/request-access', { pack_id, note }),
  createSpace: (name: string, member_ids: string[]) =>
    post<{ workspace: Catalog['workspaces'][number] }>('/api/packs/workspaces', { name, member_ids }),
  install: (body: Installation) => post<{ instance: Instance }>(instances, body),
  context: (id: string) => request<{ instance: Instance }>(path(id)),
  knowledge: (id: string, q: string) =>
    request<{ items: Article[]; can_manage: boolean }>(path(id) + '/knowledge?q=' + encodeURIComponent(q)),
  addArticle: (id: string, body: Article) => post(path(id) + '/knowledge', body),
  tasks: (id: string) => request<{ items: PackTask[] }>(path(id) + '/tasks'),
  run: (id: string, workflow_id: string, input: string, action_key: string, budget = 0, ttl_minutes = 60, csv_column?: string) =>
    post<{ task: PackTask }>(path(id) + '/tasks', { workflow_id, input, action_key, budget, ttl_minutes, csv_column }),
  revise: (id: string, task: PackTask, input: string, budget: number, ttl_minutes: number) =>
    post<{ task: PackTask }>(action(id, task.id, 'revise'), { revision: task.revision, input, budget, ttl_minutes }),
  decide: (id: string, task: PackTask, decision: 'approve' | 'reject', note: string) =>
    post<{ task: PackTask }>(action(id, task.id, 'decide'), {
      intent_id: task.intent_id, payload_hash: task.payload_hash, decision, note,
    }),
  reconcile: (id: string, task: PackTask, outcome: 'succeeded' | 'failed', evidence: string) =>
    post<{ task: PackTask }>(action(id, task.id, 'reconcile'), { intent_id: task.intent_id, outcome, evidence }),
};

export const newActionKey = () =>
  'web-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

export interface ContextQuickPrompt {
  id: string;
  label: string;
  mode: 'report' | 'alerts' | 'create_task';
  text: string;
}

export interface ContextLiveSummary {
  label: string;
  metrics: { k: string; v: string }[];
  pending_approvals: number;
  alerts_count: number;
  quick_prompts: ContextQuickPrompt[];
}

export interface ContextImMessage {
  id: string;
  channel_id: string;
  sender_type: 'user' | 'bot' | 'system';
  sender_id: string;
  sender_name: string;
  sender_avatar?: string;
  content: string;
  created_at: string;
  msg_type?: string;
  recalled?: boolean;
  meta?: Record<string, any>;
}

export interface ContextImGroupResponse {
  channel: { id: string; name: string; description?: string; member_ids?: string[]; bot_ids?: string[] };
  messages: ContextImMessage[];
  live_summary: ContextLiveSummary;
}

export const contextIm = {
  ensureGroup: (body: {
    context_type: 'pack_demo' | 'pack_instance' | 'project';
    context_id: string;
    workspace_id?: string;
    scope_id?: string;
    title?: string;
  }) => post<ContextImGroupResponse>('/api/im/context/ensure-group', body),

  dispatch: (body: {
    channel_id: string;
    context_type: 'pack_demo' | 'pack_instance' | 'project';
    context_id: string;
    scope_id?: string;
    content: string;
    auto_reply?: boolean;
    action_mode?: 'auto' | 'report' | 'alerts' | 'create_task' | 'chat_only';
    file_refs?: string[];
  }) =>
    post<{
      user_message: ContextImMessage;
      bot_message: ContextImMessage | null;
      created_task: { id: string; title: string; status: string } | null;
      messages: ContextImMessage[];
      live_summary: ContextLiveSummary;
    }>('/api/im/context/dispatch', body),

  listMembers: (channelId: string) =>
    request<{ items: Array<{ member_type: string; member_id: string; name: string; role?: string; role_title?: string }>; total: number }>(
      `/api/im/channels/${encodeURIComponent(channelId)}/members`,
    ),

  orgContacts: () =>
    request<{
      tenant_name: string;
      users: Array<{ id: string; username: string; display_name: string; department?: string; job_title?: string }>;
      bots: Array<{ id: string; handle: string; name: string; role_title?: string }>;
    }>('/api/im/contacts/org'),

  addMembers: (channelId: string, body: { user_ids?: string[]; bot_ids?: string[] }) =>
    post<{ ok: boolean }>(`/api/im/channels/${encodeURIComponent(channelId)}/members`, body),

  syncApprovals: (body: { channel_id: string; pack_slug: string }) =>
    post<{ pushed: string[]; count: number; messages: ContextImMessage[] }>('/api/im/context/sync-approvals', body),

  decideApproval: (body: {
    pack_slug: string;
    deliverable_id: string;
    decision: 'approve' | 'reject';
    payload_hash: string;
    channel_id: string;
    message_id: string;
    note?: string;
  }) => post<{ ok: boolean; deliverable: DemoDeliverable }>('/api/im/pack-approval/decide', body),
};

export interface LanyunOrderItem {
  id: string;
  title: string;
  industry: string;
  city: string;
  budget_text: string;
  requirement: string;
  ai_draft: string;
  source_portal: string;
  status: string;
  status_label: string;
  created_by: string;
  created_at: string;
}

export const lanyunApi = {
  aiAssist: (body: {
    prompt: string;
    mode?: 'auto' | 'find_job' | 'post_job' | 'guide' | 'learn';
    file_refs?: string[];
    industry?: string;
    city?: string;
  }) =>
    post<{ ok: boolean; mode: string; reply: string; model: string; elapsed_ms: number; file_refs: string[] }>(
      '/api/lanyun/ai-assist',
      body,
    ),

  listOrders: () => request<{ items: LanyunOrderItem[]; total: number }>('/api/lanyun/orders'),

  createOrder: (body: {
    title: string;
    industry?: string;
    city?: string;
    budget_text?: string;
    requirement?: string;
    ai_draft?: string;
    source_portal?: string;
  }) => post<{ ok: boolean; item: LanyunOrderItem }>('/api/lanyun/orders', body),
};
