import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bot, FileCheck2, Rocket, ShieldCheck, Sparkles } from 'lucide-react';
import { IndustryHeader, isSample } from './IndustryHeader';
import { IndustryToolbar } from './IndustryLayout';
import { packs, type Catalog, type Instance } from './api';
import { PackWizard } from './PackWizard';
import { PackBoard } from './PackBoard';
import { PackDemoView } from './PackDemoView';
import { Alert, access, errorMessage, secondary } from './ui';

export function PackWorkspace({ userId, tenantId, canRead, canUseKnowledge, canRun, canApprove, sidebar, children }: {
  userId: string; tenantId: string; canRead: boolean; canUseKnowledge: boolean; canRun: boolean; canApprove: boolean;
  sidebar: ReactNode; children: ReactNode;
}) {
  const [initial] = useState(() => new URLSearchParams(window.location.search));
  const [instanceId, setInstanceId] = useState(initial.get('pack_instance') || '');
  const [demoSlug, setDemoSlug] = useState(instanceId ? '' : initial.get('pack_demo') || '');
  const [spaceId, setSpaceId] = useState('');
  const [catalog, setCatalog] = useState<Catalog>();
  const [instance, setInstance] = useState<Instance>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [taskId, setTaskId] = useState(initial.get('pack_task') || '');
  const [wizard, setWizard] = useState<{ slug: string; open: boolean }>();
  const [catalogOpen, setCatalogOpen] = useState(initial.has('pack_slug') && !instanceId && !demoSlug);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const generation = useRef(0);
  const [menu, setMenu] = useState<HTMLDivElement|null>(null);
  const [search, setSearch] = useState<HTMLDivElement|null>(null);
  const [visit, setVisit] = useState(0);
  const boardHistory = useRef(new Map<string, {view: string; status: string}>());
  const demoHistory = useRef(new Map<string, {tab: string; scope: string; selected: string}>());
  const guard = useRef<(() => boolean) | null>(null);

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
    const onOpenPackEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mode?: 'demo' | 'catalog' | 'instance'; slug?: string; instanceId?: string; taskId?: string; revision?: number }>).detail || {};
      if (detail.mode === 'demo') {
        openDemo(detail.slug || 'ai-hardware', detail.taskId, detail.revision);
      } else if (detail.mode === 'instance' && detail.instanceId) {
        change(detail.instanceId, '', false, detail.taskId);
      } else {
        change('', '', true);
      }
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('argiai:open-pack', onOpenPackEvent);
    const timer = instanceId ? window.setInterval(onFocus, 30000) : undefined;
    return () => {
      generation.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('argiai:open-pack', onOpenPackEvent);
    };
  }, [load]);

  const currentSpace = spaceId || catalog?.workspaces.find(s => s.is_default)?.id || catalog?.workspaces[0]?.id || '';
  const instances = catalog?.instances.filter(i => i.workspace_id === currentSpace) || [];
  const scoped = !!instanceId || !!demoSlug || catalogOpen;
  const canInstall = catalog?.can_manage && canRun;
  const grant = catalog?.entitlements.find(g => g.id === instance?.entitlement_id);

  const openDemo = (slug = 'ai-hardware', task?: string, revision?: number) => {
    if (!isSample(slug)) { setError('该方案暂无可运行样例'); return; }
    if (guard.current && !guard.current()) return;
    generation.current++;
    setVisit(n => n + 1);
    setActionNotice('');
    setInstance(undefined);
    setInstanceId('');
    setCatalogOpen(false);
    setWizard(undefined);
    setRefresh(n => n + 1);
    setDemoSlug(slug);
    const url = new URL(window.location.href);
    url.searchParams.delete('pack_slug');
    url.searchParams.delete('deliverable');
    url.searchParams.delete('revision');
    url.searchParams.delete('pack_task');
    url.searchParams.delete('pack_instance');
    if (task) url.searchParams.set('deliverable', task);
    if (revision) url.searchParams.set('revision', String(revision));
    url.searchParams.set('pack_demo', slug);
    window.history.replaceState({}, '', url);
  };

  const change = (id: string, space = '', showCatalog = false, focus = '') => {
    if (guard.current && !guard.current()) return;
    generation.current++;
    setVisit(n => n + 1);
    setActionNotice('');
    setInstance(undefined);
    setDemoSlug('');
    setTaskId(focus);
    setInstanceId(id);
    setSpaceId(space);
    setCatalogOpen(showCatalog);
    setWizard(undefined);
    setRefresh(n => n + 1);
    const url = new URL(window.location.href);
    url.searchParams.delete('pack_slug');
    url.searchParams.delete('deliverable');
    url.searchParams.delete('revision');
    url.searchParams.delete('pack_task');
    url.searchParams.delete('pack_demo');
    if (focus) url.searchParams.set('pack_task', focus);
    if (showCatalog) url.searchParams.set('pack_slug', '');
    if (id) url.searchParams.set('pack_instance', id);
    else url.searchParams.delete('pack_instance');
    window.history.replaceState({}, '', url);
  };

  const openWizard = (slug = '') => {
    if (!catalog?.entitlements.some(g => g.status === 'active' && (!slug || g.pack_id === slug))) {
      change('', currentSpace, true);
      return;
    }
    setWizard({ slug: slug || wizard?.slug || '', open: true });
  };
  const slug = initial.get('pack_slug');
  const fromCommunity = useRef(!!slug && !instanceId && !demoSlug);
  useEffect(() => {
    if (!catalog || !fromCommunity.current) return;
    fromCommunity.current = false;
    const item = catalog.packs.find(p => p.slug === slug);
    if (!item) return;
    const matches = catalog.instances.filter(i => i.pack_id === item.id && i.status === 'active');
    if (matches.length === 1) {
      change(matches[0].id, matches[0].workspace_id);
    } else if (matches.length > 1) {
      setActionNotice('已安装多个实例，请选择要进入的工作空间和实例。');
    } else if (canInstall && catalog.entitlements.some(g => g.pack_id === item.id && g.status === 'active')) {
      setWizard({ slug: item.slug, open: true });
    }
  }, [catalog, canInstall, slug]);

  if (!canRead) return <>{sidebar}<div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">{children}</div></>;

  const settings = () => change('', currentSpace, true);
  const historyKey = JSON.stringify([currentSpace, demoSlug]);

  return <>
    {!scoped && sidebar}
    <div className={'flex-1 flex flex-col min-w-0 h-full overflow-hidden ' + (scoped ? 'industry-workspace' : '')}>
      <IndustryHeader catalog={catalog} currentSpace={currentSpace} demoSlug={demoSlug} instanceId={instanceId}
        catalogOpen={catalogOpen} change={change} openDemo={openDemo} loading={loading} onRefresh={() => setRefresh(n => n + 1)}
        setMenu={setMenu} setSearch={setSearch} canInstall={!!canInstall} openWizard={() => openWizard(demoSlug || instance?.pack_id)}/>
      <IndustryToolbar.Provider value={{menu, search}}>
      {error && <div className="px-3 py-2"><Alert>{error}</Alert></div>}
      {actionNotice && (
        <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice('')} className="underline cursor-pointer">关闭</button>
        </div>
      )}
      {!scoped ? children : demoSlug ? (
        <PackDemoView key={JSON.stringify([demoSlug, visit])} slug={demoSlug} onOpenFormalSetup={settings}
          history={demoHistory.current.get(historyKey)} remember={state => demoHistory.current.set(historyKey, state)}
          guard={guard} refresh={refresh}/>
      ) : catalogOpen && catalog ? (
        <main className="overflow-y-auto flex-1 p-5 sm:p-8 bg-panel">
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold text-ink">行业包大厅</h1>
                <p className="text-xs sm:text-sm text-muted">
                  体验样例和授权实例的数据彼此独立。授权实例支持手动输入、CSV 单元格导入与审批交付。
                </p>
              </div>
            </div>

            {slug && !catalog.packs.some(p => p.slug === slug) && <Alert>当前账号无法访问此行业包</Alert>}
            {catalog.packs.length === 0 && <p className="text-sm text-muted">暂无行业包</p>}

            {catalog.packs.map(p => {
              const g = catalog.entitlements.find(item => item.pack_id === p.id);
              const installed = instances.find(i => i.pack_id === p.id);
              const isEcom = p.slug === 'ai-hardware';
              const sample = isSample(p.slug);
              return (
                <article key={p.id} className="p-5 sm:p-6 border border-line bg-surface rounded-2xl space-y-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-soft text-brand">标杆行业包</span>
                        <span className="text-xs text-muted">
                          {g ? `${g.kind === 'trial' ? '试用' : '正式授权'} · ${access[g.status]} · v${g.version}` : sample ? '免费样例模板' : '尚未授权'}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-ink">{isEcom ? '跨境电商行业包（AI 硬件出海）' : p.name}</h2>
                      <p className="text-xs sm:text-sm text-muted max-w-2xl">
                        {isEcom
                          ? '使用样例订单查看经营预警、生成三版分镜脚本和经营晨报，再推送至 IM 审批。可选的实时模型建议按所用通道计费。'
                          : p.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sample && <button
                        type="button"
                        onClick={() => openDemo(p.slug)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand to-purple-600 text-white text-xs font-semibold hover:opacity-95 cursor-pointer shadow-sm"
                      >
                        <Rocket size={14} /> 一键进入体验 Demo（免配置）
                      </button>}
                      {installed ? (
                        <button className={secondary + ' text-xs'} onClick={() => change(installed.id, currentSpace)}>进入已安装实例</button>
                      ) : g?.status === 'active' && canInstall ? (
                        <button className={secondary + ' text-xs'} onClick={() => openWizard(p.slug)}>正式配置向导</button>
                      ) : !g && canInstall ? (
                        <button
                          className={secondary + ' text-xs'}
                          disabled={actionBusy === p.id}
                          onClick={async () => {
                            setActionBusy(p.id);
                            setError('');
                            try {
                              await packs.selfTrial(p.id, p.active_version, 14);
                              await load(false);
                              setActionNotice(`已为当前空间开通「${p.name}」14 天试用，可进入配置向导。`);
                              setWizard({ slug: p.slug, open: true });
                            } catch (e) {
                              setError(errorMessage(e));
                            } finally {
                              setActionBusy('');
                            }
                          }}
                        >
                          {actionBusy === p.id ? '正在开通…' : '开通 14 天试用'}
                        </button>
                      ) : !g ? (
                        <button
                          className={secondary + ' text-xs'}
                          disabled={actionBusy === p.id}
                          onClick={async () => {
                            setActionBusy(p.id);
                            try {
                              setError('');
                              setActionNotice('');
                              const result = await packs.requestAccess(p.id);
                              if (result.notified < 1) {
                                setError('申请未送达。当前空间没有可接收通知的管理员，请联系平台支持。');
                              } else {
                                setActionNotice(`「${p.name}」开通申请已通知 ${result.notified} 位管理员，请等待处理。`);
                              }
                            } catch (e) {
                              setError(errorMessage(e));
                            } finally {
                              setActionBusy('');
                            }
                          }}
                        >
                          {actionBusy === p.id ? '正在发送…' : '申请正式授权'}
                        </button>
                      ) : <span className="text-xs text-muted">{g.status === 'active' ? '已授权，请联系管理员安装实例或分配工作空间。' : '授权已失效，请联系管理员续期。'}</span>}
                    </div>
                  </div>

                  {/* 一眼看懂：包含哪些数字员工、跑什么流程、怎么防出错 */}
                  {isEcom && <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-panel border border-line/80 space-y-1">
                      <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <Bot size={14} className="text-brand" /> 样例中的四个业务角色
                      </div>
                      <p className="text-xs text-muted">经营分析师、增长策划官、短视频分镜导演、合规与审批官。</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-panel border border-line/80 space-y-1">
                      <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <Sparkles size={14} className="text-amber-500" /> 电商体验流程
                      </div>
                      <p className="text-xs text-muted">补货申请、销量下跌归因诊断、SKU 卖点 + 3 版短视频分镜脚本、每日全渠道毛利与缺货停投晨报。</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-panel border border-line/80 space-y-1">
                      <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-emerald-600" /> 事实卡红线 + IM 哈希锁审批
                      </div>
                      <p className="text-xs text-muted">禁止编造无证据参数，改稿自动作废旧审批，支持一键推到 Argi IM 群聊手机拍板。</p>
                    </div>
                  </div>}
                  {catalog.instances.filter(i => i.pack_id === p.id && i.id !== installed?.id).map(i =>
                    <button key={i.id} type="button" className={secondary + ' text-xs mr-2'} onClick={() => change(i.id, i.workspace_id)}>
                      {catalog.workspaces.find(w => w.id === i.workspace_id)?.name} · {i.name} · {access[i.status]}
                    </button>)}

                  {installed && (
                    <div className="pt-2 border-t border-line flex items-center justify-between text-xs text-muted">
                      <span className="flex items-center gap-1.5"><FileCheck2 size={14} className="text-brand" /> 当前空间已绑定实例：{installed.name}（{installed.market} / {installed.currency}）</span>
                      <button type="button" onClick={() => change(installed.id, currentSpace)} className="text-brand font-medium hover:underline cursor-pointer">
                        打开实例 →
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </main>
      ) : instance && catalog ? (
        <PackBoard history={boardHistory.current} key={JSON.stringify([instance.id, instance.version, instance.status, grant?.grant_id])}
          instance={instance} catalog={catalog} canRun={canRun} canApprove={canApprove} canUseKnowledge={canUseKnowledge} initialTask={taskId} refresh={refresh} onSettings={settings} />
      ) : (
        loading && <div className="p-6 text-sm text-muted">正在加载行业包…</div>
      )}
      </IndustryToolbar.Provider>
    </div>
    {wizard && catalog && canInstall && <PackWizard key={JSON.stringify([wizard.slug, catalog.entitlements.map(g => g.grant_id)])} catalog={catalog} userId={userId}
      workspace={currentSpace} slug={wizard.slug} open={wizard.open}
      onClose={() => setWizard({ ...wizard, open: false })} onFinish={(id, task) => change(id, '', false, task)}/>}
  </>;
}
