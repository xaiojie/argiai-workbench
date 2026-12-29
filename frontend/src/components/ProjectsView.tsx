import { openPackTask, summaryLabel, type PackTaskSummary } from './packs/summary';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  FolderKanban,
  ListTodo,
  Loader2,
  MessageSquare,
  MessagesSquare,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { MarkdownContent } from './MarkdownContent';
import { TeamCollabModal } from './TeamCollabModal';
import { IndustryImDrawer } from './packs/IndustryImDrawer';

interface ProjectsViewProps {
  initialProjectId?: string;
  onOpenSession: (sessionId: string) => void;
  onOpenTask: (taskId: string) => void;
  onSessionsChanged?: () => void;
}

type ProjectSubTab = 'sessions' | 'tasks' | 'deliverables' | 'team' | 'kb';

const PROJECT_COLORS = ['#1D4ED8', '#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#475569'];

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  initialProjectId = '',
  onOpenSession,
  onOpenTask,
  onSessionsChanged,
}) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState(initialProjectId);
  const [workspace, setWorkspace] = useState<any>(null);
  const [subTab, setSubTab] = useState<ProjectSubTab>('sessions');
  const [loading, setLoading] = useState(true);
  const [wsLoading, setWsLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create project modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState('#1D4ED8');
  const [imDrawerOpen, setImDrawerOpen] = useState(false);

  // Create deliverable form
  const [showAddDlv, setShowAddDlv] = useState(false);
  const [dlvTitle, setDlvTitle] = useState('');
  const [dlvContent, setDlvContent] = useState('');
  const [dlvSessionId, setDlvSessionId] = useState('');
  const [previewDlv, setPreviewDlv] = useState<any>(null);

  // Create project task inline form
  const [showAddTask, setShowAddTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskRunNow, setTaskRunNow] = useState(true);
  const [creatingTask, setCreatingTask] = useState(false);

  // Project KB bind / quick doc add
  const [showAddKbDoc, setShowAddKbDoc] = useState(false);
  const [kbDocTitle, setKbDocTitle] = useState('');
  const [kbDocContent, setKbDocContent] = useState('');
  const [kbBusy, setKbBusy] = useState(false);

  // Team collab modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  useEffect(() => {
    if (initialProjectId) setSelectedId(initialProjectId);
  }, [initialProjectId]);

  const loadProjects = useCallback(async (preferId = '') => {
    setLoading(true);
    try {
      const res = await api.listProjects();
      const list = res.items || [];
      setProjects(list);
      const next = preferId || selectedId || list[0]?.id || '';
      if (next && list.some((p: any) => p.id === next)) {
        setSelectedId(next);
      } else if (list.length > 0) {
        setSelectedId(list[0].id);
      } else {
        setSelectedId('');
        setWorkspace(null);
      }
    } catch (e: any) {
      setError(e?.message || '加载项目失败');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const workspaceSeq = useRef(0);
  const loadWorkspace = useCallback(async (pid: string) => {
    const seq = ++workspaceSeq.current;
    if (!pid) {
      setWorkspace(null);
      return;
    }
    setWsLoading(true);
    try {
      const res = await api.getProjectWorkspace(pid);
      if (seq !== workspaceSeq.current) return;
      setWorkspace(res);
      setPreviewDlv((prev: any) => res.deliverables?.find((d: any) => d.id === prev?.id) || res.deliverables?.[0] || null);
    } catch (e: any) {
      setError(e?.message || '加载项目工作区失败');
    } finally {
      if (seq === workspaceSeq.current) setWsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, []);

  useEffect(() => {
    const reload = () => { if (selectedId) void loadWorkspace(selectedId); };
    reload();
    const onFocus = () => { reload(); void loadProjects(); };
    window.addEventListener('focus', onFocus);
    return () => {
      workspaceSeq.current++;
      window.removeEventListener('focus', onFocus);
    };
  }, [selectedId, loadWorkspace, loadProjects]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError('');
    try {
      const res = await api.createProject({
        name: newName.trim(),
        description: newDesc.trim(),
        color: newColor,
      });
      setShowCreate(false);
      setNewName('');
      setNewDesc('');
      setNotice(`已创建项目「${res.project.name}」`);
      await loadProjects(res.project.id);
    } catch (e: any) {
      setError(e?.message || '创建项目失败');
    }
  };

  const handleDeleteProject = async (pid: string) => {
    if (!window.confirm('确认归档删除此项目？项目下的历史对话和任务记录仍保留。')) return;
    try {
      await api.deleteProject(pid);
      setNotice('已删除项目');
      await loadProjects();
    } catch (e: any) {
      setError(e?.message || '删除失败');
    }
  };

  const handleNewProjectSession = async () => {
    if (!selectedId) return;
    try {
      const res = await api.createProjectSession(selectedId, {});
      onSessionsChanged?.();
      onOpenSession(res.session.id);
    } catch (e: any) {
      setError(e?.message || '新建项目对话失败');
    }
  };

  const handleCreateProjectTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !taskTitle.trim() || creatingTask) return;
    setCreatingTask(true);
    setError('');
    try {
      const res = await api.createTask({
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        project_id: selectedId,
        run_immediately: taskRunNow,
      });
      setShowAddTask(false);
      setTaskTitle('');
      setTaskDesc('');
      setNotice(`已创建项目任务「${res.task.title}」${taskRunNow ? '并启动执行（自动注入项目上下文）' : ''}`);
      await loadWorkspace(selectedId);
      await loadProjects(selectedId);
    } catch (e: any) {
      setError(e?.message || '创建项目任务失败');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleBindKbSpace = async (spaceId = '') => {
    if (!selectedId || kbBusy) return;
    setKbBusy(true);
    setError('');
    try {
      const res = await api.bindProjectKbSpace(selectedId, spaceId ? { space_id: spaceId } : {});
      setNotice(`已关联项目知识库「${res.kb_space.name}」，助理对话与任务执行将自动优先检索该空间`);
      await loadWorkspace(selectedId);
    } catch (e: any) {
      setError(e?.message || '绑定知识库失败');
    } finally {
      setKbBusy(false);
    }
  };

  const handleAddKbDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !kbDocTitle.trim() || !kbDocContent.trim() || kbBusy) return;
    setKbBusy(true);
    setError('');
    try {
      const res = await api.addProjectKbDocument(selectedId, {
        title: kbDocTitle.trim(),
        content: kbDocContent.trim(),
      });
      setShowAddKbDoc(false);
      setKbDocTitle('');
      setKbDocContent('');
      setNotice(`已录入项目资料「${res.document.title}」至专属知识库，助理对话立即可用`);
      await loadWorkspace(selectedId);
    } catch (e: any) {
      setError(e?.message || '录入项目资料失败');
    } finally {
      setKbBusy(false);
    }
  };

  const handleIterateDeliverableInChat = async (d: any) => {
    if (d.session_id) {
      onOpenSession(d.session_id);
      return;
    }
    if (!selectedId) return;
    try {
      const res = await api.createProjectSession(selectedId, {
        title: `迭代：${d.title} v${d.version}`,
      });
      onSessionsChanged?.();
      onOpenSession(res.session.id);
    } catch (e: any) {
      setError(e?.message || '开启迭代对话失败');
    }
  };

  const handleSaveDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !dlvTitle.trim() || !dlvContent.trim()) return;
    try {
      const res = await api.addProjectDeliverable(selectedId, {
        title: dlvTitle.trim(),
        content: dlvContent.trim(),
        session_id: dlvSessionId,
        post_to_session: Boolean(dlvSessionId),
      });
      setShowAddDlv(false);
      setDlvTitle('');
      setDlvContent('');
      setPreviewDlv(res.deliverable);
      setNotice(`已归档交付物「${res.deliverable.title}」v${res.deliverable.version}${dlvSessionId ? '，并已同步回原对话' : ''}`);
      await loadWorkspace(selectedId);
    } catch (e: any) {
      setError(e?.message || '保存交付物失败');
    }
  };

  const handleDownloadDlv = (d: any) => {
    const source = d.pack_source;
    const receipt = source ? `体验样例 · 已批准稿 ${source.deliverable_id} v${source.revision}\n\n${source.decided_by} · ${source.decided_at}\n\nSHA-256 ${source.payload_hash}\n\n` : '';
    const blob = new Blob([receipt, d.content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${d.title}-v${d.version}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const proj = workspace?.project;

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-panel">
      {/* 左侧项目列表 */}
      <aside className="w-64 lg:w-72 border-r border-line bg-surface flex flex-col shrink-0">
        <div className="p-4 border-b border-line flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-ink">
            <FolderKanban className="w-4 h-4 text-brand" /> 我的项目
          </div>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 新建
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {loading && !projects.length ? (
            <div className="p-4 text-xs text-muted text-center">正在加载项目…</div>
          ) : projects.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted space-y-2">
              <div>还没有项目。</div>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="px-3 py-1.5 rounded-lg bg-brand-soft text-brand font-medium cursor-pointer"
              >
                + 创建第一个项目
              </button>
            </div>
          ) : (
            projects.map((p) => {
              const active = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                    active ? 'border-brand bg-brand-soft/50' : 'border-transparent hover:bg-subtle'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color || '#1D4ED8' }} />
                    <span className="text-xs font-semibold text-ink truncate">{p.name}</span>
                  </div>
                  {p.description && <div className="text-[11px] text-muted line-clamp-2">{p.description}</div>}
                  <div className="flex items-center gap-2 text-[10px] text-muted">
                    <span>{p.sessions_count || 0} 对话</span>
                    <span>· {p.tasks_count || 0} 任务</span>
                    <span>· {p.deliverables_count || 0} 交付物</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* 右侧统一项目工作区 */}
      <main className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-7 space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {wsLoading && !proj ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> 正在加载项目工作区…
          </div>
        ) : !proj ? (
          <div className="max-w-xl mx-auto mt-12 p-8 rounded-2xl border border-line bg-surface text-center space-y-3">
            <FolderKanban className="w-10 h-10 text-brand mx-auto opacity-80" />
            <h2 className="text-base font-bold text-ink">用「项目」把对话、数字员工团队、任务和交付物串成闭环</h2>
            <p className="text-xs text-muted leading-relaxed">
              每个项目统一归拢专属资料与知识库、关联多轮对话、分配数字员工团队、跟踪任务审批，并将产物自动按 v1 / v2 版本沉淀，完成后可一键回流原对话继续修改。
            </p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-surface text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 立即新建项目
            </button>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto space-y-5">
            {/* 项目头部 */}
            <header className="rounded-2xl border border-line bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: proj.color || '#1D4ED8' }} />
                    <h1 className="text-lg sm:text-xl font-bold text-ink">{proj.name}</h1>
                  </div>
                  <p className="text-xs text-muted max-w-2xl">{proj.description || '统一管理本项目的对话、任务、数字员工团队与历史交付物版本。'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setImDrawerOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition ${
                      imDrawerOpen
                        ? 'border-brand/40 bg-brand-soft text-brand'
                        : 'border-line bg-surface text-ink hover:bg-subtle'
                    }`}
                  >
                    <MessagesSquare className="w-3.5 h-3.5" /> {imDrawerOpen ? '收起项目群' : '项目协作群'}
                  </button>
                  <button
                    type="button"
                    onClick={handleNewProjectSession}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-surface text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> 新建项目对话
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-soft text-brand text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" /> 组建数字员工团队协作
                  </button>
                  <button
                    type="button"
                    onClick={() => loadWorkspace(proj.id)}
                    className="p-2 rounded-xl border border-line text-muted hover:text-ink cursor-pointer"
                    title="刷新"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(proj.id)}
                    className="p-2 rounded-xl border border-line text-muted hover:text-red-500 cursor-pointer"
                    title="删除项目"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 统一项目树概览指标 */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { id: 'sessions' as ProjectSubTab, label: '对话记录', count: workspace.sessions?.length || 0, icon: MessageSquare },
                  { id: 'tasks' as ProjectSubTab, label: '任务与审批', count: (workspace.tasks?.length || 0) + (workspace.pack_tasks?.length || 0), icon: ListTodo },
                  { id: 'deliverables' as ProjectSubTab, label: '交付物版本', count: workspace.deliverables?.length || 0, icon: FileText },
                  { id: 'team' as ProjectSubTab, label: '数字员工团队', count: workspace.assigned_bots?.length || 0, icon: Bot },
                  { id: 'kb' as ProjectSubTab, label: '项目资料/知识库', count: workspace.kb_documents?.length || 0, icon: BookOpen },
                ].map((t) => {
                  const Icon = t.icon;
                  const on = subTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSubTab(t.id)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        on ? 'border-brand bg-brand-soft/50' : 'border-line bg-panel/60 hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-muted">
                        <Icon className={`w-3.5 h-3.5 ${on ? 'text-brand' : ''}`} />
                        <span className="text-base font-bold text-ink">{t.count}</span>
                      </div>
                      <div className="text-xs font-medium text-ink mt-1">{t.label}</div>
                    </button>
                  );
                })}
              </div>
            </header>

            {/* 子视图 1：项目对话记录 */}
            {subTab === 'sessions' && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">项目关联对话记录</h2>
                  <button type="button" onClick={handleNewProjectSession} className="text-xs text-brand font-medium hover:underline cursor-pointer">
                    + 开启新对话
                  </button>
                </div>
                {(workspace.sessions || []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted">
                    暂无绑定对话，点击「新建项目对话」或在聊天顶栏将任意已有对话归属到本项目。
                  </div>
                ) : (
                  <div className="divide-y divide-line">
                    {workspace.sessions.map((s: any) => (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink truncate">{s.title}</div>
                          <div className="text-[11px] text-muted">更新于 {s.updated_at} · 引擎 {s.runner}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenSession(s.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-soft text-brand text-xs font-medium cursor-pointer shrink-0"
                        >
                          继续对话 <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 子视图 2：项目任务与审批 */}
            {subTab === 'tasks' && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">项目任务列表（执行过程 · 人工审批 · 执行结果）</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddTask((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 新建项目任务
                  </button>
                </div>

                {showAddTask && (
                  <form onSubmit={handleCreateProjectTask} className="p-4 rounded-xl border border-brand/30 bg-panel space-y-3 text-xs">
                    <input
                      required
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="任务标题（例如：结合项目资料输出执行方案 v1）"
                      className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink"
                    />
                    <textarea
                      rows={3}
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      placeholder="补充任务目标与验收标准（留空则按标题执行，系统自动注入本项目背景、交付物与知识库）…"
                      className="w-full p-3 rounded-xl border border-line bg-surface text-ink"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taskRunNow}
                          onChange={(e) => setTaskRunNow(e.target.checked)}
                          className="accent-brand"
                        />
                        创建后立即由数字员工执行（完成后自动归档为交付物）
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setShowAddTask(false)} className="px-3 py-1.5 rounded-lg border border-line cursor-pointer">取消</button>
                        <button type="submit" disabled={creatingTask} className="px-4 py-1.5 rounded-lg bg-accent text-surface font-medium cursor-pointer disabled:opacity-50">
                          {creatingTask ? '创建中…' : '创建任务'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
                {workspace.pack_tasks?.map((task: PackTaskSummary) => (
                  <button key={task.id} type="button" onClick={() => openPackTask(task)}
                    className="block w-full text-left p-3 rounded-xl border border-brand/30 hover:border-brand text-xs space-y-1">
                    <span className="block font-medium text-ink">{task.title}</span>
                    <span className="block text-muted">{summaryLabel(task)} → 查看任务</span>
                  </button>
                ))}
                {!workspace.pack_tasks?.length && !workspace.tasks?.length ? (
                  <div className="p-6 text-center text-xs text-muted">
                    暂无任务，可在项目对话中一键「转为正式任务」或点击上方「组建数字员工团队协作」自动生成任务。
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {workspace.tasks?.map((t: any) => (
                      <div key={t.id} className="p-3.5 rounded-xl border border-line bg-panel/60 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink">{t.title}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-soft text-brand">{t.status}</span>
                          </div>
                          <div className="text-[11px] text-muted line-clamp-2">{t.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenTask(t.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs hover:border-brand cursor-pointer"
                        >
                          查看执行与回执 <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 子视图 3：交付物与历史版本 */}
            {subTab === 'deliverables' && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">项目交付物与历史版本（同名自动递增 v1 → v2）</h2>
                    <p className="text-xs text-muted">任务完成、多智能体团队协作或行业包产出均自动沉淀在此，支持一键回流原对话继续迭代。</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddDlv((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-accent text-surface text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 归档新交付物/新版本
                  </button>
                </div>

                {showAddDlv && (
                  <form onSubmit={handleSaveDeliverable} className="p-4 rounded-xl border border-brand/30 bg-panel space-y-3 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        required
                        value={dlvTitle}
                        onChange={(e) => setDlvTitle(e.target.value)}
                        placeholder="交付物标题（填写同名标题将自动升级版本号）"
                        className="px-3 py-2 rounded-xl border border-line bg-surface text-ink"
                      />
                      <select
                        value={dlvSessionId}
                        onChange={(e) => setDlvSessionId(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-line bg-surface text-ink"
                      >
                        <option value="">仅归档，不回流对话</option>
                        {(workspace.sessions || []).map((s: any) => (
                          <option key={s.id} value={s.id}>
                            同步回流至对话：{s.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      required
                      rows={5}
                      value={dlvContent}
                      onChange={(e) => setDlvContent(e.target.value)}
                      placeholder="粘贴 Markdown 交付报告、脚本或方案正文…"
                      className="w-full p-3 rounded-xl border border-line bg-surface text-ink font-mono"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setShowAddDlv(false)} className="px-3 py-1.5 rounded-lg border border-line cursor-pointer">取消</button>
                      <button type="submit" className="px-4 py-1.5 rounded-lg bg-accent text-surface font-medium cursor-pointer">保存交付物版本</button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
                  <div className="space-y-1.5 max-h-[52vh] overflow-y-auto">
                    {(workspace.deliverables || []).length === 0 ? (
                      <div className="p-4 text-xs text-muted text-center">暂无交付物</div>
                    ) : (
                      workspace.deliverables.map((d: any) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setPreviewDlv(d)}
                          className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                            previewDlv?.id === d.id ? 'border-brand bg-brand-soft/50' : 'border-line bg-panel/50 hover:bg-subtle'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink truncate">{d.title}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-brand-soft text-brand shrink-0">v{d.version}</span>
                          </div>
                          <div className="text-[10px] text-muted">{d.created_by} · {d.created_at}</div>
                        </button>
                      ))
                    )}
                  </div>

                  {previewDlv ? (
                    <div className="rounded-xl border border-line bg-panel/40 p-4 space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                        <div>
                          <div className="text-sm font-bold text-ink">{previewDlv.title} <span className="text-xs font-mono text-brand">v{previewDlv.version}</span></div>
                          <div className="text-[11px] text-muted">创建人：{previewDlv.created_by} · {previewDlv.created_at}</div>
                          {previewDlv.pack_source && (
                            <div className="mt-1 text-xs text-muted break-all">
                              体验样例 · 审批稿 v{previewDlv.pack_source.revision} · {previewDlv.pack_source.decided_by} 已批准 · {previewDlv.pack_source.decided_at}
                              <p>SHA-256 {previewDlv.pack_source.payload_hash}</p>
                              <a className="text-brand underline" href={`?pack_demo=${encodeURIComponent(previewDlv.pack_source.pack_slug)}&deliverable=${encodeURIComponent(previewDlv.pack_source.deliverable_id)}&revision=${previewDlv.pack_source.revision}`}>查看原审批单</a>
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadDlv(previewDlv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> 下载
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIterateDeliverableInChat(previewDlv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-soft text-brand text-xs font-medium cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" /> {previewDlv.session_id ? '回原对话修改' : '在项目对话中迭代'}
                          </button>
                        </div>
                      </div>
                      <div className="max-h-[45vh] overflow-y-auto text-sm">
                        <MarkdownContent content={previewDlv.content || ''} />
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            )}

            {/* 子视图 4：项目数字员工团队与多智能体协作历史 */}
            {subTab === 'team' && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">项目数字员工团队与多智能体协作记录</h2>
                    <p className="text-xs text-muted">同一批数字员工在工作台、Argi IM 与企业微信/微信桥接中共享身份、岗位技能与项目记忆。</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTeamModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" /> 发起多智能体团队协作
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(workspace.assigned_bots || []).map((b: any) => (
                    <div key={b.id} className="p-3.5 rounded-xl border border-line bg-panel/60 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold" style={{ backgroundColor: b.avatar_color || '#7C3AED' }}>
                          {String(b.name).slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">{b.name}</div>
                          <div className="text-[11px] text-muted truncate">@{b.handle}</div>
                        </div>
                      </div>
                      <div className="text-[11px] text-muted">{b.role_title}</div>
                    </div>
                  ))}
                </div>

                {(workspace.team_runs || []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-line">
                    <h3 className="text-xs font-bold text-ink">近期团队协作记录 ({workspace.team_runs.length})</h3>
                    {workspace.team_runs.map((r: any) => (
                      <div key={r.id} className="p-3.5 rounded-xl border border-line bg-panel/40 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {r.goal}
                          </span>
                          <span className="text-[11px] text-muted">{r.created_at}</span>
                        </div>
                        <div className="text-[11px] text-muted">{r.review_output}</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 子视图 5：项目资料与知识库 */}
            {subTab === 'kb' && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">项目资料与专属知识库</h2>
                    <p className="text-xs text-muted">录入到此空间的文档会自动注入本项目的助理对话与任务执行上下文，无需反复粘贴背景。</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!workspace.kb_space && (
                      <button
                        type="button"
                        disabled={kbBusy}
                        onClick={() => handleBindKbSpace('')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 bg-brand-soft text-brand text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <BookOpen className="w-3.5 h-3.5" /> 一键建专属知识库
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddKbDoc((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> 录入项目资料
                    </button>
                  </div>
                </div>

                {(workspace.available_kb_spaces || []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted">绑定知识空间：</span>
                    <select
                      value={proj.kb_space_id || ''}
                      disabled={kbBusy}
                      onChange={(e) => {
                        if (e.target.value) void handleBindKbSpace(e.target.value);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-line bg-panel text-ink text-xs"
                    >
                      <option value="">（未单独绑定，仅走租户默认三层 RAG）</option>
                      {(workspace.available_kb_spaces || []).map((sp: any) => (
                        <option key={sp.id} value={sp.id}>
                          [{sp.scope === 'personal' ? '个人' : sp.scope === 'site' ? '整站' : '团队'}] {sp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {showAddKbDoc && (
                  <form onSubmit={handleAddKbDoc} className="p-4 rounded-xl border border-brand/30 bg-panel space-y-3 text-xs">
                    <input
                      required
                      value={kbDocTitle}
                      onChange={(e) => setKbDocTitle(e.target.value)}
                      placeholder="资料标题（例如：项目需求基线 / 报价约束 / 客户沟通纪要）"
                      className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink"
                    />
                    <textarea
                      required
                      rows={5}
                      value={kbDocContent}
                      onChange={(e) => setKbDocContent(e.target.value)}
                      placeholder="粘贴 Markdown 文本、规范要求或业务数据摘要（若尚未绑定知识空间，保存时自动创建专属空间）…"
                      className="w-full p-3 rounded-xl border border-line bg-surface text-ink font-mono"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setShowAddKbDoc(false)} className="px-3 py-1.5 rounded-lg border border-line cursor-pointer">取消</button>
                      <button type="submit" disabled={kbBusy} className="px-4 py-1.5 rounded-lg bg-accent text-surface font-medium cursor-pointer disabled:opacity-50">
                        {kbBusy ? '保存中…' : '存入项目知识库'}
                      </button>
                    </div>
                  </form>
                )}

                {workspace.kb_space ? (
                  <div className="space-y-2">
                    <div className="text-xs text-muted">
                      当前已绑定空间：<b className="text-ink">{workspace.kb_space.name}</b>（共 {(workspace.kb_documents || []).length} 篇）
                    </div>
                    {(workspace.kb_documents || []).length === 0 ? (
                      <div className="p-5 text-center text-xs text-muted border border-dashed border-line rounded-xl">
                        空间已绑定，点击右上角「录入项目资料」添加第一篇文档。
                      </div>
                    ) : (
                      (workspace.kb_documents || []).map((doc: any) => (
                        <div key={doc.id} className="p-3 rounded-xl border border-line bg-panel/60 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-ink">{doc.title}</span>
                            <span className="text-muted shrink-0">{doc.updated_at}</span>
                          </div>
                          {doc.summary && <div className="text-muted line-clamp-2">{doc.summary}</div>}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-muted border border-dashed border-line rounded-xl">
                    尚未绑定专属知识空间，点击上方「一键建专属知识库」或直接「录入项目资料」即可自动创建并注入对话。
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* 新建项目弹窗 */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreate(false);
          }}
        >
          <form onSubmit={handleCreateProject} className="bg-surface border border-line rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">新建项目</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-muted hover:text-ink cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <label className="block text-xs space-y-1">
              <span className="text-muted font-medium">项目名称 *</span>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：Q2 北美新品上市增长项目"
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="text-muted font-medium">项目背景与目标</span>
              <textarea
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="说明核心产出目标、关键时间节点和约束条件…"
                className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <span className="text-muted font-medium">项目标识色</span>
              <div className="flex gap-2">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer ${newColor === c ? 'ring-2 ring-offset-2 ring-brand' : ''}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border border-line text-xs cursor-pointer">取消</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-accent text-surface text-xs font-semibold cursor-pointer">创建项目</button>
            </div>
          </form>
        </div>
      )}

      {proj && (
        <IndustryImDrawer
          contextType="project"
          contextId={proj.id}
          title={`项目群 · ${proj.name}`}
          externalOpen={imDrawerOpen}
          onExternalOpenChange={setImDrawerOpen}
          onWorkspaceMutated={() => void loadWorkspace(proj.id)}
          onOpenTask={onOpenTask}
          showRailWhenClosed
        />
      )}

      <TeamCollabModal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        projectId={proj?.id || ''}
        defaultGoal={proj ? `围绕项目「${proj.name}」制定阶段性推进方案与交付清单` : ''}
        onCompleted={() => {
          if (proj?.id) void loadWorkspace(proj.id);
        }}
      />
    </div>
  );
};
