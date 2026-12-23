import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { MarkdownContent } from './MarkdownContent';

interface ImConnectorsPanelProps {
  bots: any[];
  onNotice: (msg: string) => void;
  onConnectorsChanged?: () => void;
}

const KB_SCOPE_LABEL: Record<string, string> = {
  all: '全库召回（个人+团队+整站）',
  personal: '仅个人私有库',
  tenant: '仅团队共享库',
  site: '仅整站知识库',
  off: '关闭知识库',
};

export const ImConnectorsPanel: React.FC<ImConnectorsPanelProps> = ({
  bots,
  onNotice,
  onConnectorsChanged,
}) => {
  const [providers, setProviders] = useState<any[]>([]);
  const [policy, setPolicy] = useState<{ allow_personal_connectors: boolean; allowed_providers: string[] }>({
    allow_personal_connectors: true,
    allowed_providers: [],
  });
  const [connectors, setConnectors] = useState<any[]>([]);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'personal' | 'tenant'>('all');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [formProvider, setFormProvider] = useState('feishu');
  const [formMode, setFormMode] = useState('webhook');
  const [formScope, setFormScope] = useState<'personal' | 'tenant'>('personal');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formConfig, setFormConfig] = useState<Record<string, string>>({});
  const [formBot, setFormBot] = useState('argi');
  const [formKbScope, setFormKbScope] = useState('all');
  const [formSyncSession, setFormSyncSession] = useState(true);
  const [saving, setSaving] = useState(false);

  // Test & Simulate & Logs drawers
  const [testingId, setTestingId] = useState('');
  const [regTgId, setRegTgId] = useState('');
  const [simConn, setSimConn] = useState<any | null>(null);
  const [simPrompt, setSimPrompt] = useState('请结合我的知识库，帮我提炼今日最重要的 3 项工作重点');
  const [simBusy, setSimBusy] = useState(false);
  const [simResult, setSimResult] = useState<any | null>(null);

  const [logsConn, setLogsConn] = useState<any | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([api.listImConnectorProviders(), api.listImConnectors()]);
      setProviders(pRes.items || []);
      if (pRes.policy) setPolicy(pRes.policy);
      setConnectors(cRes.items || []);
    } catch (err: any) {
      onNotice(err?.message || '加载外部 IM 渠道失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const currentProviderSpec = useMemo(
    () => providers.find((p) => p.id === formProvider) || providers[0] || null,
    [providers, formProvider],
  );

  const currentModeSpec = useMemo(() => {
    if (!currentProviderSpec) return null;
    return (
      currentProviderSpec.modes?.find((m: any) => m.id === formMode) ||
      currentProviderSpec.modes?.[0] ||
      null
    );
  }, [currentProviderSpec, formMode]);

  const openCreateModal = (providerId: string) => {
    const spec = providers.find((p) => p.id === providerId) || providers[0];
    if (spec && spec.allowed === false) {
      onNotice(`管理员当前未开放「${spec.name}」渠道接入`);
      return;
    }
    const defaultMode = spec?.modes?.[0]?.id || 'webhook';
    setEditing(null);
    setFormProvider(spec?.id || providerId);
    setFormMode(defaultMode);
    setFormScope('personal');
    setFormName(`我的${spec?.short || spec?.name || providerId}机器人`);
    setFormDesc('');
    setFormConfig({});
    setFormBot(bots[0]?.handle || 'argi');
    setFormKbScope('all');
    setFormSyncSession(true);
    setModalOpen(true);
  };

  const openEditModal = (conn: any) => {
    setEditing(conn);
    setFormProvider(conn.provider);
    setFormMode(conn.mode || 'webhook');
    setFormScope(conn.scope === 'tenant' ? 'tenant' : 'personal');
    setFormName(conn.name || '');
    setFormDesc(conn.description || '');
    const cfg: Record<string, string> = {};
    for (const [k, v] of Object.entries(conn.config || {})) {
      cfg[k] = typeof v === 'string' ? v : String(v ?? '');
    }
    setFormConfig(cfg);
    setFormBot(conn.bot_handle || 'argi');
    setFormKbScope(conn.kb_scope || 'all');
    setFormSyncSession(conn.sync_to_session !== false);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        const res = await api.updateImConnector(editing.id, {
          mode: formMode,
          name: formName.trim(),
          description: formDesc.trim(),
          config: formConfig,
          bot_handle: formBot,
          kb_scope: formKbScope,
          sync_to_session: formSyncSession,
        });
        if (res.item) {
          setConnectors((prev) => prev.map((x) => (x.id === res.item.id ? res.item : x)));
        }
        onNotice(`已更新 IM 渠道「${formName.trim()}」`);
      } else {
        const res = await api.createImConnector({
          provider: formProvider,
          mode: formMode,
          scope: formScope,
          name: formName.trim(),
          description: formDesc.trim(),
          config: formConfig,
          bot_handle: formBot,
          kb_scope: formKbScope,
          sync_to_session: formSyncSession,
          enabled: true,
        });
        if (res.item) {
          setConnectors((prev) => [res.item, ...prev.filter((x) => x.id !== res.item.id)]);
        }
        onNotice(`已创建 IM 渠道「${formName.trim()}」，可复制回调地址或点击「模拟入站对话」立刻验收`);
      }
      setModalOpen(false);
      await loadAll();
      onConnectorsChanged?.();
    } catch (err: any) {
      onNotice(err?.message || '保存 IM 渠道失败');
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      onNotice('复制失败，请手动选中复制');
    }
  };

  const handleToggleEnabled = async (conn: any) => {
    try {
      await api.updateImConnector(conn.id, { enabled: !conn.enabled });
      onNotice(`渠道「${conn.name}」已${conn.enabled ? '停用' : '启用'}`);
      await loadAll();
      onConnectorsChanged?.();
    } catch (err: any) {
      onNotice(err?.message || '切换状态失败');
    }
  };

  const handleTestOutbound = async (conn: any) => {
    setTestingId(conn.id);
    try {
      const res = await api.testImConnector(conn.id);
      if (res.ok) {
        onNotice(`「${conn.name}」测试发送成功（耗时 ${res.ms || 0} ms）`);
      } else {
        onNotice(`「${conn.name}」测试发送未通过：${res.detail || '请检查地址与密钥'}`);
      }
      await loadAll();
    } catch (err: any) {
      onNotice(err?.message || '测试发送失败');
    } finally {
      setTestingId('');
    }
  };

  const handleRegisterTelegram = async (conn: any) => {
    setRegTgId(conn.id);
    try {
      const res = await api.registerTelegramWebhook(conn.id);
      onNotice(res.ok ? `Telegram Webhook 已成功注册：${res.url}` : `Telegram 注册失败：${res.detail}`);
    } catch (err: any) {
      onNotice(err?.message || 'Telegram Webhook 注册失败');
    } finally {
      setRegTgId('');
    }
  };

  const handleRunSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simConn || !simPrompt.trim() || simBusy) return;
    setSimBusy(true);
    setSimResult(null);
    try {
      const res = await api.simulateImConnectorInbound(simConn.id, {
        text: simPrompt.trim(),
        sender: '我（模拟外部 IM）',
        send_outbound: false,
      });
      setSimResult(res);
      await loadAll();
    } catch (err: any) {
      onNotice(err?.message || '模拟入站对话失败');
    } finally {
      setSimBusy(false);
    }
  };

  const openLogs = async (conn: any) => {
    setLogsConn(conn);
    setLogsLoading(true);
    try {
      const res = await api.listImConnectorLogs(conn.id, 40);
      setLogs(res.items || []);
    } catch (err: any) {
      onNotice(err?.message || '读取收发日志失败');
    } finally {
      setLogsLoading(false);
    }
  };

  const handleDelete = async (conn: any) => {
    if (!window.confirm(`确认删除外部 IM 渠道「${conn.name}」及其日志？`)) return;
    try {
      await api.deleteImConnector(conn.id);
      onNotice(`已删除渠道「${conn.name}」`);
      await loadAll();
      onConnectorsChanged?.();
    } catch (err: any) {
      onNotice(err?.message || '删除失败');
    }
  };

  const filteredConnectors = useMemo(() => {
    if (scopeFilter === 'all') return connectors;
    return connectors.filter((c) => c.scope === scopeFilter);
  }, [connectors, scopeFilter]);

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Intro + Quick-Add 7 Providers Grid */}
        <div className="p-5 rounded-3xl bg-panel border border-line space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-ink flex items-center gap-2">
                <Webhook className="w-4 h-4 text-brand" />
                自助接入你的外部 IM 渠道（个人私有隔离 · 支持双向对话与定时推送）
              </div>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                每位成员都可以自由绑定自己的飞书、企业微信、钉钉、Telegram、Slack、Discord 或自定义微信桥接渠道。
                密钥严格私有隔离；外部发来的消息会自动挂载你本人的三层知识库、长期记忆与绑定 AI 角色回复，并同步留存工作台会话。
              </p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line bg-surface text-xs text-muted hover:text-ink cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {providers.map((p) => {
              const allowed = p.allowed !== false;
              const hasBidi = (p.modes || []).some((m: any) => m.bidirectional);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!allowed || !policy.allow_personal_connectors}
                  onClick={() => openCreateModal(p.id)}
                  className={`p-3.5 rounded-2xl border text-left transition space-y-1.5 ${
                    allowed && policy.allow_personal_connectors
                      ? 'bg-surface border-line hover:border-brand/50 hover:shadow-xs cursor-pointer'
                      : 'bg-surface/40 border-line/60 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.color || '#7C3AED' }}
                      />
                      <span className="text-xs font-semibold text-ink truncate">{p.name}</span>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-brand shrink-0" />
                  </div>
                  <p className="text-[11px] text-muted line-clamp-2 leading-snug">{p.tagline}</p>
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {hasBidi && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-brand-soft text-brand font-medium">
                        支持双向对话
                      </span>
                    )}
                    {!allowed && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-panel text-muted">
                        后台已停用
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Configured Connectors List */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: 'all' as const, label: `全部渠道 (${connectors.length})` },
                { id: 'personal' as const, label: `我的私有渠道 (${connectors.filter((c) => c.scope === 'personal').length})` },
                { id: 'tenant' as const, label: `团队共享渠道 (${connectors.filter((c) => c.scope === 'tenant').length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setScopeFilter(t.id)}
                  className={`px-3 py-1 rounded-full border transition cursor-pointer ${
                    scopeFilter === t.id
                      ? 'bg-brand-soft text-brand border-brand/30 font-semibold'
                      : 'bg-surface border-line text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-muted">
              配好后可在「定时推送」中直接下拉选择目标外部 IM 渠道
            </span>
          </div>

          {filteredConnectors.length === 0 ? (
            <div className="py-12 text-center rounded-3xl border border-dashed border-line bg-panel/30 space-y-2 px-4">
              <Webhook className="w-7 h-7 text-brand/70 mx-auto" />
              <div className="text-xs font-semibold text-ink">还没有配置外部 IM 渠道</div>
              <p className="text-[11px] text-muted">
                点击上方任意平台卡片（飞书、企业微信、钉钉、Telegram 等），30 秒即可完成绑定并测试双向对话。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5">
              {filteredConnectors.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-surface border border-line space-y-3 hover:border-brand/30 transition"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.provider_color || '#7C3AED' }}
                        />
                        <span className="text-sm font-semibold text-ink">{c.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-panel border border-line text-ink font-medium">
                          {c.provider_name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-soft text-brand font-medium">
                          {c.bidirectional ? '双向对话 + 推送' : '群推送'}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                            c.scope === 'personal'
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {c.scope === 'personal' ? `个人私有 · @${c.owner_id}` : '团队共享'}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                            c.enabled
                              ? c.last_status === 'error'
                                ? 'bg-red-500/15 text-red-500'
                                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-panel text-muted'
                          }`}
                        >
                          {!c.enabled ? '已停用' : c.last_status === 'ok' ? '已连通' : c.last_status === 'error' ? '最近异常' : '待测试'}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted flex flex-wrap gap-x-4 gap-y-1">
                        <span>绑定机器人：<b className="font-mono text-brand">@{c.bot_handle}</b></span>
                        <span>知识库：{KB_SCOPE_LABEL[c.kb_scope] || c.kb_scope}</span>
                        <span>入站 {c.inbound_count || 0} 次 · 出站 {c.outbound_count || 0} 次</span>
                        {c.sync_to_session && <span>会话同步：开启</span>}
                      </div>
                      {c.last_error && (
                        <div className="text-[11px] text-red-500 bg-red-500/8 border border-red-500/20 rounded-lg px-2.5 py-1">
                          最近错误：{c.last_error}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTestOutbound(c)}
                        disabled={testingId === c.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-medium hover:opacity-85 disabled:opacity-50 cursor-pointer"
                      >
                        {testingId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                        测试发送
                      </button>
                      {c.can_edit && (
                        <button
                          type="button"
                          onClick={() => {
                            setSimConn(c);
                            setSimResult(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-brand/35 text-brand text-xs font-medium hover:bg-brand-soft/50 cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                          模拟入站对话
                        </button>
                      )}
                      {c.provider === 'telegram' && c.can_edit && (
                        <button
                          type="button"
                          onClick={() => handleRegisterTelegram(c)}
                          disabled={regTgId === c.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line text-xs text-ink hover:border-brand/40 cursor-pointer"
                        >
                          {regTgId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 text-brand" />}
                          注册 TG Webhook
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openLogs(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line text-xs text-muted hover:text-ink cursor-pointer"
                      >
                        <Activity className="w-3 h-3" />
                        日志
                      </button>
                      {c.can_edit && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleEnabled(c)}
                            className="px-2.5 py-1 rounded-full border border-line text-xs text-muted hover:text-ink cursor-pointer"
                          >
                            {c.enabled ? '停用' : '启用'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="p-1.5 rounded-full border border-line text-muted hover:text-brand cursor-pointer"
                            title="编辑配置"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c)}
                            className="p-1.5 rounded-full border border-line text-muted hover:text-red-500 cursor-pointer"
                            title="删除渠道"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Callback URL & Token Bar for Bidirectional Channels */}
                  {c.bidirectional && (
                    <div className="p-2.5 rounded-xl bg-panel border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link2 className="w-3.5 h-3.5 text-brand shrink-0" />
                        <span className="text-muted shrink-0">专属回调 URL：</span>
                        <code className="font-mono text-ink truncate select-all">{c.callback_url}</code>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(`url-${c.id}`, c.callback_url)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface border border-line text-ink hover:border-brand cursor-pointer"
                        >
                          {copiedId === `url-${c.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          {copiedId === `url-${c.id}` ? '已复制' : '复制回调地址'}
                        </button>
                        {c.webhook_secret && (
                          <button
                            type="button"
                            onClick={() => copyText(`sec-${c.id}`, c.webhook_secret)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface border border-line text-muted hover:text-ink cursor-pointer"
                            title="复制自定义/Telegram 入站校验密钥"
                          >
                            <KeyRound className="w-3 h-3" />
                            {copiedId === `sec-${c.id}` ? '已复制密钥' : '复制安全密钥'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && currentProviderSpec && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-surface border border-line rounded-3xl p-5 md:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: currentProviderSpec.color || '#7C3AED' }}
                />
                <h3 className="text-sm font-semibold text-ink">
                  {editing ? `编辑渠道：${editing.name}` : `新增外部 IM 渠道 · ${currentProviderSpec.name}`}
                </h3>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switch */}
            {(currentProviderSpec.modes || []).length > 1 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink">接入模式</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(currentProviderSpec.modes || []).map((m: any) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFormMode(m.id)}
                      className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                        formMode === m.id
                          ? 'bg-brand-soft border-brand/40 text-brand font-semibold'
                          : 'bg-panel border-line text-ink hover:border-brand/30'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">渠道名称 *</label>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="例如：我的飞书研发群"
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  required
                />
              </div>
              {!editing && (
                <div>
                  <label className="block text-xs text-muted mb-1">隔离范围</label>
                  <select
                    value={formScope}
                    onChange={(e) => setFormScope(e.target.value as 'personal' | 'tenant')}
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                  >
                    <option value="personal">个人私有（仅本人可见与使用）</option>
                    <option value="tenant">团队共享（仅管理员可建，全租户可用）</option>
                  </select>
                </div>
              )}
            </div>

            {/* Dynamic Provider Credential Fields */}
            <div className="space-y-2.5 p-3.5 rounded-2xl bg-panel/60 border border-line">
              <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-brand" />
                平台凭证配置（敏感密钥加密脱敏保存，编辑时留空保持原值）
              </div>
              {(currentModeSpec?.fields || []).map((f: any) => (
                <div key={f.key}>
                  <label className="block text-[11px] text-muted mb-1">
                    {f.label} {f.required ? '*' : ''}
                  </label>
                  {f.key === 'payload_template' ? (
                    <textarea
                      rows={2}
                      value={formConfig[f.key] || ''}
                      onChange={(e) => setFormConfig((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder || ''}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                    />
                  ) : (
                    <input
                      type={f.secret ? 'password' : 'text'}
                      value={formConfig[f.key] || ''}
                      onChange={(e) => setFormConfig((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder || ''}
                      required={Boolean(f.required && !editing)}
                      className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                    />
                  )}
                </div>
              ))}
            </div>

            {/* AI Persona & KB Bindings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">绑定 AI 助理角色</label>
                <select
                  value={formBot}
                  onChange={(e) => setFormBot(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  {bots.map((b) => (
                    <option key={b.id} value={b.handle}>
                      @{b.handle} · {b.name}
                    </option>
                  ))}
                  {bots.length === 0 && <option value="argi">@argi · 阿吉总控助理</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">绑定三层知识库召回</label>
                <select
                  value={formKbScope}
                  onChange={(e) => setFormKbScope(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  <option value="all">全库召回（个人+团队+整站 282 篇）</option>
                  <option value="personal">仅我的个人私有库</option>
                  <option value="tenant">仅团队共享知识库</option>
                  <option value="site">仅整站公共知识库</option>
                  <option value="off">关闭知识库召回</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formSyncSession}
                onChange={(e) => setFormSyncSession(e.target.checked)}
                className="accent-[var(--brand-purple)]"
              />
              <span>自动将外部 IM 对话同步到我的工作台会话列表（方便网页端接力追问）</span>
            </label>

            {/* Step-by-step Setup Guide */}
            {(currentModeSpec?.steps || []).length > 0 && (
              <div className="p-3.5 rounded-2xl bg-brand-soft/45 border border-brand/20 space-y-1.5">
                <div className="text-[11px] font-semibold text-brand flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  接入配置指引
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-ink/90 leading-relaxed">
                  {(currentModeSpec?.steps || []).map((st: string, i: number) => (
                    <li key={i}>{st}</li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-1.5 rounded-full border border-line text-xs text-ink cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-full bg-brand text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editing ? '保存修改' : '保存并生成专属回调'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Simulate Inbound Conversation Modal */}
      {simConn && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[86vh] overflow-y-auto bg-surface border border-line rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
              <div>
                <h3 className="text-sm font-semibold text-ink">模拟外部 IM 入站对话 · {simConn.name}</h3>
                <p className="text-[11px] text-muted mt-0.5">
                  直接验证：外部消息入站 → 挂载你的三层知识库 RAG → 绑定角色 @{simConn.bot_handle} 真实生成回复并镜像工作台会话
                </p>
              </div>
              <button type="button" onClick={() => setSimConn(null)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRunSimulate} className="space-y-2.5">
              <textarea
                rows={3}
                value={simPrompt}
                onChange={(e) => setSimPrompt(e.target.value)}
                placeholder="模拟你在飞书 / 企业微信 / 钉钉里给机器人发的消息..."
                className="w-full px-3.5 py-2.5 text-xs bg-panel border border-line rounded-2xl text-ink focus:outline-none focus:border-brand resize-none"
                required
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={simBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-brand text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  {simBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {simBusy ? 'AI 推理并检索知识库中...' : '发送模拟入站消息'}
                </button>
              </div>
            </form>

            {simResult && (
              <div className="space-y-2.5 pt-2 border-t border-line">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium">
                    入站联调成功 · {simResult.latency_ms} ms
                  </span>
                  {simResult.model && <span className="font-mono">模型：{simResult.model}</span>}
                  {simResult.session_id && <span className="font-mono text-brand">已镜像会话：{simResult.session_id}</span>}
                </div>
                {(simResult.kb_sources || []).length > 0 && (
                  <div className="text-[11px] px-3 py-1.5 rounded-xl bg-brand-soft/60 text-brand">
                    命中三层知识库：{(simResult.kb_sources || []).map((s: any) => `[${s.scope_label}] 《${s.title}》`).join(' · ')}
                  </div>
                )}
                <div className="p-3.5 rounded-2xl bg-panel border border-line">
                  <MarkdownContent content={String(simResult.reply || '')} highlightMentions />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Logs Modal */}
      {logsConn && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-surface border border-line rounded-3xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-line">
              <h3 className="text-sm font-semibold text-ink">渠道收发日志 · {logsConn.name}</h3>
              <button type="button" onClick={() => setLogsConn(null)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {logsLoading ? (
              <div className="py-10 text-center text-xs text-muted">加载中...</div>
            ) : logs.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted">暂无收发记录，可先点击「测试发送」或「模拟入站对话」</div>
            ) : (
              <div className="space-y-2">
                {logs.map((lg) => (
                  <div key={lg.id} className="p-3 rounded-2xl bg-panel border border-line text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.2 rounded-full bg-surface border border-line font-mono">{lg.direction}</span>
                        <span className={lg.status === 'ok' ? 'text-emerald-600 font-medium' : 'text-red-500 font-medium'}>
                          {lg.status}
                        </span>
                        {lg.external_user && <span className="text-muted">用户：{lg.external_user}</span>}
                        <span className="text-muted font-mono">{lg.latency_ms}ms</span>
                      </div>
                      <span className="text-muted font-mono">{String(lg.created_at || '').slice(5, 19).replace('T', ' ')}</span>
                    </div>
                    {lg.request_preview && <div className="text-ink/90 line-clamp-2">入：{lg.request_preview}</div>}
                    {lg.response_preview && <div className="text-muted line-clamp-2">出：{lg.response_preview}</div>}
                    {lg.error && <div className="text-red-500">错：{lg.error}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
