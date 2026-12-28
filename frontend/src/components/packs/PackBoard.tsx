import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, BookOpen, Bot, Check, ChevronRight, ClipboardCheck, ClipboardList, Download, FileCheck2, FileText,
  LayoutDashboard, PackageCheck, Pencil, Plug, Plus, ReceiptText, Workflow, X,
} from 'lucide-react';
import { packs, type Catalog, type Instance, type PackTask } from './api';
import { Alert, Field, access, card, dateTime, errorMessage, field, methods, primary, scopes, secondary } from './ui';
import { IndustryLayout, type MenuGroup } from './IndustryLayout';
import { IndustryImDrawer } from './IndustryImDrawer';
import { ExternalConnectorsPanel } from '../ExternalConnectorsPanel';
import { Knowledge } from './Knowledge';
import { TaskComposer, type TaskDraft } from './TaskComposer';

const statuses = {
  WAITING_APPROVAL: '待审批', REJECTED: '已驳回', INVALIDATED: '已失效',
  UNKNOWN_EXTERNAL_RESULT: '待核对外部回执', SUCCEEDED: '已完成', FAILED: '执行失败',
};
const actionButton = 'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-accent text-surface hover:opacity-90 cursor-pointer transition';
const linkButton = 'inline-flex items-center gap-1 text-xs font-medium text-brand cursor-pointer hover:underline';
const stats = [
  { status: '', label: '可见任务', icon: ClipboardList, color: 'text-muted' },
  { status: 'WAITING_APPROVAL', label: '待审批', icon: ClipboardCheck, color: 'text-muted' },
  { status: 'UNKNOWN_EXTERNAL_RESULT', label: '待核对回执', icon: ReceiptText, color: 'text-muted' },
  { status: 'SUCCEEDED', label: '已完成', icon: PackageCheck, color: 'text-muted' },
];

