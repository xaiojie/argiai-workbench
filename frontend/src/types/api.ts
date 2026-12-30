export interface AuthMe {
  authenticated: boolean;
  user_id?: string;
  subject: string;
  tenant_id?: string;
  tenant_name?: string;
  role_id?: string;
  role_name?: string;
  permissions?: string[];
  is_super_admin?: boolean;
  can_access_admin?: boolean;
  can_auto_approve?: boolean;
  can_use_host_hermes?: boolean;
  display_name?: string;
  avatar_color?: string;
  avatar_url?: string;
  role_title?: string;
  credits_balance?: number;
  billing_enabled?: boolean;
  credits_exempt?: boolean;
  features?: Record<string, boolean>;
  auth_enabled: boolean;
}

export interface UserProfile {
  id?: string;
  account: string;
  tenant_name?: string;
  role_name?: string;
  display_name: string;
  role_title: string;
  bio: string;
  avatar_color: string;
  avatar_url?: string;
  email?: string;
  credits_balance?: number;
  paid_credits?: number;
  grant_credits?: number;
  billing_enabled?: boolean;
  credits_exempt?: boolean;
  preferences?: Record<string, any>;
}

export interface UnifiedProfilePayload {
  profile: UserProfile;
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
  enrollments: Array<{ route: string; title: string; kind: string; note: string; state: string; created_at: string }>;
}

export interface HealthSummary {
  ok: boolean;
  name: string;
  version: string;
  at: string;
  db: boolean;
  files: { name: string; ok: boolean; detail: string };
  hermes: { name: string; ok: boolean; detail: string; ms: number };
  octop?: { name: string; ok: boolean; detail: string; mode?: string; ms: number };
  direct: { name: string; ok: boolean; detail: string; ms: number };
  skills: { name: string; ok: boolean; total: number; enabled: number };
  mcp: { name: string; ok: boolean; enabled_servers: number; total_servers: number };
  default_runner: 'hermes' | 'octop' | 'direct';
  stats: {
    sessions: number;
    tasks: number;
    runs: number;
    running_runs: number;
    pending_approvals: number;
    artifacts: number;
    memories: number;
  };
}

export type ApprovalMode = 'high_risk' | 'always' | 'auto';

export interface Session {
  id: string;
  title: string;
  task_id: string;
  project_id?: string;
  runner: 'hermes' | 'octop' | 'direct';
  model_key?: string;
  approval_mode?: ApprovalMode;
  created_at: string;
  updated_at: string;
}

export interface AvailableModelItem {
  id: string;
  provider_id: string;
  provider_name: string;
  provider_icon: string;
  model_id: string;
  display_name: string;
  icon: string;
  group_name: string;
  capabilities: string[];
  context_length: number;
  is_default: boolean;
  billing_mode?: 'token' | 'per_call' | 'free';
  input_multiplier?: number;
  output_multiplier?: number;
  fixed_credits?: number;
}

export interface AvailableModelProvider {
  id: string;
  name: string;
  icon: string;
  is_default: boolean;
  models: AvailableModelItem[];
}

export interface AvailableModelsCatalog {
  default_model_key: string;
  tenant_override: boolean;
  providers: AvailableModelProvider[];
  items: AvailableModelItem[];
  user_preferences?: {
    source_mode: 'platform' | 'tenant' | 'personal';
    strategy: string;
    manual_model_key?: string;
    allow_platform_fallback?: boolean;
    multimodal_slots?: Record<string, string>;
  };
  personal_providers?: Array<{
    id: string;
    name: string;
    default_model: string;
    models: string[];
    enabled: boolean;
    is_default: boolean;
  }>;
  tenant_byok_available?: boolean;
  tenant_byok_model?: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  task_id: string;
  run_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoning?: string;
  refs?: string[];
  created_at: string;
}

export interface ToolTraceItem {
  tool: string;
  phase: string;
  ok: boolean;
  preview?: string;
  args?: any;
  auto_passed?: boolean;
}

export interface RunRecord {
  id: string;
  session_id: string;
  task_id: string;
  runner: string;
  model: string;
  status: 'queued' | 'running' | 'waiting_approval' | 'succeeded' | 'failed' | 'rejected' | 'stopped';
  kind: string;
  prompt: string;
  started_at: string;
  ended_at: string | null;
  error: string | null;
  hermes_run_id: string;
}

