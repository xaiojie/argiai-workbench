import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Folder,
  FolderTree,
  GitBranch,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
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
  { path: 'backend/app', label: '后端核心 (backend/app)' },
  { path: 'frontend/src', label: '工作台 (frontend/src)' },
  { path: 'im/src', label: 'Argi IM (im/src)' },
  { path: 'community/src', label: '阿吉社区 (community/src)' },
  { path: 'admin/src', label: '管理后台 (admin/src)' },
  { path: 'docs', label: '技术文档 (docs)' },
];

const RUN_STATUS_META: Record<string, { label: string; tone: 'blue' | 'green' | 'amber' | 'red' | 'default' }> = {
  queued: { label: '排队初始化', tone: 'default' },
  running: { label: '沙箱演进中', tone: 'blue' },
  ready_for_review: { label: '待人工审阅', tone: 'amber' },
  approved: { label: '已审阅批准', tone: 'green' },
  discarded: { label: '已废弃清理', tone: 'default' },
  failed: { label: '执行失败', tone: 'red' },
};

export const SandboxLabWorkspace: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}> = ({ me, onToast, fullscreen = false, onToggleFullscreen }) => {
  const [overview, setOverview] = useState<any>(null);
  const [rules, setRules] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Left pane: rules vs repo tree
  const [leftTab, setLeftTab] = useState<'rules' | 'repo'>('rules');
  const [treePath, setTreePath] = useState('');
  const [treeItems, setTreeItems] = useState<Array<{ name: string; path: string; type: 'dir' | 'file'; size: number }>>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [filePreview, setFilePreview] = useState<{ path: string; content: string; truncated: boolean } | null>(null);

  // Rule modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState('');
  const [ruleCategory, setRuleCategory] = useState('coding');
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleContent, setRuleContent] = useState('');
  const [rulePriority, setRulePriority] = useState(85);

  // Config modal (External Model BYOK + Repo Baseline)
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgForm, setCfgForm] = useState<Record<string, any>>({});
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<any>(null);
  const [syncingBaseline, setSyncingBaseline] = useState(false);

  // Launch run form
  const [runTitle, setRunTitle] = useState('');
  const [runGoal, setRunGoal] = useState('');
  const [runScopes, setRunScopes] = useState<string[]>(['backend/app', 'frontend/src', 'docs']);
  const [runModelSource, setRunModelSource] = useState('');
  const [launching, setLaunching] = useState(false);

  // Diff viewer filter
  const [copiedDiff, setCopiedDiff] = useState(false);

  const loadAll = useCallback(async (keepSelection = true) => {
    setLoading(true);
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
        }
      } else {
        const hit = rlist.find((x: any) => x.id === selectedRunId);
        if (hit) setSelectedRun(hit);
      }
    } catch (err: any) {
      onToast(err?.message || '加载沙箱研发实验室失败', false);
    } finally {
      setLoading(false);
    }
  }, [onToast, selectedRunId]);

  const loadTree = useCallback(async (path = '') => {
    setTreeLoading(true);
    try {
      const res = await adminApi.getEvoLabRepoTree(path);
      setTreePath(res.path || '');
      setTreeItems(res.items || []);
    } catch (err: any) {
      onToast(err?.message || '读取只读源码框架失败', false);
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

  // Poll while any run is active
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
          if (hit) setSelectedRun(hit);
        }
      } catch {
        // ignore transient poll error
      }
    }, 2200);
    return () => window.clearInterval(timer);
  }, [hasActiveRun, selectedRunId]);

  if (!me.is_super_admin) {
    return (
      <div className="p-8 rounded-2xl border border-line bg-surface text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <div className="text-sm font-bold text-ink">仅平台超级管理员可访问独立沙箱研发实验室</div>
        <p className="text-xs text-muted max-w-md mx-auto">
          该实验室加载平台源码框架并允许受控沙箱演进，为保护商业源码与系统安全，仅向超级管理员开放。普通租户管理员可使用「提示词 / 技能轻量进化」。
        </p>
      </div>
    );
  }

  const openNewRule = () => {
    setEditingRuleId('');
    setRuleCategory('coding');
    setRuleTitle('');
    setRuleContent('');
    setRulePriority(85);
    setRuleModalOpen(true);
  };

  const openEditRule = (r: any) => {
    setEditingRuleId(r.id);
    setRuleCategory(r.category || 'coding');
    setRuleTitle(r.title || '');
    setRuleContent(r.content || '');
    setRulePriority(Number(r.priority || 80));
    setRuleModalOpen(true);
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
        onToast('固化开发规范已更新');
      } else {
        await adminApi.createEvoLabRule({
          category: ruleCategory,
          title: ruleTitle.trim(),
          content: ruleContent.trim(),
          priority: rulePriority,
          enabled: true,
        });
        onToast('已固化新开发规范与记忆，后续研发任务将自动装载');
      }
      setRuleModalOpen(false);
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '保存规范失败', false);
    }
  };

  const handleToggleRule = async (r: any) => {
    try {
      await adminApi.updateEvoLabRule(r.id, { enabled: !r.enabled });
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '切换失败', false);
    }
  };

  const handleDeleteRule = async (r: any) => {
    if (!window.confirm(`确认删除固化规范「${r.title}」？`)) return;
    try {
      await adminApi.deleteEvoLabRule(r.id);
      onToast('已删除固化规范');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApi.saveEvoLabConfig(cfgForm);
      setCfgForm(res.config);
      setCfgOpen(false);
      onToast('沙箱实验室模型与源码基线配置已保存');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '保存配置失败', false);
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
      setProbeResult({ ok: false, error: err?.message || '探测异常' });
      onToast(err?.message || '探测失败', false);
    } finally {
      setProbing(false);
    }
  };

  const handleSyncBaseline = async () => {
    setSyncingBaseline(true);
    try {
      const res = await adminApi.syncEvoLabBaseline();
      onToast(`源码基线已刷新：${res.baseline?.source} (${res.baseline?.base_commit})`);
      await loadAll(true);
      await loadTree('');
    } catch (err: any) {
      onToast(err?.message || '同步基线失败', false);
    } finally {
      setSyncingBaseline(false);
    }
  };

  const toggleScope = (p: string) => {
    setRunScopes((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleStartRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!runTitle.trim() || !runGoal.trim() || launching) return;
    setLaunching(true);
    try {
      const res = await adminApi.startEvoLabRun({
        title: runTitle.trim(),
        goal: runGoal.trim(),
        scope_paths: runScopes.length ? runScopes : ['backend/app', 'frontend/src', 'docs'],
        model_source: runModelSource || undefined,
      });
      setRunTitle('');
      setRunGoal('');
      setSelectedRunId(res.item.id);
      setSelectedRun(res.item);
      onToast('已拉起独立隔离沙箱并启动研发 Agent，实时跟踪进度中…');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '启动研发任务失败', false);
    } finally {
      setLaunching(false);
    }
  };

  const handleDownloadPatch = async (run: any) => {
    try {
      const patchText = await adminApi.downloadEvoLabPatch(run.id);
      const blob = new Blob([patchText], { type: 'text/x-diff;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `argiai-evo-${run.id}.patch`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast(`已下载补丁包 argiai-evo-${run.id}.patch`);
    } catch (err: any) {
      onToast(err?.message || '下载补丁失败', false);
    }
  };

  const handleReviewRun = async (run: any, decision: 'approve' | 'discard') => {
    const label = decision === 'approve' ? '标记为「人工已审阅可合并」' : '废弃此补丁并清理沙箱临时目录';
    if (!window.confirm(`确认将「${run.title}」${label}？`)) return;
    try {
      const res = await adminApi.reviewEvoLabRun(run.id, decision);
      setSelectedRun(res.item);
      onToast(decision === 'approve' ? '已标记人工批准，可下载 .patch 手动合并上线' : '已废弃并清理沙箱目录');
      await loadAll(true);
    } catch (err: any) {
      onToast(err?.message || '审阅操作失败', false);
    }
  };

  const handleDeleteRun = async (run: any) => {
    if (!window.confirm(`确认删除演进记录「${run.title}」并清理沙箱？`)) return;
    try {
      await adminApi.deleteEvoLabRun(run.id);
      if (selectedRunId === run.id) {
        setSelectedRunId('');
        setSelectedRun(null);
      }
      onToast('已删除演进记录');
      await loadAll(false);
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const openFile = async (rel: string) => {
    try {
      const res = await adminApi.getEvoLabRepoFile(rel);
      setFilePreview(res);
    } catch (err: any) {
      onToast(err?.message || '读取文件失败', false);
    }
  };

  const parentDir = treePath.includes('/') ? treePath.slice(0, treePath.lastIndexOf('/')) : '';

  const diffLines = useMemo(() => String(selectedRun?.diff_text || '').split('\n'), [selectedRun?.diff_text]);

  return (
    <div className={`space-y-4 ${fullscreen ? 'h-full flex flex-col' : ''}`}>
      {/* Top Status & Isolation Control Bar */}
      <div className="rounded-xl border border-line bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            独立物理隔离沙箱（生产零接触）
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-panel border border-line text-muted">
            <GitBranch className="w-3.5 h-3.5 text-brand" />
            基线：<b className="text-ink">{overview?.baseline?.source || 'local_snapshot'}</b>
            <code className="text-[11px] text-brand">{overview?.baseline?.base_commit || 'HEAD'}</code>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-panel border border-line text-muted">
            <Cpu className="w-3.5 h-3.5 text-brand" />
            模型：
            <b className="text-ink">
              {overview?.config?.model_source === 'external'
                ? `外接 BYOK (${overview?.config?.external_model || '未填'})`
                : '平台默认模型'}
            </b>
          </span>
          <span className="text-muted hidden xl:inline">
            已启用 <b className="text-ink">{overview?.enabled_rules_count || 0}</b> 条固化规范 · 待审补丁{' '}
            <b className="text-ink">{overview?.ready_reviews_count || 0}</b> 份
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={syncingBaseline}
            onClick={handleSyncBaseline}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-panel text-xs text-ink hover:border-brand cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingBaseline ? 'animate-spin' : ''}`} />
            同步基线
          </button>
          <button
            type="button"
            onClick={() => {
              setProbeResult(null);
              setCfgOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-medium text-ink hover:border-brand cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-brand" />
            模型与源码基线设置
          </button>
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {fullscreen ? '退出全屏' : '全屏研发模式'}
            </button>
          )}
        </div>
      </div>

      {/* Main 3-Column IDE Workspace */}
      <div className={`grid grid-cols-1 xl:grid-cols-[310px_360px_minmax(0,1fr)] gap-4 items-start ${fullscreen ? 'flex-1 min-h-0' : ''}`}>
        {/* COLUMN 1: Persistent Rules & Read-Only Repo Explorer */}
        <section className="rounded-xl border border-line bg-surface overflow-hidden flex flex-col max-h-[78vh]">
          <div className="p-2 border-b border-line bg-panel/60 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLeftTab('rules')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                leftTab === 'rules' ? 'bg-surface text-brand border border-line shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" /> 固化规范 ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('repo')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                leftTab === 'repo' ? 'bg-surface text-brand border border-line shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" /> 代码框架
            </button>
          </div>

          {leftTab === 'rules' ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted">每次启动沙箱 Agent 自动装载启用条目</span>
                <button
                  type="button"
                  onClick={openNewRule}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-brand text-white text-[11px] font-medium hover:opacity-90 cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" /> 新增规范
                </button>
              </div>

              {rules.map((r) => {
                const cat = RULE_CATEGORIES[r.category] || { label: r.category, tone: 'default' as const };
                return (
                  <div
                    key={r.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 transition ${
                      r.enabled ? 'border-line bg-panel/50' : 'border-line/60 bg-panel/20 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge tone={cat.tone}>{cat.label}</Badge>
                          <span className="font-semibold text-ink truncate">{r.title}</span>
                        </div>
                      </div>
                      <label className="inline-flex items-center cursor-pointer shrink-0" title="启用/停用该规范">
                        <input
                          type="checkbox"
                          checked={Boolean(r.enabled)}
                          onChange={() => handleToggleRule(r)}
                          className="accent-brand cursor-pointer"
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-muted whitespace-pre-line line-clamp-3 leading-relaxed">{r.content}</p>
                    <div className="flex items-center justify-end gap-2 pt-1 text-[11px]">
                      <button type="button" onClick={() => openEditRule(r)} className="text-brand hover:underline cursor-pointer">
                        编辑
                      </button>
                      <button type="button" onClick={() => handleDeleteRule(r)} className="text-muted hover:text-red-600 cursor-pointer">
                        删除
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="font-mono text-muted truncate">/{treePath || ''}</div>
                {treePath && (
                  <button
                    type="button"
                    onClick={() => loadTree(parentDir)}
                    className="text-brand hover:underline shrink-0 cursor-pointer"
                  >
                    ↑ 上一级
                  </button>
                )}
              </div>
              {treeLoading ? (
                <div className="py-8 text-center text-xs text-muted">加载目录树…</div>
              ) : (
                <div className="space-y-0.5">
                  {treeItems.map((it) => (
                    <button
                      key={it.path}
                      type="button"
                      onClick={() => (it.type === 'dir' ? loadTree(it.path) : openFile(it.path))}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-subtle cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        {it.type === 'dir' ? (
                          <Folder className="w-3.5 h-3.5 text-brand shrink-0" />
                        ) : (
                          <FileCode2 className="w-3.5 h-3.5 text-muted shrink-0" />
                        )}
                        <span className="truncate text-ink">{it.name}</span>
                      </span>
                      {it.type === 'dir' ? (
                        <ChevronRight className="w-3 h-3 text-muted shrink-0" />
                      ) : (
                        <span className="text-[10px] text-muted shrink-0">{Math.max(1, Math.round(it.size / 1024))}KB</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* COLUMN 2: Launch Sandbox Agent + Run History */}
        <section className="space-y-4">
          <form onSubmit={handleStartRun} className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Code2 className="w-4 h-4 text-brand" /> 发起隔离沙箱研发演进
              </div>
              <span className="text-[10px] text-muted">只出 Diff 补丁 · 不改生产</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">需求标题 *</label>
              <input
                required
                value={runTitle}
                onChange={(e) => setRunTitle(e.target.value)}
                placeholder="例如：工作台项目卡片增加进度统计接口与展示"
                className="w-full px-3 py-2 text-xs rounded-lg border border-line bg-panel text-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">详细改动目标与约束 *</label>
              <textarea
                required
                rows={4}
                value={runGoal}
                onChange={(e) => setRunGoal(e.target.value)}
                placeholder="说明希望研发 Agent 阅读哪些模块、完成什么功能或优化；所有已启用的固化规范会自动注入…"
                className="w-full px-3 py-2 text-xs rounded-lg border border-line bg-panel text-ink leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-muted">授权可修改目录白名单（越界自动拦截）</div>
              <div className="flex flex-wrap gap-1.5">
                {SCOPE_PRESETS.map((sc) => {
                  const active = runScopes.includes(sc.path);
                  return (
                    <button
                      key={sc.path}
                      type="button"
                      onClick={() => toggleScope(sc.path)}
                      className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer transition ${
                        active
                          ? 'border-brand bg-brand-soft text-brand font-medium'
                          : 'border-line bg-panel text-muted hover:text-ink'
                      }`}
                    >
                      {sc.path}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <select
                value={runModelSource}
                onChange={(e) => setRunModelSource(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-line bg-panel text-[11px] text-ink"
              >
                <option value="">沿用实验室默认模型</option>
                <option value="platform">平台默认模型</option>
                <option value="external">外接独立大模型 (BYOK)</option>
              </select>
              <button
                type="submit"
                disabled={launching}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {launching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {launching ? '拉起沙箱中…' : '启动沙箱研发'}
              </button>
            </div>
          </form>

          {/* Run History List */}
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-line bg-panel/50 flex items-center justify-between text-xs">
              <span className="font-bold text-ink">沙箱演进历史 ({runs.length})</span>
              <button type="button" onClick={() => loadAll(true)} className="text-muted hover:text-ink cursor-pointer">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="max-h-[40vh] overflow-y-auto divide-y divide-line">
              {runs.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">
                  暂无沙箱研发记录。在上方输入一个小需求，Agent 将在隔离副本中完成分析、改代码、自测并产出补丁。
                </div>
              ) : (
                runs.map((r) => {
                  const st = RUN_STATUS_META[r.status] || { label: r.status, tone: 'default' as const };
                  const active = r.id === selectedRunId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedRunId(r.id);
                        setSelectedRun(r);
                      }}
                      className={`w-full text-left p-3 transition cursor-pointer space-y-1.5 ${
                        active ? 'bg-brand-soft/40' : 'hover:bg-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink truncate">{r.title}</span>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted">
                        <span>
                          {r.changed_files?.length || 0} 文件变更 · {r.model_name || r.model_source}
                        </span>
                        <span>{formatTime(r.created_at)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* COLUMN 3: Inspection Bench (Live Steps, Redline Checks, Colored Diff, Patch Export) */}
        <section className="rounded-xl border border-line bg-surface p-4 space-y-4 min-w-0 max-h-[78vh] overflow-y-auto">
          {!selectedRun ? (
            <div className="py-16 text-center space-y-3">
              <Terminal className="w-9 h-9 text-brand mx-auto opacity-80" />
              <div className="text-sm font-bold text-ink">沙箱研发审阅与补丁工作台</div>
              <p className="text-xs text-muted max-w-md mx-auto leading-relaxed">
                左侧管理固化规范与浏览只读代码框架，中间输入研发需求启动隔离沙箱 Agent；这里将实时展示执行轨迹、安全红线自动体检、彩色 Git Diff 对比与 `.patch` 补丁包下载。
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2 text-[11px] text-muted">
                {(overview?.guardrails || []).map((g: string, i: number) => (
                  <span key={i} className="px-2.5 py-1 rounded-lg bg-panel border border-line">
                    {g}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-line">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-ink">{selectedRun.title}</h3>
                    <Badge tone={(RUN_STATUS_META[selectedRun.status] || { tone: 'default' }).tone}>
                      {(RUN_STATUS_META[selectedRun.status] || { label: selectedRun.status }).label}
                    </Badge>
                    {selectedRun.status !== 'queued' && selectedRun.status !== 'running' && (
                      <Badge tone={selectedRun.redline_passed ? 'green' : 'red'}>
                        {selectedRun.redline_passed ? '安全红线通过' : '安全红线拦截'}
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] text-muted font-mono">
                    {selectedRun.id} · 基线 {selectedRun.base_commit || 'snapshot'} · 模型 {selectedRun.model_name || selectedRun.model_source}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleDownloadPatch(selectedRun)}
                    disabled={!selectedRun.diff_text}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-panel text-xs font-medium text-ink hover:border-brand cursor-pointer disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5 text-brand" /> 下载 .patch
                  </button>
                  {selectedRun.status === 'ready_for_review' && (
                    <>
                      <button
                        type="button"
                        disabled={!selectedRun.redline_passed}
                        onClick={() => handleReviewRun(selectedRun, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-40"
                        title={selectedRun.redline_passed ? '人工审核通过，准备手动合并' : '存在安全红线违规，禁止批准'}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> 审阅批准
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewRun(selectedRun, 'discard')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line text-xs text-muted hover:text-amber-600 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> 废弃清理
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteRun(selectedRun)}
                    className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                    title="删除记录"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedRun.error_text && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300">
                  <b>执行错误：</b> {selectedRun.error_text}
                </div>
              )}

              {/* Checks & Redline Audit */}
              {(selectedRun.checks || []).length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-ink">自动验证与安全红线体检</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {selectedRun.checks.map((ck: any, idx: number) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                          ck.ok
                            ? 'bg-emerald-500/5 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                            : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {ck.ok ? (
                          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold">{ck.name}</div>
                          <div className="text-[11px] opacity-85">{ck.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {(selectedRun.redline_findings || []).length > 0 && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-1.5 text-xs text-red-700 dark:text-red-300">
                      <div className="font-bold">拦截到的红线违规明细（禁止合并上线）：</div>
                      {selectedRun.redline_findings.map((f: any, idx: number) => (
                        <div key={idx} className="font-mono text-[11px]">
                          [{f.rule}] {f.file} — {f.detail}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Plan / Agent Summary */}
              {selectedRun.plan_summary && (
                <div className="p-3.5 rounded-xl bg-panel border border-line space-y-1.5 text-xs">
                  <div className="font-bold text-brand">研发 Agent 改动总结与复核建议</div>
                  <MarkdownContent content={String(selectedRun.plan_summary)} />
                </div>
              )}

              {/* Colored Unified Git Diff */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-ink">
                    Unified Git Diff 补丁预览（{selectedRun.changed_files?.length || 0} 个文件）
                  </div>
                  {selectedRun.diff_text && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedRun.diff_text);
                        setCopiedDiff(true);
                        setTimeout(() => setCopiedDiff(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> {copiedDiff ? '已复制 Diff' : '复制完整 Diff'}
                    </button>
                  )}
                </div>

                {(selectedRun.changed_files || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedRun.changed_files.map((cf: any) => (
                      <span key={cf.path} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-panel border border-line text-[11px] font-mono">
                        <span className="text-ink">{cf.path}</span>
                        <span className="text-emerald-600">+{cf.added}</span>
                        <span className="text-red-600">-{cf.removed}</span>
                      </span>
                    ))}
                  </div>
                )}

                {selectedRun.diff_text ? (
                  <div className="rounded-xl border border-line bg-slate-950 text-slate-100 overflow-x-auto max-h-[38vh] overflow-y-auto font-mono text-[11px] leading-relaxed p-3">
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
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-line text-center text-xs text-muted">
                    {selectedRun.status === 'running' || selectedRun.status === 'queued'
                      ? '沙箱 Agent 正在读取代码并执行修改，完成后自动生成 Unified Diff…'
                      : '本次运行未产生文件差异。'}
                  </div>
                )}
              </div>

              {/* Execution Step Timeline */}
              {(selectedRun.steps || []).length > 0 && (
                <details open={selectedRun.status === 'running' || selectedRun.status === 'failed'} className="rounded-xl border border-line bg-panel/40 p-3">
                  <summary className="cursor-pointer text-xs font-bold text-ink select-none">
                    沙箱执行轨迹日志（{selectedRun.steps.length} 步）
                  </summary>
                  <div className="mt-2.5 space-y-1.5 font-mono text-[11px]">
                    {selectedRun.steps.map((st: any, idx: number) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className={`shrink-0 ${st.ok === false ? 'text-red-500' : 'text-emerald-600'}`}>
                          {st.ok === false ? '✗' : '•'}
                        </span>
                        <span className="text-muted shrink-0">[{st.phase}]</span>
                        <span className="text-ink break-all">{st.detail}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </section>
      </div>

      {/* Modal: File Preview */}
      <Modal open={Boolean(filePreview)} title={`只读代码框架预览：${filePreview?.path || ''}`} onClose={() => setFilePreview(null)} wide>
        {filePreview && (
          <div className="space-y-2">
            {filePreview.truncated && (
              <div className="text-[11px] text-amber-600">文件内容较长，已截断展示前 24,000 字符（只读模式）。</div>
            )}
            <pre className="p-3 rounded-xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-auto max-h-[65vh] whitespace-pre">
              {filePreview.content}
            </pre>
          </div>
        )}
      </Modal>

      {/* Modal: Create / Edit Rule */}
      <Modal open={ruleModalOpen} title={editingRuleId ? '编辑固化开发规范与记忆' : '新增固化开发规范与记忆'} onClose={() => setRuleModalOpen(false)} wide>
        <form onSubmit={handleSaveRule} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-muted mb-1">分类</label>
              <select
                value={ruleCategory}
                onChange={(e) => setRuleCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              >
                {Object.entries(RULE_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-muted mb-1">优先级（越大越靠前注入）</label>
              <input
                type="number"
                min={0}
                max={999}
                value={rulePriority}
                onChange={(e) => setRulePriority(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-muted mb-1">规范标题 *</label>
            <input
              required
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
              placeholder="例如：行业包接口必须带租户权限校验与审批留痕"
              className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-muted mb-1">规范正文（支持 Markdown）*</label>
            <textarea
              required
              rows={7}
              value={ruleContent}
              onChange={(e) => setRuleContent(e.target.value)}
              placeholder="清晰列出研发 Agent 必须遵守的约束、目录约定、命名规范或业务背景记忆…"
              className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRuleModalOpen(false)} className="px-4 py-2 rounded-xl border border-line text-muted cursor-pointer">
              取消
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white font-semibold cursor-pointer">
              保存固化规范
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: External Model BYOK & Source Baseline Config */}
      <Modal open={cfgOpen} title="沙箱实验室 · 外接大模型与源码基线设置" onClose={() => setCfgOpen(false)} wide>
        <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-panel border border-line space-y-3">
            <div className="font-bold text-ink">1. 大模型接入方式（支持官方直连，不绑中转站）</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCfgForm((f) => ({ ...f, model_source: 'platform' }))}
                className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                  (cfgForm.model_source || 'platform') === 'platform' ? 'border-brand bg-brand-soft/50 text-brand font-semibold' : 'border-line bg-surface text-muted'
                }`}
              >
                复用平台已配模型
              </button>
              <button
                type="button"
                onClick={() => setCfgForm((f) => ({ ...f, model_source: 'external' }))}
                className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                  cfgForm.model_source === 'external' ? 'border-brand bg-brand-soft/50 text-brand font-semibold' : 'border-line bg-surface text-muted'
                }`}
              >
                外接独立大模型 API (BYOK)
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
                    <option value="openai">OpenAI 兼容协议（DeepSeek / OpenAI / 智谱 / Qwen）</option>
                    <option value="anthropic">Anthropic 官方 Messages 协议（Claude）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-muted mb-1">模型名称 *</label>
                  <input
                    value={cfgForm.external_model || ''}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_model: e.target.value }))}
                    placeholder="例如：deepseek-chat / claude-sonnet-4-20250514 / gpt-4.1"
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-muted mb-1">API Base URL</label>
                  <input
                    value={cfgForm.external_base_url || ''}
                    onChange={(e) => setCfgForm((f) => ({ ...f, external_base_url: e.target.value }))}
                    placeholder="例如：https://api.deepseek.com/v1 或 https://api.anthropic.com"
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-muted mb-1">API Key（留空或保留脱敏星号则不修改原密钥）</label>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand/40 bg-brand-soft text-brand font-medium cursor-pointer disabled:opacity-50"
              >
                {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                测试模型连通性
              </button>
              {probeResult && (
                <span className={probeResult.ok ? 'text-emerald-600 font-medium' : 'text-red-600'}>
                  {probeResult.ok ? `连通成功：${probeResult.model} (${probeResult.ms}ms)` : probeResult.error}
                </span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-panel border border-line space-y-3">
            <div className="font-bold text-ink">2. 只读源码基线来源（每次任务复制到全新隔离副本）</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-muted mb-1">基线模式</label>
                <select
                  value={cfgForm.repo_mode || 'local_snapshot'}
                  onChange={(e) => setCfgForm((f) => ({ ...f, repo_mode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink"
                >
                  <option value="local_snapshot">内置只读源码快照（推荐 · 开箱即用）</option>
                  <option value="git_remote">远端 Git 仓库（支持拉取最新分支）</option>
                </select>
              </div>
              <div>
                <label className="block text-muted mb-1">单次演进最大步数 (2~16)</label>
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
                    <label className="block text-muted mb-1">Git 仓库地址（HTTPS）</label>
                    <input
                      value={cfgForm.git_repo_url || ''}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_repo_url: e.target.value }))}
                      placeholder="https://github.com/xaiojie/argiai-workbench.git"
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">分支名</label>
                    <input
                      value={cfgForm.git_branch || 'main'}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_branch: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">只读 Access Token（私有仓必填）</label>
                    <input
                      type="password"
                      value={cfgForm.git_token || ''}
                      onChange={(e) => setCfgForm((f) => ({ ...f, git_token: e.target.value }))}
                      placeholder="ghp_..."
                      className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-ink font-mono"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setCfgOpen(false)} className="px-4 py-2 rounded-xl border border-line text-muted cursor-pointer">
              取消
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white font-semibold cursor-pointer">
              保存配置
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
