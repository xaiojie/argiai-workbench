import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Bot,
  Clock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader, ToggleSwitch } from './UiKit';
import { ImProviderIcon } from './ImProviderIcon';
import { BotRoleAvatar } from './EcosystemIcons';

const CRON_PRESETS = [
  { label: '工作日早 9:00', expr: '0 9 * * 1-5' },
  { label: '每日 18:00 晚报', expr: '0 18 * * *' },
  { label: '每周一 10:00 周报', expr: '0 10 * * 1' },
  { label: '每小时整点巡检', expr: '0 * * * *' },
];

export const ImOpsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [tab, setTab] = useState<'bots' | 'connectors' | 'cron' | 'channels'>('bots');
  const [bots, setBots] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [connProviders, setConnProviders] = useState<any[]>([]);
  const [connPolicy, setConnPolicy] = useState<{ allow_personal_connectors: boolean; allowed_providers: string[] }>({
    allow_personal_connectors: true,
    allowed_providers: [],
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [logsModal, setLogsModal] = useState<{ conn: any; items: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJobId, setRunningJobId] = useState('');

  // Create Bot modal
  const [botModal, setBotModal] = useState(false);
  const [botHandle, setBotHandle] = useState('');
  const [botName, setBotName] = useState('');
  const [botRole, setBotRole] = useState('');
  const [botColor, setBotColor] = useState('#7C3AED');
  const [botPrompt, setBotPrompt] = useState('');

  // Create Cron Job modal
  const [jobModal, setJobModal] = useState(false);
  const [jobName, setJobName] = useState('');
  const [jobCron, setJobCron] = useState('0 9 * * 1-5');
  const [jobPrompt, setJobPrompt] = useState('');
  const [jobCh, setJobCh] = useState('');
  const [jobBot, setJobBot] = useState('argi');
  const [jobWebhook, setJobWebhook] = useState('');

  // Broadcast form
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [newChName, setNewChName] = useState('');

  const canWrite = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.settings');

  const load = async () => {
    setLoading(true);
    const tid = scopeTenant !== '*' ? scopeTenant : undefined;
    try {
      const [bRes, cRes, jRes, connRes, polRes] = await Promise.all([
        adminApi.listImBots(tid),
        adminApi.listImChannels(tid),
        adminApi.listScheduledJobs(tid),
        adminApi.listImConnectors(tid, true).catch(() => ({ items: [] })),
        adminApi.getImConnectorPolicy().catch(() => ({ policy: null, providers: [] })),
      ]);
      setBots(bRes.items || []);
      setChannels(cRes.items || []);
      setJobs(jRes.items || []);
      setConnectors(connRes.items || []);
      if (polRes.policy) setConnPolicy(polRes.policy);
      if (polRes.providers?.length) setConnProviders(polRes.providers);
      if (!jobCh && cRes.items?.length) setJobCh(cRes.items[0].id);
    } catch (err: any) {
      onToast(err?.message || '加载 IM 与定时推送运维数据失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [scopeTenant]);

  const submitBot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createImBot({
        handle: botHandle,
        name: botName,
        role_title: botRole || '协作机器人',
        avatar_color: botColor,
        system_prompt: botPrompt,
      });
      setBotModal(false);
      setBotHandle('');
      setBotName('');
      setBotRole('');
      setBotPrompt('');
      onToast('已创建群聊 AI 机器人');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建失败', false);
    }
  };

  const submitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createScheduledJob({
        name: jobName,
        cron_expr: jobCron,
        prompt: jobPrompt,
        target_channel_id: jobCh,
        target_bot_handle: jobBot,
        webhook_url: jobWebhook,
      });
      setJobModal(false);
      setJobName('');
      setJobPrompt('');
      setJobWebhook('');
      onToast('定时推送任务已创建并进入 Cron 调度队列');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建定时任务失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="二期 · IM 多机器人群聊、定时推送与消息中心"
        subtitle="集中管理群聊 @ 机器人人设与模型绑定、Cron 自动汇报推送、群聊频道及工作台/社区全员消息通知"
        actions={
          <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'bots' as const, label: `群聊机器人 (${bots.length})`, icon: Bot },
          { id: 'connectors' as const, label: `外部 IM 渠道与治理 (${connectors.length})`, icon: Webhook },
          { id: 'cron' as const, label: `Cron 定时推送 (${jobs.length})`, icon: Clock },
          { id: 'channels' as const, label: `群聊频道与广播 (${channels.length})`, icon: Bell },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                tab === t.id ? 'bg-brand text-white border-brand' : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Bots */}
      {tab === 'bots' && (
        <Card
          title="多机器人角色库（支持群内 @handle 并行协同）"
          subtitle="内置 4 个专业角色机器人，可按企业业务随时新增自定义机器人并启停"
          right={
            canWrite && (
              <button type="button" onClick={() => setBotModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> 新增机器人
              </button>
            )
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bots.map((b) => (
              <div key={b.id} className="p-4 rounded-2xl bg-panel border border-line space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={36} rounded="xl" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-ink">{b.name}</span>
                        <span className="text-[11px] font-mono text-brand">@{b.handle}</span>
                        {b.is_system && <Badge tone="brand">内置</Badge>}
                      </div>
                      <div className="text-[11px] text-muted truncate">{b.role_title}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ToggleSwitch
                      checked={Boolean(b.enabled)}
                      disabled={!canWrite}
                      onChange={async (v) => {
                        await adminApi.updateImBot(b.id, { enabled: v });
                        onToast(`机器人 @${b.handle} 已${v ? '启用' : '停用'}`);
                        await load();
                      }}
                    />
                    {!b.is_system && canWrite && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.deleteImBot(b.id);
                          onToast(`已删除 @${b.handle}`);
                          await load();
                        }}
                        className="p-1 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted line-clamp-2 leading-relaxed">{b.system_prompt}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* External IM Connectors Governance */}
      {tab === 'connectors' && (
        <div className="space-y-4">
          <Card
            title="外部 IM 渠道开放策略（全站治理开关）"
            subtitle="控制是否允许用户在工作台自助配置个人飞书 / 企微 / 钉钉 / Telegram / Slack / Discord / 自定义渠道，并配置平台白名单"
            right={
              canWrite && (
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={async () => {
                    setSavingPolicy(true);
                    try {
                      await adminApi.updateImConnectorPolicy(connPolicy);
                      onToast('外部 IM 渠道治理策略已保存生效');
                    } catch (err: any) {
                      onToast(err?.message || '保存策略失败', false);
                    } finally {
                      setSavingPolicy(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingPolicy ? '保存中...' : '保存渠道策略'}
                </button>
              )
            }
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-panel border border-line">
                <div>
                  <div className="text-xs font-semibold text-ink">允许成员自助接入个人私有 IM 渠道</div>
                  <div className="text-[11px] text-muted mt-0.5">
                    开启后，每个登录用户可在工作台「群聊协作 → 我的 IM 渠道」中自助绑定自己的飞书、企微、钉钉等机器人（密钥严格个人隔离）
                  </div>
                </div>
                <ToggleSwitch
                  checked={Boolean(connPolicy.allow_personal_connectors)}
                  disabled={!canWrite}
                  onChange={(v) => setConnPolicy((prev) => ({ ...prev, allow_personal_connectors: v }))}
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink">开放接入的外部 IM 渠道白名单</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {connProviders.map((p) => {
                    const checked = connPolicy.allowed_providers.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs transition ${
                          checked ? 'bg-brand-soft/40 border-brand/35 text-ink' : 'bg-panel border-line text-muted'
                        } ${canWrite ? 'cursor-pointer' : 'opacity-60'}`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ImProviderIcon provider={p.id} size={18} withBadge />
                          <span className="font-medium truncate">{p.name}</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canWrite}
                          onChange={(e) => {
                            const on = e.target.checked;
                            setConnPolicy((prev) => ({
                              ...prev,
                              allowed_providers: on
                                ? Array.from(new Set([...prev.allowed_providers, p.id]))
                                : prev.allowed_providers.filter((x) => x !== p.id),
                            }));
                          }}
                          className="accent-[var(--brand-purple)]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          <Card
            title={`全站已接入外部 IM 渠道总览（${connectors.length}）`}
            subtitle="所有平台密钥已自动脱敏；个人私有渠道按账号严格隔离，支持管理员应急停用、查看回调日志与删除"
          >
            {connectors.length === 0 ? (
              <EmptyState text="暂无已配置的外部 IM 渠道。用户可在工作台「群聊协作 → 我的 IM 渠道」自助添加飞书 / 企微 / 钉钉 / Telegram 等渠道。" />
            ) : (
              <div className="space-y-2.5">
                {connectors.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-2xl bg-panel border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ImProviderIcon provider={c.provider} size={18} withBadge />
                        <span className="text-xs font-bold text-ink">{c.name}</span>
                        <Badge tone="default">{c.provider_name}</Badge>
                        <Badge tone={c.bidirectional ? 'brand' : 'default'}>{c.bidirectional ? '双向对话' : '群推送'}</Badge>
                        <Badge tone={c.scope === 'personal' ? 'green' : 'amber'}>
                          {c.scope === 'personal' ? `个人 · @${c.owner_id}` : '团队共享'}
                        </Badge>
                        <Badge tone={c.last_status === 'ok' ? 'green' : c.last_status === 'error' ? 'red' : 'default'}>
                          {c.last_status || 'idle'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted font-mono flex flex-wrap gap-3">
                        <span>ID: {c.id}</span>
                        <span>租户: {c.tenant_id}</span>
                        <span>机器人: @{c.bot_handle}</span>
                        <span>入站 {c.inbound_count || 0} / 出站 {c.outbound_count || 0}</span>
                        {c.last_active_at && <span>活跃: {formatTime(c.last_active_at)}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await adminApi.listImConnectorLogs(c.id, 30);
                            setLogsModal({ conn: c, items: r.items || [] });
                          } catch (err: any) {
                            onToast(err?.message || '读取日志失败', false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-line bg-surface text-ink hover:border-brand cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5 text-brand" /> 日志
                      </button>
                      <ToggleSwitch
                        checked={Boolean(c.enabled)}
                        disabled={!canWrite}
                        onChange={async (v) => {
                          await adminApi.updateImConnector(c.id, { enabled: v });
                          onToast(`渠道「${c.name}」已${v ? '启用' : '停用'}`);
                          await load();
                        }}
                      />
                      {canWrite && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确认删除外部 IM 渠道「${c.name}」？`)) return;
                            await adminApi.deleteImConnector(c.id);
                            onToast(`已删除外部渠道「${c.name}」`);
                            await load();
                          }}
                          className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Scheduled Cron Push */}
      {tab === 'cron' && (
        <Card
          title="Cron 定时推送与自动巡检任务"
          subtitle="按 5 段 Cron 自动唤醒 AI 机器人生成报告，同步推送至 IM 群聊、站内消息中心与外部 Webhook（飞书/企微/钉钉）"
          right={
            canWrite && (
              <button type="button" onClick={() => setJobModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> 新建定时推送
              </button>
            )
          }
        >
          {jobs.length === 0 ? (
            <EmptyState text="尚未创建定时推送任务，点击右上角可配置每日早报/巡检推送" />
          ) : (
            <div className="space-y-3">
              {jobs.map((j) => {
                const targetConn = connectors.find((c) => c.id === j.target_connector_id);
                return (
                <div key={j.id} className="p-4 rounded-2xl bg-panel border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <BotRoleAvatar handle={j.target_bot_handle || 'argi'} size={24} rounded="full" />
                      <span className="text-sm font-bold text-ink">{j.name}</span>
                      <Badge tone="brand">{j.cron_expr}</Badge>
                      {targetConn && (
                        <Badge tone="default">
                          <ImProviderIcon provider={targetConn.provider} size={13} />
                          <span>{targetConn.name}</span>
                        </Badge>
                      )}
                      <Badge tone={j.last_status === 'succeeded' ? 'green' : j.last_status === 'failed' ? 'red' : 'default'}>
                        {j.last_status || 'idle'} · 已运行 {j.run_count || 0} 次
                      </Badge>
                    </div>
                    <p className="text-xs text-muted line-clamp-2">{j.prompt}</p>
                    <div className="text-[11px] text-muted flex flex-wrap gap-3">
                      <span>机器人：@{j.target_bot_handle}</span>
                      {j.target_channel_id && <span>目标群：{j.target_channel_id}</span>}
                      {j.last_run_at && <span>上次执行：{formatTime(j.last_run_at)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ToggleSwitch
                      checked={Boolean(j.enabled)}
                      disabled={!canWrite}
                      onChange={async (v) => {
                        await adminApi.updateScheduledJob(j.id, { enabled: v });
                        onToast(`定时任务「${j.name}」已${v ? '启用' : '暂停'}`);
                        await load();
                      }}
                    />
                    <button
                      type="button"
                      disabled={runningJobId === j.id}
                      onClick={async () => {
                        setRunningJobId(j.id);
                        try {
                          await adminApi.runScheduledJobNow(j.id);
                          onToast(`定时任务「${j.name}」试跑成功并已推送到群聊与消息中心`);
                          await load();
                        } catch (err: any) {
                          onToast(err?.message || '试跑失败', false);
                        } finally {
                          setRunningJobId('');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:border-brand hover:text-brand cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" />
                      {runningJobId === j.id ? '推送中...' : '立即试跑'}
                    </button>
                      {canWrite && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.deleteScheduledJob(j.id);
                          onToast(`已删除定时任务「${j.name}」`);
                          await load();
                        }}
                        className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Channels & Notification Broadcast */}
      {tab === 'channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card title="IM 群聊频道管理" subtitle="工作台与社区消息中心共享同一套群聊数据">
            <div className="flex gap-2 mb-4">
              <input value={newChName} onChange={(e) => setNewChName(e.target.value)} placeholder="新群聊名称，如：产品增长作战室" className="flex-1 px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
              <button
                type="button"
                onClick={async () => {
                  if (!newChName.trim()) return;
                  await adminApi.createImChannel({ name: newChName.trim() });
                  setNewChName('');
                  onToast('已创建新群聊频道');
                  await load();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                创建群聊
              </button>
            </div>
            <div className="space-y-2">
              {channels.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-brand" />
                      {c.name}
                    </div>
                    <div className="text-[11px] text-muted truncate mt-0.5">{c.description || c.id}</div>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`确认删除群聊「${c.name}」及其消息？`)) return;
                        await adminApi.deleteImChannel(c.id);
                        await load();
                      }}
                      className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card title="全员消息中心广播" subtitle="即时推送通知至工作台通知铃铛与阿吉社区消息中心（/community/messages）">
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">通知标题 *</label>
                <input value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} placeholder="例如：本周五下午 3 点举办 AI 工作流实战答疑" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">通知正文</label>
                <textarea rows={4} value={bcBody} onChange={(e) => setBcBody(e.target.value)} placeholder="填写通知详细内容..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!bcTitle.trim()) return onToast('请输入通知标题', false);
                  await adminApi.broadcastNotification({
                    title: bcTitle.trim(),
                    body: bcBody.trim(),
                    tenant_id: scopeTenant !== '*' ? scopeTenant : undefined,
                  });
                  setBcTitle('');
                  setBcBody('');
                  onToast('全员通知已推送至工作台与社区消息中心');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> 立即广播通知
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* Modal: Connector Logs */}
      <Modal
        open={Boolean(logsModal)}
        title={`外部 IM 渠道收发审计日志：${logsModal?.conn?.name || ''}`}
        subtitle={`${logsModal?.conn?.provider_name || ''} · 回调 URL: ${logsModal?.conn?.callback_url || ''}`}
        onClose={() => setLogsModal(null)}
        wide
      >
        <div className="space-y-2">
          {(logsModal?.items || []).length === 0 ? (
            <EmptyState text="暂无收发记录" />
          ) : (
            (logsModal?.items || []).map((lg: any) => (
              <div key={lg.id} className="p-3 rounded-xl bg-panel border border-line text-xs space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <Badge tone={lg.status === 'ok' ? 'green' : 'red'}>{lg.direction} · {lg.status}</Badge>
                    {lg.external_user && <span className="text-muted">{lg.external_user}</span>}
                    <span className="font-mono text-muted">{lg.latency_ms}ms</span>
                  </div>
                  <span className="font-mono text-muted">{formatTime(lg.created_at)}</span>
                </div>
                {lg.request_preview && <div className="text-ink">入：{lg.request_preview}</div>}
                {lg.response_preview && <div className="text-muted">出：{lg.response_preview}</div>}
                {lg.error && <div className="text-red-500">错：{lg.error}</div>}
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Modal: New Bot */}
      <Modal open={botModal} title="新增群聊 AI 机器人" onClose={() => setBotModal(false)}>
        <form onSubmit={submitBot} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">@标识 (英文/数字) *</label>
              <input required value={botHandle} onChange={(e) => setBotHandle(e.target.value)} placeholder="finance" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">展示名称 *</label>
              <input required value={botName} onChange={(e) => setBotName(e.target.value)} placeholder="财务核算助手" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">职责头衔</label>
              <input value={botRole} onChange={(e) => setBotRole(e.target.value)} placeholder="报表对账与回款提醒" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">头像主题色</label>
              <input type="color" value={botColor} onChange={(e) => setBotColor(e.target.value)} className="w-full h-9 p-1 bg-panel border border-line rounded-xl cursor-pointer" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">角色系统提示词</label>
            <textarea rows={4} value={botPrompt} onChange={(e) => setBotPrompt(e.target.value)} placeholder="描述该机器人在群聊中如何思考和回答..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBotModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存创建</button>
          </div>
        </form>
      </Modal>

      {/* Modal: New Scheduled Push Job */}
      <Modal open={jobModal} title="新建 Cron 定时推送任务" onClose={() => setJobModal(false)} wide>
        <form onSubmit={submitJob} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">任务名称 *</label>
            <input required value={jobName} onChange={(e) => setJobName(e.target.value)} placeholder="例如：每日经营数据早报" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Cron 表达式（5 段：分 时 日 月 周）*</label>
            <input required value={jobCron} onChange={(e) => setJobCron(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {CRON_PRESETS.map((p) => (
                <button key={p.expr} type="button" onClick={() => setJobCron(p.expr)} className="px-2 py-0.5 rounded-md text-[11px] bg-panel border border-line text-muted hover:text-brand cursor-pointer">
                  {p.label} ({p.expr})
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">推送目标群聊</label>
              <select value={jobCh} onChange={(e) => setJobCh(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="">仅发消息中心</option>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">执行机器人</label>
              <select value={jobBot} onChange={(e) => setJobBot(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {bots.map((b) => <option key={b.id} value={b.handle}>@{b.handle} ({b.name})</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">AI 生成指令 *</label>
            <textarea required rows={3} value={jobPrompt} onChange={(e) => setJobPrompt(e.target.value)} placeholder="请汇总昨日核心进展、待办风险与今日 3 项优先行动..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">外部 Webhook（可选，兼容飞书/企微/钉钉群机器人）</label>
            <input value={jobWebhook} onChange={(e) => setJobWebhook(e.target.value)} placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setJobModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存并启用</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
