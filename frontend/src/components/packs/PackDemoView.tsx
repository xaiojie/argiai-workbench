import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, CheckCircle2, Download, Layers, Loader2, MessagesSquare, Pencil, Plus,
  RefreshCw, RotateCcw, Send, ShieldAlert, X, XCircle,
} from 'lucide-react';
import { IndustryLayout } from './IndustryLayout';
import { IndustryImDrawer } from './IndustryImDrawer';
import { ExternalConnectorsPanel } from '../ExternalConnectorsPanel';
import { DemoDashboard, actionStyle } from './DemoDashboard';
import { DemoFlows, type DraftSource, type RunOptions } from './DemoFlows';
import { businessMenu, scopeOptions, scopedData, recordId } from './demoData';
import { MarkdownContent } from '../MarkdownContent';
import { packs, type DemoDeliverable, type DemoSku, type PackDemoState } from './api';
import { Alert, dateTime, errorMessage, primary, secondary } from './ui';

type PageState = { tab: string; scope: string; selected: string };
interface PackDemoViewProps {
  slug: string;
  onOpenFormalSetup: () => void;
  history?: PageState;
  remember: (state: PageState) => void;
  guard: React.MutableRefObject<(() => boolean) | null>;
  refresh: number;
}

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

const generationLabel = (d: DemoDeliverable) => {
  if (d.generation_mode !== 'live_ai') return d.generation_mode === 'template' ? '样例模板' : '历史稿（来源未记录）';
  const gen = d.generation;
  if (!gen?.model) return '模板 + 实时模型建议';
  const source = gen.billing_source === 'user_byok' ? '个人 API' : gen.billing_source === 'tenant_byok' ? '企业 API' : '平台模型';
  return `模板 + 实时建议 · ${gen.model} · ${source} · ${gen.elapsed_ms} ms · 平台积分 ${gen.credits_charged}`;
};

