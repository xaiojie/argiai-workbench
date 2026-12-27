import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronRight, Download, FileCheck2, Pencil, Plus, Workflow } from 'lucide-react';
import { packs, type Catalog, type Instance, type PackTask } from './api';
import { Alert, Field, access, card, dateTime, errorMessage, field, methods, primary, scopes, secondary } from './ui';
import { Knowledge } from './Knowledge';
import { TaskComposer, type TaskDraft } from './TaskComposer';

const statuses = {
  WAITING_APPROVAL: '待审批', REJECTED: '已驳回', INVALIDATED: '已失效',
  UNKNOWN_EXTERNAL_RESULT: '待核对外部回执', SUCCEEDED: '已完成', FAILED: '执行失败',
};

export function PackBoard({ instance, catalog, canRun, canApprove, canUseKnowledge, initialTask, refresh }: {
  instance: Instance; catalog: Catalog; canRun: boolean; canApprove: boolean; canUseKnowledge: boolean; initialTask: string; refresh: number;
}) {
  const [knowledge, setKnowledge] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>();
  const [items, setItems] = useState<PackTask[]>([]);
  const [selected, setSelected] = useState(initialTask);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const seq = useRef(0);
  const task = selected ? items.find(t => t.id === selected) : items[0];
  useEffect(() => {
    if (!task || !selected) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('pack_instance') === instance.id && url.searchParams.get('pack_task') !== task.id) {
      url.searchParams.set('pack_task', task.id);
      window.history.replaceState({}, '', url);
    }
  }, [task?.id, instance.id, selected]);
  const active = instance.status === 'active';
  const approver = catalog.approvers.find(a => a.id === instance.approver_id);
  const { manifest } = instance;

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
  }, [instance.id, refresh]);

  function handleTask(result: PackTask) {
    seq.current++;
    setItems(prev => [result, ...prev.filter(t => t.id !== result.id)]);
    setSelected(result.id);
    setDraft(undefined);
    setKnowledge(false);
    setError('');
  }

  const facts = [
    { label: '授权菜单', values: manifest.menus },
    { label: '数字岗位', values: manifest.roles },
    { label: '知识范围', values: manifest.knowledge_scopes.map(s => scopes[s]) },
    { label: '连接方式', values: instance.connectors.map(c => methods[c] + ' · ' + instance.mapping.input) },
  ];
  return <main className="flex-1 min-h-0 overflow-auto bg-panel">
    <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-lg sm:text-xl font-semibold break-words">{instance.name}</h1>
          <p className="text-xs text-muted break-all">{instance.version} · {instance.market} / {instance.currency} · {access[instance.status]}</p>
        </div>
        {active && canRun && <button className={primary} onClick={() => setDraft({ workflow: instance.workflow_id })}>
          <Plus size={16}/>发起任务</button>}
      </div>
      {!active ? <p className="text-sm text-muted">当前授权已失效，仅可查阅历史回执。</p> : <>
        <dl className={card + ' grid grid-cols-2 md:grid-cols-4 gap-4 p-4'}>
          {facts.map(f => <div className="space-y-1.5" key={f.label}>
            <dt className="text-xs text-muted">{f.label}</dt>
            <dd className="flex flex-wrap gap-x-2 text-sm [overflow-wrap:anywhere]">{f.values.map(v => <span key={v}>{v}</span>)}</dd>
          </div>)}
        </dl>
        <div className="flex gap-2 flex-wrap">
          <button aria-pressed={!knowledge} className={knowledge ? secondary : primary} onClick={() => setKnowledge(false)}>
            <FileCheck2 size={15}/>任务与审批</button>
          {canUseKnowledge && <button aria-pressed={knowledge} className={knowledge ? primary : secondary} onClick={() => setKnowledge(true)}>
            <BookOpen size={15}/>行业包资料</button>}
        </div>
      </>}
      {canUseKnowledge && knowledge ? <Knowledge instance={instance} onQuote={canRun ? quote => setDraft({ workflow: instance.workflow_id, quote }) : undefined}/> :
        <>
          {active && canRun && <section className="flex gap-2 flex-wrap items-center">
            <span className="text-xs text-muted flex items-center gap-1.5 mr-1"><Workflow size={15}/>工作流模板</span>
            {manifest.workflows.map(w => <button key={w.id} className={secondary + ' max-w-full text-left break-all'}
              onClick={() => setDraft({ workflow: w.id })}>{w.name}<ChevronRight size={14} className="shrink-0 text-muted"/></button>)}
          </section>}
          {error && <Alert>{error}</Alert>}
          <section className="grid gap-4 md:grid-cols-[minmax(200px,30%)_minmax(0,1fr)] items-start">
            <div className={card + ' p-2 min-w-0'}>
              <h2 className="text-sm font-semibold p-2">我的任务与待办 <span className="text-muted">{items.length}</span></h2>
              <div className="max-h-44 md:max-h-[52vh] overflow-auto space-y-1">
                {items.map(item => <button key={item.id} onClick={() => setSelected(item.id)}
                  className={'w-full text-left rounded-xl p-3 cursor-pointer ' + (item.id === task?.id ? 'bg-brand-soft text-brand' : 'hover:bg-subtle')}>
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block text-xs mt-1">{statuses[item.status]} · {dateTime(item.updated_at)}</span>
                </button>)}
                {loaded && !items.length && <p className="text-xs text-muted p-3">暂无任务</p>}
              </div>
            </div>
            {loaded && selected && !task && <Alert>原任务不可用，请重新选择任务。</Alert>}
            {task && <TaskDetails key={task.intent_id} task={task} instance={instance} approver={approver?.name}
              onSubmitted={handleTask} onRevise={() => setDraft({ workflow: task.workflow_id, task })}
              canRun={active && canRun} canApprove={active && canApprove}/>}
          </section>
        </>}
    </div>
    {draft && <TaskComposer instance={instance} draft={draft} onClose={() => setDraft(undefined)} onSubmit={handleTask}/>}
  </main>;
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
