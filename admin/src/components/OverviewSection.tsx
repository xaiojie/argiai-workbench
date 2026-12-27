import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Brain,
  Building2,
  CheckCircle2,
  CheckSquare,
  Coins,
  Cpu,
  Database,
  FileText,
  FolderOpen,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatAdminStatus, formatTime, SectionHeader } from './UiKit';
import { ModelIcon } from './ModelIcon';
import { InfraIcon } from './EcosystemIcons';

export const OverviewSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onJump: (tab: string) => void;
  onToast: (msg: string, ok?: boolean) => void;
  onPendingCountChange?: (count: number) => void;
}> = ({ me, scopeTenant, onJump, onToast, onPendingCountChange }) => {
  const [data, setData] = useState<any>(null);
  const [usage, setUsage] = useState<any>(null);
  const [days, setDays] = useState<number>(14);
  const [loading, setLoading] = useState(true);
  const [busyApr, setBusyApr] = useState('');

  const load = async (targetDays = days) => {
    setLoading(true);
    try {
      const tid = scopeTenant === '*' ? undefined : scopeTenant;
      const [res, usg] = await Promise.all([
        adminApi.overview(tid),
        adminApi.usageAnalytics({ tenant_id: tid, days: targetDays }),
      ]);
      setData(res);
      setUsage(usg);
      onPendingCountChange?.(Number(res?.stats?.pending_approvals || 0));
    } catch (err: any) {
      onToast(err?.message || '加载总览失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(days);
  }, [scopeTenant, days]);

  const handleQuickApprove = async (id: string, decision: 'approve' | 'reject') => {
    setBusyApr(id);
    try {
      await adminApi.decideApproval(id, decision, decision === 'approve' ? '后台总览快捷放行' : '后台总览快捷拒绝');
      onToast(decision === 'approve' ? '已批准该高危操作' : '已拒绝该高危操作');
      await load();
    } catch (err: any) {
      onToast(err?.message || '处理审批失败', false);
    } finally {
      setBusyApr('');
    }
  };

  const st = data?.stats || {};
  const h = data?.health || {};
  const dbInfo = data?.db_info || {};
  const tableCounts: Record<string, number> = data?.table_counts || {};

  const kpis = [
    { label: '租户总数', value: st.tenants ?? 0, sub: me.is_super_admin ? `启用 ${st.active_tenants ?? st.tenants ?? 0}` : '本租户隔离视图', icon: Building2, tone: 'text-brand bg-brand-soft', tab: 'tenants' },
    { label: '账号成员', value: st.users ?? 0, sub: `活跃 ${st.active_users ?? 0}`, icon: Users, tone: 'text-blue-600 bg-blue-500/10', tab: 'users' },
    { label: '对话 / 消息', value: `${st.sessions ?? 0} / ${st.messages ?? 0}`, sub: '实时持久化落库', icon: MessageSquare, tone: 'text-indigo-600 bg-indigo-500/10', tab: 'records' },
    { label: '任务 / 执行', value: `${st.tasks ?? 0} / ${st.runs ?? 0}`, sub: `运行中 ${st.running_runs ?? 0} · 失败 ${st.failed_runs ?? 0}`, icon: CheckSquare, tone: 'text-emerald-600 bg-emerald-500/10', tab: 'records' },
    { label: '待处理审批', value: st.pending_approvals ?? 0, sub: `历史总计 ${st.total_approvals ?? 0}`, icon: ShieldAlert, tone: (st.pending_approvals || 0) > 0 ? 'text-amber-600 bg-amber-500/15' : 'text-muted bg-subtle', tab: 'approvals' },
    { label: '长期记忆 / 审计', value: `${st.memories ?? 0} / ${st.audit_logs ?? 0}`, sub: `产物 ${st.artifacts ?? 0} 份`, icon: Brain, tone: 'text-purple-600 bg-purple-500/10', tab: 'data' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="运营与治理总览"
        subtitle={`当前数据视角：${scopeTenant === '*' ? '全平台（所有租户）' : `租户 ${scopeTenant}`} · 数据库：${dbInfo.engine ? `${dbInfo.engine} ${dbInfo.version || ''}`.trim() : '检测中…'}`}
        actions={
          <button
            type="button"
            onClick={() => load(days)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新指标
          </button>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => onJump(k.tab)}
              className="text-left bg-surface border border-line rounded-2xl p-4 hover:border-brand/40 transition cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-medium text-muted">{k.label}</span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${k.tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-xl font-bold text-ink tracking-tight">{k.value}</div>
              <div className="text-[11px] text-muted mt-1 truncate">{k.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Token Usage & Cost Trend Chart */}
      {usage && (() => {
        const uSum = usage.summary || {};
        const daily: any[] = usage.daily || [];
        const maxTok = Math.max(1, ...daily.map((d) => Number(d.total_tokens || 0)));
        const maxRuns = Math.max(1, ...daily.map((d) => Number(d.runs || 0)));
        const fmtTok = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));
        return (
          <Card
            title="Token 消耗、调用量趋势与成本估算"
            subtitle={`最近 ${days} 天统计 · 输入 ${fmtTok(uSum.prompt_tokens || 0)} + 输出 ${fmtTok(uSum.completion_tokens || 0)} · 平均延迟 ${uSum.avg_latency_ms || 0} ms`}
            right={
              <div className="flex items-center gap-1.5">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      days === d ? 'bg-brand text-white' : 'bg-panel border border-line text-muted hover:text-ink'
                    }`}
                  >
                    近 {d} 天
                  </button>
                ))}
              </div>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted flex items-center gap-1"><BarChart3 className="w-3 h-3 text-brand" />总 Token 消耗</div>
                <div className="text-lg font-bold text-ink font-mono mt-0.5">{fmtTok(uSum.total_tokens || 0)}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted flex items-center gap-1"><Coins className="w-3 h-3 text-amber-500" />估算成本 (CNY)</div>
                <div className="text-lg font-bold text-ink font-mono mt-0.5">¥{Number(uSum.total_cost_cny || 0).toFixed(4)}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">区间执行总次数</div>
                <div className="text-lg font-bold text-ink font-mono mt-0.5">{uSum.total_runs || 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">执行成功率</div>
                <div className="text-lg font-bold text-emerald-600 font-mono mt-0.5">
                  {uSum.total_runs ? `${Math.round(((uSum.succeeded_runs || 0) / uSum.total_runs) * 100)}%` : '100%'}
                </div>
              </div>
            </div>

            {/* Responsive Bar Trend Chart */}
            <div className="p-4 rounded-xl bg-panel border border-line">
              <div className="flex items-center justify-between text-[11px] text-muted mb-3">
                <span>每日 Token 柱状趋势（悬停查看明细）</span>
                <span className="inline-flex items-center gap-3">
                  <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-xs bg-brand inline-block" />Token 总量</span>
                  <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />调用次数</span>
                </span>
              </div>
              <div className="h-36 flex items-end gap-1.5 pt-2">
                {daily.map((d) => {
                  const tokPct = d.total_tokens > 0 ? Math.max(8, Math.round((d.total_tokens / maxTok) * 100)) : 2;
                  const runPct = d.runs > 0 ? Math.max(8, Math.round((d.runs / maxRuns) * 100)) : 2;
                  return (
                    <div
                      key={d.date}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1 group relative"
                      title={`${d.date}\n调用：${d.runs} 次\nToken：${d.total_tokens} (输入 ${d.prompt_tokens} / 输出 ${d.completion_tokens})\n估算成本：¥${Number(d.cost_cny || 0).toFixed(4)}`}
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-sm bg-brand/85 group-hover:bg-brand transition-all"
                          style={{ height: `${tokPct}%` }}
                        />
                        <div
                          className="w-1/2 max-w-[10px] rounded-t-sm bg-emerald-500/75 group-hover:bg-emerald-500 transition-all"
                          style={{ height: `${runPct}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-muted font-mono hidden sm:block">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* By-Model Breakdown */}
            {(usage.by_model || []).length > 0 && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink">按模型消耗占比</div>
                  {usage.by_model.slice(0, 5).map((m: any) => {
                    const pct = uSum.total_tokens ? Math.round((m.total_tokens / uSum.total_tokens) * 100) : 0;
                    return (
                      <div key={m.model} className="space-y-1">
                        <div className="flex justify-between items-center text-[11px] gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-ink truncate">
                            <ModelIcon icon={m.model} size={14} />
                            <span className="truncate">{m.model}</span>
                          </span>
                          <span className="text-muted font-mono shrink-0">{fmtTok(m.total_tokens)} · ¥{Number(m.cost_cny || 0).toFixed(4)} ({m.runs}次)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                          <div className="h-full bg-brand rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink">按租户消耗分布</div>
                  {(usage.by_tenant || []).slice(0, 5).map((t: any) => {
                    const pct = uSum.total_tokens ? Math.round((t.total_tokens / uSum.total_tokens) * 100) : 0;
                    return (
                      <div key={t.tenant_id} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-mono text-ink">{t.tenant_id}</span>
                          <span className="text-muted font-mono">{fmtTok(t.total_tokens)} · ¥{Number(t.cost_cny || 0).toFixed(4)} ({t.runs}次)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>
        );
      })()}

      {/* Infrastructure Health */}
      <Card
        title="核心基础设施与执行引擎状态"
        subtitle="实时探测数据库、Hermes 内核网关、模型中转站、文件沙箱与扩展插件健康度"
        right={
          <Badge tone={h.db ? 'green' : 'red'}>
            <InfraIcon kind="mysql" size={14} />
            {dbInfo.engine || 'MySQL'} {dbInfo.version || ''} ({dbInfo.database || ''})
          </Badge>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {[
            { name: '关系数据库', ok: Boolean(h.db), detail: dbInfo.schema_version ? `${dbInfo.engine || 'MySQL'} · Schema v${dbInfo.schema_version}` : '正在检测数据库状态…', icon: Database, infra: 'mysql' as const },
            { name: 'Hermes 内核网关', ok: Boolean(h.hermes?.ok), detail: h.hermes?.detail || '检测中…', icon: Cpu, infra: 'hermes' as const },
            { name: '直连模型通道', ok: Boolean(h.direct?.ok), detail: h.direct?.detail || (loading ? '检测中…' : '未配置'), icon: Activity, infra: null },
            { name: '工作区沙箱存储', ok: Boolean(h.files?.ok), detail: h.files?.detail || (loading ? '检测中…' : ''), icon: FolderOpen, infra: 'local' as const },
            { name: 'Skills / MCP 扩展', ok: true, detail: `Skills ${h.skills?.enabled ?? 0}/${h.skills?.total ?? 0} · MCP ${h.mcp?.enabled_servers ?? 0}/${h.mcp?.total_servers ?? 0}`, icon: FileText, infra: null },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.name} className="p-3.5 rounded-xl bg-panel border border-line space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    {item.infra ? <InfraIcon kind={item.infra} size={16} /> : <Icon className="w-3.5 h-3.5 text-brand" />}
                    {item.name}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${item.ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                </div>
                <div className="text-[11px] text-muted truncate" title={item.detail}>
                  {item.detail}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Pending Approvals Quick Queue */}
        <Card
          title="高危安全确认门 · 待审批队列"
          subtitle="命中删除/覆写/高危命令或外部写操作的挂起审批单"
          right={
            <button type="button" onClick={() => onJump('approvals')} className="text-xs text-brand hover:underline cursor-pointer">
              全部审批 →
            </button>
          }
        >
          {loading && !data ? (
            <div className="py-10 text-center text-xs text-muted">正在加载待审批队列…</div>
          ) : !(data?.pending_approvals?.length) ? (
            <EmptyState text="当前无待处理的高危审批请求，安全运行中" />
          ) : (
            <div className="space-y-2.5">
              {data.pending_approvals.map((a: any) => (
                <div key={a.id} className="p-3 rounded-xl bg-panel border border-amber-500/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="amber">{a.tool_name || a.action}</Badge>
                      <span className="text-xs font-semibold text-ink truncate">{a.title}</span>
                    </div>
                    <div className="text-[11px] text-muted mt-1">
                      租户：{a.tenant_id} · 发起人：{a.subject} · {formatTime(a.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyApr === a.id}
                      onClick={() => handleQuickApprove(a.id, 'approve')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      批准
                    </button>
                    <button
                      type="button"
                      disabled={busyApr === a.id}
                      onClick={() => handleQuickApprove(a.id, 'reject')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      拒绝
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Tenants Summary */}
        <Card
          title="多租户资源概览"
          subtitle="各独立租户运行状态、套餐等级与业务规模"
          right={
            <button type="button" onClick={() => onJump('tenants')} className="text-xs text-brand hover:underline cursor-pointer">
              管理租户 →
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-muted border-b border-line">
                  <th className="pb-2 font-medium">租户名称</th>
                  <th className="pb-2 font-medium">套餐 / 状态</th>
                  <th className="pb-2 font-medium text-right">用户</th>
                  <th className="pb-2 font-medium text-right">会话</th>
                  <th className="pb-2 font-medium text-right">任务</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.tenants || []).map((t: any) => (
                  <tr key={t.id} className="hover:bg-panel/60">
                    <td className="py-2.5">
                      <div className="font-semibold text-ink">{t.name}</div>
                      <div className="text-[11px] text-muted font-mono">{t.slug}</div>
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Badge tone="brand">{t.plan}</Badge>
                        <Badge tone={t.status === 'active' ? 'green' : 'red'}>
                          {t.status === 'active' ? '正常' : '已暂停'}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono">{t.users}</td>
                    <td className="py-2.5 text-right font-mono">{t.sessions}</td>
                    <td className="py-2.5 text-right font-mono">{t.tasks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Recent Runs & Recent Audits */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card
          title="最近 Agent 执行记录"
          right={
            <button type="button" onClick={() => onJump('records')} className="text-xs text-brand hover:underline cursor-pointer">
              全部记录 →
            </button>
          }
        >
          {loading && !data ? (
            <div className="py-10 text-center text-xs text-muted">正在加载最近执行记录…</div>
          ) : !(data?.recent_runs?.length) ? (
            <EmptyState text="暂无执行记录" />
          ) : (
            <div className="space-y-2">
              {data.recent_runs.map((r: any) => (
                <div key={r.id} className="p-2.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink truncate">{r.prompt || r.id}</div>
                    <div className="text-[11px] text-muted mt-0.5 font-mono">
                      {r.id} · {r.tenant_id} · {r.runner} / {r.model || '—'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={r.status === 'succeeded' ? 'green' : r.status === 'failed' ? 'red' : r.status === 'running' ? 'blue' : 'amber'}>
                      {formatAdminStatus(r.status)}
                    </Badge>
                    <span className="text-[11px] text-muted">{formatTime(r.started_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="最新后台管理审计流"
          right={
            <button type="button" onClick={() => onJump('audit')} className="text-xs text-brand hover:underline cursor-pointer">
              全部审计 →
            </button>
          }
        >
          {loading && !data ? (
            <div className="py-10 text-center text-xs text-muted">正在加载审计流…</div>
          ) : !(data?.recent_audits?.length) ? (
            <EmptyState text="暂无操作审计日志" />
          ) : (
            <div className="space-y-2">
              {data.recent_audits.map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-ink truncate">{a.summary}</div>
                    <div className="text-[11px] text-muted mt-0.5">
                      <span className="font-mono text-brand">{a.action}</span> · {a.actor_username} ({a.tenant_id})
                    </div>
                  </div>
                  <span className="text-[11px] text-muted shrink-0">{formatTime(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 数据库全表监控已收口至「系统与 MySQL 运维」页面，总览仅保留精简跳转提示（P3-04） */}
      {me.is_super_admin && Object.keys(tableCounts).length > 0 && (
        <div className="px-4 py-3 rounded-2xl bg-surface border border-line flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-muted">
            <InfraIcon kind="mysql" size={16} />
            <span>
              {dbInfo.engine || 'MySQL'} {dbInfo.version || ''} · Schema v{dbInfo.schema_version || '11'} · 共{' '}
              <b className="text-ink font-mono">{Object.keys(tableCounts).length}</b> 张业务表稳定运行中
            </span>
          </div>
          <button
            type="button"
            onClick={() => onJump('system')}
            className="text-brand font-medium hover:underline cursor-pointer"
          >
            查看全表行数与系统运维 →
          </button>
        </div>
      )}
    </div>
  );
};
