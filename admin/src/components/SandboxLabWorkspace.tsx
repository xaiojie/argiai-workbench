import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Download,
  Eye,
  FileCode2,
  FileDiff,
  Folder,
  Hammer,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, formatTime, Modal } from './UiKit';
import { MarkdownContent } from './MarkdownContent';

const RULE_CATEGORIES: Record<string, { label: string; tone: 'blue' | 'red' | 'green' | 'amber' | 'default' }> = {
  architecture: { label: '架构框架', tone: 'blue' },
  redline: { label: '安全红线', tone: 'red' },
  ui_design: { label: 'UI 规范', tone: 'green' },
  coding: { label: '开发规范', tone: 'amber' },
  memory: { label: '产品记忆', tone: 'default' },
};

const SCOPE_PRESETS = [
  { path: 'backend/app', label: '后端核心' },
  { path: 'frontend/src', label: 'AI 工作台' },
  { path: 'im/src', label: 'Argi IM' },
  { path: 'community/src', label: '阿吉社区' },
  { path: 'admin/src', label: '管理后台' },
  { path: 'docs', label: '技术文档' },
];

const QUICK_PROMPTS = [
  {
    title: '修改工作台新对话欢迎标题',
    goal: '把工作台新对话的欢迎标题改成「今天想一起推进哪件事？」',
    scopes: ['backend/app', 'frontend/src', 'im/src', 'community/src', 'admin/src', 'docs'],
  },
  {
    title: '项目卡片补充完成进度展示',
    goal: '给工作台左侧的项目列表卡片加上任务完成进度展示，保持商务蓝简洁风格',
    scopes: ['backend/app', 'frontend/src', 'im/src', 'community/src', 'admin/src', 'docs'],
  },
  {
    title: '调整登录页副标题文案',
    goal: '把工作台登录页的欢迎副标题改得更简洁专业一些',
    scopes: ['backend/app', 'frontend/src', 'im/src', 'community/src', 'admin/src', 'docs'],
  },
];

const PREVIEW_PORTALS = [
  { id: 'workbench' as const, label: 'AI 工作台', liveUrl: '/workbench/' },
  { id: 'community' as const, label: '阿吉社区', liveUrl: '/' },
  { id: 'im' as const, label: 'Argi IM', liveUrl: '/im/' },
];

