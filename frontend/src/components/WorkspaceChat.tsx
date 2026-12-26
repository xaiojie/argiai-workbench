import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  FileText,
  FolderOpen,
  ListTodo,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api, downloadFileUrl, streamRunEvents } from '../lib/api';
import type {
  ApprovalItem,
  ApprovalMode,
  AvailableModelItem,
  AvailableModelsCatalog,
  ChatMessage,
  FileItem,
  HealthSummary,
  RunEvent,
  Session,
} from '../types/api';
import { MarkdownContent } from './MarkdownContent';
import { ModelIcon } from './ModelIcon';
import { FileTypeIcon } from './EcosystemIcons';

interface WorkspaceChatProps {
  sessionId: string;
  sessions: Session[];
  health: HealthSummary | null;
  readOnly?: boolean;
  canAutoApprove?: boolean;
  initialPrompt?: string;
  initialRefRoute?: string;
  onConsumeInitialPrompt?: () => void;
  onConsumeInitialRefRoute?: () => void;
  onSessionMutated: () => void;
  onApprovalsChanged: () => void;
  onPromotedToTask: (taskId: string) => void;
  onOpenSettings: () => void;
  onOpenRecharge?: (hint?: string) => void;
  onCreditsChanged?: () => void;
}

interface LiveState {
  runId: string;
  runner: string;
  status: string;
  reasoning: string;
  content: string;
  tools: Array<{ tool: string; phase: string; ok: boolean; preview?: string; args?: any }>;
  confirmations: Array<{
    confirmation_id: string;
    status: string;
    title: string;
    reason: string;
    tool_name?: string;
    args?: any;
  }>;
  error?: string;
}

const RIGHT_DEFAULT_W = 340;
const RIGHT_MIN_W = 260;
const RIGHT_MAX_W = 640;

