import { useEffect, useState } from 'react';
import { ChevronRight, FilePenLine, Loader2 } from 'lucide-react';
import { actionStyle } from './DemoDashboard';
import type { PackDemoState } from './api';
import { isOrder, recordId, type BusinessData } from './demoData';
import { Alert, Dialog, field, secondary } from './ui';

export type DraftSource = { workflow: string; source: string };
export type RunOptions = DraftSource & { note: string; project: string; live: boolean };

export function DemoFlows({
  demo,
  data,
  projects,
  preset,
  busy,
  error,
  onClose,
  onRun,
  onTask,
  onDirty,
}: {
  demo: PackDemoState;
  data: BusinessData;
  projects: { id: string; name: string }[];
  preset: DraftSource;
  onDirty?: (value: boolean) => void;
  busy: boolean;
  error: string;
  onClose?: () => void;
  onRun: (options: RunOptions) => void;
  onTask: (id: string) => void;
}) {
  const [source, setSource] = useState(preset.source);
  const [note, setNote] = useState('');
  const [live, setLive] = useState(false);
  const [project, setProject] = useState('');
  useEffect(() => onDirty?.(!!note.trim() || !!project), [note, project, onDirty]);
  const row = data.rows.find((r) => recordId(r) === source) || data.rows[0];
  if (!row) return <Alert>当前范围没有可用的业务记录。</Alert>;
  const id = recordId(row);
  const engineering = isOrder(row);
  const workflows = demo.workflows.filter(
    (w) =>
      (!preset.workflow || w.id === preset.workflow) &&
      (!engineering || w.id === row.workflow_id || w.id === 'engineering-order')
  );
  const canCall = !engineering && preset.workflow !== 'sku-replenishment';
  const existing =
    preset.workflow &&
    demo.deliverables.find(
      (d) =>
        d.status === 'WAITING_APPROVAL' &&
        d.workflow_id === preset.workflow &&
        (d.workflow_id === 'daily_morning_brief' || d.sku_id === id)
    );
  const submit = (workflow: string) =>
    onRun({ source: id, workflow, note, project, live: live && canCall && workflow !== 'sku-replenishment' });
  const options = (
    <>
      <div className={'grid gap-4 text-xs ' + (onClose ? '' : 'md:grid-cols-2')}>
        <label className="space-y-1.5 min-w-0">
          <span>{engineering ? '来源工单' : '目标商品（SKU）'}</span>
          <select value={id} disabled={busy || !!onClose} onChange={(e) => setSource(e.target.value)} className={field}>
            {data.rows.map((r) => (
              <option key={recordId(r)} value={recordId(r)}>
                {recordId(r)} · {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 min-w-0">
          <span>获批后归档到协作项目（可选）</span>
          <select value={project} onChange={(e) => setProject(e.target.value)} disabled={busy} className={field}>
            <option value="">仅保留在行业包审批队列</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="bg-panel border border-line rounded-xl p-3.5 text-xs leading-5 text-muted">
        {engineering
          ? row.project_name + ' · ' + row.team + ' · ' + row.material + '。' + row.alert_reason
          : '经营分析依据全店样例数据，晨报汇总所有商品。' + row.alert_title + '。'}
        <p>提交后进入共享审批队列。{project && '获批后将写入所选协作项目。'}不会自动发送 IM 或操作外部系统。</p>
      </div>
      <label className="block space-y-1.5 text-xs">
        <span>补充业务要求（可选）</span>
        <textarea
          className={field}
          rows={3}
          value={note}
          maxLength={1000}
          disabled={busy}
          placeholder={engineering ? '请注明需核实的施工事项' : '请注明运营团队需要核对的事项'}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {canCall && (
        <label className="flex gap-2 items-start text-xs text-muted">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={live}
            disabled={busy}
            onChange={(e) => setLive(e.target.checked)}
          />
          <span>
            在模板上追加实时模型建议（补货除外）
            {live && '。将发送样例订单、商品事实卡和补充要求给当前模型，平台通道可能消耗积分。'}
          </span>
        </label>
      )}
      {existing && (
        <button className="text-xs text-brand text-left hover:underline" disabled={busy} onClick={() => onTask(existing.id)}>
          已有同类待审稿 · 查看 v{existing.revision}（再次提交将新建一份）
        </button>
      )}
    </>
  );
  if (onClose)
    return (
      <Dialog
        title={workflows[0]?.name || '核对业务草稿'}
        busy={busy}
        onClose={() => {
          if ((!note.trim() && !project) || window.confirm('确认放弃未提交的草稿？')) onClose();
        }}
        footer={
          <>
            <button className={secondary} disabled={busy} onClick={onClose}>
              取消
            </button>
            <button
              className={actionStyle}
              disabled={!demo.can_run || busy || !workflows.length}
              onClick={() => submit(preset.workflow)}
            >
              {busy && <Loader2 className="animate-spin" size={14} />}
              {live ? '调用模型并提交审批' : '生成并提交审批'}
            </button>
          </>
        }
      >
        {options}
        {error && <Alert>{error}</Alert>}
      </Dialog>
    );
  return (
    <div className="space-y-5">
      <section className="bg-surface border border-line p-5 rounded-2xl space-y-4">
        <h2 className="font-semibold text-sm">选择{engineering ? '工单' : '商品'}与业务要求</h2>
        {options}
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {workflows.map((w) => (
            <article key={w.id} className="flex flex-col border border-line p-4 rounded-xl gap-3 text-xs">
              <span className="text-brand">
                {w.owner_role} · {w.badge}
              </span>
              <h3 className="font-semibold text-sm">{w.name}</h3>
              <p className="text-muted leading-5">{w.summary}</p>
              <ol className="space-y-1.5">
                {w.steps.map((step, i) => (
                  <li key={i} className="flex gap-1">
                    <ChevronRight size={14} />
                    {step}
                  </li>
                ))}
              </ol>
              <button className={actionStyle + ' mt-auto'} disabled={busy || !demo.can_run} onClick={() => submit(w.id)}>
                <FilePenLine size={14} />
                {live && w.id !== 'sku-replenishment' ? '调用模型并生成待审稿' : '生成样例待审稿'}
              </button>
            </article>
          ))}
        </div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {demo.digital_employees.map((d) => (
          <div className="rounded-xl border border-line bg-surface p-4 space-y-2" key={d.id}>
            <h3 className="text-sm font-semibold">
              {d.name} <small className="text-muted font-normal">· 样例角色</small>
            </h3>
            <p className="text-muted text-xs">{d.role}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