export const PackDemoView: React.FC<PackDemoViewProps> = ({ slug, onOpenFormalSetup, history, remember, guard, refresh }) => {
  const [link] = useState(() => new URLSearchParams(window.location.search));
  const engineering = slug === 'engineering';
  const industry = engineering ? '工程' : '电商';
  const [tab, setTab] = useState(link.has('deliverable') ? 'approvals' : history?.tab || 'overview');
  const [scope, setScope] = useState(link.has('deliverable') ? '' : history?.scope || '');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<DraftSource>();
  const [flowDirty, setFlowDirty] = useState(false);
  const [source, setSource] = useState('');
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

  // Approvals & deliverable detail
  const [selectedDlvId, selectId] = useState(link.get('deliverable') || history?.selected || '');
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
      selectId(id => id || scopedData(res.demo, scope).tasks[0]?.id || '');
    } catch (e) {
      if (readSeq.current !== seq) return;
      if (silent) setSyncError('状态同步失败，请刷新后再审批。');
      else {setError(errorMessage(e)); setSyncError('状态同步失败，请重新加载后再操作。');}
    } finally {
      if (readSeq.current === seq) setLoading(false);
    }
  }, [slug, refresh, scope]);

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
    if (error || notice) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [error, notice]);

  const dirty = flowDirty || revising || Boolean(editingSkuId) || Boolean(approveNote.trim());
  const confirmLeave = useCallback(() => !writing.current && (!dirty || window.confirm('有未保存的修改，确认放弃并切换？')), [dirty]);
  useEffect(() => {
    guard.current = confirmLeave;
    return () => { guard.current = null; };
  }, [confirmLeave, guard]);
  useEffect(() => {
    remember({tab, scope, selected: selectedDlvId});
  }, [tab, scope, selectedDlvId, remember]);

  const scopes = demo && scopeOptions(demo);
  const currentScope = scopes?.has(scope) ? scope : '';
  const data = demo && scopedData(demo, currentScope);

  const navigate = (id: string, task = '', keyword = '') => {
    if (tab === id && !task && id !== 'overview') return;
    if (!confirmLeave()) return;
    setRevising(false);
    setEditingSkuId('');
    setFlowDirty(false);
    setQuery(keyword);
    setDraft(undefined);
    setNotice('');
    setError('');
    setTab(id);
    const queue = id === 'approvals' ? data?.tasks || [] : [];
    const selected = queue.find(d => d.id === selectedDlvId) || queue[0];
    setSelectedDlvId(id === 'approvals' ? task || selected?.id || '' : '');
  };
  const runWorkflow = async ({ workflow, source, note, live, project }: RunOptions) => {
    if (writing.current) return;
    setBusyKey('run');
    setError('');
    setNotice('');
    try {
      const res = await packs.demoRun(slug, {
        workflow_id: workflow, sku_id: source, custom_note: note, use_live_ai: live, project_id: project,
      });
      setFlowDirty(false);
      setDraft(undefined);
      if (workflow === 'daily_morning_brief') setScope('');
      setDemo(res.demo);
      setSelectedDlvId(res.deliverable.id);
      setRevising(false);
      setTab('approvals');
      setNotice(`已生成「${res.deliverable.title}」 · ${generationLabel(res.deliverable)}。审批通过后可导出。`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey('');
    }
  };

  const activeDlv = data?.tasks.find((d) => d.id === selectedDlvId);
  const oldLink = Boolean(activeDlv && linkedVersion && Number(linkedVersion) !== activeDlv.revision);
  useEffect(() => { setApproveNote(''); }, [activeDlv?.payload_hash]);
  useEffect(() => {
    if (tab === 'approvals' && selectedDlvId && demo && !notice) {
      document.getElementById('pack-demo-detail')?.scrollIntoView({ block: 'nearest' });
    }
  }, [Boolean(demo), tab, selectedDlvId]);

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
      setNotice(decision === 'approve' ? '已批准交付，可以导出完整报告。' : '已驳回，可点击「改稿重审」生成新版本。');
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
    if (!window.confirm('这会重置本租户所有成员共享的当前行业样例数据，现有待审稿和群卡将失效。确认重置？')) return;
    setBusyKey('reset');
    setError('');
    try {
      const res = await packs.demoReset(slug);
      setDemo(res.demo);
      setSelectedDlvId('');
      setSource('');
      setEditingSkuId('');
      setRevising(false);
      setTab('overview');
      setScope('');
      setQuery('');
      setNotice('已恢复当前行业的初始样例数据。');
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

  useEffect(() => {
    if (!dirty && !busyKey) return;
    const preventLoss = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = true;};
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty, busyKey]);

  if (loading && !demo) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 text-sm text-muted gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> 正在加载{industry}工作台…
      </div>
    );
  }
  if (!demo || !scopes || !data) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Alert>{error || '加载体验样例失败'}</Alert>
      </div>
    );
  }

  const pendingCount = data.tasks.filter(d => d.status === 'WAITING_APPROVAL' || (d.status === 'REJECTED' && d.can_revise)).length;
  const groups = businessMenu(engineering, pendingCount);

  const viewTitle = tab === 'overview' ? industry + '工作台' : groups.flatMap(g => g.items).find(m=>m.id===tab)?.label;
  const openTask = (id: string) => navigate('approvals', id);
  const startDraft = (workflow: string, source: string) => {
    setError('');
    setDraft({ workflow, source });
  };
  const flowProps = {demo, data, projects, busy: !!busyKey, error, onRun: runWorkflow, onTask: openTask};
  const scopeVisible = tab !== 'connect';
  const changeScope = (value: string) => {
    if (value === currentScope || !confirmLeave()) return;
    setScope(value);
    setFlowDirty(false);
    setSource('');
    setQuery('');
    setEditingSkuId('');
    setRevising(false);
    setNotice('');
    setError('');
    if (tab === 'approvals') setSelectedDlvId(scopedData(demo, value).tasks[0]?.id || '');
  };


  return (
    <IndustryLayout
      groups={groups}
      active={tab}
      onSelect={navigate}
      searchPlaceholder="搜索业务数据"
      onSearch={term => navigate('overview', '', term)}
      onSettings={() => navigate('connect')}
      rightPanel={
        <IndustryImDrawer
          contextType="pack_demo"
          contextId={slug}
          workspaceId="default"
          scopeId={currentScope}
          title={engineering ? '工程管理 · 项目协作群' : '电商经营 · 业务协作群'}
          onWorkspaceMutated={() => void load(true)}
        />
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="space-y-1.5">
            <h1 className="text-xl lg:text-2xl font-bold">{viewTitle}</h1>
            <div className="text-muted text-xs flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-muted/60"/>
              {engineering ? '共享样例工单' : '近 7 日共享样例订单'} · 未连接外部系统
              {tab === 'approvals' && currentScope && !engineering && ' · 按店铺关联商品筛选'}
            </div>
          </div>
          {scopeVisible && <div className="flex flex-1 items-center justify-between sm:justify-end gap-2 sm:gap-4 min-w-0 basis-full sm:basis-auto sm:w-auto">
            <select className="text-xs cursor-pointer bg-surface px-3 py-2.5 rounded-lg border border-line min-w-0 w-44 max-w-[50%]"
              value={currentScope} aria-label={engineering ? '筛选项目' : '筛选店铺'} disabled={!!busyKey}
              onChange={e=>changeScope(e.target.value)}>
              <option value="">{engineering ? '全部项目' : '全部店铺'}</option>
              {[...scopes].map(([id,name])=><option key={id} value={id}>{name}</option>)}
            </select>
            {demo.can_run && tab !== 'workflows' && tab !== 'approvals' && <button className={actionStyle + ' shrink-0'}
              onClick={()=>{setSource('');navigate('workflows');}}><Plus size={15}/>{engineering?'新建工单草稿':'新建业务草稿'}</button>}
          </div>}
        </div>
        <div ref={feedback} role="status" className="empty:hidden">
          {error && !draft && <Alert>{error}</Alert>}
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

        {tab === 'connect' ? <div className="space-y-5">
          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <h2 className="font-semibold">{demo.brand_name}</h2>
            <p className="text-xs text-muted">{demo.sample_badge}。本环境的审批结果保存在租户共享样例中，推送 IM 或关联项目将写入真实协作记录；下方可直接配置外部行业 MCP 与 ERPNext 可插拔连接器。</p>
            <div className="flex flex-wrap gap-3 items-center">
              <button type="button" onClick={onOpenFormalSetup} className={actionStyle}>查看授权与手动导入</button>
              <a className={secondary + ' text-xs'} href="/im/" target="_blank" rel="noreferrer"><MessagesSquare size={15}/>打开 Argi IM<ArrowUpRight size={14}/></a>
              {demo.can_reset && <button className={secondary + ' text-xs'} onClick={handleReset} disabled={!!busyKey}>
                <RotateCcw size={14}/>重置样例</button>}
            </div>
          </section>
          <ExternalConnectorsPanel defaultTab="mcp" industryScope={engineering ? 'engineering' : 'ai-hardware'} />
        </div> : tab === 'workflows' ?
          <DemoFlows key={currentScope} onDirty={setFlowDirty} {...flowProps} preset={{workflow:'', source}}/> :
          !['facts','approvals'].includes(tab) && <>
            <DemoDashboard key={JSON.stringify([tab, currentScope, query])} demo={demo} data={data} scope={currentScope}
              tab={tab} query={query} onClear={()=>setQuery('')} onSelect={navigate} onTask={openTask} onDraft={startDraft}
              onWorkflow={id=>{setSource(id); navigate('workflows');}}/>
            {!engineering && ['overview','marketing','assistant'].includes(tab) && demo.can_run && data.products.length > 0 &&
              <button className={secondary + ' text-xs'} onClick={()=>startDraft('daily_morning_brief',recordId(data.products[0]))}>
                一键生成今日经营晨报（全店）</button>}
          </>}
        {draft && <DemoFlows {...flowProps} preset={draft} onClose={()=>{setDraft(undefined);setError('');}}/>}

        {/* 审批队列与交付报告 */}
        {tab === 'approvals' && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(230px,26%)_minmax(0,1fr)] gap-4 items-start">
            <aside className="rounded-lg border border-line bg-surface p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold text-ink">交付与审批队列 ({data.tasks.length})</h2>
                <button type="button" disabled={revising || Boolean(busyKey)} onClick={() => load()} className="p-1 rounded hover:bg-subtle text-muted cursor-pointer" title="刷新审批状态">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 lg:max-h-[60vh] overflow-y-auto">
                {data.tasks.map((d) => {
                  const st = DLV_STATUS_META[d.status];
                  const active = activeDlv?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      disabled={Boolean(busyKey)}
                      type="button"
                      onClick={() => {
                        if (!confirmLeave()) return;
                        setSelectedDlvId(d.id);
                        setNotice('');
                        setError('');
                        setRevising(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-md border transition cursor-pointer space-y-1 ${
                        active ? 'border-ink/30 bg-panel' : 'border-line/70 hover:bg-subtle/60'
                      }`}
                    >
                      <div className="text-xs font-medium text-ink line-clamp-2">{d.title}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className={`px-1.5 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                        <span className="text-muted font-mono">{d.id.slice(-6)} · v{d.revision}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {activeDlv ? (
              <article id="pack-demo-detail" className="rounded-lg border border-line bg-surface p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded border ${DLV_STATUS_META[activeDlv.status].cls}`}>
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
                    {activeDlv.custom_note && <p>补充要求　{activeDlv.custom_note}</p>}
                    <p>{generationLabel(activeDlv)}{activeDlv.fact_card_snapshot?.version ? ' · 事实卡 v' + activeDlv.fact_card_snapshot.version : ''}</p>
                    {activeDlv.project_id && <p>项目 {projects.find(p => p.id === activeDlv.project_id)?.name || activeDlv.project_id} · {activeDlv.project_deliverable_id ? '已归档 v' + activeDlv.project_version : '仅在本版获批后归档'}</p>}
                    {oldLink && <Alert>原卡指向 v{linkedVersion}，当前已更新。请核对新稿后再审批。</Alert>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={activeDlv.status !== 'APPROVED' || revising || Boolean(busyKey) || Boolean(syncError)} onClick={() => handleDownload(activeDlv)} className={secondary + ' text-xs'}>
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
                      {(engineering || activeDlv.workflow_id === 'sku-replenishment') && '请保留标题与来源数据行，核对意见可修改。'}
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
                {selectedDlvId ? '原稿已移除或样例已重置，请重新选择稿件。' : '请选择交付物，或在流程中心生成待审稿。'}
              </div>
            )}
          </div>
        )}

        {/* SKU 事实卡与合规红线 */}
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
              {data.products.map((sku) => {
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
                        <button type="button" onClick={() => {if (confirmLeave()) openFactEditor(sku);}} className={secondary + ' text-xs'}>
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
    </IndustryLayout>
  );
};
