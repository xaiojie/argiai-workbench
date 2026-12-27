import { useEffect, useRef, useState } from 'react';
import { Boxes, ChevronRight, FileJson, KeyRound, Plus, RefreshCw, Search } from 'lucide-react';
import { adminApi, type IndustryPack, type PackCatalog, type PackGrant, type PackManifest, type PackVersion } from '../lib/adminApi';
import { useI18n } from '../lib/i18n';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader } from './UiKit';

const button = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border cursor-pointer transition disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' bg-brand text-white dark:bg-violet-600 border-transparent hover:opacity-90';
const secondary = button + ' border-line bg-surface text-ink hover:bg-subtle';
const danger = button + ' border-red-500/25 text-red-700 dark:text-red-300 hover:bg-red-500/10';
const input = 'block w-full min-w-0 mt-1.5 px-3 py-2.5 text-xs border border-line bg-panel rounded-xl text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-60';
const link = 'text-brand text-xs font-medium hover:underline cursor-pointer disabled:opacity-50';
const note = 'text-xs text-muted leading-relaxed';
const starter: PackManifest = {
  menus: ['业务概览', '工作流'],
  roles: ['运营专员'],
  knowledge_scopes: ['instance'],
  connectors: ['manual', 'csv'],
  workflows: [
    { id: 'review', name: '资料预览', action: 'preview', template: '待核对资料\n{input}' },
    { id: 'handoff', name: '人工交接', action: 'manual_handoff', template: '交接草稿\n{input}' },
  ],
};

type Dialog =
  | { mode: 'create' }
  | { mode: 'version'; pack: IndustryPack; source: PackVersion }
  | { mode: 'inspect'; source: PackVersion }
  | { mode: 'publish'; pack: IndustryPack; version: string; listed: boolean }
  | { mode: 'grant'; pack: IndustryPack; tenant?: string; version?: string }
  | { mode: 'revoke'; pack: IndustryPack; grant: PackGrant };

type Save = (action: () => Promise<unknown>, success: string, selectSlug?: string) => Promise<void>;

function PackEditor({ dialog, save, onCancel }: { dialog: Extract<Dialog, { mode: 'create' | 'version' }>; save: Save; onCancel: () => void }) {
  const { t } = useI18n();
  const [manifest, setManifest] = useState(() => JSON.stringify(dialog.mode === 'create' ? starter : dialog.source.manifest, null, 2));
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState(dialog.mode === 'create' ? '1.0.0' : '');
  let parsed: PackManifest | null = null;
  try {
    const data = JSON.parse(manifest);
    if (data && typeof data === 'object' && !Array.isArray(data)) parsed = data;
  } catch {
    // Keep the draft editable. The API validates the complete manifest and workflow contract.
  }
  const duplicate = dialog.mode === 'version' && dialog.pack.versions.some((v) => v.version === version.trim());
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (!parsed || duplicate) return;
      const body = { version: version.trim(), manifest: parsed };
      if (dialog.mode === 'create') {
        void save(() => adminApi.createPack({ slug, name: name.trim(), description: description.trim(), ...body }), t('已创建行业包，请选择版本上架。'), slug);
      } else {
        void save(() => adminApi.addPackVersion(dialog.pack.id, body), t('已新增版本，默认版本保持不变。'));
      }
    }}>
      {dialog.mode === 'create' ? (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            <label>行业包名称<input className={input} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>行业包标识<input className={input} required placeholder="retail-tools" pattern="[a-z][a-z0-9\-]{0,62}" title="以小写字母开头，可用小写字母、数字和连字符。" value={slug} onChange={(e) => setSlug(e.target.value)} /></label>
          </div>
          <label className="block">简介<input className={input} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        </>
      ) : <p className={note}>从已有版本复制清单，保存后无法覆盖。<code className="ml-2">{dialog.source.version}</code></p>}
      <label className="block">版本号<input className={input} required placeholder="1.1.0" maxLength={48} value={version} onChange={(e) => setVersion(e.target.value)} /></label>
      {duplicate && <p className="text-red-600 dark:text-red-300">此版本号已存在。</p>}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="pack-manifest">Pack Manifest · JSON</label>
          <button type="button" className={link} disabled={!parsed} onClick={() => setManifest(JSON.stringify(parsed, null, 2))}>格式化</button>
        </div>
        <textarea id="pack-manifest" spellCheck={false} className={input + ' h-60 font-mono leading-5 resize-y'} value={manifest} onChange={(e) => setManifest(e.target.value)} />
        {!parsed && <p className="mt-1 text-red-600 dark:text-red-300">请输入有效的 JSON 对象。</p>}
        <p className={note + ' mt-2'}>{'每个模板须包含 {input}。预览和人工交接都需要审批，系统不会自动对外发布。'}</p>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2">
        <button type="button" className={secondary} onClick={onCancel}>取消</button>
        <button className={primary} disabled={!parsed || duplicate || !version.trim() || (dialog.mode === 'create' && !name.trim())}>
          {dialog.mode === 'create' ? '新建行业包' : '新增版本'}
        </button>
      </div>
    </form>
  );
}

