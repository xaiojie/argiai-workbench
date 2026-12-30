"""ArgiAI 统一持久化数据层（主生产引擎：MySQL 8.0+ / PyMySQL，本地单测兼容 SQLite WAL）。

涵盖 16 张核心与治理表：
- 多租户与 RBAC：tenants / roles / users / admin_audit_logs
- 核心业务（全量租户隔离）：sessions / tasks / runs / messages / receipts / artifacts / confirmations / memories
- 系统与安全：settings / idem / revoked_tokens / schema_meta
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from app.core.rbac import DEFAULT_FEATURES, DEFAULT_QUOTAS, DEFAULT_TENANT_ID, SYSTEM_ROLES
from app.store.billing_v9_ext import (
    BillingV9StoreMixin,
    MICRO_PER_CREDIT,
    credits_to_micro,
    infer_default_multipliers,
    micro_to_credits,
)
from app.store.im_v8_ext import ImV8StoreMixin, make_argi_id_candidate
from app.store.pack_ext import PACK_TABLES, PackStoreMixin
from app.store.pack_tasks import PackTaskMixin
from app.store.platform_ext import PlatformStoreMixin
from app.store.community_ops import COMMUNITY_OPS_TABLES, init_community_ops_schema
from app.store.evo_lab_ext import EVO_LAB_TABLES, init_evo_lab_schema
from app.store.im_p1p2_ext import IM_P1P2_TABLES, init_im_p1p2_schema
from app.store.solution_requests import init_solution_requests
from app.store.v12_ext import V12_TABLES, V12StoreMixin

SCHEMA_VERSION = "15"

# -------------------- SQLite DDL (local dev / unit tests) --------------------
SQLITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  plan TEXT NOT NULL DEFAULT 'enterprise',
  quota_json TEXT NOT NULL DEFAULT '{}',
  features_json TEXT NOT NULL DEFAULT '{}',
  config_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '*',
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  role_id TEXT NOT NULL DEFAULT 'member',
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role_title TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  avatar_color TEXT DEFAULT '#7C3AED',
  avatar_url TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  preferences_json TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  last_login_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  actor_id TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT DEFAULT '',
  summary TEXT NOT NULL,
  detail_json TEXT DEFAULT '{}',
  ip TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_id TEXT NOT NULL DEFAULT 'owner',
  title TEXT NOT NULL,
  task_id TEXT DEFAULT '',
  runner TEXT DEFAULT 'hermes',
  model_key TEXT DEFAULT '',
  approval_mode TEXT DEFAULT 'high_risk',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_id TEXT NOT NULL DEFAULT 'owner',
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  runner TEXT NOT NULL DEFAULT 'hermes',
  model TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_id TEXT NOT NULL DEFAULT 'owner',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  runner TEXT NOT NULL,
  model TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  kind TEXT DEFAULT 'chat',
  prompt TEXT DEFAULT '',
  started_at TEXT NOT NULL,
  ended_at TEXT,
  error TEXT,
  hermes_run_id TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  run_id TEXT DEFAULT '',
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  reasoning TEXT DEFAULT '',
  refs_json TEXT DEFAULT '[]',
  seq_no INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  run_id TEXT NOT NULL,
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  seq INTEGER NOT NULL,
  type TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT DEFAULT 'system',
  payload_json TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_run_seq ON receipts(run_id, seq);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  run_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  mime TEXT DEFAULT 'text/markdown',
  size INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS confirmations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  run_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  hermes_run_id TEXT DEFAULT '',
  hermes_approval_id TEXT DEFAULT '',
  subject TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  tool_name TEXT DEFAULT '',
  risk_level TEXT DEFAULT 'high',
  title TEXT NOT NULL,
  reason TEXT DEFAULT '',
  args_json TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING',
  decision TEXT DEFAULT '',
  decided_by TEXT DEFAULT '',
  decided_note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  decided_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_id TEXT NOT NULL DEFAULT 'owner',
  scope TEXT NOT NULL DEFAULT 'personal',
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'adopted',
  source_ref TEXT DEFAULT 'manual',
  effective_at TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  group_name TEXT NOT NULL,
  `key` TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (group_name, `key`)
);

CREATE TABLE IF NOT EXISTS idem (
  `key` TEXT NOT NULL,
  scope TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (`key`, scope)
);

CREATE TABLE IF NOT EXISTS schema_meta (
  `key` TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  exp INTEGER NOT NULL,
  username TEXT DEFAULT '',
  tenant_id TEXT DEFAULT '',
  reason TEXT DEFAULT 'logout',
  revoked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_contents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '*',
  module TEXT NOT NULL DEFAULT 'community',
  section_route TEXT NOT NULL DEFAULT '',
  source_route TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT '资讯',
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  body TEXT DEFAULT '',
  body_format TEXT NOT NULL DEFAULT 'html',
  cover_url TEXT DEFAULT '',
  link_url TEXT DEFAULT '',
  tags_json TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published',
  status_label TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  author TEXT DEFAULT '阿吉社区',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS token_usage (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT DEFAULT '',
  username TEXT DEFAULT 'owner',
  run_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  runner TEXT DEFAULT 'hermes',
  provider TEXT DEFAULT '',
  model TEXT DEFAULT '',
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cost_cny REAL NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'succeeded',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS model_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider_type TEXT NOT NULL DEFAULT 'openai',
  icon TEXT NOT NULL DEFAULT 'openai',
  base_url TEXT NOT NULL DEFAULT '',
  api_key TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0,
  sync_hermes INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  description TEXT DEFAULT '',
  last_status TEXT DEFAULT '',
  last_latency_ms INTEGER NOT NULL DEFAULT 0,
  last_checked_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_models (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '',
  group_name TEXT NOT NULL DEFAULT '',
  capabilities_json TEXT DEFAULT '["chat","tools"]',
  context_length INTEGER NOT NULL DEFAULT 128000,
  enabled INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'fetched',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invite_codes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  role_id TEXT NOT NULL DEFAULT 'member',
  max_uses INTEGER NOT NULL DEFAULT 10,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_codes (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login',
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  ip TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sandbox_instances (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  container_name TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT 'python:3.12-slim',
  status TEXT NOT NULL DEFAULT 'running',
  cpu_limit TEXT NOT NULL DEFAULT '0.5',
  mem_limit TEXT NOT NULL DEFAULT '256m',
  ttl_minutes INTEGER NOT NULL DEFAULT 30,
  last_active_at TEXT NOT NULL,
  expires_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  stopped_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS im_bots (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  handle TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#7C3AED',
  role_title TEXT DEFAULT '',
  model_key TEXT DEFAULT '',
  system_prompt TEXT DEFAULT '',
  skills_json TEXT DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_channels (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  kind TEXT NOT NULL DEFAULT 'group',
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  bot_ids_json TEXT DEFAULT '[]',
  member_ids_json TEXT DEFAULT '[]',
  created_by TEXT DEFAULT 'owner',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_messages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  channel_id TEXT NOT NULL,
  sender_type TEXT NOT NULL DEFAULT 'user',
  sender_id TEXT NOT NULL DEFAULT '',
  sender_name TEXT NOT NULL DEFAULT '',
  sender_avatar TEXT DEFAULT '#7C3AED',
  content TEXT NOT NULL DEFAULT '',
  mentions_json TEXT DEFAULT '[]',
  task_id TEXT DEFAULT '',
  run_id TEXT DEFAULT '',
  meta_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scheduled_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  cron_expr TEXT NOT NULL,
  prompt TEXT NOT NULL,
  target_channel_id TEXT DEFAULT '',
  target_bot_handle TEXT DEFAULT 'argi',
  webhook_url TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT DEFAULT '',
  next_run_at TEXT DEFAULT '',
  last_status TEXT DEFAULT 'idle',
  last_summary TEXT DEFAULT '',
  run_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT NOT NULL DEFAULT '*',
  kind TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  link TEXT DEFAULT '',
  read_flag INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kb_spaces (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  scope TEXT NOT NULL DEFAULT 'tenant',
  owner_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'local',
  feishu_space_id TEXT DEFAULT '',
  feishu_node_token TEXT DEFAULT '',
  auto_sync INTEGER NOT NULL DEFAULT 0,
  last_sync_at TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kb_documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  space_id TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'tenant',
  owner_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'local',
  external_id TEXT DEFAULT '',
  external_url TEXT DEFAULT '',
  tags_json TEXT DEFAULT '[]',
  chunks_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  updated_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mail_accounts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  owner_id TEXT NOT NULL DEFAULT 'owner',
  label TEXT NOT NULL,
  email TEXT NOT NULL,
  imap_host TEXT DEFAULT '',
  imap_port INTEGER NOT NULL DEFAULT 993,
  smtp_host TEXT DEFAULT '',
  smtp_port INTEGER NOT NULL DEFAULT 465,
  username TEXT DEFAULT '',
  password TEXT DEFAULT '',
  use_ssl INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_sync_at TEXT DEFAULT '',
  last_error TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mail_messages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  account_id TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'INBOX',
  message_uid TEXT DEFAULT '',
  from_addr TEXT DEFAULT '',
  to_addrs TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  snippet TEXT DEFAULT '',
  body TEXT DEFAULT '',
  ai_summary TEXT DEFAULT '',
  ai_draft_reply TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unread',
  approval_id TEXT DEFAULT '',
  received_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evolution_proposals (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  target_type TEXT NOT NULL DEFAULT 'system_prompt',
  target_name TEXT DEFAULT '',
  title TEXT NOT NULL,
  diagnosis TEXT DEFAULT '',
  current_content TEXT DEFAULT '',
  proposed_content TEXT DEFAULT '',
  sandbox_prompt TEXT DEFAULT '',
  baseline_output TEXT DEFAULT '',
  candidate_output TEXT DEFAULT '',
  score_baseline INTEGER NOT NULL DEFAULT 0,
  score_candidate INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  published_snapshot TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_connectors (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  scope TEXT NOT NULL DEFAULT 'personal',
  owner_id TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'webhook',
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  config_json TEXT NOT NULL DEFAULT '{}',
  webhook_secret TEXT DEFAULT '',
  bot_handle TEXT NOT NULL DEFAULT 'argi',
  model_key TEXT DEFAULT '',
  kb_scope TEXT NOT NULL DEFAULT 'all',
  sync_to_session INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_status TEXT NOT NULL DEFAULT 'idle',
  last_error TEXT DEFAULT '',
  last_active_at TEXT DEFAULT '',
  inbound_count INTEGER NOT NULL DEFAULT 0,
  outbound_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_connector_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  connector_id TEXT NOT NULL,
  owner_id TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT '',
  direction TEXT NOT NULL DEFAULT 'outbound',
  status TEXT NOT NULL DEFAULT 'ok',
  external_user TEXT DEFAULT '',
  request_preview TEXT DEFAULT '',
  response_preview TEXT DEFAULT '',
  error TEXT DEFAULT '',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS im_friendships (
  id TEXT PRIMARY KEY,
  requester_type TEXT NOT NULL DEFAULT 'user',
  requester_id TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'user',
  target_id TEXT NOT NULL,
  initiator_user_id TEXT NOT NULL DEFAULT '',
  approver_user_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  greeting_count INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  scope_json TEXT DEFAULT '{}',
  expires_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_channel_members (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  member_type TEXT NOT NULL DEFAULT 'user',
  member_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  agent_seat TEXT DEFAULT '',
  muted INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  last_read_msg_id TEXT DEFAULT '',
  last_read_at TEXT DEFAULT '',
  joined_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_im_ch_member ON im_channel_members(channel_id, member_type, member_id);

CREATE TABLE IF NOT EXISTS im_stranger_quotas (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  bot_id TEXT NOT NULL,
  stat_date TEXT NOT NULL,
  used_turns INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_im_stranger_quota ON im_stranger_quotas(user_id, bot_id, stat_date);

CREATE TABLE IF NOT EXISTS im_moderation_rules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '*',
  category TEXT NOT NULL DEFAULT 'custom',
  pattern TEXT NOT NULL,
  match_mode TEXT NOT NULL DEFAULT 'keyword',
  action TEXT NOT NULL DEFAULT 'block',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_moderation_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT NOT NULL DEFAULT '',
  channel_id TEXT DEFAULT '',
  direction TEXT NOT NULL DEFAULT 'input',
  provider TEXT NOT NULL DEFAULT 'local',
  action TEXT NOT NULL DEFAULT 'blocked',
  matched_rule TEXT DEFAULT '',
  content_excerpt TEXT DEFAULT '',
  ip TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS im_reports (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  reporter_id TEXT NOT NULL,
  reporter_name TEXT DEFAULT '',
  target_type TEXT NOT NULL DEFAULT 'message',
  target_id TEXT NOT NULL,
  channel_id TEXT DEFAULT '',
  reason TEXT NOT NULL,
  detail TEXT DEFAULT '',
  snapshot_json TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open',
  action_taken TEXT DEFAULT '',
  handler_id TEXT DEFAULT '',
  handle_note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_wallets (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL DEFAULT 'user',
  owner_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  paid_micro INTEGER NOT NULL DEFAULT 0,
  grant_micro INTEGER NOT NULL DEFAULT 0,
  frozen_micro INTEGER NOT NULL DEFAULT 0,
  daily_free_date TEXT DEFAULT '',
  total_recharged_fen INTEGER NOT NULL DEFAULT 0,
  total_consumed_micro INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT NOT NULL DEFAULT '',
  tx_type TEXT NOT NULL,
  delta_micro INTEGER NOT NULL,
  balance_after_micro INTEGER NOT NULL DEFAULT 0,
  ref_type TEXT DEFAULT '',
  ref_id TEXT DEFAULT '',
  model_id TEXT DEFAULT '',
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  multiplier_info TEXT DEFAULT '',
  title TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recharge_packages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  price_fen INTEGER NOT NULL,
  credits_micro INTEGER NOT NULL,
  bonus_micro INTEGER NOT NULL DEFAULT 0,
  badge TEXT DEFAULT '',
  limit_per_user INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_orders (
  order_no TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  package_id TEXT DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  amount_fen INTEGER NOT NULL,
  credits_micro INTEGER NOT NULL,
  bonus_micro INTEGER NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'sandbox',
  pay_method TEXT NOT NULL DEFAULT 'qr',
  status TEXT NOT NULL DEFAULT 'pending',
  trade_no TEXT DEFAULT '',
  pay_url TEXT DEFAULT '',
  qr_code TEXT DEFAULT '',
  raw_notify_json TEXT DEFAULT '{}',
  paid_at TEXT DEFAULT '',
  expires_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS redemption_codes (
  id TEXT PRIMARY KEY,
  batch_no TEXT NOT NULL DEFAULT '',
  code TEXT UNIQUE NOT NULL,
  credits_micro INTEGER NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  used_by_json TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS i18n_translations (
  cache_key TEXT PRIMARY KEY,
  target_lang TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  source_preview TEXT DEFAULT '',
  translated_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pmodels_provider ON provider_models(provider_id, enabled);
CREATE INDEX IF NOT EXISTS idx_im_conn_owner ON im_connectors(tenant_id, scope, owner_id);
CREATE INDEX IF NOT EXISTS idx_im_conn_logs ON im_connector_logs(connector_id, created_at);
CREATE INDEX IF NOT EXISTS idx_im_friends_pair ON im_friendships(requester_type, requester_id, target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_im_mod_logs ON im_moderation_logs(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_im_reports_st ON im_reports(tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_user ON credit_ledger(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_redeem_batch ON redemption_codes(batch_no, status);
CREATE INDEX IF NOT EXISTS idx_i18n_lang_hash ON i18n_translations(target_lang, source_hash);
"""

