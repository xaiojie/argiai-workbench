import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bot,
  Check,
  ClipboardList,
  FileText,
  Loader2,
  MessagesSquare,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  RefreshCw,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { MarkdownContent } from '../MarkdownContent';
import { IndustryToolbar } from './IndustryLayout';
import {
  contextIm,
  type ContextImGroupResponse,
  type ContextImMessage,
  type ContextLiveSummary,
  type ContextQuickPrompt,
} from './api';
import { errorMessage } from './ui';

interface IndustryImDrawerProps {
  contextType: 'pack_demo' | 'pack_instance' | 'project';
  contextId: string;
  workspaceId?: string;
  scopeId?: string;
  title?: string;
  defaultOpen?: boolean;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  onWorkspaceMutated?: () => void;
  onOpenTask?: (taskId: string) => void;
  showRailWhenClosed?: boolean;
}

const STORAGE_KEY = 'argiai_industry_im_drawer_open';

export const IndustryImDrawer: React.FC<IndustryImDrawerProps> = ({
  contextType,
  contextId,
  workspaceId = 'default',
  scopeId = '',
  title = '',
  defaultOpen,
  externalOpen,
  onExternalOpenChange,
  onWorkspaceMutated,
  onOpenTask,
  showRailWhenClosed = true,
}) => {
  const { imToggle } = useContext(IndustryToolbar);
  const [internalOpen, setInternalOpen] = useState<boolean>(() => {
    if (typeof defaultOpen === 'boolean') return defaultOpen;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      /* ignore */
    }
    return false;
  });

  const open = typeof externalOpen === 'boolean' ? externalOpen : internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (typeof externalOpen !== 'boolean') {
        setInternalOpen(next);
        try {
          window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
        } catch {
          /* ignore */
        }
      }
      onExternalOpenChange?.(next);
    },
    [externalOpen, onExternalOpenChange],
  );

  const [channel, setChannel] = useState<ContextImGroupResponse['channel'] | null>(null);
  const [messages, setMessages] = useState<ContextImMessage[]>([]);
  const [summary, setSummary] = useState<ContextLiveSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [decidingId, setDecidingId] = useState('');
  const [syncingApprovals, setSyncingApprovals] = useState(false);
  const [draft, setDraft] = useState('');
  const [autoReply, setAutoReply] = useState(true);
  const [error, setError] = useState('');
  const [pendingFiles, setPendingFiles] = useState<Array<{ path: string; name: string; note?: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [members, setMembers] = useState<Array<{ member_type: string; member_id: string; name: string; role?: string; role_title?: string }>>([]);
  const [orgUsers, setOrgUsers] = useState<Array<{ id: string; username: string; display_name: string; department?: string; job_title?: string }>>([]);
  const [orgBots, setOrgBots] = useState<Array<{ id: string; handle: string; name: string; role_title?: string }>>([]);
  const [invitingId, setInvitingId] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const fastPollUntilRef = useRef(0);

  const loadGroup = useCallback(
    async (silent = false) => {
      if (!contextId) return;
      const seq = ++seqRef.current;
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const res = await contextIm.ensureGroup({
          context_type: contextType,
          context_id: contextId,
          workspace_id: workspaceId,
          scope_id: scopeId,
          title,
        });
        if (seq !== seqRef.current) return;
        setChannel(res.channel);
        setMessages(res.messages || []);
        setSummary(res.live_summary || null);
        setError('');
      } catch (e) {
        if (seq !== seqRef.current) return;
        if (!silent) setError(errorMessage(e));
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    },
    [contextType, contextId, workspaceId, scopeId, title],
  );

  useEffect(() => {
    void loadGroup(false);
  }, [loadGroup]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !sending && !decidingId) void loadGroup(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [open, sending, decidingId, loadGroup]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, messages.length]);

  const uploadLocalFiles = async (files: File[]) => {
    const picked = files.filter(Boolean).slice(0, 5);
    if (!picked.length) return;
    setUploading(true);
    setError('');
    try {
      const added: Array<{ path: string; name: string; note?: string }> = [];
      for (const f of picked) {
        const res = await api.uploadFile(f, contextId === 'engineering' ? 'engineering_drawings' : 'uploads');
        added.push({ path: res.file.path, name: res.file.name || f.name, note: res.preview?.meta_note });
      }
      setPendingFiles((prev) => {
        const map = new Map(prev.map((x) => [x.path, x]));
        for (const a of added) map.set(a.path, a);
        return Array.from(map.values());
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const loadMembersPopover = async (cid: string) => {
    try {
      const [mRes, cRes] = await Promise.all([
        contextIm.listMembers(cid),
        contextIm.orgContacts().catch(() => ({ tenant_name: '', users: [], bots: [] })),
      ]);
      setMembers(mRes.items || []);
      setOrgUsers(cRes.users || []);
      setOrgBots(cRes.bots || []);
    } catch {
      /* ignore */
    }
  };

  const handleInviteMember = async (kind: 'user' | 'bot', id: string) => {
    if (!channel?.id || invitingId) return;
    setInvitingId(id);
    setError('');
    try {
      await contextIm.addMembers(channel.id, kind === 'user' ? { user_ids: [id] } : { bot_ids: [id] });
      await loadMembersPopover(channel.id);
      await loadGroup(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setInvitingId('');
    }
  };

  const sendText = async (
    text: string,
    mode: 'auto' | 'report' | 'alerts' | 'create_task' | 'chat_only' = 'auto',
    overrideFileRefs?: string[],
  ) => {
    const clean = text.trim();
    const refs = overrideFileRefs ?? pendingFiles.map((f) => f.path);
    if ((!clean && refs.length === 0) || sending) return;
    let activeChannelId = channel?.id || '';
    if (!activeChannelId) {
      try {
        const ensured = await contextIm.ensureGroup({
          context_type: contextType,
          context_id: contextId,
          workspace_id: workspaceId,
          scope_id: scopeId,
          title,
        });
        setChannel(ensured.channel);
        activeChannelId = ensured.channel.id;
      } catch (e) {
        setError(errorMessage(e));
        return;
      }
    }
    setSending(true);
    setError('');
    try {
      const res = await contextIm.dispatch({
        channel_id: activeChannelId,
        context_type: contextType,
        context_id: contextId,
        scope_id: scopeId,
        content: clean,
        auto_reply: autoReply,
        action_mode: mode,
        file_refs: refs,
      });
      setMessages(res.messages || []);
      setSummary(res.live_summary || null);
      if (mode === 'auto' || mode === 'chat_only') {
        setDraft('');
        if (!overrideFileRefs) setPendingFiles([]);
      }
      if (res.created_task) {
        fastPollUntilRef.current = Date.now() + 25000;
        onWorkspaceMutated?.();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    const onExternalSend = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string; fileRefs?: string[] }>).detail;
      if (!detail) return;
      setOpen(true);
      void sendText(detail.text || '', 'auto', detail.fileRefs || []);
    };
    window.addEventListener('argi:industry-im-send', onExternalSend);
    return () => window.removeEventListener('argi:industry-im-send', onExternalSend);
  });

  const handleQuickPrompt = (qp: ContextQuickPrompt) => {
    if (!open) setOpen(true);
    void sendText(qp.text, qp.mode);
  };

  const handleSyncApprovals = async () => {
    if (!channel?.id || contextType !== 'pack_demo' || syncingApprovals) return;
    setSyncingApprovals(true);
    setError('');
    try {
      const res = await contextIm.syncApprovals({
        channel_id: channel.id,
        pack_slug: contextId,
      });
      setMessages(res.messages || []);
      onWorkspaceMutated?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSyncingApprovals(false);
    }
  };

  const handleApprovalDecide = async (
    msg: ContextImMessage,
    decision: 'approve' | 'reject',
  ) => {
    const meta = msg.meta || {};
    if (!channel?.id || !meta.deliverable_id || !meta.payload_hash || decidingId) return;
    setDecidingId(msg.id);
    setError('');
    try {
      await contextIm.decideApproval({
        pack_slug: meta.pack_slug || contextId,
        deliverable_id: meta.deliverable_id,
        decision,
        payload_hash: meta.payload_hash,
        channel_id: channel.id,
        message_id: msg.id,
        note: decision === 'approve' ? '在项目协作群抽屉内批准' : '在项目协作群抽屉内驳回修改',
      });
      await loadGroup(true);
      onWorkspaceMutated?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDecidingId('');
    }
  };

  const pendingCount = summary?.pending_approvals || 0;
  const imHref = channel?.id ? `/im/?channel=${encodeURIComponent(channel.id)}` : '/im/';

  const toggleButton = (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      aria-label={open ? '收起项目协作群' : '展开项目协作群'}
      title={open ? '收起项目协作群' : '展开右侧项目关联 IM 群'}
      className={
        'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition whitespace-nowrap ' +
        (open
          ? 'border-brand/40 bg-brand-soft text-brand'
          : 'border-line bg-surface text-ink hover:bg-subtle')
      }
    >
      <MessagesSquare size={14} className="shrink-0" />
      <span className="hidden sm:inline">项目群</span>
      {pendingCount > 0 && (
        <span className="px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold tabular-nums">
          {pendingCount}
        </span>
      )}
      {open ? <PanelRightClose size={13} className="text-muted shrink-0" /> : <PanelRightOpen size={13} className="text-muted shrink-0" />}
    </button>
  );

  const panelBody = (
    <aside
      aria-label="项目关联协作群"
      className="flex flex-col h-full w-full bg-surface border-l border-line min-h-0"
    >
      {/* 头部 */}
      <div className="px-3.5 py-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <MessagesSquare size={15} className="text-brand shrink-0" />
            <h2 className="text-[13px] font-semibold text-ink truncate">
              {channel?.name || title || '项目协作群'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">{summary?.label || '机器人监听中 · 实时连库'}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !membersOpen;
              setMembersOpen(next);
              if (next && channel?.id) void loadMembersPopover(channel.id);
            }}
            title="群成员与拉管理团队进群"
            className={`p-1.5 rounded-md cursor-pointer ${membersOpen ? 'text-brand bg-brand-soft' : 'text-muted hover:text-ink hover:bg-subtle'}`}
          >
            <UserPlus size={14} />
          </button>
          <button
            type="button"
            onClick={() => void loadGroup(false)}
            disabled={loading}
            title="刷新群消息与连库状态"
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <a
            href={imHref}
            target="_blank"
            rel="noreferrer"
            title="在 Argi IM 独立端打开本群"
            className="p-1.5 rounded-md text-muted hover:text-brand hover:bg-subtle"
          >
            <ArrowUpRight size={14} />
          </a>
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="收起项目协作群"
            aria-label="收起项目协作群"
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <PanelRightClose size={15} />
          </button>
        </div>
      </div>

      {/* 群成员管理 / 拉管理团队进群 */}
      {membersOpen && (
        <div className="px-3.5 py-2.5 border-b border-line bg-panel space-y-2 shrink-0 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink inline-flex items-center gap-1">
              <Users size={12} className="text-brand" /> 群成员 ({members.length}) · 结果全员可见
            </span>
            <button type="button" onClick={() => setMembersOpen(false)} className="text-muted hover:text-ink cursor-pointer">
              <X size={13} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {members.map((mb) => (
              <span key={`${mb.member_type}:${mb.member_id}`} className="px-2 py-0.5 rounded-full bg-surface border border-line text-ink">
                {mb.member_type === 'bot' ? '🤖 ' : '👤 '}{mb.name}
              </span>
            ))}
          </div>
          {orgUsers.filter((u) => !members.some((m) => m.member_type === 'user' && m.member_id === u.id)).length > 0 && (
            <div className="pt-1 border-t border-line/60 space-y-1">
              <div className="text-[10px] text-muted">点击拉入本群（管理团队 / 同事）：</div>
              <div className="flex flex-wrap gap-1">
                {orgUsers
                  .filter((u) => !members.some((m) => m.member_type === 'user' && m.member_id === u.id))
                  .slice(0, 8)
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      disabled={invitingId === u.id}
                      onClick={() => void handleInviteMember('user', u.id)}
                      className="px-2 py-0.5 rounded-md border border-brand/30 bg-brand-soft/60 text-brand hover:bg-brand hover:text-white transition cursor-pointer"
                    >
                      + {u.display_name || u.username}{u.job_title ? ` (${u.job_title})` : ''}
                    </button>
                  ))}
              </div>
            </div>
          )}
          {orgBots.filter((b) => !members.some((m) => m.member_type === 'bot' && m.member_id === b.id)).length > 0 && (
            <div className="pt-1 border-t border-line/60 space-y-1">
              <div className="text-[10px] text-muted">可增配数字员工：</div>
              <div className="flex flex-wrap gap-1">
                {orgBots
                  .filter((b) => !members.some((m) => m.member_type === 'bot' && m.member_id === b.id))
                  .slice(0, 6)
                  .map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={invitingId === b.id}
                      onClick={() => void handleInviteMember('bot', b.id)}
                      className="px-2 py-0.5 rounded-md border border-line bg-surface text-ink hover:border-brand/40 hover:text-brand transition cursor-pointer"
                    >
                      + @{b.handle} {b.name}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 实时连库状态条 + 快捷指令 */}
      {summary && (
        <div className="px-3.5 py-2.5 border-b border-line bg-panel/70 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2.5 flex-wrap text-muted">
              {summary.metrics.map((m) => (
                <span key={m.k} className="inline-flex items-center gap-1">
                  <span>{m.k}</span>
                  <strong className="text-ink font-semibold tabular-nums">{m.v}</strong>
                </span>
              ))}
            </div>
            {contextType === 'pack_demo' && pendingCount > 0 && (
              <button
                type="button"
                disabled={syncingApprovals}
                onClick={handleSyncApprovals}
                className="text-[11px] font-medium text-brand hover:underline cursor-pointer shrink-0"
              >
                {syncingApprovals ? '同步中…' : '推送待审卡'}
              </button>
            )}
          </div>
          {summary.quick_prompts?.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {summary.quick_prompts.map((qp) => (
                <button
                  key={qp.id}
                  type="button"
                  disabled={sending}
                  onClick={() => handleQuickPrompt(qp)}
                  className="px-2 py-1 rounded-md border border-line bg-surface text-[11px] text-ink hover:border-brand/40 hover:text-brand cursor-pointer transition"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 消息流 */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 min-h-0">
        {error && (
          <div className="p-2.5 rounded-lg border border-red-500/25 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
            <span className="break-words">{error}</span>
            <button type="button" onClick={() => setError('')} className="cursor-pointer shrink-0">
              <X size={13} />
            </button>
          </div>
        )}

        {loading && messages.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted">
            <Loader2 size={14} className="animate-spin" /> 正在连接项目协作群…
          </div>
        ) : messages.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted space-y-1.5">
            <Bot size={20} className="mx-auto text-muted" />
            <p>暂无消息，点击上方「状态报表」或直接发指令即可实时查数与派单。</p>
          </div>
        ) : (
          messages.map((m) => {
            if (m.recalled) {
              return (
                <div key={m.id} className="text-center text-[11px] text-muted py-1">
                  {m.sender_name} 撤回了一条消息
                </div>
              );
            }
            const isBot = m.sender_type === 'bot';
            const meta = m.meta || {};
            const isPackApproval = m.msg_type === 'pack_approval' || meta.card_type === 'pack_approval';
            const isTaskCard = meta.card_type === 'task_card';
            const cardStatus = String(meta.status || '');
            const pendingCard = isPackApproval && (!cardStatus || cardStatus === 'WAITING_APPROVAL');

            return (
              <div key={m.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                  <span className="flex items-center gap-1.5 font-medium text-ink/85 truncate">
                    {isBot && <Bot size={12} className="text-brand shrink-0" />}
                    {m.sender_name}
                  </span>
                  <span className="text-[10px] tabular-nums shrink-0">
                    {(m.created_at || '').slice(11, 16)}
                  </span>
                </div>

                <div
                  className={
                    'rounded-lg border px-3 py-2.5 text-xs leading-relaxed ' +
                    (isBot
                      ? 'bg-panel border-line text-ink'
                      : 'bg-subtle/70 border-line text-ink')
                  }
                >
                  <div className="prose-xs max-w-none overflow-x-auto [&_table]:w-full [&_table]:text-[11px] [&_th]:text-left [&_th]:py-1 [&_th]:px-1.5 [&_td]:py-1 [&_td]:px-1.5">
                    <MarkdownContent content={m.content || ''} />
                  </div>

                  {Array.isArray(meta.file_refs) && meta.file_refs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {meta.file_refs.map((fp: string) => (
                        <span
                          key={fp}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-line text-[10px] text-muted"
                        >
                          <FileText size={10} className="text-brand shrink-0" />
                          <span className="truncate max-w-[180px]">{fp.split('/').pop()}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {isTaskCard && meta.task_id && (
                    <div className="mt-2 pt-2 border-t border-line flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-muted">
                        <ClipboardList size={12} className="text-brand" />
                        后台任务 <code className="text-ink">{meta.task_id}</code> · {meta.live_status || meta.status || 'queued'}
                      </span>
                      {onOpenTask && (
                        <button
                          type="button"
                          onClick={() => onOpenTask(meta.task_id)}
                          className="text-brand font-medium hover:underline cursor-pointer"
                        >
                          查看进度
                        </button>
                      )}
                    </div>
                  )}

                  {isPackApproval && (
                    <div className="mt-2.5 pt-2.5 border-t border-line space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-muted">
                          <ShieldCheck size={12} className="text-brand" />
                          审批单 v{meta.revision || 1}
                        </span>
                        <span
                          className={
                            'px-1.5 py-0.5 rounded text-[10px] font-medium ' +
                            (cardStatus === 'APPROVED'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : cardStatus === 'REJECTED' || cardStatus === 'INVALIDATED'
                                ? 'bg-red-500/12 text-red-600 dark:text-red-400'
                                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300')
                          }
                        >
                          {cardStatus === 'APPROVED'
                            ? '已批准交付'
                            : cardStatus === 'REJECTED'
                              ? '已驳回'
                              : cardStatus === 'INVALIDATED'
                                ? '已失效'
                                : '待你审批'}
                        </span>
                      </div>
                      {pendingCard && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={decidingId === m.id}
                            onClick={() => void handleApprovalDecide(m, 'approve')}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-accent text-surface text-[11px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <Check size={12} /> 批准交付
                          </button>
                          <button
                            type="button"
                            disabled={decidingId === m.id}
                            onClick={() => void handleApprovalDecide(m, 'reject')}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-line bg-surface text-ink text-[11px] font-medium hover:bg-subtle cursor-pointer disabled:opacity-50"
                          >
                            <XCircle size={12} /> 驳回
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* 输入区（支持真 AI 对话、上传图纸/清单/图片与粘贴截图） */}
      <form
        className="p-3 border-t border-line bg-surface space-y-2 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          void sendText(draft, autoReply ? 'auto' : 'chat_only');
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.pptx,.txt,.md,.json,.png,.jpg,.jpeg,.webp,.dwg,.dxf,.ifc"
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            if (list.length) void uploadLocalFiles(list);
          }}
        />
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {pendingFiles.map((f) => (
              <span
                key={f.path}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-soft text-brand text-[11px] max-w-full"
              >
                <FileText size={11} className="shrink-0" />
                <span className="truncate max-w-[170px]">{f.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingFiles((prev) => prev.filter((x) => x.path !== f.path))}
                  className="hover:opacity-70 cursor-pointer"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            const pasted: File[] = [];
            for (const it of Array.from(items)) {
              if (it.kind === 'file') {
                const f = it.getAsFile();
                if (f) pasted.push(f);
              }
            }
            if (pasted.length) {
              e.preventDefault();
              void uploadLocalFiles(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendText(draft, autoReply ? 'auto' : 'chat_only');
            }
          }}
          placeholder="直接提问、传图纸/清单让 AI 分析，或输入「派后台任务：…」由机器人执行并把结果发回本群"
          className="w-full resize-none rounded-lg border border-line bg-panel px-2.5 py-2 text-xs text-ink placeholder:text-muted outline-none focus:border-brand/50"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              title="上传图纸、Excel 工程量清单、PDF、Word 或现场照片"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-line bg-panel text-ink hover:border-brand/40 hover:text-brand cursor-pointer disabled:opacity-50"
            >
              {uploading ? <Loader2 size={12} className="animate-spin" /> : <Paperclip size={12} />}
              <span>传文件</span>
            </button>
            <label className="inline-flex items-center gap-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoReply}
                onChange={(e) => setAutoReply(e.target.checked)}
                className="accent-brand"
              />
              <span>AI 响应</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={(!draft.trim() && pendingFiles.length === 0) || sending}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-45"
          >
            {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
            {sending ? '思考中' : '发送'}
          </button>
        </div>
      </form>
    </aside>
  );

  return (
    <>
      {imToggle && createPortal(toggleButton, imToggle)}

      {/* 折叠态桌面右侧细条（无需抬头也能一键拉开） */}
      {!open && showRailWhenClosed && (
        <div className="hidden xl:flex flex-col items-center py-3 px-1.5 border-l border-line bg-surface shrink-0">
          <button
            type="button"
            onClick={() => setOpen(true)}
            title="展开右侧项目关联 IM 群"
            aria-label="展开右侧项目关联 IM 群"
            className="flex flex-col items-center gap-2 py-2 px-1 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer transition"
          >
            <PanelRightOpen size={15} className="text-brand" />
            <span className="text-[11px] font-medium [writing-mode:vertical-rl] tracking-wider">
              项目协作群
            </span>
            {pendingCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* 展开态：桌面 xl 并排分栏；中小屏右侧滑出抽屉 */}
      {open && (
        <>
          <div className="hidden xl:flex w-[380px] shrink-0 min-h-0 h-full">{panelBody}</div>
          <div
            className="xl:hidden fixed inset-0 z-40 bg-black/35 flex justify-end"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-[min(390px,92vw)] h-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {panelBody}
            </div>
          </div>
        </>
      )}
    </>
  );
};
