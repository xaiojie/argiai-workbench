import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Box, ChevronDown, Layers3, Plus, RefreshCw } from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { LangSwitcher } from '../../lib/i18n';
import { packs, type Catalog, type Instance } from './api';
import { PackWizard, sample } from './PackWizard';
import { PackBoard } from './PackBoard';
import { Alert, access, dateTime, errorMessage, primary, secondary } from './ui';

const label = 'relative min-w-0 flex items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-subtle focus-within:ring-2 focus-within:ring-brand/50';
const select = 'appearance-none bg-none cursor-pointer rounded-lg text-sm font-medium bg-transparent outline-none min-w-0 max-w-full truncate pr-5';

export function PackWorkspace({ userId, tenantId, canRead, canUseKnowledge, canRun, canApprove, sidebar, children }: {
  userId: string; tenantId: string; canRead: boolean; canUseKnowledge: boolean; canRun: boolean; canApprove: boolean;
  sidebar: ReactNode; children: ReactNode;
}) {
  const [initial] = useState(() => new URLSearchParams(window.location.search));
  const [instanceId, setInstanceId] = useState(initial.get('pack_instance') || '');
  const [spaceId, setSpaceId] = useState('');
  const [catalog, setCatalog] = useState<Catalog>();
  const [instance, setInstance] = useState<Instance>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [taskId, setTaskId] = useState('');
  const [wizard, setWizard] = useState<{ slug: string; open: boolean }>();
  const [catalogOpen, setCatalogOpen] = useState(initial.has('pack_slug') && !instanceId);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const generation = useRef(0);

  const load = useCallback(async (switching = false) => {
    if (!userId || !canRead) return;
    const seq = ++generation.current;
    setLoading(true);
    try {
      const [data, context] = await Promise.all([
        packs.catalog(), instanceId && switching ? packs.context(instanceId) : undefined,
      ]);
      if (seq !== generation.current) return;
      const current = context?.instance || data.instances.find(i => i.id === instanceId);
      if (instanceId && (!current || current.id !== instanceId || (tenantId && current.tenant_id !== tenantId))) {
        throw new Error('当前账号无法访问此行业包');
      }
      setCatalog(data);
      setInstance(current);
      if (current) setSpaceId(current.workspace_id);
      setError('');
    } catch (e) {
      if (seq !== generation.current) return;
      setInstance(undefined);
      setCatalog(undefined);
      setWizard(undefined);
      setError(errorMessage(e));
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [userId, tenantId, instanceId, canRead, refresh]);

  useEffect(() => {
    void load(true);
    const onFocus = () => { if (!document.hidden) void load(); };
    window.addEventListener('focus', onFocus);
    const timer = instanceId ? window.setInterval(onFocus, 30000) : undefined;
    return () => {
      generation.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const currentSpace = spaceId || catalog?.workspaces.find(s => s.is_default)?.id || catalog?.workspaces[0]?.id || '';
  const instances = catalog?.instances.filter(i => i.workspace_id === currentSpace) || [];
  const scoped = !!instanceId || catalogOpen;
  const canInstall = catalog?.can_manage && canRun;
  const grant = catalog?.entitlements.find(g => g.id === instance?.entitlement_id);
  const change = (id: string, space = '', showCatalog = false, focus = '') => {
    generation.current++;
    setInstance(undefined);
    setTaskId(focus);
    setInstanceId(id);
    setSpaceId(space);
    setCatalogOpen(showCatalog);
    setWizard(undefined);
    setRefresh(n => n + 1);
    const url = new URL(window.location.href);
    url.searchParams.delete('pack_slug');
    if (id) url.searchParams.set('pack_instance', id);
    else url.searchParams.delete('pack_instance');
    window.history.replaceState({}, '', url);
  };

  const openWizard = (slug = '') => {
    if (!catalog?.entitlements.some(g => g.status === 'active')) {
      change('', currentSpace, true);
      return;
    }
    setWizard({ slug: slug || wizard?.slug || '', open: true });
  };
  const slug = initial.get('pack_slug');
  const fromCommunity = useRef(!!slug && !instanceId);
  useEffect(() => {
    if (!catalog || !fromCommunity.current) return;
    fromCommunity.current = false;
    const item = catalog.packs.find(p => p.slug === slug);
    if (item && canInstall && catalog.entitlements.some(g => g.pack_id === item.id && g.status === 'active')) {
      setWizard({ slug: item.slug, open: true });
    }
  }, [catalog, canInstall, slug]);

  if (!canRead) return <>{sidebar}<div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">{children}</div></>;

  return <>
    {!scoped && sidebar}
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
      <header className="flex items-center gap-0.5 sm:gap-2 min-h-12 px-2 md:px-4 bg-surface border-b border-line shrink-0">
        {scoped && <button type="button" onClick={() => change('')} aria-label="返回通用工作台" title="返回通用工作台"
          className="flex items-center gap-2 p-1.5 hover:bg-subtle rounded-lg cursor-pointer shrink-0">
          <ArrowLeft size={16}/><span className="hidden lg:flex"><BrandMark height={18}/></span>
        </button>}
        <label className={label + ' max-w-[36%]'}>
          <Layers3 size={15} className="hidden sm:block shrink-0 text-brand"/>
          <select aria-label="工作空间" className={select} style={{ WebkitAppearance: 'none', backgroundImage: 'none' }} value={currentSpace} disabled={!catalog}
            onChange={e => {
              const id = e.target.value;
              const matches = catalog?.instances.filter(i => i.workspace_id === id);
              const next = matches?.find(i => i.pack_id === instance?.pack_id) || matches?.find(i => i.status === 'active');
              change(next?.id || '', id, !next);
            }}>
            {!currentSpace && <option value="">工作空间</option>}
            {catalog?.workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <ChevronDown className="absolute right-1.5 pointer-events-none text-muted" size={14}/>
        </label>
        <span className="text-line">/</span>
        <label className={label + ' max-w-[40%]'}>
          <Box className="hidden sm:block text-muted shrink-0" size={15}/>
          <select aria-label="当前行业包" className={select} style={{ WebkitAppearance: 'none', backgroundImage: 'none' }} value={instanceId || (catalogOpen ? 'catalog' : '')}
            onChange={e => e.target.value === 'catalog' ? change('', currentSpace, true) : change(e.target.value, e.target.value ? currentSpace : '')}>
            <option value="">通用工作台</option>
            <option value="catalog">行业包目录</option>
            {instances.map(i => <option key={i.id} value={i.id}>{i.name}{i.status === 'active' ? '' : ' · ' + access[i.status]}</option>)}
          </select>
          <ChevronDown className="absolute right-1.5 pointer-events-none text-muted" size={14}/>
        </label>
        {grant && <span className="hidden lg:flex text-xs text-muted">{grant.kind === 'trial' ? '试用' : '正式'} · {grant.expires_at ? dateTime(grant.expires_at) : '长期有效'}</span>}
        <div className="ml-auto flex items-center gap-1 shrink-0">
          {scoped && <span className="hidden sm:block"><LangSwitcher variant="compact" /></span>}
          <button aria-label="刷新行业包" title="刷新行业包" className="p-2 hover:bg-subtle text-muted rounded-lg cursor-pointer"
            disabled={loading} onClick={() => setRefresh(n => n + 1)}><RefreshCw className={loading ? 'animate-spin' : ''} size={14}/></button>
          {canInstall && <button onClick={() => openWizard()} aria-label="开通行业包" title="开通行业包"
            className="inline-flex items-center gap-1.5 text-brand text-xs font-medium rounded-full bg-brand-soft hover:opacity-80 p-2 sm:px-3 cursor-pointer">
            <Plus size={14}/><span className="hidden sm:block">{wizard ? '继续开通' : '开通行业包'}</span>
          </button>}
        </div>
      </header>
      {error && <div className="px-3 py-2"><Alert>{error}</Alert></div>}
      {actionNotice && (
        <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice('')} className="underline cursor-pointer">关闭</button>
        </div>
      )}
      {!scoped ? children : catalogOpen && catalog ?
        <main className="overflow-y-auto flex-1 p-5 sm:p-8">
          <div className="mx-auto max-w-4xl space-y-4">
            <h1 className="text-xl font-semibold">行业包目录</h1>
            {slug && !catalog.packs.some(p => p.slug === slug) && <Alert>当前账号无法访问此行业包</Alert>}
            {catalog.packs.length === 0 && <p className="text-sm text-muted">暂无行业包</p>}
            {catalog.packs.map(p => {
              const g = catalog.entitlements.find(item => item.pack_id === p.id);
              const installed = instances.find(i => i.pack_id === p.id);
              const demo = p.versions.find(v => v.version === p.active_version)?.manifest;
              return <article key={p.id} className="p-5 border border-line rounded-2xl space-y-3">
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-sm text-muted">{p.description}</p>
                {p.listed && demo && <details className="text-sm space-y-3" open={p.slug === slug || undefined}>
                  <summary className="text-brand cursor-pointer">查看只读样例</summary>
                  <p className="text-xs text-muted">仅预览模板，不创建实例或任务。</p>
                  {demo.workflows.map(w => <div key={w.id} className="space-y-1.5">
                    <h3 className="font-medium break-words">{w.name}</h3>
                    <pre className="p-3 bg-panel rounded-xl whitespace-pre-wrap break-words max-h-48 overflow-auto">{w.template.replaceAll('{input}', () => sample)}</pre>
                  </div>)}
                </details>}
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="text-xs text-brand mr-auto">
                    {g ? `${access[g.status]} · ${g.version}` : (canInstall ? '本空间尚未开通，管理员可一键开启 14 天试用' : '本空间尚未开通，可发起申请通知管理员')}
                  </span>
                  {installed ? (
                    <button className={secondary} onClick={() => change(installed.id, currentSpace)}>进入行业包</button>
                  ) : g?.status === 'active' && canInstall ? (
                    <button className={primary} onClick={() => openWizard(p.slug)}>开通行业包</button>
                  ) : !g && canInstall ? (
                    <button
                      className={primary}
                      disabled={actionBusy === p.id}
                      onClick={async () => {
                        setActionBusy(p.id);
                        setError('');
                        try {
                          await packs.selfTrial(p.id, p.active_version, 14);
                          await load(false);
                          setActionNotice(`已为当前空间一键开通「${p.name}」14 天试用授权，可立即配置工作区实例。`);
                          setWizard({ slug: p.slug, open: true });
                        } catch (e) {
                          setError(errorMessage(e));
                        } finally {
                          setActionBusy('');
                        }
                      }}
                    >
                      {actionBusy === p.id ? '正在开通…' : '一键开通 14 天试用'}
                    </button>
                  ) : !g ? (
                    <button
                      className={secondary}
                      disabled={actionBusy === p.id}
                      onClick={async () => {
                        setActionBusy(p.id);
                        try {
                          await packs.requestAccess(p.id);
                          setActionNotice(`已向本空间管理员发送「${p.name}」开通申请通知。`);
                        } catch (e) {
                          setError(errorMessage(e));
                        } finally {
                          setActionBusy('');
                        }
                      }}
                    >
                      {actionBusy === p.id ? '正在发送…' : '申请管理员开通'}
                    </button>
                  ) : (
                    g?.status === 'active' && <span className="text-xs text-muted">请联系管理员创建实例</span>
                  )}
                </div>
              </article>;
            })}
          </div>
        </main> :
        instance && catalog ? <PackBoard key={JSON.stringify([instance.id, instance.version, instance.status, grant?.grant_id])}
          instance={instance} catalog={catalog} canRun={canRun} canApprove={canApprove} canUseKnowledge={canUseKnowledge} initialTask={taskId} refresh={refresh} /> :
          loading && <div className="p-6 text-sm text-muted">正在加载行业包…</div>}
    </div>
    {wizard && catalog && canInstall && <PackWizard key={JSON.stringify([wizard.slug, catalog.entitlements.map(g => g.grant_id)])} catalog={catalog} userId={userId}
      workspace={currentSpace} slug={wizard.slug} open={wizard.open}
      onClose={() => setWizard({ ...wizard, open: false })} onFinish={(id, task) => change(id, '', false, task)}/>}
  </>;
}