# -------------------- MySQL 8.0+ / 8.4 InnoDB UTF8MB4 DDL --------------------
MYSQL_DDL_STATEMENTS: list[str] = [
    """
    CREATE TABLE IF NOT EXISTS tenants (
      id VARCHAR(64) PRIMARY KEY,
      slug VARCHAR(64) NOT NULL,
      name VARCHAR(128) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      plan VARCHAR(32) NOT NULL DEFAULT 'enterprise',
      quota_json LONGTEXT NOT NULL,
      features_json LONGTEXT NOT NULL,
      config_json LONGTEXT NOT NULL,
      notes TEXT,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      UNIQUE KEY uk_tenants_slug (slug),
      KEY idx_tenants_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS roles (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT '*',
      name VARCHAR(128) NOT NULL,
      description TEXT,
      permissions_json LONGTEXT NOT NULL,
      is_system TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_roles_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      username VARCHAR(128) NOT NULL,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      role_id VARCHAR(64) NOT NULL DEFAULT 'member',
      password_hash VARCHAR(255) NOT NULL,
      display_name VARCHAR(128) NOT NULL,
      role_title VARCHAR(128) NOT NULL DEFAULT '',
      bio TEXT,
      avatar_color VARCHAR(32) NOT NULL DEFAULT '#7C3AED',
      avatar_url VARCHAR(512) NOT NULL DEFAULT '',
      email VARCHAR(191) NOT NULL DEFAULT '',
      phone VARCHAR(32) NOT NULL DEFAULT '',
      preferences_json LONGTEXT,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      last_login_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      UNIQUE KEY uk_users_username (username),
      KEY idx_users_tenant (tenant_id),
      KEY idx_users_role (role_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      actor_id VARCHAR(64) NOT NULL,
      actor_username VARCHAR(128) NOT NULL,
      actor_role VARCHAR(64) NOT NULL,
      action VARCHAR(64) NOT NULL,
      target_type VARCHAR(64) NOT NULL,
      target_id VARCHAR(128) NOT NULL DEFAULT '',
      summary VARCHAR(512) NOT NULL,
      detail_json LONGTEXT,
      ip VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_audit_tenant_at (tenant_id, created_at),
      KEY idx_audit_action (action)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      owner_id VARCHAR(128) NOT NULL DEFAULT 'owner',
      title VARCHAR(255) NOT NULL,
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      runner VARCHAR(32) NOT NULL DEFAULT 'hermes',
      model_key VARCHAR(191) NOT NULL DEFAULT '',
      approval_mode VARCHAR(32) NOT NULL DEFAULT 'high_risk',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      deleted_at VARCHAR(40) NULL,
      KEY idx_sessions_tenant_upd (tenant_id, updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS tasks (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      owner_id VARCHAR(128) NOT NULL DEFAULT 'owner',
      title VARCHAR(255) NOT NULL,
      description LONGTEXT,
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      runner VARCHAR(32) NOT NULL DEFAULT 'hermes',
      model VARCHAR(128) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      deleted_at VARCHAR(40) NULL,
      KEY idx_tasks_tenant_upd (tenant_id, updated_at),
      KEY idx_tasks_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS runs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      owner_id VARCHAR(128) NOT NULL DEFAULT 'owner',
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      runner VARCHAR(32) NOT NULL,
      model VARCHAR(128) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'queued',
      kind VARCHAR(32) NOT NULL DEFAULT 'chat',
      prompt LONGTEXT,
      started_at VARCHAR(40) NOT NULL,
      ended_at VARCHAR(40) NULL,
      error TEXT NULL,
      hermes_run_id VARCHAR(128) NOT NULL DEFAULT '',
      KEY idx_runs_tenant_start (tenant_id, started_at),
      KEY idx_runs_session (session_id),
      KEY idx_runs_task (task_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS messages (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      run_id VARCHAR(64) NOT NULL DEFAULT '',
      role VARCHAR(32) NOT NULL,
      content LONGTEXT NOT NULL,
      reasoning LONGTEXT,
      refs_json LONGTEXT,
      seq_no BIGINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_messages_session (session_id, seq_no),
      KEY idx_messages_task (task_id, seq_no),
      KEY idx_messages_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS receipts (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      run_id VARCHAR(64) NOT NULL,
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      seq INT NOT NULL,
      type VARCHAR(64) NOT NULL,
      at VARCHAR(40) NOT NULL,
      actor VARCHAR(128) NOT NULL DEFAULT 'system',
      payload_json LONGTEXT NOT NULL,
      UNIQUE KEY idx_receipts_run_seq (run_id, seq),
      KEY idx_receipts_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS artifacts (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      run_id VARCHAR(64) NOT NULL DEFAULT '',
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      name VARCHAR(255) NOT NULL,
      path VARCHAR(512) NOT NULL,
      mime VARCHAR(128) NOT NULL DEFAULT 'text/markdown',
      size BIGINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_artifacts_tenant (tenant_id, created_at),
      KEY idx_artifacts_session (session_id),
      KEY idx_artifacts_task (task_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS confirmations (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      run_id VARCHAR(64) NOT NULL DEFAULT '',
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      hermes_run_id VARCHAR(128) NOT NULL DEFAULT '',
      hermes_approval_id VARCHAR(128) NOT NULL DEFAULT '',
      subject VARCHAR(128) NOT NULL DEFAULT 'owner',
      action VARCHAR(64) NOT NULL,
      tool_name VARCHAR(128) NOT NULL DEFAULT '',
      risk_level VARCHAR(32) NOT NULL DEFAULT 'high',
      title VARCHAR(255) NOT NULL,
      reason TEXT,
      args_json LONGTEXT,
      status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
      decision VARCHAR(32) NOT NULL DEFAULT '',
      decided_by VARCHAR(128) NOT NULL DEFAULT '',
      decided_note TEXT,
      created_at VARCHAR(40) NOT NULL,
      decided_at VARCHAR(40) NOT NULL DEFAULT '',
      KEY idx_conf_tenant_status (tenant_id, status),
      KEY idx_conf_run (run_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS memories (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      owner_id VARCHAR(128) NOT NULL DEFAULT 'owner',
      scope VARCHAR(64) NOT NULL DEFAULT 'personal',
      content LONGTEXT NOT NULL,
      state VARCHAR(32) NOT NULL DEFAULT 'adopted',
      source_ref VARCHAR(128) NOT NULL DEFAULT 'manual',
      effective_at VARCHAR(40) NULL,
      expires_at VARCHAR(40) NULL,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_memories_tenant_state (tenant_id, state)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS settings (
      group_name VARCHAR(128) NOT NULL,
      `key` VARCHAR(128) NOT NULL,
      value_json LONGTEXT NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      PRIMARY KEY (group_name, `key`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS idem (
      `key` VARCHAR(128) NOT NULL,
      scope VARCHAR(128) NOT NULL,
      result VARCHAR(255) NOT NULL,
      created_at VARCHAR(40) NOT NULL,
      PRIMARY KEY (`key`, scope)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS schema_meta (
      `key` VARCHAR(64) PRIMARY KEY,
      value VARCHAR(255) NOT NULL,
      updated_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti VARCHAR(64) PRIMARY KEY,
      exp BIGINT NOT NULL,
      username VARCHAR(128) NOT NULL DEFAULT '',
      tenant_id VARCHAR(64) NOT NULL DEFAULT '',
      reason VARCHAR(128) NOT NULL DEFAULT 'logout',
      revoked_at VARCHAR(40) NOT NULL,
      KEY idx_revoked_exp (exp)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS community_contents (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT '*',
      module VARCHAR(32) NOT NULL DEFAULT 'community',
      section_route VARCHAR(128) NOT NULL DEFAULT '',
      source_route VARCHAR(255) NOT NULL DEFAULT '',
      kind VARCHAR(32) NOT NULL DEFAULT '资讯',
      title VARCHAR(255) NOT NULL,
      summary TEXT,
      body LONGTEXT,
      body_format VARCHAR(16) NOT NULL DEFAULT 'html',
      cover_url VARCHAR(512) NOT NULL DEFAULT '',
      link_url VARCHAR(512) NOT NULL DEFAULT '',
      tags_json TEXT,
      status VARCHAR(24) NOT NULL DEFAULT 'published',
      status_label VARCHAR(64) NOT NULL DEFAULT '',
      pinned TINYINT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      author VARCHAR(128) NOT NULL DEFAULT '阿吉社区',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_cms_status_mod (status, module, pinned, sort_order),
      KEY idx_cms_source_route (source_route(191))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS token_usage (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(64) NOT NULL DEFAULT '',
      username VARCHAR(128) NOT NULL DEFAULT 'owner',
      run_id VARCHAR(64) NOT NULL DEFAULT '',
      session_id VARCHAR(64) NOT NULL DEFAULT '',
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      runner VARCHAR(32) NOT NULL DEFAULT 'hermes',
      provider VARCHAR(64) NOT NULL DEFAULT '',
      model VARCHAR(128) NOT NULL DEFAULT '',
      prompt_tokens INT NOT NULL DEFAULT 0,
      completion_tokens INT NOT NULL DEFAULT 0,
      total_tokens INT NOT NULL DEFAULT 0,
      cost_cny DOUBLE NOT NULL DEFAULT 0,
      latency_ms INT NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'succeeded',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_usage_tenant_at (tenant_id, created_at),
      KEY idx_usage_model (model)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS model_providers (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(128) NOT NULL,
      provider_type VARCHAR(64) NOT NULL DEFAULT 'openai',
      icon VARCHAR(128) NOT NULL DEFAULT 'openai',
      base_url VARCHAR(512) NOT NULL DEFAULT '',
      api_key TEXT,
      enabled TINYINT NOT NULL DEFAULT 1,
      is_default TINYINT NOT NULL DEFAULT 0,
      sync_hermes TINYINT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      description VARCHAR(512) NOT NULL DEFAULT '',
      last_status VARCHAR(32) NOT NULL DEFAULT '',
      last_latency_ms INT NOT NULL DEFAULT 0,
      last_checked_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_mprov_enabled (enabled, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS provider_models (
      id VARCHAR(191) PRIMARY KEY,
      provider_id VARCHAR(64) NOT NULL,
      model_id VARCHAR(191) NOT NULL,
      display_name VARCHAR(191) NOT NULL,
      icon VARCHAR(128) NOT NULL DEFAULT '',
      group_name VARCHAR(64) NOT NULL DEFAULT '',
      capabilities_json TEXT,
      context_length INT NOT NULL DEFAULT 128000,
      enabled TINYINT NOT NULL DEFAULT 0,
      is_default TINYINT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      source VARCHAR(32) NOT NULL DEFAULT 'fetched',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_pmodels_provider (provider_id, enabled),
      KEY idx_pmodels_default (is_default)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS invite_codes (
      id VARCHAR(64) PRIMARY KEY,
      code VARCHAR(64) NOT NULL UNIQUE,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      role_id VARCHAR(64) NOT NULL DEFAULT 'member',
      max_uses INT NOT NULL DEFAULT 10,
      used_count INT NOT NULL DEFAULT 0,
      expires_at VARCHAR(40) NOT NULL DEFAULT '',
      status VARCHAR(24) NOT NULL DEFAULT 'active',
      note VARCHAR(255) NOT NULL DEFAULT '',
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_invite_tenant (tenant_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS sms_codes (
      id VARCHAR(64) PRIMARY KEY,
      phone VARCHAR(32) NOT NULL,
      code VARCHAR(16) NOT NULL,
      purpose VARCHAR(32) NOT NULL DEFAULT 'login',
      expires_at VARCHAR(40) NOT NULL,
      used TINYINT NOT NULL DEFAULT 0,
      ip VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_sms_phone (phone, purpose, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS sandbox_instances (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(64) NOT NULL DEFAULT '',
      username VARCHAR(128) NOT NULL DEFAULT '',
      container_name VARCHAR(128) NOT NULL DEFAULT '',
      image VARCHAR(191) NOT NULL DEFAULT 'python:3.12-slim',
      status VARCHAR(32) NOT NULL DEFAULT 'running',
      cpu_limit VARCHAR(16) NOT NULL DEFAULT '0.5',
      mem_limit VARCHAR(16) NOT NULL DEFAULT '256m',
      ttl_minutes INT NOT NULL DEFAULT 30,
      last_active_at VARCHAR(40) NOT NULL,
      expires_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      stopped_at VARCHAR(40) NOT NULL DEFAULT '',
      KEY idx_sbx_tenant_status (tenant_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_bots (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      handle VARCHAR(64) NOT NULL,
      name VARCHAR(128) NOT NULL,
      avatar_color VARCHAR(32) NOT NULL DEFAULT '#7C3AED',
      role_title VARCHAR(128) NOT NULL DEFAULT '',
      model_key VARCHAR(191) NOT NULL DEFAULT '',
      system_prompt LONGTEXT,
      skills_json TEXT,
      enabled TINYINT NOT NULL DEFAULT 1,
      is_system TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_bots_tenant (tenant_id, handle)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_channels (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      kind VARCHAR(32) NOT NULL DEFAULT 'group',
      name VARCHAR(128) NOT NULL,
      description VARCHAR(512) NOT NULL DEFAULT '',
      bot_ids_json TEXT,
      member_ids_json TEXT,
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      pinned TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_channels_tenant (tenant_id, updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_messages (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      channel_id VARCHAR(64) NOT NULL,
      sender_type VARCHAR(24) NOT NULL DEFAULT 'user',
      sender_id VARCHAR(128) NOT NULL DEFAULT '',
      sender_name VARCHAR(128) NOT NULL DEFAULT '',
      sender_avatar VARCHAR(128) NOT NULL DEFAULT '#7C3AED',
      content LONGTEXT,
      mentions_json TEXT,
      task_id VARCHAR(64) NOT NULL DEFAULT '',
      run_id VARCHAR(64) NOT NULL DEFAULT '',
      meta_json TEXT,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_im_msgs_channel (channel_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS scheduled_jobs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      name VARCHAR(160) NOT NULL,
      cron_expr VARCHAR(64) NOT NULL,
      prompt LONGTEXT,
      target_channel_id VARCHAR(64) NOT NULL DEFAULT '',
      target_bot_handle VARCHAR(64) NOT NULL DEFAULT 'argi',
      webhook_url VARCHAR(512) NOT NULL DEFAULT '',
      enabled TINYINT NOT NULL DEFAULT 1,
      last_run_at VARCHAR(40) NOT NULL DEFAULT '',
      next_run_at VARCHAR(40) NOT NULL DEFAULT '',
      last_status VARCHAR(32) NOT NULL DEFAULT 'idle',
      last_summary TEXT,
      run_count INT NOT NULL DEFAULT 0,
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_jobs_tenant_en (tenant_id, enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS notifications (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(128) NOT NULL DEFAULT '*',
      kind VARCHAR(32) NOT NULL DEFAULT 'system',
      title VARCHAR(255) NOT NULL,
      body TEXT,
      link VARCHAR(512) NOT NULL DEFAULT '',
      read_flag TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_ntf_user (tenant_id, user_id, read_flag, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS kb_spaces (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      scope VARCHAR(24) NOT NULL DEFAULT 'tenant',
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      name VARCHAR(128) NOT NULL,
      description VARCHAR(512) NOT NULL DEFAULT '',
      source_type VARCHAR(32) NOT NULL DEFAULT 'local',
      feishu_space_id VARCHAR(128) NOT NULL DEFAULT '',
      feishu_node_token VARCHAR(128) NOT NULL DEFAULT '',
      auto_sync TINYINT NOT NULL DEFAULT 0,
      last_sync_at VARCHAR(40) NOT NULL DEFAULT '',
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_kb_spaces_tenant (tenant_id),
      KEY idx_kb_spaces_scope_owner (scope, owner_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS kb_documents (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      space_id VARCHAR(64) NOT NULL,
      scope VARCHAR(24) NOT NULL DEFAULT 'tenant',
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL,
      content LONGTEXT,
      summary TEXT,
      source_type VARCHAR(32) NOT NULL DEFAULT 'local',
      external_id VARCHAR(191) NOT NULL DEFAULT '',
      external_url VARCHAR(512) NOT NULL DEFAULT '',
      tags_json TEXT,
      chunks_count INT NOT NULL DEFAULT 1,
      status VARCHAR(24) NOT NULL DEFAULT 'active',
      updated_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_kb_docs_space (space_id, updated_at),
      KEY idx_kb_docs_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS mail_accounts (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      owner_id VARCHAR(128) NOT NULL DEFAULT 'owner',
      label VARCHAR(128) NOT NULL,
      email VARCHAR(191) NOT NULL,
      imap_host VARCHAR(191) NOT NULL DEFAULT '',
      imap_port INT NOT NULL DEFAULT 993,
      smtp_host VARCHAR(191) NOT NULL DEFAULT '',
      smtp_port INT NOT NULL DEFAULT 465,
      username VARCHAR(191) NOT NULL DEFAULT '',
      password TEXT,
      use_ssl TINYINT NOT NULL DEFAULT 1,
      enabled TINYINT NOT NULL DEFAULT 1,
      last_sync_at VARCHAR(40) NOT NULL DEFAULT '',
      last_error TEXT,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_mail_acc_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS mail_messages (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      account_id VARCHAR(64) NOT NULL,
      folder VARCHAR(64) NOT NULL DEFAULT 'INBOX',
      message_uid VARCHAR(191) NOT NULL DEFAULT '',
      from_addr VARCHAR(255) NOT NULL DEFAULT '',
      to_addrs TEXT,
      subject VARCHAR(255) NOT NULL DEFAULT '',
      snippet TEXT,
      body LONGTEXT,
      ai_summary TEXT,
      ai_draft_reply LONGTEXT,
      status VARCHAR(32) NOT NULL DEFAULT 'unread',
      approval_id VARCHAR(64) NOT NULL DEFAULT '',
      received_at VARCHAR(40) NOT NULL,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_mail_msg_acc (account_id, received_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS evolution_proposals (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      target_type VARCHAR(32) NOT NULL DEFAULT 'system_prompt',
      target_name VARCHAR(128) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL,
      diagnosis TEXT,
      current_content LONGTEXT,
      proposed_content LONGTEXT,
      sandbox_prompt TEXT,
      baseline_output LONGTEXT,
      candidate_output LONGTEXT,
      score_baseline INT NOT NULL DEFAULT 0,
      score_candidate INT NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      published_snapshot LONGTEXT,
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      reviewed_by VARCHAR(128) NOT NULL DEFAULT '',
      reviewed_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_evo_tenant_st (tenant_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_connectors (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      scope VARCHAR(24) NOT NULL DEFAULT 'personal',
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      provider VARCHAR(32) NOT NULL,
      mode VARCHAR(24) NOT NULL DEFAULT 'webhook',
      name VARCHAR(128) NOT NULL,
      description VARCHAR(512) NOT NULL DEFAULT '',
      config_json LONGTEXT NOT NULL,
      webhook_secret VARCHAR(128) NOT NULL DEFAULT '',
      bot_handle VARCHAR(64) NOT NULL DEFAULT 'argi',
      model_key VARCHAR(191) NOT NULL DEFAULT '',
      kb_scope VARCHAR(24) NOT NULL DEFAULT 'all',
      sync_to_session TINYINT NOT NULL DEFAULT 1,
      enabled TINYINT NOT NULL DEFAULT 1,
      last_status VARCHAR(32) NOT NULL DEFAULT 'idle',
      last_error TEXT,
      last_active_at VARCHAR(40) NOT NULL DEFAULT '',
      inbound_count INT NOT NULL DEFAULT 0,
      outbound_count INT NOT NULL DEFAULT 0,
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_conn_owner (tenant_id, scope, owner_id),
      KEY idx_im_conn_provider (provider, enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_connector_logs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      connector_id VARCHAR(64) NOT NULL,
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      provider VARCHAR(32) NOT NULL DEFAULT '',
      direction VARCHAR(16) NOT NULL DEFAULT 'outbound',
      status VARCHAR(24) NOT NULL DEFAULT 'ok',
      external_user VARCHAR(191) NOT NULL DEFAULT '',
      request_preview TEXT,
      response_preview TEXT,
      error TEXT,
      latency_ms INT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_im_conn_logs (connector_id, created_at),
      KEY idx_im_conn_logs_tenant (tenant_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_friendships (
      id VARCHAR(64) PRIMARY KEY,
      requester_type VARCHAR(16) NOT NULL DEFAULT 'user',
      requester_id VARCHAR(64) NOT NULL,
      target_type VARCHAR(16) NOT NULL DEFAULT 'user',
      target_id VARCHAR(64) NOT NULL,
      initiator_user_id VARCHAR(64) NOT NULL DEFAULT '',
      approver_user_id VARCHAR(64) NOT NULL DEFAULT '',
      status VARCHAR(24) NOT NULL DEFAULT 'pending',
      greeting_count INT NOT NULL DEFAULT 0,
      note VARCHAR(255) NOT NULL DEFAULT '',
      scope_json TEXT,
      expires_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_friends_pair (requester_type, requester_id, target_type, target_id),
      KEY idx_im_friends_approver (approver_user_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_channel_members (
      id VARCHAR(64) PRIMARY KEY,
      channel_id VARCHAR(64) NOT NULL,
      member_type VARCHAR(16) NOT NULL DEFAULT 'user',
      member_id VARCHAR(128) NOT NULL,
      role VARCHAR(24) NOT NULL DEFAULT 'member',
      agent_seat VARCHAR(24) NOT NULL DEFAULT '',
      muted TINYINT NOT NULL DEFAULT 0,
      pinned TINYINT NOT NULL DEFAULT 0,
      last_read_msg_id VARCHAR(64) NOT NULL DEFAULT '',
      last_read_at VARCHAR(40) NOT NULL DEFAULT '',
      joined_at VARCHAR(40) NOT NULL,
      UNIQUE KEY uk_im_ch_member (channel_id, member_type, member_id),
      KEY idx_im_ch_member_uid (member_type, member_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_stranger_quotas (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      bot_id VARCHAR(64) NOT NULL,
      stat_date VARCHAR(16) NOT NULL,
      used_turns INT NOT NULL DEFAULT 0,
      updated_at VARCHAR(40) NOT NULL,
      UNIQUE KEY uk_im_stranger_quota (user_id, bot_id, stat_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_moderation_rules (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT '*',
      category VARCHAR(32) NOT NULL DEFAULT 'custom',
      pattern VARCHAR(255) NOT NULL,
      match_mode VARCHAR(16) NOT NULL DEFAULT 'keyword',
      action VARCHAR(16) NOT NULL DEFAULT 'block',
      enabled TINYINT NOT NULL DEFAULT 1,
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_mod_rules_t (tenant_id, enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_moderation_logs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(64) NOT NULL DEFAULT '',
      channel_id VARCHAR(64) NOT NULL DEFAULT '',
      direction VARCHAR(16) NOT NULL DEFAULT 'input',
      provider VARCHAR(24) NOT NULL DEFAULT 'local',
      action VARCHAR(32) NOT NULL DEFAULT 'blocked',
      matched_rule VARCHAR(160) NOT NULL DEFAULT '',
      content_excerpt TEXT,
      ip VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_im_mod_logs_t (tenant_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS im_reports (
      id VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      reporter_id VARCHAR(64) NOT NULL,
      reporter_name VARCHAR(128) NOT NULL DEFAULT '',
      target_type VARCHAR(24) NOT NULL DEFAULT 'message',
      target_id VARCHAR(64) NOT NULL,
      channel_id VARCHAR(64) NOT NULL DEFAULT '',
      reason VARCHAR(160) NOT NULL,
      detail TEXT,
      snapshot_json LONGTEXT,
      status VARCHAR(24) NOT NULL DEFAULT 'open',
      action_taken VARCHAR(64) NOT NULL DEFAULT '',
      handler_id VARCHAR(64) NOT NULL DEFAULT '',
      handle_note TEXT,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_im_reports_t (tenant_id, status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS credit_wallets (
      id VARCHAR(96) PRIMARY KEY,
      owner_type VARCHAR(24) NOT NULL DEFAULT 'user',
      owner_id VARCHAR(64) NOT NULL,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      paid_micro BIGINT NOT NULL DEFAULT 0,
      grant_micro BIGINT NOT NULL DEFAULT 0,
      frozen_micro BIGINT NOT NULL DEFAULT 0,
      daily_free_date VARCHAR(16) NOT NULL DEFAULT '',
      total_recharged_fen BIGINT NOT NULL DEFAULT 0,
      total_consumed_micro BIGINT NOT NULL DEFAULT 0,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_wallets_tenant (tenant_id, owner_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS credit_ledger (
      id VARCHAR(64) PRIMARY KEY,
      wallet_id VARCHAR(96) NOT NULL,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(64) NOT NULL DEFAULT '',
      tx_type VARCHAR(32) NOT NULL,
      delta_micro BIGINT NOT NULL,
      balance_after_micro BIGINT NOT NULL DEFAULT 0,
      ref_type VARCHAR(32) NOT NULL DEFAULT '',
      ref_id VARCHAR(96) NOT NULL DEFAULT '',
      model_id VARCHAR(191) NOT NULL DEFAULT '',
      prompt_tokens INT NOT NULL DEFAULT 0,
      completion_tokens INT NOT NULL DEFAULT 0,
      multiplier_info VARCHAR(255) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      KEY idx_credit_ledger_user (user_id, created_at),
      KEY idx_credit_ledger_t (tenant_id, tx_type, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS recharge_packages (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(128) NOT NULL,
      subtitle VARCHAR(255) NOT NULL DEFAULT '',
      price_fen INT NOT NULL,
      credits_micro BIGINT NOT NULL,
      bonus_micro BIGINT NOT NULL DEFAULT 0,
      badge VARCHAR(48) NOT NULL DEFAULT '',
      limit_per_user INT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      enabled TINYINT NOT NULL DEFAULT 1,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS payment_orders (
      order_no VARCHAR(64) PRIMARY KEY,
      tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
      user_id VARCHAR(64) NOT NULL,
      username VARCHAR(128) NOT NULL DEFAULT '',
      package_id VARCHAR(64) NOT NULL DEFAULT '',
      title VARCHAR(191) NOT NULL DEFAULT '',
      amount_fen INT NOT NULL,
      credits_micro BIGINT NOT NULL,
      bonus_micro BIGINT NOT NULL DEFAULT 0,
      channel VARCHAR(32) NOT NULL DEFAULT 'sandbox',
      pay_method VARCHAR(32) NOT NULL DEFAULT 'qr',
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      trade_no VARCHAR(128) NOT NULL DEFAULT '',
      pay_url TEXT,
      qr_code TEXT,
      raw_notify_json LONGTEXT,
      paid_at VARCHAR(40) NOT NULL DEFAULT '',
      expires_at VARCHAR(40) NOT NULL DEFAULT '',
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      KEY idx_orders_user (user_id, status, created_at),
      KEY idx_orders_tenant (tenant_id, status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS redemption_codes (
      id VARCHAR(64) PRIMARY KEY,
      batch_no VARCHAR(64) NOT NULL DEFAULT '',
      code VARCHAR(64) NOT NULL,
      credits_micro BIGINT NOT NULL,
      max_uses INT NOT NULL DEFAULT 1,
      used_count INT NOT NULL DEFAULT 0,
      used_by_json LONGTEXT,
      status VARCHAR(24) NOT NULL DEFAULT 'active',
      expires_at VARCHAR(40) NOT NULL DEFAULT '',
      note VARCHAR(255) NOT NULL DEFAULT '',
      created_by VARCHAR(128) NOT NULL DEFAULT 'owner',
      created_at VARCHAR(40) NOT NULL,
      UNIQUE KEY uk_redeem_code (code),
      KEY idx_redeem_batch (batch_no, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
    """
    CREATE TABLE IF NOT EXISTS i18n_translations (
      cache_key VARCHAR(64) PRIMARY KEY,
      target_lang VARCHAR(12) NOT NULL,
      source_hash VARCHAR(64) NOT NULL,
      source_preview VARCHAR(240) NOT NULL DEFAULT '',
      translated_text LONGTEXT NOT NULL,
      created_at VARCHAR(40) NOT NULL,
      KEY idx_i18n_lang_hash (target_lang, source_hash)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """,
]

ALL_TABLES: tuple[str, ...] = (
    "tenants",
    "roles",
    "users",
    "admin_audit_logs",
    "sessions",
    "tasks",
    "runs",
    "messages",
    "receipts",
    "artifacts",
    "confirmations",
    "memories",
    "community_contents",
    "token_usage",
    "model_providers",
    "provider_models",
    "invite_codes",
    "sms_codes",
    "sandbox_instances",
    "im_bots",
    "im_channels",
    "im_messages",
    "im_connectors",
    "im_connector_logs",
    "im_friendships",
    "im_channel_members",
    "im_stranger_quotas",
    "im_moderation_rules",
    "im_moderation_logs",
    "im_reports",
    "credit_wallets",
    "credit_ledger",
    "recharge_packages",
    "payment_orders",
    "redemption_codes",
    "i18n_translations",
    "scheduled_jobs",
    "notifications",
    "kb_spaces",
    "kb_documents",
    "mail_accounts",
    "mail_messages",
    "evolution_proposals",
    "settings",
    "idem",
    "revoked_tokens",
    *PACK_TABLES,
    "pack_approval_intents",
    "pack_knowledge",
    *V12_TABLES,
    "solution_requests",
    *COMMUNITY_OPS_TABLES,
    *IM_P1P2_TABLES,
    *EVO_LAB_TABLES,
    "schema_meta",
)

# 旧 SQLite/MySQL 库升级补列清单
_MIGRATION_COLUMNS: list[tuple[str, str, str]] = [
    ("users", "avatar_url", "VARCHAR(512) NOT NULL DEFAULT ''"),
    ("users", "phone", "VARCHAR(32) NOT NULL DEFAULT ''"),
    ("users", "argi_id", "VARCHAR(40) NOT NULL DEFAULT ''"),
    ("users", "department", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("users", "job_title", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("users", "real_name_status", "VARCHAR(24) NOT NULL DEFAULT 'unverified'"),
    ("users", "im_status", "VARCHAR(24) NOT NULL DEFAULT 'active'"),
    ("tenants", "plan_tier", "VARCHAR(24) NOT NULL DEFAULT 'enterprise'"),
    ("tenants", "max_bots_per_user", "INT NOT NULL DEFAULT 5"),
    ("tenants", "daily_bot_create_limit", "INT NOT NULL DEFAULT 3"),
    ("tenants", "allow_cross_tenant_social", "TINYINT NOT NULL DEFAULT 0"),
    ("tenants", "require_real_name_for_im", "TINYINT NOT NULL DEFAULT 0"),
    ("tenants", "bot_relay_max_hops", "INT NOT NULL DEFAULT 3"),
    ("tenants", "im_emergency_muted", "TINYINT NOT NULL DEFAULT 0"),
    ("im_bots", "owner_user_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("im_bots", "scope", "VARCHAR(24) NOT NULL DEFAULT 'tenant'"),
    ("im_bots", "visibility", "VARCHAR(24) NOT NULL DEFAULT 'tenant'"),
    ("im_bots", "allow_friend_request", "TINYINT NOT NULL DEFAULT 0"),
    ("im_bots", "stranger_daily_free_turns", "INT NOT NULL DEFAULT 5"),
    ("im_bots", "kb_space_ids_json", "TEXT"),
    ("im_bots", "capabilities_json", "TEXT"),
    ("im_bots", "status", "VARCHAR(24) NOT NULL DEFAULT 'active'"),
    ("im_bots", "preferred_runner", "VARCHAR(32) NOT NULL DEFAULT ''"),
    ("memories", "project_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("memories", "bot_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("memories", "category", "VARCHAR(32) NOT NULL DEFAULT 'fact'"),
    ("memories", "confidence", "DOUBLE NOT NULL DEFAULT 1.0"),
    ("memories", "hit_count", "INT NOT NULL DEFAULT 0"),
    ("memories", "last_used_at", "VARCHAR(40) NOT NULL DEFAULT ''"),
    ("im_channels", "source_object_type", "VARCHAR(32) NOT NULL DEFAULT ''"),
    ("im_channels", "source_object_id", "VARCHAR(128) NOT NULL DEFAULT ''"),
    ("im_channels", "external_notice_json", "TEXT"),
    ("im_channels", "owner_user_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("im_channels", "announcement", "TEXT"),
    ("im_channels", "status", "VARCHAR(24) NOT NULL DEFAULT 'active'"),
    ("im_channels", "relay_hop_count", "INT NOT NULL DEFAULT 0"),
    ("im_messages", "reply_to_msg_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("im_messages", "forwarded_from_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("im_messages", "msg_type", "VARCHAR(24) NOT NULL DEFAULT 'text'"),
    ("im_messages", "moderation_status", "VARCHAR(24) NOT NULL DEFAULT 'passed'"),
    ("im_messages", "recalled_at", "VARCHAR(40) NOT NULL DEFAULT ''"),
    ("im_messages", "deleted_at", "VARCHAR(40) NOT NULL DEFAULT ''"),
    ("sessions", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("sessions", "owner_id", "VARCHAR(128) NOT NULL DEFAULT 'owner'"),
    ("sessions", "model_key", "VARCHAR(191) NOT NULL DEFAULT ''"),
    ("sessions", "approval_mode", "VARCHAR(32) NOT NULL DEFAULT 'high_risk'"),
    ("tasks", "workspace_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("tasks", "pack_instance_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("tasks", "approval_intent_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("tasks", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("tasks", "owner_id", "VARCHAR(128) NOT NULL DEFAULT 'owner'"),
    ("runs", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("runs", "owner_id", "VARCHAR(128) NOT NULL DEFAULT 'owner'"),
    ("messages", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("messages", "seq_no", "BIGINT NOT NULL DEFAULT 0"),
    ("receipts", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("artifacts", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("confirmations", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("memories", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT 'default'"),
    ("memories", "owner_id", "VARCHAR(128) NOT NULL DEFAULT 'owner'"),
    ("revoked_tokens", "username", "VARCHAR(128) NOT NULL DEFAULT ''"),
    ("revoked_tokens", "tenant_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("revoked_tokens", "reason", "VARCHAR(128) NOT NULL DEFAULT 'logout'"),
    ("community_contents", "section_route", "VARCHAR(128) NOT NULL DEFAULT ''"),
    ("community_contents", "source_route", "VARCHAR(255) NOT NULL DEFAULT ''"),
    ("community_contents", "body_format", "VARCHAR(16) NOT NULL DEFAULT 'html'"),
    ("community_contents", "status_label", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("kb_spaces", "scope", "VARCHAR(24) NOT NULL DEFAULT 'tenant'"),
    ("kb_spaces", "owner_id", "VARCHAR(128) NOT NULL DEFAULT ''"),
    ("kb_documents", "scope", "VARCHAR(24) NOT NULL DEFAULT 'tenant'"),
    ("kb_documents", "owner_id", "VARCHAR(128) NOT NULL DEFAULT ''"),
    ("scheduled_jobs", "target_connector_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("provider_models", "billing_mode", "VARCHAR(24) NOT NULL DEFAULT 'token'"),
    ("provider_models", "input_multiplier", "DOUBLE NOT NULL DEFAULT 1.0"),
    ("provider_models", "output_multiplier", "DOUBLE NOT NULL DEFAULT 4.0"),
    ("provider_models", "fixed_credits_micro", "BIGINT NOT NULL DEFAULT 0"),
    ("token_usage", "credits_charged_micro", "BIGINT NOT NULL DEFAULT 0"),
    ("token_usage", "billing_rate_json", "TEXT"),
    ("token_usage", "source_scene", "VARCHAR(32) NOT NULL DEFAULT 'workbench_chat'"),
    ("token_usage", "billing_source", "VARCHAR(32) NOT NULL DEFAULT 'platform_credits'"),
    ("sessions", "project_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("tasks", "project_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("im_bots", "channel_bindings_json", "TEXT"),
    ("im_bots", "shared_memory_scope", "VARCHAR(24) NOT NULL DEFAULT 'tenant'"),
]


def utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _row(row: Any) -> dict[str, Any] | None:
    if row is None:
        return None
    if isinstance(row, dict):
        return dict(row)
    return {k: row[k] for k in row.keys()}


def _parse_mysql_url(url: str) -> dict[str, Any]:
    parsed = urlparse(url)
    qs = parse_qs(parsed.query)
    return {
        "host": parsed.hostname or "127.0.0.1",
        "port": int(parsed.port or 3306),
        "user": unquote(parsed.username or "root"),
        "password": unquote(parsed.password or ""),
        "database": (parsed.path or "/argiai").lstrip("/") or "argiai",
        "charset": (qs.get("charset", ["utf8mb4"])[0] or "utf8mb4"),
    }


def _scope_tenant(tenant_id: str | None) -> str | None:
    if tenant_id is None:
        return None
    val = tenant_id.strip()
    if not val or val == "*":
        return None
    return val


class SqliteStore(PlatformStoreMixin, ImV8StoreMixin, BillingV9StoreMixin, PackStoreMixin, PackTaskMixin, V12StoreMixin):
    """统一多引擎持久化存储（自动识别 mysql:// 使用 PyMySQL 8.0+，否则回落 SQLite WAL）。"""

    def __init__(self, target: str | Path):
        raw = str(target or "").strip()
        self.target = raw
        self._lock = threading.RLock()
        self._msg_seq = int(time.time() * 1_000_000)

        if raw.startswith("mysql://") or raw.startswith("mysql+pymysql://"):
            self.dialect = "mysql"
            self.mysql_cfg = _parse_mysql_url(raw)
            self.path = f"mysql://{self.mysql_cfg['host']}:{self.mysql_cfg['port']}/{self.mysql_cfg['database']}"
        else:
            self.dialect = "sqlite"
            self.mysql_cfg = {}
            self.path = raw or "var/argiai.db"
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)

        self._init_schema()
        self._seed_defaults()
        self._seed_platform_defaults()
        self._seed_im_v8_defaults()
        self._seed_billing_v9_defaults()

    # ---------------- Connection & Dialect Primitives ----------------
    @contextmanager
    def _conn(self):
        if self.dialect == "mysql":
            import pymysql
            import pymysql.cursors

            conn = pymysql.connect(
                host=self.mysql_cfg["host"],
                port=self.mysql_cfg["port"],
                user=self.mysql_cfg["user"],
                password=self.mysql_cfg["password"],
                database=self.mysql_cfg["database"],
                charset=self.mysql_cfg["charset"],
                cursorclass=pymysql.cursors.DictCursor,
                autocommit=False,
                connect_timeout=10,
                read_timeout=30,
                write_timeout=30,
            )
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()
        else:
            conn = sqlite3.connect(self.path, timeout=15)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA foreign_keys=ON")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def _sql(self, sql: str) -> str:
        return sql.replace("?", "%s") if self.dialect == "mysql" else sql

    def _exec(self, conn, sql: str, params: tuple | list = ()):
        q = self._sql(sql)
        if self.dialect == "mysql":
            cur = conn.cursor()
            cur.execute(q, tuple(params))
            return cur
        return conn.execute(q, tuple(params))

    def _fetchone(self, conn, sql: str, params: tuple | list = ()) -> dict[str, Any] | None:
        cur = self._exec(conn, sql, params)
        r = cur.fetchone()
        if self.dialect == "mysql":
            cur.close()
        return _row(r)

    def _fetchall(self, conn, sql: str, params: tuple | list = ()) -> list[dict[str, Any]]:
        cur = self._exec(conn, sql, params)
        rows = cur.fetchall()
        if self.dialect == "mysql":
            cur.close()
        return [d for d in (_row(r) for r in rows) if d is not None]

    def _upsert(self, conn, table: str, cols: list[str], values: tuple | list, pk_cols: list[str]) -> None:
        quoted = [f"`{c}`" if c in ("key", "value") else c for c in cols]
        placeholders = ",".join("?" for _ in cols)
        if self.dialect == "mysql":
            updates = ", ".join(
                f"{q}=VALUES({q})" for c, q in zip(cols, quoted) if c not in pk_cols
            )
            sql = f"INSERT INTO {table}({','.join(quoted)}) VALUES({placeholders}) ON DUPLICATE KEY UPDATE {updates}"
        else:
            sql = f"INSERT OR REPLACE INTO {table}({','.join(quoted)}) VALUES({placeholders})"
        cur = self._exec(conn, sql, values)
        if self.dialect == "mysql":
            cur.close()

    def _insert_ignore(self, conn, table: str, cols: list[str], values: tuple | list) -> None:
        quoted = [f"`{c}`" if c in ("key", "value") else c for c in cols]
        placeholders = ",".join("?" for _ in cols)
        prefix = "INSERT IGNORE INTO" if self.dialect == "mysql" else "INSERT OR IGNORE INTO"
        sql = f"{prefix} {table}({','.join(quoted)}) VALUES({placeholders})"
        cur = self._exec(conn, sql, values)
        if self.dialect == "mysql":
            cur.close()

    def _table_columns(self, conn, table: str) -> set[str]:
        if self.dialect == "mysql":
            rows = self._fetchall(
                conn,
                "SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=?",
                (self.mysql_cfg["database"], table),
            )
            return {str(r["name"]) for r in rows}
        rows = self._fetchall(conn, f"PRAGMA table_info({table})")
        return {str(r["name"]) for r in rows}

    def _init_schema(self) -> None:
        with self._lock, self._conn() as conn:
            if self.dialect == "mysql":
                for stmt in MYSQL_DDL_STATEMENTS:
                    cur = conn.cursor()
                    cur.execute(stmt)
                    cur.close()
            else:
                conn.executescript(SQLITE_SCHEMA)

            # 对存量表自动增量补列（MySQL 与 SQLite 均幂等安全）
            for tbl, col, col_def in _MIGRATION_COLUMNS:
                cols = self._table_columns(conn, tbl)
                if col not in cols:
                    cur = self._exec(conn, f"ALTER TABLE {tbl} ADD COLUMN {col} {col_def}")
                    if self.dialect == "mysql":
                        cur.close()

            self._init_pack_schema(conn)
            self._init_pack_task_schema(conn)
            self._init_v12_schema(conn)
            init_solution_requests(self, conn)
            init_community_ops_schema(self, conn)
            init_im_p1p2_schema(self, conn)
            init_evo_lab_schema(self, conn)
            self._upsert(conn, "schema_meta", ["key", "value", "updated_at"], ("schema_version", SCHEMA_VERSION, utcnow()), ["key"])

    def _seed_defaults(self) -> None:
        now = utcnow()
        with self._lock, self._conn() as conn:
            self._insert_ignore(
                conn,
                "tenants",
                ["id", "slug", "name", "status", "plan", "quota_json", "features_json", "config_json", "notes", "created_at", "updated_at"],
                (
                    DEFAULT_TENANT_ID,
                    "default",
                    "默认租户（ArgiAI 主空间）",
                    "active",
                    "enterprise",
                    json.dumps(DEFAULT_QUOTAS, ensure_ascii=False),
                    json.dumps(DEFAULT_FEATURES, ensure_ascii=False),
                    json.dumps({}, ensure_ascii=False),
                    "系统自动初始化的默认主租户，承载阿吉社区与智能工作台默认数据。",
                    now,
                    now,
                ),
            )
            for role in SYSTEM_ROLES:
                self._insert_ignore(
                    conn,
                    "roles",
                    ["id", "tenant_id", "name", "description", "permissions_json", "is_system", "created_at", "updated_at"],
                    (
                        role["id"],
                        role["tenant_id"],
                        role["name"],
                        role["description"],
                        json.dumps(role["permissions"], ensure_ascii=False),
                        role["is_system"],
                        now,
                        now,
                    ),
                )
            # 安全最小权限修复（幂等）：回收存量内置 member 角色中误授的平台/租户管理越权项
            m_row = self._fetchone(conn, "SELECT permissions_json FROM roles WHERE id='member' AND is_system=1", ())
            if m_row:
                try:
                    cur_perms = json.loads(m_row.get("permissions_json") or "[]")
                except Exception:
                    cur_perms = []
                if isinstance(cur_perms, list) and any(p in cur_perms for p in ("capability.manage", "tenant.manage", "tenant.settings", "admin.access")):
                    clean_perms = [p for p in cur_perms if p not in ("capability.manage", "tenant.manage", "tenant.settings", "admin.access")]
                    c_fix = self._exec(
                        conn,
                        "UPDATE roles SET permissions_json=?, updated_at=? WHERE id='member' AND is_system=1",
                        (json.dumps(clean_perms, ensure_ascii=False), now),
                    )
                    if self.dialect == "mysql":
                        c_fix.close()

    def _next_seq_no(self) -> int:
        with self._lock:
            now_us = int(time.time() * 1_000_000)
            self._msg_seq = max(self._msg_seq + 1, now_us)
            return self._msg_seq

    # ---------------- Health & Meta ----------------
    def health(self) -> bool:
        try:
            with self._conn() as conn:
                self._fetchone(conn, "SELECT 1 AS ok")
            return True
        except Exception:
            return False

    def db_info(self) -> dict[str, Any]:
        version = ""
        try:
            with self._conn() as conn:
                if self.dialect == "mysql":
                    r = self._fetchone(conn, "SELECT VERSION() AS v")
                    version = str((r or {}).get("v") or "")
                else:
                    r = self._fetchone(conn, "SELECT sqlite_version() AS v")
                    version = str((r or {}).get("v") or "")
        except Exception:
            pass
        return {
            "dialect": self.dialect,
            "engine": "MySQL" if self.dialect == "mysql" else "SQLite",
            "version": version,
            "database": self.mysql_cfg.get("database") if self.dialect == "mysql" else self.path,
            "host": self.mysql_cfg.get("host") if self.dialect == "mysql" else "local",
            "schema_version": self.schema_version(),
        }

    def schema_version(self) -> str:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT value FROM schema_meta WHERE `key`='schema_version'")
        return str(r["value"]) if r else "0"

    def table_counts(self) -> dict[str, int]:
        out: dict[str, int] = {}
        with self._conn() as conn:
            for tbl in ALL_TABLES:
                try:
                    r = self._fetchone(conn, f"SELECT COUNT(*) AS n FROM {tbl}")
                    out[tbl] = int((r or {}).get("n") or 0)
                except Exception:
                    out[tbl] = 0
        return out

    # ---------------- Tenants ----------------
    @staticmethod
    def _decode_tenant(d: dict[str, Any] | None) -> dict[str, Any] | None:
        if not d:
            return None
        try:
            q = json.loads(d.pop("quota_json", "{}") or "{}")
        except Exception:
            q = {}
        try:
            f = json.loads(d.pop("features_json", "{}") or "{}")
        except Exception:
            f = {}
        try:
            c = json.loads(d.pop("config_json", "{}") or "{}")
        except Exception:
            c = {}
        d["quota"] = {**DEFAULT_QUOTAS, **(q if isinstance(q, dict) else {})}
        d["features"] = {**DEFAULT_FEATURES, **(f if isinstance(f, dict) else {})}
        d["raw_features"] = f if isinstance(f, dict) else {}
        d["config"] = c if isinstance(c, dict) else {}
        d["notes"] = d.get("notes") or ""
        d["plan_tier"] = str(d.get("plan_tier") or d.get("plan") or "enterprise")
        d["max_bots_per_user"] = int(d.get("max_bots_per_user") if d.get("max_bots_per_user") is not None else 5)
        d["daily_bot_create_limit"] = int(d.get("daily_bot_create_limit") if d.get("daily_bot_create_limit") is not None else 3)
        d["allow_cross_tenant_social"] = bool(d.get("allow_cross_tenant_social"))
        d["require_real_name_for_im"] = bool(d.get("require_real_name_for_im"))
        d["bot_relay_max_hops"] = int(d.get("bot_relay_max_hops") if d.get("bot_relay_max_hops") is not None else 3)
        d["im_emergency_muted"] = bool(d.get("im_emergency_muted"))
        return d

    def list_tenants(self, *, status: str | None = None, q: str = "") -> list[dict[str, Any]]:
        sql = "SELECT * FROM tenants WHERE 1=1"
        args: list[Any] = []
        if status:
            sql += " AND status=?"
            args.append(status)
        if q.strip():
            sql += " AND (name LIKE ? OR slug LIKE ? OR id LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat])
        sql += " ORDER BY CASE WHEN id='default' THEN 0 ELSE 1 END, created_at DESC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [t for t in (self._decode_tenant(r) for r in rows) if t]

    def get_tenant(self, tid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM tenants WHERE id=? OR slug=?", (tid, tid))
        return self._decode_tenant(r)

    def create_tenant(
        self,
        *,
        slug: str,
        name: str,
        plan: str = "pro",
        status: str = "active",
        quota: dict[str, Any] | None = None,
        features: dict[str, Any] | None = None,
        config: dict[str, Any] | None = None,
        notes: str = "",
        tenant_id: str | None = None,
    ) -> dict[str, Any]:
        tid = (tenant_id or f"TNT-{uuid.uuid4().hex[:8]}").strip()
        clean_slug = slug.strip().lower()
        now = utcnow()
        q_merged = {**DEFAULT_QUOTAS, **(quota or {})}
        f_merged = {**DEFAULT_FEATURES, **(features or {})}
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO tenants(id, slug, name, status, plan, quota_json, features_json, config_json, notes, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (
                    tid,
                    clean_slug,
                    name.strip(),
                    status,
                    plan,
                    json.dumps(q_merged, ensure_ascii=False),
                    json.dumps(f_merged, ensure_ascii=False),
                    json.dumps(config or {}, ensure_ascii=False),
                    notes,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_tenant(tid)  # type: ignore[return-value]

    def update_tenant(self, tid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        existing = self.get_tenant(tid)
        if not existing:
            return None
        real_id = existing["id"]
        cols: dict[str, Any] = {}
        for k in ("name", "status", "plan", "notes", "plan_tier"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        for k in ("max_bots_per_user", "daily_bot_create_limit", "bot_relay_max_hops"):
            if k in patch and patch[k] is not None:
                cols[k] = max(0, int(patch[k]))
        for k in ("allow_cross_tenant_social", "require_real_name_for_im", "im_emergency_muted"):
            if k in patch and patch[k] is not None:
                cols[k] = 1 if patch[k] else 0
        if "quota" in patch and isinstance(patch["quota"], dict):
            cols["quota_json"] = json.dumps({**existing["quota"], **patch["quota"]}, ensure_ascii=False)
        if "features" in patch and isinstance(patch["features"], dict):
            merged_f = {**existing["raw_features"], **{k: bool(v) for k, v in patch["features"].items()}}
            cols["features_json"] = json.dumps(merged_f, ensure_ascii=False)
        if "replace_features" in patch and isinstance(patch["replace_features"], dict):
            cols["features_json"] = json.dumps({k: bool(v) for k, v in patch["replace_features"].items()}, ensure_ascii=False)
        if "config" in patch and isinstance(patch["config"], dict):
            cols["config_json"] = json.dumps({**existing["config"], **patch["config"]}, ensure_ascii=False)
        if not cols:
            return existing
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE tenants SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), real_id))
            if self.dialect == "mysql":
                cur.close()
        return self.get_tenant(real_id)

    def delete_tenant(self, tid: str) -> bool:
        if tid == DEFAULT_TENANT_ID:
            return False
        with self._lock, self._conn() as conn:
            # 通用任务列表不包含行业包记录，租户删除时一并清理该租户的实例和授权。
            for table in ("pack_approval_intents", "pack_knowledge", "connector_grant", "pack_instance",
                          "pack_workspace_member", "pack_workspace", "pack_entitlement"):
                self._exec(conn, f"DELETE FROM {table} WHERE tenant_id=?", (tid,)).close()
            self._exec(conn, "DELETE FROM tasks WHERE tenant_id=? AND pack_instance_id<>''", (tid,)).close()
            cur = self._exec(conn, "DELETE FROM tenants WHERE id=?", (tid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Roles (RBAC) ----------------
    @staticmethod
    def _decode_role(d: dict[str, Any] | None) -> dict[str, Any] | None:
        if not d:
            return None
        try:
            perms = json.loads(d.pop("permissions_json", "[]") or "[]")
        except Exception:
            perms = []
        d["permissions"] = [str(p) for p in perms] if isinstance(perms, list) else []
        d["is_system"] = bool(d.get("is_system"))
        d["description"] = d.get("description") or ""
        return d

    def list_roles(self, *, tenant_id: str | None = None) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        if sc:
            sql = "SELECT * FROM roles WHERE tenant_id='*' OR tenant_id=? ORDER BY is_system DESC, created_at ASC"
            args: list[Any] = [sc]
        else:
            sql = "SELECT * FROM roles ORDER BY is_system DESC, created_at ASC"
            args = []
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [r for r in (self._decode_role(x) for x in rows) if r]

    def get_role(self, rid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM roles WHERE id=?", (rid,))
        return self._decode_role(r)

    def create_role(
        self,
        *,
        name: str,
        permissions: list[str],
        tenant_id: str = "*",
        description: str = "",
        role_id: str | None = None,
    ) -> dict[str, Any]:
        rid = (role_id or f"ROLE-{uuid.uuid4().hex[:8]}").strip()
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO roles(id, tenant_id, name, description, permissions_json, is_system, created_at, updated_at) "
                "VALUES(?,?,?,?,?,0,?,?)",
                (rid, tenant_id, name.strip(), description.strip(), json.dumps(permissions, ensure_ascii=False), now, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_role(rid)  # type: ignore[return-value]

    def update_role(self, rid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        if "name" in patch and patch["name"] is not None:
            cols["name"] = str(patch["name"]).strip()
        if "description" in patch and patch["description"] is not None:
            cols["description"] = str(patch["description"]).strip()
        if "permissions" in patch and isinstance(patch["permissions"], list):
            cols["permissions_json"] = json.dumps([str(p) for p in patch["permissions"]], ensure_ascii=False)
        if not cols:
            return self.get_role(rid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE roles SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), rid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_role(rid)

    def delete_role(self, rid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM roles WHERE id=? AND is_system=0", (rid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Users ----------------
    @staticmethod
    def _decode_user(d: dict[str, Any] | None, *, include_secret: bool = False) -> dict[str, Any] | None:
        if not d:
            return None
        try:
            prefs = json.loads(d.pop("preferences_json", "{}") or "{}")
        except Exception:
            prefs = {}
        d["preferences"] = prefs if isinstance(prefs, dict) else {}
        d["bio"] = d.get("bio") or ""
        d["role_title"] = d.get("role_title") or ""
        d["email"] = d.get("email") or ""
        d["phone"] = d.get("phone") or ""
        d["argi_id"] = d.get("argi_id") or ""
        d["department"] = d.get("department") or ""
        d["job_title"] = d.get("job_title") or ""
        d["real_name_status"] = d.get("real_name_status") or ("verified" if d["phone"] else "unverified")
        d["im_status"] = d.get("im_status") or "active"
        d["last_login_at"] = d.get("last_login_at") or ""
        if not include_secret:
            d.pop("password_hash", None)
        return d

    def get_user_by_username(self, username: str, *, include_secret: bool = False) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM users WHERE username=?", (username.strip(),))
        return self._decode_user(r, include_secret=include_secret)

    def get_user(self, uid: str, *, tenant_id: str | None = None, include_secret: bool = False) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        with self._conn() as conn:
            if sc:
                r = self._fetchone(conn, "SELECT * FROM users WHERE (id=? OR username=?) AND tenant_id=?", (uid, uid, sc))
            else:
                r = self._fetchone(conn, "SELECT * FROM users WHERE id=? OR username=?", (uid, uid))
        return self._decode_user(r, include_secret=include_secret)

    def list_users(
        self,
        *,
        tenant_id: str | None = None,
        role_id: str | None = None,
        status: str | None = None,
        q: str = "",
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM users WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if role_id:
            sql += " AND role_id=?"
            args.append(role_id)
        if status:
            sql += " AND status=?"
            args.append(status)
        if q.strip():
            sql += " AND (username LIKE ? OR display_name LIKE ? OR email LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat])
        sql += " ORDER BY created_at DESC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [u for u in (self._decode_user(r, include_secret=False) for r in rows) if u]

    def create_user(
        self,
        *,
        username: str,
        password_hash: str,
        tenant_id: str = DEFAULT_TENANT_ID,
        role_id: str = "member",
        display_name: str = "",
        role_title: str = "ArgiAI 工作台成员",
        bio: str = "正在使用 ArgiAI 智能工作台与阿吉社区",
        avatar_color: str = "#7C3AED",
        avatar_url: str = "",
        email: str = "",
        phone: str = "",
        argi_id: str = "",
        department: str = "",
        job_title: str = "",
        real_name_status: str = "",
        im_status: str = "active",
        status: str = "active",
        user_id: str | None = None,
    ) -> dict[str, Any]:
        uid = (user_id or f"U-{uuid.uuid4().hex[:10]}").strip()
        uname = username.strip()
        now = utcnow()
        clean_phone = phone.strip()
        final_rn = (real_name_status or ("verified" if clean_phone else "unverified")).strip()
        base_argi = (argi_id or make_argi_id_candidate(uname, uid)).strip()
        with self._lock, self._conn() as conn:
            cand_argi = base_argi
            idx = 2
            while self._fetchone(conn, "SELECT id FROM users WHERE LOWER(argi_id)=LOWER(?) LIMIT 1", (cand_argi,)):
                cand_argi = f"{base_argi}_{idx}"
                idx += 1
            cur = self._exec(
                conn,
                "INSERT INTO users(id, username, tenant_id, role_id, password_hash, display_name, role_title, bio, "
                "avatar_color, avatar_url, email, phone, argi_id, department, job_title, real_name_status, im_status, "
                "preferences_json, status, last_login_at, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    uid,
                    uname,
                    tenant_id,
                    role_id,
                    password_hash,
                    (display_name or uname).strip(),
                    role_title.strip(),
                    bio.strip(),
                    avatar_color.strip() or "#7C3AED",
                    (avatar_url or "").strip(),
                    email.strip(),
                    clean_phone,
                    cand_argi,
                    department.strip(),
                    job_title.strip(),
                    final_rn,
                    (im_status or "active").strip(),
                    json.dumps({}, ensure_ascii=False),
                    status,
                    "",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        try:
            self.ensure_user_wallet(uid, tenant_id)
        except Exception:
            pass
        return self.get_user(uid)  # type: ignore[return-value]

    def update_user(self, uid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        existing = self.get_user(uid, include_secret=True)
        if not existing:
            return None
        real_id = existing["id"]
        allowed = {
            "tenant_id",
            "role_id",
            "password_hash",
            "display_name",
            "role_title",
            "bio",
            "avatar_color",
            "avatar_url",
            "email",
            "phone",
            "argi_id",
            "department",
            "job_title",
            "real_name_status",
            "im_status",
            "status",
            "last_login_at",
        }
        cols: dict[str, Any] = {k: v for k, v in patch.items() if k in allowed and v is not None}
        if "phone" in cols and str(cols["phone"]).strip() and "real_name_status" not in cols and existing.get("real_name_status") == "unverified":
            cols["real_name_status"] = "verified"
        if "preferences" in patch and isinstance(patch["preferences"], dict):
            cols["preferences_json"] = json.dumps({**existing.get("preferences", {}), **patch["preferences"]}, ensure_ascii=False)
        if not cols:
            return self.get_user(real_id)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE users SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), real_id))
            if self.dialect == "mysql":
                cur.close()
        return self.get_user(real_id)

    def delete_user(self, uid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM users WHERE id=?", (uid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def count_users(self, *, tenant_id: str | None = None, role_id: str | None = None, status: str | None = None) -> int:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT COUNT(*) AS n FROM users WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if role_id:
            sql += " AND role_id=?"
            args.append(role_id)
        if status:
            sql += " AND status=?"
            args.append(status)
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        return int((r or {}).get("n") or 0)

    # ---------------- Admin Audit Logs ----------------
    def add_audit_log(
        self,
        *,
        tenant_id: str,
        actor_id: str,
        actor_username: str,
        actor_role: str,
        action: str,
        target_type: str,
        target_id: str = "",
        summary: str,
        detail: dict[str, Any] | None = None,
        ip: str = "",
    ) -> dict[str, Any]:
        aid = f"AUD-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO admin_audit_logs(id, tenant_id, actor_id, actor_username, actor_role, action, target_type, "
                "target_id, summary, detail_json, ip, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    aid,
                    tenant_id or DEFAULT_TENANT_ID,
                    actor_id,
                    actor_username,
                    actor_role,
                    action,
                    target_type,
                    target_id,
                    summary[:500],
                    json.dumps(detail or {}, ensure_ascii=False),
                    ip[:60],
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return {
            "id": aid,
            "tenant_id": tenant_id or DEFAULT_TENANT_ID,
            "actor_id": actor_id,
            "actor_username": actor_username,
            "actor_role": actor_role,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "summary": summary[:500],
            "detail": detail or {},
            "ip": ip[:60],
            "created_at": now,
        }

    def list_audit_logs(
        self,
        *,
        tenant_id: str | None = None,
        action: str | None = None,
        target_type: str | None = None,
        actor: str | None = None,
        q: str = "",
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM admin_audit_logs WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if action:
            sql += " AND action=?"
            args.append(action)
        if target_type:
            sql += " AND target_type=?"
            args.append(target_type)
        if actor:
            sql += " AND actor_username=?"
            args.append(actor)
        if q.strip():
            sql += " AND (summary LIKE ? OR target_id LIKE ? OR actor_username LIKE ? OR action LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat, pat])
        sql += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
        args.append(max(1, min(500, limit)))
        args.append(max(0, int(offset)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for d in rows:
            try:
                d["detail"] = json.loads(d.pop("detail_json", "{}") or "{}")
            except Exception:
                d["detail"] = {}
            out.append(d)
        return out

    def count_audit_logs(
        self,
        *,
        tenant_id: str | None = None,
        action: str | None = None,
        target_type: str | None = None,
        actor: str | None = None,
        q: str = "",
    ) -> int:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT COUNT(*) AS n FROM admin_audit_logs WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if action:
            sql += " AND action=?"
            args.append(action)
        if target_type:
            sql += " AND target_type=?"
            args.append(target_type)
        if actor:
            sql += " AND actor_username=?"
            args.append(actor)
        if q.strip():
            sql += " AND (summary LIKE ? OR target_id LIKE ? OR actor_username LIKE ? OR action LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat, pat])
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        return int((r or {}).get("n") or 0)

    # ---------------- Sessions ----------------
    def create_session(
        self,
        title: str = "新对话",
        runner: str = "hermes",
        task_id: str = "",
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        owner_id: str = "owner",
        model_key: str = "",
        approval_mode: str = "high_risk",
        project_id: str = "",
    ) -> dict[str, Any]:
        sid = f"S-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        amode = approval_mode if approval_mode in ("high_risk", "always", "auto") else "high_risk"
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO sessions(id, tenant_id, owner_id, title, task_id, project_id, runner, model_key, approval_mode, created_at, updated_at, deleted_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL)",
                (sid, tenant_id or DEFAULT_TENANT_ID, owner_id or "owner", title.strip() or "新对话", task_id, (project_id or "").strip(), runner, (model_key or "").strip(), amode, now, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_session(sid)  # type: ignore[return-value]

    def get_session(self, sid: str, *, tenant_id: str | None = None, include_deleted: bool = False) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM sessions WHERE id=?"
        args: list[Any] = [sid]
        if not include_deleted:
            sql += " AND deleted_at IS NULL"
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._conn() as conn:
            return self._fetchone(conn, sql, args)

    def list_sessions(
        self,
        q: str = "",
        *,
        tenant_id: str | None = None,
        owner_id: str | None = None,
        project_id: str | None = None,
        include_deleted: bool = False,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM sessions WHERE 1=1"
        args: list[Any] = []
        if not include_deleted:
            sql += " AND deleted_at IS NULL"
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if owner_id:
            sql += " AND owner_id=?"
            args.append(owner_id)
        if project_id is not None and project_id != "":
            sql += " AND project_id=?"
            args.append(project_id)
        if q.strip():
            sql += " AND (title LIKE ? OR id LIKE ? OR owner_id LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat])
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(500, limit)))
        with self._conn() as conn:
            return self._fetchall(conn, sql, args)

    def update_session(self, sid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"title", "task_id", "project_id", "runner", "model_key", "approval_mode", "deleted_at"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_session(sid, include_deleted=True)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE sessions SET {sets}, updated_at=? WHERE id=?", (*clean.values(), utcnow(), sid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_session(sid, include_deleted=True)

    def hard_delete_session(self, sid: str) -> bool:
        with self._lock, self._conn() as conn:
            for tbl in ("messages", "receipts", "artifacts", "confirmations", "runs"):
                c = self._exec(conn, f"DELETE FROM {tbl} WHERE session_id=?", (sid,))
                if self.dialect == "mysql":
                    c.close()
            cur = self._exec(conn, "DELETE FROM sessions WHERE id=?", (sid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Tasks ----------------
    def create_task(
        self,
        title: str,
        description: str = "",
        session_id: str = "",
        runner: str = "hermes",
        model: str = "",
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        owner_id: str = "owner",
        project_id: str = "",
    ) -> dict[str, Any]:
        tid = f"T-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO tasks(id, tenant_id, owner_id, title, description, session_id, project_id, status, runner, model, created_at, updated_at, deleted_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL)",
                (tid, tenant_id or DEFAULT_TENANT_ID, owner_id or "owner", title.strip() or "未命名任务", description, session_id, (project_id or "").strip(), "pending", runner, model, now, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_task(tid)  # type: ignore[return-value]

    def get_task(self, tid: str, *, tenant_id: str | None = None, include_deleted: bool = False) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        # 包任务仅能经工作空间成员和实例鉴权后的专用接口读取与审批。
        sql = "SELECT * FROM tasks WHERE id=? AND pack_instance_id=''"
        args: list[Any] = [tid]
        if not include_deleted:
            sql += " AND deleted_at IS NULL"
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        if r:
            r["description"] = r.get("description") or ""
        return r

    def list_tasks(
        self,
        *,
        status: str | None = None,
        q: str = "",
        tenant_id: str | None = None,
        project_id: str | None = None,
        include_deleted: bool = False,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM tasks WHERE pack_instance_id=''"
        args: list[Any] = []
        if not include_deleted:
            sql += " AND deleted_at IS NULL"
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if project_id is not None and project_id != "":
            sql += " AND project_id=?"
            args.append(project_id)
        if status:
            sql += " AND status=?"
            args.append(status)
        if q.strip():
            sql += " AND (title LIKE ? OR description LIKE ? OR id LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat])
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(500, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        for r in rows:
            r["description"] = r.get("description") or ""
        return rows

    def update_task(self, tid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"title", "description", "session_id", "project_id", "status", "runner", "model", "deleted_at"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_task(tid, include_deleted=True)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE tasks SET {sets}, updated_at=? WHERE id=? AND pack_instance_id=''", (*clean.values(), utcnow(), tid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_task(tid, include_deleted=True)

    def hard_delete_task(self, tid: str) -> bool:
        with self._lock, self._conn() as conn:
            for tbl in ("receipts", "artifacts", "confirmations", "runs"):
                c = self._exec(conn, f"DELETE FROM {tbl} WHERE task_id=?", (tid,))
                if self.dialect == "mysql":
                    c.close()
            cur = self._exec(conn, "DELETE FROM tasks WHERE id=? AND pack_instance_id=''", (tid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Runs ----------------
    def create_run(
        self,
        *,
        run_id: str | None = None,
        session_id: str = "",
        task_id: str = "",
        runner: str = "hermes",
        model: str = "",
        kind: str = "chat",
        prompt: str = "",
        tenant_id: str = DEFAULT_TENANT_ID,
        owner_id: str = "owner",
    ) -> dict[str, Any]:
        rid = run_id or f"R-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO runs(id, tenant_id, owner_id, session_id, task_id, runner, model, status, kind, prompt, started_at, ended_at, error, hermes_run_id) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,NULL,'')",
                (rid, tenant_id or DEFAULT_TENANT_ID, owner_id or "owner", session_id, task_id, runner, model, "queued", kind, prompt, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_run(rid)  # type: ignore[return-value]

    def get_run(self, rid: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM runs WHERE id=?"
        args: list[Any] = [rid]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        if r:
            r["prompt"] = r.get("prompt") or ""
        return r

    def list_runs(
        self,
        *,
        session_id: str = "",
        task_id: str = "",
        tenant_id: str | None = None,
        status: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM runs WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        if task_id:
            sql += " AND task_id=?"
            args.append(task_id)
        if status:
            sql += " AND status=?"
            args.append(status)
        sql += " ORDER BY started_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        for r in rows:
            r["prompt"] = r.get("prompt") or ""
        return rows

    def update_run(self, rid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"runner", "model", "status", "ended_at", "error", "hermes_run_id"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_run(rid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE runs SET {sets} WHERE id=?", (*clean.values(), rid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_run(rid)

    # ---------------- Messages ----------------
    def add_message(
        self,
        *,
        session_id: str = "",
        task_id: str = "",
        run_id: str = "",
        role: str,
        content: str,
        reasoning: str = "",
        refs: list[str] | None = None,
        tenant_id: str = DEFAULT_TENANT_ID,
    ) -> dict[str, Any]:
        mid = f"MSG-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        seq_no = self._next_seq_no()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO messages(id, tenant_id, session_id, task_id, run_id, role, content, reasoning, refs_json, seq_no, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (
                    mid,
                    tenant_id or DEFAULT_TENANT_ID,
                    session_id,
                    task_id,
                    run_id,
                    role,
                    content,
                    reasoning,
                    json.dumps(refs or [], ensure_ascii=False),
                    seq_no,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
            if session_id:
                c2 = self._exec(conn, "UPDATE sessions SET updated_at=? WHERE id=?", (now, session_id))
                if self.dialect == "mysql":
                    c2.close()
        return {
            "id": mid,
            "tenant_id": tenant_id or DEFAULT_TENANT_ID,
            "session_id": session_id,
            "task_id": task_id,
            "run_id": run_id,
            "role": role,
            "content": content,
            "reasoning": reasoning,
            "refs": refs or [],
            "created_at": now,
        }

    def list_messages(self, *, session_id: str = "", task_id: str = "", tenant_id: str | None = None) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        if session_id:
            sql, args = "SELECT * FROM messages WHERE session_id=?", [session_id]
        elif task_id:
            sql, args = "SELECT * FROM messages WHERE task_id=?", [task_id]
        else:
            return []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY seq_no ASC, created_at ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for d in rows:
            try:
                d["refs"] = json.loads(d.pop("refs_json", "[]") or "[]")
            except Exception:
                d["refs"] = []
            d["reasoning"] = d.get("reasoning") or ""
            d.pop("seq_no", None)
            out.append(d)
        return out

    # ---------------- Receipts / Run Events ----------------
    def append_event(
        self,
        *,
        run_id: str,
        session_id: str = "",
        task_id: str = "",
        event_type: str,
        payload: dict[str, Any],
        actor: str = "system",
        tenant_id: str = DEFAULT_TENANT_ID,
    ) -> dict[str, Any]:
        now = utcnow()
        with self._lock, self._conn() as conn:
            r = self._fetchone(conn, "SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM receipts WHERE run_id=?", (run_id,))
            seq = int((r or {}).get("n") or 1)
            eid = f"EV-{uuid.uuid4().hex[:10]}"
            cur = self._exec(
                conn,
                "INSERT INTO receipts(id, tenant_id, run_id, session_id, task_id, seq, type, at, actor, payload_json) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (eid, tenant_id or DEFAULT_TENANT_ID, run_id, session_id, task_id, seq, event_type, now, actor, json.dumps(payload, ensure_ascii=False)),
            )
            if self.dialect == "mysql":
                cur.close()
        return {
            "id": eid,
            "tenant_id": tenant_id or DEFAULT_TENANT_ID,
            "seq": seq,
            "type": event_type,
            "at": now,
            "actor": actor,
            "run_id": run_id,
            "session_id": session_id,
            "task_id": task_id,
            "payload": payload,
        }

    def list_events(self, run_id: str, after: int = 0) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT * FROM receipts WHERE run_id=? AND seq>? ORDER BY seq ASC",
                (run_id, after),
            )
        out = []
        for d in rows:
            try:
                d["payload"] = json.loads(d.pop("payload_json", "{}") or "{}")
            except Exception:
                d["payload"] = {}
            out.append(d)
        return out

    # ---------------- Artifacts ----------------
    def add_artifact(
        self,
        *,
        run_id: str = "",
        session_id: str = "",
        task_id: str = "",
        name: str,
        path: str,
        mime: str = "text/markdown",
        size: int = 0,
        tenant_id: str = DEFAULT_TENANT_ID,
    ) -> dict[str, Any]:
        aid = f"A-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO artifacts(id, tenant_id, run_id, session_id, task_id, name, path, mime, size, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (aid, tenant_id or DEFAULT_TENANT_ID, run_id, session_id, task_id, name, path, mime, size, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return {
            "id": aid,
            "tenant_id": tenant_id or DEFAULT_TENANT_ID,
            "run_id": run_id,
            "session_id": session_id,
            "task_id": task_id,
            "name": name,
            "path": path,
            "mime": mime,
            "size": size,
            "created_at": now,
        }

    def list_artifacts(
        self,
        *,
        run_id: str = "",
        session_id: str = "",
        task_id: str = "",
        tenant_id: str | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM artifacts WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if run_id:
            sql += " AND run_id=?"
            args.append(run_id)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        if task_id:
            sql += " AND task_id=?"
            args.append(task_id)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(500, limit)))
        with self._conn() as conn:
            return self._fetchall(conn, sql, args)

    def delete_artifact(self, aid: str, *, tenant_id: str | None = None) -> bool:
        sc = _scope_tenant(tenant_id)
        sql = "DELETE FROM artifacts WHERE id=?"
        args: list[Any] = [aid]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, sql, args)
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Confirmations (Approval Gate) ----------------
    def create_confirmation(self, rec: dict[str, Any]) -> dict[str, Any]:
        cid = rec.get("id") or f"APR-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO confirmations(id, tenant_id, run_id, session_id, task_id, hermes_run_id, hermes_approval_id, "
                "subject, action, tool_name, risk_level, title, reason, args_json, status, decision, decided_by, "
                "decided_note, created_at, decided_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING','','','',?,'')",
                (
                    cid,
                    rec.get("tenant_id") or DEFAULT_TENANT_ID,
                    rec.get("run_id", ""),
                    rec.get("session_id", ""),
                    rec.get("task_id", ""),
                    rec.get("hermes_run_id", ""),
                    rec.get("hermes_approval_id", ""),
                    rec.get("subject", "owner"),
                    rec.get("action", "high_risk"),
                    rec.get("tool_name", ""),
                    rec.get("risk_level", "high"),
                    rec.get("title", "高危操作待确认"),
                    rec.get("reason", ""),
                    json.dumps(rec.get("args") or {}, ensure_ascii=False),
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_confirmation(cid)  # type: ignore[return-value]

    @staticmethod
    def _decode_confirmation(d: dict[str, Any] | None) -> dict[str, Any] | None:
        if not d:
            return None
        try:
            d["args"] = json.loads(d.pop("args_json", "{}") or "{}")
        except Exception:
            d["args"] = {}
        d["reason"] = d.get("reason") or ""
        d["decided_note"] = d.get("decided_note") or ""
        return d

    def get_confirmation(self, cid: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM confirmations WHERE id=?"
        args: list[Any] = [cid]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        return self._decode_confirmation(r)

    def list_confirmations(
        self,
        *,
        status: str | None = None,
        run_id: str | None = None,
        session_id: str | None = None,
        tenant_id: str | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM confirmations WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if status:
            sql += " AND status=?"
            args.append(status)
        if run_id:
            sql += " AND run_id=?"
            args.append(run_id)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(500, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [c for c in (self._decode_confirmation(r) for r in rows) if c]

    def decide_confirmation(self, cid: str, decision: str, decided_by: str, note: str = "") -> dict[str, Any] | None:
        new_status = "APPROVED" if decision == "approve" else "REJECTED"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE confirmations SET status=?, decision=?, decided_by=?, decided_note=?, decided_at=? "
                "WHERE id=? AND status='PENDING'",
                (new_status, decision, decided_by, note, now, cid),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
            if affected == 0:
                return None
        return self.get_confirmation(cid)

    # ---------------- Memories ----------------
    def create_memory(
        self,
        *,
        scope: str = "personal",
        content: str,
        state: str = "adopted",
        source_ref: str = "manual",
        tenant_id: str = DEFAULT_TENANT_ID,
        owner_id: str = "owner",
        project_id: str = "",
        bot_id: str = "",
        category: str = "fact",
        confidence: float = 1.0,
    ) -> dict[str, Any]:
        mid = f"M-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        eff = now if state == "adopted" else None
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO memories(id, tenant_id, owner_id, scope, project_id, bot_id, category, confidence, hit_count, last_used_at, content, state, source_ref, effective_at, expires_at, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,0,'',?,?,?,?,NULL,?,?)",
                (
                    mid,
                    tenant_id or DEFAULT_TENANT_ID,
                    owner_id or "owner",
                    scope,
                    project_id or "",
                    bot_id or "",
                    category or "fact",
                    float(confidence),
                    content.strip(),
                    state,
                    source_ref,
                    eff,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_memory(mid)  # type: ignore[return-value]

    def get_memory(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM memories WHERE id=?"
        args: list[Any] = [mid]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._conn() as conn:
            return self._fetchone(conn, sql, args)

    def list_memories(
        self,
        *,
        scope: str | None = None,
        state: str | None = None,
        q: str = "",
        tenant_id: str | None = None,
        owner_id: str | None = None,
        project_id: str | None = None,
        bot_id: str | None = None,
        category: str | None = None,
        limit: int = 300,
    ) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM memories WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if scope:
            sql += " AND scope=?"
            args.append(scope)
        if state:
            sql += " AND state=?"
            args.append(state)
        if owner_id:
            sql += " AND owner_id=?"
            args.append(owner_id)
        if project_id:
            sql += " AND project_id=?"
            args.append(project_id)
        if bot_id:
            sql += " AND bot_id=?"
            args.append(bot_id)
        if category:
            sql += " AND category=?"
            args.append(category)
        if q.strip():
            sql += " AND content LIKE ?"
            args.append(f"%{q.strip()}%")
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(500, limit)))
        with self._conn() as conn:
            return self._fetchall(conn, sql, args)

    def update_memory(self, mid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"scope", "content", "state", "effective_at", "expires_at", "project_id", "bot_id", "category", "confidence", "source_ref"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_memory(mid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE memories SET {sets}, updated_at=? WHERE id=?", (*clean.values(), utcnow(), mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_memory(mid)

    def touch_memory_hits(self, memory_ids: list[str]) -> None:
        clean_ids = [str(x).strip() for x in memory_ids if str(x).strip()]
        if not clean_ids:
            return
        now = utcnow()
        with self._lock, self._conn() as conn:
            for mid in clean_ids[:20]:
                cur = self._exec(
                    conn,
                    "UPDATE memories SET hit_count = COALESCE(hit_count, 0) + 1, last_used_at=? WHERE id=?",
                    (now, mid),
                )
                if self.dialect == "mysql":
                    cur.close()

    def delete_memory(self, mid: str, *, tenant_id: str | None = None) -> bool:
        sc = _scope_tenant(tenant_id)
        sql = "DELETE FROM memories WHERE id=?"
        args: list[Any] = [mid]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, sql, args)
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Settings ----------------
    def get_settings(self, group: str | None = None) -> dict[str, Any]:
        with self._conn() as conn:
            if group is not None:
                rows = self._fetchall(conn, "SELECT `key`, value_json FROM settings WHERE group_name=?", (group,))
                return {r["key"]: json.loads(r["value_json"]) for r in rows}
            out: dict[str, dict[str, Any]] = {}
            for r in self._fetchall(conn, "SELECT group_name, `key`, value_json FROM settings"):
                out.setdefault(r["group_name"], {})[r["key"]] = json.loads(r["value_json"])
            return out

    def list_settings_rows(self, group: str | None = None) -> list[dict[str, Any]]:
        with self._conn() as conn:
            if group:
                rows = self._fetchall(conn, "SELECT group_name, `key`, value_json, updated_at FROM settings WHERE group_name=? ORDER BY `key`", (group,))
            else:
                rows = self._fetchall(conn, "SELECT group_name, `key`, value_json, updated_at FROM settings ORDER BY group_name, `key`")
        out = []
        for r in rows:
            try:
                val = json.loads(r["value_json"])
            except Exception:
                val = r["value_json"]
            out.append({"group": r["group_name"], "key": r["key"], "value": val, "updated_at": r["updated_at"]})
        return out

    def set_setting(self, group: str, key: str, value: Any) -> None:
        with self._lock, self._conn() as conn:
            self._upsert(
                conn,
                "settings",
                ["group_name", "key", "value_json", "updated_at"],
                (group, key, json.dumps(value, ensure_ascii=False), utcnow()),
                ["group_name", "key"],
            )

    def set_settings_bulk(self, group: str, values: dict[str, Any]) -> None:
        now = utcnow()
        with self._lock, self._conn() as conn:
            for k, v in values.items():
                self._upsert(
                    conn,
                    "settings",
                    ["group_name", "key", "value_json", "updated_at"],
                    (group, k, json.dumps(v, ensure_ascii=False), now),
                    ["group_name", "key"],
                )

    def delete_setting(self, group: str, key: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM settings WHERE group_name=? AND `key`=?", (group, key))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Revoked Tokens & Idempotency ----------------
    def revoke_jti(self, jti: str, exp: int, *, username: str = "", tenant_id: str = "", reason: str = "logout") -> None:
        now_ts = int(datetime.now(UTC).timestamp())
        with self._lock, self._conn() as conn:
            c1 = self._exec(conn, "DELETE FROM revoked_tokens WHERE exp < ?", (now_ts,))
            if self.dialect == "mysql":
                c1.close()
            self._upsert(
                conn,
                "revoked_tokens",
                ["jti", "exp", "username", "tenant_id", "reason", "revoked_at"],
                (jti, int(exp), username, tenant_id, reason, utcnow()),
                ["jti"],
            )

    def is_jti_revoked(self, jti: str) -> bool:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT 1 AS hit FROM revoked_tokens WHERE jti=?", (jti,))
        return r is not None

    def list_revoked_tokens(self, *, tenant_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        sc = _scope_tenant(tenant_id)
        sql = "SELECT * FROM revoked_tokens WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY revoked_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            return self._fetchall(conn, sql, args)

    def purge_expired_revoked_tokens(self) -> int:
        now_ts = int(datetime.now(UTC).timestamp())
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM revoked_tokens WHERE exp < ?", (now_ts,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected

    def get_idem(self, key: str, scope: str) -> str | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT result FROM idem WHERE `key`=? AND scope=?", (key, scope))
        return str(r["result"]) if r else None

    def remember_idem(self, key: str, scope: str, result: str) -> bool:
        try:
            with self._lock, self._conn() as conn:
                cur = self._exec(conn, "INSERT INTO idem(`key`, scope, result, created_at) VALUES(?,?,?,?)", (key, scope, result, utcnow()))
                if self.dialect == "mysql":
                    cur.close()
            return True
        except Exception:
            return False

    # ---------------- Community CMS Contents ----------------
    @staticmethod
    def _decode_cms(d: dict[str, Any] | None) -> dict[str, Any] | None:
        if not d:
            return None
        try:
            tags = json.loads(d.pop("tags_json", "[]") or "[]")
        except Exception:
            tags = []
        d["tags"] = [str(t) for t in tags] if isinstance(tags, list) else []
        d["pinned"] = bool(d.get("pinned"))
        d["section_route"] = d.get("section_route") or ""
        d["source_route"] = d.get("source_route") or ""
        d["body_format"] = d.get("body_format") or "html"
        d["status_label"] = d.get("status_label") or ""
        d["summary"] = d.get("summary") or ""
        d["body"] = d.get("body") or ""
        d["cover_url"] = d.get("cover_url") or ""
        d["link_url"] = d.get("link_url") or ""
        d["author"] = d.get("author") or "阿吉社区"
        d["cms_edited"] = (not d["source_route"]) or (str(d.get("updated_at") or "") != str(d.get("created_at") or ""))
        return d

    def list_community_contents(
        self,
        *,
        module: str | None = None,
        section_route: str | None = None,
        kind: str | None = None,
        status: str | None = None,
        q: str = "",
        limit: int = 100,
        offset: int = 0,
        include_body: bool = True,
        exclude_deleted: bool = True,
    ) -> list[dict[str, Any]]:
        cols = (
            "*"
            if include_body
            else "id, tenant_id, module, section_route, source_route, kind, title, summary, "
                 "body_format, cover_url, link_url, tags_json, status, status_label, pinned, "
                 "sort_order, author, created_at, updated_at, (CASE WHEN LENGTH(COALESCE(body, '')) > 0 THEN 1 ELSE 0 END) AS has_body"
        )
        sql = f"SELECT {cols} FROM community_contents WHERE 1=1"
        args: list[Any] = []
        if module:
            sql += " AND module=?"
            args.append(module)
        if section_route:
            sql += " AND section_route=?"
            args.append(section_route)
        if kind:
            sql += " AND kind=?"
            args.append(kind)
        if status:
            sql += " AND status=?"
            args.append(status)
        elif exclude_deleted:
            sql += " AND status!='deleted'"
        if q.strip():
            sql += " AND (title LIKE ? OR summary LIKE ? OR author LIKE ? OR tags_json LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat, pat])
        sql += " ORDER BY pinned DESC, sort_order DESC, created_at DESC LIMIT ? OFFSET ?"
        args.extend([max(1, min(600, limit)), max(0, int(offset))])
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for r in rows:
            item = self._decode_cms(r)
            if item:
                if not include_body:
                    item["has_body"] = bool(r.get("has_body")) if isinstance(r, dict) else bool(r["has_body"])
                out.append(item)
        return out

    def count_community_contents(
        self,
        *,
        module: str | None = None,
        section_route: str | None = None,
        kind: str | None = None,
        status: str | None = None,
        q: str = "",
        exclude_deleted: bool = True,
    ) -> int:
        sql = "SELECT COUNT(*) AS c FROM community_contents WHERE 1=1"
        args: list[Any] = []
        if module:
            sql += " AND module=?"
            args.append(module)
        if section_route:
            sql += " AND section_route=?"
            args.append(section_route)
        if kind:
            sql += " AND kind=?"
            args.append(kind)
        if status:
            sql += " AND status=?"
            args.append(status)
        elif exclude_deleted:
            sql += " AND status!='deleted'"
        if q.strip():
            sql += " AND (title LIKE ? OR summary LIKE ? OR author LIKE ? OR tags_json LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat, pat])
        with self._conn() as conn:
            r = self._fetchone(conn, sql, args)
        return int((r or {}).get("c") or 0)

    def cms_summary_counts(self) -> dict[str, dict[str, int]]:
        by_module: dict[str, int] = {}
        by_status: dict[str, int] = {}
        with self._conn() as conn:
            m_rows = self._fetchall(
                conn,
                "SELECT module, COUNT(*) AS c FROM community_contents WHERE status!='deleted' GROUP BY module",
            )
            s_rows = self._fetchall(
                conn,
                "SELECT status, COUNT(*) AS c FROM community_contents WHERE status!='deleted' GROUP BY status",
            )
        for r in m_rows:
            d = _row(r) or {}
            by_module[str(d.get("module") or "community")] = int(d.get("c") or 0)
        for r in s_rows:
            d = _row(r) or {}
            by_status[str(d.get("status") or "published")] = int(d.get("c") or 0)
        return {"by_module": by_module, "by_status": by_status}

    def map_community_source_routes(self) -> dict[str, dict[str, str]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT id, source_route, status FROM community_contents WHERE source_route!=''",
            )
        out: dict[str, dict[str, str]] = {}
        for r in rows:
            d = _row(r) or {}
            sr = str(d.get("source_route") or "").strip()
            if sr:
                out[sr] = {"id": str(d.get("id") or ""), "status": str(d.get("status") or "")}
        return out

    def list_hidden_community_source_routes(self) -> list[str]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT source_route FROM community_contents WHERE source_route!='' AND status!='published'",
            )
        return [str((_row(r) or {}).get("source_route") or "") for r in rows if (_row(r) or {}).get("source_route")]

    def get_community_content(self, cid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM community_contents WHERE id=?", (cid,))
        return self._decode_cms(r)

    def get_community_content_by_source_route(self, source_route: str) -> dict[str, Any] | None:
        sr = (source_route or "").strip()
        if not sr:
            return None
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM community_contents WHERE source_route=? LIMIT 1", (sr,))
        return self._decode_cms(r)

    def create_community_content(
        self,
        *,
        title: str,
        module: str = "community",
        section_route: str = "",
        source_route: str = "",
        kind: str = "资讯",
        summary: str = "",
        body: str = "",
        body_format: str = "html",
        cover_url: str = "",
        link_url: str = "",
        tags: list[str] | None = None,
        status: str = "published",
        status_label: str = "",
        pinned: bool = False,
        sort_order: int = 0,
        author: str = "阿吉社区",
        tenant_id: str = "*",
    ) -> dict[str, Any]:
        cid = f"CMS-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO community_contents(id, tenant_id, module, section_route, source_route, kind, title, summary, "
                "body, body_format, cover_url, link_url, tags_json, status, status_label, pinned, sort_order, author, "
                "created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    cid,
                    tenant_id or "*",
                    module.strip() or "community",
                    section_route.strip(),
                    source_route.strip(),
                    kind.strip() or "资讯",
                    title.strip(),
                    summary.strip(),
                    body,
                    (body_format or "html").strip() or "html",
                    cover_url.strip(),
                    link_url.strip(),
                    json.dumps([str(t).strip() for t in (tags or []) if str(t).strip()], ensure_ascii=False),
                    status,
                    status_label.strip(),
                    1 if pinned else 0,
                    int(sort_order),
                    author.strip() or "阿吉社区",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_community_content(cid)  # type: ignore[return-value]

    def update_community_content(self, cid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in (
            "module",
            "section_route",
            "source_route",
            "kind",
            "title",
            "summary",
            "body",
            "body_format",
            "cover_url",
            "link_url",
            "status",
            "status_label",
            "author",
        ):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip() if k != "body" else str(patch[k])
        if "pinned" in patch and patch["pinned"] is not None:
            cols["pinned"] = 1 if patch["pinned"] else 0
        if "sort_order" in patch and patch["sort_order"] is not None:
            cols["sort_order"] = int(patch["sort_order"])
        if "tags" in patch and isinstance(patch["tags"], list):
            cols["tags_json"] = json.dumps([str(t).strip() for t in patch["tags"] if str(t).strip()], ensure_ascii=False)
        if not cols:
            return self.get_community_content(cid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE community_contents SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), cid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_community_content(cid)

    def delete_community_content(self, cid: str, *, hard: bool = False) -> bool:
        existing = self.get_community_content(cid)
        if not existing:
            return False
        # 存量同步条目默认软删除（status='deleted'），确保前台立即隐藏且重启不会自动复活
        if existing.get("source_route") and not hard:
            self.update_community_content(cid, {"status": "deleted"})
            return True
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM community_contents WHERE id=?", (cid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Token Usage & Cost Analytics ----------------
    def record_token_usage(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        user_id: str = "",
        username: str = "owner",
        run_id: str = "",
        session_id: str = "",
        task_id: str = "",
        runner: str = "hermes",
        provider: str = "",
        model: str = "",
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
        total_tokens: int = 0,
        cost_cny: float = 0.0,
        latency_ms: int = 0,
        status: str = "succeeded",
        credits_charged_micro: int = 0,
        billing_rate_json: str = "",
        source_scene: str = "workbench_chat",
        billing_source: str = "platform_credits",
    ) -> dict[str, Any]:
        uid = f"USG-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        p_t = max(0, int(prompt_tokens))
        c_t = max(0, int(completion_tokens))
        tot = max(p_t + c_t, int(total_tokens))
        cm = max(0, int(credits_charged_micro))
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO token_usage(id, tenant_id, user_id, username, run_id, session_id, task_id, runner, provider, model, "
                "prompt_tokens, completion_tokens, total_tokens, cost_cny, latency_ms, status, credits_charged_micro, billing_rate_json, source_scene, billing_source, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    uid,
                    tenant_id or DEFAULT_TENANT_ID,
                    user_id,
                    username or "owner",
                    run_id,
                    session_id,
                    task_id,
                    runner,
                    provider,
                    model,
                    p_t,
                    c_t,
                    tot,
                    round(float(cost_cny), 6),
                    max(0, int(latency_ms)),
                    status,
                    cm,
                    billing_rate_json or "",
                    (source_scene or "workbench_chat")[:32],
                    (billing_source or "platform_credits")[:32],
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return {
            "id": uid,
            "total_tokens": tot,
            "cost_cny": round(float(cost_cny), 6),
            "credits_charged_micro": cm,
            "credits_charged": micro_to_credits(cm),
            "created_at": now,
        }

    def usage_analytics(self, *, tenant_id: str | None = None, days: int = 14) -> dict[str, Any]:
        sc = _scope_tenant(tenant_id)
        span = max(1, min(90, int(days)))
        today = datetime.now(UTC).date()
        start_date = today - timedelta(days=span - 1)
        since_iso = f"{start_date.isoformat()}T00:00:00Z"

        sql = "SELECT * FROM token_usage WHERE created_at >= ?"
        args: list[Any] = [since_iso]
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY created_at ASC"

        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)

        # Continuous date buckets
        buckets: dict[str, dict[str, Any]] = {}
        for i in range(span):
            day_str = (start_date + timedelta(days=i)).isoformat()
            buckets[day_str] = {
                "date": day_str,
                "runs": 0,
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "total_tokens": 0,
                "cost_cny": 0.0,
            }

        by_model: dict[str, dict[str, Any]] = {}
        by_tenant: dict[str, dict[str, Any]] = {}
        total_runs = 0
        succeeded = 0
        failed = 0
        sum_prompt = 0
        sum_completion = 0
        sum_total = 0
        sum_cost = 0.0
        sum_ms = 0

        for r in rows:
            total_runs += 1
            if r.get("status") == "succeeded":
                succeeded += 1
            elif r.get("status") in ("failed", "rejected"):
                failed += 1
            pt = int(r.get("prompt_tokens") or 0)
            ct = int(r.get("completion_tokens") or 0)
            tt = int(r.get("total_tokens") or (pt + ct))
            cost = float(r.get("cost_cny") or 0.0)
            ms = int(r.get("latency_ms") or 0)

            sum_prompt += pt
            sum_completion += ct
            sum_total += tt
            sum_cost += cost
            sum_ms += ms

            day_key = str(r.get("created_at") or "")[:10]
            if day_key in buckets:
                b = buckets[day_key]
                b["runs"] += 1
                b["prompt_tokens"] += pt
                b["completion_tokens"] += ct
                b["total_tokens"] += tt
                b["cost_cny"] = round(b["cost_cny"] + cost, 6)

            mdl = str(r.get("model") or "unknown")
            bm = by_model.setdefault(mdl, {"model": mdl, "runs": 0, "total_tokens": 0, "cost_cny": 0.0})
            bm["runs"] += 1
            bm["total_tokens"] += tt
            bm["cost_cny"] = round(bm["cost_cny"] + cost, 6)

            tid_k = str(r.get("tenant_id") or DEFAULT_TENANT_ID)
            bt = by_tenant.setdefault(tid_k, {"tenant_id": tid_k, "runs": 0, "total_tokens": 0, "cost_cny": 0.0})
            bt["runs"] += 1
            bt["total_tokens"] += tt
            bt["cost_cny"] = round(bt["cost_cny"] + cost, 6)

        return {
            "days": span,
            "summary": {
                "total_runs": total_runs,
                "succeeded_runs": succeeded,
                "failed_runs": failed,
                "prompt_tokens": sum_prompt,
                "completion_tokens": sum_completion,
                "total_tokens": sum_total,
                "total_cost_cny": round(sum_cost, 4),
                "avg_latency_ms": int(sum_ms / total_runs) if total_runs else 0,
            },
            "daily": list(buckets.values()),
            "by_model": sorted(by_model.values(), key=lambda x: x["total_tokens"], reverse=True),
            "by_tenant": sorted(by_tenant.values(), key=lambda x: x["total_tokens"], reverse=True),
        }

    # ---------------- Model Providers & Provider Models ----------------
    def _decode_provider(self, row: dict[str, Any] | None, *, include_secret: bool = False) -> dict[str, Any] | None:
        if not row:
            return None
        d = dict(row)
        d["enabled"] = bool(d.get("enabled"))
        d["is_default"] = bool(d.get("is_default"))
        d["sync_hermes"] = bool(d.get("sync_hermes"))
        d["sort_order"] = int(d.get("sort_order") or 0)
        d["last_latency_ms"] = int(d.get("last_latency_ms") or 0)
        raw_key = str(d.get("api_key") or "")
        d["has_key"] = bool(raw_key) or d.get("provider_type") == "ollama"
        if len(raw_key) > 8:
            d["api_key_masked"] = f"{raw_key[:4]}••••{raw_key[-4:]}"
        elif raw_key:
            d["api_key_masked"] = "••••••"
        else:
            d["api_key_masked"] = ""
        if not include_secret:
            d.pop("api_key", None)
        return d

    def list_model_providers(self, *, enabled_only: bool = False, include_secret: bool = False) -> list[dict[str, Any]]:
        sql = "SELECT * FROM model_providers WHERE 1=1"
        args: list[Any] = []
        if enabled_only:
            sql += " AND enabled=1"
        sql += " ORDER BY is_default DESC, sort_order ASC, created_at ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [p for p in (self._decode_provider(r, include_secret=include_secret) for r in rows) if p]

    def get_model_provider(self, pid: str, *, include_secret: bool = False) -> dict[str, Any] | None:
        with self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM model_providers WHERE id=?", (pid.strip(),))
        return self._decode_provider(row, include_secret=include_secret)

    def create_model_provider(
        self,
        *,
        provider_id: str,
        name: str,
        provider_type: str = "openai",
        icon: str = "openai",
        base_url: str = "",
        api_key: str = "",
        enabled: bool = True,
        is_default: bool = False,
        sync_hermes: bool = False,
        sort_order: int = 0,
        description: str = "",
    ) -> dict[str, Any]:
        pid = (provider_id or f"prov-{uuid.uuid4().hex[:8]}").strip()
        now = utcnow()
        with self._lock, self._conn() as conn:
            if is_default:
                c0 = self._exec(conn, "UPDATE model_providers SET is_default=0")
                if self.dialect == "mysql":
                    c0.close()
            cur = self._exec(
                conn,
                "INSERT INTO model_providers(id, name, provider_type, icon, base_url, api_key, enabled, is_default, "
                "sync_hermes, sort_order, description, last_status, last_latency_ms, last_checked_at, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    pid,
                    name.strip() or pid,
                    (provider_type or "openai").strip(),
                    (icon or provider_type or "openai").strip(),
                    (base_url or "").strip().rstrip("/"),
                    (api_key or "").strip(),
                    1 if enabled else 0,
                    1 if is_default else 0,
                    1 if sync_hermes else 0,
                    int(sort_order or 0),
                    (description or "").strip(),
                    "",
                    0,
                    "",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_model_provider(pid)  # type: ignore[return-value]

    def update_model_provider(self, pid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        existing = self.get_model_provider(pid, include_secret=True)
        if not existing:
            return None
        allowed = {
            "name",
            "provider_type",
            "icon",
            "base_url",
            "api_key",
            "enabled",
            "is_default",
            "sync_hermes",
            "sort_order",
            "description",
            "last_status",
            "last_latency_ms",
            "last_checked_at",
        }
        cols: dict[str, Any] = {}
        for k, v in patch.items():
            if k not in allowed or v is None:
                continue
            if k in ("enabled", "is_default", "sync_hermes"):
                cols[k] = 1 if bool(v) else 0
            elif k == "base_url":
                cols[k] = str(v).strip().rstrip("/")
            elif k == "api_key":
                sval = str(v).strip()
                if sval and not sval.startswith("••"):
                    cols[k] = sval
            elif k in ("sort_order", "last_latency_ms"):
                cols[k] = int(v)
            else:
                cols[k] = str(v).strip()
        if not cols:
            return self.get_model_provider(pid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            if cols.get("is_default") == 1:
                c0 = self._exec(conn, "UPDATE model_providers SET is_default=0 WHERE id<>?", (pid,))
                if self.dialect == "mysql":
                    c0.close()
            cur = self._exec(conn, f"UPDATE model_providers SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), pid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_model_provider(pid)

    def delete_model_provider(self, pid: str) -> bool:
        with self._lock, self._conn() as conn:
            c1 = self._exec(conn, "DELETE FROM provider_models WHERE provider_id=?", (pid,))
            if self.dialect == "mysql":
                c1.close()
            cur = self._exec(conn, "DELETE FROM model_providers WHERE id=?", (pid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def _decode_provider_model(self, row: dict[str, Any] | None) -> dict[str, Any] | None:
        if not row:
            return None
        d = dict(row)
        d["enabled"] = bool(d.get("enabled"))
        d["is_default"] = bool(d.get("is_default"))
        d["context_length"] = int(d.get("context_length") or 128000)
        d["sort_order"] = int(d.get("sort_order") or 0)
        d["billing_mode"] = str(d.get("billing_mode") or "token")
        d["input_multiplier"] = round(float(d.get("input_multiplier") if d.get("input_multiplier") is not None else 1.0), 4)
        d["output_multiplier"] = round(float(d.get("output_multiplier") if d.get("output_multiplier") is not None else 4.0), 4)
        fm = max(0, int(d.get("fixed_credits_micro") or 0))
        d["fixed_credits_micro"] = fm
        d["fixed_credits"] = micro_to_credits(fm)
        try:
            caps = json.loads(d.pop("capabilities_json", None) or '["chat","tools"]')
            d["capabilities"] = caps if isinstance(caps, list) else ["chat", "tools"]
        except Exception:
            d["capabilities"] = ["chat", "tools"]
        return d

    def list_provider_models(
        self,
        *,
        provider_id: str | None = None,
        enabled_only: bool = False,
        q: str = "",
    ) -> list[dict[str, Any]]:
        sql = "SELECT * FROM provider_models WHERE 1=1"
        args: list[Any] = []
        if provider_id and provider_id.strip():
            sql += " AND provider_id=?"
            args.append(provider_id.strip())
        if enabled_only:
            sql += " AND enabled=1"
        if q.strip():
            sql += " AND (model_id LIKE ? OR display_name LIKE ? OR group_name LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat])
        sql += " ORDER BY is_default DESC, enabled DESC, sort_order ASC, display_name ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [m for m in (self._decode_provider_model(r) for r in rows) if m]

    def get_provider_model(self, mid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM provider_models WHERE id=?", (mid.strip(),))
        return self._decode_provider_model(row)

    def upsert_provider_model(
        self,
        *,
        provider_id: str,
        model_id: str,
        display_name: str = "",
        icon: str = "",
        group_name: str = "",
        capabilities: list[str] | None = None,
        context_length: int = 128000,
        enabled: bool = False,
        is_default: bool = False,
        sort_order: int = 0,
        source: str = "fetched",
        preserve_existing_config: bool = False,
        billing_mode: str | None = None,
        input_multiplier: float | None = None,
        output_multiplier: float | None = None,
        fixed_credits: float | None = None,
    ) -> dict[str, Any]:
        pid = provider_id.strip()
        raw_mid = model_id.strip()
        key = f"{pid}::{raw_mid}"
        existing = self.get_provider_model(key)
        now = utcnow()
        if existing:
            if preserve_existing_config:
                # 拉取同步时保留管理员已经自定义好的展示名、图标、开关、倍率与默认态
                return existing
            patch: dict[str, Any] = {
                "display_name": display_name.strip() or existing["display_name"],
                "icon": icon.strip() or existing["icon"],
                "group_name": group_name.strip() or existing["group_name"],
                "capabilities": capabilities if capabilities is not None else existing["capabilities"],
                "context_length": context_length or existing["context_length"],
                "enabled": enabled,
                "is_default": is_default,
                "sort_order": sort_order,
            }
            if billing_mode is not None:
                patch["billing_mode"] = billing_mode
            if input_multiplier is not None:
                patch["input_multiplier"] = input_multiplier
            if output_multiplier is not None:
                patch["output_multiplier"] = output_multiplier
            if fixed_credits is not None:
                patch["fixed_credits"] = fixed_credits
            return self.update_provider_model(key, patch) or existing

        inf_mode, inf_in, inf_out = infer_default_multipliers(raw_mid)
        bm = (billing_mode or inf_mode).strip().lower()
        if bm not in ("token", "per_call", "free"):
            bm = "token"
        in_mul = max(0.0, float(input_multiplier if input_multiplier is not None else inf_in))
        out_mul = max(0.0, float(output_multiplier if output_multiplier is not None else inf_out))
        fx_micro = credits_to_micro(fixed_credits) if fixed_credits is not None else 0

        caps_json = json.dumps(capabilities if capabilities is not None else ["chat", "tools"], ensure_ascii=False)
        with self._lock, self._conn() as conn:
            if is_default:
                c0 = self._exec(conn, "UPDATE provider_models SET is_default=0")
                if self.dialect == "mysql":
                    c0.close()
            cur = self._exec(
                conn,
                "INSERT INTO provider_models(id, provider_id, model_id, display_name, icon, group_name, capabilities_json, "
                "context_length, enabled, is_default, sort_order, source, billing_mode, input_multiplier, output_multiplier, "
                "fixed_credits_micro, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    key,
                    pid,
                    raw_mid,
                    (display_name or raw_mid).strip(),
                    (icon or "").strip(),
                    (group_name or "").strip(),
                    caps_json,
                    int(context_length or 128000),
                    1 if (enabled or is_default) else 0,
                    1 if is_default else 0,
                    int(sort_order or 0),
                    (source or "fetched").strip(),
                    bm,
                    in_mul,
                    out_mul,
                    fx_micro,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_provider_model(key)  # type: ignore[return-value]

    def update_provider_model(self, mid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        existing = self.get_provider_model(mid)
        if not existing:
            return None
        cols: dict[str, Any] = {}
        for k in ("display_name", "icon", "group_name", "source"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        if "billing_mode" in patch and patch["billing_mode"] is not None:
            bm = str(patch["billing_mode"]).strip().lower()
            if bm in ("token", "per_call", "free"):
                cols["billing_mode"] = bm
        if "input_multiplier" in patch and patch["input_multiplier"] is not None:
            cols["input_multiplier"] = max(0.0, round(float(patch["input_multiplier"]), 4))
        if "output_multiplier" in patch and patch["output_multiplier"] is not None:
            cols["output_multiplier"] = max(0.0, round(float(patch["output_multiplier"]), 4))
        if "fixed_credits_micro" in patch and patch["fixed_credits_micro"] is not None:
            cols["fixed_credits_micro"] = max(0, int(patch["fixed_credits_micro"]))
        elif "fixed_credits" in patch and patch["fixed_credits"] is not None:
            cols["fixed_credits_micro"] = max(0, credits_to_micro(patch["fixed_credits"]))
        if "capabilities" in patch and isinstance(patch["capabilities"], list):
            cols["capabilities_json"] = json.dumps([str(c).strip() for c in patch["capabilities"] if str(c).strip()], ensure_ascii=False)
        if "context_length" in patch and patch["context_length"] is not None:
            cols["context_length"] = max(1024, int(patch["context_length"]))
        if "sort_order" in patch and patch["sort_order"] is not None:
            cols["sort_order"] = int(patch["sort_order"])
        if "enabled" in patch and patch["enabled"] is not None:
            cols["enabled"] = 1 if bool(patch["enabled"]) else 0
        if "is_default" in patch and patch["is_default"] is not None:
            cols["is_default"] = 1 if bool(patch["is_default"]) else 0
            if cols["is_default"] == 1:
                cols["enabled"] = 1
        if not cols:
            return existing
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            if cols.get("is_default") == 1:
                c0 = self._exec(conn, "UPDATE provider_models SET is_default=0 WHERE id<>?", (mid,))
                if self.dialect == "mysql":
                    c0.close()
            cur = self._exec(conn, f"UPDATE provider_models SET {sets}, updated_at=? WHERE id=?", (*cols.values(), utcnow(), mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_provider_model(mid)

    def batch_update_provider_models(self, ids: list[str], *, enabled: bool | None = None, delete: bool = False) -> int:
        clean = [i.strip() for i in ids if i and i.strip()]
        if not clean:
            return 0
        placeholders = ",".join("?" for _ in clean)
        with self._lock, self._conn() as conn:
            if delete:
                cur = self._exec(conn, f"DELETE FROM provider_models WHERE id IN ({placeholders})", clean)
            elif enabled is not None:
                cur = self._exec(
                    conn,
                    f"UPDATE provider_models SET enabled=?, updated_at=? WHERE id IN ({placeholders})",
                    [1 if enabled else 0, utcnow(), *clean],
                )
            else:
                return 0
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected

    def delete_provider_model(self, mid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM provider_models WHERE id=?", (mid.strip(),))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- i18n Translations Cache (Schema v10) ----------------
    @staticmethod
    def _i18n_hashes(target_lang: str, text: str) -> tuple[str, str]:
        lang = (target_lang or "").strip().lower()
        src_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
        cache_key = hashlib.sha256(f"{lang}:{src_hash}".encode("utf-8")).hexdigest()
        return cache_key, src_hash

    def get_i18n_translations_bulk(self, target_lang: str, texts: list[str]) -> dict[str, str]:
        lang = (target_lang or "").strip().lower()
        if lang not in ("en", "ja") or not texts:
            return {}
        key_to_src: dict[str, str] = {}
        for raw in texts:
            if not raw:
                continue
            ck, _ = self._i18n_hashes(lang, raw)
            key_to_src[ck] = raw
        if not key_to_src:
            return {}
        keys = list(key_to_src.keys())
        out: dict[str, str] = {}
        with self._conn() as conn:
            for i in range(0, len(keys), 100):
                chunk = keys[i : i + 100]
                placeholders = ",".join("?" for _ in chunk)
                rows = self._fetchall(
                    conn,
                    f"SELECT cache_key, translated_text FROM i18n_translations WHERE cache_key IN ({placeholders})",
                    tuple(chunk),
                )
                for r in rows:
                    src = key_to_src.get(r["cache_key"])
                    if src is not None and r.get("translated_text"):
                        out[src] = str(r["translated_text"])
        return out

    def put_i18n_translations_bulk(self, target_lang: str, mapping: dict[str, str]) -> int:
        lang = (target_lang or "").strip().lower()
        if lang not in ("en", "ja") or not mapping:
            return 0
        now = utcnow()
        written = 0
        with self._lock, self._conn() as conn:
            for src, dst in mapping.items():
                if not src or not dst:
                    continue
                ck, sh = self._i18n_hashes(lang, src)
                preview = src.replace("\n", " ").strip()[:200]
                if self.dialect == "mysql":
                    cur = self._exec(
                        conn,
                        """
                        INSERT INTO i18n_translations
                          (cache_key, target_lang, source_hash, source_preview, translated_text, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          translated_text=VALUES(translated_text),
                          created_at=VALUES(created_at)
                        """,
                        (ck, lang, sh, preview, dst, now),
                    )
                    cur.close()
                else:
                    self._exec(
                        conn,
                        """
                        INSERT INTO i18n_translations
                          (cache_key, target_lang, source_hash, source_preview, translated_text, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        ON CONFLICT(cache_key) DO UPDATE SET
                          translated_text=excluded.translated_text,
                          created_at=excluded.created_at
                        """,
                        (ck, lang, sh, preview, dst, now),
                    )
                written += 1
        return written

    # ---------------- Metrics ----------------
    def stats(self, *, tenant_id: str | None = None) -> dict[str, int]:
        sc = _scope_tenant(tenant_id)
        with self._conn() as conn:
            def _cnt(sql: str, params: tuple = ()) -> int:
                r = self._fetchone(conn, sql, params)
                return int((r or {}).get("n") or 0)

            if sc:
                return {
                    "tenants": 1,
                    "users": _cnt("SELECT COUNT(*) AS n FROM users WHERE tenant_id=?", (sc,)),
                    "active_users": _cnt("SELECT COUNT(*) AS n FROM users WHERE tenant_id=? AND status='active'", (sc,)),
                    "sessions": _cnt("SELECT COUNT(*) AS n FROM sessions WHERE deleted_at IS NULL AND tenant_id=?", (sc,)),
                    "messages": _cnt("SELECT COUNT(*) AS n FROM messages WHERE tenant_id=?", (sc,)),
                    "tasks": _cnt("SELECT COUNT(*) AS n FROM tasks WHERE deleted_at IS NULL AND tenant_id=?", (sc,)),
                    "runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE tenant_id=?", (sc,)),
                    "running_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE tenant_id=? AND status IN ('queued','running','waiting_approval')", (sc,)),
                    "succeeded_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE tenant_id=? AND status='succeeded'", (sc,)),
                    "failed_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE tenant_id=? AND status='failed'", (sc,)),
                    "pending_approvals": _cnt("SELECT COUNT(*) AS n FROM confirmations WHERE status='PENDING' AND tenant_id=?", (sc,)),
                    "total_approvals": _cnt("SELECT COUNT(*) AS n FROM confirmations WHERE tenant_id=?", (sc,)),
                    "artifacts": _cnt("SELECT COUNT(*) AS n FROM artifacts WHERE tenant_id=?", (sc,)),
                    "memories": _cnt("SELECT COUNT(*) AS n FROM memories WHERE state='adopted' AND tenant_id=?", (sc,)),
                    "audit_logs": _cnt("SELECT COUNT(*) AS n FROM admin_audit_logs WHERE tenant_id=?", (sc,)),
                }

            return {
                "tenants": _cnt("SELECT COUNT(*) AS n FROM tenants"),
                "active_tenants": _cnt("SELECT COUNT(*) AS n FROM tenants WHERE status='active'"),
                "users": _cnt("SELECT COUNT(*) AS n FROM users"),
                "active_users": _cnt("SELECT COUNT(*) AS n FROM users WHERE status='active'"),
                "sessions": _cnt("SELECT COUNT(*) AS n FROM sessions WHERE deleted_at IS NULL"),
                "messages": _cnt("SELECT COUNT(*) AS n FROM messages"),
                "tasks": _cnt("SELECT COUNT(*) AS n FROM tasks WHERE deleted_at IS NULL"),
                "runs": _cnt("SELECT COUNT(*) AS n FROM runs"),
                "running_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE status IN ('queued','running','waiting_approval')"),
                "succeeded_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE status='succeeded'"),
                "failed_runs": _cnt("SELECT COUNT(*) AS n FROM runs WHERE status='failed'"),
                "pending_approvals": _cnt("SELECT COUNT(*) AS n FROM confirmations WHERE status='PENDING'"),
                "total_approvals": _cnt("SELECT COUNT(*) AS n FROM confirmations"),
                "artifacts": _cnt("SELECT COUNT(*) AS n FROM artifacts"),
                "memories": _cnt("SELECT COUNT(*) AS n FROM memories WHERE state='adopted'"),
                "audit_logs": _cnt("SELECT COUNT(*) AS n FROM admin_audit_logs"),
            }
