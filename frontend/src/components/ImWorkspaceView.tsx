import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  Clock,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { MarkdownContent } from './MarkdownContent';
import { ImConnectorsPanel } from './ImConnectorsPanel';
import { ImProviderIcon } from './ImProviderIcon';
import { BotRoleAvatar } from './EcosystemIcons';

interface ImWorkspaceViewProps {
  initialChannelId?: string;
  scheduledPushEnabled?: boolean;
  onPromotedToTask?: (taskId: string) => void;
  onNotificationsChanged?: () => void;
}

const CRON_PRESETS = [
  { label: '每日 09:00 晨报', expr: '0 9 * * *' },
  { label: '工作日 18:00 晚报', expr: '0 18 * * 1-5' },
  { label: '每周一 10:00 周会汇总', expr: '0 10 * * 1' },
  { label: '每小时整点巡检', expr: '0 * * * *' },
];

export const ImWorkspaceView: React.FC<ImWorkspaceViewProps> = ({
  initialChannelId = '',
  scheduledPushEnabled = true,
  onNotificationsChanged,
}) => {
  // Decision 2A：收敛工作台侧栏为「外部渠道与推送」（外部 IM 渠道 / 定时推送 / 消息中心），人机群聊统一收口至独立 /im/
  const [subTab, setSubTab] = useState<'connectors' | 'cron' | 'inbox'>('connectors');
  const [bots, setBots] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState(initialChannelId);

  // Cron jobs
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobName, setJobName] = useState('');
  const [jobCron, setJobCron] = useState('0 9 * * *');
  const [jobChannel, setJobChannel] = useState('');
  const [jobConnector, setJobConnector] = useState('');
  const [jobBot, setJobBot] = useState('argi');
  const [jobPrompt, setJobPrompt] = useState('');
  const [jobWebhook, setJobWebhook] = useState('');
  const [runningJobId, setRunningJobId] = useState('');

  // Notifications
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [notice, setNotice] = useState('');

  const loadBase = async () => {
    try {
      const [bRes, cRes, nRes, connRes] = await Promise.all([
        api.listImBots(),
        api.listImChannels(),
        api.listNotifications(),
        api.listImConnectors().catch(() => ({ items: [] })),
      ]);
      setBots(bRes.items || []);
      const chs = cRes.items || [];
      setChannels(chs);
      setConnectors(connRes.items || []);
      setNotifications(nRes.items || []);
      setUnreadCount(nRes.unread || 0);
      if (initialChannelId && chs.some((c: any) => c.id === initialChannelId)) {
        setActiveChannelId(initialChannelId);
      } else if (!activeChannelId && chs.length > 0) {
        setActiveChannelId(chs[0].id);
      }
      if (!jobChannel && chs.length > 0) {
        setJobChannel(chs[0].id);
      }
    } catch (err: any) {
      setNotice(err?.message || '加载外部渠道与推送数据失败');
    }
  };

  const loadJobs = async () => {
    if (!scheduledPushEnabled) return;
    try {
      const res = await api.listScheduledJobs();
      setJobs(res.items || []);
    } catch (err: any) {
      setNotice(err?.message || '加载定时推送任务失败');
    }
  };

  const loadNotifications = async () => {
    try {
      const res = await api.listNotifications();
      setNotifications(res.items || []);
      setUnreadCount(res.unread || 0);
      onNotificationsChanged?.();
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBase();
  }, []);

  useEffect(() => {
    if (subTab === 'cron') loadJobs();
    if (subTab === 'inbox') loadNotifications();
  }, [subTab]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobName.trim() || !jobPrompt.trim()) return;
    try {
      await api.createScheduledJob({
        name: jobName.trim(),
        cron_expr: jobCron.trim() || '0 9 * * *',
        target_channel_id: jobChannel || activeChannelId,
        target_connector_id: jobConnector || '',
        target_bot_handle: jobBot || 'argi',
        prompt: jobPrompt.trim(),
        webhook_url: jobWebhook.trim(),
        enabled: true,
      });
      setJobName('');
      setJobPrompt('');
      setJobConnector('');
      setJobWebhook('');
      setNotice('定时推送任务已创建，将按 Cron 计划自动执行');
      await loadJobs();
    } catch (err: any) {
      setNotice(err?.message || '创建定时任务失败');
    }
  };

  const handleRunJobNow = async (jid: string) => {
    setRunningJobId(jid);
    try {
      await api.runScheduledJobNow(jid);
      setNotice('定时推送试跑完成，结果已推送至目标群聊与消息中心');
      await Promise.all([loadJobs(), loadNotifications()]);
    } catch (err: any) {
      setNotice(err?.message || '试跑失败');
    } finally {
      setRunningJobId('');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <h2 className="text-sm font-semibold text-ink shrink-0">外部渠道与推送</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs overflow-x-auto">
            <button
              onClick={() => setSubTab('connectors')}
              className={`px-3 py-1 rounded-full transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                subTab === 'connectors' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              <span>外部 IM 渠道</span>
              {connectors.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface border border-line text-brand">
                  {connectors.length}
                </span>
              )}
            </button>
            {scheduledPushEnabled && (
              <button
                onClick={() => setSubTab('cron')}
                className={`px-3 py-1 rounded-full transition cursor-pointer shrink-0 ${
                  subTab === 'cron' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                }`}
              >
                定时推送
              </button>
            )}
            <button
              onClick={() => setSubTab('inbox')}
              className={`px-3 py-1 rounded-full transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                subTab === 'inbox' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              <span>消息中心</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-accent text-surface">{unreadCount}</span>
              )}
            </button>
          </div>
        </div>
        <a
          href={activeChannelId ? `/im/?channel=${encodeURIComponent(activeChannelId)}` : '/im/'}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-accent text-surface hover:opacity-90 transition shrink-0"
          title="进入独立的 Argi IM 端进行同事单聊、数字员工群聊与任务流转"
        >
          <span>进入 Argi IM</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </header>

      {notice && (
        <div className="px-6 py-2 bg-brand-soft/60 border-b border-brand/15 flex items-center justify-between text-xs text-ink shrink-0">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'connectors' && (
        <ImConnectorsPanel
          bots={bots}
          onNotice={(m) => setNotice(m)}
          onConnectorsChanged={() => {
            api
              .listImConnectors()
              .then((res) => setConnectors(res.items || []))
              .catch(() => {});
          }}
        />
      )}

      {subTab === 'cron' && (
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-5">
            <form onSubmit={handleCreateJob} className="p-5 rounded-2xl bg-panel border border-line space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Clock className="w-4 h-4 text-brand" />
                新建 Cron 定时推送任务（自动执行并推送至 IM 群聊、消息中心或外部 Webhook）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  placeholder="任务名称（如 每日业务晨报）"
                  className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  required
                />
                <input
                  value={jobCron}
                  onChange={(e) => setJobCron(e.target.value)}
                  placeholder="5 位 Cron 表达式（如 0 9 * * *）"
                  className="px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  required
                />
                <select
                  value={jobChannel}
                  onChange={(e) => setJobChannel(e.target.value)}
                  className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                >
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      推送到 #{ch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted">快捷周期：</span>
                {CRON_PRESETS.map((p) => (
                  <button
                    key={p.expr}
                    type="button"
                    onClick={() => setJobCron(p.expr)}
                    className="px-2.5 py-0.5 rounded-full text-[11px] bg-surface border border-line hover:border-brand/50 text-muted hover:text-brand cursor-pointer"
                  >
                    {p.label} ({p.expr})
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={jobBot}
                  onChange={(e) => setJobBot(e.target.value)}
                  className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                >
                  {bots.map((b) => (
                    <option key={b.id} value={b.handle}>
                      执行机器人：@{b.handle}（{b.name}）
                    </option>
                  ))}
                </select>
                <select
                  value={jobConnector}
                  onChange={(e) => setJobConnector(e.target.value)}
                  className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                >
                  <option value="">不绑定外部 IM 渠道（仅站内）</option>
                  {connectors
                    .filter((c) => c.enabled)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        同步推至：{c.name}（{c.provider_name}）
                      </option>
                    ))}
                </select>
                <input
                  value={jobWebhook}
                  onChange={(e) => setJobWebhook(e.target.value)}
                  placeholder="额外自定义 Webhook URL（可选）"
                  className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                />
              </div>
              <textarea
                rows={2}
                value={jobPrompt}
                onChange={(e) => setJobPrompt(e.target.value)}
                placeholder="AI 执行指令（如：汇总今日核心待办、高危审批与重点提醒，输出 3 条行动建议）"
                className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                required
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  创建定时推送
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {jobs.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                  暂无定时推送任务，在上方创建后将由后端调度引擎按 Cron 自动执行
                </div>
              ) : (
                jobs.map((j) => {
                  const targetConn = connectors.find((c) => c.id === j.target_connector_id);
                  return (
                  <div key={j.id} className="p-4 rounded-2xl bg-panel/60 border border-line space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <BotRoleAvatar handle={j.target_bot_handle || 'cron'} senderType="cron" size={24} />
                        <span className="text-sm font-semibold text-ink">{j.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-surface border border-line text-brand">
                          {j.cron_expr}
                        </span>
                        {targetConn && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-surface border border-line text-ink">
                            <ImProviderIcon provider={targetConn.provider} size={13} />
                            <span>{targetConn.name}</span>
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            j.enabled ? 'bg-emerald-500/15 text-emerald-600' : 'bg-subtle text-muted'
                          }`}
                        >
                          {j.enabled ? '运行中' : '已暂停'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleRunJobNow(j.id)}
                          disabled={runningJobId === j.id}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-medium hover:opacity-85 disabled:opacity-50 cursor-pointer"
                        >
                          {runningJobId === j.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                          立即试跑
                        </button>
                        <button
                          onClick={async () => {
                            await api.updateScheduledJob(j.id, { enabled: !j.enabled });
                            loadJobs();
                          }}
                          className="px-2.5 py-1 rounded-full border border-line text-xs text-muted hover:text-ink cursor-pointer"
                        >
                          {j.enabled ? '暂停' : '启用'}
                        </button>
                        <button
                          onClick={async () => {
                            await api.deleteScheduledJob(j.id);
                            loadJobs();
                          }}
                          className="p-1 text-muted hover:text-red-500 cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-xs text-muted">{j.prompt}</div>
                    {j.last_run_at && (
                      <div className="text-[11px] text-muted pt-1 border-t border-line/60">
                        最近执行：{j.last_run_at} · 状态：{j.last_status || 'ok'}
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'inbox' && (
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Bell className="w-4 h-4 text-brand" />
                统一消息中心（与阿吉社区实时互通 · 未读 {unreadCount} 条）
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={async () => {
                    await api.markNotificationsRead();
                    loadNotifications();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-line text-xs text-brand hover:bg-brand-soft cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  全部标为已读
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                暂无系统通知与定时推送记录
              </div>
            ) : (
              <div className="space-y-2.5">
                {notifications.filter(Boolean).map((n) => {
                  const isRead = Boolean(n.read ?? n.is_read);
                  return (
                  <div
                    key={n.id}
                    className={`p-4 rounded-2xl border transition space-y-1.5 ${
                      isRead ? 'bg-panel/40 border-line' : 'bg-brand-soft/40 border-brand/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {!isRead && <span className="w-2 h-2 rounded-full bg-brand shrink-0" />}
                        <span className="text-xs font-semibold text-ink">{n.title}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-surface border border-line text-muted">
                          {n.kind || 'system'}
                        </span>
                      </div>
                      <span className="text-[11px] text-muted font-mono">{String(n.created_at || '').slice(5, 16).replace('T', ' ')}</span>
                    </div>
                    <div className="text-xs text-muted">
                      <MarkdownContent content={String(n.body || '')} className="text-xs text-muted" highlightMentions />
                    </div>
                    <div className="flex items-center justify-end gap-3 pt-1">
                      {!isRead && (
                        <button
                          onClick={async () => {
                            await api.markNotificationsRead([n.id]);
                            loadNotifications();
                          }}
                          className="text-[11px] text-brand hover:underline cursor-pointer"
                        >
                          标为已读
                        </button>
                      )}
                      {n.link && (
                        <a href={n.link} className="text-[11px] text-brand hover:underline">
                          查看详情 →
                        </a>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