export interface RunEvent {
  id?: string;
  seq: number;
  type: 'message' | 'authz' | 'reasoning' | 'delta' | 'tool' | 'confirmation' | 'receipt';
  at: string;
  actor: string;
  run_id: string;
  session_id?: string;
  task_id?: string;
  payload: Record<string, any>;
}

export interface Artifact {
  id: string;
  run_id: string;
  session_id: string;
  task_id: string;
  name: string;
  path: string;
  mime: string;
  size: number;
  created_at: string;
}

export interface ApprovalItem {
  id: string;
  run_id: string;
  session_id: string;
  task_id: string;
  subject: string;
  action: string;
  tool_name: string;
  risk_level: string;
  title: string;
  reason: string;
  args: Record<string, any>;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decision: string;
  decided_by: string;
  decided_note: string;
  created_at: string;
  decided_at: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  session_id: string;
  project_id?: string;
  status: string;
  runner: 'hermes' | 'direct';
  model: string;
  created_at: string;
  updated_at: string;
  latest_run?: RunRecord | null;
  artifacts_count?: number;
}

export interface FileItem {
  path: string;
  name: string;
  is_dir: boolean;
  size: number;
  mtime: string;
  mime: string;
}

export interface MemoryItem {
  id: string;
  scope: string;
  project_id?: string;
  bot_id?: string;
  category?: string;
  confidence?: number;
  hit_count?: number;
  last_used_at?: string;
  content: string;
  state: 'adopted' | 'cand' | 'revoked';
  source_ref: string;
  effective_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ModelPreset {
  id: string;
  name: string;
  base_url: string;
  env_key: string;
  note: string;
  models: Record<string, string>;
}

export interface ModelConfig {
  provider_id: string;
  base_url: string;
  model: string;
  api_key_masked: string;
  has_key: boolean;
  key_source: string;
  default_runner: 'hermes' | 'direct';
}

export interface SkillItem {
  id: string;
  name: string;
  display_name: string;
  description: string;
  category: string;
  version: string;
  source: string;
  readable_path: string;
  enabled: boolean;
  tags: string[];
}

export interface McpToolSchema {
  name: string;
  description: string;
  inputSchema?: Record<string, any>;
  is_write?: boolean;
}

export interface McpServerItem {
  name: string;
  transport: 'http' | 'sse' | 'stdio';
  url: string;
  command: string;
  args: string[];
  headers: Record<string, string>;
  env: Record<string, string>;
  enabled: boolean;
  description: string;
  scope?: 'platform' | 'tenant';
  tenant_id?: string;
  industry_scope?: 'all' | 'ai-hardware' | 'engineering' | 'custom';
  access_mode?: 'read_only' | 'read_write_with_approval';
  allowed_tools?: string[];
  write_tools?: string[];
  cached_tools?: McpToolSchema[];
  last_test_ok?: boolean | null;
  last_test_detail?: string;
  last_tested_at?: string;
}

export interface McpIndustryPreset {
  id: string;
  name: string;
  label: string;
  transport: 'http' | 'sse' | 'stdio';
  url: string;
  industry_scope: 'all' | 'ai-hardware' | 'engineering' | 'custom';
  access_mode: 'read_only' | 'read_write_with_approval';
  description: string;
}

export interface ErpNextConfig {
  enabled: boolean;
  url: string;
  api_key: string;
  api_secret: string;
  default_company: string;
  allowed_doctypes: string[];
  require_approval_for_write: boolean;
  has_key?: boolean;
  has_secret?: boolean;
  configured?: boolean;
}

export interface ErpNextDoctypeSchema {
  label: string;
  industry: string;
  default_fields: string[];
  required: string[];
  defaults: Record<string, any>;
  aliases: Record<string, string[]>;
}

export interface ErpNextMapPreview {
  doctype: string;
  row_count: number;
  source_columns: string[];
  resolved_mapping: Record<string, string>;
  unmapped_columns: string[];
  required_fields: string[];
  valid: boolean;
  errors: string[];
  records: Record<string, any>[];
  standard_csv: string;
}

export interface HermesParamItem {
  key: string;
  hermes_key: string;
  group: string;
  label: string;
  type: 'text' | 'number' | 'bool' | 'select';
  value: string | number | boolean;
  default: string | number | boolean;
  options: string[];
  source: 'hermes' | 'default';
}

export interface HermesStatus {
  available: boolean;
  gateway_ok: boolean;
  cli_ok: boolean;
  config_file_exists: boolean;
  endpoint: string;
  container: string;
  version: string;
  detail: string;
  skills: string;
  mcp: string;
  memory_status: string;
}