function GrantEditor({ dialog, catalog, save, onCancel }: {
  dialog: Extract<Dialog, { mode: 'grant' }>; catalog: PackCatalog; save: Save; onCancel: () => void;
}) {
  const { pack } = dialog;
  const tenants = catalog.tenants.filter((v) => v.status === 'active');
  const [tenant, setTenant] = useState(dialog.tenant || (tenants.length === 1 ? tenants[0].id : ''));
  const current = catalog.entitlements.find((g) => g.pack_id === pack.id && g.tenant_id === tenant && g.status === 'active');
  return (
    <div className="space-y-4">
      <label className="block">所属租户
        <select className={input} value={tenant} disabled={!!dialog.tenant} onChange={(e) => setTenant(e.target.value)}>
          <option value="">选择租户</option>
          {tenants.map((item) => <option key={item.id} value={item.id} data-no-i18n="true">{item.name} ({item.id})</option>)}
        </select>
      </label>
      {tenant ? (
        <GrantFields key={tenant} tenant={tenant} current={current} pack={pack} initialVersion={dialog.version} save={save} onCancel={onCancel} />
      ) : (
        <div className="flex justify-end">
          <button type="button" className={secondary} onClick={onCancel}>取消</button>
        </div>
      )}
    </div>
  );
}

function GrantFields({ tenant, current, pack, initialVersion, save, onCancel }: {
  tenant: string; current?: PackGrant; pack: IndustryPack; initialVersion?: string; save: Save; onCancel: () => void;
}) {
  const { t } = useI18n();
  const [version, setVersion] = useState(initialVersion || current?.version || pack.active_version);
  const [kind, setKind] = useState<PackGrant['kind']>(current?.kind || 'trial');
  const [keep, setKeep] = useState(!!current);
  const [days, setDays] = useState(kind === 'trial' ? '14' : '365');
  const preserve = keep && kind === current?.kind;
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const body = { tenant_id: tenant, pack_id: pack.id, kind, version };
      void save(() => adminApi.grantPack(preserve ? { ...body, preserve_expiry: true } : { ...body, days: Number(days) }), t('租户授权已更新'));
    }}>
      {current && (
        <div className="rounded-xl p-3 bg-panel space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span>当前授权</span>
            <Badge tone="green">{current.kind === 'trial' ? '试用' : '正式授权'}</Badge>
            <code>{current.version}</code>
            <span>{current.expires_at ? formatTime(current.expires_at) : '长期有效'}</span>
          </div>
          <p className={note}>调整授权后，已有实例将同步版本，待审批任务将失效。</p>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <label>版本号
          <select required className={input} value={version} onChange={(e) => setVersion(e.target.value)}>
            {pack.versions.map((v) => <option key={v.version} value={v.version}>{v.version}{v.version === pack.active_version ? ' · ' + t('默认') : ''}</option>)}
          </select>
        </label>
        <label>授权类型
          <select className={input} value={kind} onChange={(e) => {
            const next = e.target.value as PackGrant['kind'];
            setKind(next);
            setDays(next === 'trial' ? '14' : '365');
            setKeep(next === current?.kind);
          }}>
            <option value="trial">试用</option>
            <option value="contract">正式授权</option>
          </select>
        </label>
      </div>
      {current && current.kind === kind && (
        <label className="flex gap-2 items-center"><input type="checkbox" className="accent-brand" checked={keep} onChange={(e) => setKeep(e.target.checked)} />保留原到期时间</label>
      )}
      {!preserve && (
        <label className="block">
          {kind === 'trial' ? '试用天数（1–90）' : '合同天数（0 为长期有效）'}
          <input required className={input} type="number" step={1} min={kind === 'trial' ? 1 : 0} max={kind === 'trial' ? 90 : 36500} value={days} onChange={(e) => setDays(e.target.value)} />
          {current && <span className="block text-amber-700 dark:text-amber-300 mt-1.5">有效期从本次授权起重新计算。</span>}
        </label>
      )}
      <p className={note}>选择其他版本可为单个租户灰度发布或回滚，不影响其他租户。</p>
      <div className="flex items-center justify-end gap-2 pt-2">
        <button type="button" className={secondary} onClick={onCancel}>取消</button>
        <button className={primary} disabled={!version || (preserve && current?.version === version)}>
          {current ? '更新授权' : '发放授权'}
        </button>
      </div>
    </form>
  );
}

