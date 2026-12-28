import { useState } from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { packs, newActionKey, type Catalog, type Connector, type Instance } from './api';
import { CsvInput, csvHeader, csvValue, isSkuHeader, isWorkOrderHeader, type CsvSelection } from './CsvInput';
import { Alert, Dialog, Field, dateTime, errorMessage, field, methods, primary, secondary } from './ui';

const steps = ['选择空间', '市场与币种', '数据来源', '映射校验', '模板与审批', '样例首跑'];
export const sample = '【仅供试跑】演示商品 A-001，库存 12 件，待核对商品资料。';
const engineeringSample = '【仅供试跑】示例项目 · 工单 WO-A02，B 区桥架计划安装 60 米，连接件尚未到齐，请核对到货时间。';
const newSpace = '_create_private_workspace_';

export function PackWizard({ catalog, userId, workspace, slug, open, onClose, onFinish }: {
  catalog: Catalog;
  userId: string;
  workspace: string;
  slug: string;
  open: boolean;
  onClose: () => void;
  onFinish: (id: string, taskId?: string) => void;
}) {
  const grants = catalog.entitlements.filter(g => g.status === 'active');
  const requested = catalog.packs.find(p => p.slug === slug);
  const [grantId, setGrantId] = useState((slug ? grants.find(g => g.pack_id === requested?.id) : grants[0])?.id || '');
  const [spaceId, setSpaceId] = useState(workspace || catalog.workspaces[0]?.id || newSpace);
  const [spaceName, setSpaceName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [market, setMarket] = useState('中国大陆');
  const [currency, setCurrency] = useState('CNY');
  const [step, setStep] = useState(0);
  const [method, setMethod] = useState<Connector>();
  const [csv, setCsv] = useState<CsvSelection>();
  const [manualInput, setManual] = useState<string>();
  const [workflowId, setWorkflowId] = useState('');
  const [approverId, setApproverId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [actionKey] = useState(newActionKey);
  const [createdSpace, setCreatedSpace] = useState('');
  const [installed, setInstalled] = useState<Instance>();
  if (!open) return null;

  const grant = grants.find(g => g.id === grantId);
  const pack = catalog.packs.find(p => p.id === grant?.pack_id);
  const manual = manualInput ?? (pack?.slug === 'engineering' ? engineeringSample : pack?.slug === 'ai-hardware' ? sample : '');
  const manifest = pack?.versions.find(v => v.version === grant?.version)?.manifest;
  const connector = method || (manifest?.connectors.includes('manual') ? 'manual' : manifest?.connectors[0]);
  const space = catalog.workspaces.find(w => w.id === spaceId);
  const creating = spaceId === newSpace;
  const existing = catalog.instances.find(i => i.workspace_id === spaceId && i.entitlement_id === grant?.id);
  const approvers = catalog.approvers.filter(person => creating
    ? person.id === userId || members.includes(person.id)
    : space?.is_default || space?.member_ids.includes(person.id));
  const approver = approvers.find(a => a.id === approverId) || approvers.find(a => a.id === userId) || approvers[0];
  const workflow = manifest?.workflows.find(w => w.id === workflowId) || manifest?.workflows[0];
  const input = connector === 'csv' ? csvValue(csv) : manual.trim();
  const column = connector === 'csv' ? csvHeader(csv) || '' : 'input';
  const valid = [
    !!manifest && !!grant && !existing && (creating ? !!spaceName.trim() : !!space),
    !!market.trim() && /^[A-Z]{3}$/.test(currency),
    !!connector && (connector === 'csv' ? !!csv : !!input),
    input.length > 0 && input.length <= 12000 && !!column,
    !!workflow && !!approver,
  ];

  const submit = async () => {
    if (!valid.every(Boolean) || !grant || !workflow || !approver || !connector || busy) return;
    setBusy(true);
    setError('');
    try {
      // Save each successful operation separately so a failed first run never creates a second space or instance.
      let workspaceId = createdSpace || spaceId;
      if (creating && !createdSpace) {
        workspaceId = (await packs.createSpace(spaceName.trim(), members)).workspace.id;
        setCreatedSpace(workspaceId);
      }
      let instance = installed;
      if (!instance) {
        instance = (await packs.install({
          workspace_id: workspaceId, entitlement_id: grant.id,
          market: market.trim(), currency, connectors: [connector],
          mapping: { input: column }, workflow_id: workflow.id, approver_id: approver.id,
        })).instance;
        setInstalled(instance);
      }
      const { task } = await packs.run(instance.id, workflow.id, input, actionKey, 0, 60, connector === 'csv' ? column : undefined);
      onFinish(instance.id, task.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const advance = () => {
    if (step === 5) void submit();
    else if (valid[step]) {
      setStep(step + 1);
      setError('');
    }
  };
  return <Dialog title="开通行业包" busy={busy} onClose={onClose} footer={<>
    {installed && <button className={secondary} disabled={busy} onClick={() => onFinish(installed.id)}>进入已创建的实例</button>}
    {step > 0 && !installed && <button className={secondary} disabled={busy} onClick={() => { setStep(step - 1); setError(''); }}>上一步</button>}
    {existing ? <button className={primary} onClick={() => onFinish(existing.id)}>进入行业包</button> :
      <button className={primary} disabled={busy || (step === 5 ? !valid.every(Boolean) : !valid[step])} onClick={advance}>
        {busy ? '正在提交…' : step < 5 ? '下一步' : installed ? '重试首跑' : '创建实例并提交审批'}<ArrowRight size={15}/>
      </button>}
  </>}>
    <div>
      <div className="flex gap-1.5 mb-3" aria-hidden>
        {steps.map((s, i) => <span key={s} className={'h-1 flex-1 rounded-full ' + (i <= step ? 'bg-brand' : 'bg-subtle')} />)}
      </div>
      <h3 className="text-sm font-semibold flex items-center gap-2"><span className="text-brand tabular-nums">{step + 1} / 6</span>{steps[step]}</h3>
    </div>
    <div key={step} className="space-y-4">
      {step === 0 && <>
        <Field title="已授权行业包">
          <select className={field} value={grantId} onChange={e => {
            setGrantId(e.target.value); setMethod(undefined); setWorkflowId(''); setCsv(undefined); setManual(undefined);
          }}>
            <option value="" disabled>选择行业包</option>
            {grants.map(g => <option key={g.id} value={g.id}>
              {catalog.packs.find(p => p.id === g.pack_id)?.name} · {g.version} · {g.kind === 'trial' ? '试用' : '正式'}
            </option>)}
          </select>
        </Field>
        {!grant && <p className="text-sm text-muted">{requested?.name || slug} {slug ? '未获得该行业包授权' : '暂无可开通的行业包，请联系管理员发放授权。'}</p>}
        {grant && <p className="text-xs text-muted leading-5">{pack?.description} {grant.expires_at && <>· 到期时间 {dateTime(grant.expires_at)}</>}</p>}
        <Field title="工作空间">
          <select className={field} disabled={!!createdSpace} value={spaceId} onChange={e => {
            setSpaceId(e.target.value); setApproverId(''); setCsv(undefined); setManual(undefined);
          }}>
            {catalog.workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value={newSpace}>＋ 新建私有工作空间</option>
          </select>
        </Field>
        {existing && <p className="text-sm text-brand">该空间已创建此行业包实例。</p>}
        {creating && <>
          <Field title="空间名称"><input disabled={!!createdSpace} className={field} maxLength={60} value={spaceName} onChange={e => setSpaceName(e.target.value)} /></Field>
          <fieldset disabled={!!createdSpace} className="text-xs space-y-2">
            <legend className="text-muted">默认仅自己可见，可添加协作成员</legend>
            <div className="max-h-32 overflow-auto grid sm:grid-cols-2 gap-2">
              {(catalog.members || catalog.approvers).filter(a => a.id !== userId).map(a => <label key={a.id} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={members.includes(a.id)} onChange={e => setMembers(e.target.checked ? [...members, a.id] : members.filter(id => id !== a.id))}/>
                {a.name}
              </label>)}
            </div>
          </fieldset>
        </>}
      </>}
      {step === 1 && <div className="grid sm:grid-cols-2 gap-3">
        <Field title="目标市场"><input className={field} value={market} maxLength={60} onChange={e => setMarket(e.target.value)} /></Field>
        <Field title="结算币种">
          <input className={field} value={currency} placeholder="CNY / USD / JPY" maxLength={3} list="packCurrency" onChange={e => setCurrency(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}/>
          <datalist id="packCurrency">{['CNY', 'USD', 'JPY', 'HKD', 'EUR', 'GBP'].map(code => <option key={code} value={code}/>)}</datalist>
        </Field>
      </div>}
      {step === 2 && <>
        <Field title="连接方式">
          <select className={field} value={connector} onChange={e => setMethod(e.target.value as Connector)}>
            {manifest?.connectors.map(c => <option key={c} value={c}>{methods[c]}</option>)}
          </select>
        </Field>
        {connector === 'csv'
          ? <CsvInput value={csv} onChange={setCsv} showMapping={false}/>
          : <Field title="首跑内容"><textarea className={field} rows={4} maxLength={12000} value={manual} onChange={e => setManual(e.target.value)} /></Field>}
        <p className="text-xs text-muted">请使用脱敏样例，不要填写密码、密钥或客户个人信息。</p>
      </>}
      {step === 3 && <>
        {connector === 'csv' ? <CsvInput value={csv} onChange={setCsv} showFile={false}/> :
          <pre className="bg-panel rounded-xl p-3 text-sm whitespace-pre-wrap break-words max-h-40 overflow-auto">{input}</pre>}
        {valid[3] && <p className="text-xs flex items-center gap-1.5 text-brand break-all"><Check size={15}/>校验通过 · {column} → input · {input.length} / 12000</p>}
      </>}
      {step === 4 && <>
        <Field title="工作流模板">
          <select className={field} value={workflow?.id} onChange={e => setWorkflowId(e.target.value)}>
            {manifest?.workflows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
        <Field title="审批人">
          <select className={field} value={approver?.id || ''} onChange={e => setApproverId(e.target.value)}>
            {approvers.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        {!approver && <Alert>当前空间没有可选审批人，请先添加有审批权限的成员。</Alert>}
      </>}
      {step === 5 && <>
        <div className="text-sm space-y-1 break-all">
          <p className="font-medium">{pack?.name} · {grant?.version}</p>
          <p className="text-muted">{space?.name || spaceName} · {market} / {currency}</p>
          <p>{workflow?.name} → {approver?.name}</p>
          {connector === 'csv' && <p>CSV 输入列「{column}」 · 数据行 {csv?.row}</p>}
        </div>
        {connector === 'csv' && isSkuHeader(column) && <Alert>本次任务仅包含商品编号。如需商品正文，请返回映射校验步骤重新选列。</Alert>}
        {connector === 'csv' && isWorkOrderHeader(column) && <Alert>本次任务仅包含工单编号。如需施工内容，请返回映射校验步骤重新选列。</Alert>}
        <pre className="p-3 text-sm bg-panel rounded-xl whitespace-pre-wrap break-words max-h-44 overflow-auto">{workflow?.template.replaceAll('{input}', () => input)}</pre>
        <p className="flex items-start gap-2 text-xs text-muted leading-5"><ShieldCheck size={16} className="text-brand shrink-0"/>样例首跑仅生成待审批任务，不扣积分，不向外部系统发送数据。</p>
        {installed && <p className="text-xs text-brand">实例已创建，首跑任务尚未确认。</p>}
      </>}
      {error && <Alert>{error}</Alert>}
    </div>
  </Dialog>;
}
