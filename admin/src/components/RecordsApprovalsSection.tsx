import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  FileArchive,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  StopCircle,
  Trash2,
  XCircle,
} from 'lucide-react';
import { adminApi, downloadFileUrl, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatAdminStatus, formatBytes, formatTime, Modal, SectionHeader } from './UiKit';
import { MarkdownContent } from './MarkdownContent';

export const RecordsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [tab, setTab] = useState<'sessions' | 'tasks' | 'runs' | 'artifacts'>('sessions');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [artifacts, setArtifacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [sessionDetail, setSessionDetail] = useState<any>(null);
  const [runDetail, setRunDetail] = useState<any>(null);

  const tid = scopeTenant === '*' ? undefined : scopeTenant;
  const canDeleteSession = me.is_super_admin || me.permissions.includes('session.delete');
  const canDeleteTask = me.is_super_admin || me.permissions.includes('task.delete');

  const load = async () => {
    setLoading(true);
    try {
      if (tab === 'sessions') {
        const res = await adminApi.listSessions({ tenant_id: tid, q, include_deleted: true });
        setSessions(res.items);
      } else if (tab === 'tasks') {
        const res = await adminApi.listTasks({ tenant_id: tid, status: statusFilter || undefined, q, include_deleted: true });
        setTasks(res.items);
      } else if (tab === 'runs') {
        const res = await adminApi.listRuns({ tenant_id: tid, status: statusFilter || undefined });
        setRuns(res.items);
      } else {
        const res = await adminApi.listArtifacts({ tenant_id: tid });
        setArtifacts(res.items);
      }
    } catch (err: any) {
      onToast(err?.message || '加载业务记录失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tab, scopeTenant, statusFilter]);

  const exportTaskJsonl = async (taskId: string) => {
    try {
      const res = await adminApi.exportTaskAudit(taskId);
      const blob = new Blob([res.jsonl], { type: 'application/x-ndjson;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `argiai-audit-${taskId}.jsonl`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(`已导出 ${res.count} 条四段审计回执`);
    } catch (err: any) {
      onToast(err?.message || '导出失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="全量业务记录中心"
        subtitle="集中审计与治理全租户对话会话、消息正文、正式异步任务、Agent 执行轨迹与归档产物"
        actions={
          <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'sessions', label: '对话与消息记录', icon: MessageSquare },
          { id: 'tasks', label: '正式异步任务', icon: CheckSquare },
          { id: 'runs', label: '执行与四段回执', icon: Activity },
          { id: 'artifacts', label: '任务产物归档', icon: FileArchive },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTab(t.id as any); setStatusFilter(''); }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <Card>
        {(tab === 'sessions' || tab === 'tasks' || tab === 'runs') && (
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            {(tab === 'sessions' || tab === 'tasks') && (
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && load()}
                  placeholder="按标题、ID 或发起人搜索..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
                />
              </div>
            )}
            {(tab === 'tasks' || tab === 'runs') && (
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="">全部状态</option>
                {tab === 'tasks' ? (
                  <>
                    <option value="pending">待处理</option>
                    <option value="running">运行中</option>
                    <option value="waiting_approval">待审批</option>
                    <option value="done">已完成</option>
                    <option value="failed">执行失败</option>
                    <option value="cancelled">已取消</option>
                  </>
                ) : (
                  <>
                    <option value="running">运行中</option>
                    <option value="waiting_approval">待审批</option>
                    <option value="succeeded">执行成功</option>
                    <option value="failed">执行失败</option>
                    <option value="stopped">已中止</option>
                  </>
                )}
              </select>
            )}
            <button type="button" onClick={load} className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink hover:bg-line cursor-pointer">查询</button>
          </div>
        )}

        {/* Sessions Table */}
        {tab === 'sessions' && (
          loading && sessions.length === 0 ? <div className="py-10 text-center text-xs text-muted">正在加载会话记录…</div> :
          sessions.length === 0 ? <EmptyState text="暂无会话记录" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-muted border-b border-line">
                    <th className="pb-2.5 font-medium">会话标题 / ID</th>
                    <th className="pb-2.5 font-medium">租户 / 发起人</th>
                    <th className="pb-2.5 font-medium">消息 / 运行</th>
                    <th className="pb-2.5 font-medium">状态</th>
                    <th className="pb-2.5 font-medium">更新时间</th>
                    <th className="pb-2.5 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-panel/60">
                      <td className="py-2.5">
                        <div className="font-semibold text-ink max-w-xs truncate">{s.title}</div>
                        <div className="text-[10px] text-muted font-mono">{s.id} · {s.runner}</div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">
                        <div>{s.tenant_id}</div>
                        <div className="text-muted">@{s.owner_id}</div>
                      </td>
                      <td className="py-2.5 font-mono">{s.messages_count ?? 0} / {s.runs_count ?? 0}</td>
                      <td className="py-2.5">
                        <Badge tone={s.deleted_at ? 'amber' : 'green'}>{s.deleted_at ? '已软删' : '正常'}</Badge>
                      </td>
                      <td className="py-2.5 text-muted">{formatTime(s.updated_at)}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setSessionDetail(await adminApi.getSessionDetail(s.id));
                              } catch (err: any) {
                                onToast(err?.message || '读取会话详情失败', false);
                              }
                            }}
                            className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft cursor-pointer"
                            title="查看完整对话消息"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteSession && s.deleted_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.restoreSession(s.id);
                                onToast('已恢复会话');
                                await load();
                              }}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                              title="恢复软删"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteSession && (
                            <button
                              type="button"
                              onClick={async () => {
                                const hard = Boolean(s.deleted_at);
                                if (!window.confirm(hard ? `确认彻底物理清除会话「${s.title}」及其全部消息？不可恢复！` : `确认软删除会话「${s.title}」？`)) return;
                                await adminApi.deleteSession(s.id, hard);
                                onToast(hard ? '已彻底清除会话' : '已软删除会话');
                                await load();
                              }}
                              className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                              title={s.deleted_at ? '彻底物理清除' : '软删除'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Tasks Table */}
        {tab === 'tasks' && (
          loading && tasks.length === 0 ? <div className="py-10 text-center text-xs text-muted">正在加载正式任务…</div> :
          tasks.length === 0 ? <EmptyState text="暂无正式任务记录" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-muted border-b border-line">
                    <th className="pb-2.5 font-medium">任务标题 / ID</th>
                    <th className="pb-2.5 font-medium">租户 / 发起人</th>
                    <th className="pb-2.5 font-medium">状态</th>
                    <th className="pb-2.5 font-medium">产物数</th>
                    <th className="pb-2.5 font-medium">更新时间</th>
                    <th className="pb-2.5 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-panel/60">
                      <td className="py-2.5">
                        <div className="font-semibold text-ink max-w-xs truncate">{t.title}</div>
                        <div className="text-[10px] text-muted font-mono">{t.id} · {t.runner} / {t.model || '—'}</div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">
                        <div>{t.tenant_id}</div>
                        <div className="text-muted">@{t.owner_id}</div>
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1">
                          <Badge tone={t.status === 'done' ? 'green' : t.status === 'failed' ? 'red' : t.status === 'running' ? 'blue' : 'amber'}>{formatAdminStatus(t.status)}</Badge>
                          {t.deleted_at && <Badge tone="amber">已软删</Badge>}
                        </div>
                      </td>
                      <td className="py-2.5 font-mono">{t.artifacts_count ?? 0}</td>
                      <td className="py-2.5 text-muted">{formatTime(t.updated_at)}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!t.deleted_at && (
                            <button type="button" onClick={() => exportTaskJsonl(t.id)} title="导出四段审计 JSONL" className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft cursor-pointer">
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteTask && t.deleted_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.restoreTask(t.id);
                                onToast('已恢复任务');
                                await load();
                              }}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteTask && (
                            <button
                              type="button"
                              onClick={async () => {
                                const hard = Boolean(t.deleted_at);
                                if (!window.confirm(hard ? `确认彻底物理清除任务「${t.title}」？` : `确认软删除任务「${t.title}」？`)) return;
                                await adminApi.deleteTask(t.id, hard);
                                onToast(hard ? '已彻底清除任务' : '已软删除任务');
                                await load();
                              }}
                              className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Runs Table */}
        {tab === 'runs' && (
          loading && runs.length === 0 ? <div className="py-10 text-center text-xs text-muted">正在加载执行记录…</div> :
          runs.length === 0 ? <EmptyState text="暂无执行记录" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-muted border-b border-line">
                    <th className="pb-2.5 font-medium">Run ID / 指令</th>
                    <th className="pb-2.5 font-medium">租户 / 引擎</th>
                    <th className="pb-2.5 font-medium">状态</th>
                    <th className="pb-2.5 font-medium">起止时间</th>
                    <th className="pb-2.5 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {runs.map((r) => (
                    <tr key={r.id} className="hover:bg-panel/60">
                      <td className="py-2.5 max-w-md">
                        <div className="font-medium text-ink truncate">{r.prompt || r.id}</div>
                        <div className="text-[10px] text-muted font-mono">{r.id} · {r.kind} {r.error ? `· ⚠️ ${r.error}` : ''}</div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">
                        <div>{r.tenant_id} (@{r.owner_id})</div>
                        <div className="text-muted">{r.runner} / {r.model || '—'}</div>
                      </td>
                      <td className="py-2.5">
                        <Badge tone={r.status === 'succeeded' ? 'green' : r.status === 'failed' ? 'red' : r.status === 'running' ? 'blue' : 'amber'}>{formatAdminStatus(r.status)}</Badge>
                      </td>
                      <td className="py-2.5 text-[11px] text-muted">
                        <div>{formatTime(r.started_at)}</div>
                        <div>{formatTime(r.ended_at)}</div>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setRunDetail(await adminApi.getRunEvents(r.id));
                              } catch (err: any) {
                                onToast(err?.message || '读取事件回执失败', false);
                              }
                            }}
                            title="查看四段审计回执"
                            className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {['queued', 'running', 'waiting_approval'].includes(r.status) && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.stopRun(r.id);
                                onToast(`已发送强制停止信号至 ${r.id}`);
                                await load();
                              }}
                              title="强制停止"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"
                            >
                              <StopCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Artifacts Table */}
        {tab === 'artifacts' && (
          loading && artifacts.length === 0 ? <div className="py-10 text-center text-xs text-muted">正在加载归档产物…</div> :
          artifacts.length === 0 ? <EmptyState text="暂无归档产物" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-muted border-b border-line">
                    <th className="pb-2.5 font-medium">产物名称 / 路径</th>
                    <th className="pb-2.5 font-medium">租户 / 归属 Run</th>
                    <th className="pb-2.5 font-medium">大小</th>
                    <th className="pb-2.5 font-medium">创建时间</th>
                    <th className="pb-2.5 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {artifacts.map((a) => (
                    <tr key={a.id} className="hover:bg-panel/60">
                      <td className="py-2.5">
                        <div className="font-semibold text-ink">{a.name}</div>
                        <div className="text-[10px] text-muted font-mono">{a.path}</div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">
                        <div>{a.tenant_id}</div>
                        <div className="text-muted">{a.run_id}</div>
                      </td>
                      <td className="py-2.5 font-mono">{formatBytes(a.size)}</td>
                      <td className="py-2.5 text-muted">{formatTime(a.created_at)}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {a.tenant_id === me.tenant_id && (
                            <a href={downloadFileUrl(a.path)} className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft" title="下载">
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`确认清理产物记录 ${a.name}？`)) return;
                              await adminApi.deleteArtifact(a.id);
                              onToast('已清理产物记录');
                              await load();
                            }}
                            className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </Card>

      {/* Session Messages Modal */}
      <Modal
        open={Boolean(sessionDetail)}
        title={`会话完整记录：${sessionDetail?.session?.title || ''}`}
        subtitle={`ID: ${sessionDetail?.session?.id || ''} · 租户: ${sessionDetail?.session?.tenant_id || ''} · 共 ${sessionDetail?.messages?.length || 0} 条消息`}
        onClose={() => setSessionDetail(null)}
        wide
      >
        <div className="space-y-3">
          {(sessionDetail?.messages || []).length === 0 ? (
            <EmptyState text="该会话暂无消息" />
          ) : (
            (sessionDetail?.messages || []).map((m: any) => (
              <div
                key={m.id}
                className={`p-3 rounded-xl border text-xs ${
                  m.role === 'user'
                    ? 'bg-brand-soft/40 border-brand/25 dark:bg-[#252438] dark:border-brand/30'
                    : 'bg-panel border-line'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-muted mb-1 font-mono">
                  <span className="font-bold text-ink uppercase">{m.role}</span>
                  <span>{formatTime(m.created_at)}</span>
                </div>
                {m.reasoning && (
                  <details className="mb-2">
                    <summary className="text-[11px] text-brand cursor-pointer">展开思考过程</summary>
                    <pre className="mt-1 p-2 rounded-lg bg-surface text-[11px] text-muted whitespace-pre-wrap">{m.reasoning}</pre>
                  </details>
                )}
                {m.role === 'user' ? (
                  <div className="whitespace-pre-wrap text-ink leading-relaxed">{m.content}</div>
                ) : (
                  <MarkdownContent content={String(m.content || '')} highlightMentions />
                )}
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Run 4-Stage Receipts Modal */}
      <Modal
        open={Boolean(runDetail)}
        title={`四段审计回执轨迹：${runDetail?.run?.id || ''}`}
        subtitle={`引擎: ${runDetail?.run?.runner || ''} · 模型: ${runDetail?.run?.model || ''} · 状态: ${runDetail?.run?.status || ''}`}
        onClose={() => setRunDetail(null)}
        wide
      >
        <div className="space-y-2">
          {(runDetail?.events || []).map((ev: any) => (
            <div key={ev.id} className="p-2.5 rounded-xl bg-panel border border-line text-xs">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-muted">#{ev.seq}</span>
                  <Badge tone={ev.type === 'confirmation' ? 'amber' : ev.type === 'authz' ? 'blue' : ev.type === 'receipt' ? 'green' : 'default'}>
                    {ev.type}
                  </Badge>
                  <span className="text-[11px] text-muted">{ev.actor}</span>
                </div>
                <span className="text-[10px] text-muted font-mono">{formatTime(ev.at)}</span>
              </div>
              <pre className="text-[11px] font-mono text-ink overflow-x-auto whitespace-pre-wrap break-all">
                {JSON.stringify(ev.payload, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

export const ApprovalsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
  onPendingCountChange?: (count: number) => void;
}> = ({ me, scopeTenant, onToast, onPendingCountChange }) => {
  const [items, setItems] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const reqSeqRef = useRef(0);

  const canDecide = me.is_super_admin || me.permissions.includes('approval.decide');

  const syncPendingBadge = async (tid?: string) => {
    try {
      const pendingRes = await adminApi.listApprovals({ tenant_id: tid, status: 'PENDING' });
      onPendingCountChange?.(pendingRes.items.length);
    } catch {
      // ignore
    }
  };

  const load = async (targetStatus = statusFilter) => {
    const seq = ++reqSeqRef.current;
    const tid = scopeTenant === '*' ? undefined : scopeTenant;
    setLoading(true);
    try {
      const res = await adminApi.listApprovals({
        tenant_id: tid,
        status: targetStatus || undefined,
      });
      if (seq !== reqSeqRef.current) return;
      setItems(res.items);
      if (!targetStatus) {
        onPendingCountChange?.(res.items.filter((x: any) => x.status === 'PENDING').length);
      } else if (targetStatus === 'PENDING') {
        onPendingCountChange?.(res.items.length);
      } else {
        void syncPendingBadge(tid);
      }
    } catch (err: any) {
      if (seq !== reqSeqRef.current) return;
      onToast(err?.message || '加载审批列表失败', false);
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load(statusFilter);
  }, [scopeTenant, statusFilter]);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    try {
      const res = await adminApi.decideApproval(id, decision, notes[id] || '');
      onToast(`${decision === 'approve' ? '已批准放行' : '已拒绝拦截'}${res.hermes_forwarded ? '（已实时回传 Hermes 执行引擎）' : ''}`);
      await load(statusFilter);
    } catch (err: any) {
      onToast(err?.message || '审批提交失败', false);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="高危安全确认门 · 审批治理中心"
        subtitle="所有文件删除/覆写、危险终端命令与外部 MCP 写操作审批单集中审查与人工裁决"
        actions={
          <div className="flex items-center gap-2">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink">
              <option value="">全部状态</option>
              <option value="PENDING">待审批</option>
              <option value="APPROVED">已批准</option>
              <option value="REJECTED">已拒绝</option>
            </select>
            <button type="button" onClick={() => load(statusFilter)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
          </div>
        }
      />

      {loading && items.length === 0 ? (
        <Card><div className="py-10 text-center text-xs text-muted">正在加载高危审批单…</div></Card>
      ) : items.length === 0 ? (
        <Card><EmptyState text="暂无匹配的高危审批单" /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <div
              key={a.id}
              className={`p-4 rounded-2xl bg-surface border ${a.status === 'PENDING' ? 'border-amber-500/45 shadow-xs' : 'border-line'} space-y-3`}
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge tone={a.status === 'PENDING' ? 'amber' : a.status === 'APPROVED' ? 'green' : 'red'}>
                      {formatAdminStatus(a.status)}
                    </Badge>
                    <Badge tone="brand">{a.tool_name || a.action}</Badge>
                    <span className="text-sm font-bold text-ink">{a.title}</span>
                  </div>
                  <div className="text-[11px] text-muted mt-1">
                    单号：<code className="font-mono">{a.id}</code> · 租户：<code className="font-mono">{a.tenant_id}</code> · 发起人：@{a.subject} · {formatTime(a.created_at)}
                  </div>
                  {a.reason && <p className="text-xs text-muted mt-1.5">{a.reason}</p>}
                </div>
                {a.status !== 'PENDING' && (
                  <div className="text-right text-[11px] text-muted">
                    <div>裁决人：<b className="text-ink">@{a.decided_by || 'system'}</b></div>
                    <div>{formatTime(a.decided_at)}</div>
                    {a.decided_note && <div className="text-ink mt-0.5">备注：{a.decided_note}</div>}
                  </div>
                )}
              </div>

              {a.args && Object.keys(a.args).length > 0 && (
                <pre className="text-[11px] font-mono bg-panel border border-line rounded-xl p-3 overflow-x-auto text-ink">
                  {JSON.stringify(a.args, null, 2)}
                </pre>
              )}

              {a.status === 'PENDING' && canDecide && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                  <input
                    value={notes[a.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                    placeholder="填写审批意见备注（可选）..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
                  />
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => decide(a.id, 'approve')}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    批准放行
                  </button>
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => decide(a.id, 'reject')}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    拒绝拦截
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