const titles = {
  create: '新建行业包', version: '新增版本', inspect: '查看清单',
  publish: '确认更新目录', grant: '租户授权', revoke: '撤销授权',
};

function PackDialog({ dialog, catalog, close, onSaved }: {
  dialog: Dialog; catalog: PackCatalog; close: () => void; onSaved: (message: string, slug?: string) => void;
}) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save: Save = async (action, message, slug) => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await action();
      onSaved(message, slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('操作失败，请稍后重试。'));
      setSaving(false);
    }
  };
  return (
    <Modal open title={titles[dialog.mode]} subtitle={'pack' in dialog ? dialog.pack.name : undefined}
      wide={dialog.mode === 'inspect' || dialog.mode === 'create' || dialog.mode === 'version'}
      onClose={() => { if (!saving) close(); }}>
      <fieldset disabled={saving} className="min-w-0 text-xs text-ink disabled:opacity-60">
        {(dialog.mode === 'create' || dialog.mode === 'version') && <PackEditor dialog={dialog} save={save} onCancel={close} />}
        {dialog.mode === 'inspect' && (
          <>
            <code>{dialog.source.version}</code>
            <pre className="p-3 mt-2 bg-panel rounded-xl leading-5 whitespace-pre-wrap break-words">{JSON.stringify(dialog.source.manifest, null, 2)}</pre>
            <div className="flex justify-end mt-3">
              <button type="button" className={secondary} onClick={close}>关闭</button>
            </div>
          </>
        )}
        {dialog.mode === 'grant' && <GrantEditor dialog={dialog} catalog={catalog} save={save} onCancel={close} />}
        {dialog.mode === 'publish' && (
          <div className="space-y-4">
            <div className="flex gap-3 items-center">
              <Badge tone={dialog.listed ? 'green' : 'amber'}>{dialog.listed ? '设为默认并上架' : '下架'}</Badge>
              <code>{dialog.version}</code>
            </div>
            <p className={note}>
              {dialog.listed
                ? '此版本将成为新授权的默认版本，已授权的租户继续使用原版本。'
                : '下架后暂停新增和调整授权，已有授权保持有效。'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" className={secondary} onClick={close}>取消</button>
              <button className={dialog.listed ? primary : danger} onClick={() => void save(
                () => adminApi.publishPack(dialog.pack.id, dialog.version, dialog.listed), t('目录已更新'),
              )}>确认</button>
            </div>
          </div>
        )}
        {dialog.mode === 'revoke' && (
          <div className="space-y-4">
            <div className="flex gap-3 items-center flex-wrap">
              <strong data-no-i18n="true">{catalog.tenants.find((v) => v.id === dialog.grant.tenant_id)?.name}</strong>
              <code>{dialog.grant.tenant_id}</code>
              <code>{dialog.grant.version}</code>
            </div>
            <p className={note}>撤销后，该租户将无法继续使用此行业包。请确认目标租户。</p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" className={secondary} onClick={close}>取消</button>
              <button className={danger} onClick={() => void save(() => adminApi.revokePack(dialog.grant.id), t('授权已撤销'))}>撤销授权</button>
            </div>
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="mt-3 text-xs break-words text-red-700 dark:text-red-300">{error}</p>}
      {saving && <div role="status" className={note + ' mt-2'}>保存中…</div>}
    </Modal>
  );
}

function PackDetails({ pack, catalog, global, open }: {
  pack: IndustryPack; catalog: PackCatalog; global: boolean; open: (dialog: Dialog) => void;
}) {
  const grants = catalog.entitlements.filter((g) => g.pack_id === pack.id);
  const tenants = new Map(catalog.tenants.map((tenant) => [tenant.id, tenant]));
  const canGrant = pack.listed && catalog.tenants.some((tenant) => tenant.status === 'active');
  const base = pack.versions.find((v) => v.version === pack.active_version) || pack.versions[0];
  return (
    <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
      <Card right={
        global && base && (
          <div className="flex flex-wrap items-center gap-2">
            <button className={secondary} onClick={() => open({ mode: 'version', pack, source: base })}>
              <Plus size={14} />新增版本
            </button>
            <button className={pack.listed ? danger : primary} onClick={() => open({ mode: 'publish', pack, version: base.version, listed: !pack.listed })}>
              {pack.listed ? '下架' : '上架'}
            </button>
          </div>
        )
      } title={pack.name} subtitle={pack.slug}>
        {pack.description && <p data-no-i18n="true" className={note + ' break-words mb-4'}>{pack.description}</p>}
        <h3 className="text-xs font-semibold mb-3">版本管理</h3>
        <div className="border border-line rounded-xl divide-y divide-line">
          {pack.versions.map((v) => (
            <div key={v.version} className="flex justify-between items-center gap-3 p-3 flex-wrap">
              <div className="flex flex-wrap items-center gap-2">
                <code className="font-medium break-all">{v.version}</code>
                {v.version === pack.active_version && <Badge tone="brand">默认</Badge>}
                <span className={note}><span>工作流</span> · {v.manifest.workflows.length}</span>
              </div>
              <div className="flex gap-3 items-center flex-wrap">
                <button className={link + ' inline-flex gap-1 items-center'} onClick={() => open({ mode: 'inspect', source: v })}>
                  <FileJson size={14} />查看清单
                </button>
                {canGrant && (
                  <button className={link} onClick={() => open({ mode: 'grant', pack, version: v.version })}>灰度 / 回滚</button>
                )}
                {global && v.version !== pack.active_version && (
                  <button className={link} onClick={() => open({ mode: 'publish', pack, version: v.version, listed: true })}>
                    {pack.listed ? '设为默认' : '设为默认并上架'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className={note + ' mt-3'}>默认版本仅用于新授权。灰度发布和回滚按租户进行。</p>
      </Card>
      <Card title="租户授权" right={
        <button className={primary} disabled={!canGrant} onClick={() => open({ mode: 'grant', pack })}>
          <KeyRound size={14} />发放授权
        </button>
      }>
        {!pack.listed && <p className={note + ' mb-3'}>请先在全平台视角上架，再发放授权。</p>}
        {pack.listed && !canGrant && <p className={note + ' mb-3'}>当前没有可授权的活跃租户。</p>}
        {!grants.length ? <EmptyState text="暂无授权记录" /> : (
          <div className="sm:overflow-x-auto">
            <table className="w-full text-xs text-left sm:whitespace-nowrap max-sm:block">
              <thead className="text-muted bg-panel max-sm:sr-only">
                <tr>{['所属租户', '授权类型', '版本号', '到期时间', '状态', '操作'].map((title) => <th className="p-2.5 font-medium" key={title}>{title}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line max-sm:block">
                {grants.map((grant) => (
                  <tr key={grant.id} className="max-sm:grid max-sm:grid-cols-2 max-sm:py-2">
                    <td className="sm:p-2.5 max-sm:py-1" data-no-i18n="true">
                      <div className="font-semibold max-w-48 truncate" title={tenants.get(grant.tenant_id)?.name}>{tenants.get(grant.tenant_id)?.name}</div>
                      <code className="text-muted text-[11px]">{grant.tenant_id}</code>
                    </td>
                    <td className="sm:p-2.5 max-sm:py-1">{grant.kind === 'trial' ? '试用' : '正式授权'}</td>
                    <td className="sm:p-2.5 max-sm:py-1 max-sm:text-right"><code>{grant.version}</code></td>
                    <td className="sm:p-2.5 max-sm:col-span-2 max-sm:py-1">
                      <span className="text-muted mr-2 sm:hidden">到期时间</span>{grant.expires_at ? formatTime(grant.expires_at) : '长期有效'}
                    </td>
                    <td className="sm:p-2.5 max-sm:row-start-1 max-sm:col-start-2 max-sm:text-right max-sm:py-1">
                      {grant.status === 'active' ? <Badge tone="green">已生效</Badge>
                        : grant.status === 'expired' ? <Badge tone="amber">已过期</Badge> : <Badge>已撤销</Badge>}
                    </td>
                    <td className="sm:p-2.5 max-sm:col-span-2 max-sm:pt-2 space-x-3">
                      {pack.listed && tenants.get(grant.tenant_id)?.status === 'active' && <button className={link} onClick={() => open({ mode: 'grant', pack, tenant: grant.tenant_id })}>
                        {grant.status === 'active' ? '调整授权' : '重新授权'}
                      </button>}
                      {grant.status === 'active' && (
                        <button className="text-red-700 dark:text-red-300 hover:underline cursor-pointer" onClick={() => open({ mode: 'revoke', pack, grant })}>撤销授权</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function PacksSection({ scopeTenant, onToast }: { scopeTenant: string; onToast: (msg: string, ok?: boolean) => void }) {
  const [catalog, setCatalog] = useState<PackCatalog>();
  const [selectedSlug, setSelectedSlug] = useState('');
  const [filter, setFilter] = useState('');
  const [dialog, setDialog] = useState<Dialog>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const global = scopeTenant === '*';

  const refresh = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.packCatalog();
      if (id === requestId.current) setCatalog(res);
    } catch (err) {
      if (id === requestId.current) {
        setCatalog(undefined);
        setError(err instanceof Error ? err.message : '加载行业包失败');
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    return () => { requestId.current++; };
  }, []);

  const query = filter.trim().toLowerCase();
  const packs = catalog?.packs.filter((p) => (p.name + ' ' + p.slug).toLowerCase().includes(query)) || [];
  const selected = packs.find((p) => p.slug === selectedSlug) || packs[0];

  return (
    <section className="text-xs">
      <SectionHeader title="行业包与授权"
        subtitle={global ? '维护版本清单，按租户发放试用和正式授权。' : '当前仅显示所选租户的授权。请切换到全平台视角管理版本。'}
        actions={
          <>
            <button className={secondary} disabled={loading} onClick={() => void refresh()}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />刷新
            </button>
            {global && <button className={primary} disabled={loading || !!error} onClick={() => setDialog({ mode: 'create' })}>
              <Plus size={15} />新建行业包
            </button>}
          </>
        }
      />
      {error && <p role="alert" className="text-red-700 dark:text-red-300 break-words">{error}</p>}
      {loading && <p role="status" className={note}>加载中…</p>}
      {!loading && catalog && (
        <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)] gap-4 items-start">
          <Card title="行业包目录" right={<Badge>{catalog.packs.length}</Badge>} className="min-w-0">
            <div className="relative mb-3">
              <Search size={15} className="absolute top-2.5 left-3 text-muted" />
              <input type="search" placeholder="搜索名称或标识" aria-label="搜索名称或标识" className={input + ' pl-9 mt-0'} value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            {!packs.length && <EmptyState text={catalog.packs.length ? '没有匹配的行业包' : '暂无数据'} />}
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 max-h-72 xl:max-h-[60vh] overflow-y-auto">
              {packs.map((pack) => (
                <button key={pack.id} aria-pressed={selected.id === pack.id} onClick={() => setSelectedSlug(pack.slug)}
                  className={`min-w-0 flex gap-2 p-3 border rounded-xl text-left cursor-pointer transition hover:border-brand/50 ${selected.id === pack.id ? 'bg-brand-soft border-brand/40' : 'border-line'}`}>
                  <Boxes size={16} className="shrink-0 mt-0.5 text-brand" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate" data-no-i18n="true">{pack.name}</div>
                    <div className="flex gap-2 flex-wrap mt-2 items-center">
                      <Badge tone={pack.listed ? 'green' : 'default'}>{pack.listed ? '已上架' : '已下架'}</Badge>
                      <code className="text-muted break-all">{pack.active_version}</code>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-muted self-center shrink-0" />
                </button>
              ))}
            </div>
          </Card>
          {selected && <PackDetails pack={selected} catalog={catalog} global={global} open={setDialog} />}
        </div>
      )}
      {dialog && catalog && (
        <PackDialog dialog={dialog} catalog={catalog} close={() => setDialog(undefined)} onSaved={(message, slug) => {
          setDialog(undefined);
          if (slug) { setFilter(''); setSelectedSlug(slug); }
          onToast(message);
          void refresh();
        }} />
      )}
    </section>
  );
}
