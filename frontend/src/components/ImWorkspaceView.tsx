import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Bot,
  CheckCheck,
  Clock,
  Hash,
  ListTodo,
  Loader2,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, streamImMessage } from '../lib/api';
import { SmoothTypewriter } from '../lib/smoothTypewriter';
import { MarkdownContent } from './MarkdownContent';
import { ImConnectorsPanel } from './ImConnectorsPanel';
import { ImProviderIcon } from './ImProviderIcon';
import { BotRoleAvatar } from './EcosystemIcons';

interface LiveBotBubble {
  tempId: string;
  botId: string;
  handle: string;
  name: string;
  avatarColor: string;
  roleTitle: string;
  content: string;
}

interface ImWorkspaceViewProps {
  initialChannelId?: string;
  scheduledPushEnabled?: boolean;
  onPromotedToTask: (taskId: string) => void;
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
  onPromotedToTask,
  onNotificationsChanged,
}) => {
  const [subTab, setSubTab] = useState<'chat' | 'connectors' | 'cron' | 'inbox'>('chat');
  const [bots, setBots] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState(initialChannelId);
  const [messages, setMessages] = useState<any[]>([]);
  const [liveBots, setLiveBots] = useState<LiveBotBubble[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Create channel inline
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChName, setNewChName] = useState('');
  const [newChDesc, setNewChDesc] = useState('');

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
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const stopStreamRef = useRef<(() => void) | null>(null);
  const writersRef = useRef<Map<string, SmoothTypewriter>>(new Map());
  const pendingBotDoneRef = useRef<Map<string, any>>(new Map());
  const activeChannelRef = useRef<string>(activeChannelId);
  activeChannelRef.current = activeChannelId;

  const scrollToBottom = (instant = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (instant) el.scrollTop = el.scrollHeight;
    else el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const cleanupImStream = () => {
    stopStreamRef.current?.();
    stopStreamRef.current = null;
    writersRef.current.forEach((w) => w.cancel());
    writersRef.current.clear();
    pendingBotDoneRef.current.clear();
    setLiveBots([]);
    setSending(false);
  };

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
      setNotice(err?.message || '加载群聊协作数据失败');
    }
  };

  const loadMessages = async (cid: string) => {
    if (!cid) return;
    try {
      const res = await api.listImMessages(cid);
      if (activeChannelRef.current !== cid) return;
      setMessages(res.items || []);
      isNearBottomRef.current = true;
      window.requestAnimationFrame(() => scrollToBottom(true));
    } catch (err: any) {
      setNotice(err?.message || '加载群消息失败');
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
    return () => {
      cleanupImStream();
    };
  }, []);

  useEffect(() => {
    cleanupImStream();
    if (activeChannelId) loadMessages(activeChannelId);
  }, [activeChannelId]);

  useEffect(() => {
    if (subTab === 'cron') loadJobs();
    if (subTab === 'inbox') loadNotifications();
  }, [subTab]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !activeChannelId || sending) return;
    const targetCid = activeChannelId;
    const optimisticKey = `im-user-${Date.now()}`;
    const optimisticUser = {
      id: optimisticKey,
      _clientKey: optimisticKey,
      sender_type: 'user',
      sender_name: '我',
      content: text,
      created_at: new Date().toISOString(),
    };

    setSending(true);
    setDraft('');
    isNearBottomRef.current = true;
    setMessages((prev) => [...prev, optimisticUser]);
    window.requestAnimationFrame(() => scrollToBottom(true));

    let pendingFinishCount = 0;
    let streamEnded = false;

    const tryReleaseSending = () => {
      if (streamEnded && pendingFinishCount <= 0) {
        stopStreamRef.current = null;
        setSending(false);
        loadNotifications();
      }
    };

    const commitBotBubble = (tempId: string, persistedMsg?: any) => {
      writersRef.current.get(tempId)?.cancel();
      writersRef.current.delete(tempId);
      pendingBotDoneRef.current.delete(tempId);
      setLiveBots((prev) => prev.filter((b) => b.tempId !== tempId));
      if (persistedMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === persistedMsg.id)) return prev;
          return [...prev, { ...persistedMsg, _clientKey: tempId }];
        });
      }
      pendingFinishCount = Math.max(0, pendingFinishCount - 1);
      if (isNearBottomRef.current) {
        window.requestAnimationFrame(() => scrollToBottom(true));
      }
      tryReleaseSending();
    };

    stopStreamRef.current = streamImMessage(targetCid, text, {
      onUserMessage: (persistedUser) => {
        if (activeChannelRef.current !== targetCid || !persistedUser) return;
        setMessages((prev) =>
          prev.map((m) => (m.id === optimisticKey ? { ...persistedUser, _clientKey: optimisticKey } : m)),
        );
      },
      onBotStart: (info) => {
        if (activeChannelRef.current !== targetCid) return;
        pendingFinishCount += 1;
        const bubble: LiveBotBubble = {
          tempId: info.temp_id,
          botId: info.bot_id,
          handle: info.handle,
          name: info.name,
          avatarColor: info.avatar_color || '#7C3AED',
          roleTitle: info.role_title || '协作机器人',
          content: '',
        };
        setLiveBots((prev) => (prev.some((b) => b.tempId === info.temp_id) ? prev : [...prev, bubble]));
        const writer = new SmoothTypewriter({
          onUpdate: (visible) => {
            if (activeChannelRef.current !== targetCid) return;
            setLiveBots((prev) =>
              prev.map((b) => (b.tempId === info.temp_id ? { ...b, content: visible } : b)),
            );
            if (isNearBottomRef.current) {
              window.requestAnimationFrame(() => scrollToBottom(true));
            }
          },
          onDone: () => {
            const msg = pendingBotDoneRef.current.get(info.temp_id);
            commitBotBubble(info.temp_id, msg);
          },
        });
        writersRef.current.set(info.temp_id, writer);
        if (isNearBottomRef.current) {
          window.requestAnimationFrame(() => scrollToBottom(true));
        }
      },
      onBotDelta: (info) => {
        if (activeChannelRef.current !== targetCid) return;
        writersRef.current.get(info.temp_id)?.push(info.text);
      },
      onBotDone: (info) => {
        if (activeChannelRef.current !== targetCid) return;
        pendingBotDoneRef.current.set(info.temp_id, info.message);
        const writer = writersRef.current.get(info.temp_id);
        if (writer) {
          if (!writer.fullText && info.message?.content) {
            writer.push(String(info.message.content));
          }
          writer.finish();
        } else {
          commitBotBubble(info.temp_id, info.message);
        }
      },
      onEnd: () => {
        if (activeChannelRef.current !== targetCid) return;
        streamEnded = true;
        tryReleaseSending();
      },
      onError: (err) => {
        if (activeChannelRef.current !== targetCid) return;
        setNotice(err?.message || '发送失败');
        cleanupImStream();
        loadMessages(targetCid);
      },
    });
  };

  const insertMention = (handle: string) => {
    setDraft((prev) => {
      const token = `@${handle} `;
      if (prev.includes(`@${handle}`)) return prev;
      return prev ? `${prev.trimEnd()} ${token}` : token;
    });
    inputRef.current?.focus();
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChName.trim()) return;
    try {
      const res = await api.createImChannel({
        name: newChName.trim(),
        description: newChDesc.trim(),
        bot_ids: bots.map((b) => b.id),
      });
      setNewChName('');
      setNewChDesc('');
      setShowNewChannel(false);
      await loadBase();
      if (res.item?.id) setActiveChannelId(res.item.id);
    } catch (err: any) {
      setNotice(err?.message || '新建频道失败');
    }
  };

  const handlePromoteToTask = async (msg: any) => {
    try {
      const suggested = String(msg.content || '').replace(/\s+/g, ' ').slice(0, 36);
      const res = await api.promoteImMessageToTask(msg.id, `群聊转任务：${suggested}`, false);
      setNotice(`已转化为正式任务「${res.task.title}」`);
      onPromotedToTask(res.task.id);
    } catch (err: any) {
      setNotice(err?.message || '转为正式任务失败');
    }
  };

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
      await Promise.all([loadJobs(), loadNotifications(), activeChannelId ? loadMessages(activeChannelId) : Promise.resolve()]);
    } catch (err: any) {
      setNotice(err?.message || '试跑失败');
    } finally {
      setRunningJobId('');
    }
  };

  const activeChannel = channels.find((c) => c.id === activeChannelId);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <h2 className="text-sm font-semibold text-ink shrink-0">Argi IM 协作</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs overflow-x-auto">
            <button
              onClick={() => setSubTab('chat')}
              className={`px-3 py-1 rounded-full transition cursor-pointer shrink-0 ${
                subTab === 'chat' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              数字员工群聊
            </button>
            <button
              onClick={() => setSubTab('connectors')}
              className={`px-3 py-1 rounded-full transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                subTab === 'connectors' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              <span>我的 IM 渠道</span>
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
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-brand text-white">{unreadCount}</span>
              )}
            </button>
          </div>
        </div>
        <a
          href={activeChannelId ? `/im/?channel=${encodeURIComponent(activeChannelId)}` : '/im/'}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-brand text-white hover:opacity-90 transition shrink-0"
          title="在独立的 Argi IM 端进行同事单聊、好友管理、数字员工设定与任务流转"
        >
          <span>打开 Argi IM 独立端</span>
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

      {subTab === 'chat' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Channels & Bots Sidebar */}
          <aside className="w-60 lg:w-64 border-r border-line bg-panel/40 flex flex-col shrink-0">
            <div className="p-3 border-b border-line flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">协作频道</span>
              <button
                onClick={() => setShowNewChannel((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-brand hover:bg-brand-soft px-2 py-0.5 rounded-full cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新建
              </button>
            </div>

            {showNewChannel && (
              <form onSubmit={handleCreateChannel} className="p-3 border-b border-line space-y-2 bg-surface">
                <input
                  value={newChName}
                  onChange={(e) => setNewChName(e.target.value)}
                  placeholder="频道名称（如 项目冲刺群）"
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink focus:outline-none focus:border-brand"
                  required
                />
                <input
                  value={newChDesc}
                  onChange={(e) => setNewChDesc(e.target.value)}
                  placeholder="频道说明（可选）"
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink focus:outline-none focus:border-brand"
                />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setShowNewChannel(false)} className="px-2 py-1 text-xs text-muted cursor-pointer">
                    取消
                  </button>
                  <button type="submit" className="px-3 py-1 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer">
                    创建
                  </button>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                    activeChannelId === ch.id
                      ? 'bg-brand-soft text-brand border border-brand/20'
                      : 'text-ink hover:bg-subtle/70 border border-transparent'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-75" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{ch.name}</div>
                    {ch.description && <div className="text-[10px] text-muted truncate mt-0.5">{ch.description}</div>}
                  </div>
                </button>
              ))}
            </div>

            {/* Online Bots Roster */}
            <div className="p-3 border-t border-line bg-panel/60 space-y-2">
              <div className="text-[11px] font-semibold text-muted flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 text-brand" />
                群内数字员工（点击 @ 唤醒）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bots
                  .filter((b) => b.enabled !== false)
                  .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => insertMention(b.handle)}
                        title={b.role_title || b.system_prompt}
                        className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full text-[11px] bg-surface border border-line hover:border-brand/50 text-ink transition cursor-pointer"
                      >
                        <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={16} />
                        <span className="font-mono text-brand">@{b.handle}</span>
                      </button>
                  ))}
              </div>
            </div>
          </aside>

          {/* Main Group Chat Stream */}
          <section className="flex-1 flex flex-col min-w-0">
            <div className="h-12 px-4 border-b border-line bg-panel/30 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate"># {activeChannel?.name || '协作频道'}</div>
                <div className="text-[11px] text-muted truncate">
                  {activeChannel?.description || '在消息中 @argi / @analyst / @coder / @writer 可同时唤醒多个专家机器人协作'}
                </div>
              </div>
            </div>

            <div
              ref={scrollContainerRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
              }}
              className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4"
            >
              {messages.length === 0 && liveBots.length === 0 ? (
                <div className="max-w-lg mx-auto my-12 p-6 rounded-3xl bg-panel border border-line text-center space-y-3">
                  <Sparkles className="w-7 h-7 text-brand mx-auto" />
                  <div className="text-sm font-semibold text-ink">欢迎来到多机器人协作群</div>
                  <p className="text-xs text-muted leading-relaxed">
                    试试输入 <code className="px-1.5 py-0.5 rounded bg-surface border border-line">@analyst @writer 帮我梳理本周产品上线亮点与风险清单</code>，
                    多个机器人将按专长依次协作回复；任意消息均可一键转为正式任务。
                  </p>
                </div>
              ) : (
                <>
                  {messages.filter(Boolean).map((m) => {
                    const senderType = m.sender_type || 'user';
                    const isBot = senderType === 'bot' || senderType === 'cron' || senderType === 'system';
                    const avatarColor =
                      typeof m.sender_avatar === 'string' && m.sender_avatar.startsWith('#') ? m.sender_avatar : '';
                    const botHandle = m.meta?.bot_handle || '';
                    return (
                      <div
                        key={m._clientKey || m.id}
                        className={`group flex gap-3 ${isBot ? '' : 'flex-row-reverse'}`}
                      >
                        {isBot ? (
                          <BotRoleAvatar
                            handle={botHandle || m.sender_id || m.sender_name}
                            name={m.sender_name}
                            senderType={senderType}
                            color={avatarColor}
                            size={32}
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border bg-user-bubble text-user-bubble-ink border-user-bubble-line">
                            {String(m.sender_name || '我').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className={`max-w-[80%] space-y-1 ${isBot ? '' : 'items-end flex flex-col'}`}>
                          <div className="flex items-center gap-2 text-[11px] text-muted">
                            <span className="font-semibold text-ink">{m.sender_name || '成员'}</span>
                            {senderType === 'cron' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]">
                                定时推送
                              </span>
                            )}
                            {senderType === 'bot' && botHandle && (
                              <span className="font-mono text-brand text-[10px]">@{botHandle}</span>
                            )}
                            <span>{String(m.created_at || '').slice(5, 16).replace('T', ' ')}</span>
                          </div>
                          {isBot ? (
                            <div className="rounded-2xl px-4 py-3 border bg-panel border-line text-ink">
                              <MarkdownContent content={String(m.content || '')} highlightMentions />
                            </div>
                          ) : (
                            <div className="rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed border bg-user-bubble text-user-bubble-ink border-user-bubble-line">
                              {m.content}
                            </div>
                          )}
                          <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100">
                            {senderType !== 'system' && !String(m.id || '').startsWith('im-user-') && (
                              <button
                                type="button"
                                onClick={() => handlePromoteToTask(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] border border-line bg-surface text-muted hover:text-brand hover:border-brand/40 transition cursor-pointer"
                              >
                                <ListTodo className="w-3 h-3" />
                                转为工作
                              </button>
                            )}
                            {m.task_id && (
                              <button
                                type="button"
                                onClick={() => onPromotedToTask(m.task_id)}
                                className="text-[11px] text-brand hover:underline cursor-pointer"
                              >
                                查看已转任务 {m.task_id} →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Live Streaming Bot Bubbles (60fps typewriter + breathing caret, zero-flicker atomic commit) */}
                  {liveBots.map((lb) => (
                    <div key={lb.tempId} className="group flex gap-3">
                      <BotRoleAvatar handle={lb.handle} name={lb.name} color={lb.avatarColor} size={32} />
                      <div className="max-w-[80%] space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-muted">
                          <span className="font-semibold text-ink">{lb.name}</span>
                          <span className="font-mono text-brand text-[10px]">@{lb.handle}</span>
                          <span className="inline-flex items-center gap-1 text-[10px] text-brand">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            实时生成中
                          </span>
                        </div>
                        <div className="rounded-2xl px-4 py-3 border bg-panel border-brand/30 text-ink">
                          {lb.content ? (
                            <MarkdownContent content={lb.content} streaming highlightMentions />
                          ) : (
                            <span className="text-xs text-muted inline-flex items-center gap-1.5">
                              <span>正在结合群聊上下文与三层知识库思考</span>
                              <span className="argi-stream-caret" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
              {sending && liveBots.length === 0 && (
                <div className="flex items-center gap-2 text-xs text-brand px-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>正在连接被 @ 的协作机器人...</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form onSubmit={handleSend} className="p-3 md:p-4 border-t border-line bg-panel/40 space-y-2 shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted">快捷 @：</span>
                {bots
                  .filter((b) => b.enabled !== false)
                  .map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => insertMention(b.handle)}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] bg-surface border border-line hover:border-brand/50 text-ink cursor-pointer"
                    >
                      <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={16} />
                      @{b.handle} · {b.name}
                    </button>
                  ))}
              </div>
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="输入群聊消息，@argi / @analyst / @coder / @writer 唤醒机器人..."
                  className="flex-1 px-3.5 py-2 text-xs leading-relaxed bg-surface border border-line rounded-2xl text-ink focus:outline-none focus:border-brand resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="h-10 px-4 rounded-full bg-accent text-surface dark:bg-brand dark:text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  发送
                </button>
              </div>
            </form>
          </section>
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