const RUN_STATUS_META: Record<string, { label: string; cls: string }> = {
  queued: { label: '准备沙箱', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  running: { label: '沙箱演进中', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
  ready_for_review: { label: '待审阅', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
  approved: { label: '已批准', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  discarded: { label: '已废弃', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
  failed: { label: '失败', cls: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300' },
};

const SPLIT_MIN_PCT = 24;
const SPLIT_MAX_PCT = 72;

export const SandboxLabWorkspace: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onSwitchPromptEvo?: () => void;
  onSwitchBenchmark?: () => void;
}> = ({ me, onToast, fullscreen = false, onToggleFullscreen, onSwitchPromptEvo, onSwitchBenchmark }) => {
  const [overview, setOverview] = useState<any>(null);
  const [rules, setRules] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [selectedRun, setSelectedRun] = useState<any>(null);

  // Resizable & Collapsible Split-Pane Layout (persisted like Workbench)
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [leftPct, setLeftPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem('argiai_evolab_left_pct'));
    return Number.isFinite(saved) && saved >= SPLIT_MIN_PCT && saved <= SPLIT_MAX_PCT ? saved : 42;
  });
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => localStorage.getItem('argiai_evolab_left_collapsed') === '1');
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(() => localStorage.getItem('argiai_evolab_right_collapsed') === '1');
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Right pane mode: Preview | Diff | Code Explorer | Security Checks
  const [rightTab, setRightTab] = useState<'preview' | 'diff' | 'code' | 'checks'>('preview');
  const [previewPortal, setPreviewPortal] = useState<'workbench' | 'community' | 'im'>('workbench');
  const [previewSource, setPreviewSource] = useState<'sandbox' | 'live'>('sandbox');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [buildingPreview, setBuildingPreview] = useState(false);

  // Drawers & Modals (ALL low-frequency settings tucked cleanly away)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [scopePopoverOpen, setScopePopoverOpen] = useState(false);
  const scopePopRef = useRef<HTMLDivElement | null>(null);

  // Code Explorer state (Right tab 'code')
  const [treePath, setTreePath] = useState('');
  const [treeItems, setTreeItems] = useState<Array<{ name: string; path: string; type: 'dir' | 'file'; size: number }>>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [activeFile, setActiveFile] = useState<{ path: string; content: string; truncated: boolean } | null>(null);

  // Rule Editor Modal
  const [ruleEditOpen, setRuleEditOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState('');
  const [ruleCategory, setRuleCategory] = useState('coding');
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleContent, setRuleContent] = useState('');
  const [rulePriority, setRulePriority] = useState(85);

  // External Model & Baseline Config
  const [cfgForm, setCfgForm] = useState<Record<string, any>>({});
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<any>(null);
  const [syncingBaseline, setSyncingBaseline] = useState(false);

  // Conversational Composer state (default all 6 scopes so natural plain-language edits across any portal work out of the box)
  const [promptInput, setPromptInput] = useState('');
  const [runScopes, setRunScopes] = useState<string[]>([
    'backend/app',
    'frontend/src',
    'im/src',
    'community/src',
    'admin/src',
    'docs',
  ]);
  const [launching, setLaunching] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [copiedDiff, setCopiedDiff] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastBuiltStampRef = useRef<string>('');

  // Persist pane state
  useEffect(() => {
    localStorage.setItem('argiai_evolab_left_pct', String(Math.round(leftPct)));
  }, [leftPct]);

  useEffect(() => {
    localStorage.setItem('argiai_evolab_left_collapsed', leftCollapsed ? '1' : '0');
  }, [leftCollapsed]);

  useEffect(() => {
    localStorage.setItem('argiai_evolab_right_collapsed', rightCollapsed ? '1' : '0');
  }, [rightCollapsed]);

  // Smooth mouse drag handler for split resizer (protected against iframe mouse capture)
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: MouseEvent) => {
      const box = splitContainerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((e.clientX - box.left) / box.width) * 100;
      setLeftPct(Math.max(SPLIT_MIN_PCT, Math.min(SPLIT_MAX_PCT, pct)));
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingSplit]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (scopePopRef.current && !scopePopRef.current.contains(e.target as Node)) {
        setScopePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const syncPreviewFromRun = useCallback((runObj: any, autoSwitch = false) => {
    const pinfo = runObj?.preview_info;
    const builtList: any[] = (pinfo?.previews || []).filter((x: any) => x.ok && x.url);
    if (builtList.length > 0) {
      const first = builtList[0];
      const stamp = `${runObj.id}:${first.portal}:${first.built_at}`;
      if (first.portal === 'workbench' || first.portal === 'community' || first.portal === 'im') {
        setPreviewPortal(first.portal);
      }
      setPreviewSource('sandbox');
      if (autoSwitch && stamp !== lastBuiltStampRef.current) {
        lastBuiltStampRef.current = stamp;
        setRightTab('preview');
        setRightCollapsed(false);
        setPreviewNonce((n) => n + 1);
      }
    } else if ((pinfo?.html_files || []).length > 0) {
      setPreviewSource('sandbox');
      if (autoSwitch) {
        setRightTab('preview');
        setRightCollapsed(false);
        setPreviewNonce((n) => n + 1);
      }
    }
  }, []);

  const loadAll = useCallback(async (keepSelection = true) => {
    try {
      const [ov, rl, rn] = await Promise.all([
        adminApi.getEvoLabOverview(),
        adminApi.listEvoLabRules(),
        adminApi.listEvoLabRuns(),
      ]);
      setOverview(ov);
      setCfgForm(ov.config || {});
      setRules(rl.items || []);
      const rlist = rn.items || [];
      setRuns(rlist);
      if (!keepSelection || !selectedRunId) {
        if (rlist.length > 0) {
          setSelectedRunId(rlist[0].id);
          setSelectedRun(rlist[0]);
          syncPreviewFromRun(rlist[0], false);
        }
      } else {
        const hit = rlist.find((x: any) => x.id === selectedRunId);
        if (hit) {
          setSelectedRun(hit);
          syncPreviewFromRun(hit, false);
        }
      }
    } catch (err: any) {
      onToast(err?.message || '加载沙箱研发实验室失败', false);
    }
  }, [onToast, selectedRunId, syncPreviewFromRun]);

  const loadTree = useCallback(async (path = '') => {
    setTreeLoading(true);
    try {
      const res = await adminApi.getEvoLabRepoTree(path);
      setTreePath(res.path || '');
      setTreeItems(res.items || []);
    } catch (err: any) {
      onToast(err?.message || '读取源码目录失败', false);
    } finally {
      setTreeLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (me.is_super_admin) {
      void loadAll(false);
      void loadTree('');
    }
  }, [me.is_super_admin]);

  const hasActiveRun = useMemo(
    () => runs.some((r) => r.status === 'queued' || r.status === 'running'),
    [runs],
  );

  useEffect(() => {
    if (!hasActiveRun) return;
    const timer = window.setInterval(async () => {
      try {
        const rn = await adminApi.listEvoLabRuns();
        const list = rn.items || [];
        setRuns(list);
        if (selectedRunId) {
          const hit = list.find((x: any) => x.id === selectedRunId);
          if (hit) {
            setSelectedRun(hit);
            if (hit.status === 'ready_for_review') {
              const hasBuilt = (hit.preview_info?.previews || []).some((x: any) => x.ok);
              const hasHtml = (hit.preview_info?.html_files || []).length > 0;
              if (hasBuilt || hasHtml) {
                syncPreviewFromRun(hit, true);
              } else if (hit.diff_text) {
                setRightTab('diff');
              }
            }
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActiveRun, selectedRunId, syncPreviewFromRun]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [selectedRun?.id, selectedRun?.turns?.length, selectedRun?.steps?.length, selectedRun?.status]);

  if (!me.is_super_admin) {
    return (
      <div className="p-8 rounded-2xl border border-line bg-surface text-center space-y-2 max-w-lg mx-auto mt-10">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <div className="text-sm font-bold text-ink">仅平台超级管理员可访问独立沙箱研发实验室</div>
        <p className="text-xs text-muted">
          普通租户管理员可切换至「提示词进化」优化数字员工提示词与技能。
        </p>
      </div>
    );
  }

  const submitPrompt = async (customText?: string, customTitle?: string, customScopes?: string[]) => {
    const goalText = (customText ?? promptInput).trim();
    if (!goalText || launching) return;
    const effectiveScopes = (customScopes?.length ? customScopes : runScopes).length
      ? (customScopes?.length ? customScopes : runScopes)
      : ['backend/app', 'frontend/src', 'im/src', 'community/src', 'admin/src', 'docs'];

    setLaunching(true);
    try {
      // 在当前活跃会话内追问：直接复用同一个隔离沙箱继续修改，绝不重开新记录
      if (selectedRun && selectedRun.status !== 'discarded' && !customTitle) {
        if (selectedRun.status === 'queued' || selectedRun.status === 'running') {
          onToast('上一条指令还在执行中，请稍候片刻再发下一条', false);
          return;
        }
        const res = await adminApi.continueEvoLabRun(selectedRun.id, {
          message: goalText,
          scope_paths: effectiveScopes,
        });
        if (!customText) setPromptInput('');
        setSelectedRun(res.item);
        await loadAll(true);
        return;
      }

      const title = (customTitle || goalText.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 36)).trim() || '沙箱研发对话';
      const res = await adminApi.startEvoLabRun({
        title,
        goal: goalText,
        scope_paths: effectiveScopes,
      });
      if (!customText) setPromptInput('');
      setSelectedRunId(res.item.id);
      setSelectedRun(res.item);
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '启动沙箱研发失败', false);
    } finally {
      setLaunching(false);
    }
  };

  const handleCancelRun = async () => {
    if (!selectedRun?.id) return;
    try {
      const res = await adminApi.cancelEvoLabRun(selectedRun.id);
      setSelectedRun(res.item);
      onToast('已中止本轮执行，可直接重新发送');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '中止失败', false);
    }
  };

  const handleRollbackTurn = async () => {
    if (!selectedRun?.id || rollingBack) return;
    if (!window.confirm('确认撤回上一轮沙箱代码修改并自动刷新预览？')) return;
    setRollingBack(true);
    try {
      const res = await adminApi.rollbackEvoLabRun(selectedRun.id);
      setSelectedRun(res.item);
      setPreviewNonce((n) => n + 1);
      onToast('已撤回上一轮沙箱改动并同步更新 Diff 与预览');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '撤回失败', false);
    } finally {
      setRollingBack(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt();
    }
  };

  const handleBuildSandboxPreview = async (portal: 'workbench' | 'im' | 'community' | 'admin' = previewPortal) => {
    if (!selectedRun?.id || buildingPreview) return;
    setBuildingPreview(true);
    try {
      const res = await adminApi.buildEvoLabPreview(selectedRun.id, portal);
      if (res.item) {
        setSelectedRun(res.item);
      }
      if (res.preview?.ok) {
        setPreviewSource('sandbox');
        setRightTab('preview');
        setPreviewNonce((n) => n + 1);
        onToast(`沙箱预览构建成功（${(res.preview.ms / 1000).toFixed(1)}s），已刷新右侧为沙箱新版本`);
      } else {
        onToast(`沙箱构建失败：${res.preview?.error || '未知错误'}`, false);
      }
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '构建沙箱预览失败', false);
    } finally {
      setBuildingPreview(false);
    }
  };

  const toggleScope = (p: string) => {
    setRunScopes((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const openNewRule = () => {
    setEditingRuleId('');
    setRuleCategory('coding');
    setRuleTitle('');
    setRuleContent('');
    setRulePriority(85);
    setRuleEditOpen(true);
  };

  const openEditRule = (r: any) => {
    setEditingRuleId(r.id);
    setRuleCategory(r.category || 'coding');
    setRuleTitle(r.title || '');
    setRuleContent(r.content || '');
    setRulePriority(Number(r.priority || 80));
    setRuleEditOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRuleId) {
        await adminApi.updateEvoLabRule(editingRuleId, {
          category: ruleCategory,
          title: ruleTitle.trim(),
          content: ruleContent.trim(),
          priority: rulePriority,
        });
        onToast('固化规范已更新');
      } else {
        await adminApi.createEvoLabRule({
          category: ruleCategory,
          title: ruleTitle.trim(),
          content: ruleContent.trim(),
          priority: rulePriority,
          enabled: true,
        });
        onToast('已新增固化规范');
      }
      setRuleEditOpen(false);
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApi.saveEvoLabConfig(cfgForm);
      setCfgForm(res.config);
      setCfgOpen(false);
      onToast('实验室配置已保存');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    }
  };

  const handleProbeModel = async () => {
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await adminApi.probeEvoLabModel(cfgForm);
      setProbeResult(res);
      onToast(res.ok ? `连通成功（${res.model} · ${res.ms}ms）` : `连通失败：${res.error}`, res.ok);
    } catch (err: any) {
      setProbeResult({ ok: false, error: err?.message || '探测失败' });
    } finally {
      setProbing(false);
    }
  };

  const handleSyncBaseline = async () => {
    setSyncingBaseline(true);
    try {
      const res = await adminApi.syncEvoLabBaseline();
      onToast(`源码基线已同步：${res.baseline?.base_commit || 'latest'}`);
      await loadAll(true);
      await loadTree('');
    } catch (err: any) {
      onToast(err?.message || '同步失败', false);
    } finally {
      setSyncingBaseline(false);
    }
  };

  const handleDownloadPatch = async (run: any) => {
    try {
      const text = await adminApi.downloadEvoLabPatch(run.id);
      const blob = new Blob([text], { type: 'text/x-diff;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `argiai-evo-${run.id}.patch`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast(`已下载补丁 argiai-evo-${run.id}.patch`);
    } catch (err: any) {
      onToast(err?.message || '下载补丁失败', false);
    }
  };

  const handleReviewRun = async (run: any, decision: 'approve' | 'discard') => {
    const tip = decision === 'approve' ? '标记批准（导出补丁手动合并）' : '废弃并清理沙箱';
    if (!window.confirm(`确认将「${run.title}」${tip}？`)) return;
    try {
      const res = await adminApi.reviewEvoLabRun(run.id, decision);
      setSelectedRun(res.item);
      onToast(decision === 'approve' ? '已人工批准该补丁' : '已废弃并清理隔离目录');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '操作失败', false);
    }
  };

  const handleDeleteRun = async (run: any) => {
    if (!window.confirm(`确认删除记录「${run.title}」？`)) return;
    try {
      await adminApi.deleteEvoLabRun(run.id);
      if (selectedRunId === run.id) {
        setSelectedRunId('');
        setSelectedRun(null);
      }
      await loadAll(false);
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const openFile = async (rel: string) => {
    try {
      const res = await adminApi.getEvoLabRepoFile(rel);
      setActiveFile(res);
    } catch (err: any) {
      onToast(err?.message || '读取文件失败', false);
    }
  };

  const parentDir = treePath.includes('/') ? treePath.slice(0, treePath.lastIndexOf('/')) : '';
  const diffLines = useMemo(() => String(selectedRun?.diff_text || '').split('\n'), [selectedRun?.diff_text]);
  const activePortalObj = PREVIEW_PORTALS.find((p) => p.id === previewPortal) || PREVIEW_PORTALS[0];
  const activeModelLabel = overview?.config?.model_source === 'external'
    ? (overview?.config?.external_model || '外接大模型')
    : '平台默认模型';

  // Resolve current preview target: REAL sandbox build vs standalone sandbox HTML vs live baseline
  const builtPreviews: any[] = selectedRun?.preview_info?.previews || [];
  const activeSandboxBuild = builtPreviews.find((p) => p.portal === previewPortal && p.ok && p.url) || null;
  const standaloneHtmls: string[] = selectedRun?.preview_info?.html_files || [];
  const authTok = (localStorage.getItem('argiai_auth_token') || localStorage.getItem('argiai_token') || '').trim();

  const isShowingSandboxBuild = Boolean(
    previewSource === 'sandbox' && (activeSandboxBuild || standaloneHtmls.length > 0),
  );

  const iframeSrc = useMemo(() => {
    if (previewSource === 'sandbox' && activeSandboxBuild) {
      const sep = activeSandboxBuild.url.includes('?') ? '&' : '?';
      return `${activeSandboxBuild.url}${sep}token=${encodeURIComponent(authTok)}&v=${encodeURIComponent(activeSandboxBuild.built_at || '')}_${previewNonce}`;
    }
    if (previewSource === 'sandbox' && standaloneHtmls.length > 0 && selectedRun?.id) {
      return `/api/evo-lab/runs/${encodeURIComponent(selectedRun.id)}/preview-html?path=${encodeURIComponent(standaloneHtmls[0])}&token=${encodeURIComponent(authTok)}&v=${previewNonce}`;
    }
    return `${activePortalObj.liveUrl}${activePortalObj.liveUrl.includes('?') ? '&' : '?'}_v=${previewNonce}`;
  }, [previewSource, activeSandboxBuild, standaloneHtmls, selectedRun?.id, authTok, previewNonce, activePortalObj.liveUrl]);

  const collapseLeft = () => {
    setLeftCollapsed(true);
    setRightCollapsed(false);
  };
  const collapseRight = () => {
    setRightCollapsed(true);
    setLeftCollapsed(false);
  };

  return (
    <div className="h-full flex flex-col bg-surface border border-line rounded-xl overflow-hidden shadow-xs relative">
      {/* Transparent overlay during drag so iframe never steals mousemove */}
      {draggingSplit && <div className="fixed inset-0 z-50 cursor-col-resize select-none" />}

      {/* SINGLE ULTRA-SLIM TOP TOOLBAR (48px) */}
      <header className="h-12 px-3.5 border-b border-line bg-surface flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {fullscreen && onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              title="返回管理后台导航"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">后台</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="隔离沙箱就绪 · 生产零接触" />
            <span className="text-sm font-bold text-ink truncate">进化实验室</span>
            <span className="hidden md:inline text-[11px] text-muted px-2 py-0.5 rounded-md bg-panel border border-line">
              沙箱隔离 · 真编译预览
            </span>
          </div>

          {onSwitchPromptEvo && (
            <div className="hidden sm:inline-flex items-center p-0.5 rounded-lg bg-panel border border-line ml-1">
              <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-surface text-blue-700 dark:text-blue-400 shadow-xs">
                沙箱研发
              </span>
              <button
                type="button"
                onClick={onSwitchPromptEvo}
                className="px-2.5 py-1 rounded-md text-[11px] text-muted hover:text-ink cursor-pointer"
              >
                提示词进化
              </button>
              {onSwitchBenchmark && (
                <button
                  type="button"
                  onClick={onSwitchBenchmark}
                  className="px-2.5 py-1 rounded-md text-[11px] text-muted hover:text-ink cursor-pointer"
                >
                  引擎评测
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Low-frequency Config & History Neatly Tucked Away */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-ink hover:bg-subtle border border-transparent hover:border-line cursor-pointer"
            title="历史沙箱研发记录"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">历史</span>
            {runs.length > 0 && (
              <span className="px-1.5 rounded-full bg-panel border border-line text-[10px] text-muted">{runs.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setRulesDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-ink hover:bg-subtle border border-transparent hover:border-line cursor-pointer"
            title="固化的开发规范与架构记忆"
          >
            <BookMarked className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="hidden sm:inline">规范记忆</span>
            <span className="px-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-medium">
              {overview?.enabled_rules_count ?? rules.filter((r) => r.enabled).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProbeResult(null);
              setCfgOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-ink hover:bg-subtle border border-transparent hover:border-line cursor-pointer"
            title="外接大模型与源码基线设置"
          >
            <Settings2 className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">设置</span>
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              title={fullscreen ? '退出全屏' : '全屏专注模式'}
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {/* MAIN RESIZABLE & COLLAPSIBLE 2-PANE WORKSPACE */}
      <div ref={splitContainerRef} className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT RAIL WHEN COLLAPSED */}
        {leftCollapsed ? (
          <div className="w-10 shrink-0 border-r border-line bg-panel/60 flex flex-col items-center py-3 gap-3">
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              className="p-1.5 rounded-lg text-muted hover:text-blue-600 hover:bg-surface cursor-pointer"
              title="展开左侧研发对话"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-medium text-muted [writing-mode:vertical-rl] tracking-widest select-none">
              研发对话
            </span>
          </div>
        ) : (
          /* LEFT PANE: CONVERSATIONAL R&D STREAM + CLEAN COMPOSER */
          <section
            style={{ width: rightCollapsed ? '100%' : `${leftPct}%` }}
            className="flex flex-col min-h-0 min-w-0 bg-surface shrink-0"
          >
            {/* Sub-bar inside chat */}
            <div className="h-10 px-3.5 border-b border-line flex items-center justify-between gap-2 shrink-0 bg-panel/30">
              <span className="text-xs font-semibold text-ink truncate">
                {selectedRun ? selectedRun.title : '新研发对话'}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRunId('');
                    setSelectedRun(null);
                    setPromptInput('');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 新对话
                </button>
                <button
                  type="button"
                  onClick={collapseLeft}
                  className="p-1 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                  title="收起左侧对话栏"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Chat Thread */}
            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
              {!selectedRun ? (
                <div className="h-full flex flex-col justify-center max-w-md mx-auto space-y-5 py-6">
                  <div className="space-y-1.5 text-center">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto border border-blue-200/70 dark:border-blue-800/60">
                      <Code2 className="w-5 h-5" />
                    </div>
                    <h2 className="text-base font-bold text-ink">在隔离沙箱里直接对话改代码</h2>
                    <p className="text-xs text-muted leading-relaxed">
                      改完前端源码会自动在沙箱里编译（约 5 秒），右侧立即刷新出你刚改好的新界面，线上正式站点不受任何影响。
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-muted px-0.5">点一条试试看：</div>
                    {QUICK_PROMPTS.map((qp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setRunScopes(qp.scopes);
                          setPromptInput(qp.goal);
                        }}
                        className="w-full text-left p-3 rounded-xl border border-line bg-panel/40 hover:bg-panel hover:border-blue-500/40 transition cursor-pointer space-y-0.5"
                      >
                        <div className="text-xs font-semibold text-ink">{qp.title}</div>
                        <div className="text-[11px] text-muted line-clamp-1">{qp.goal}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-5 min-w-0">
                  {((selectedRun.turns && selectedRun.turns.length > 0)
                    ? selectedRun.turns
                    : [
                        {
                          turn_id: 'T1',
                          idx: 1,
                          user_message: selectedRun.goal,
                          assistant_reply: selectedRun.plan_summary,
                          status: selectedRun.status,
                          steps: selectedRun.steps || [],
                          changed_files: selectedRun.changed_files || [],
                          error_text: selectedRun.error_text || '',
                        },
                      ]
                  ).map((turn: any, tIdx: number, allTurns: any[]) => {
                    const isLatestTurn = tIdx === allTurns.length - 1;
                    const tSteps = isLatestTurn && (selectedRun.status === 'queued' || selectedRun.status === 'running')
                      ? (selectedRun.steps || turn.steps || [])
                      : (turn.steps || []);
                    const tRunning = isLatestTurn && (selectedRun.status === 'queued' || selectedRun.status === 'running');
                    const tFailed = turn.status === 'failed' || (isLatestTurn && selectedRun.status === 'failed');
                    const tRolledBack = turn.status === 'rolled_back';
                    return (
                      <div key={turn.turn_id || tIdx} className={`space-y-3 min-w-0 ${tRolledBack ? 'opacity-50' : ''}`}>
                        {/* User Message Bubble */}
                        <div className="flex justify-end">
                          <div className="max-w-[90%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs leading-relaxed whitespace-pre-wrap break-words">
                            {turn.user_message}
                          </div>
                        </div>

                        {/* Assistant / Sandbox Agent Reply Card */}
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-ink">沙箱研发 Agent</span>
                              {allTurns.length > 1 && (
                                <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-[10px] text-muted">
                                  第 {turn.idx || tIdx + 1} 轮
                                </span>
                              )}
                              {tRolledBack ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                  已撤回
                                </span>
                              ) : isLatestTurn ? (
                                <>
                                  <span className={`px-2 py-0.5 rounded-full font-medium ${(RUN_STATUS_META[selectedRun.status] || { cls: 'bg-panel text-muted' }).cls}`}>
                                    {(RUN_STATUS_META[selectedRun.status] || { label: selectedRun.status }).label}
                                  </span>
                                  {tRunning && (
                                    <button
                                      type="button"
                                      onClick={() => void handleCancelRun()}
                                      className="px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 text-[10px] font-medium cursor-pointer"
                                      title="手动中止当前执行并释放输入框"
                                    >
                                      中止
                                    </button>
                                  )}
                                </>
                              ) : null}
                            </div>
                            <span className="text-muted font-mono text-[10px] truncate">{selectedRun.model_name || activeModelLabel}</span>
                          </div>

                          {/* Live / Collapsible Step Progress (filter noisy think ticks for clean readable count) */}
                          {tSteps.length > 0 && (() => {
                            const visibleSteps = tSteps.filter((st: any) => st.phase !== 'agent_think' && st.phase !== 'queued' && st.phase !== 'continue_queued' && st.phase !== 'rules_loaded');
                            const shownSteps = visibleSteps.length > 0 ? visibleSteps : tSteps;
                            return (
                              <details
                                open={tRunning || tFailed}
                                className="rounded-xl border border-line bg-panel/50 px-3 py-2 text-xs min-w-0"
                              >
                                <summary className="cursor-pointer select-none flex items-center justify-between text-[11px] text-muted font-medium">
                                  <span className="inline-flex items-center gap-1.5">
                                    {tRunning ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                                    ) : tFailed ? (
                                      <XCircle className="w-3.5 h-3.5 text-red-500" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    )}
                                    执行过程（{shownSteps.length} 步）
                                  </span>
                                  <span className="text-[10px]">展开</span>
                                </summary>
                                <div className="mt-2 pt-2 border-t border-line/70 space-y-1 font-mono text-[11px] max-h-48 overflow-y-auto">
                                  {shownSteps.map((st: any, i: number) => (
                                    <div key={i} className="flex items-start gap-1.5">
                                      <span className={st.ok === false ? 'text-red-500' : 'text-emerald-600'}>
                                        {st.ok === false ? '✗' : '•'}
                                      </span>
                                      <span className="text-ink/85 break-all">{st.detail}</span>
                                    </div>
                                  ))}
                                </div>
                              </details>
                            );
                          })()}

                          {turn.error_text && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 break-words">
                              {turn.error_text}
                            </div>
                          )}

                          {turn.assistant_reply && (
                            <div className="rounded-2xl rounded-tl-sm border border-line bg-panel/40 px-3.5 py-2.5 text-xs leading-relaxed min-w-0 overflow-hidden">
                              <MarkdownContent content={String(turn.assistant_reply)} />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Quick Action Chips for Current Sandbox Session */}
                  {(selectedRun.status === 'ready_for_review' || selectedRun.status === 'approved' || selectedRun.status === 'discarded') && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-line/60">
                      <button
                        type="button"
                        onClick={() => {
                          setRightCollapsed(false);
                          setRightTab('checks');
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          selectedRun.redline_passed
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {selectedRun.redline_passed ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                        {selectedRun.redline_passed ? '红线通过' : '红线拦截'}
                      </button>

                      {builtPreviews.some((x) => x.ok) && (
                        <button
                          type="button"
                          onClick={() => {
                            const first = builtPreviews.find((x) => x.ok);
                            if (first && (first.portal === 'workbench' || first.portal === 'community' || first.portal === 'im')) {
                              setPreviewPortal(first.portal);
                            }
                            setPreviewSource('sandbox');
                            setRightCollapsed(false);
                            setRightTab('preview');
                            setPreviewNonce((n) => n + 1);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> 查看沙箱新界面
                        </button>
                      )}

                      {selectedRun.can_rollback && (
                        <button
                          type="button"
                          disabled={rollingBack}
                          onClick={() => void handleRollbackTurn()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-panel border border-line text-muted hover:text-ink hover:border-amber-500/50 text-[11px] font-medium cursor-pointer disabled:opacity-40"
                          title="撤回最近一轮代码改动（保留之前轮次检查点）"
                        >
                          {rollingBack ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                          撤回上一轮
                        </button>
                      )}

                      {(selectedRun.changed_files || []).map((cf: any) => (
                        <button
                          key={cf.path}
                          type="button"
                          onClick={() => {
                            setRightCollapsed(false);
                            setRightTab('diff');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-panel border border-line text-[11px] font-mono hover:border-blue-500/50 cursor-pointer max-w-full"
                        >
                          <span className="text-ink truncate max-w-[160px]">{cf.path}</span>
                          <span className="text-emerald-600 shrink-0">+{cf.added}</span>
                          <span className="text-red-600 shrink-0">-{cf.removed}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>

            {/* CLEAN CHAT COMPOSER (Bottom-pinned) */}
            <div className="p-3 border-t border-line bg-surface shrink-0">
              <div className="rounded-xl border border-line bg-panel/60 focus-within:border-blue-600/60 focus-within:bg-surface transition p-2.5 space-y-2">
                <textarea
                  rows={2}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    selectedRun
                      ? '继续描述补充要求或下一处改动（Enter 发送，Shift+Enter 换行）…'
                      : '告诉我你想给 ArgiAI 改什么界面或功能（Enter 发送，Shift+Enter 换行）…'
                  }
                  className="w-full resize-none bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none leading-relaxed"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative" ref={scopePopRef}>
                      <button
                        type="button"
                        onClick={() => setScopePopoverOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted hover:text-ink hover:bg-subtle border border-line/80 bg-surface cursor-pointer"
                        title="设置允许修改的源码目录白名单"
                      >
                        <SlidersHorizontal className="w-3 h-3 text-blue-600" />
                        <span>范围：{runScopes.length} 目录</span>
                        <ChevronDown className="w-3 h-3 opacity-60" />
                      </button>

                      {scopePopoverOpen && (
                        <div className="absolute bottom-full left-0 mb-1.5 w-56 p-2.5 rounded-xl border border-line bg-surface shadow-xl z-30 space-y-1.5">
                          <div className="text-[11px] font-semibold text-ink">授权可改动目录（越界拦截）</div>
                          {SCOPE_PRESETS.map((sc) => {
                            const on = runScopes.includes(sc.path);
                            return (
                              <label key={sc.path} className="flex items-center justify-between gap-2 py-1 px-1.5 rounded-lg hover:bg-subtle cursor-pointer text-xs">
                                <span className="inline-flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={() => toggleScope(sc.path)}
                                    className="accent-blue-600 cursor-pointer"
                                  />
                                  <span className="text-ink">{sc.label}</span>
                                </span>
                                <span className="text-[10px] font-mono text-muted">{sc.path}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setProbeResult(null);
                        setCfgOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted hover:text-ink hover:bg-subtle border border-line/80 bg-surface cursor-pointer max-w-[160px]"
                      title="切换平台模型或外接大模型"
                    >
                      <Cpu className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="truncate">{activeModelLabel}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!promptInput.trim() || launching}
                    onClick={() => void submitPrompt()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {launching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-3.5 h-3.5" />}
                    <span>发送</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SMOOTH DRAGGABLE VERTICAL RESIZER */}
        {!leftCollapsed && !rightCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            title="拖拽调整左右栏宽度（双击还原 42/58）"
            onMouseDown={(e) => {
              e.preventDefault();
              setDraggingSplit(true);
            }}
            onDoubleClick={() => setLeftPct(42)}
            className={`w-1.5 shrink-0 cursor-col-resize relative group transition-colors ${
              draggingSplit ? 'bg-blue-600' : 'bg-line/70 hover:bg-blue-500/70'
            }`}
          >
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-8 rounded-full bg-slate-400/70 group-hover:bg-white" />
          </div>
        )}

        {/* RIGHT RAIL WHEN COLLAPSED */}
        {rightCollapsed ? (
          <div className="w-10 shrink-0 border-l border-line bg-panel/60 flex flex-col items-center py-3 gap-3">
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              className="p-1.5 rounded-lg text-muted hover:text-blue-600 hover:bg-surface cursor-pointer"
              title="展开右侧预览与代码工作台"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-medium text-muted [writing-mode:vertical-rl] tracking-widest select-none">
              预览与补丁
            </span>
          </div>
        ) : (
          /* RIGHT PANE: REAL SANDBOX PREVIEW / DIFF / CODE / SECURITY CHECKS */
          <section className="flex-1 flex flex-col min-h-0 min-w-0 bg-panel/30 overflow-hidden">
            {/* Right Pane Slim Tab Bar (Row 1: Tabs + Collapse ONLY — zero overlap at any split width) */}
            <div className="min-h-10 px-2.5 py-1 border-b border-line bg-surface flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
                {[
                  { id: 'preview' as const, label: isShowingSandboxBuild ? '沙箱预览' : '预览对照', icon: Eye },
                  {
                    id: 'diff' as const,
                    label: `改动补丁${selectedRun?.changed_files?.length ? ` (${selectedRun.changed_files.length})` : ''}`,
                    icon: FileDiff,
                  },
                  { id: 'code' as const, label: '代码浏览', icon: FileCode2 },
                  { id: 'checks' as const, label: '安全体检', icon: ShieldCheck },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = rightTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRightTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-muted hover:text-ink hover:bg-subtle'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {rightTab === 'diff' && selectedRun && (
                  <>
                    {selectedRun.diff_text && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(selectedRun.diff_text);
                            setCopiedDiff(true);
                            setTimeout(() => setCopiedDiff(false), 1600);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-line text-[11px] text-ink hover:bg-subtle cursor-pointer whitespace-nowrap"
                        >
                          <Copy className="w-3 h-3" /> {copiedDiff ? '已复制' : '复制'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPatch(selectedRun)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-line text-[11px] text-ink hover:border-blue-500 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3 h-3 text-blue-600" /> .patch
                        </button>
                      </>
                    )}
                    {selectedRun.status === 'ready_for_review' && (
                      <>
                        <button
                          type="button"
                          disabled={!selectedRun.redline_passed}
                          onClick={() => handleReviewRun(selectedRun, 'approve')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3 h-3" /> 批准
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRun(selectedRun, 'discard')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-line text-[11px] text-muted hover:text-amber-600 cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3 h-3" /> 废弃
                        </button>
                      </>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={collapseRight}
                  className="p-1 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer shrink-0"
                  title="收起右侧预览栏"
                >
                  <PanelRightClose className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Pane Content Body */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {/* TAB 1: REAL SANDBOX BUILD PREVIEW OR LIVE BASELINE REFERENCE */}
              {rightTab === 'preview' && (
                <div className="flex-1 min-h-0 p-2.5 flex flex-col items-center justify-center bg-panel/50 overflow-hidden">
                  <div
                    className={`h-full bg-surface border border-line rounded-xl overflow-hidden shadow-sm flex flex-col transition-all ${
                      previewDevice === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                    }`}
                  >
                    {/* Row 2: Wrap-Safe Preview Status & Controls Bar (never overlaps even at 360px!) */}
                    <div className="px-3 py-1.5 border-b border-line bg-panel/80 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 text-[11px] shrink-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {isShowingSandboxBuild ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            沙箱新版本预览（已构建{activeSandboxBuild?.ms ? ` · ${(activeSandboxBuild.ms / 1000).toFixed(1)}s` : ''}）
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap shrink-0">
                            线上基线对照（只读）
                          </span>
                        )}

                        <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5 text-[11px] shrink-0">
                          {PREVIEW_PORTALS.map((p) => {
                            const hasBuilt = builtPreviews.some((b) => b.portal === p.id && b.ok);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setPreviewPortal(p.id)}
                                className={`px-2 py-0.5 rounded cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                                  previewPortal === p.id ? 'bg-panel text-ink font-semibold shadow-xs' : 'text-muted hover:text-ink'
                                }`}
                              >
                                {hasBuilt && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {selectedRun?.id && selectedRun.status !== 'discarded' && (
                          <button
                            type="button"
                            disabled={buildingPreview}
                            onClick={() => void handleBuildSandboxPreview(previewPortal)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            title="在隔离沙箱内重新执行 vite build 并刷新右侧预览"
                          >
                            {buildingPreview ? <Loader2 className="w-3 h-3 animate-spin" /> : <Hammer className="w-3 h-3" />}
                            <span>{buildingPreview ? '构建中…' : '编译沙箱预览'}</span>
                          </button>
                        )}
                        {(activeSandboxBuild || standaloneHtmls.length > 0) && (
                          <button
                            type="button"
                            onClick={() => setPreviewSource((s) => (s === 'sandbox' ? 'live' : 'sandbox'))}
                            className="px-1.5 py-0.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 font-medium cursor-pointer whitespace-nowrap"
                          >
                            {previewSource === 'sandbox' ? '切回线上对照' : '切回沙箱新版本'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewDevice((d) => (d === 'desktop' ? 'mobile' : 'desktop'))}
                          className="p-1 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                          title={previewDevice === 'desktop' ? '切换移动端视口' : '切换桌面端视口'}
                        >
                          {previewDevice === 'desktop' ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewNonce((n) => n + 1)}
                          className="p-1 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                          title="刷新右侧预览"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={iframeSrc}
                          target="_blank"
                          rel="noreferrer"
                          className="px-1 text-muted hover:text-ink whitespace-nowrap"
                        >
                          新窗口 ↗
                        </a>
                      </div>
                    </div>

                    <iframe
                      key={iframeSrc}
                      src={iframeSrc}
                      title={isShowingSandboxBuild ? '沙箱新版本预览' : '线上基线对照'}
                      className="flex-1 w-full border-0 bg-white"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: COLORED UNIFIED DIFF */}
              {rightTab === 'diff' && (
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                  {!selectedRun ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-2 py-16">
                      <FileDiff className="w-8 h-8 text-slate-400" />
                      <div className="text-sm font-semibold text-ink">发起研发对话后，这里将展示代码 Diff 补丁</div>
                      <p className="text-xs text-muted max-w-sm">
                        所有修改仅在隔离副本中进行，可直接审阅每一行红绿差异并下载 `.patch` 补丁包。
                      </p>
                    </div>
                  ) : selectedRun.diff_text ? (
                    <>
                      {(selectedRun.changed_files || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedRun.changed_files.map((cf: any) => (
                            <span key={cf.path} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-mono">
                              <span className="text-ink">{cf.path}</span>
                              <span className="text-emerald-600">+{cf.added}</span>
                              <span className="text-red-600">-{cf.removed}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="rounded-xl border border-slate-800 bg-slate-950 text-slate-100 overflow-auto font-mono text-[11px] leading-relaxed p-3">
                        {diffLines.map((line, i) => {
                          const cls =
                            line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git')
                              ? 'text-sky-300 font-semibold'
                              : line.startsWith('@@')
                              ? 'text-amber-300 bg-amber-500/10'
                              : line.startsWith('+')
                              ? 'text-emerald-300 bg-emerald-500/15'
                              : line.startsWith('-')
                              ? 'text-rose-300 bg-rose-500/15'
                              : 'text-slate-300';
                          return (
                            <div key={i} className={`whitespace-pre px-1.5 ${cls}`}>
                              {line || ' '}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-2 py-16 text-xs text-muted">
                      {selectedRun.status === 'queued' || selectedRun.status === 'running' ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                          <span>沙箱 Agent 正在分析、改代码并编译预览…</span>
                        </>
                      ) : (
                        <span>本次对话未产生文件差异。</span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CLEAN READ-ONLY CODE BROWSER */}
              {rightTab === 'code' && (
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)] divide-y md:divide-y-0 md:divide-x divide-line overflow-hidden">
                  <div className="overflow-y-auto p-2.5 bg-surface space-y-1">
                    <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-line text-[11px]">
                      <span className="font-mono text-muted truncate">/{treePath}</span>
                      {treePath && (
                        <button
                          type="button"
                          onClick={() => loadTree(parentDir)}
                          className="text-blue-600 hover:underline shrink-0 cursor-pointer"
                        >
                          ↑ 上级
                        </button>
                      )}
                    </div>
                    {treeLoading ? (
                      <div className="py-6 text-center text-xs text-muted">加载中…</div>
                    ) : (
                      treeItems.map((it) => (
                        <button
                          key={it.path}
                          type="button"
                          onClick={() => (it.type === 'dir' ? loadTree(it.path) : openFile(it.path))}
                          className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-left text-xs cursor-pointer ${
                            activeFile?.path === it.path
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
                              : 'hover:bg-subtle text-ink'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {it.type === 'dir' ? (
                              <Folder className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            ) : (
                              <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{it.name}</span>
                          </span>
                          {it.type === 'dir' && <ChevronRight className="w-3 h-3 text-muted shrink-0" />}
                        </button>
                      ))
                    )}
                  </div>

                  <div className="overflow-auto p-3 bg-slate-950 text-slate-100">
                    {activeFile ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-2 font-mono">
                          <span>{activeFile.path}（只读基线）</span>
                          {activeFile.truncated && <span className="text-amber-400">已截断前 24KB</span>}
                        </div>
                        <pre className="text-[11px] font-mono leading-relaxed whitespace-pre">{activeFile.content}</pre>
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400 py-16">
                        点击左侧目录中的任意源码文件即可只读预览
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: SECURITY & CHECKS */}
              {rightTab === 'checks' && (
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                  <div className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" /> 沙箱物理隔离守卫已激活
                    </div>
                    <p className="opacity-90">
                      基线来源：{overview?.baseline?.source || 'readonly_baseline'}（{overview?.baseline?.base_commit || 'snapshot'}），
                      所有改代码与前端编译均在独立临时目录执行，绝不影响线上站点与业务库。
                    </p>
                  </div>

                  {selectedRun?.checks?.length ? (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-ink">本次演进自动验证报告</div>
                      {selectedRun.checks.map((ck: any, idx: number) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                            ck.ok
                              ? 'bg-surface border-emerald-500/30 text-ink'
                              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {ck.ok ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold">{ck.name}</div>
                            <div className="text-[11px] text-muted mt-0.5">{ck.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-muted text-center py-8">运行一次沙箱研发对话后，这里将展示语法编译、沙箱构建与 4 项安全红线结果。</div>
                  )}

                  {(selectedRun?.redline_findings || []).length > 0 && (
                    <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 space-y-1.5 text-xs text-red-700 dark:text-red-300">
                      <div className="font-bold">拦截到的红线违规明细（禁止批准合并）</div>
                      {selectedRun.redline_findings.map((f: any, idx: number) => (
                        <div key={idx} className="font-mono text-[11px]">
                          [{f.rule}] {f.file} — {f.detail}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* DRAWER / MODAL 1: HISTORY RUNS */}
      <Modal open={historyOpen} title={`沙箱研发历史记录 (${runs.length})`} onClose={() => setHistoryOpen(false)} wide>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {runs.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted">暂无历史记录</div>
          ) : (
            runs.map((r) => {
              const st = RUN_STATUS_META[r.status] || { label: r.status, cls: 'bg-panel text-muted' };
              const hasBuilt = (r.preview_info?.previews || []).some((x: any) => x.ok);
              return (
                <div
                  key={r.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                    r.id === selectedRunId ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-line bg-panel/40 hover:bg-panel'
                  }`}
                  onClick={() => {
                    setSelectedRunId(r.id);
                    setSelectedRun(r);
                    syncPreviewFromRun(r, true);
                    setHistoryOpen(false);
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-ink truncate">{r.title}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${st.cls}`}>{st.label}</span>
                      {hasBuilt && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          已编译预览
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted">
                      {(r.turns?.length || 1)} 轮对话 · {r.changed_files?.length || 0} 文件变更 · {r.model_name || r.model_source} · {formatTime(r.created_at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteRun(r);
                    }}
                    className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer shrink-0"
                    title="删除记录"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </Modal>

      {/* DRAWER / MODAL 2: PERSISTENT RULES & MEMORY */}
      <Modal open={rulesDrawerOpen} title={`固化开发规范与架构记忆 (${rules.length})`} onClose={() => setRulesDrawerOpen(false)} wide>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">勾选启用的条目会在每次沙箱研发对话时自动注入上下文，无需重复强调。</span>
            <button
              type="button"
              onClick={openNewRule}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> 新增规范
            </button>
          </div>
          <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
            {rules.map((r) => {
              const cat = RULE_CATEGORIES[r.category] || { label: r.category, tone: 'default' as const };
              return (
                <div
                  key={r.id}
                  className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                    r.enabled ? 'border-line bg-panel/40' : 'border-line/60 bg-panel/15 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge tone={cat.tone}>{cat.label}</Badge>
                      <span className="font-semibold text-ink truncate">{r.title}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <input
                        type="checkbox"
                        checked={Boolean(r.enabled)}
                        onChange={async () => {
                          await adminApi.updateEvoLabRule(r.id, { enabled: !r.enabled });
                          await loadAll(true);
                        }}
                        className="accent-blue-600 cursor-pointer"
                      />
                      <button type="button" onClick={() => openEditRule(r)} className="text-blue-600 hover:underline cursor-pointer">
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`确认删除「${r.title}」？`)) return;
                          await adminApi.deleteEvoLabRule(r.id);
                          await loadAll(true);
                        }}
                        className="text-muted hover:text-red-600 cursor-pointer"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted whitespace-pre-line leading-relaxed">{r.content}</p>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* MODAL 3: EDIT / CREATE RULE */}
      <Modal open={ruleEditOpen} title={editingRuleId ? '编辑固化规范' : '新增固化开发规范'} onClose={() => setRuleEditOpen(false)} wide>
        <form onSubmit={handleSaveRule} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-muted mb-1">分类</label>
              <select
                value={ruleCategory}
                onChange={(e) => setRuleCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line bg-panel text-ink"
              >
                {Object.entries(RULE_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-muted mb-1">优先级</label>
              <input
                type="number"
                min={0}
                max={999}
                value={rulePriority}
                onChange={(e) => setRulePriority(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-line bg-panel text-ink"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-muted mb-1">标题 *</label>
            <input
              required
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-panel text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-muted mb-1">规范内容 *</label>
            <textarea
              required
              rows={6}
              value={ruleContent}
              onChange={(e) => setRuleContent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-panel text-ink font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setRuleEditOpen(false)} className="px-4 py-2 rounded-lg border border-line text-muted cursor-pointer">
              取消
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold cursor-pointer">
              保存
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: ALL LAB SETTINGS (External Model BYOK + Repo Baseline) */}
      <Modal open={cfgOpen} title="实验室设置 · 大模型接入与源码基线" onClose={() => setCfgOpen(false)} wide>
        <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-panel/60 border border-line space-y-3">
            <div className="font-bold text-ink">1. 大模型接入（支持官方直连 BYOK，不绑中转站）</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCfgForm((f) => ({ ...f, model_source: 'platform' }))}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  (cfgForm.model_source || 'platform') === 'platform'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-line bg-surface text-muted'
                }`}
              >
                复用平台已配模型
              </button>
              <button
                type="button"
                onClick={() => setCfgForm((f) => ({ ...f, model_source: 'external' }))}
                className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                  cfgForm.model_source === 'external'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-line bg-surface text-muted'
                }`}
              >
                外接独立大模型 (BYOK)
              </button>
            </div>

            {cfgForm.model_source === 'external' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-muted mb-1">接口协议</label>
                  <select
                    value={cfgForm.external_protocol || 'openai'}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_protocol: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink"
                  >
                    <option value="openai">OpenAI 兼容（DeepSeek / OpenAI / Qwen）</option>
                    <option value="anthropic">Anthropic 官方（Claude）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-muted mb-1">模型名 *</label>
                  <input
                    value={cfgForm.external_model || ''}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_model: e.target.value }))}
                    placeholder="deepseek-chat / claude-sonnet-4-20250514"
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-muted mb-1">Base URL</label>
                  <input
                    value={cfgForm.external_base_url || ''}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_base_url: e.target.value }))}
                    placeholder="https://api.deepseek.com/v1"
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-muted mb-1">API Key（保留星号则不修改原密钥）</label>
                  <input
                    type="password"
                    value={cfgForm.external_api_key || ''}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_api_key: e.target.value }))}
                    placeholder="sk-..."
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={probing}
                onClick={handleProbeModel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-600/40 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium cursor-pointer disabled:opacity-50"
              >
                {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                测试连通性
              </button>
              {probeResult && (
                <span className={probeResult.ok ? 'text-emerald-600 font-medium' : 'text-red-600'}>
                  {probeResult.ok ? `连通成功：${probeResult.model} (${probeResult.ms}ms)` : probeResult.error}
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-panel/60 border border-line space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-ink">2. 只读源码基线</span>
              <button
                type="button"
                disabled={syncingBaseline}
                onClick={handleSyncBaseline}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface text-[11px] text-ink hover:border-blue-500 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncingBaseline ? 'animate-spin' : ''}`} /> 立即同步基线
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-muted mb-1">来源模式</label>
                <select
                  value={cfgForm.repo_mode || 'local_snapshot'}
                  onChange={(e) => setCfgForm((f) => ({ ...f, repo_mode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink"
                >
                  <option value="local_snapshot">内置只读源码快照（开箱即用）</option>
                  <option value="git_remote">远端 Git 仓库（拉取最新分支）</option>
                </select>
              </div>
              <div>
                <label className="block text-muted mb-1">单次最大推理步数 (2~16)</label>
                <input
                  type="number"
                  min={2}
                  max={16}
                  value={cfgForm.max_steps || 8}
                  onChange={(e) => setCfgForm((f) => ({ ...f, max_steps: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink"
                />
              </div>
              {cfgForm.repo_mode === 'git_remote' && (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-muted mb-1">Git 仓库地址</label>
                    <input
                      value={cfgForm.git_repo_url || ''}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_repo_url: e.target.value }))}
                      placeholder="https://github.com/xaiojie/argiai-workbench.git"
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">分支</label>
                    <input
                      value={cfgForm.git_branch || 'main'}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_branch: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">只读 Token（私有仓）</label>
                    <input
                      type="password"
                      value={cfgForm.git_token || ''}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_token: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCfgOpen(false)} className="px-4 py-2 rounded-lg border border-line text-muted cursor-pointer">
              取消
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold cursor-pointer">
              保存设置
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
