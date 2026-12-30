import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  AtSign,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  FileText,
  FolderKanban,
  FolderOpen,
  KeyRound,
  ListTodo,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Upload,
  Users,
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
  ToolTraceItem,
} from '../types/api';
import { MarkdownContent } from './MarkdownContent';
import { ModelIcon } from './ModelIcon';
import { FileTypeIcon } from './EcosystemIcons';
import { TeamCollabModal } from './TeamCollabModal';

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
  onInvalidSession?: (badId: string) => void;
  onApprovalsChanged: () => void;
  onPromotedToTask: (taskId: string) => void;
  onOpenProjects?: (projectId?: string) => void;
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
    label: '仅外部/删除确认（默认）',
    shortLabel: '关键确认',
    desc: '工作区读写与沙箱内脚本自动流畅执行；仅删除文件、破坏性指令或外部写回/发信时确认',
    badgeClass: 'text-brand border-brand/30 bg-brand-soft/60',
  },
  {
    id: 'auto',
    label: '全自动放行（风险自担）',
    shortLabel: '全自动放行',
    desc: 'Agent 自主执行全部规划与工具动作，全程零打断，风险由本人自行判断承担',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/12',
  },
  {
    id: 'always',
    label: '每步确认（谨慎模式）',
    shortLabel: '每步确认',
    desc: '每次工具调用与写操作均挂起等待人工放行，适合高度敏感操作',
    badgeClass: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/12',
  },
];

const KB_SCOPE_OPTIONS: Array<{
  id: 'all' | 'personal' | 'tenant' | 'site' | 'off';
  label: string;
  shortLabel: string;
  desc: string;
}> = [
  { id: 'all', label: '全库智能召回', shortLabel: '全库召回', desc: '整站社区 + 团队知识库 + 个人私有库' },
  { id: 'personal', label: '仅个人私有库', shortLabel: '个人库', desc: '仅检索你个人上传和收藏的私有资料' },
  { id: 'tenant', label: '仅团队知识库', shortLabel: '团队库', desc: '仅检索所属企业/空间共享知识文档' },
  { id: 'site', label: '仅整站公共库', shortLabel: '整站库', desc: '仅检索阿吉社区全站课程、硬件与方案文章' },
  { id: 'off', label: '关闭知识库召回', shortLabel: '知识库关', desc: '纯模型对话，不额外检索知识库' },
];