export function PackBoard({ instance, catalog, canRun, canApprove, canUseKnowledge, initialTask, refresh, onSettings, history }: {
  instance: Instance; catalog: Catalog; canRun: boolean; canApprove: boolean; canUseKnowledge: boolean;
  initialTask: string; refresh: number; onSettings: () => void;
  history?: Map<string, { view: string; status: string }>;
}) {
  const grant = catalog.entitlements.find(g => g.id === instance.entitlement_id);
  const historyKey = JSON.stringify([instance.id, grant?.grant_id, instance.version, instance.status, canUseKnowledge]);
  const saved = !initialTask ? history?.get(historyKey) : undefined;
  const [view, setView] = useState(initialTask ? 'tasks' : saved?.view || 'home');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(saved?.status || '');
  const [draft, setDraft] = useState<TaskDraft>();
  const [items, setItems] = useState<PackTask[]>([]);
  const [selected, setSelected] = useState(initialTask);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [imTick, setImTick] = useState(0);
  const seq = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);

  const { manifest } = instance;
  const active = instance.status === 'active';
  const engineering = instance.pack_id === 'engineering';
  const ecommerce = instance.pack_id === 'ai-hardware';
  const industry = engineering ? '工程' : ecommerce ? '电商' : instance.name;
  const approver = catalog.approvers.find(a => a.id === instance.approver_id);
  const workflow = manifest.workflows.find(w => view === 'workflow:' + w.id);
  const task = items.find(t => t.id === selected);

  useEffect(() => {
    history?.set(historyKey, { view, status });
  }, [history, historyKey, view, status]);

  useEffect(() => {
    if (selected) heading.current?.scrollIntoView({ block: 'nearest' });
    const url = new URL(window.location.href);
    if (url.searchParams.get('pack_instance') !== instance.id) return;
    if (selected) url.searchParams.set('pack_task', selected);
    else url.searchParams.delete('pack_task');
    window.history.replaceState(window.history.state, '', url);
  }, [selected, instance.id]);

  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      const generation = ++seq.current;
      try {
        const res = await packs.tasks(instance.id);
        if (generation !== seq.current) return;
        setItems(res.items);
        setLoaded(true);
        setError('');
      } catch (e) {
        if (generation !== seq.current) return;
        setError(errorMessage(e));
        setItems([]);
        setDraft(undefined);
      }
    };
    void load();
    const timer = window.setInterval(load, 20000);
    window.addEventListener('focus', load);
    return () => { seq.current++; clearInterval(timer); window.removeEventListener('focus', load); };
  }, [instance.id, refresh, imTick]);

  function navigate(id: string, filter = '', search = '') {
    setView(id);
    setStatus(filter);
    setQuery(search.trim());
    setSelected('');
  }

  function handleTask(result: PackTask) {
    seq.current++;
    setLoaded(true);
    setItems(prev => [result, ...prev.filter(t => t.id !== result.id)].slice(0, 200));
    if (draft) {
      navigate('tasks');
      setSelected(result.id);
      setDraft(undefined);
    }
    setError('');
  }

  const actionable = items.filter(t => (canApprove && (t.can_decide || t.can_reconcile)) ||
    (canRun && t.can_revise && (t.status === 'REJECTED' || t.status === 'INVALIDATED')));
  const groups: MenuGroup[] = [{ items: [
    { id: 'home', label: '工作首页', icon: LayoutDashboard },
    { id: 'tasks', label: '任务与审批', icon: FileCheck2, count: actionable.length },
  ] }];
  if (active) {
    groups[0].items.push({ id: 'ask', label: '行业助手', icon: Bot });
    groups.push({ title: industry + '业务', items: manifest.workflows.map(w => ({
      id: 'workflow:' + w.id, label: w.name, icon: w.action === 'preview' ? FileText : ClipboardCheck,
    })) });
    const tools: MenuGroup = { title: '协作与工具', items: [
      { id: 'flow', label: '流程中心', icon: Workflow },
    ] };
    if (canUseKnowledge) tools.items.push({ id: 'files', label: '业务资料库', icon: BookOpen });
    tools.items.push({ id: 'connect', label: '应用与连接', icon: Plug });
    groups.push(tools);
  }
  const home = view === 'home';
  const title = selected ? '任务详情' : home ? industry + '工作台' :
    groups.flatMap(group => group.items).find(menu => menu.id === view)?.label;
  const matches = items.filter(t => (!workflow || t.workflow_id === workflow.id)
    && (!status || t.status === status)
    && (!query || [t.title, t.input, t.id, t.target, statuses[t.status]].some(s => s.toLowerCase().includes(query.toLowerCase()))));
  const suggestion = actionable[0];

  const assistant = <aside className="flex flex-col gap-4 p-5 rounded-lg border border-line bg-surface min-w-0">
    <div className="flex items-center gap-2.5 pb-3 border-b border-line">
      <span className="w-8 h-8 rounded-md bg-panel border border-line text-ink flex items-center justify-center shrink-0"><Bot size={16}/></span>
      <div>
        <h2 className="font-semibold text-sm text-ink">阿吉 · {engineering ? '项目' : ecommerce ? '运营' : '行业'}助手</h2>
        <p className="text-xs text-muted mt-0.5">按当前实例任务状态提示</p>
      </div>
    </div>
    {error || !loaded ? <p className="text-sm text-muted">{error ? '暂时无法读取任务' : '正在加载…'}</p> : suggestion ? <>
      <div className="space-y-2 flex-1">
        <h3 className="font-semibold text-base break-words">{suggestion.title}</h3>
        <p className="text-sm text-muted leading-6 break-words">
          {suggestion.can_reconcile ? '交付稿已生成，请核对实际交付结果并补录外部回执。'
            : suggestion.can_decide ? '请在 ' + dateTime(suggestion.expires_at) + ' 前核对输入内容、预算和本次交付的范围。'
            : '请查看审批记录，修改内容后重新提交。'}
        </p>
        <p className="text-xs text-muted line-clamp-3 break-all" data-no-i18n="true">{suggestion.input}</p>
      </div>
      <button className={actionButton} onClick={() => setSelected(suggestion.id)}>
        {suggestion.can_reconcile ? '查看交付稿' : suggestion.can_decide ? '查看待审批任务' : '查看修改意见'}
      </button>
    </> : <>
      <div className="space-y-2 flex-1">
        <h3 className="font-semibold text-base">暂无需要你处理的任务</h3>
        <p className="text-sm text-muted leading-6">{canRun ? '选择已授权的模板，用' + instance.connectors.map(c => methods[c]).join('或') + '准备业务资料，预览后提交审批。' : '可以在任务与审批中查阅进度与历史回执。'}</p>
      </div>
      <button className={actionButton} onClick={() => navigate(canRun ? 'flow' : 'tasks')}>{canRun ? '选择工作流模板' : '查看任务'}</button>
    </>}
  </aside>;

  const workflows = <section className={card + ' p-5 space-y-3'}>
    <h2 className="text-sm font-semibold">工作流模板</h2>
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {manifest.workflows.map(w => <button key={w.id} className="flex items-center gap-3 min-w-0 p-3 rounded-xl border border-line cursor-pointer hover:bg-subtle text-left"
        onClick={() => canRun ? setDraft({ workflow: w.id }) : navigate('workflow:' + w.id)}>
        <Workflow size={17} className="text-brand shrink-0"/>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium break-words">{w.name}</span>
          <span className="block mt-1 text-xs text-muted">{w.action === 'preview' ? '审批后生成预览' : '人工交付并核对回执'}</span>
        </span><ChevronRight size={15} className="text-muted shrink-0"/>
      </button>)}
    </div>
  </section>;

  const facts = [
    { label: '授权菜单', values: manifest.menus },
    { label: '数字岗位', values: manifest.roles },
    { label: '知识范围', values: manifest.knowledge_scopes.map(s => scopes[s]) },
    { label: '连接方式', values: instance.connectors.map(c => methods[c] + ' · ' + instance.mapping.input) },
  ];
  return <IndustryLayout
    groups={groups}
    active={selected ? 'tasks' : view}
    onSelect={id => navigate(id)}
    onSearch={q => navigate('tasks', '', q)}
    searchPlaceholder="搜索任务"
    onSettings={onSettings}
    rightPanel={
      <IndustryImDrawer
        contextType="pack_instance"
        contextId={instance.id}
        workspaceId={instance.workspace_id}
        title={`${instance.name} · 协作群`}
        onWorkspaceMutated={() => setImTick(n => n + 1)}
      />
    }
  >
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h1 ref={heading} className="text-xl sm:text-2xl font-bold break-words">{title}</h1>
          <p className="text-xs text-muted break-words">{instance.name} · {instance.version} · {instance.market} / {instance.currency} · {access[instance.status]}
            {grant && <> · {grant.kind === 'trial' ? '试用' : '正式'} · {grant.expires_at ? dateTime(grant.expires_at) + ' 到期' : '长期有效'}</>}
          </p>
        </div>
        {selected ? <button className={secondary} onClick={() => setSelected('')}><ArrowLeft size={15}/>返回列表</button>
          : active && canRun && <button className={actionButton} onClick={() => setDraft({ workflow: workflow?.id || instance.workflow_id })}>
            <Plus size={16}/>发起任务</button>}
      </div>
      {!active && <p className="text-sm text-muted">当前授权已失效，仅可查阅历史回执。</p>}
      {error && <Alert>{error}</Alert>}
      {selected ? <>
        {!task && !error && (loaded ? <Alert>原任务不可用，请重新选择任务。</Alert> : <p className="text-sm text-muted">正在加载…</p>)}
        {task && <TaskDetails key={task.intent_id} task={task} instance={instance} approver={approver?.name}
          onSubmitted={handleTask} onRevise={() => setDraft({ workflow: task.workflow_id, task })}
          canRun={active && canRun} canApprove={active && canApprove}/>}
      </> : view === 'files' && active && canUseKnowledge ?
        <Knowledge instance={instance} onQuote={canRun ? quote => setDraft({ workflow: instance.workflow_id, quote }) : undefined}/>
        : view === 'flow' && active ? workflows
        : view === 'connect' && active ? <div className="space-y-5">
          <section className={card + ' p-5 space-y-4'}>
            <h2 className="text-sm font-semibold">实例授权与数据来源</h2>
            <dl className="grid sm:grid-cols-2 gap-5">
              {facts.map(f => <div className="space-y-1.5" key={f.label}>
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="flex flex-wrap gap-x-2 text-sm [overflow-wrap:anywhere]">{f.values.map(v => <span key={v}>{v}</span>)}</dd>
              </div>)}
            </dl>
            <p className="text-xs text-muted leading-5">当前工作流使用已配置的输入方式，下方可按需接入外部行业 MCP 或 ERPNext 可插拔连接器。{approver && '审批人 · ' + approver.name}</p>
          </section>
          <ExternalConnectorsPanel defaultTab="mcp" industryScope={engineering ? 'engineering' : ecommerce ? 'ai-hardware' : 'all'} />
        </div> : <>
          {home && <section className={card + ' grid grid-cols-2 lg:grid-cols-4 p-2 gap-y-2'}>
            {stats.map(stat => <button key={stat.status} className="space-y-2 hover:bg-subtle text-left p-3 sm:p-4 rounded-xl cursor-pointer"
              onClick={() => navigate('tasks', stat.status)}>
              <span className="flex items-center gap-2 text-xs text-muted">
                <span className={'p-1.5 rounded-lg ' + stat.color}><stat.icon size={14}/></span>{stat.label}
              </span>
              <span className="block text-xl sm:text-2xl font-bold tabular-nums">{error || !loaded ? '—' : items.filter(t => !stat.status || t.status === stat.status).length}</span>
            </button>)}
          </section>}
          <div className={active && (home || view === 'ask') ? 'grid lg:grid-cols-[minmax(0,1fr)_18rem] gap-4' : ''}>
            <section className={card + ' min-w-0 overflow-hidden'}>
              <div className="flex items-center justify-between flex-wrap gap-2 px-4 sm:px-5 py-4">
                <h2 className="text-sm font-semibold">{home ? '近期任务' : view === 'ask' ? '我的待办' : '我的任务与待办'}</h2>
                {home ? <button className={linkButton} onClick={() => navigate('tasks')}>查看全部任务<ChevronRight size={14}/></button> :
                  view !== 'ask' && <div className="flex gap-2 items-center flex-wrap min-w-0">
                    {query && <button aria-label="清除搜索" className={linkButton + ' min-w-0 max-w-48'} onClick={() => setQuery('')}>
                      <span className="truncate">{query}</span><X size={14} className="shrink-0"/></button>}
                    <select aria-label="任务状态" className="bg-panel text-xs py-2 px-3 rounded-lg border border-line max-w-full"
                      value={status} onChange={e => setStatus(e.target.value)}>
                      <option value="">全部状态</option>
                      {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </div>}
              </div>
              {!error && <TaskTable items={home ? items.slice(0, 5) : view === 'ask' ? actionable : matches} loaded={loaded}
                filtered={Boolean(status || query)} onSelect={setSelected}/>}
              {items.length >= 200 && <p className="text-xs text-muted px-5 py-3">仅统计最近更新的 200 条任务</p>}
            </section>
            {active && (home || view === 'ask') && assistant}
          </div>
          {home && active && workflows}
        </>}
    </div>
    {draft && active && canRun && <TaskComposer instance={instance} draft={draft} onClose={() => setDraft(undefined)} onSubmit={handleTask}/>}
  </IndustryLayout>;
}

