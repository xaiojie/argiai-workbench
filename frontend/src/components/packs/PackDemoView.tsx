import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  Film,
  Flame,
  Layers,
  Loader2,
  MessagesSquare,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import { MarkdownContent } from '../MarkdownContent';
import { packs, type DemoDeliverable, type DemoSku, type PackDemoState } from './api';
import { Alert, dateTime, errorMessage, primary, secondary } from './ui';

type DemoTab = 'overview' | 'workflows' | 'approvals' | 'facts';

interface PackDemoViewProps {
  slug?: string;
  onOpenFormalSetup?: () => void;
}

const SKU_STATUS_META: Record<
  DemoSku['status'],
  { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }
> = {
  sales_drop: {
    label: '销量骤降预警',
    cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25',
    icon: TrendingDown,
  },
  low_stock: {
    label: '库存告急',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: Flame,
  },
  high_refund: {
    label: '退货偏高',
    cls: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
    icon: AlertTriangle,
  },
  insufficient_data: {
    label: '数据不全', cls: 'bg-subtle text-muted border-line', icon: AlertTriangle,
  },
  healthy: {
    label: '经营健康',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    icon: TrendingUp,
  },
};

const DLV_STATUS_META: Record<DemoDeliverable['status'], { label: string; cls: string }> = {
  WAITING_APPROVAL: {
    label: '待审批',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  APPROVED: {
    label: '已批准交付',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  INVALIDATED: { label: '已失效，请重新生成', cls: 'bg-subtle text-muted border-line' },
  REJECTED: {
    label: '已驳回修改',
    cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25',
  },
};

const metric = (value: number | null, unit = '') => value == null ? '缺数据' : value.toLocaleString() + unit;
const generationLabel = (d: DemoDeliverable) => {
  if (d.generation_mode !== 'live_ai') return d.generation_mode === 'template' ? '样例模板' : '历史稿（来源未记录）';
  const gen = d.generation;
  if (!gen?.model) return '模板 + 实时模型建议';
  const source = gen.billing_source === 'user_byok' ? '个人 API' : gen.billing_source === 'tenant_byok' ? '企业 API' : '平台模型';
  return `模板 + 实时建议 · ${gen.model} · ${source} · ${gen.elapsed_ms} ms · 平台积分 ${gen.credits_charged}`;
};

export const PackDemoView: React.FC<PackDemoViewProps> = ({ slug = 'ai-hardware', onOpenFormalSetup }) => {
  const [link] = useState(() => new URLSearchParams(window.location.search));
  const [tab, setTab] = useState<DemoTab>(link.has('deliverable') ? 'approvals' : 'overview');
  const [linkedVersion, setLinkedVersion] = useState(link.get('revision'));
  const feedback = useRef<HTMLDivElement>(null);
  const [syncError, setSyncError] = useState('');
  const readSeq = useRef(0);
  const writing = useRef(false);
  const [demo, setDemo] = useState<PackDemoState | null>(null);
  const [imGroups, setImGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusy] = useState('');
  const setBusyKey = (key: string) => {
    readSeq.current++;
    writing.current = Boolean(key);
    if (key) { setNotice(''); setSyncError(''); }
    setBusy(key);
  };
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Workflow execution form
  const [wfSkuId, setWfSkuId] = useState('SKU-AM-X1');
  const [wfNote, setWfNote] = useState('');
  const [wfProjectId, setWfProjectId] = useState('');
  const [wfUseLiveAi, setWfUseLiveAi] = useState(false);

  // Approvals & deliverable detail
  const [selectedDlvId, selectId] = useState(link.get('deliverable') || '');
  const setSelectedDlvId = (id: string) => {
    selectId(id);
    setApproveNote('');
    setLinkedVersion(null);
    if (new URLSearchParams(window.location.search).get('pack_demo') !== slug) return;
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('deliverable', id);
    else url.searchParams.delete('deliverable');
    url.searchParams.delete('revision');
    window.history.replaceState({}, '', url);
  };
  const [revising, setRevising] = useState(false);
  const [reviseText, setReviseText] = useState('');
  const [editHash, setEditHash] = useState('');
  const [reviseReason, setReviseReason] = useState('');
  const [approveNote, setApproveNote] = useState('');
  const [selectedImGroup, setSelectedImGroup] = useState('');

  // Fact card editor
  const [editingSkuId, setEditingSkuId] = useState('');
  const [claimsDraft, setClaimsDraft] = useState('');
  const [forbiddenDraft, setForbiddenDraft] = useState('');

  const [factVersion, setFactVersion] = useState(0);
  const load = useCallback(async (silent = false) => {
    if (writing.current) return;
    const seq = ++readSeq.current;
    if (!silent) { setLoading(true); setError(''); }
    try {
      const res = await packs.demo(slug);
      if (readSeq.current !== seq) return;
      setSyncError('');
      setDemo(res.demo);
      setImGroups(res.im_groups || []);
      setProjects(res.projects || []);
      setSelectedImGroup(id => res.im_groups.some(g => g.id === id) ? id : '');
      selectId(id => id || res.demo.deliverables[0]?.id || '');
    } catch (e) {
      if (readSeq.current !== seq) return;
      if (silent) setSyncError('状态同步失败，请刷新后再审批。');
      else setError(errorMessage(e));
    } finally {
      if (readSeq.current === seq) setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
    return () => { readSeq.current++; };
  }, [load]);

  useEffect(() => {
    if ((tab === 'approvals' && revising) || (tab === 'facts' && editingSkuId) || busyKey) return;
    const refresh = () => { if (!document.hidden) void load(true); };
    const timer = window.setInterval(refresh, tab === 'approvals' ? 4000 : 20000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, tab, busyKey, revising, editingSkuId]);

  useEffect(() => {
    if (error || notice) feedback.current?.scrollIntoView({ block: 'start' });
  }, [error, notice]);

  const runWorkflow = async (workflowId: string, skuIdOverride?: string) => {
    const fromForm = tab === 'workflows';
    const live = fromForm && wfUseLiveAi;
    const sku = skuIdOverride || wfSkuId || 'SKU-AM-X1';
    setBusyKey(`run:${workflowId}:${sku}`);
    setError('');
    setNotice('');
    try {
      const res = await packs.demoRun(slug, {
        workflow_id: workflowId,
        sku_id: sku,
        custom_note: fromForm ? wfNote : '',
        use_live_ai: live,
        project_id: fromForm ? wfProjectId : '',
      });
      setDemo(res.demo);
      setSelectedDlvId(res.deliverable.id);
      setRevising(false);
      setTab('approvals');
      setWfUseLiveAi(false);
      setNotice(`已生成「${res.deliverable.title}」 · ${generationLabel(res.deliverable)}。审批通过后可导出。`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const activeDlv = demo?.deliverables.find((d) => d.id === selectedDlvId);
  const oldLink = Boolean(activeDlv && linkedVersion && Number(linkedVersion) !== activeDlv.revision);
  useEffect(() => { setApproveNote(''); }, [activeDlv?.payload_hash]);
  useEffect(() => {
    if (tab === 'approvals' && link.has('deliverable') && demo && !notice) {
      document.getElementById('pack-demo-detail')?.scrollIntoView({ block: 'start' });
    }
  }, [Boolean(demo), tab]);

  const handleStartRevise = (d: DemoDeliverable) => {
    readSeq.current++;
    setEditHash(d.payload_hash);
    setReviseText(d.content);
    setReviseReason('');
    setRevising(true);
  };

  const handleSubmitRevise = async () => {
    if (!activeDlv || !reviseText.trim()) return;
    setBusyKey('revise');
    setError('');
    try {
      const res = await packs.demoRevise(slug, activeDlv.id, reviseText, reviseReason, editHash);
      setDemo(res.demo);
      setRevising(false);
      setSelectedDlvId(res.deliverable.id);
      setNotice(`已保存修订版 v${res.deliverable.revision}，旧版哈希已自动作废并重新锁定待审。`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const handleDecide = async (decision: 'approve' | 'reject') => {
    if (!activeDlv) return;
    setBusyKey(`decide:${decision}`);
    setError('');
    try {
      const res = await packs.demoDecide(slug, activeDlv.id, decision, activeDlv.payload_hash, approveNote);
      setDemo(res.demo);
      setApproveNote('');
      setNotice(decision === 'approve' ? '✅ 已通过哈希锁校验并批准交付！现在可导出完整报告。' : '已驳回，可点击「改稿重审」生成新版本。');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const handlePushIm = async () => {
    if (!activeDlv) return;
    setBusyKey('push-im');
    setError('');
    try {
      const res = await packs.demoPushIm(slug, activeDlv.id, selectedImGroup, activeDlv.payload_hash);
      setDemo(res.demo);
      setNotice(`已推送到「${res.channel_name}」。群内审批结果会自动同步。`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const handleDownload = (d: DemoDeliverable) => {
    if (d.status !== 'APPROVED') return;
    const header = [
      '# 体验样例 · 已批准交付', `稿件 ${d.id} · v${d.revision} · ${generationLabel(d)}`,
      `审批人 ${d.decided_by} · ${d.decided_at}`, `SHA-256 ${d.payload_hash}`,
    ].join('\n\n');
    const blob = new Blob([header, '\n\n', d.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${d.id}-v${d.revision}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleReset = async () => {
    if (!window.confirm('这会重置本租户所有成员共享的样例数据，现有待审稿和群卡将失效。确认重置？')) return;
    setBusyKey('reset');
    setError('');
    try {
      const res = await packs.demoReset(slug);
      setDemo(res.demo);
      setSelectedDlvId('');
      setEditingSkuId('');
      setRevising(false);
      setTab('overview');
      setWfUseLiveAi(false);
      setWfNote('');
      setWfProjectId('');
      setNotice('已重置为干净的初始跨境电商体验样例数据。');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const openFactEditor = (sku: DemoSku) => {
    readSeq.current++;
    setFactVersion(sku.fact_card.version);
    setEditingSkuId(sku.sku_id);
    setClaimsDraft((sku.fact_card.verified_claims || []).join('\n'));
    setForbiddenDraft((sku.fact_card.forbidden_claims || []).join('\n'));
  };

  const saveFactEditor = async () => {
    if (!editingSkuId) return;
    setBusyKey('fact-save');
    setError('');
    try {
      const claims = claimsDraft.split('\n').map((x) => x.trim()).filter(Boolean);
      const forb = forbiddenDraft.split('\n').map((x) => x.trim()).filter(Boolean);
      const res = await packs.demoUpdateFactCard(slug, editingSkuId, claims, forb, factVersion);
      setDemo(res.demo);
      setEditingSkuId('');
      setNotice(res.sku.fact_card.version === factVersion ? '事实卡没有变更。' :
        `${editingSkuId} 事实卡已更新至 v${res.sku.fact_card.version}。${res.invalidated_count} 份旧待审稿已失效。`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  if (loading && !demo) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 text-sm text-muted gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> 正在装载跨境电商行业包一键体验工作舱…
      </div>
    );
  }
  if (!demo) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Alert>{error || '加载体验样例失败'}</Alert>
      </div>
    );
  }

  const pendingCount = demo.deliverables.filter((d) => d.status === 'WAITING_APPROVAL').length;

  return (
    <main className="flex-1 min-w-0 min-h-0 overflow-auto bg-panel [overflow-wrap:anywhere]">
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {/* 顶部清晰定位横幅：显式标注体验样例 + 4 步业务主线 */}
        <section className="rounded-2xl border border-brand/25 bg-gradient-to-br from-brand/10 via-surface to-surface p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <Sparkles className="w-3 h-3" /> {demo.sample_badge}
                </span>
                <span className="text-xs text-muted">{demo.brand_name}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-ink">{demo.pack_name} · 一键体验工作舱</h1>
              <p className="text-xs sm:text-sm text-muted max-w-3xl">
                基于共享的样例订单和商品事实卡生成诊断、营销方案与分镜脚本。可推送至实际 IM 群，获批后可导出。这里不会连接店铺、投放广告或发布视频。
              </p>
            </div>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={!demo.can_reset || Boolean(busyKey)}
                className={secondary + ' text-xs'}
                title={demo.can_reset ? '恢复初始体验数据' : '仅管理员可以重置共享样例'}
              >
                <RotateCcw className="w-3.5 h-3.5" /> 重置样例
              </button>
              <a
                href={activeDlv?.im_channel_id ? `/im/?channel=${encodeURIComponent(activeDlv.im_channel_id)}` : '/im/'}
                target="_blank"
                rel="noreferrer"
                className={secondary + ' text-xs'}
              >
                <MessagesSquare className="w-3.5 h-3.5 text-brand" /> {activeDlv?.im_channel_id ? '打开审批群' : '打开 Argi IM'} <ArrowUpRight className="w-3 h-3" />
              </a>
              {onOpenFormalSetup && (
                <button type="button" onClick={onOpenFormalSetup} className={primary + ' text-xs'}>
                  查看授权与手动导入
                </button>
              )}
            </div>
          </div>

          {/* 4 步一图看懂流程引导 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            {[
              { step: '①', title: '看经营告警', desc: '定位销量骤降/缺货 SKU', target: 'overview' as DemoTab },
              { step: '②', title: '生成样例稿', desc: '生成营销方案与 3 版短视频脚本', target: 'workflows' as DemoTab },
              { step: '③', title: '审稿与交付', desc: '改稿自动作废旧审，防错发', target: 'approvals' as DemoTab },
              { step: '④', title: '商品事实卡', desc: '编辑参数证据与禁止宣称红线', target: 'facts' as DemoTab },
            ].map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setTab(s.target)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                  tab === s.target
                    ? 'border-brand bg-brand-soft/60 shadow-sm'
                    : 'border-line bg-surface/80 hover:border-brand/40'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <span className="text-brand">{s.step}</span>
                  <span>{s.title}</span>
                </div>
                <div className="text-[11px] text-muted mt-0.5">{s.desc}</div>
              </button>
            ))}
          </div>
        </section>

        <div ref={feedback} role="status" className="empty:hidden">
          {error && <Alert>{error}</Alert>}
          {syncError && <Alert>{syncError}</Alert>}
          {notice && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button type="button" aria-label="关闭提示" onClick={() => setNotice('')} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* 主导航标签 */}
        <div className="flex items-center gap-2 flex-wrap border-b border-line pb-3">
          {[
            { id: 'overview' as DemoTab, label: '经营总览 & 智能预警', icon: BarChart3 },
            { id: 'workflows' as DemoTab, label: '业务流程', icon: Bot },
            { id: 'approvals' as DemoTab, label: `审批队列 & 交付报告${pendingCount ? ` (${pendingCount} 待审)` : ''}`, icon: FileCheck2 },
            { id: 'facts' as DemoTab, label: 'SKU 事实卡 & 合规红线', icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${
                  on ? 'bg-brand text-white shadow-sm' : 'bg-surface border border-line text-ink hover:bg-subtle'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: 经营总览 & 智能预警 */}
        {tab === 'overview' && (
          <div className="space-y-5">
            {/* 4 KPI 卡 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {demo.kpis.map((k) => (
                <div
                  key={k.id}
                  className={`p-4 rounded-2xl border bg-surface space-y-1 ${
                    k.highlight ? 'border-red-500/35 bg-red-500/[0.03]' : 'border-line'
                  }`}
                >
                  <div className="text-xs text-muted">{k.label}</div>
                  <div className="text-xl sm:text-2xl font-bold text-ink">{k.value}</div>
                  <div className="text-[11px] text-muted">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* 重点：商品预警与一键 AI 处置卡片 */}
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">样例商品经营预警</h2>
                  <p className="text-xs text-muted mt-0.5">
                    已汇总 {demo.channels.join(' · ')} 近 7 日样例数据。快捷操作使用免费样例模板。如需关联项目或调用模型，请到「业务流程」设置。
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!demo.can_run || Boolean(busyKey)}
                  onClick={() => runWorkflow('daily_morning_brief')}
                  className={secondary + ' text-xs'}
                >
                  {busyKey.startsWith('run:daily_morning_brief') ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-brand" />}
                  一键生成今日经营晨报
                </button>
              </div>

              <div className="space-y-3">
                {demo.skus.map((sku) => {
                  const st = SKU_STATUS_META[sku.status] || SKU_STATUS_META.insufficient_data;
                  const StIcon = st.icon;
                  return (
                    <div
                      key={sku.sku_id}
                      className="rounded-xl border border-line bg-panel/60 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-subtle text-ink">{sku.sku_id}</span>
                          <span className="font-semibold text-sm text-ink">{sku.name}</span>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${st.cls}`}>
                            <StIcon className="w-3 h-3" /> {st.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                          <span>售价 <b className="text-ink">{sku.price}</b></span>
                          <span>7日销量 <b className="text-ink">{metric(sku.sales_7d_qty, ' 件')}</b>（<b className={(sku.sales_change_pct ?? 0) < 0 ? 'text-red-500' : 'text-emerald-600'}>{(sku.sales_change_pct ?? 0) > 0 ? '+' : ''}{metric(sku.sales_change_pct, '%')}</b>）</span>
                          <span>7日净额 <b className="text-ink">{sku.sales_7d_cny == null ? '缺数据' : `¥${metric(sku.sales_7d_cny)}`}</b></span>
                          <span>毛利率 <b className="text-ink">{metric(sku.margin_pct, '%')}</b></span>
                          <span>退款率 <b className={(sku.refund_rate_pct ?? 0) > 5 ? 'text-orange-600' : 'text-ink'}>{metric(sku.refund_rate_pct, '%')}</b></span>
                          <span>可售天数 <b className={sku.dos_days != null && sku.dos_days < 7 ? 'text-red-500' : 'text-ink'}>{metric(sku.dos_days, ' 天')}</b></span>
                        </div>
                        <div className="text-xs text-ink/90 bg-surface border border-line/80 rounded-lg px-3 py-2">
                          <span className="font-medium text-brand">样例分析　</span>
                          {sku.alert_title} — {sku.alert_reason}
                        </div>
                      </div>
                      <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!demo.can_run || Boolean(busyKey)}
                          onClick={() => runWorkflow('sales_drop_diagnosis', sku.sku_id)}
                          className={primary + ' text-xs justify-center'}
                        >
                          {busyKey === `run:sales_drop_diagnosis:${sku.sku_id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          诊断与营销方案
                        </button>
                        <button
                          type="button"
                          disabled={!demo.can_run || Boolean(busyKey)}
                          onClick={() => runWorkflow('short_video_pack', sku.sku_id)}
                          className={secondary + ' text-xs justify-center'}
                        >
                          {busyKey === `run:short_video_pack:${sku.sku_id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Film className="w-3.5 h-3.5 text-pink-500" />
                          )}
                          生成 3 版短视频脚本
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 近 7 日样例订单明细 */}
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">全渠道标准化订单流水（体验样例）</h2>
                <span className="text-[11px] text-muted">近 7 日样例</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted border-b border-line">
                    <tr>
                      <th className="py-2 pr-3">订单号</th>
                      <th className="py-2 pr-3">渠道店铺</th>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">数量</th>
                      <th className="py-2 pr-3">销售净额</th>
                      <th className="py-2 pr-3">退款额</th>
                      <th className="py-2 pr-3">贡献毛利</th>
                      <th className="py-2 pr-3">内容归因</th>
                      <th className="py-2">状态</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {demo.recent_orders.map((o) => (
                      <tr key={o.order_id} className="hover:bg-subtle/40">
                        <td className="py-2.5 pr-3 font-mono">{o.order_id}</td>
                        <td className="py-2.5 pr-3">{o.channel}</td>
                        <td className="py-2.5 pr-3 font-mono">{o.sku_id}</td>
                        <td className="py-2.5 pr-3">{o.qty}</td>
                        <td className="py-2.5 pr-3 font-medium">{o.net_cny == null ? '缺数据' : `¥${metric(o.net_cny)}`}</td>
                        <td className="py-2.5 pr-3">{o.refund_cny == null ? '缺数据' : `¥${metric(o.refund_cny)}`}</td>
                        <td className="py-2.5 pr-3 text-emerald-600 dark:text-emerald-400 font-medium">{o.margin_cny == null ? '缺数据' : `¥${metric(o.margin_cny)}`}</td>
                        <td className="py-2.5 pr-3"><span className="px-2 py-0.5 rounded bg-subtle font-mono text-[11px]">{o.attribution}</span></td>
                        <td className="py-2.5">{o.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: 业务流程 */}
        {tab === 'workflows' && (
          <div className="space-y-5">
            {/* 4 位内置数字员工 */}
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">样例中的四个业务角色</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {demo.digital_employees.map((de) => (
                  <div key={de.id} className="rounded-xl border border-line bg-panel/60 p-3.5 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                        style={{ backgroundColor: de.color }}
                      >
                        {de.name.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">{de.name}</div>
                        <div className="text-[11px] text-muted truncate">@{de.handle}</div>
                      </div>
                    </div>
                    <p className="text-xs text-muted leading-relaxed">{de.role}</p>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">样例角色</div>
                  </div>
                ))}
              </div>
            </section>

            {/* 公共参数栏 */}
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">选择目标商品与业务要求，一键启动行业工作流</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-muted font-medium">目标商品（SKU）</span>
                  <select
                    value={wfSkuId}
                    onChange={(e) => setWfSkuId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink text-xs"
                  >
                    {demo.skus.map((s) => (
                      <option key={s.sku_id} value={s.sku_id}>
                        {s.sku_id} · {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted font-medium">审批通过后归档到项目（可选）</span>
                  <select
                    value={wfProjectId}
                    onChange={(e) => setWfProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink text-xs"
                  >
                    <option value="">仅保留在行业包审批队列</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted font-medium">执行模式</span>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-panel">
                    <input
                      type="checkbox"
                      checked={wfUseLiveAi}
                      onChange={(e) => setWfUseLiveAi(e.target.checked)}
                    />
                    <span className="text-xs text-ink">在模板上追加实时模型建议</span>
                  </div>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="text-muted font-medium">补充业务要求（可选）</span>
                <input
                  value={wfNote}
                  onChange={(e) => setWfNote(e.target.value)}
                  placeholder="例如，优先列出需要运营团队核对的事项"
                  className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink text-xs"
                />
              </label>

              <p className="text-xs text-muted" role="status">
                {wfUseLiveAi ? '将发送样例订单、商品事实卡和补充要求给当前模型，平台通道可能消耗积分。失败时可重试，或取消勾选改用模板。' : '使用免费模板，补充要求只作策划备注。经营晨报汇总所有商品。'}
              </p>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
                {demo.workflows.map((wf) => (
                  <div key={wf.id} className="rounded-2xl border border-line bg-panel/60 p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-brand-soft text-brand">{wf.badge}</span>
                        <span className="text-[11px] text-muted">{wf.owner_role}</span>
                      </div>
                      <h3 className="font-semibold text-sm text-ink">{wf.name}</h3>
                      <p className="text-xs text-muted leading-relaxed">{wf.summary}</p>
                      <ol className="space-y-1 pt-1">
                        {wf.steps.map((st, idx) => (
                          <li key={idx} className="text-[11px] text-ink/85 flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-brand/15 text-brand inline-flex items-center justify-center text-[10px] font-bold shrink-0">
                              {idx + 1}
                            </span>
                            <span>{st}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <button
                      type="button"
                      disabled={!demo.can_run || Boolean(busyKey)}
                      onClick={() => runWorkflow(wf.id)}
                      className={primary + ' w-full justify-center text-xs'}
                    >
                      {busyKey.startsWith(`run:${wf.id}`) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      {wfUseLiveAi ? '调用模型并生成待审稿' : '生成样例待审稿'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: 审批队列 & 交付报告 */}
        {tab === 'approvals' && (
          <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
            <aside className="rounded-2xl border border-line bg-surface p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold text-ink">交付与审批队列 ({demo.deliverables.length})</h2>
                <button type="button" disabled={revising || Boolean(busyKey)} onClick={() => load()} className="p-1 rounded hover:bg-subtle text-muted cursor-pointer" title="刷新审批状态">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 lg:max-h-[60vh] overflow-y-auto">
                {demo.deliverables.map((d) => {
                  const st = DLV_STATUS_META[d.status];
                  const active = activeDlv?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      disabled={Boolean(busyKey)}
                      type="button"
                      onClick={() => {
                        setSelectedDlvId(d.id);
                        setNotice('');
                        setError('');
                        setRevising(false);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                        active ? 'border-brand bg-brand-soft/50' : 'border-line/70 hover:bg-subtle/60'
                      }`}
                    >
                      <div className="text-xs font-semibold text-ink line-clamp-2">{d.title}</div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`px-1.5 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                        <span className="text-muted font-mono">{d.id.slice(-6)} · v{d.revision}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {activeDlv ? (
              <article id="pack-demo-detail" className="rounded-2xl border border-line bg-surface p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${DLV_STATUS_META[activeDlv.status].cls}`}>
                        {DLV_STATUS_META[activeDlv.status].label}
                      </span>
                      <span className="text-[11px] font-mono text-muted">修订 v{activeDlv.revision}</span>
                      <span className="text-[11px] font-mono text-muted" title={activeDlv.payload_hash}>
                        SHA-256: {activeDlv.payload_hash.slice(0, 14)}…
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-ink">{activeDlv.title}</h2>
                    <p className="text-xs text-muted">
                      执行角色：{activeDlv.actor_name} · 目标：{activeDlv.target} · 更新于 {dateTime(activeDlv.updated_at)}
                    </p>
                  </div>
                  <div className="w-full text-xs text-muted space-y-1">
                    {activeDlv.custom_note && <p>策划备注　{activeDlv.custom_note}</p>}
                    <p>{generationLabel(activeDlv)}{activeDlv.fact_card_snapshot?.version ? ' · 事实卡 v' + activeDlv.fact_card_snapshot.version : ''}</p>
                    {activeDlv.project_id && <p>项目 {projects.find(p => p.id === activeDlv.project_id)?.name || activeDlv.project_id} · {activeDlv.project_deliverable_id ? '已归档 v' + activeDlv.project_version : '仅在本版获批后归档'}</p>}
                    {oldLink && <Alert>原卡指向 v{linkedVersion}，当前已更新。请核对新稿后再审批。</Alert>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={activeDlv.status !== 'APPROVED' || revising || Boolean(syncError)} onClick={() => handleDownload(activeDlv)} className={secondary + ' text-xs'}>
                      <Download className="w-3.5 h-3.5" /> 导出 Markdown
                    </button>
                    <button type="button" disabled={!activeDlv.can_revise || revising || Boolean(busyKey)} onClick={() => handleStartRevise(activeDlv)} className={secondary + ' text-xs'}>
                      <Pencil className="w-3.5 h-3.5" /> 改稿重审
                    </button>
                  </div>
                </div>

                {/* 正文预览或改稿编辑 */}
                {revising ? (
                  <div className="space-y-3 bg-panel p-4 rounded-xl border border-brand/30">
                    <div className="text-xs font-semibold text-brand">
                      修改草稿将自动使旧版 v{activeDlv.revision} 审批哈希失效，并生成 v{activeDlv.revision + 1} 重新待审：
                    </div>
                    <textarea
                      rows={12}
                      value={reviseText}
                      onChange={(e) => setReviseText(e.target.value)}
                      className="w-full p-3 rounded-xl border border-line bg-surface text-xs font-mono text-ink"
                    />
                    <input
                      value={reviseReason}
                      onChange={(e) => setReviseReason(e.target.value)}
                      placeholder="修订说明（可选）"
                      className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-ink"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setRevising(false)} className={secondary + ' text-xs'}>
                        取消
                      </button>
                      <button type="button" onClick={handleSubmitRevise} disabled={busyKey === 'revise'} className={primary + ' text-xs'}>
                        {busyKey === 'revise' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        保存为 v{activeDlv.revision + 1} 并重新锁定哈希
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-line bg-panel/50 p-4 max-h-[46vh] overflow-y-auto text-sm">
                    <MarkdownContent content={activeDlv.content} />
                  </div>
                )}

                {/* 审批操作区 + 一键推送 Argi IM */}
                <div className="rounded-xl border border-line bg-panel/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-brand" /> 审批闸门与 Argi IM 联动
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeDlv.can_send && !revising && imGroups.length > 0 && (
                        <select
                          value={selectedImGroup}
                          onChange={(e) => setSelectedImGroup(e.target.value)}
                          className="max-w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs text-ink"
                        >
                          <option value="">选择审批群</option>
                          {imGroups.map((g) => (
                            <option key={g.id} value={g.id}>
                              推送至：{g.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {activeDlv.can_send && !revising && (imGroups.length > 0 ? <button
                        type="button"
                        disabled={Boolean(busyKey) || !selectedImGroup || Boolean(syncError)}
                        onClick={handlePushIm}
                        className={secondary + ' text-xs'}
                      >
                        {busyKey === 'push-im' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-brand" />}
                        推到 Argi IM 审批
                      </button> : <span className="text-xs text-muted">请先在 IM 创建或加入群聊</span>)}
                    </div>
                  </div>

                  {activeDlv.status === 'WAITING_APPROVAL' && !activeDlv.can_approve && (
                    <p className="text-xs text-muted">
                      {activeDlv.im_channel_id && activeDlv.can_send ? '请确认审批权限和群卡状态，已撤回的卡片需重新推送。' : '等待有权限的成员审批。'}
                    </p>
                  )}
                  {activeDlv.status === 'WAITING_APPROVAL' && activeDlv.can_approve && !revising && !syncError ? (
                    <div className="space-y-2.5 pt-1">
                      <input
                        value={approveNote}
                        onChange={(e) => setApproveNote(e.target.value)}
                        placeholder="填写审批意见（选填）"
                        className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-ink"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleDecide('reject')}
                          className={secondary + ' text-xs text-red-600 dark:text-red-400'}
                        >
                          <XCircle className="w-3.5 h-3.5" /> 驳回修改
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleDecide('approve')}
                          className={primary + ' text-xs'}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> 批准并交付（校验 SHA-256 哈希）
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted flex flex-wrap items-center gap-3">
                      <span>审批结论：<b className="text-ink">{DLV_STATUS_META[activeDlv.status].label}</b></span>
                      {activeDlv.decided_by && <span>审批人：<b className="text-ink">{activeDlv.decided_by}</b></span>}
                      {activeDlv.note && <span>意见：{activeDlv.note}</span>}
                    </div>
                  )}
                </div>

                {/* 版本与哈希防篡改留痕 */}
                <details className="border-t border-line pt-3 text-xs text-muted space-y-2">
                  <summary className="cursor-pointer font-medium text-ink/80">查看版本哈希防篡改审计记录 ({activeDlv.history.length} 条)</summary>
                  <div className="space-y-1.5 pt-1">
                    {activeDlv.history.map((h, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-panel border border-line/70 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <b>v{h.revision}</b> · {DLV_STATUS_META[h.status as DemoDeliverable['status']]?.label || h.status} · {h.note}
                        </span>
                        <code className="text-[11px] font-mono text-muted">SHA-256 {h.payload_hash.slice(0, 20)}…</code>
                        {h.content && <details className="w-full"><summary className="cursor-pointer">查看历史正文</summary>
                          <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap break-words">{h.content}</pre>
                        </details>}
                      </div>
                    ))}
                  </div>
                </details>
              </article>
            ) : (
              <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
                {selectedDlvId ? '原稿已移除或样例已重置，请重新选择稿件。' : '请选择交付物或在经营总览生成诊断方案。'}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SKU 事实卡 & 合规红线 */}
        {tab === 'facts' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-ink">商品事实卡（ProductFact）与禁止宣称红线</h2>
                <p className="text-xs text-muted">
                  AI 生成卖点、广告语和短视频脚本时必须引用下方「已验证证据」；缺失证据的参数禁止自由发挥，触碰红线词会被自动拦截。
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                <Layers className="w-4 h-4" /> 一 SKU 一事实卡 · 版本可溯源
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {demo.skus.map((sku) => {
                const editing = editingSkuId === sku.sku_id;
                return (
                  <div key={sku.sku_id} className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-subtle text-ink">{sku.sku_id}</span>
                        <h3 className="text-sm font-semibold text-ink mt-1">{sku.name}</h3>
                        <p className="text-xs text-muted">事实卡 v{sku.fact_card.version} · {sku.fact_card.source}</p>
                      </div>
                      {!editing && demo.can_edit_facts && (
                        <button type="button" onClick={() => openFactEditor(sku)} className={secondary + ' text-xs'}>
                          <Pencil className="w-3 h-3" /> 编辑事实卡
                        </button>
                      )}
                    </div>

                    {editing ? (
                      <div className="space-y-2.5">
                        <label className="block text-xs space-y-1">
                          <span className="text-emerald-600 font-medium">已验证卖点（每行一条）</span>
                          <textarea
                            rows={4}
                            value={claimsDraft}
                            onChange={(e) => setClaimsDraft(e.target.value)}
                            className="w-full p-2.5 rounded-xl border border-line bg-panel text-xs text-ink"
                          />
                        </label>
                        <label className="block text-xs space-y-1">
                          <span className="text-red-500 font-medium">禁止宣称红线（每行一条）</span>
                          <textarea
                            rows={3}
                            value={forbiddenDraft}
                            onChange={(e) => setForbiddenDraft(e.target.value)}
                            className="w-full p-2.5 rounded-xl border border-line bg-panel text-xs text-ink"
                          />
                        </label>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingSkuId('')} className={secondary + ' text-xs'}>
                            取消
                          </button>
                          <button type="button" onClick={saveFactEditor} disabled={busyKey === 'fact-save'} className={primary + ' text-xs'}>
                            保存事实卡
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">✅ 已验证证据卖点</div>
                          <ul className="space-y-1 text-xs text-ink/90">
                            {sku.fact_card.verified_claims.map((c, idx) => (
                              <li key={idx} className="pl-2 border-l-2 border-emerald-500/40">{c}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-red-600 dark:text-red-400">🚫 禁止宣称红线</div>
                          <ul className="space-y-1 text-xs text-ink/85">
                            {sku.fact_card.forbidden_claims.map((c, idx) => (
                              <li key={idx} className="pl-2 border-l-2 border-red-500/40">{c}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="pt-1 border-t border-line/60 text-[11px] text-muted">
                          样例素材清单　{sku.fact_card.assets_ready.join(' · ')}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
