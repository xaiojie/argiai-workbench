import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BellOff,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Flag,
  Forward,
  Hash,
  Loader2,
  Megaphone,
  Paperclip,
  Phone,
  Pin,
  Play,
  Reply,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { imApi, streamChannelMessage, type AuthMe } from '../lib/imApi';
import { SmoothTypewriter } from '../lib/smoothTypewriter';
import { MarkdownContent } from './MarkdownContent';
import { BotRoleAvatar } from './BotRoleAvatar';
import { UserAvatar } from './UserAvatar';
import { ImCallModal, type ActiveCallSession } from './ImCallModal';

interface LiveBotBubble {
  tempId: string;
  botId: string;
  handle: string;
  name: string;
  avatarColor: string;
  roleTitle: string;
  content: string;
}

const STAGE_STEPS = [
  { id: 'assigned', label: '已交办' },
  { id: 'running', label: '执行中' },
  { id: 'waiting_approval', label: '待你确认' },
  { id: 'delivered', label: '已交付' },
];

function stageIndex(stage: string): number {
  if (stage === 'assigned') return 0;
  if (stage === 'running') return 1;
  if (stage === 'waiting_approval') return 2;
  if (stage === 'delivered') return 3;
  return 1;
}

export const ChatPane: React.FC<{
  me: AuthMe;
  channel: any | null;
  channels: any[];
  bots: any[];
  emergencyMuted?: boolean;
  highlightMessageId?: string;
  rightDrawerOpen: boolean;
  onMobileBack?: () => void;
  onToggleRightDrawer: (tab?: 'tasks' | 'settings') => void;
  onChannelUpdated: () => Promise<void>;
  onChannelReadLocally?: (cid: string) => void;
  onTasksChanged: () => void;
  onOpenRecharge?: (hint?: string) => void;
  onCreditsChanged?: () => void;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({
  me,
  channel,
  channels,
  bots,
  emergencyMuted = false,
  highlightMessageId = '',
  rightDrawerOpen,
  onMobileBack,
  onToggleRightDrawer,
  onChannelUpdated,
  onChannelReadLocally,
  onTasksChanged,
  onOpenRecharge,
  onCreditsChanged,
  onToast,
}) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [channelBots, setChannelBots] = useState<any[]>([]);
  const [liveBots, setLiveBots] = useState<LiveBotBubble[]>([]);
  const [greeting, setGreeting] = useState<any>(null);
  const [draft, setDraft] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [copiedId, setCopiedId] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchKw, setSearchKw] = useState('');
  const [searchHits, setSearchHits] = useState<any[]>([]);
  const [extNoticeOpen, setExtNoticeOpen] = useState(false);

  // Modals: Forward, Report, File Attach, Promote to Work
  const [forwardMsg, setForwardMsg] = useState<any | null>(null);
  const [reportTarget, setReportTarget] = useState<{ type: 'message' | 'channel'; id: string; preview: string } | null>(null);
  const [reportReason, setReportReason] = useState('违法违规或敏感信息');
  const [reportDetail, setReportDetail] = useState('');
  const [promoteMsg, setPromoteMsg] = useState<any | null>(null);
  const [promoteTitle, setPromoteTitle] = useState('');
  const [promoteBot, setPromoteBot] = useState('argi');
  const [promoteRunNow, setPromoteRunNow] = useState(true);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<Array<{ path: string; name: string; size?: number; note?: string }>>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [callIceServers, setCallIceServers] = useState<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const [startingCall, setStartingCall] = useState(false);

  // Poll incoming 1v1 calls while logged in
  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (activeCall) return;
      try {
        const res = await imApi.pollIncomingCalls();
        const incoming = (res.items || []).find(
          (c: any) => c.status === 'ringing' && c.callee_user_id === me.user_id,
        );
        if (incoming) {
          const cfg = await imApi.getCallConfig().catch(() => ({ ice_servers: [{ urls: 'stun:stun.l.google.com:19302' }] }));
          setCallIceServers(cfg.ice_servers || [{ urls: 'stun:stun.l.google.com:19302' }]);
          setActiveCall(incoming);
        }
      } catch {
        // ignore transient errors
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeCall, me.user_id]);

  const handleStartCall = async (callType: 'audio' | 'video') => {
    if (!channel || channel.kind !== 'dm' || startingCall) return;
    setStartingCall(true);
    try {
      const cfg = await imApi.getCallConfig().catch(() => ({ ice_servers: [{ urls: 'stun:stun.l.google.com:19302' }] }));
      const servers = cfg.ice_servers || [{ urls: 'stun:stun.l.google.com:19302' }];
      setCallIceServers(servers);
      let offerSdp = '';
      if (typeof RTCPeerConnection !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
        try {
          const tmpPc = new RTCPeerConnection({ iceServers: servers });
          const offer = await tmpPc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: callType === 'video' });
          offerSdp = offer.sdp || '';
          tmpPc.close();
        } catch {
          offerSdp = '';
        }
      }
      const res = await imApi.startCall({ channel_id: channel.id, call_type: callType, offer_sdp: offerSdp });
      setActiveCall(res.item);
    } catch (err: any) {
      onToast(err?.message || '发起通话失败', false);
    } finally {
      setStartingCall(false);
    }
  };
  const [workspaceFiles, setWorkspaceFiles] = useState<any[]>([]);
  const [runningTaskId, setRunningTaskId] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const writersRef = useRef<Map<string, SmoothTypewriter>>(new Map());
  const pendingBotDoneRef = useRef<Map<string, any>>(new Map());
  const activeChannelRef = useRef(channel?.id || '');
  activeChannelRef.current = channel?.id || '';
  const prevChannelIdRef = useRef('');
  const loadSeqRef = useRef(0);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const sendEpochRef = useRef(0);
  const sendingRef = useRef(false);
  sendingRef.current = sending;
  const draftRef = useRef('');
  draftRef.current = draft;
  const pendingFilesRef = useRef(pendingFiles);
  pendingFilesRef.current = pendingFiles;
  const msgCacheRef = useRef<Map<string, { messages: any[]; bots: any[]; greeting: any }>>(new Map());
  const draftByChannelRef = useRef<Map<string, string>>(new Map());
  const filesByChannelRef = useRef<Map<string, Array<{ path: string; name: string; size?: number; note?: string }>>>(new Map());
  const [loadingChannel, setLoadingChannel] = useState(false);

  const messagesSig = (list: any[]) =>
    list
      .map(
        (m) =>
          `${m.id}:${m.recalled ? 1 : 0}:${m.pinned ? 1 : 0}:${String(m.content || '').length}:${m.meta?.stage || ''}:${m.meta?.task_status || ''}:${m._sendStatus || ''}`,
      )
      .join('|');

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const cleanupStream = () => {
    stopRef.current?.();
    stopRef.current = null;
    writersRef.current.forEach((w) => w.cancel());
    writersRef.current.clear();
    pendingBotDoneRef.current.clear();
    setLiveBots([]);
    setSending(false);
  };

  const loadMessages = async (cid: string, silent = false) => {
    if (!cid) return;
    const seq = silent ? loadSeqRef.current : ++loadSeqRef.current;
    const startSendEpoch = sendEpochRef.current;
    const prevCached = msgCacheRef.current.get(cid);
    const hadCache = Boolean(prevCached && prevCached.messages.length > 0);
    const prevLen = prevCached?.messages.length ?? 0;
    let ctrl: AbortController | null = null;
    if (!silent) {
      fetchAbortRef.current?.abort();
      ctrl = new AbortController();
      fetchAbortRef.current = ctrl;
      if (!hadCache) {
        setLoadingChannel(true);
      }
    }
    try {
      const res = await imApi.listMessages(cid, ctrl?.signal);
      // 严格防串台与防旧轮询覆盖刚发出的新消息
      if (activeChannelRef.current !== cid) return;
      if (!silent && seq !== loadSeqRef.current) return;
      if (silent && (sendingRef.current || sendEpochRef.current !== startSendEpoch)) return;

      const nextItems = res.items || [];
      const nextBots = Array.isArray(res.bots) ? res.bots : [];
      const nextGreeting = res.greeting || null;
      const grew = nextItems.length > prevLen;
      msgCacheRef.current.set(cid, { messages: nextItems, bots: nextBots, greeting: nextGreeting });

      setMessages((prev) => (messagesSig(prev) === messagesSig(nextItems) ? prev : nextItems));
      setChannelBots(nextBots);
      setGreeting(nextGreeting);

      if (!silent) {
        // 仅在首次加载（无缓存）或用户本就在底部且有新消息时滚到底，绝不打断用户正在往上翻历史记录
        if (!hadCache) {
          isNearBottomRef.current = true;
          window.requestAnimationFrame(scrollToBottom);
        } else if (grew && isNearBottomRef.current) {
          window.requestAnimationFrame(scrollToBottom);
        }
        const lastId = nextItems.length ? nextItems[nextItems.length - 1].id : '';
        onChannelReadLocally?.(cid);
        imApi.markRead(cid, lastId).catch(() => {});
      } else if (grew && isNearBottomRef.current) {
        window.requestAnimationFrame(scrollToBottom);
        const lastId = nextItems.length ? nextItems[nextItems.length - 1].id : '';
        onChannelReadLocally?.(cid);
        imApi.markRead(cid, lastId).catch(() => {});
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || activeChannelRef.current !== cid) return;
      if (!silent) {
        onToast(err?.message || '加载消息失败', false);
        if (err?.status === 403 || err?.status === 404) {
          onChannelUpdated().catch(() => {});
        }
      }
    } finally {
      if (!silent && activeChannelRef.current === cid && (!ctrl || fetchAbortRef.current === ctrl)) {
        setLoadingChannel(false);
      }
    }
  };

  useEffect(() => {
    const prevCid = prevChannelIdRef.current;
    const nextCid = channel?.id || '';
    if (prevCid && prevCid !== nextCid) {
      draftByChannelRef.current.set(prevCid, draftRef.current);
      filesByChannelRef.current.set(prevCid, pendingFilesRef.current);
    }
    prevChannelIdRef.current = nextCid;

    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    cleanupStream();
    sendEpochRef.current += 1;
    setReplyTo(null);
    setSearchOpen(false);
    setSearchKw('');
    setSearchHits([]);
    setExtNoticeOpen(false);
    setMentionQuery(null);

    // 切换联系人时立即恢复目标会话缓存（或清空旧人消息），杜绝“切到张却先闪出李的聊天记录”
    const cached = nextCid ? msgCacheRef.current.get(nextCid) : undefined;
    setMessages(cached ? cached.messages : []);
    setChannelBots(cached ? cached.bots : []);
    setGreeting(cached ? cached.greeting : null);
    setDraft(nextCid ? draftByChannelRef.current.get(nextCid) || '' : '');
    setPendingFiles(nextCid ? filesByChannelRef.current.get(nextCid) || [] : []);
    if (cached) {
      setLoadingChannel(false);
      isNearBottomRef.current = true;
      window.requestAnimationFrame(scrollToBottom);
    }
    if (nextCid) void loadMessages(nextCid);
    return () => {
      fetchAbortRef.current?.abort();
      cleanupStream();
    };
  }, [channel?.id]);

  // Background poll every 6s (does not restart on sending state change; guarded by sendingRef & sendEpochRef)
  useEffect(() => {
    const cid = channel?.id;
    if (!cid) return;
    const t = window.setInterval(() => {
      if (!sendingRef.current && !document.hidden) {
        void loadMessages(cid, true);
      }
    }, 6000);
    return () => window.clearInterval(t);
  }, [channel?.id]);

  useEffect(() => {
    if (!highlightMessageId) return;
    const el = document.getElementById(`im-msg-${highlightMessageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-brand');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-brand'), 2200);
    }
  }, [highlightMessageId]);

  const uploadLocalFiles = async (files: File[]) => {
    const picked = files.filter(Boolean).slice(0, 5);
    if (!picked.length) return;
    setUploadingFile(true);
    try {
      const added: Array<{ path: string; name: string; size?: number; note?: string }> = [];
      for (const f of picked) {
        const res = await imApi.uploadFile(f, 'uploads');
        added.push({
          path: res.file.path,
          name: res.file.name || f.name,
          size: res.file.size,
          note: res.preview?.meta_note,
        });
      }
      setPendingFiles((prev) => {
        const map = new Map(prev.map((x) => [x.path, x]));
        for (const a of added) map.set(a.path, a);
        return Array.from(map.values());
      });
      setAttachOpen(false);
      onToast(`已上传 ${added.length} 个文件，发送消息即可让数字员工阅读分析`);
      inputRef.current?.focus();
    } catch (e: any) {
      onToast(e?.message || '上传文件失败', false);
    } finally {
      setUploadingFile(false);
    }
  };

  const sendMessage = (overrideText?: string, opts?: { msgType?: string; meta?: Record<string, any>; retryKey?: string; fileRefs?: string[]; invokeBots?: boolean }) => {
    const attached = opts?.fileRefs ?? pendingFiles.map((f) => f.path);
    const attachedNames = pendingFiles.map((f) => f.name);
    const rawText = (overrideText ?? draft).trim();
    const text = rawText || (attached.length > 0 ? `📎 上传了 ${attached.length} 个文件（${attachedNames.join('、') || attached.join('、')}），请帮我阅读并分析要点。` : '');
    if (!text || !channel?.id || sending) return;
    const targetCid = channel.id;
    const optimisticKey = opts?.retryKey || `im-local-${Date.now()}`;
    const mergedMeta: Record<string, any> = {
      ...(opts?.meta || {}),
      ...(attached.length > 0 ? { file_refs: attached } : {}),
    };
    const optimisticMsg = {
      id: optimisticKey,
      _clientKey: optimisticKey,
      _sendStatus: 'sending' as 'sending' | 'failed',
      sender_type: 'user',
      sender_id: me.user_id,
      sender_name: me.display_name || me.subject,
      sender_avatar: me.avatar_color,
      content: text,
      msg_type: opts?.msgType || 'text',
      meta: mergedMeta,
      reply_to_msg_id: replyTo?.id || '',
      reply_preview: replyTo ? { id: replyTo.id, sender_name: replyTo.sender_name, content: replyTo.content.slice(0, 100) } : undefined,
      created_at: new Date().toISOString(),
    };

    const currentReplyId = replyTo?.id || '';
    sendEpochRef.current += 1;
    if (!overrideText) {
      setDraft('');
      draftByChannelRef.current.set(targetCid, '');
    }
    if (!opts?.fileRefs) {
      setPendingFiles([]);
      filesByChannelRef.current.set(targetCid, []);
    }
    setReplyTo(null);
    setSending(true);
    isNearBottomRef.current = true;
    setMessages((prev) => {
      const next = opts?.retryKey
        ? prev.map((m) => (m.id === opts.retryKey ? { ...m, _sendStatus: 'sending' } : m))
        : [...prev, optimisticMsg];
      const existing = msgCacheRef.current.get(targetCid);
      msgCacheRef.current.set(targetCid, {
        messages: next,
        bots: existing?.bots || channelBots,
        greeting: existing?.greeting ?? greeting,
      });
      return next;
    });
    window.requestAnimationFrame(scrollToBottom);

    let pendingFinishCount = 0;
    let streamEnded = false;

    const tryRelease = () => {
      if (streamEnded && pendingFinishCount <= 0) {
        stopRef.current = null;
        setSending(false);
        onChannelUpdated();
      }
    };

    const commitBot = (tempId: string, persistedMsg?: any) => {
      writersRef.current.get(tempId)?.cancel();
      writersRef.current.delete(tempId);
      pendingBotDoneRef.current.delete(tempId);
      setLiveBots((prev) => prev.filter((b) => b.tempId !== tempId));
      if (persistedMsg) {
        setMessages((prev) => {
          const next = prev.some((m) => m.id === persistedMsg.id)
            ? prev
            : [...prev, { ...persistedMsg, _clientKey: tempId }];
          const existing = msgCacheRef.current.get(targetCid);
          msgCacheRef.current.set(targetCid, {
            messages: next,
            bots: existing?.bots || channelBots,
            greeting: existing?.greeting ?? greeting,
          });
          return next;
        });
      }
      pendingFinishCount = Math.max(0, pendingFinishCount - 1);
      if (isNearBottomRef.current) window.requestAnimationFrame(scrollToBottom);
      tryRelease();
    };

    const shouldInvokeBots =
      opts?.invokeBots !== undefined
        ? opts.invokeBots
        : opts?.msgType !== 'file_ref' || channel.kind === 'bot_dm' || attached.length > 0;
    stopRef.current = streamChannelMessage(
      targetCid,
      {
        content: text,
        invoke_bots: shouldInvokeBots,
        reply_to_msg_id: currentReplyId,
        msg_type: opts?.msgType || 'text',
        meta: mergedMeta,
        file_refs: attached,
      },
      {
        onUserMessage: (persisted) => {
          if (activeChannelRef.current !== targetCid || !persisted) return;
          setMessages((prev) => {
            const next = prev.map((m) =>
              m.id === optimisticKey
                ? { ...persisted, _clientKey: optimisticKey, reply_preview: m.reply_preview }
                : m,
            );
            const existing = msgCacheRef.current.get(targetCid);
            msgCacheRef.current.set(targetCid, {
              messages: next,
              bots: existing?.bots || channelBots,
              greeting: existing?.greeting ?? greeting,
            });
            return next;
          });
          if (greeting?.restricted) {
            setGreeting((g: any) => (g ? { ...g, used: (g.used || 0) + 1, remaining: Math.max(0, (g.remaining || 1) - 1) } : g));
          }
        },
        onBotStart: (info) => {
          if (activeChannelRef.current !== targetCid) return;
          pendingFinishCount += 1;
          setLiveBots((prev) =>
            prev.some((b) => b.tempId === info.temp_id)
              ? prev
              : [
                  ...prev,
                  {
                    tempId: info.temp_id,
                    botId: info.bot_id,
                    handle: info.handle,
                    name: info.name,
                    avatarColor: info.avatar_color || '#7C3AED',
                    roleTitle: info.role_title || '数字员工',
                    content: '',
                  },
                ],
          );
          const writer = new SmoothTypewriter({
            onUpdate: (visible) => {
              if (activeChannelRef.current !== targetCid) return;
              setLiveBots((prev) => prev.map((b) => (b.tempId === info.temp_id ? { ...b, content: visible } : b)));
              if (isNearBottomRef.current) window.requestAnimationFrame(scrollToBottom);
            },
            onDone: () => commitBot(info.temp_id, pendingBotDoneRef.current.get(info.temp_id)),
          });
          writersRef.current.set(info.temp_id, writer);
          if (isNearBottomRef.current) window.requestAnimationFrame(scrollToBottom);
        },
        onBotDelta: (info) => {
          if (activeChannelRef.current !== targetCid) return;
          writersRef.current.get(info.temp_id)?.push(info.text);
        },
        onBotDone: (info) => {
          if (activeChannelRef.current !== targetCid) return;
          pendingBotDoneRef.current.set(info.temp_id, info.message);
          const w = writersRef.current.get(info.temp_id);
          if (w) {
            if (!w.fullText && info.message?.content) w.push(String(info.message.content));
            w.finish();
          } else {
            commitBot(info.temp_id, info.message);
          }
        },
        onEnd: () => {
          if (activeChannelRef.current !== targetCid) return;
          streamEnded = true;
          onCreditsChanged?.();
          tryRelease();
        },
        onError: (err: any) => {
          if (activeChannelRef.current !== targetCid) return;
          if (err?.code === 'INSUFFICIENT_CREDITS' || err?.status === 402) {
            setDraft(text);
            setMessages((prev) => prev.filter((m) => m.id !== optimisticKey));
            cleanupStream();
            onOpenRecharge?.(err?.message || '积分余额不足，请先充值或使用兑换码后继续与数字员工协作');
            return;
          }
          onToast(err.message || '消息发送失败', false);
          setMessages((prev) => prev.map((m) => (m.id === optimisticKey ? { ...m, _sendStatus: 'failed' } : m)));
          cleanupStream();
        },
      },
    );
  };

  const handleOpenPromote = (msg: any) => {
    setPromoteMsg(msg);
    const cleaned = String(msg.content || '').replace(/\s+/g, ' ').trim();
    setPromoteTitle(cleaned.slice(0, 40) || '协作工作');
    setPromoteBot(channel?.peer_bot?.handle || 'argi');
    setPromoteRunNow(false);
  };

  const handleConfirmPromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteMsg || !promoteTitle.trim()) return;
    try {
      const res = await imApi.promoteMessageToTask(promoteMsg.id, {
        title: promoteTitle.trim(),
        assignee_bot_handle: promoteBot,
        run_immediately: promoteRunNow,
      });
      setPromoteMsg(null);
      onToast(`已转为工作「${res.task.title}」，任务卡已插入聊天流`);
      if (channel?.id) await loadMessages(channel.id, true);
      onTasksChanged();
    } catch (err: any) {
      onToast(err?.message || '转为工作失败', false);
    }
  };

  const [decidingPackMsgId, setDecidingPackMsgId] = useState('');

  const handleDecidePackCard = async (m: any, decision: 'approve' | 'reject') => {
    const meta = m.meta || {};
    if (!meta.deliverable_id || !channel?.id) return;
    setDecidingPackMsgId(m.id);
    try {
      await imApi.decidePackApproval({
        pack_slug: meta.pack_slug || 'ai-hardware',
        deliverable_id: meta.deliverable_id,
        decision,
        payload_hash: meta.payload_hash || '',
        channel_id: channel.id,
        message_id: m.id,
      });
      onToast(decision === 'approve' ? '✅ 已在群内批准交付，行业包状态已实时同步' : '已驳回修改，行业包状态已同步');
      await loadMessages(channel.id, true);
    } catch (e: any) {
      onToast(e?.message || '审批失败', false);
      await loadMessages(channel.id, true);
    } finally {
      setDecidingPackMsgId('');
    }
  };

  const handleRunTaskCard = async (taskId: string, cardMsgId: string) => {
    if (!channel?.id) return;
    setRunningTaskId(taskId);
    try {
      await imApi.runTask(taskId, channel.id, cardMsgId);
      onToast('任务已启动执行，完成后将自动回流「工作已交付」回执');
      await loadMessages(channel.id, true);
      onTasksChanged();
    } catch (err: any) {
      onToast(err?.message || '启动执行失败', false);
    } finally {
      setRunningTaskId('');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchKw.trim() || !channel?.id) return;
    try {
      const r = await imApi.searchMessages(searchKw.trim(), channel.id);
      setSearchHits(r.items || []);
    } catch (err: any) {
      onToast(err?.message || '搜索失败', false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPromoteMsg(null);
        setForwardMsg(null);
        setAttachOpen(false);
        setReportTarget(null);
        setMentionQuery(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenAttach = async () => {
    setAttachOpen(true);
    try {
      const r = await imApi.listWorkspaceFiles();
      setWorkspaceFiles((r.items || []).filter((f: any) => !f.is_dir && f.type !== 'dir').slice(0, 40));
    } catch {
      setWorkspaceFiles([]);
    }
  };

  const handleSendFileRef = (file: any) => {
    setAttachOpen(false);
    const fpath = file.path || file.name;
    // 在数字员工 1v1 私聊中，直接作为附件发送并自动唤醒数字员工阅读分析；在群聊中挂载到输入框方便 @ 指定数字员工
    if (channel?.kind === 'bot_dm') {
      sendMessage(`📎 共享文件：\`${fpath}\`，请帮我阅读并分析要点。`, {
        msgType: 'file_ref',
        meta: { file_name: file.name || fpath, file_path: fpath, file_refs: [fpath], size: file.size || 0 },
        fileRefs: [fpath],
        invokeBots: true,
      });
    } else {
      setPendingFiles((prev) => (prev.some((x) => x.path === fpath) ? prev : [...prev, { path: fpath, name: file.name || fpath, size: file.size }]));
      inputRef.current?.focus();
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await imApi.submitReport({
        target_type: reportTarget.type,
        target_id: reportTarget.id,
        channel_id: channel?.id || '',
        reason: reportReason,
        detail: reportDetail.trim(),
      });
      setReportTarget(null);
      setReportDetail('');
      onToast('举报已提交至合规审核队列，感谢共同维护沟通安全');
    } catch (err: any) {
      onToast(err?.message || '提交举报失败', false);
    }
  };

  if (!channel) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-surface">
        <div className="w-14 h-14 rounded-2xl bg-brand-soft text-brand flex items-center justify-center mb-4">
          <Sparkles className="w-7 h-7" />
        </div>
        <h2 className="text-base font-bold text-ink">选择一个会话，或发起新的数字员工协作</h2>
        <p className="text-xs text-muted mt-1.5 max-w-sm">
          左侧可随时与同事 1v1 私聊、在群内 `@数字员工` 并行协作，或把任意消息一键「转为工作」进入唯一任务主账。
        </p>
      </div>
    );
  }

  const displayTitle = channel.display_name || channel.name;
  const extNotice = channel.external_notice && Object.keys(channel.external_notice).length > 0 ? channel.external_notice : null;
  const pinnedMsgs = messages.filter((m) => m.meta?.pinned && !m.recalled);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      {/* Header */}
      <header className="h-14 px-3 md:px-4 border-b border-line flex items-center justify-between gap-2 shrink-0 bg-surface">
        <div className="flex items-center gap-2 min-w-0">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              className="md:hidden p-1.5 rounded-xl text-muted hover:text-ink hover:bg-panel cursor-pointer shrink-0"
              aria-label="返回会话列表"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          {channel.kind === 'bot_dm' ? (
            <BotRoleAvatar handle={channel.peer_bot?.handle || 'argi'} name={displayTitle} color={channel.peer_bot?.avatar_color} size={32} rounded="xl" />
          ) : channel.kind === 'dm' ? (
            <UserAvatar name={displayTitle} avatarUrl={channel.peer_user?.avatar_url} avatarColor={channel.peer_user?.avatar_color} size={32} />
          ) : (
            <div className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Hash className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-sm font-bold text-ink truncate">{displayTitle}</h2>
              {channel.kind === 'group' && (
                <span className="text-[11px] text-muted shrink-0">({channel.member_count || 1})</span>
              )}
              {channel.muted && <BellOff className="w-3.5 h-3.5 text-muted shrink-0" />}
              {channel.source_object_type && channel.source_object_type !== 'dm_key' && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-brand-soft text-brand shrink-0">
                  社区联动
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted truncate">
              {channel.kind === 'bot_dm'
                ? `数字员工 1v1 协作 · 直接输入即可对话`
                : channel.kind === 'dm'
                  ? channel.peer_user?.argi_id || '1 对 1 私聊'
                  : channel.description || '支持 @数字员工 协同 · 任意消息一键转为工作'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {channel.kind === 'dm' && (
            <>
              <button
                type="button"
                disabled={startingCall}
                onClick={() => handleStartCall('audio')}
                className="p-2 rounded-xl border border-line text-muted hover:text-emerald-600 hover:border-emerald-500/40 hover:bg-emerald-500/10 transition cursor-pointer disabled:opacity-40"
                title="发起 1v1 实时语音通话（WebRTC）"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={startingCall}
                onClick={() => handleStartCall('video')}
                className="p-2 rounded-xl border border-line text-muted hover:text-brand hover:border-brand/40 hover:bg-brand-soft transition cursor-pointer disabled:opacity-40"
                title="发起 1v1 实时视频通话（WebRTC）"
              >
                <Video className="w-4 h-4" />
              </button>
            </>
          )}
          {extNotice && (
            <button
              type="button"
              onClick={() => setExtNoticeOpen((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border border-line bg-panel text-ink hover:border-brand cursor-pointer"
              title="外部通知群（仅轻触达入口，不搬运外部聊天记录）"
            >
              <ExternalLink className="w-3.5 h-3.5 text-brand" />
              <span>{extNotice.channel || '外部'}通知群</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              searchOpen ? 'bg-brand-soft border-brand/30 text-brand' : 'border-line text-muted hover:text-ink hover:bg-panel'
            }`}
            title="搜索本会话消息"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleRightDrawer('tasks')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-line bg-panel text-xs font-medium text-ink hover:border-brand hover:text-brand cursor-pointer"
            title="打开右侧任务看板"
          >
            <ClipboardList className="w-3.5 h-3.5 text-brand" />
            <span className="hidden md:inline">任务</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleRightDrawer('settings')}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              rightDrawerOpen ? 'bg-brand-soft border-brand/30 text-brand' : 'border-line text-muted hover:text-ink hover:bg-panel'
            }`}
            title="群设置、公告、成员与文件"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Banners: Emergency Silence / Announcement / External Notice / Greeting Limit / Search */}
      {(emergencyMuted || channel.status === 'muted') && (
        <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2 shrink-0">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{emergencyMuted ? '管理员已开启应急静默保护，当前暂不可发送新消息。' : '当前群聊已被管理员开启全员禁言保护。'}</span>
        </div>
      )}

      {channel.announcement && (
        <div className="px-4 py-2 bg-brand-soft/60 border-b border-brand/15 text-xs text-ink flex items-center gap-2 shrink-0">
          <Megaphone className="w-3.5 h-3.5 text-brand shrink-0" />
          <span className="font-semibold text-brand shrink-0">群公告</span>
          <span className="truncate">{channel.announcement}</span>
        </div>
      )}

      {pinnedMsgs.length > 0 && (
        <div className="px-4 py-1.5 bg-panel border-b border-line text-[11px] text-muted flex items-center gap-2 shrink-0">
          <Pin className="w-3 h-3 text-amber-500 shrink-0" />
          <span className="truncate">
            置顶消息（{pinnedMsgs[pinnedMsgs.length - 1].sender_name}）：{pinnedMsgs[pinnedMsgs.length - 1].content}
          </span>
        </div>
      )}

      {extNoticeOpen && extNotice && (
        <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-semibold text-ink">
              {extNotice.channel || '外部'}通知群：{extNotice.name || '轻触达入口'}
            </div>
            <div className="text-[11px] text-muted mt-0.5">
              {extNotice.how || extNotice.note || '仅用于活动/课程轻提醒触达；完整讨论与资料沉淀统一留在 Argi IM 主群，不搬运外部聊天记录。'}
            </div>
          </div>
          <button type="button" onClick={() => setExtNoticeOpen(false)} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {greeting?.restricted && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs flex items-center justify-between gap-2 shrink-0">
          <span className="text-amber-700 dark:text-amber-300">
            跨企业未加好友单聊：最多发送 3 条招呼消息（剩余 <b>{greeting.remaining ?? 0}/3</b> 条）
          </span>
          {greeting.peer_user_id && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await imApi.requestFriend({ target_type: 'user', target_id: greeting.peer_user_id, note: '希望加为好友继续沟通' });
                  onToast('好友申请已发送，对方确认后即可无限畅聊');
                } catch (err: any) {
                  onToast(err?.message || '发送好友申请失败', false);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-semibold cursor-pointer"
            >
              <UserPlus className="w-3 h-3" /> 申请加好友
            </button>
          )}
        </div>
      )}

      {searchOpen && (
        <div className="p-3 bg-panel border-b border-line space-y-2 shrink-0">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              value={searchKw}
              onChange={(e) => setSearchKw(e.target.value)}
              placeholder="输入关键词检索本会话历史消息..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:border-brand"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer">
              搜索
            </button>
          </form>
          {searchHits.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1">
              {searchHits.map((h) => {
                const snippet = String(h.content || '').trim() || (h.msg_type === 'file_ref' ? `📎 ${h.meta?.file_name || '文件'}` : '（系统/任务卡片消息）');
                return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(`im-msg-${h.id}`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg bg-surface border border-line hover:border-brand text-xs text-ink flex items-baseline gap-1.5 cursor-pointer"
                >
                  <span className="font-semibold text-brand shrink-0">{h.sender_name || '成员'}：</span>
                  <span className="text-ink truncate flex-1">{snippet}</span>
                </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Messages Stream */}
      <div
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el) return;
          isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
        }}
        className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4"
        style={{ overflowAnchor: 'auto' }}
      >
        {loadingChannel && messages.length === 0 && (
          <div className="py-12 text-center text-xs text-muted flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
            <span>正在加载会话记录…</span>
          </div>
        )}
        {messages.map((m) => {
          const isMe = m.sender_type === 'user' && m.sender_id === me.user_id;
          const isBot = m.sender_type === 'bot';
          const isSystem = m.sender_type === 'system';

          // 0b. Anti-loop relay fuse or call log system banner
          if (!m.recalled && (m.msg_type === 'relay_fuse' || m.msg_type === 'call_log')) {
            return (
              <div
                key={m._clientKey || m.id}
                id={`im-msg-${m.id}`}
                className={`max-w-lg mx-auto px-3.5 py-2 rounded-xl border text-xs text-center ${
                  m.msg_type === 'relay_fuse'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                }`}
              >
                {m.content}
              </div>
            );
          }

          // 0. In-stream Industry Pack Approval Card & Multi-Agent Team Delivery Card
          if (!m.recalled && m.msg_type === 'pack_approval' && m.meta?.deliverable_id) {
            const meta = m.meta || {};
            const st = String(meta.status || 'WAITING_APPROVAL');
            const isPending = st === 'WAITING_APPROVAL';
            const allows = (perm: string) => ['*', perm, perm.split('.')[0] + '.*'].some(x => me.permissions.includes(x));
            const canDecide = allows('approval.decide') && allows('task.read');
            return (
              <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className="max-w-xl mx-auto rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.05] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white">
                        行业包审批卡
                      </span>
                      {meta.is_demo_sample && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
                          体验样例
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-muted">v{meta.revision || 1}</span>
                      <span className={`text-[11px] font-semibold ${st === 'APPROVED' ? 'text-emerald-600' : st === 'REJECTED' ? 'text-red-500' : 'text-amber-600'}`}>
                        {st === 'APPROVED' ? '已批准交付' : st === 'REJECTED' ? '已驳回' : isPending ? '待审批' : '已失效'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-ink">{meta.title || '行业包交付物审批'}</h4>
                    <div className="text-[11px] text-muted font-mono">
                      SHA-256: {String(meta.payload_hash || '').slice(0, 16)}…
                    </div>
                  </div>
                  <a
                    href={`/workbench/?pack_demo=${encodeURIComponent(meta.pack_slug || 'ai-hardware')}&deliverable=${encodeURIComponent(meta.deliverable_id)}&revision=${encodeURIComponent(meta.revision || 1)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-medium text-ink hover:border-brand shrink-0"
                  >
                    查看完整稿件 <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-xs text-ink/90 whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {isPending && !canDecide ? <div className="text-xs text-muted">等待有审批权限的群成员处理</div> : isPending ? (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(decidingPackMsgId)}
                      onClick={() => handleDecidePackCard(m, 'reject')}
                      className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                    >
                      驳回修改
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(decidingPackMsgId)}
                      onClick={() => handleDecidePackCard(m, 'approve')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                    >
                      {decidingPackMsgId === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      批准并交付
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-muted border-t border-line/60 pt-2">
                    审批结论：{st === 'APPROVED' ? '已批准' : st === 'REJECTED' ? '已驳回' : '此版本已失效，请查看最新稿件'}
                    {meta.decided_by ? ` · 审批人：${meta.decided_by}` : ''}
                    {meta.note ? ` · ${meta.note}` : ''}
                  </div>
                )}
              </div>
            );
          }

          if (m.msg_type === 'team_delivery') {
            const members: string[] = Array.isArray(m.meta?.member_names) ? m.meta.member_names : [];
            return (
              <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className="max-w-2xl mx-auto rounded-2xl border border-purple-500/30 bg-purple-500/[0.05] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-semibold">数字员工团队协同交付</span>
                    {members.length > 0 && <span className="text-[11px] text-muted">参与专家：{members.join(' · ')}</span>}
                  </div>
                  <span className="text-[10px] text-muted font-mono">{m.meta?.team_run_id || ''}</span>
                </div>
                <div className="text-xs text-ink max-h-80 overflow-y-auto">
                  <MarkdownContent content={m.content || ''} />
                </div>
              </div>
            );
          }

          // 1. In-stream 4-Stage Task Card (「转为工作」)
          if (m.msg_type === 'task_card' && m.task_card) {
            const tc = m.task_card;
            const curIdx = stageIndex(tc.stage);
            return (
              <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className="max-w-xl mx-auto rounded-2xl border border-brand/25 bg-brand-soft/45 p-4 space-y-3 transition">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand text-white">
                        <ClipboardList className="w-3 h-3" /> 交办工作卡
                      </span>
                      <span className="text-[11px] font-mono text-muted">{tc.task_id}</span>
                      <span className="text-[11px] font-semibold text-brand">{tc.stage_label}</span>
                    </div>
                    <h4 className="text-sm font-bold text-ink mt-1.5">{tc.title}</h4>
                    <div className="text-[11px] text-muted mt-0.5">
                      发起人：{m.meta?.initiator || '成员'} · 承接数字员工：@{m.meta?.assignee_bot || 'argi'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {tc.stage === 'assigned' && (
                      <button
                        type="button"
                        disabled={runningTaskId === tc.task_id}
                        onClick={() => handleRunTaskCard(tc.task_id, m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {runningTaskId === tc.task_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        开始执行
                      </button>
                    )}
                    <a
                      href={`/workbench/?tab=tasks`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-medium text-ink hover:border-brand"
                    >
                      任务详情 <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {STAGE_STEPS.map((st, idx) => {
                    const done = idx < curIdx || (idx === 3 && tc.stage === 'delivered');
                    const active = idx === curIdx && tc.stage !== 'delivered';
                    return (
                      <div
                        key={st.id}
                        className={`px-2 py-1.5 rounded-xl text-center text-[11px] font-medium border ${
                          done
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                            : active
                              ? 'bg-brand text-white border-brand'
                              : 'bg-surface/70 border-line text-muted'
                        }`}
                      >
                        {idx + 1}. {st.label}
                      </div>
                    );
                  })}
                </div>
                {tc.stage === 'waiting_approval' && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
                    <span className="truncate">需人工安全确认：{tc.confirmation_title || '高危操作待审批'}</span>
                    <a href="/workbench/?tab=tasks" className="font-semibold underline shrink-0">去确认 →</a>
                  </div>
                )}
              </div>
            );
          }

          // 2. Task Delivery Card (「工作已交付」)
          if (m.msg_type === 'task_delivery') {
            return (
              <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className="max-w-xl mx-auto rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" /> 工作交付回执
                  </span>
                  <a href="/workbench/?tab=tasks" className="text-[11px] text-brand hover:underline inline-flex items-center gap-0.5">
                    查看完整产物 <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-xs text-ink">
                  <MarkdownContent content={m.content} />
                </div>
              </div>
            );
          }

          // 3. System Notice
          if (isSystem) {
            return (
              <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className="flex justify-center">
                <div className="px-3.5 py-1.5 rounded-full bg-panel border border-line text-[11px] text-muted max-w-xl text-center">
                  {m.content}
                </div>
              </div>
            );
          }

          // 4. Regular User / Digital Employee Message
          return (
            <div key={m._clientKey || m.id} id={`im-msg-${m.id}`} className={`group flex gap-3 ${isMe ? 'flex-row-reverse' : ''} transition rounded-2xl`}>
              {isBot ? (
                <BotRoleAvatar handle={m.meta?.bot_handle || m.sender_name} name={m.sender_name} color={m.sender_avatar} size={34} rounded="xl" />
              ) : (
                <UserAvatar name={m.sender_name} avatarColor={m.sender_avatar} size={34} />
              )}
              <div className={`max-w-[78%] min-w-0 flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-2 mb-1 text-[11px] text-muted">
                  <span className="font-semibold text-ink">{m.sender_name}</span>
                  {isBot && <span className="px-1.5 py-0.2 rounded bg-brand-soft text-brand text-[10px]">数字员工</span>}
                  {m.forwarded_from_id && <span className="text-[10px] text-muted">转发自 {m.meta?.forwarded_from_sender || '会话'}</span>}
                  {m.moderation_status === 'masked' && <span className="text-[10px] text-amber-600">已合规脱敏</span>}
                  <span>{String(m.created_at || '').slice(11, 16)}</span>
                </div>

                {m.reply_preview && !m.recalled && (
                  <div className="mb-1 px-2.5 py-1 rounded-lg bg-panel border-l-2 border-brand text-[11px] text-muted max-w-full truncate">
                    回复 {m.reply_preview.sender_name}：{m.reply_preview.content}
                  </div>
                )}

                <div
                  className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                    m.recalled
                      ? 'bg-panel border border-line text-muted italic text-xs'
                      : isMe
                        ? 'bg-user-bubble text-user-bubble-ink border border-user-bubble-line'
                        : 'bg-panel border border-line text-ink'
                  }`}
                >
                  {m.recalled ? (
                    '该消息已撤回'
                  ) : m.msg_type === 'file_ref' ? (
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-brand shrink-0" />
                      <span>{m.meta?.file_name || m.content}</span>
                    </div>
                  ) : isMe ? (
                    <div className="whitespace-pre-wrap">{m.content}</div>
                  ) : (
                    <MarkdownContent content={m.content} />
                  )}
                </div>

                {/* Send status / Retry */}
                {m._sendStatus === 'sending' && (
                  <span className="text-[10px] text-muted mt-1 inline-flex items-center gap-1">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" /> 发送中...
                  </span>
                )}
                {m._sendStatus === 'failed' && (
                  <button
                    type="button"
                    onClick={() => sendMessage(m.content, { retryKey: m.id })}
                    className="text-[10px] text-red-500 mt-1 inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> 发送失败 · 点击重试
                  </button>
                )}

                {/* Hover Action Bar */}
                {!m.recalled && !m._sendStatus && (
                  <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition mt-1 flex flex-wrap items-center gap-1 text-[11px] text-muted">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(String(m.content || '')).catch(() => {});
                        setCopiedId(m.id);
                        window.setTimeout(() => setCopiedId((cur) => (cur === m.id ? '' : cur)), 1500);
                      }}
                      className="px-1.5 py-0.5 rounded hover:bg-panel hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === m.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      {copiedId === m.id ? '已复制' : '复制'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(m);
                        inputRef.current?.focus();
                      }}
                      className="px-1.5 py-0.5 rounded hover:bg-panel hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Reply className="w-3 h-3" /> 引用
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPromote(m)}
                      className="px-1.5 py-0.5 rounded hover:bg-brand-soft hover:text-brand font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ClipboardList className="w-3 h-3" /> 转为工作
                    </button>
                    <button
                      type="button"
                      onClick={() => setForwardMsg(m)}
                      className="px-1.5 py-0.5 rounded hover:bg-panel hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Forward className="w-3 h-3" /> 转发
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await imApi.pinMessage(m.id, !m.meta?.pinned);
                        await loadMessages(channel.id, true);
                        onToast(m.meta?.pinned ? '已取消置顶' : '已置顶该消息');
                      }}
                      className="px-1.5 py-0.5 rounded hover:bg-panel hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pin className="w-3 h-3" /> {m.meta?.pinned ? '取消置顶' : '置顶'}
                    </button>
                    {isMe && (
                      <button
                        type="button"
                        onClick={async () => {
                          await imApi.recallMessage(m.id);
                          await loadMessages(channel.id, true);
                          onToast('已撤回消息（合规审计保留记录）');
                        }}
                        className="px-1.5 py-0.5 rounded hover:bg-panel hover:text-amber-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> 撤回
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReportTarget({ type: 'message', id: m.id, preview: m.content.slice(0, 80) })}
                      className="px-1.5 py-0.5 rounded hover:bg-red-500/10 hover:text-red-500 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3 h-3" /> 举报
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Live 60fps Streaming Digital Employee Bubbles */}
        {liveBots.map((lb) => (
          <div key={lb.tempId} className="flex gap-3">
            <BotRoleAvatar handle={lb.handle} name={lb.name} color={lb.avatarColor} size={34} rounded="xl" />
            <div className="max-w-[78%] min-w-0">
              <div className="flex items-center gap-2 mb-1 text-[11px] text-muted">
                <span className="font-semibold text-ink">{lb.name}</span>
                <span className="px-1.5 py-0.2 rounded bg-brand-soft text-brand text-[10px]">正在协同回复…</span>
              </div>
              <div className="px-3.5 py-2.5 rounded-2xl bg-panel border border-brand/30 text-sm text-ink">
                {lb.content ? (
                  <MarkdownContent content={lb.content} streaming />
                ) : (
                  <span className="text-xs text-muted">
                    正在思考并检索知识库
                    <span className="argi-stream-caret" />
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Composer */}
      <div
        className={`p-3 md:p-4 border-t border-line bg-surface shrink-0 space-y-2 transition ${draggingFile ? 'ring-2 ring-brand/50 bg-brand-soft/20' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!draggingFile) setDraggingFile(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDraggingFile(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingFile(false);
          const dropped = Array.from(e.dataTransfer.files || []);
          if (dropped.length) void uploadLocalFiles(dropped);
        }}
      >
        <input
          ref={fileUploadRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.txt,.md,.csv,.tsv,.json,.yaml,.yml,.png,.jpg,.jpeg,.webp,.gif,.py,.ts,.tsx,.js,.html,.css,.sql,.log"
          className="hidden"
          onChange={(e) => {
            const chosen = Array.from(e.target.files || []);
            e.target.value = '';
            if (chosen.length) void uploadLocalFiles(chosen);
          }}
        />
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {pendingFiles.map((pf) => (
              <span
                key={pf.path}
                title={pf.note || pf.path}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-soft border border-brand/25 text-xs text-brand font-medium"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[180px] truncate">{pf.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingFiles((prev) => prev.filter((x) => x.path !== pf.path))}
                  className="hover:opacity-70 cursor-pointer"
                  title="移除附件"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        {replyTo && (
          <div className="px-3 py-1.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-2 text-xs text-muted">
            <span className="truncate">
              正在引用 <b className="text-ink">{replyTo.sender_name}</b>：{replyTo.content}
            </span>
            <button type="button" onClick={() => setReplyTo(null)} className="hover:text-ink cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {channel.kind === 'group' && (channelBots.length > 0 ? channelBots : bots).filter((b) => !(b.scope === 'personal' && b.visibility === 'private')).length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] text-muted shrink-0">唤醒数字员工：</span>
            {(channelBots.length > 0 ? channelBots : bots)
              .filter((b) => !(b.scope === 'personal' && b.visibility === 'private'))
              .slice(0, 6)
              .map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  const tok = `@${b.handle} `;
                  setDraft((prev) => (prev.includes(`@${b.handle}`) ? prev : prev ? `${prev.trimEnd()} ${tok}` : tok));
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-panel border border-line text-ink hover:border-brand hover:text-brand shrink-0 cursor-pointer"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: b.avatar_color || '#7C3AED' }} />
                @{b.handle}
              </button>
            ))}
          </div>
        )}

        <div className="relative">
          {mentionQuery !== null && channel.kind === 'group' && (() => {
            const avail = (channelBots.length > 0 ? channelBots : bots).filter(
              (b) =>
                !(b.scope === 'personal' && b.visibility === 'private') &&
                (!mentionQuery || b.handle.toLowerCase().includes(mentionQuery.toLowerCase()) || (b.name || '').toLowerCase().includes(mentionQuery.toLowerCase())),
            );
            if (!avail.length) return null;
            return (
              <div className="absolute bottom-full left-0 right-0 mb-1.5 rounded-2xl bg-surface border border-line shadow-xl p-1.5 z-30 max-h-48 overflow-y-auto space-y-0.5">
                {avail.slice(0, 6).map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      setDraft((prev) => prev.replace(/@[^\s@]*$/, `@${b.handle} `));
                      setMentionQuery(null);
                      inputRef.current?.focus();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left cursor-pointer ${
                      idx === mentionIdx ? 'bg-brand-soft text-brand font-semibold' : 'text-ink hover:bg-panel'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={22} />
                      <span className="truncate">{b.name}</span>
                      <span className="font-mono text-[11px] text-brand">@{b.handle}</span>
                    </span>
                    <span className="text-[10px] text-muted shrink-0">{b.role_title || '数字员工'}</span>
                  </button>
                ))}
              </div>
            );
          })()}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-end gap-2 bg-panel border border-line rounded-2xl p-2 focus-within:border-brand"
        >
          <button
            type="button"
            disabled={uploadingFile}
            onClick={handleOpenAttach}
            className="p-2 rounded-xl text-muted hover:text-brand hover:bg-surface transition cursor-pointer shrink-0 disabled:opacity-50"
            title="上传本地文件 / 图片，或引用工作区文件（支持 PDF / Word / Excel / PPT / 截图粘贴）"
          >
            {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin text-brand" /> : <Paperclip className="w-4 h-4" />}
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            disabled={sending}
            onPaste={(e) => {
              const pasted: File[] = [];
              for (const item of Array.from(e.clipboardData?.items || [])) {
                if (item.kind === 'file') {
                  const f = item.getAsFile();
                  if (f) pasted.push(f);
                }
              }
              if (pasted.length) {
                e.preventDefault();
                void uploadLocalFiles(pasted);
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              setDraft(v);
              const m = v.match(/(?:^|\s)@([^\s@]*)$/);
              if (m && channel.kind === 'group') {
                setMentionQuery(m[1]);
                setMentionIdx(0);
              } else {
                setMentionQuery(null);
              }
            }}
            onKeyDown={(e) => {
              if (mentionQuery !== null && channel.kind === 'group') {
                const avail = (channelBots.length > 0 ? channelBots : bots).filter(
                  (b) =>
                    !(b.scope === 'personal' && b.visibility === 'private') &&
                    (!mentionQuery || b.handle.toLowerCase().includes(mentionQuery.toLowerCase()) || (b.name || '').toLowerCase().includes(mentionQuery.toLowerCase())),
                );
                if (avail.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMentionIdx((i) => (i + 1) % avail.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setMentionIdx((i) => (i - 1 + avail.length) % avail.length);
                    return;
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    const picked = avail[mentionIdx] || avail[0];
                    setDraft((prev) => prev.replace(/@[^\s@]*$/, `@${picked.handle} `));
                    setMentionQuery(null);
                    return;
                  }
                }
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              channel.kind === 'bot_dm'
                ? `直接向数字员工「${displayTitle}」发送指令（Enter 发送，Shift+Enter 换行）`
                : '输入消息，输入 @数字员工 即可并行协作（Enter 发送，Shift+Enter 换行）'
            }
            className="flex-1 bg-transparent resize-none text-sm text-ink placeholder:text-muted focus:outline-none py-1.5 max-h-32 min-w-0"
          />
          <button
            type="submit"
            disabled={(!draft.trim() && pendingFiles.length === 0) || sending}
            className="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            发送
          </button>
        </form>
        </div>
      </div>

      {/* Modal: 转为工作 */}
      {promoteMsg && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleConfirmPromote} className="w-full max-w-md rounded-2xl bg-surface border border-line shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-brand" /> 转为工作（写入唯一任务主账）
              </h3>
              <button type="button" onClick={() => setPromoteMsg(null)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-muted">
              将在聊天流中生成四阶段任务卡（已交办 → 执行中 → 待你确认 → 已交付），过程进度仅在卡片内更新不刷屏，交付后回流结果卡。
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">工作标题 *</label>
                <input
                  required
                  value={promoteTitle}
                  onChange={(e) => setPromoteTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">承接数字员工</label>
                <select
                  value={promoteBot}
                  onChange={(e) => setPromoteBot(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
                >
                  {bots.map((b) => (
                    <option key={b.id} value={b.handle}>@{b.handle} ({b.name})</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoteRunNow}
                  onChange={(e) => setPromoteRunNow(e.target.checked)}
                  className="accent-[var(--brand-purple)]"
                />
                创建后立即启动执行（后台完成后自动回流交付卡）
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPromoteMsg(null)} className="px-3.5 py-1.5 rounded-xl border border-line text-xs text-muted cursor-pointer">
                取消
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer">
                确认转为工作
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: 转发消息 */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-surface border border-line shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">转发消息到其他会话</h3>
              <button type="button" onClick={() => setForwardMsg(null)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-panel border border-line text-xs text-muted line-clamp-2">{forwardMsg.content}</div>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {channels.filter((c) => c.id !== channel.id).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    try {
                      await imApi.forwardMessage(forwardMsg.id, c.id);
                      setForwardMsg(null);
                      onToast(`已转发至「${c.display_name || c.name}」`);
                    } catch (err: any) {
                      onToast(err?.message || '转发失败', false);
                    }
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl bg-panel border border-line hover:border-brand text-xs text-ink cursor-pointer"
                >
                  {c.display_name || c.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: 上传本地文件或引用工作区文件 */}
      {attachOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-line shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">上传文件或引用工作区文档</h3>
              <button type="button" onClick={() => setAttachOpen(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              disabled={uploadingFile}
              onClick={() => fileUploadRef.current?.click()}
              className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-brand/40 bg-brand-soft/40 hover:bg-brand-soft text-brand text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
              <span>{uploadingFile ? '正在上传并解析文件…' : '选择本地文件 / 图片上传（支持 PDF、Word、Excel、PPT、截图）'}</span>
            </button>
            <div className="text-[11px] text-muted pt-1">或快速挂载已有工作区文件（数字员工可直接读取内容）：</div>
            {workspaceFiles.length === 0 ? (
              <div className="py-5 text-center text-xs text-muted">
                工作区暂无历史文件，点击上方按钮即可直接上传本地文件。
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {workspaceFiles.map((f) => (
                  <button
                    key={f.path || f.name}
                    type="button"
                    onClick={() => handleSendFileRef(f)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-panel border border-line hover:border-brand text-xs text-ink cursor-pointer"
                  >
                    <span className="truncate flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-brand shrink-0" />
                      {f.path || f.name}
                    </span>
                    <span className="text-[10px] text-brand shrink-0">{channel?.kind === 'bot_dm' ? '发给TA分析' : '挂载'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: 举报违规 */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReport} className="w-full max-w-md rounded-2xl bg-surface border border-line shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-500" /> 提交合规举报
              </h3>
              <button type="button" onClick={() => setReportTarget(null)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-panel border border-line text-xs text-muted truncate">
              举报内容快照：{reportTarget.preview}
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">举报原因</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
              >
                <option value="违法违规或敏感信息">违法违规或敏感信息</option>
                <option value="欺诈/钓鱼/垃圾广告">欺诈/钓鱼/垃圾广告</option>
                <option value="骚扰或恶意刷屏">骚扰或恶意刷屏</option>
                <option value="数字员工越权或不当输出">数字员工越权或不当输出</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">补充说明（选填）</label>
              <textarea
                rows={3}
                value={reportDetail}
                onChange={(e) => setReportDetail(e.target.value)}
                placeholder="描述具体违规情形，管理员将结合消息快照及时处置..."
                className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setReportTarget(null)} className="px-3.5 py-1.5 rounded-xl border border-line text-xs text-muted cursor-pointer">
                取消
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer">
                提交举报
              </button>
            </div>
          </form>
        </div>
      )}
      {activeCall && (
        <ImCallModal
          me={me}
          call={activeCall}
          iceServers={callIceServers}
          onClose={() => {
            setActiveCall(null);
            onChannelUpdated().catch(() => {});
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
};