function TaskTable({ items, loaded, filtered, onSelect }: {
  items: PackTask[]; loaded: boolean; filtered: boolean; onSelect: (id: string) => void;
}) {
  if (!items.length) return <p className="text-sm text-muted text-center px-4 py-12 border-t border-line">
    {!loaded ? '正在加载…' : filtered ? '没有匹配的任务' : '暂无任务'}
  </p>;
  return <table className="w-full table-fixed text-left text-xs">
    <thead className="bg-panel text-muted border-y border-line">
      <tr>
        <th className="pl-4 sm:pl-5 py-3 font-medium">任务名称 / 内容</th>
        <th className="hidden sm:table-cell w-32 font-medium">更新时间</th>
        <th className="w-24 sm:w-28 font-medium">状态</th>
        <th className="w-14 sm:w-16 font-medium">操作</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-line">
      {items.map(t => <tr key={t.id} className="hover:bg-subtle cursor-pointer" onClick={() => onSelect(t.id)}>
        <td className="pl-4 sm:pl-5 pr-3 py-3.5">
          <div className="truncate font-medium text-[13px]">{t.title} · v{t.revision}</div>
          <p data-no-i18n="true" className="truncate text-muted mt-1">{t.input}</p>
        </td>
        <td className="hidden sm:table-cell text-muted pr-2">{dateTime(t.updated_at)}</td>
        <td>
          <span className={'inline-block px-2 py-1 rounded-md text-[11px] ' + (
            t.status === 'SUCCEEDED' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
            t.status === 'WAITING_APPROVAL' ? 'bg-brand-soft text-brand' :
            t.status === 'UNKNOWN_EXTERNAL_RESULT' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' :
            'bg-red-500/10 text-red-700 dark:text-red-300')}>{statuses[t.status]}</span>
        </td>
        <td><button className={linkButton} aria-label={'查看 ' + t.title + ' · ' + t.id}>查看</button></td>
      </tr>)}
    </tbody>
  </table>;
}