function extractApprovalSummary(args: any): { targetPreview: string; riskLabel: string; techDetail: string } {
  if (!args || typeof args !== 'object') {
    return { targetPreview: '', riskLabel: '高风险', techDetail: '' };
  }
  const cmd = typeof args.command === 'string' ? args.command.trim() : '';
  const path = typeof args.path === 'string' ? args.path.trim() : '';
  const riskLabel = typeof args.risk_label === 'string' ? args.risk_label : '高风险';
  const targetPreview = path
    ? `目标路径：${path}`
    : cmd
      ? cmd.split('\n').slice(0, 4).join('\n').slice(0, 260)
      : '';
  // 剔除底层协议追踪字段，仅保留折叠技术细节供排查
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(args)) {
    if (k === 'prompt_id' || k === 'request_id' || k === 'execution_generation' || k === 'choices' || k === 'human_summary' || k === 'risk_label') {
      continue;
    }
    cleaned[k] = v;
  }
  const techDetail = Object.keys(cleaned).length > 0 ? JSON.stringify(cleaned, null, 2) : '';
  return { targetPreview, riskLabel, techDetail };
}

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
  onInvalidSession,
  onApprovalsChanged,
  onPromotedToTask,
  onOpenProjects,
  onOpenSettings,
  onOpenRecharge,
  onCreditsChanged,
}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [toolTraces, setToolTraces] = useState<Record<string, ToolTraceItem[]>>({});
  const [copiedMsgId, setCopiedMsgId] = useState('');
  const [showScrollDown, setShowScrollDown] = useState(false);

  const [input, setInput] = useState('');
  const [fileRefs, setFileRefs] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<FileItem[]>([]);

  // Inline @file autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number>(-1);
  const [mentionIdx, setMentionIdx] = useState(0);

  // Drag & drop / click / paste upload state
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingKbPath, setSavingKbPath] = useState('');
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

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

  // Selectable execution engine (Hermes / Octop / Direct — shares unified Memory Hub & workspace files)
  const [selectedRunner, setSelectedRunner] = useState<'hermes' | 'octop' | 'direct' | ''>('');
  const [runnerMenuOpen, setRunnerMenuOpen] = useState(false);
  const runnerPickerRef = useRef<HTMLDivElement | null>(null);

  // Selectable chat models from configured providers
  const [modelCatalog, setModelCatalog] = useState<AvailableModelsCatalog | null>(null);
  const [selectedModelKey, setSelectedModelKey] = useState<string>(
    () => localStorage.getItem('argiai_preferred_model_key') || '',
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const modelPickerRef = useRef<HTMLDivElement | null>(null);

  // Per-session approval mode selector + one-time risk self-assessment modal
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>(() => {
    const saved = localStorage.getItem('argiai_approval_mode');
    return saved === 'always' || saved === 'auto' || saved === 'high_risk' ? saved : 'high_risk';
  });
  const [approvalMenuOpen, setApprovalMenuOpen] = useState(false);
  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const approvalPickerRef = useRef<HTMLDivElement | null>(null);

  // 3-tier Knowledge Base RAG retrieval scope Popover (all | personal | tenant | site | off)
  const [kbScope, setKbScope] = useState<'all' | 'personal' | 'tenant' | 'site' | 'off'>(() => {
    const saved = localStorage.getItem('argiai_kb_scope');
    return saved === 'personal' || saved === 'tenant' || saved === 'site' || saved === 'off' ? saved : 'all';
  });
  const [kbMenuOpen, setKbMenuOpen] = useState(false);
  const kbPickerRef = useRef<HTMLDivElement | null>(null);
  const [pendingRefRoute, setPendingRefRoute] = useState('');

  // Batch 3 & 4: Project binding, full-context Promote-to-Task modal, and Multi-Agent Team modal
  const [projects, setProjects] = useState<Array<{
    id: string;
    name: string;
    color?: string;
    tasks_count?: number;
    deliverables_count?: number;
    kb_space_id?: string;
  }>>([]);
  const [savingDlvMsgId, setSavingDlvMsgId] = useState('');
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteTitle, setPromoteTitle] = useState('');
  const [promoteProjectId, setPromoteProjectId] = useState('');
  const [promoteFullCtx, setPromoteFullCtx] = useState(true);
  const [promoteRunNow, setPromoteRunNow] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [teamCollabOpen, setTeamCollabOpen] = useState(false);

  useEffect(() => {
    api.listProjects()
      .then((res) => setProjects((res.items || []).map((p: any) => ({ id: p.id, name: p.name }))))
      .catch(() => {});
  }, [sessionId]);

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
    prefetchedDetail: { session: Session; messages: ChatMessage[]; approvals: ApprovalItem[]; tool_traces?: Record<string, ToolTraceItem[]> } | null;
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
    if (!modelMenuOpen && !approvalMenuOpen && !kbMenuOpen && !showFilePicker && !riskModalOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (modelMenuOpen && modelPickerRef.current && !modelPickerRef.current.contains(ev.target as Node)) {
        setModelMenuOpen(false);
      }
      if (approvalMenuOpen && approvalPickerRef.current && !approvalPickerRef.current.contains(ev.target as Node)) {
        setApprovalMenuOpen(false);
      }
      if (kbMenuOpen && kbPickerRef.current && !kbPickerRef.current.contains(ev.target as Node)) {
        setKbMenuOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setModelMenuOpen(false);
        setApprovalMenuOpen(false);
        setKbMenuOpen(false);
        setShowFilePicker(false);
        setRiskModalOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [modelMenuOpen, approvalMenuOpen, kbMenuOpen, showFilePicker, riskModalOpen]);

  const activeApprovalDef = useMemo(() => {
    const effMode = approvalMode === 'auto' && !canAutoApprove ? 'high_risk' : approvalMode;
    return APPROVAL_MODES.find((m) => m.id === effMode) || APPROVAL_MODES[0];
  }, [approvalMode, canAutoApprove]);

  const activeKbDef = useMemo(
    () => KB_SCOPE_OPTIONS.find((k) => k.id === kbScope) || KB_SCOPE_OPTIONS[0],
    [kbScope],
  );

  const effectiveApprovalMode: ApprovalMode = approvalMode === 'auto' && !canAutoApprove ? 'high_risk' : approvalMode;

  const commitApprovalMode = async (mode: ApprovalMode) => {
    setApprovalMode(mode);
    localStorage.setItem('argiai_approval_mode', mode);
    setApprovalMenuOpen(false);
    setRiskModalOpen(false);
    const sid = latestSessionIdRef.current;
    if (sid && !readOnly) {
      try {
        await api.updateSession(sid, { approval_mode: mode });
        setSession((prev) => (prev ? { ...prev, approval_mode: mode } : prev));
      } catch (err: any) {
        setToast(err?.message || '切换审批模式失败');
      }
    }
  };

  const handleSelectApprovalMode = async (mode: ApprovalMode) => {
    if (mode === 'auto' && !canAutoApprove) {
      setToast('当前空间管理员已锁定审批保护，暂不可切换全自动放行');
      return;
    }
    if (mode === 'auto' && localStorage.getItem('argiai_auto_risk_ack') !== '1') {
      setApprovalMenuOpen(false);
      setRiskModalOpen(true);
      return;
    }
    await commitApprovalMode(mode);
  };

  const effectiveRunner: 'hermes' | 'octop' | 'direct' =
    selectedRunner || session?.runner || health?.default_runner || 'hermes';

  const handleSelectRunner = async (next: 'hermes' | 'octop' | 'direct') => {
    setSelectedRunner(next);
    setRunnerMenuOpen(false);
    const label = next === 'hermes' ? 'Hermes Agent' : next === 'octop' ? 'Octop Harness' : 'Direct 直连';
    if (sessionId) {
      try {
        await api.updateSession(sessionId, { runner: next });
        setSession((prev) => (prev ? { ...prev, runner: next } : prev));
      } catch {
        // ignore
      }
    }
    setToast(`已切换执行引擎为 ${label}（统一记忆中枢与工作区文件无缝共享）`);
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
      setToolTraces({});
      return;
    }
    try {
      const detail = await api.getSession(sid);
      if (latestSessionIdRef.current !== sid) return;
      setSession(detail.session);
      setMessages(detail.messages);
      setApprovals(detail.approvals);
      setToolTraces(detail.tool_traces || {});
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
    } catch (err: any) {
      if (latestSessionIdRef.current !== sid) return;
      if (err?.status === 404 || err?.code === 'SESSION_NOT_FOUND') {
        setToast('');
        onInvalidSession?.(sid);
      }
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
    setToolTraces({});
    setShowScrollDown(false);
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

  const uploadLocalFiles = async (files: File[]) => {
    const list = files.filter(Boolean).slice(0, 6);
    if (!list.length) return;
    setUploading(true);
    try {
      const uploadedPaths: string[] = [];
      const notes: string[] = [];
      for (const f of list) {
        const res = await api.uploadFile(f, 'uploads');
        uploadedPaths.push(res.file.path);
        if (res.preview?.meta_note) notes.push(res.preview.meta_note);
      }
      setFileRefs((prev) => Array.from(new Set([...prev, ...uploadedPaths])));
      await refreshTree();
      setToast(`已上传并挂载 ${uploadedPaths.length} 个文件${notes.length ? `（${notes[0]}）` : ''}`);
      textareaRef.current?.focus();
    } catch (err: any) {
      setToast(err?.message || '文件上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (!dropped.length) return;
    await uploadLocalFiles(dropped);
  };

  const handlePasteFiles = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    const pasted: File[] = [];
    for (const item of Array.from(e.clipboardData?.items || [])) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pasted.push(f);
      }
    }
    if (pasted.length > 0) {
      e.preventDefault();
      void uploadLocalFiles(pasted);
    }
  };

  const handleSaveRefToKb = async (refPath: string) => {
    if (savingKbPath) return;
    setSavingKbPath(refPath);
    try {
      const curProj = projects.find((p) => p.id === session?.project_id);
      await api.saveFileToKb(refPath, curProj?.kb_space_id || '');
      setToast(`已将「${refPath.split('/').pop()}」存入${curProj?.kb_space_id ? '当前项目' : '个人'}知识库`);
    } catch (err: any) {
      setToast(err?.message || '存入知识库失败');
    } finally {
      setSavingKbPath('');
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

  const handleCopyText = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? '' : cur)), 1600);
    } catch {
      setToast('复制失败，请手动选中复制');
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const rawPrompt = (overridePrompt !== undefined ? overridePrompt : input).trim();
    const refsPreview = overridePrompt === undefined ? [...fileRefs] : [];
    const prompt = rawPrompt || (refsPreview.length > 0 ? '请帮我阅读并分析上传的文件内容，提取重点并给出建议。' : '');
    const targetSid = latestSessionIdRef.current;
    if (!prompt || !targetSid || live) return;
    const isFirstTurn = messages.length === 0;
    if (overridePrompt === undefined) setInput('');
    setMentionQuery(null);
    const refsToSend = refsPreview;
    if (overridePrompt === undefined) setFileRefs([]);
    setShowFilePicker(false);

    const tempId = `temp-${Date.now()}`;
    const tempUser: ChatMessage = {
      id: tempId,
      session_id: targetSid,
      task_id: '',
      run_id: '',
      role: 'user',
      content: prompt,
      refs: refsToSend,
      created_at: new Date().toISOString(),
    };
    isNearBottomRef.current = true;
    setShowScrollDown(false);
    setMessages((prev) => [...prev, tempUser]);
    window.requestAnimationFrame(() => scrollToBottom(true));

    try {
      const refRouteToSend = pendingRefRoute;
      if (pendingRefRoute) setPendingRefRoute('');
      // 发送用户所选引擎 + 模型 + 三层知识库 RAG 召回范围（严格绑定当前 targetSid，杜绝新建→发送串话竞态）
      const started = await api.sendMessage(
        targetSid,
        prompt,
        refsToSend,
        effectiveRunner,
        activeModel?.id || selectedModelKey || undefined,
        effectiveApprovalMode,
        kbScope,
        refRouteToSend,
      );
      if (latestSessionIdRef.current !== targetSid) return;
      // 给刚发送的用户气泡绑定 run_id，后续同步后端消息时复用同一 React key，彻底消除刷新闪烁
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, run_id: started.run_id } : m)),
      );

      const kbSources = Array.isArray(started.kb_sources) ? started.kb_sources : [];
      const initialTools = kbSources.length
        ? [
            {
              tool: `知识库召回（命中 ${kbSources.length} 条）`,
              phase: 'completed',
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
      streamBufRef.current.sessionId = targetSid;
      setLive(initialLive);

      const commitFinishedTurn = () => {
        const buf = streamBufRef.current;
        if (buf.finalizing) return;
        buf.finalizing = true;
        if (buf.rafId !== null) {
          window.cancelAnimationFrame(buf.rafId);
          buf.rafId = null;
        }
        const commitSid = buf.sessionId;
        const targetRunId = buf.runId;
        if (latestSessionIdRef.current !== commitSid) {
          setLive(null);
          return;
        }
        const prefetched = buf.prefetchedDetail;
        const finalText = buf.rawContent.trim();
        const finalReasoning = buf.rawReasoning.trim();

        // 在同一 React 渲染帧内原子落盘消息、工具轨迹并清除 live，彻底杜绝回复完成后消息消失/闪烁
        if (prefetched && prefetched.messages.some((m) => m.role === 'assistant' && m.run_id === targetRunId)) {
          setSession(prefetched.session);
          setMessages(prefetched.messages);
          setApprovals(prefetched.approvals);
          if (prefetched.tool_traces) setToolTraces(prefetched.tool_traces);
          setLive(null);
        } else {
          if (finalText) {
            const committedMsg: ChatMessage = {
              id: `run-assistant-${targetRunId}`,
              session_id: commitSid,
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
          loadSession(commitSid);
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
              const phase = String(ev.payload.phase || 'completed');
              const ok = Boolean(ev.payload.ok);
              const preview = ev.payload.preview
                ? String(ev.payload.preview)
                : ev.payload.summary
                  ? String(ev.payload.summary)
                  : undefined;
              // 工具完成事件原地更新对应的「执行中」条目，杜绝 2 次工具变成 4 条的重复堆叠
              if (phase === 'completed' || phase === 'done') {
                const idx = [...prev.tools]
                  .reverse()
                  .findIndex((t) => t.tool === toolName && t.phase === 'started');
                if (idx !== -1) {
                  const realIdx = prev.tools.length - 1 - idx;
                  const nextTools = [...prev.tools];
                  nextTools[realIdx] = {
                    ...nextTools[realIdx],
                    phase: 'completed',
                    ok,
                    preview: preview || nextTools[realIdx].preview,
                  };
                  return { ...prev, tools: nextTools };
                }
              }
              return {
                ...prev,
                tools: [
                  ...prev.tools,
                  {
                    tool: toolName,
                    phase: phase === 'done' ? 'completed' : phase,
                    ok,
                    preview,
                    args: ev.payload.args,
                  },
                ],
              };
            }
            if (ev.type === 'confirmation') {
              const cid = String(ev.payload.confirmation_id || '');
              const nextStatus = String(ev.payload.status || 'PENDING');
              // 沙箱内静默自动放行的常规动作计入折叠工具轨迹，不弹出醒目黄色告警卡片干扰心流
              if (ev.payload.auto_passed) {
                return {
                  ...prev,
                  tools: [
                    ...prev.tools,
                    {
                      tool: String(ev.payload.tool_name || 'sandbox'),
                      phase: 'completed',
                      ok: true,
                      preview: String(ev.payload.reason || ev.payload.title || '已自动放行'),
                    },
                  ],
                };
              }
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
            .getSession(targetSid)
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
          loadSession(targetSid);
        },
      );
    } catch (err: any) {
      if (err?.code === 'INSUFFICIENT_CREDITS' || err?.status === 402) {
        if (overridePrompt === undefined) setInput(prompt);
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        onOpenRecharge?.(err?.message || '积分余额不足，请先充值或兑换卡密后继续对话');
        return;
      }
      if (err?.status === 404 || err?.code === 'SESSION_NOT_FOUND') {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        if (overridePrompt === undefined) setInput(prompt);
        onInvalidSession?.(targetSid);
        return;
      }
      setToast(err?.message || '发送失败');
      loadSession(targetSid);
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

  const handleDecision = async (approvalId: string, decision: 'approve' | 'reject', sessionAuto = false) => {
    try {
      const res = await api.decideApproval(approvalId, decision, '', sessionAuto);
      if (res.session_auto_approve) {
        setApprovalMode('auto');
        localStorage.setItem('argiai_approval_mode', 'auto');
        localStorage.setItem('argiai_auto_risk_ack', '1');
        setSession((prev) => (prev ? { ...prev, approval_mode: 'auto' } : prev));
        setToast('已批准并切换为本会话全自动放行模式');
      }
      onApprovalsChanged();
      if (!live) loadSession(latestSessionIdRef.current);
    } catch (err: any) {
      setToast(err?.message || '审批操作失败');
    }
  };

  const handlePromoteTask = () => {
    if (!sessionId) return;
    setPromoteTitle(session?.title || '对话转入任务');
    setPromoteProjectId(session?.project_id || '');
    setPromoteFullCtx(true);
    setPromoteRunNow(false);
    setPromoteOpen(true);
  };

  const confirmPromoteTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || promoting) return;
    setPromoting(true);
    try {
      const res = await api.promoteSessionToTask(sessionId, {
        title: promoteTitle.trim() || session?.title || '对话转入任务',
        project_id: promoteProjectId,
        include_full_context: promoteFullCtx,
        run_immediately: promoteRunNow,
      });
      setPromoteOpen(false);
      onSessionMutated();
      setToast(`已转为正式任务：${res.task.title}${promoteProjectId ? '（已归属项目）' : ''}`);
      onPromotedToTask(res.task.id);
    } catch (err: any) {
      setToast(err?.message || '转任务失败');
    } finally {
      setPromoting(false);
    }
  };

  const handleBindProject = async (pid: string) => {
    if (!sessionId) return;
    try {
      await api.updateSession(sessionId, { project_id: pid });
      setSession((prev) => (prev ? { ...prev, project_id: pid } : prev));
      onSessionMutated();
      setToast(pid ? '已将当前对话归属至选定项目，后续对话将自动注入项目实时上下文' : '已取消对话的项目归属');
    } catch (err: any) {
      setToast(err?.message || '更新项目归属失败');
    }
  };

  const handleSaveMessageDeliverable = async (m: ChatMessage) => {
    const pid = session?.project_id || '';
    if (!pid || !m.content.trim() || savingDlvMsgId) return;
    setSavingDlvMsgId(m.id);
    try {
      const firstLine = m.content.replace(/^#+\s*/gm, '').trim().split('\n')[0] || session?.title || '助理产出交付物';
      const title = firstLine.replace(/[*`[\]]/g, '').trim().slice(0, 40) || '助理产出交付物';
      const res = await api.addProjectDeliverable(pid, {
        title,
        kind: 'chat_output',
        content: m.content,
        session_id: sessionId,
        post_to_session: false,
      });
      api.listProjects().then((r) => setProjects(r.items || [])).catch(() => {});
      setToast(`已归档至项目交付物「${res.deliverable.title}」v${res.deliverable.version}`);
    } catch (err: any) {
      setToast(err?.message || '归档交付物失败');
    } finally {
      setSavingDlvMsgId('');
    }
  };

  const activeProjectObj = useMemo(
    () => projects.find((p) => p.id === (session?.project_id || '')) || null,
    [projects, session?.project_id],
  );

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
                          ? 'bg-accent text-surface border-brand'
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
            {projects.length > 0 && sessionId && (
              <label className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-panel border border-line text-[11px] text-muted hover:border-brand/40">
                <FolderKanban className="w-3 h-3 text-brand shrink-0" />
                <select
                  value={session?.project_id || ''}
                  onChange={(e) => handleBindProject(e.target.value)}
                  className="bg-transparent text-ink text-[11px] outline-none cursor-pointer max-w-[140px] truncate"
                  title="将当前对话绑定到项目（自动注入项目进度、交付物与知识库）"
                >
                  <option value="">未归属项目</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {readOnly && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0">
                只读权限
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTeamCollabOpen(true)}
              disabled={readOnly}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-brand/30 bg-brand-soft/60 text-xs font-medium text-brand hover:bg-brand-soft transition disabled:opacity-40 cursor-pointer"
              title="组建多位数字员工并行协作并汇总交付"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden md:inline">数字员工团队</span>
            </button>
            <button
              onClick={handlePromoteTask}
              disabled={!sessionId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line text-xs text-ink hover:border-brand/40 hover:bg-brand-soft/40 transition disabled:opacity-40 cursor-pointer"
              title="将当前对话（含完整多轮上下文）转为正式任务"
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

        {/* Active Project Live Context Bar */}
        {activeProjectObj && (
          <div className="px-4 md:px-6 py-1.5 bg-panel/80 border-b border-line flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeProjectObj.color || '#1D4ED8' }}
              />
              <span className="font-semibold text-ink truncate">项目：{activeProjectObj.name}</span>
              <span className="text-muted hidden sm:inline">
                · {activeProjectObj.tasks_count || 0} 任务 · {activeProjectObj.deliverables_count || 0} 交付物
              </span>
              <span className="px-1.5 py-0.5 rounded bg-brand-soft text-brand font-medium">
                上下文实时注入中
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenProjects && (
                <button
                  type="button"
                  onClick={() => onOpenProjects(activeProjectObj.id)}
                  className="text-brand hover:underline font-medium cursor-pointer"
                >
                  进入项目工作区 →
                </button>
              )}
            </div>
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
            const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
            isNearBottomRef.current = dist < 120;
            setShowScrollDown(dist > 180 && (messages.length > 0 || Boolean(live)));
          }}
          className="flex-1 overflow-y-auto px-4 md:px-6 py-6 relative"
        >
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.length === 0 && !live && (
              <div className="py-12 space-y-6">
                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold tracking-tight text-ink">今天要处理什么工作？</h3>
                  <p className="text-xs text-muted">
                    输入 <code className="px-1 py-0.5 rounded bg-subtle text-ink font-mono">@</code> 引用工作区文件，或直接拖拽上传。
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                  {[
                    '列出当前工作区目录里的所有文件并做分类摘要',
                    '帮我起草一份本周项目推进计划并保存到 plan.md',
                    '检查我保存的长期记忆和偏好，给出今天的工作建议',
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => setInput(sample)}
                      className="p-3 rounded-lg bg-surface border border-line hover:bg-panel hover:border-ink/25 text-xs text-ink/90 leading-relaxed transition text-left cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, mIdx) => {
              const runTools = m.role === 'assistant' && m.run_id ? toolTraces[m.run_id] || [] : [];
              const prevUserPrompt =
                m.role === 'assistant'
                  ? [...messages.slice(0, mIdx)].reverse().find((x) => x.role === 'user')?.content || ''
                  : '';
              return (
              <div key={m.run_id ? `${m.role}-${m.run_id}` : m.id} className={`group/msg flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                {m.role === 'user' ? (
                  <div className="max-w-[88%] flex flex-col items-end gap-1">
                    <div className="bg-user-bubble text-user-bubble-ink border border-user-bubble-line rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed shadow-2xs">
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
                    <div className="opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 flex items-center gap-1 px-1 transition">
                      <button
                        type="button"
                        onClick={() => handleCopyText(m.id, m.content)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                        title="复制消息"
                      >
                        {copiedMsgId === m.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedMsgId === m.id ? '已复制' : '复制'}</span>
                      </button>
                      {!readOnly && !live && (
                        <button
                          type="button"
                          onClick={() => {
                            setInput(m.content);
                            textareaRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-muted hover:text-brand hover:bg-subtle cursor-pointer"
                          title="编辑并重发"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>编辑重发</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    {runTools.length > 0 && (
                      <details className="bg-panel/80 border border-line rounded-xl px-3.5 py-2 text-xs text-muted">
                        <summary className="cursor-pointer font-medium text-ink/80 select-none flex items-center gap-1.5 list-none">
                          <Wrench className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span>已执行 {runTools.length} 步工具 · 点击查看溯源</span>
                        </summary>
                        <div className="mt-2 space-y-1.5">
                          {runTools.map((t, tIdx) => (
                            <div key={tIdx} className="text-[11px] bg-surface border border-line rounded-lg px-2.5 py-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-medium text-ink truncate">{t.tool}</span>
                                <span className={t.ok ? 'text-emerald-600 shrink-0' : 'text-red-500 shrink-0'}>
                                  {t.auto_passed ? '已自动放行' : t.ok ? '成功' : '失败'}
                                </span>
                              </div>
                              {t.preview && <div className="mt-0.5 text-muted truncate font-mono">{t.preview}</div>}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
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
                    <div className="flex items-center gap-1.5 px-1">
                      <button
                        type="button"
                        onClick={() => handleCopyText(m.id, m.content)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
                      >
                        {copiedMsgId === m.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedMsgId === m.id ? '已复制' : '复制'}</span>
                      </button>
                      {!readOnly && !live && prevUserPrompt && (
                        <button
                          type="button"
                          onClick={() => handleSend(prevUserPrompt)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-muted hover:text-brand hover:bg-subtle transition cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>重新生成</span>
                        </button>
                      )}
                      {!readOnly && sessionId && (
                        <button
                          type="button"
                          onClick={handlePromoteTask}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-muted hover:text-brand hover:bg-subtle transition cursor-pointer"
                        >
                          <ListTodo className="w-3 h-3" />
                          <span>转为任务</span>
                        </button>
                      )}
                      {!readOnly && session?.project_id && (
                        <button
                          type="button"
                          disabled={savingDlvMsgId === m.id}
                          onClick={() => handleSaveMessageDeliverable(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-muted hover:text-brand hover:bg-subtle transition cursor-pointer disabled:opacity-50"
                          title="将该回复沉淀为本项目的新版本交付物"
                        >
                          <FileText className="w-3 h-3" />
                          <span>{savingDlvMsgId === m.id ? '归档中…' : '存为交付物'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              );
            })}

            {/* Persisted Pending Approvals — Human-Readable Card */}
            {!live &&
              pendingSessionApprovals.map((apr) => {
                const { targetPreview, riskLabel, techDetail } = extractApprovalSummary(apr.args);
                return (
                <div key={apr.id} className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink break-words">{apr.title}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-amber-500/20 text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                          {riskLabel} · 待确认
                        </span>
                      </div>
                      <p className="text-xs text-muted leading-relaxed">{apr.reason}</p>
                      {targetPreview && (
                        <pre className="p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink whitespace-pre-wrap break-all">
                          {targetPreview}
                        </pre>
                      )}
                      {techDetail && (
                        <details className="text-[11px] text-muted">
                          <summary className="cursor-pointer hover:text-ink select-none">查看技术细节</summary>
                          <pre className="mt-1.5 p-2 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                            {techDetail}
                          </pre>
                        </details>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      onClick={() => handleDecision(apr.id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-500" />
                      拒绝
                    </button>
                    {canAutoApprove && (
                      <button
                        onClick={() => handleDecision(apr.id, 'approve', true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-500/20 cursor-pointer"
                        title="批准本次并将当前会话切换为全自动放行，后续不再中断"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        本会话自动放行
                      </button>
                    )}
                    <button
                      onClick={() => handleDecision(apr.id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      批准本次
                    </button>
                  </div>
                </div>
                );
              })}

            {/* Live Streaming Turn */}
            {live && (
              <div className="space-y-2.5">
                {(!live.content || live.status === 'waiting_approval') && (
                  <div className="flex items-center gap-2 text-xs text-brand font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {live.status === 'waiting_approval'
                        ? '已触发高风险/外部操作确认，请决定是否放行...'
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
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-medium text-ink truncate">{t.tool}</span>
                              <span className={t.ok ? 'text-emerald-600 shrink-0' : 'text-red-500 shrink-0'}>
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

                {live.confirmations.map((c) => {
                  const { targetPreview, riskLabel, techDetail } = extractApprovalSummary(c.args);
                  return (
                  <div key={c.confirmation_id} className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink break-words">{c.title}</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap shrink-0 ${
                              c.status === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : c.status === 'APPROVED'
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-500/20 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {c.status === 'PENDING' ? `${riskLabel} · 待确认` : c.status === 'APPROVED' ? '已批准' : '已拒绝'}
                          </span>
                        </div>
                        {c.reason && <p className="text-xs text-muted leading-relaxed">{c.reason}</p>}
                        {targetPreview && (
                          <pre className="p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink whitespace-pre-wrap break-all">
                            {targetPreview}
                          </pre>
                        )}
                        {techDetail && (
                          <details className="text-[11px] text-muted">
                            <summary className="cursor-pointer hover:text-ink select-none">查看技术细节</summary>
                            <pre className="mt-1.5 p-2 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                              {techDetail}
                            </pre>
                          </details>
                        )}
                      </div>
                    </div>
                    {c.status === 'PENDING' && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'reject')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5 text-red-500" />
                          拒绝
                        </button>
                        {canAutoApprove && (
                          <button
                            onClick={() => handleDecision(c.confirmation_id, 'approve', true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            本会话自动放行
                          </button>
                        )}
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'approve')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          批准本次
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {showScrollDown && (
            <button
              type="button"
              onClick={() => {
                isNearBottomRef.current = true;
                setShowScrollDown(false);
                scrollToBottom(false);
              }}
              className="sticky bottom-3 left-1/2 -translate-x-1/2 mx-auto flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface border border-line shadow-lg text-xs text-ink hover:border-brand/50 hover:text-brand transition cursor-pointer z-20"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>回到底部</span>
            </button>
          )}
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
                    <span className="font-mono max-w-[200px] truncate" title={ref}>{ref.split('/').pop() || ref}</span>
                    <button
                      type="button"
                      disabled={savingKbPath === ref}
                      onClick={() => handleSaveRefToKb(ref)}
                      title="顺手沉淀到个人/项目知识库"
                      className="px-1.5 py-0.2 rounded-full bg-surface/80 border border-brand/20 text-[10px] text-brand hover:bg-brand hover:text-white transition cursor-pointer disabled:opacity-50"
                    >
                      {savingKbPath === ref ? '存入中…' : '存知识库'}
                    </button>
                    <button type="button" onClick={() => toggleFileRef(ref)} className="hover:opacity-70 cursor-pointer" title="移除附件">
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
                              ? 'bg-accent text-surface border-brand'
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

            <div className="bg-panel border border-line rounded-xl p-2.5 focus-within:border-ink/35 transition">
              <input
                ref={fileUploadInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.txt,.md,.csv,.tsv,.json,.yaml,.yml,.png,.jpg,.jpeg,.webp,.gif,.py,.ts,.tsx,.js,.jsx,.html,.css,.sql,.log"
                className="hidden"
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (chosen.length) void uploadLocalFiles(chosen);
                }}
              />
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                disabled={readOnly}
                onPaste={handlePasteFiles}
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
                placeholder={readOnly ? '当前角色为只读访客权限，仅支持浏览历史对话与工作区文件...' : '输入指令（Enter 发送，Shift+Enter 换行，支持点击上传、拖拽文件或直接 Ctrl/Cmd+V 粘贴截图）...'}
                className="w-full bg-transparent text-sm text-ink placeholder:text-muted resize-none px-1.5 py-1 focus:outline-none max-h-40 disabled:opacity-60"
              />

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 mt-1 border-t border-line/60">
                <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={readOnly || uploading}
                    onClick={() => fileUploadInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-brand/50 hover:text-brand transition cursor-pointer disabled:opacity-50 shrink-0"
                    title="上传本地文件或图片（支持 PDF / Word / Excel / PPT / 代码 / 截图粘贴）"
                  >
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" /> : <Paperclip className="w-3.5 h-3.5" />}
                    <span className="font-medium">{uploading ? '上传中' : '上传'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openFilePicker}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs transition cursor-pointer shrink-0 ${
                      showFilePicker ? 'bg-brand-soft text-brand font-medium' : 'text-muted hover:text-brand hover:bg-subtle'
                    }`}
                    title="引用工作区已有文件 (@文件)"
                  >
                    <AtSign className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">引用</span>
                  </button>

                  {/* Chat Model Selector Pill */}
                  <div className="relative min-w-0" ref={modelPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        const next = !modelMenuOpen;
                        setApprovalMenuOpen(false);
                        setKbMenuOpen(false);
                        setModelMenuOpen(next);
                        if (next) refreshModels();
                      }}
                      className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-brand/50 transition cursor-pointer disabled:opacity-50 max-w-[140px] sm:max-w-[210px]"
                      title={activeModel ? `${activeModel.provider_name} · ${activeModel.model_id}` : '选择对话模型'}
                    >
                      <ModelIcon
                        icon={activeModel?.icon || activeModel?.provider_icon || 'deepseek'}
                        size={15}
                      />
                      <span className="font-medium truncate">
                        {modelCatalog?.user_preferences?.source_mode === 'personal'
                          ? `个人 API${activeModel?.model_id ? ` · ${activeModel.model_id}` : ''}`
                          : activeModel?.display_name || '默认模型'}
                      </span>
                      {modelCatalog?.user_preferences?.source_mode === 'personal' ? (
                        <span
                          className="hidden sm:inline px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          title="当前使用个人自有 API（BYOK），免扣平台积分"
                        >
                          BYOK免积分
                        </span>
                      ) : modelCatalog?.user_preferences?.source_mode === 'tenant' || modelCatalog?.tenant_override ? (
                        <span
                          className="hidden sm:inline px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 bg-sky-500/15 text-sky-600 dark:text-sky-400"
                          title="当前使用企业自有 API，免扣个人积分"
                        >
                          企业API
                        </span>
                      ) : activeModel ? (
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
                      ) : null}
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
                        <div className="mt-1.5 pt-1.5 border-t border-line flex items-center justify-between gap-2 px-1">
                          <span className="text-[10px] text-muted">
                            来源：{modelCatalog?.user_preferences?.source_mode === 'personal' ? '个人 BYOK（免积分）' : modelCatalog?.user_preferences?.source_mode === 'tenant' ? '企业自有 API' : '平台积分'}
                            {' · '}策略：{modelCatalog?.user_preferences?.strategy || 'auto'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setModelMenuOpen(false);
                              onOpenSettings();
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline cursor-pointer shrink-0"
                          >
                            <KeyRound className="w-3 h-3" /> 自带 API / 策略
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Execution Engine Hot-Switcher (Hermes / Octop / Direct) */}
                  <div className="relative" ref={runnerPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        setModelMenuOpen(false);
                        setKbMenuOpen(false);
                        setApprovalMenuOpen(false);
                        setRunnerMenuOpen((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-brand/50 transition cursor-pointer disabled:opacity-50 shrink-0"
                      title="随时热切换执行引擎（Hermes / Octop / Direct），统一记忆库与文件无缝共享"
                    >
                      <Cpu className="w-3.5 h-3.5 text-brand shrink-0" />
                      <span className="font-medium whitespace-nowrap">
                        {effectiveRunner === 'octop' ? 'Octop' : effectiveRunner === 'direct' ? '直连' : 'Hermes'}
                      </span>
                      <ChevronDown className="w-3 h-3 text-muted shrink-0" />
                    </button>

                    {runnerMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-72 max-w-[88vw] bg-surface border border-line rounded-2xl shadow-2xl p-2 z-40 space-y-1">
                        <div className="px-2 py-1 text-[11px] font-semibold text-ink border-b border-line mb-1 flex items-center justify-between">
                          <span>执行引擎热切换</span>
                          <span className="text-[10px] text-emerald-600 font-normal">记忆零丢失</span>
                        </div>
                        {[
                          { id: 'hermes' as const, label: 'Hermes Agent', desc: '自主执行、沙箱终端与技能进化（MIT）' },
                          { id: 'octop' as const, label: 'Octop Harness', desc: '状态图协作引擎，支持对接腾讯 Octop Sidecar（MIT）' },
                          { id: 'direct' as const, label: 'Direct 直连', desc: '低延迟多模态看图、租户隔离与 BYOK 通道' },
                        ].map((eng) => {
                          const on = effectiveRunner === eng.id;
                          return (
                            <button
                              key={eng.id}
                              type="button"
                              onClick={() => void handleSelectRunner(eng.id)}
                              className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                                on ? 'bg-brand-soft/80 text-brand' : 'text-ink hover:bg-panel'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold">{eng.label}</div>
                                <div className="text-[10.5px] text-muted leading-snug mt-0.5">{eng.desc}</div>
                              </div>
                              {on && <Check className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 3-Tier Knowledge Base RAG Scope Popover */}
                  <div className="relative" ref={kbPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        setModelMenuOpen(false);
                        setApprovalMenuOpen(false);
                        setKbMenuOpen((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs border transition cursor-pointer disabled:opacity-50 shrink-0 ${
                        kbScope === 'off'
                          ? 'bg-panel border-line text-muted'
                          : 'bg-brand-soft/60 border-brand/25 text-brand'
                      }`}
                      title={`知识库召回范围：${activeKbDef.label}`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-medium whitespace-nowrap hidden sm:inline">{activeKbDef.shortLabel}</span>
                      <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                    </button>

                    {kbMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-64 max-w-[88vw] bg-surface border border-line rounded-2xl shadow-2xl p-2 z-40 space-y-0.5">
                        <div className="px-2 py-1 text-[11px] font-semibold text-ink border-b border-line mb-1">
                          知识库召回范围
                        </div>
                        {KB_SCOPE_OPTIONS.map((opt) => {
                          const selected = kbScope === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setKbScope(opt.id);
                                localStorage.setItem('argiai_kb_scope', opt.id);
                                setKbMenuOpen(false);
                              }}
                              className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                                selected ? 'bg-brand-soft/80 text-brand' : 'text-ink hover:bg-panel'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold">{opt.label}</div>
                                <div className="text-[10.5px] text-muted leading-snug mt-0.5">{opt.desc}</div>
                              </div>
                              {selected && <Check className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Approval Mode Selector Pill */}
                  <div className="relative" ref={approvalPickerRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        setModelMenuOpen(false);
                        setKbMenuOpen(false);
                        setApprovalMenuOpen((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs border transition cursor-pointer disabled:opacity-50 shrink-0 ${activeApprovalDef.badgeClass}`}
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
                      onClick={() => handleSend()}
                      disabled={readOnly || (!input.trim() && fileRefs.length === 0) || !sessionId}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent text-surface dark:bg-brand dark:text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 transition cursor-pointer shrink-0"
                      title={readOnly ? '只读权限不可发送' : '发送 (Enter)'}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>发送</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* One-time Risk-Accepted Auto-Approve Confirmation Modal */}
      {riskModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="开启全自动放行确认"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          onClick={() => setRiskModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">开启「全自动放行（风险自担）」？</h3>
                <p className="text-xs text-muted leading-relaxed">
                  开启后，Agent 将在你的隔离工作区内自主完成全部文件读写、脚本执行与工具调用，全程零打断。外部写入、文件删除及相应模型积分消耗的风险由本人自行判断承担，你随时可以在底栏切回「关键确认」或「每步确认」。
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRiskModalOpen(false)}
                className="px-3.5 py-1.5 rounded-full border border-line text-xs text-muted hover:text-ink cursor-pointer"
              >
                暂不开启
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('argiai_auto_risk_ack', '1');
                  void commitApprovalMode('auto');
                }}
                className="px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
              >
                我已了解并开启全自动
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch 3 · 转为正式任务弹窗（可选归属项目 + 完整多轮上下文摘录） */}
      {promoteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPromoteOpen(false);
          }}
        >
          <form onSubmit={confirmPromoteTask} className="bg-surface border border-line rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">将当前对话转为正式任务</h3>
              <button type="button" onClick={() => setPromoteOpen(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs space-y-1">
              <span className="text-muted font-medium">任务标题 *</span>
              <input
                required
                value={promoteTitle}
                onChange={(e) => setPromoteTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="text-muted font-medium">归属项目（完成后自动沉淀为项目交付物并回流原对话）</span>
              <select
                value={promoteProjectId}
                onChange={(e) => setPromoteProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              >
                <option value="">暂不绑定项目</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 text-ink cursor-pointer">
                <input type="checkbox" checked={promoteFullCtx} onChange={(e) => setPromoteFullCtx(e.target.checked)} />
                <span>携带完整多轮对话上下文摘要（不再只截取最后一句）</span>
              </label>
              <label className="flex items-center gap-2 text-ink cursor-pointer">
                <input type="checkbox" checked={promoteRunNow} onChange={(e) => setPromoteRunNow(e.target.checked)} />
                <span>创建后立即后台异步执行</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPromoteOpen(false)} className="px-4 py-1.5 rounded-xl border border-line text-xs cursor-pointer">
                取消
              </button>
              <button type="submit" disabled={promoting} className="px-4 py-1.5 rounded-xl bg-accent text-surface text-xs font-semibold cursor-pointer">
                {promoting ? '正在创建…' : '确认转为任务'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch 4 · 数字员工团队（多智能体协作）弹窗 */}
      <TeamCollabModal
        open={teamCollabOpen}
        onClose={() => setTeamCollabOpen(false)}
        projectId={session?.project_id || ''}
        sessionId={sessionId}
        defaultGoal={input.trim() || (session?.title && session.title !== '新对话' ? session.title : '')}
        onCompleted={() => {
          if (sessionId) loadSession(sessionId);
          onSessionMutated();
        }}
      />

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