const APPROVAL_MODES: Array<{
  id: ApprovalMode;
  label: string;
  shortLabel: string;
  desc: string;
  badgeClass: string;
}> = [
  {
    id: 'high_risk',
    label: '高危确认（默认）',
    shortLabel: '高危确认',
    desc: '只读自动执行，覆盖/删除文件、危险命令与外部写入需人工确认',
    badgeClass: 'text-brand border-brand/30 bg-brand-soft/60',
  },
  {
    id: 'always',
    label: '严格逐项审批',
    shortLabel: '严格审批',
    desc: '每次工具调用与写操作均挂起等待人工放行，适合敏感生产环境',
    badgeClass: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/12',
  },
  {
    id: 'auto',
    label: '自动放行（免审批）',
    shortLabel: '自动放行',
    desc: '权限范围内自动批准工具执行并审计留痕，适合高频批处理',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/12',
  },
];

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export const WorkspaceChat: React.FC<WorkspaceChatProps> = ({
  sessionId,
  sessions,
  health,
  readOnly = false,
  canAutoApprove = false,
  initialPrompt,
  initialRefRoute,
  onConsumeInitialPrompt,
  onConsumeInitialRefRoute,
  onSessionMutated,
  onApprovalsChanged,
  onPromotedToTask,
  onOpenSettings,
  onOpenRecharge,
  onCreditsChanged,
}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);

  const [input, setInput] = useState('');
  const [fileRefs, setFileRefs] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<FileItem[]>([]);

  // Inline @file autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number>(-1);
  const [mentionIdx, setMentionIdx] = useState(0);

  // Drag & drop upload state
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [live, setLive] = useState<LiveState | null>(null);
  const [showReasoning, setShowReasoning] = useState(true);
  const [showTools, setShowTools] = useState(true);

  // Right workspace/preview drawer: default COLLAPSED, collapsible + resizable
  const [rightOpen, setRightOpen] = useState<boolean>(() => localStorage.getItem('argiai_right_open') === '1');
  const [rightWidth, setRightWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('argiai_right_width'));
    return Number.isFinite(saved) && saved >= RIGHT_MIN_W && saved <= RIGHT_MAX_W ? saved : RIGHT_DEFAULT_W;
  });
  const [rightResizing, setRightResizing] = useState(false);
  const rightWidthRef = useRef(rightWidth);
  rightWidthRef.current = rightWidth;

  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [toast, setToast] = useState('');

  // Selectable chat models from configured providers
  const [modelCatalog, setModelCatalog] = useState<AvailableModelsCatalog | null>(null);
  const [selectedModelKey, setSelectedModelKey] = useState<string>(
    () => localStorage.getItem('argiai_preferred_model_key') || '',
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const modelPickerRef = useRef<HTMLDivElement | null>(null);

  // Per-session approval mode selector
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>(() => {
    const saved = localStorage.getItem('argiai_approval_mode');
    return saved === 'always' || saved === 'auto' || saved === 'high_risk' ? saved : 'high_risk';
  });
  const [approvalMenuOpen, setApprovalMenuOpen] = useState(false);
  const approvalPickerRef = useRef<HTMLDivElement | null>(null);

  // 3-tier Knowledge Base RAG retrieval scope (all | personal | tenant | site | off)
  const [kbScope, setKbScope] = useState<'all' | 'personal' | 'tenant' | 'site' | 'off'>(() => {
    const saved = localStorage.getItem('argiai_kb_scope');
    return saved === 'personal' || saved === 'tenant' || saved === 'site' || saved === 'off' ? saved : 'all';
  });
  const [pendingRefRoute, setPendingRefRoute] = useState('');

  const stopStreamRef = useRef<(() => void) | null>(null);
  const latestSessionIdRef = useRef<string>(sessionId);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const titleTimersRef = useRef<number[]>([]);

  // 60fps 自适应平滑打字机队列 + 零闪烁原子切换状态
  const streamBufRef = useRef<{
    runId: string;
    sessionId: string;
    rawContent: string;
    rawReasoning: string;
    shownLen: number;
    charAcc: number;
    lastTs: number;
    ended: boolean;
    rafId: number | null;
    prefetchedDetail: { session: Session; messages: ChatMessage[]; approvals: ApprovalItem[] } | null;
    finalizing: boolean;
  }>({
    runId: '',
    sessionId: '',
    rawContent: '',
    rawReasoning: '',
    shownLen: 0,
    charAcc: 0,
    lastTs: 0,
    ended: false,
    rafId: null,
    prefetchedDetail: null,
    finalizing: false,
  });

  const scrollToBottom = (instant = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (instant) {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  };

  const cancelTypewriter = () => {
    const buf = streamBufRef.current;
    if (buf.rafId !== null) {
      window.cancelAnimationFrame(buf.rafId);
      buf.rafId = null;
    }
    buf.runId = '';
    buf.sessionId = '';
    buf.rawContent = '';
    buf.rawReasoning = '';
    buf.shownLen = 0;
    buf.charAcc = 0;
    buf.lastTs = 0;
    buf.ended = false;
    buf.prefetchedDetail = null;
    buf.finalizing = false;
  };

  const refreshModels = async () => {
    try {
      const cat = await api.listAvailableModels();
      setModelCatalog(cat);
      setSelectedModelKey((prev) => {
        if (prev && cat.items.some((m) => m.id === prev)) return prev;
        return cat.default_model_key || cat.items[0]?.id || '';
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshModels();
  }, []);

  useEffect(() => {
    if (!modelMenuOpen && !approvalMenuOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (modelMenuOpen && modelPickerRef.current && !modelPickerRef.current.contains(ev.target as Node)) {
        setModelMenuOpen(false);
      }
      if (approvalMenuOpen && approvalPickerRef.current && !approvalPickerRef.current.contains(ev.target as Node)) {
        setApprovalMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [modelMenuOpen, approvalMenuOpen]);

  const activeApprovalDef = useMemo(() => {
    const effMode = approvalMode === 'auto' && !canAutoApprove ? 'high_risk' : approvalMode;
    return APPROVAL_MODES.find((m) => m.id === effMode) || APPROVAL_MODES[0];
  }, [approvalMode, canAutoApprove]);

  const effectiveApprovalMode: ApprovalMode = approvalMode === 'auto' && !canAutoApprove ? 'high_risk' : approvalMode;

  const handleSelectApprovalMode = async (mode: ApprovalMode) => {
    if (mode === 'auto' && !canAutoApprove) return;
    setApprovalMode(mode);
    localStorage.setItem('argiai_approval_mode', mode);
    setApprovalMenuOpen(false);
    if (sessionId && !readOnly) {
      try {
        await api.updateSession(sessionId, { approval_mode: mode });
        setSession((prev) => (prev ? { ...prev, approval_mode: mode } : prev));
      } catch {
        // ignore
      }
    }
  };

  const activeModel: AvailableModelItem | null = useMemo(() => {
    if (!modelCatalog || modelCatalog.items.length === 0) return null;
    return (
      modelCatalog.items.find((m) => m.id === selectedModelKey) ||
      modelCatalog.items.find((m) => m.id === modelCatalog.default_model_key) ||
      modelCatalog.items[0] ||
      null
    );
  }, [modelCatalog, selectedModelKey]);

  const filteredProviders = useMemo(() => {
    if (!modelCatalog) return [];
    const kw = modelSearch.trim().toLowerCase();
    if (!kw) return modelCatalog.providers;
    return modelCatalog.providers
      .map((p) => ({
        ...p,
        models: p.models.filter(
          (m) =>
            m.display_name.toLowerCase().includes(kw) ||
            m.model_id.toLowerCase().includes(kw) ||
            p.name.toLowerCase().includes(kw),
        ),
      }))
      .filter((p) => p.models.length > 0);
  }, [modelCatalog, modelSearch]);

  const handleSelectModel = async (item: AvailableModelItem) => {
    setSelectedModelKey(item.id);
    localStorage.setItem('argiai_preferred_model_key', item.id);
    setModelMenuOpen(false);
    setModelSearch('');
    if (sessionId && !readOnly) {
      try {
        await api.updateSession(sessionId, { model_key: item.id });
        setSession((prev) => (prev ? { ...prev, model_key: item.id } : prev));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    localStorage.setItem('argiai_right_open', rightOpen ? '1' : '0');
  }, [rightOpen]);

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidthRef.current;
    setRightResizing(true);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(RIGHT_MAX_W, Math.max(RIGHT_MIN_W, startW + (startX - ev.clientX)));
      setRightWidth(next);
    };
    const onUp = () => {
      setRightResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      localStorage.setItem('argiai_right_width', String(rightWidthRef.current));
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const resetRightWidth = () => {
    setRightWidth(RIGHT_DEFAULT_W);
    localStorage.setItem('argiai_right_width', String(RIGHT_DEFAULT_W));
  };

  const refreshTree = async () => {
    try {
      const res = await api.listFilesTree();
      setWorkspaceFiles(res.items);
    } catch {
      setWorkspaceFiles([]);
    }
  };

  const loadSession = async (sid: string) => {
    if (!sid) {
      setSession(null);
      setMessages([]);
      setApprovals([]);
      return;
    }
    try {
      const detail = await api.getSession(sid);
      if (latestSessionIdRef.current !== sid) return;
      setSession(detail.session);
      setMessages(detail.messages);
      setApprovals(detail.approvals);
      if (detail.session?.model_key) {
        setSelectedModelKey(detail.session.model_key);
      }
      if (
        detail.session?.approval_mode === 'high_risk' ||
        detail.session?.approval_mode === 'always' ||
        detail.session?.approval_mode === 'auto'
      ) {
        setApprovalMode(detail.session.approval_mode);
      }
    } catch {
      // ignore if deleted
    }
  };

  // Sync active session title when parent sessions list updates (e.g. AI auto-title ready)
  useEffect(() => {
    const matched = sessions.find((s) => s.id === sessionId);
    if (matched && session && matched.title !== session.title) {
      setSession((prev) => (prev ? { ...prev, title: matched.title } : prev));
    }
  }, [sessions, sessionId]);

  useEffect(() => {
    latestSessionIdRef.current = sessionId;
    stopStreamRef.current?.();
    cancelTypewriter();
    titleTimersRef.current.forEach((t) => window.clearTimeout(t));
    titleTimersRef.current = [];
    setLive(null);
    setPreviewFile(null);
    setMessages([]);
    setApprovals([]);
    isNearBottomRef.current = true;
    const matched = sessions.find((s) => s.id === sessionId) || null;
    setSession(matched);
    loadSession(sessionId);
    refreshTree();
    return () => {
      stopStreamRef.current?.();
      cancelTypewriter();
      titleTimersRef.current.forEach((t) => window.clearTimeout(t));
      titleTimersRef.current = [];
    };
  }, [sessionId]);

  // Pre-fill composer when deep-linked from 阿吉社区 (`?ask=...&ref_route=...`)
  useEffect(() => {
    if (initialPrompt && sessionId) {
      setInput(initialPrompt);
      if (initialRefRoute) {
        setPendingRefRoute(initialRefRoute);
        onConsumeInitialRefRoute?.();
      }
      onConsumeInitialPrompt?.();
      window.setTimeout(() => textareaRef.current?.focus(), 80);
    }
  }, [initialPrompt, initialRefRoute, sessionId]);

  // 仅在新消息入列或工具/审批块变化且用户位于底部时贴底滚动，绝不在每个 token 帧反复打断 smooth 滚动动画
  useEffect(() => {
    if (!messages.length && !live) {
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
      return;
    }
    if (!isNearBottomRef.current) return;
    const id = window.requestAnimationFrame(() => scrollToBottom(true));
    return () => window.cancelAnimationFrame(id);
  }, [messages.length, live?.tools.length, live?.confirmations.length]);

  const visibleWorkspaceFiles = useMemo(
    () => workspaceFiles.filter((f) => !f.path.startsWith('runs/')),
    [workspaceFiles],
  );

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return visibleWorkspaceFiles
      .filter((f) => !q || f.path.toLowerCase().includes(q) || f.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [mentionQuery, visibleWorkspaceFiles]);

  const openFilePicker = async () => {
    const next = !showFilePicker;
    setShowFilePicker(next);
    if (next) await refreshTree();
  };

  const toggleFileRef = (path: string) => {
    setFileRefs((prev) => (prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]));
  };

  const handleInputChange = (val: string, caret: number) => {
    setInput(val);
    const before = val.slice(0, caret);
    const m = before.match(/(?:^|\s)@([^\s@]*)$/);
    if (m) {
      const start = before.lastIndexOf('@');
      setMentionStart(start);
      setMentionQuery(m[1]);
      setMentionIdx(0);
      if (workspaceFiles.length === 0) refreshTree();
    } else {
      setMentionQuery(null);
      setMentionStart(-1);
    }
  };

  const selectMention = (file: FileItem) => {
    if (!fileRefs.includes(file.path)) {
      setFileRefs((prev) => [...prev, file.path]);
    }
    if (mentionStart >= 0 && textareaRef.current) {
      const caret = textareaRef.current.selectionStart ?? input.length;
      const replaced = input.slice(0, mentionStart) + input.slice(caret);
      setInput(replaced.trimStart());
    }
    setMentionQuery(null);
    setMentionStart(-1);
    textareaRef.current?.focus();
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (!dropped.length) return;
    setUploading(true);
    try {
      const uploadedPaths: string[] = [];
      for (const f of dropped.slice(0, 5)) {
        const res = await api.uploadFile(f, 'uploads');
        uploadedPaths.push(res.file.path);
      }
      setFileRefs((prev) => Array.from(new Set([...prev, ...uploadedPaths])));
      await refreshTree();
      setToast(`已上传并引用 ${uploadedPaths.length} 个文件：${uploadedPaths.join(', ')}`);
    } catch (err: any) {
      setToast(err?.message || '拖拽上传失败');
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (path: string) => {
    try {
      const res = await api.readFile(path);
      setPreviewFile({ path: res.path, content: res.content });
      setRightOpen(true);
    } catch (err: any) {
      setToast(err?.message || '读取文件失败');
    }
  };

  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || !sessionId || live) return;
    const isFirstTurn = messages.length === 0;
    setInput('');
    setMentionQuery(null);
    const refsToSend = [...fileRefs];
    setFileRefs([]);
    setShowFilePicker(false);

    const tempId = `temp-${Date.now()}`;
    const tempUser: ChatMessage = {
      id: tempId,
      session_id: sessionId,
      task_id: '',
      run_id: '',
      role: 'user',
      content: prompt,
      refs: refsToSend,
      created_at: new Date().toISOString(),
    };
    isNearBottomRef.current = true;
    setMessages((prev) => [...prev, tempUser]);
    window.requestAnimationFrame(() => scrollToBottom(true));

    try {
      const refRouteToSend = pendingRefRoute;
      if (pendingRefRoute) setPendingRefRoute('');
      // 发送用户所选模型 + 三层知识库 RAG 召回范围（整站 + 团队 + 个人私有库）
      const started = await api.sendMessage(
        sessionId,
        prompt,
        refsToSend,
        undefined,
        activeModel?.id || selectedModelKey || undefined,
        effectiveApprovalMode,
        kbScope,
        refRouteToSend,
      );
      // 给刚发送的用户气泡绑定 run_id，后续同步后端消息时复用同一 React key，彻底消除刷新闪烁
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, run_id: started.run_id } : m)),
      );

      const kbSources = Array.isArray(started.kb_sources) ? started.kb_sources : [];
      const initialTools = kbSources.length
        ? [
            {
              tool: `知识库召回（命中 ${kbSources.length} 条）`,
              phase: 'done',
              ok: true,
              preview: kbSources.map((s) => `[${s.scope_label}] 《${s.title}》`).join(' · '),
            },
          ]
        : [];
      const initialLive: LiveState = {
        runId: started.run_id,
        runner: started.runner,
        status: 'running',
        reasoning: '',
        content: '',
        tools: initialTools,
        confirmations: [],
      };
      cancelTypewriter();
      streamBufRef.current.runId = started.run_id;
      streamBufRef.current.sessionId = sessionId;
      setLive(initialLive);

      const commitFinishedTurn = () => {
        const buf = streamBufRef.current;
        if (buf.finalizing) return;
        buf.finalizing = true;
        if (buf.rafId !== null) {
          window.cancelAnimationFrame(buf.rafId);
          buf.rafId = null;
        }
        const targetSid = buf.sessionId;
        const targetRunId = buf.runId;
        if (latestSessionIdRef.current !== targetSid) {
          setLive(null);
          return;
        }
        const prefetched = buf.prefetchedDetail;
        const finalText = buf.rawContent.trim();
        const finalReasoning = buf.rawReasoning.trim();

        // 在同一 React 渲染帧内原子落盘消息并清除 live，彻底杜绝回复完成后消息消失/刷新闪烁
        if (prefetched && prefetched.messages.some((m) => m.role === 'assistant' && m.run_id === targetRunId)) {
          setSession(prefetched.session);
          setMessages(prefetched.messages);
          setApprovals(prefetched.approvals);
          setLive(null);
        } else {
          if (finalText) {
            const committedMsg: ChatMessage = {
              id: `run-assistant-${targetRunId}`,
              session_id: targetSid,
              task_id: '',
              run_id: targetRunId,
              role: 'assistant',
              content: finalText,
              reasoning: finalReasoning,
              created_at: new Date().toISOString(),
            };
            setMessages((prev) => {
              if (prev.some((m) => m.role === 'assistant' && m.run_id === targetRunId)) return prev;
              return [...prev, committedMsg];
            });
          }
          setLive(null);
          loadSession(targetSid);
        }
        refreshTree();
        onSessionMutated();
        onApprovalsChanged();
      };

      const ensureTypewriterRunning = () => {
        const buf = streamBufRef.current;
        if (buf.rafId !== null || buf.finalizing) return;
        buf.lastTs = performance.now();

        const tick = (now: number) => {
          const cur = streamBufRef.current;
          if (cur.finalizing || cur.runId !== started.run_id) {
            cur.rafId = null;
            return;
          }
          const dt = Math.min(64, Math.max(4, now - cur.lastTs));
          cur.lastTs = now;
          const target = cur.rawContent;
          const backlog = target.length - cur.shownLen;

          if (backlog > 0) {
            // 自适应丝滑打字速度：小缓冲匀速柔和，大缓冲平滑加速，流结束后快速自然收尾
            const charsPerSec = cur.ended
              ? Math.max(150, backlog * 10.5)
              : Math.min(460, 40 + backlog * 5.2);
            cur.charAcc += (charsPerSec * dt) / 1000;
            const step = Math.floor(cur.charAcc);
            if (step >= 1) {
              cur.charAcc -= step;
              let nextLen = Math.min(target.length, cur.shownLen + step);
              // 保护 UTF-16 代理对，避免 Emoji 被截半
              if (nextLen < target.length) {
                const code = target.charCodeAt(nextLen - 1);
                if (code >= 0xd800 && code <= 0xdbff) {
                  nextLen = Math.min(target.length, nextLen + 1);
                }
              }
              cur.shownLen = nextLen;
              const slice = target.slice(0, nextLen);
              setLive((prev) => (prev && prev.runId === cur.runId ? { ...prev, content: slice } : prev));
              if (isNearBottomRef.current) {
                window.requestAnimationFrame(() => scrollToBottom(true));
              }
            }
            cur.rafId = window.requestAnimationFrame(tick);
            return;
          }

          cur.rafId = null;
          if (cur.ended) {
            commitFinishedTurn();
          }
        };

        buf.rafId = window.requestAnimationFrame(tick);
      };

      // 首轮对话：刷新会话列表以实时展示 AI 自动生成的自然标题
      if (isFirstTurn) {
        onSessionMutated();
        titleTimersRef.current.push(
          window.setTimeout(() => {
            onSessionMutated();
          }, 2200),
          window.setTimeout(() => {
            onSessionMutated();
          }, 5500),
        );
      }

      stopStreamRef.current = streamRunEvents(
        started.run_id,
        (ev: RunEvent) => {
          if (streamBufRef.current.runId !== started.run_id) return;
          if (ev.type === 'delta') {
            const chunk = String(ev.payload.text || '');
            if (chunk) {
              streamBufRef.current.rawContent += chunk;
              ensureTypewriterRunning();
            }
            return;
          }
          if (ev.type === 'reasoning') {
            const rChunk = String(ev.payload.text || '');
            if (rChunk) {
              streamBufRef.current.rawReasoning += rChunk;
              setLive((prev) => (prev ? { ...prev, reasoning: streamBufRef.current.rawReasoning } : prev));
            }
            return;
          }
          setLive((prev) => {
            if (!prev) return prev;
            if (ev.type === 'tool') {
              const toolName = String(ev.payload.tool || 'tool');
              // 已在 initialTools 展示了中文「知识库召回（命中 N 条）」，跳过重复的原始事件名
              if (
                toolName === 'knowledge_base.retrieve' &&
                prev.tools.some((t) => t.tool.startsWith('知识库召回'))
              ) {
                return prev;
              }
              return {
                ...prev,
                tools: [
                  ...prev.tools,
                  {
                    tool: toolName,
                    phase: String(ev.payload.phase || 'completed'),
                    ok: Boolean(ev.payload.ok),
                    preview: ev.payload.preview
                      ? String(ev.payload.preview)
                      : ev.payload.summary
                        ? String(ev.payload.summary)
                        : undefined,
                    args: ev.payload.args,
                  },
                ],
              };
            }
            if (ev.type === 'confirmation') {
              const cid = String(ev.payload.confirmation_id || '');
              const nextStatus = String(ev.payload.status || 'PENDING');
              const exists = prev.confirmations.some((c) => c.confirmation_id === cid);
              const updated = exists
                ? prev.confirmations.map((c) => (c.confirmation_id === cid ? { ...c, status: nextStatus } : c))
                : [
                    ...prev.confirmations,
                    {
                      confirmation_id: cid,
                      status: nextStatus,
                      title: String(ev.payload.title || '高危操作待确认'),
                      reason: String(ev.payload.reason || ''),
                      tool_name: ev.payload.tool_name ? String(ev.payload.tool_name) : undefined,
                      args: ev.payload.args,
                    },
                  ];
              onApprovalsChanged();
              return {
                ...prev,
                status: nextStatus === 'PENDING' ? 'waiting_approval' : 'running',
                confirmations: updated,
              };
            }
            if (ev.type === 'receipt') {
              const charged = Number(ev.payload?.usage?.credits_charged || 0);
              if (charged > 0) {
                setToast(`本轮对话消耗 ${charged} 积分（${ev.payload?.usage?.total_tokens || 0} tokens）`);
                onCreditsChanged?.();
              } else {
                onCreditsChanged?.();
              }
              return {
                ...prev,
                status: String(ev.payload.status || 'succeeded'),
                error: ev.payload.error ? String(ev.payload.error) : undefined,
              };
            }
            return prev;
          });
        },
        () => {
          const buf = streamBufRef.current;
          if (buf.runId !== started.run_id) return;
          buf.ended = true;

          // 后台并行预拉 DB 完整记录；待打字机平滑输出完最后一个字后原子落位，零闪烁
          api
            .getSession(sessionId)
            .then((detail) => {
              if (streamBufRef.current.runId !== started.run_id) return;
              streamBufRef.current.prefetchedDetail = detail;
              if (!streamBufRef.current.rawContent) {
                const dbAssistant = detail.messages.find(
                  (m) => m.role === 'assistant' && m.run_id === started.run_id,
                );
                if (dbAssistant?.content) {
                  streamBufRef.current.rawContent = dbAssistant.content;
                  streamBufRef.current.rawReasoning = dbAssistant.reasoning || '';
                  ensureTypewriterRunning();
                  return;
                }
                commitFinishedTurn();
              } else if (
                streamBufRef.current.shownLen >= streamBufRef.current.rawContent.length &&
                !streamBufRef.current.finalizing
              ) {
                commitFinishedTurn();
              }
            })
            .catch(() => {
              if (streamBufRef.current.runId !== started.run_id) return;
              if (streamBufRef.current.shownLen >= streamBufRef.current.rawContent.length) {
                commitFinishedTurn();
              }
            });

          if (buf.rawContent.length > 0) {
            if (buf.shownLen >= buf.rawContent.length) {
              commitFinishedTurn();
            } else {
              ensureTypewriterRunning();
            }
          }
        },
        (err) => {
          setToast(err.message);
          cancelTypewriter();
          setLive(null);
          loadSession(sessionId);
        },
      );
    } catch (err: any) {
      if (err?.code === 'INSUFFICIENT_CREDITS' || err?.status === 402) {
        setInput(prompt);
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        onOpenRecharge?.(err?.message || '积分余额不足，请先充值或兑换卡密后继续对话');
        return;
      }
      setToast(err?.message || '发送失败');
      loadSession(sessionId);
    }
  };

  const handleStop = async () => {
    if (!live) return;
    try {
      await api.stopRun(live.runId);
    } catch {
      // ignore
    }
  };

  const handleDecision = async (approvalId: string, decision: 'approve' | 'reject') => {
    try {
      await api.decideApproval(approvalId, decision);
      onApprovalsChanged();
      loadSession(sessionId);
    } catch (err: any) {
      setToast(err?.message || '审批操作失败');
    }
  };

  const handlePromoteTask = async () => {
    if (!sessionId) return;
    try {
      const res = await api.promoteSessionToTask(sessionId, session?.title || '对话转入任务', false);
      setToast(`已转为正式任务：${res.task.title}`);
      onPromotedToTask(res.task.id);
    } catch (err: any) {
      setToast(err?.message || '转任务失败');
    }
  };

  const pendingSessionApprovals = approvals.filter((a) => a.status === 'PENDING');
  const engineOffline = Boolean(
    health && ((health.default_runner || 'hermes') === 'hermes' ? !health.hermes.ok : !health.direct.ok),
  );

  const rightPanelContent = (
    <div className="flex-1 flex flex-col min-h-0 bg-panel">
      <div className="h-14 px-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-semibold text-ink flex items-center gap-1.5 truncate">
          <FolderOpen className="w-4 h-4 text-brand shrink-0" />
          <span className="truncate">{previewFile ? '文件预览' : '工作区文件'}</span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {previewFile ? (
            <button
              onClick={() => setPreviewFile(null)}
              className="text-xs text-brand hover:underline px-1.5 py-1 cursor-pointer"
            >
              返回列表
            </button>
          ) : (
            <button
              onClick={refreshTree}
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
              title="刷新文件列表"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => setRightOpen(false)}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
            title="收起右侧栏"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {previewFile ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2 border-b border-line flex items-center justify-between gap-2 bg-surface">
            <span className="text-xs font-mono text-ink truncate" title={previewFile.path}>
              {previewFile.path}
            </span>
            <a
              href={downloadFileUrl(previewFile.path)}
              className="inline-flex items-center gap-1 text-xs text-brand hover:underline shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              下载
            </a>
          </div>
          <div className="flex-1 overflow-auto p-4">
            {previewFile.path.endsWith('.md') ? (
              <MarkdownContent content={previewFile.content} />
            ) : (
              <pre className="text-xs font-mono text-ink whitespace-pre-wrap leading-relaxed">
                {previewFile.content}
              </pre>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {visibleWorkspaceFiles.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted px-4 leading-relaxed">
              工作区暂无文件。可直接拖拽文件到对话区上传，或让助理帮你在工作区生成文档。
            </div>
          ) : (
            visibleWorkspaceFiles.map((file) => {
              const referenced = fileRefs.includes(file.path);
              return (
                <div
                  key={file.path}
                  onClick={() => openPreview(file.path)}
                  className="p-3 rounded-2xl bg-surface border border-line hover:border-brand/35 transition space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-start gap-2">
                      <FileTypeIcon name={file.name || file.path} size={18} className="mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-ink truncate">{file.name}</div>
                        <div className="text-[11px] font-mono text-muted truncate">{file.path}</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-muted shrink-0">{formatBytes(file.size)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-0.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => openPreview(file.path)}
                      className="flex-1 py-1 text-xs rounded-full bg-brand-soft text-brand font-medium hover:opacity-85 transition cursor-pointer"
                    >
                      预览
                    </button>
                    <button
                      onClick={() => toggleFileRef(file.path)}
                      className={`px-2.5 py-1 text-xs rounded-full border transition cursor-pointer ${
                        referenced
                          ? 'bg-brand text-white border-brand'
                          : 'border-line text-muted hover:text-ink hover:border-brand/40'
                      }`}
                      title="引用到当前输入框"
                    >
                      {referenced ? '已引用' : '@引用'}
                    </button>
                    <a
                      href={downloadFileUrl(file.path)}
                      className="inline-flex items-center justify-center p-1.5 rounded-full border border-line text-muted hover:text-ink"
                      title="下载文件"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="flex-1 flex min-w-0 h-full overflow-hidden relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDropFiles}
    >
      {/* Drag-and-drop overlay */}
      {dragging && (
        <div
          className="absolute inset-0 z-40 bg-brand-soft/85 backdrop-blur-[2px] border-2 border-dashed border-brand m-3 rounded-3xl flex flex-col items-center justify-center gap-2 pointer-events-none"
        >
          <Upload className="w-8 h-8 text-brand" />
          <div className="text-sm font-semibold text-ink">松开鼠标，自动上传到工作区并加入本轮 `@引用`</div>
          <div className="text-xs text-muted">支持最多 5 个文件，自动存入 workspace/uploads/</div>
        </div>
      )}

      {/* Main Center Conversation Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full bg-surface">
        {/* Top Bar */}
        <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
            <h2 className="text-sm font-semibold text-ink truncate" title={session?.title || '我的助理'}>
              {session?.title || '我的助理'}
            </h2>
            {readOnly && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0">
                只读权限
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePromoteTask}
              disabled={!sessionId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line text-xs text-ink hover:border-brand/40 hover:bg-brand-soft/40 transition disabled:opacity-40 cursor-pointer"
              title="将当前对话转为正式任务"
            >
              <ListTodo className="w-3.5 h-3.5 text-brand" />
              <span className="hidden sm:inline">转为任务</span>
            </button>
            <button
              onClick={() => {
                const next = !rightOpen;
                setRightOpen(next);
                if (next) refreshTree();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs transition cursor-pointer ${
                rightOpen
                  ? 'border-brand/30 bg-brand-soft text-brand font-medium'
                  : 'border-line text-muted hover:text-ink hover:border-brand/30'
              }`}
              title={rightOpen ? '收起工作区文件栏' : '展开工作区文件栏'}
            >
              {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              <span className="hidden md:inline">文件</span>
            </button>
          </div>
        </header>

        {/* Banner if active engine offline */}
        {engineOffline && (
          <div className="px-4 md:px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
            <span>当前智能助理服务暂未连接，请稍后重试或检查模型与服务配置。</span>
            <button onClick={onOpenSettings} className="underline font-medium cursor-pointer">
              前往配置
            </button>
          </div>
        )}

        {(toast || uploading) && (
          <div className="px-4 md:px-6 py-2 bg-brand-soft/60 border-b border-brand/15 flex items-center justify-between text-xs text-ink">
            <span>{uploading ? '正在上传拖拽的文件到工作区...' : toast}</span>
            {!uploading && (
              <button onClick={() => setToast('')} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Messages Stream */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
          className="flex-1 overflow-y-auto px-4 md:px-6 py-6"
        >
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.length === 0 && !live && (
              <div className="py-12 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-brand-soft border border-brand/20 mx-auto flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">你好，今天要一起完成什么任务？</h3>
                  <p className="text-xs text-muted mt-1">
                    输入 <code className="px-1 py-0.5 rounded bg-brand-soft text-brand font-mono">@</code> 快捷引用工作区文件、拖拽文件直传，高危写删动作自动进入安全确认门。
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-left">
                  {[
                    '列出当前工作区目录里的所有文件并做分类摘要',
                    '帮我起草一份本周项目推进计划并保存到 workspace/plan.md',
                    '检查我保存的长期记忆和偏好，给出今天的工作建议',
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => setInput(sample)}
                      className="p-3.5 rounded-2xl bg-panel border border-line hover:border-brand/40 hover:bg-brand-soft/30 text-xs text-ink leading-relaxed transition text-left cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.run_id ? `${m.role}-${m.run_id}` : m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                {m.role === 'user' ? (
                  <div className="max-w-[85%] bg-user-bubble text-user-bubble-ink border border-user-bubble-line rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed shadow-2xs">
                    {m.refs && m.refs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {m.refs.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => openPreview(r)}
                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-white/12 hover:bg-white/22 text-user-bubble-ink transition cursor-pointer"
                            title="点击预览该文件"
                          >
                            <FileTypeIcon name={r} size={13} />
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.content}
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    {m.reasoning && (
                      <details className="bg-panel border border-line rounded-xl px-3.5 py-2 text-xs text-muted">
                        <summary className="cursor-pointer font-medium text-ink/80 select-none">
                          思考过程（点击展开）
                        </summary>
                        <div className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
                          {m.reasoning}
                        </div>
                      </details>
                    )}
                    <div className="bg-panel/60 border border-line rounded-2xl px-4 py-3.5">
                      <MarkdownContent content={m.content} />
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Persisted Pending Approvals */}
            {!live &&
              pendingSessionApprovals.map((apr) => (
                <div key={apr.id} className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ink">安全确认门 · {apr.title}</div>
                      <p className="text-xs text-muted mt-0.5">{apr.reason}</p>
                      <pre className="mt-2 p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                        {JSON.stringify(apr.args, null, 2)}
                      </pre>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleDecision(apr.id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-500" />
                      拒绝中止
                    </button>
                    <button
                      onClick={() => handleDecision(apr.id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      批准放行
                    </button>
                  </div>
                </div>
              ))}

            {/* Live Streaming Turn */}
            {live && (
              <div className="space-y-2.5">
                {(!live.content || live.status === 'waiting_approval') && (
                  <div className="flex items-center gap-2 text-xs text-brand font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {live.status === 'waiting_approval'
                        ? '已命中高危规则，等待人工审批确认...'
                        : '正在思考并准备回复...'}
                    </span>
                  </div>
                )}

                {live.reasoning && (
                  <div className="bg-panel border border-line rounded-xl overflow-hidden">
                    <button
                      onClick={() => setShowReasoning((v) => !v)}
                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-muted hover:text-ink cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-brand" />
                        思考过程
                      </span>
                      {showReasoning ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {showReasoning && (
                      <div className="px-3.5 pb-3 text-[11px] font-mono text-muted whitespace-pre-wrap leading-relaxed">
                        {live.reasoning}
                      </div>
                    )}
                  </div>
                )}

                {live.content && (
                  <div className="bg-panel/60 border border-line rounded-2xl px-4 py-3.5">
                    <MarkdownContent content={live.content} streaming />
                  </div>
                )}

                {live.tools.length > 0 && (
                  <div className="bg-panel border border-line rounded-xl overflow-hidden">
                    <button
                      onClick={() => setShowTools((v) => !v)}
                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-muted hover:text-ink cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-brand" />
                        工具调用轨迹（{live.tools.length} 步）
                      </span>
                      {showTools ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {showTools && (
                      <div className="px-3.5 pb-3 space-y-1.5">
                        {live.tools.map((t, idx) => (
                          <div key={idx} className="text-[11px] bg-surface border border-line rounded-lg px-2.5 py-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-medium text-ink">{t.tool}</span>
                              <span className={t.ok ? 'text-emerald-600' : 'text-red-500'}>
                                {t.phase === 'started' ? '执行中' : t.ok ? '成功' : '失败'}
                              </span>
                            </div>
                            {t.preview && <div className="mt-1 text-muted truncate font-mono">{t.preview}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {live.confirmations.map((c) => (
                  <div key={c.confirmation_id} className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">安全确认门 · {c.title}</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              c.status === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : c.status === 'APPROVED'
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-500/20 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {c.status === 'PENDING' ? '待审批' : c.status === 'APPROVED' ? '已批准' : '已拒绝'}
                          </span>
                        </div>
                        {c.reason && <p className="text-xs text-muted mt-0.5">{c.reason}</p>}
                        {c.args && (
                          <pre className="mt-2 p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                            {JSON.stringify(c.args, null, 2)}
                          </pre>
                        )}
                      </div>
                    </div>
                    {c.status === 'PENDING' && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'reject')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5 text-red-500" />
                          拒绝中止
                        </button>
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'approve')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          批准放行
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="p-3 md:p-4 border-t border-line bg-surface shrink-0">
          <div className="max-w-3xl mx-auto relative">
            {/* Inline @file autocomplete popover */}
            {mentionQuery !== null && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-surface border border-line rounded-2xl shadow-lg p-2 z-30 max-h-56 overflow-y-auto">
                <div className="px-2 py-1 text-[11px] font-medium text-muted flex items-center justify-between">
                  <span>选择工作区文件（支持 ↑↓ 与 Enter 选中）</span>
                  <span className="font-mono text-brand">@{mentionQuery || '*'}</span>
                </div>
                {mentionCandidates.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-muted text-center">无匹配的工作区文件，可直接拖拽文件到此处上传</div>
                ) : (
                  mentionCandidates.map((f, idx) => (
                    <button
                      key={f.path}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectMention(f);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left cursor-pointer transition ${
                        idx === mentionIdx ? 'bg-brand-soft text-brand font-medium' : 'text-ink hover:bg-panel'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FileTypeIcon name={f.path} size={15} />
                        <span className="font-mono truncate">{f.path}</span>
                      </span>
                      <span className="text-[10px] text-muted shrink-0">{formatBytes(f.size)}</span>
                    </button>
                  ))
                )}
              </div>
            )}

            {fileRefs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {fileRefs.map((ref) => (
                  <span
                    key={ref}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-soft border border-brand/20 text-xs text-brand font-medium"
                  >
                    <FileTypeIcon name={ref} size={13} />
                    <span className="font-mono">{ref}</span>
                    <button onClick={() => toggleFileRef(ref)} className="hover:opacity-70 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showFilePicker && (
              <div className="mb-2 p-3 bg-panel border border-line rounded-2xl max-h-44 overflow-y-auto">
                <div className="text-[11px] font-medium text-muted mb-2 flex items-center justify-between">
                  <span>工作区文件（点选挂载到本轮上下文）</span>
                  <span className="text-[10px]">共 {visibleWorkspaceFiles.length} 个</span>
                </div>
                {visibleWorkspaceFiles.length === 0 ? (
                  <div className="text-xs text-muted py-2">工作区暂无文件，可直接拖拽文件到此页面上传或在「第二大脑」新建。</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {visibleWorkspaceFiles.map((f) => {
                      const checked = fileRefs.includes(f.path);
                      return (
                        <button
                          key={f.path}
                          onClick={() => toggleFileRef(f.path)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition cursor-pointer font-mono ${
                            checked
                              ? 'bg-brand text-white border-brand'
                              : 'bg-surface text-ink border-line hover:border-brand/40'
                          }`}
                        >
                          <FileTypeIcon name={f.path} size={13} />
                          {f.path}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="bg-panel border border-line rounded-2xl p-2.5 focus-within:border-brand/50 focus-within:ring-2 focus-within:ring-brand/10 transition">
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                disabled={readOnly}
                onChange={(e) => handleInputChange(e.target.value, e.target.selectionStart ?? e.target.value.length)}
                onKeyDown={(e) => {
                  if (readOnly) return;
                  if (mentionQuery !== null && mentionCandidates.length > 0) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setMentionIdx((i) => (i + 1) % mentionCandidates.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setMentionIdx((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
                      return;
                    }
                    if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault();
                      selectMention(mentionCandidates[mentionIdx] || mentionCandidates[0]);
                      return;
                    }
                    if (e.key === 'Escape') {
                      setMentionQuery(null);
                      return;
                    }
                  }
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={readOnly ? '当前角色为只读访客权限，仅支持浏览历史对话与工作区文件...' : '输入指令（Enter 发送，Shift+Enter 换行，键入 @ 引用工作区文件，或直接拖拽上传）...'}
                className="w-full bg-transparent text-sm text-ink placeholder:text-muted resize-none px-1.5 py-1 focus:outline-none max-h-40 disabled:opacity-60"
              />

              <div className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-line/60">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={openFilePicker}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer shrink-0 ${
                      showFilePicker ? 'bg-brand-soft text-brand font-medium' : 'text-muted hover:text-brand hover:bg-subtle'
                    }`}
                    title="引用工作区文件 (@文件)"
                  >
                    <AtSign className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">文件</span>
                  </button>

                  {/* Chat Model Selector Pill */}
                  <div className="relative" ref={modelPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        const next = !modelMenuOpen;
                        setModelMenuOpen(next);
                        if (next) refreshModels();
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-brand/50 transition cursor-pointer disabled:opacity-50 max-w-[220px] sm:max-w-[280px]"
                      title={activeModel ? `${activeModel.provider_name} · ${activeModel.model_id}` : '选择对话模型'}
                    >
                      <ModelIcon
                        icon={activeModel?.icon || activeModel?.provider_icon || 'deepseek'}
                        size={15}
                      />
                      <span className="font-medium truncate">
                        {activeModel?.display_name || '默认模型'}
                      </span>
                      {activeModel && (
                        <span
                          className={`hidden sm:inline px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                            activeModel.billing_mode === 'free'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-subtle text-muted'
                          }`}
                          title={
                            activeModel.billing_mode === 'free'
                              ? '当前模型限时免费（0 积分）'
                              : activeModel.billing_mode === 'per_call'
                                ? `按次计费：${activeModel.fixed_credits || 0} 积分/次`
                                : `输入 ${activeModel.input_multiplier ?? 1}x / 输出 ${activeModel.output_multiplier ?? 4}x`
                          }
                        >
                          {activeModel.billing_mode === 'free'
                            ? '限免'
                            : activeModel.billing_mode === 'per_call'
                              ? `${activeModel.fixed_credits || 0}分/次`
                              : `${activeModel.input_multiplier ?? 1}x`}
                        </span>
                      )}
                      {activeModel?.capabilities?.includes('reasoning') && (
                        <span className="hidden sm:inline px-1.5 py-0.5 rounded-md text-[10px] bg-brand-soft text-brand font-semibold shrink-0">
                          思考
                        </span>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
                    </button>

                    {modelMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-80 max-w-[88vw] bg-surface border border-line rounded-2xl shadow-2xl p-2 z-40">
                        <div className="px-2 py-1.5 flex items-center justify-between gap-2 border-b border-line mb-1.5">
                          <span className="text-[11px] font-semibold text-ink">选择对话模型</span>
                          {modelCatalog?.tenant_override ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 font-medium">
                              租户独立通道
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted">
                              共 {modelCatalog?.items.length || 0} 个可用
                            </span>
                          )}
                        </div>

                        {(modelCatalog?.items.length || 0) > 5 && (
                          <div className="flex items-center gap-1.5 px-2.5 py-1.5 mb-1.5 rounded-xl bg-panel border border-line">
                            <Search className="w-3.5 h-3.5 text-muted" />
                            <input
                              value={modelSearch}
                              onChange={(e) => setModelSearch(e.target.value)}
                              placeholder="搜索模型或供应商..."
                              className="flex-1 bg-transparent text-xs text-ink focus:outline-none"
                            />
                          </div>
                        )}

                        <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
                          {filteredProviders.length === 0 ? (
                            <div className="py-6 text-center text-xs text-muted">
                              暂无已启用的对话模型
                            </div>
                          ) : (
                            filteredProviders.map((prov) => (
                              <div key={prov.id} className="space-y-0.5">
                                <div className="px-2 py-1 flex items-center gap-1.5 text-[10px] font-semibold text-muted uppercase tracking-wider">
                                  <ModelIcon icon={prov.icon} size={12} />
                                  <span className="truncate">{prov.name}</span>
                                </div>
                                {prov.models.map((m) => {
                                  const isSel = activeModel?.id === m.id;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => handleSelectModel(m)}
                                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                                        isSel
                                          ? 'bg-brand-soft text-brand'
                                          : 'text-ink hover:bg-panel'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <ModelIcon icon={m.icon} fallback={prov.icon} size={16} />
                                        <div className="min-w-0">
                                          <div className="text-xs font-medium truncate flex items-center gap-1.5">
                                            <span className="truncate">{m.display_name}</span>
                                            {m.is_default && (
                                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-brand/15 text-brand font-semibold shrink-0">
                                                默认
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10px] text-muted font-mono truncate">
                                            {m.model_id}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <span
                                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                            m.billing_mode === 'free'
                                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                              : 'bg-subtle text-muted'
                                          }`}
                                          title={
                                            m.billing_mode === 'free'
                                              ? '限免模型（0 积分）'
                                              : m.billing_mode === 'per_call'
                                                ? `按次计费 ${m.fixed_credits || 0} 积分/次`
                                                : `输入倍率 ${m.input_multiplier ?? 1}x · 输出倍率 ${m.output_multiplier ?? 4}x`
                                          }
                                        >
                                          {m.billing_mode === 'free'
                                            ? '限免'
                                            : m.billing_mode === 'per_call'
                                              ? `${m.fixed_credits || 0}分/次`
                                              : `${m.input_multiplier ?? 1}x/${m.output_multiplier ?? 4}x`}
                                        </span>
                                        {m.capabilities?.includes('reasoning') && (
                                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-brand/10 text-brand font-medium">
                                            推理
                                          </span>
                                        )}
                                        {m.capabilities?.includes('vision') && (
                                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 font-medium">
                                            视觉
                                          </span>
                                        )}
                                        {isSel && <Check className="w-3.5 h-3.5 text-brand" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3-Tier Knowledge Base RAG Scope Toggle */}
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      const order: Array<'all' | 'personal' | 'site' | 'off'> = ['all', 'personal', 'site', 'off'];
                      const next = order[(order.indexOf(kbScope === 'tenant' ? 'all' : kbScope) + 1) % order.length];
                      setKbScope(next);
                      localStorage.setItem('argiai_kb_scope', next);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition cursor-pointer disabled:opacity-50 shrink-0 ${
                      kbScope === 'off'
                        ? 'bg-panel border-line text-muted'
                        : 'bg-brand-soft/60 border-brand/25 text-brand'
                    }`}
                    title="点击切换对话知识库召回范围：全库（整站+团队+个人）/ 仅个人库 / 仅整站库 / 关闭"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-medium whitespace-nowrap">
                      {kbScope === 'all'
                        ? '全库召回'
                        : kbScope === 'personal'
                          ? '个人库'
                          : kbScope === 'site'
                            ? '整站库'
                            : kbScope === 'tenant'
                              ? '团队库'
                              : '知识库关'}
                    </span>
                  </button>

                  {/* Approval Mode Selector Pill */}
                  <div className="relative" ref={approvalPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        setModelMenuOpen(false);
                        setApprovalMenuOpen((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition cursor-pointer disabled:opacity-50 shrink-0 ${activeApprovalDef.badgeClass}`}
                      title={`审批模式：${activeApprovalDef.label} — ${activeApprovalDef.desc}`}
                    >
                      {effectiveApprovalMode === 'always' ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : effectiveApprovalMode === 'auto' ? (
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="font-medium whitespace-nowrap">{activeApprovalDef.shortLabel}</span>
                      <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                    </button>

                    {approvalMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-72 max-w-[88vw] bg-surface border border-line rounded-2xl shadow-2xl p-2 z-40 space-y-1">
                        <div className="px-2 py-1 text-[11px] font-semibold text-ink border-b border-line mb-1">
                          工具执行审批模式
                        </div>
                        {APPROVAL_MODES.filter((m) => m.id !== 'auto' || canAutoApprove).map((m) => {
                          const selected = effectiveApprovalMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSelectApprovalMode(m.id)}
                              className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                                selected ? 'bg-brand-soft/80 text-brand' : 'text-ink hover:bg-panel'
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                {m.id === 'always' ? (
                                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                                ) : m.id === 'auto' ? (
                                  <Zap className="w-4 h-4 text-emerald-500" />
                                ) : (
                                  <ShieldCheck className="w-4 h-4 text-brand" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold flex items-center justify-between gap-1">
                                  <span>{m.label}</span>
                                  {selected && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
                                </div>
                                <p className="text-[10.5px] text-muted leading-snug mt-0.5">{m.desc}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {live ? (
                    <button
                      onClick={handleStop}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition cursor-pointer shrink-0"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      停止
                    </button>
                  ) : (
                    <button
                      onClick={handleSend}
                      disabled={readOnly || !input.trim() || !sessionId}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-accent text-surface dark:bg-brand dark:text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 transition cursor-pointer shrink-0"
                      title={readOnly ? '只读权限不可发送' : '发送 (Enter)'}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">发送</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Collapsible & Resizable Workspace Files / Preview Drawer */}
      {rightOpen && (
        <>
          {/* Desktop / Tablet Resizable Panel */}
          <aside
            className="hidden md:flex border-l border-line bg-panel flex-col shrink-0 relative h-full"
            style={{ width: rightWidth }}
          >
            {/* Draggable Left Edge Handle */}
            <div
              onMouseDown={startRightResize}
              onDoubleClick={resetRightWidth}
              title="拖拽调整右侧栏宽度（双击恢复默认）"
              className={`absolute top-0 left-0 w-1.5 h-full cursor-col-resize z-20 transition-colors ${
                rightResizing ? 'bg-brand/60' : 'hover:bg-brand/40'
              }`}
            />
            {rightPanelContent}
          </aside>

          {/* Mobile Slide-Over Drawer */}
          <div className="fixed inset-0 z-50 md:hidden flex justify-end">
            <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px]" onClick={() => setRightOpen(false)} />
            <div className="relative z-10 h-full w-[86vw] max-w-sm flex flex-col border-l border-line shadow-xl">
              {rightPanelContent}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
