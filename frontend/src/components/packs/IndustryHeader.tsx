import { Building2, ChevronDown, HardHat, RefreshCw, ShoppingBag } from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { LangSwitcher } from '../../lib/i18n';
import type { Catalog } from './api';
import { access } from './ui';

const industries = [
  { slug: 'ai-hardware', name: '电商经营', icon: ShoppingBag },
  { slug: 'engineering', name: '工程管理', icon: HardHat },
];
export const isSample = (slug: string) => industries.some((item) => item.slug === slug);

export function IndustryHeader({
  catalog,
  currentSpace,
  demoSlug,
  instanceId,
  catalogOpen,
  change,
  openDemo,
  onRefresh,
  loading,
  setMenu,
  setSearch,
  setImToggle,
  canInstall,
  openWizard,
}: {
  catalog?: Catalog;
  currentSpace: string;
  demoSlug: string;
  instanceId: string;
  catalogOpen: boolean;
  change: (id: string, space?: string, showCatalog?: boolean) => void;
  openDemo: (slug: string) => void;
  onRefresh: () => void;
  loading: boolean;
  setMenu: (el: HTMLDivElement | null) => void;
  setSearch: (el: HTMLDivElement | null) => void;
  setImToggle?: (el: HTMLDivElement | null) => void;
  canInstall: boolean;
  openWizard: () => void;
}) {
  const scoped = !!demoSlug || !!instanceId || catalogOpen;
  const instances = catalog?.instances.filter((i) => i.workspace_id === currentSpace) || [];
  const current = instances.find((i) => i.id === instanceId);
  const active = demoSlug || current?.pack_id;
  const installed = (slug: string) => instances.find((i) => i.pack_id === slug && i.status === 'active');
  const selectIndustry = (slug: string) => {
    const instance = !demoSlug && installed(slug);
    if (instance) change(instance.id, currentSpace);
    else openDemo(slug);
  };
  const switchSpace = (id: string) => {
    const matches = catalog?.instances.filter((i) => i.workspace_id === id && i.status === 'active');
    const next = matches?.find((i) => i.pack_id === active) || matches?.[0];
    change(next?.id || '', id, !next);
  };
  const value = demoSlug ? 'demo:' + demoSlug : instanceId || (catalogOpen ? 'catalog' : '');
  return (
    <header
      className={
        'relative flex items-center shrink-0 min-w-0 gap-1 sm:gap-3 xl:gap-4 px-2.5 sm:px-4 xl:px-5 bg-surface border-b border-line ' +
        (scoped ? 'h-13' : 'h-12')
      }
    >
      <div ref={setMenu} className="lg:hidden empty:hidden" />
      {scoped && (
        <button
          onClick={() => change('')}
          aria-label="返回通用工作台"
          title="返回通用工作台"
          className="flex items-center gap-1 shrink-0 cursor-pointer lg:pr-5 lg:border-r border-line"
        >
          <span className="hidden xl:inline-flex">
            <BrandMark height={30} />
          </span>
          <span className="xl:hidden flex">
            <BrandMark height={23} showWordmark={false} />
          </span>
        </button>
      )}
      <label className="relative hidden md:flex items-center gap-1.5 text-ink/80 hover:text-ink min-w-0 max-w-40 text-[13px] cursor-pointer rounded-md px-1.5 py-1 hover:bg-subtle/60 transition">
        <Building2 size={16} className="shrink-0" />
        <span className="truncate font-medium">
          {catalog?.workspaces.find((w) => w.id === currentSpace)?.name || '工作空间'}
        </span>
        <ChevronDown size={13} className="shrink-0 text-muted" />
        <select
          aria-label="工作空间"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          value={currentSpace}
          disabled={!catalog}
          onChange={(e) => switchSpace(e.target.value)}
        >
          {!currentSpace && <option value="">工作空间</option>}
          {catalog?.workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      <nav aria-label="切换行业" className="flex h-full gap-1 sm:gap-3 lg:gap-5 shrink-0">
        {industries.map(({ slug, name, icon: Icon }) => (
          <button
            type="button"
            key={slug}
            aria-pressed={active === slug}
            title={demoSlug || !installed(slug) ? name + ' · 共享样例' : installed(slug)?.name}
            onClick={() => {
              if (active !== slug) selectIndustry(slug);
            }}
            className={
              'flex items-center gap-1.5 px-1 text-xs sm:text-[13px] border-b-2 pt-[2px] whitespace-nowrap cursor-pointer transition ' +
              (active === slug ? 'border-brand text-ink font-semibold' : 'border-transparent text-muted hover:text-ink')
            }
          >
            <Icon className="hidden sm:block" size={16} />
            {name}
            {instanceId && !installed(slug) && active !== slug && <small className="hidden sm:inline text-muted">样例</small>}
          </button>
        ))}
      </nav>
      <div className="ml-auto flex items-center min-w-0 gap-1 sm:gap-2 lg:gap-3">
        <div ref={setSearch} className="shrink-0 empty:hidden" />
        <div ref={setImToggle} className="shrink-0 empty:hidden" />
        <label
          className={
            'relative flex items-center rounded-md border gap-1.5 text-xs min-w-0 px-2 py-1.5 transition hover:bg-subtle ' +
            (demoSlug ? 'border-line bg-panel text-ink' : 'border-line bg-surface text-ink')
          }
        >
          {demoSlug && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
          <span className="truncate font-medium">
            {demoSlug ? '样例环境' : current?.name || (catalogOpen ? '行业大厅' : '行业包')}
          </span>
          <ChevronDown size={13} className="shrink-0 text-muted" />
          <select
            aria-label="当前行业包"
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'catalog') change('', currentSpace, true);
              else if (v.startsWith('demo:')) openDemo(v.slice(5));
              else if (v.startsWith('space:')) switchSpace(v.slice(6));
              else if (v === 'install') openWizard();
              else if (v === 'refresh') onRefresh();
              else change(v, v ? currentSpace : '');
            }}
          >
            <option value="">通用工作台</option>
            <option value="catalog">行业包大厅 · 授权与导入</option>
            {canInstall && <option value="install">正式配置向导</option>}
            {instances.length > 0 && (
              <optgroup label="已安装实例">
                {instances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} · {access[i.status]}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="共享样例">
              {industries.map((i) => (
                <option key={i.slug} value={'demo:' + i.slug}>
                  {i.name} · 样例环境
                </option>
              ))}
            </optgroup>
            <optgroup label="切换工作空间">
              {catalog?.workspaces.map((w) => (
                <option key={w.id} value={'space:' + w.id}>
                  {w.name}
                  {w.id === currentSpace ? '（当前）' : ''}
                </option>
              ))}
            </optgroup>
            <option value="refresh">刷新行业包</option>
          </select>
        </label>
        {scoped && (
          <span className="hidden xl:block">
            <LangSwitcher variant="compact" />
          </span>
        )}
        <button
          aria-label="刷新行业包"
          title="刷新行业包"
          className="hidden sm:block p-1.5 rounded-lg text-muted hover:bg-subtle cursor-pointer"
          disabled={loading}
          onClick={onRefresh}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>
    </header>
  );
}
