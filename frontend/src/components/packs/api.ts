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

export type Article = { scope: Manifest['knowledge_scopes'][number]; title: string; text: string };
const instances = '/api/packs/instances';
const path = (id: string) => instances + '/' + encodeURIComponent(id);
const action = (id: string, taskId: string, verb: string) => path(id) + '/tasks/' + encodeURIComponent(taskId) + '/' + verb;
const post = <T,>(url: string, body: object) => request<T>(url, { method: 'POST', body: JSON.stringify(body) });

export const packs = {
  catalog: () => request<Catalog>('/api/packs'),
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
  run: (id: string, workflow_id: string, input: string, action_key: string, budget = 0, ttl_minutes = 60) =>
    post<{ task: PackTask }>(path(id) + '/tasks', { workflow_id, input, action_key, budget, ttl_minutes }),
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