function TaskDetails({ task, instance, approver, canRun, canApprove, onSubmitted, onRevise }: {
  task: PackTask; instance: Instance; approver?: string; canRun: boolean; canApprove: boolean;
  onSubmitted: (task: PackTask) => void; onRevise: () => void;
}) {
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function act(operation: 'approve' | 'reject' | 'succeeded' | 'failed') {
    if (busy) return;
    setBusy(true);
    try {
      const res = operation === 'approve' || operation === 'reject'
        ? await packs.decide(instance.id, task, operation, note.trim())
        : await packs.reconcile(instance.id, task, operation, evidence.trim());
      setError('');
      onSubmitted(res.task);
    } catch (e) {
      setError(errorMessage(e));
    } finally { setBusy(false); }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([task.output], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = task.id + '-v' + task.revision + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <article className={card + ' space-y-4 p-4 sm:p-5 text-sm min-w-0 break-words'}>
    <div className="flex items-start flex-wrap justify-between gap-2">
      <h2 className="font-semibold">{task.title}</h2>
      <span className="text-xs font-medium text-brand bg-brand-soft py-1 px-2 rounded-lg">{statuses[task.status]}</span>
    </div>
    <p className="text-xs text-muted leading-5">{task.target} · {task.version} · 修订 {task.revision} · {task.budget} 积分
      {approver && <> · 审批人 {approver}</>}
      {task.status === 'WAITING_APPROVAL' && <> · 有效期至 {dateTime(task.expires_at)}</>}
    </p>
    <pre className="text-sm whitespace-pre-wrap break-words bg-panel p-3 rounded-xl max-h-64 overflow-auto">{task.output || task.preview}</pre>
    <div className="flex gap-2 flex-wrap items-center">
      {task.output && <button className={secondary} onClick={download}><Download size={15}/>导出结果</button>}
      {canRun && task.can_revise && <button className={secondary} disabled={busy} onClick={onRevise}><Pencil size={14}/>修改任务</button>}
      {task.action === 'manual_handoff' && <span className="text-xs text-muted">仅生成交付稿，需人工提交并核对外部回执。</span>}
    </div>
    {task.note && <p>审批意见 · {task.note}</p>}
    {task.evidence && <p>外部回执 · {task.evidence}</p>}
    {canApprove && task.can_decide && <div className="space-y-3">
      <Field title="审批意见"><input className={field} value={note} onChange={e => setNote(e.target.value)} maxLength={500} /></Field>
      <div className="flex justify-end gap-2 flex-wrap">
        <button className={secondary} disabled={busy} onClick={() => act('reject')}>驳回</button>
        <button className={primary} disabled={busy} onClick={() => act('approve')}><Check size={15}/>批准并生成</button>
      </div>
    </div>}
    {canApprove && task.can_reconcile && <div className="space-y-3">
      <Field title="外部回执"><textarea rows={2} className={field} value={evidence} placeholder="填写已核实的回执编号、链接或失败凭据" maxLength={1000} onChange={e => setEvidence(e.target.value)}/></Field>
      <div className="flex justify-end gap-2 flex-wrap">
        <button className={secondary} disabled={busy || !evidence.trim()} onClick={() => act('failed')}>确认失败</button>
        <button className={primary} disabled={busy || !evidence.trim()} onClick={() => act('succeeded')}>确认成功</button>
      </div>
    </div>}
    {error && <Alert>{error}</Alert>}
    <details className="border-t border-line pt-3 text-xs text-muted space-y-2 break-all">
      <summary className="cursor-pointer">审批记录与版本校验</summary>
      <p>{task.id} · {dateTime(task.created_at)}</p>
      {task.history?.map(rev => <div key={rev.revision}>
        <p>#{rev.revision} · {statuses[rev.status]} · {dateTime(rev.decided_at || rev.created_at)} {rev.note}</p>
        <code>SHA-256 {rev.payload_hash}</code>
      </div>)}
    </details>
  </article>;
}
