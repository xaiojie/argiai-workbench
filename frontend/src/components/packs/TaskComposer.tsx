import { useState } from 'react';
import { newActionKey, packs, type Instance, type PackTask } from './api';
import { CsvInput, csvHeader, csvValue, type CsvSelection } from './CsvInput';
import { Alert, Dialog, Field, errorMessage, field, primary, secondary } from './ui';

export interface TaskDraft {
  workflow: string;
  task?: PackTask;
  quote?: string;
}

export function TaskComposer({ instance, draft, onSubmit, onClose }: {
  instance: Instance; draft: TaskDraft; onSubmit: (task: PackTask) => void; onClose: () => void;
}) {
  const task = draft.task;
  const [key, setKey] = useState(newActionKey);
  const [workflowId, setWorkflowId] = useState(draft.workflow);
  const [text, setText] = useState(task?.input || draft.quote || '');
  const [csv, setCsv] = useState<CsvSelection>();
  const [source, setSource] = useState(instance.connectors.includes('manual') ? 'manual' : 'csv');
  const [budget, setBudget] = useState(String(task?.budget ?? 0));
  const [ttl, setTtl] = useState('60');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const workflow = instance.manifest.workflows.find(w => w.id === workflowId);
  const useCsv = !task && !draft.quote && source === 'csv';
  const input = useCsv ? csvValue(csv) : text.trim();
  const valid = input && input.length <= 12000 && workflow && budget && Number.isInteger(+budget) && +budget >= 0 && +budget <= 100000000
    && (+ttl >= 1 && +ttl <= 1440 && Number.isInteger(+ttl));
  const submit = async () => {
    if (busy || !valid) return;
    setBusy(true);
    try {
      const res = task ? await packs.revise(instance.id, task, input, +budget, +ttl)
        : await packs.run(instance.id, workflowId, input, key, +budget, +ttl, useCsv ? csvHeader(csv) : undefined);
      onSubmit(res.task);
    } catch (e) {
      setError(errorMessage(e));
    } finally { setBusy(false); }
  };

  return <Dialog title={task ? '修改任务' : '发起任务'} busy={busy} onClose={onClose}
    footer={<>
      <button className={secondary} disabled={busy} onClick={onClose}>取消</button>
      <button className={primary} disabled={!valid || busy} onClick={submit}>{busy ? '正在提交…' : '提交审批'}</button>
    </>}>
    <fieldset disabled={busy} className="space-y-4 min-w-0"
      onChange={() => { setError(''); setKey(newActionKey()); }}>
      <Field title="工作流模板">
        <select className={field} disabled={!!task} value={workflowId} onChange={e => setWorkflowId(e.target.value)}>
          {instance.manifest.workflows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </Field>
      {!task && !draft.quote && instance.connectors.length > 1 && <Field title="输入来源">
        <select className={field} value={source} onChange={e => setSource(e.target.value)}>
          <option value="manual">手工输入</option>
          <option value="csv">CSV 样例</option>
        </select>
      </Field>}
      {useCsv ? <CsvInput column={instance.mapping.input} value={csv} onChange={setCsv}/> :
        <Field title="任务输入"><textarea className={field} rows={4} value={text} maxLength={12000} onChange={e => setText(e.target.value)}/></Field>}
      <div className="grid grid-cols-2 gap-3">
        <Field title="预算上限（积分）"><input className={field} type="number" min={0} max={100000000} value={budget} onChange={e => setBudget(e.target.value)}/></Field>
        <Field title="审批有效期（分钟）"><input className={field} type="number" min={1} max={1440} value={ttl} onChange={e => setTtl(e.target.value)}/></Field>
      </div>
      {workflow && <pre className="rounded-xl p-3 bg-panel border border-line text-sm whitespace-pre-wrap break-words max-h-40 overflow-auto">{workflow.template.replaceAll('{input}', () => input || '{input}')}</pre>}
      <p className="text-xs text-muted">{task && '修改后原审批失效，需重新审批。'}当前流程不扣积分，不自动向外部系统发送内容。</p>
      {error && <Alert>{error}</Alert>}
    </fieldset>
  </Dialog>;
}
