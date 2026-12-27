import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api, downloadFileUrl, streamRunEvents } from '../lib/api';
import { SmoothTypewriter } from '../lib/smoothTypewriter';
import type { ApprovalItem, Artifact, RunEvent, RunRecord, TaskItem } from '../types/api';
import { openPackTask, summaryLabel, type PackTaskSummary } from './packs/summary';
import { MarkdownContent } from './MarkdownContent';

interface TasksViewProps {
  initialTaskId?: string;
  onApprovalsChanged: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-subtle text-muted',
  running: 'bg-brand-soft text-brand',
  waiting_approval: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  done: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  succeeded: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  failed: 'bg-red-500/15 text-red-600 dark:text-red-400',
  cancelled: 'bg-subtle text-muted',
  stopped: 'bg-subtle text-muted',
};

const EVENT_LABEL: Record<string, string> = {
  message: '① 指令落库',
  authz: '② 治理授权',
  reasoning: '思考推理',
  tool: '③ 工具执行',
  confirmation: '安全确认门',
  delta: '流式输出',
  receipt: '④ 终态回执',
};

const ACTIVE_RUN_STATUSES = new Set(['queued', 'running', 'waiting_approval']);

export const TasksView: React.FC<TasksViewProps> = ({ initialTaskId, onApprovalsChanged }) => {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [packTasks, setPackTasks] = useState<PackTaskSummary[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectFilter, setProjectFilter] = useState('');
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [selectedId, setSelectedId] = useState(initialTaskId || '');
  const [mobileShowDetail, setMobileShowDetail] = useState(Boolean(initialTaskId));
  const [detail, setDetail] = useState<{
    task: TaskItem;
    runs: RunRecord[];
    artifacts: Artifact[];
    latest_events: RunEvent[];
  } | null>(null);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [runEvents, setRunEvents] = useState<RunEvent[]>([]);
  const [runOutput, setRunOutput] = useState('');
  const [runReasoning, setRunReasoning] = useState('');
  const [streamingRunId, setStreamingRunId] = useState('');

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newRunner, setNewRunner] = useState<'hermes' | 'direct'>('hermes');
  const [preview, setPreview] = useState<{ path: string; content: string } | null>(null);
  const [msg, setMsg] = useState('');

  const stopSseRef = useRef<(() => void) | null>(null);
  const writerRef = useRef<SmoothTypewriter | null>(null);
  const seenDeltaSeqRef = useRef<Set<number>>(new Set());

  const extractRunStreams = (events: RunEvent[]) => {
    let text = '';
    let reasoning = '';
    const seen = new Set<number>();
    for (const ev of events) {
      if (ev.type === 'delta') {
        seen.add(ev.seq);
        text += String(ev.payload?.text || '');
      } else if (ev.type === 'reasoning') {
        seen.add(ev.seq);
        reasoning += String(ev.payload?.text || '');
      }
    }
    return { text, reasoning, seen };
  };

  const listSeq = useRef(0);
  const filterRef = useRef('');
  const loadAll = async (projId = filterRef.current) => {
    const seq = ++listSeq.current;
    try {
      const [tRes, aRes, pRes] = await Promise.all([
        api.listTasks('', '', { project_id: projId || undefined, include_my_packs: true }),
        api.listApprovals('PENDING'),
        api.listProjects().catch(() => ({ items: [] })),
      ]);
      if (seq !== listSeq.current) return;
      setTasks(tRes.items);
      setPackTasks(tRes.pack_tasks || []);
      setProjects(pRes.items || []);
      setApprovals(aRes.items);
      if (!selectedId && tRes.items.length > 0) {
        setSelectedId(tRes.items[0].id);
      }
    } catch {
      // ignore
    }
  };

  const attachLiveStream = (runId: string, tid: string, initialText = '', initialSeen?: Set<number>) => {
    stopSseRef.current?.();
    writerRef.current?.cancel();
    seenDeltaSeqRef.current = new Set(initialSeen ? Array.from(initialSeen) : []);
    setStreamingRunId(runId);

    const writer = new SmoothTypewriter({
      onUpdate: (visible) => {
        setRunOutput(visible);
      },
      onDone: async () => {
        setStreamingRunId('');
        await loadAll();
        await loadDetail(tid, false);
        onApprovalsChanged();
      },
    });
    if (initialText) {
      writer.setFullText(initialText);
      writer.flushNow();
    }
    writerRef.current = writer;

    stopSseRef.current = streamRunEvents(
      runId,
      (ev: RunEvent) => {
        if (ev.type === 'delta') {
          if (seenDeltaSeqRef.current.has(ev.seq)) return;
          seenDeltaSeqRef.current.add(ev.seq);
          const chunk = String(ev.payload?.text || '');
          if (chunk) writer.push(chunk);
          return;
        }
        if (ev.type === 'reasoning') {
          if (seenDeltaSeqRef.current.has(ev.seq)) return;
          seenDeltaSeqRef.current.add(ev.seq);
          const rChunk = String(ev.payload?.text || '');
          if (rChunk) setRunReasoning((prev) => prev + rChunk);
          return;
        }
        setRunEvents((prev) => (prev.some((p) => p.seq === ev.seq) ? prev : [...prev, ev]));
        if (ev.type === 'confirmation') {
          onApprovalsChanged();
          api.listApprovals('PENDING').then((a) => setApprovals(a.items)).catch(() => {});
        }
      },
      () => {
        writer.finish();
      },
      () => {
        writer.cancel();
        setStreamingRunId('');
      },
    );
  };

  const loadDetail = async (tid: string, subscribeIfActive = true) => {
    if (!tid) {
      setDetail(null);
      setRunEvents([]);
      setRunOutput('');
      setRunReasoning('');
      return;
    }
    try {
      const d = await api.getTask(tid);
      setDetail(d);
      if (d.runs.length > 0) {
        const latest = d.runs[0];
        setSelectedRunId(latest.id);
        setRunEvents(d.latest_events.filter((e) => e.type !== 'delta' && e.type !== 'reasoning'));
        const extracted = extractRunStreams(d.latest_events);
        setRunOutput(extracted.text);
        setRunReasoning(extracted.reasoning);
        if (subscribeIfActive && ACTIVE_RUN_STATUSES.has(latest.status)) {
          attachLiveStream(latest.id, tid, extracted.text, extracted.seen);
        } else {
          stopSseRef.current?.();
          writerRef.current?.cancel();
          setStreamingRunId('');
        }
      } else {
        setSelectedRunId('');
        setRunEvents([]);
        setRunOutput('');
        setRunReasoning('');
        stopSseRef.current?.();
        writerRef.current?.cancel();
        setStreamingRunId('');
      }
    } catch {
      setDetail(null);
    }
  };

  useEffect(() => {
    const refresh = () => { void loadAll(); };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      listSeq.current++;
      window.removeEventListener('focus', refresh);
      stopSseRef.current?.();
      writerRef.current?.cancel();
    };
  }, []);

  useEffect(() => {
    if (initialTaskId) {
      setSelectedId(initialTaskId);
      setMobileShowDetail(true);
    }
  }, [initialTaskId]);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId]);

  const handleSelectRun = async (run: RunRecord) => {
    setSelectedRunId(run.id);
    try {
      const r = await api.getRun(run.id);
      setRunEvents(r.events.filter((e) => e.type !== 'delta' && e.type !== 'reasoning'));
      const extracted = extractRunStreams(r.events);
      setRunOutput(extracted.text);
      setRunReasoning(extracted.reasoning);
      if (ACTIVE_RUN_STATUSES.has(r.run.status)) {
        attachLiveStream(run.id, selectedId, extracted.text, extracted.seen);
      } else {
        stopSseRef.current?.();
        writerRef.current?.cancel();
        setStreamingRunId('');
      }
    } catch {
      // ignore
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await api.createTask({
        title: newTitle.trim(),
        description: newDesc.trim(),
        runner: newRunner,
        run_immediately: true,
      });
      setNewTitle('');
      setNewDesc('');
      setCreating(false);
      await loadAll();
      setSelectedId(res.task.id);
      setMobileShowDetail(true);
      setMsg(`任务「${res.task.title}」已创建并启动实时执行`);
    } catch (err: any) {
      setMsg(err?.message || '创建任务失败');
    }
  };

  const handleRunTask = async (tid: string) => {
    try {
      await api.runTask(tid);
      setMsg('已提交异步执行，正在实时接收回执流');
      await loadAll();
      await loadDetail(tid, true);
    } catch (err: any) {
      setMsg(err?.message || '启动失败');
    }
  };

  const handleStopRun = async (rid: string) => {
    try {
      await api.stopRun(rid);
      setMsg('已发送取消指令');
      await loadAll();
      await loadDetail(selectedId, false);
    } catch (err: any) {
      setMsg(err?.message || '取消失败');
    }
  };

  const handleDeleteTask = async (tid: string) => {
    await api.deleteTask(tid);
    if (selectedId === tid) {
      setSelectedId('');
      setMobileShowDetail(false);
    }
    await loadAll();
  };

  const handleExportAudit = async (tid: string) => {
    try {
      const res = await api.exportTaskAudit(tid);
      const blob = new Blob([res.jsonl], { type: 'application/x-ndjson;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `argiai-audit-${tid}.jsonl`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setMsg(err?.message || '导出失败');
    }
  };

  const handleApproval = async (aid: string, decision: 'approve' | 'reject') => {
    try {
      await api.decideApproval(aid, decision);
      onApprovalsChanged();
      await loadAll();
      if (selectedId) await loadDetail(selectedId, true);
    } catch (err: any) {
      setMsg(err?.message || '审批失败');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-ink">任务与执行空间</h2>
            <p className="text-[11px] text-muted hidden sm:block">异步执行、实时 SSE 回执流、运行中取消重跑与产物落盘</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {projects.length > 0 && (
            <select
              value={projectFilter}
              onChange={(e) => {
                const v = e.target.value;
                filterRef.current = v;
                setProjectFilter(v);
                void loadAll(v);
              }}
              className="px-2.5 py-1.5 rounded-full border border-line bg-panel text-xs text-ink"
              title="按所属项目筛选任务"
            >
              <option value="">全部项目任务</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  项目：{p.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => {
              loadAll();
              if (selectedId) loadDetail(selectedId);
            }}
            className="p-1.5 rounded-full border border-line text-muted hover:text-ink hover:bg-panel cursor-pointer"
            title="刷新"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            新建任务
          </button>
        </div>
      </header>

      {msg && (
        <div className="px-6 py-2 bg-brand-soft/60 border-b border-brand/15 flex items-center justify-between text-xs text-ink">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Authorized Industry Pack Tasks Read-Only Aggregated Banner (Preserves G1 Isolation) */}
      {packTasks.length > 0 && (
        <div className="px-4 md:px-6 py-2.5 bg-brand-soft/40 border-b border-brand/20 space-y-2 shrink-0">
          <div className="text-xs font-semibold text-brand flex items-center justify-between gap-2">
            <span>我参与 / 待我审批的行业包任务汇总（{packTasks.length} · 仅展示本人权限范围内只读摘要）</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {packTasks.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => openPackTask(pt)}
                className="shrink-0 text-left px-3 py-2 rounded-xl bg-surface border border-brand/25 hover:border-brand text-xs space-y-0.5 cursor-pointer"
              >
                <div className="font-semibold text-ink">
                  [{pt.pack_name}] {pt.title}
                </div>
                <div className="text-[11px] text-muted">
                  {summaryLabel(pt)} → 查看任务
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pending Approvals Banner */}
      {approvals.length > 0 && (
        <div className="px-4 md:px-6 py-3 bg-amber-500/10 border-b border-amber-500/20 space-y-2 shrink-0">
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" />
            待人工审批的高危操作（{approvals.length}）
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {approvals.map((a) => (
              <div key={a.id} className="bg-surface border border-amber-500/30 rounded-xl p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink truncate">{a.title}</div>
                  <div className="text-[11px] text-muted truncate">{a.reason}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleApproval(a.id, 'reject')}
                    className="px-3 py-1 rounded-full border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                  >
                    拒绝
                  </button>
                  <button
                    onClick={() => handleApproval(a.id, 'approve')}
                    className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                  >
                    批准
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTask} className="w-full max-w-md bg-surface border border-line rounded-3xl p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">新建异步执行任务</h3>
              <button type="button" onClick={() => setCreating(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">任务标题</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                placeholder="例如：汇总本周工作区文件并生成简报"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">详细执行指令</label>
              <textarea
                rows={4}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                placeholder="输入给 Hermes Agent 的具体目标与输出要求..."
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">执行引擎</label>
              <select
                value={newRunner}
                onChange={(e) => setNewRunner(e.target.value as 'hermes' | 'direct')}
                className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink"
              >
                <option value="hermes">Hermes Agent 内核（推荐）</option>
                <option value="direct">直连模型多步代理</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreating(false)} className="px-3.5 py-1.5 rounded-full border border-line text-xs text-ink cursor-pointer">
                取消
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer">
                创建并立即运行
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Main Split View (Responsive on Mobile) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Task List */}
        <div
          className={`${
            mobileShowDetail ? 'hidden md:block' : 'block'
          } w-full md:w-80 border-r border-line overflow-y-auto p-3 space-y-2 bg-panel/40 shrink-0`}
        >
          {tasks.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted">
              暂无任务。可点击右上角「新建任务」，或在对话工作区点击「转为任务」。
            </div>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  setSelectedId(t.id);
                  setMobileShowDetail(true);
                }}
                className={`p-3 rounded-2xl border transition cursor-pointer ${
                  selectedId === t.id
                    ? 'bg-surface border-brand/40 shadow-2xs'
                    : 'bg-surface/60 border-line hover:border-brand/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-medium text-ink line-clamp-2">{t.title}</div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${STATUS_BADGE[t.status] || STATUS_BADGE.pending}`}>
                    {t.status}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                  <span className="font-mono">{t.runner}</span>
                  <div className="flex items-center gap-2">
                    <span>{t.artifacts_count || 0} 产物</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTask(t.id);
                      }}
                      className="hover:text-red-500 cursor-pointer"
                      title="删除任务"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right Detail & Real-time SSE 4-Stage Audit Receipt */}
        <div
          className={`${
            mobileShowDetail ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col min-w-0 overflow-y-auto p-4 md:p-6 space-y-6`}
        >
          <button
            onClick={() => setMobileShowDetail(false)}
            className="md:hidden inline-flex items-center gap-1.5 text-xs text-brand font-medium self-start cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回任务列表
          </button>

          {!detail ? (
            <div className="py-20 text-center text-xs text-muted">请选择左侧任务查看执行历史与四段审计回执</div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-ink">{detail.task.title}</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${STATUS_BADGE[detail.task.status] || STATUS_BADGE.pending}`}>
                      {detail.task.status}
                    </span>
                    {streamingRunId && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-brand font-medium">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        SSE 实时同步中
                      </span>
                    )}
                  </div>
                  {detail.task.description && (
                    <p className="text-xs text-muted mt-1.5 whitespace-pre-wrap">{detail.task.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {detail.runs[0] && ACTIVE_RUN_STATUSES.has(detail.runs[0].status) ? (
                    <button
                      onClick={() => handleStopRun(detail.runs[0].id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-medium cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      取消运行
                    </button>
                  ) : (
                    <button
                      onClick={() => handleRunTask(detail.task.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                    >
                      {detail.runs.length > 0 ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {detail.runs.length > 0 ? '重新执行' : '启动执行'}
                    </button>
                  )}
                  <button
                    onClick={() => handleExportAudit(detail.task.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-line text-xs text-ink hover:bg-panel cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-brand" />
                    导出 JSONL 回执
                  </button>
                </div>
              </div>

              {/* Runs selector */}
              {detail.runs.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-ink mb-2">运行记录（{detail.runs.length}）</div>
                  <div className="flex flex-wrap gap-2">
                    {detail.runs.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => handleSelectRun(r)}
                        className={`px-3 py-1.5 rounded-full border text-xs flex items-center gap-2 cursor-pointer transition ${
                          selectedRunId === r.id ? 'border-brand bg-brand-soft text-brand font-medium' : 'border-line text-muted hover:text-ink'
                        }`}
                      >
                        <span className="font-mono">{r.id}</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${STATUS_BADGE[r.status] || ''}`}>{r.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Live / Final AI Markdown Output */}
              {(runOutput || runReasoning || streamingRunId) && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-ink flex items-center gap-2">
                      <span>AI 执行正文输出</span>
                      {streamingRunId && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-medium">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          实时流式输出中
                        </span>
                      )}
                    </div>
                  </div>
                  {runReasoning && (
                    <details className="bg-panel border border-line rounded-xl px-3.5 py-2 text-xs text-muted">
                      <summary className="cursor-pointer font-medium text-ink/80 select-none">思考过程（点击展开）</summary>
                      <div className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">{runReasoning}</div>
                    </details>
                  )}
                  <div className="p-4 rounded-2xl bg-panel/70 border border-line">
                    {runOutput ? (
                      <MarkdownContent content={runOutput} streaming={Boolean(streamingRunId)} />
                    ) : (
                      <div className="text-xs text-muted inline-flex items-center gap-1.5">
                        <span>正在思考并调度工具执行任务</span>
                        <span className="argi-stream-caret" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 4-Stage Audit Timeline */}
              <div>
                <div className="text-xs font-semibold text-ink mb-2.5">四段审计回执（指令 → 授权 → 工具/确认门 → 终态产物）</div>
                {runEvents.length === 0 ? (
                  <div className="text-xs text-muted bg-panel rounded-2xl p-4 border border-line">暂无执行回执</div>
                ) : (
                  <div className="space-y-2">
                    {runEvents.map((ev) => (
                      <div key={ev.seq} className="p-3 rounded-2xl bg-panel border border-line text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-ink flex items-center gap-1.5">
                            {ev.type === 'receipt' ? (
                              ev.payload.status === 'succeeded' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-red-500" />
                              )
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-brand" />
                            )}
                            <span>{EVENT_LABEL[ev.type] || ev.type}</span>
                            <span className="text-[10px] font-mono text-muted">#{ev.seq}</span>
                          </span>
                          <span className="text-[11px] text-muted font-mono">{ev.at}</span>
                        </div>
                        <pre className="text-[11px] font-mono text-muted bg-surface border border-line rounded-xl p-2.5 overflow-x-auto">
                          {JSON.stringify(ev.payload, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Artifacts */}
              <div>
                <div className="text-xs font-semibold text-ink mb-2.5">生成产物（{detail.artifacts.length}）</div>
                {detail.artifacts.length === 0 ? (
                  <div className="text-xs text-muted">尚未产出文件</div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {detail.artifacts.map((art) => (
                      <div key={art.id} className="p-3 rounded-2xl bg-panel border border-line flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-ink truncate">{art.name}</div>
                          <div className="text-[11px] font-mono text-muted truncate">{art.path}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={async () => {
                              const f = await api.readFile(art.path);
                              setPreview({ path: f.path, content: f.content });
                            }}
                            className="px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-medium cursor-pointer"
                          >
                            预览
                          </button>
                          <a
                            href={downloadFileUrl(art.path)}
                            className="p-1.5 rounded-full border border-line text-muted hover:text-ink"
                            title="下载"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {preview && (
                <div className="border border-line rounded-2xl overflow-hidden bg-panel">
                  <div className="px-4 py-2 border-b border-line flex items-center justify-between bg-surface">
                    <span className="text-xs font-mono text-ink">{preview.path}</span>
                    <button onClick={() => setPreview(null)} className="text-muted hover:text-ink cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 max-h-96 overflow-auto">
                    {preview.path.endsWith('.md') ? (
                      <MarkdownContent content={preview.content} />
                    ) : (
                      <pre className="text-xs font-mono text-ink whitespace-pre-wrap">{preview.content}</pre>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
