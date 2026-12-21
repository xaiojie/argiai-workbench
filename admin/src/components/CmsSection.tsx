import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  DownloadCloud,
  Eye,
  EyeOff,
  GraduationCap,
  HardDrive,
  Layers,
  Loader2,
  Newspaper,
  Palette,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import {
  CmsEditorView,
  FALLBACK_MODULES_CATALOG,
  type CmsModuleCatalogItem,
} from './CmsEditorView';
import { Badge, Card, EmptyState, formatTime, SectionHeader } from './UiKit';

const PAGE_SIZE = 20;

const MODULE_META: Record<
  string,
  { label: string; route: string; icon: React.ComponentType<{ className?: string }> }
> = {
  community: { label: '阿吉社区', route: '/', icon: Newspaper },
  learning: { label: 'AI 学习', route: '/learning', icon: GraduationCap },
  capabilities: { label: 'AI 能力', route: '/capabilities', icon: Cpu },
  hardware: { label: 'AI 硬件', route: '/hardware', icon: HardDrive },
  creation: { label: '阿吉创作', route: '/creation', icon: Palette },
};

export const CmsSection: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onToast }) => {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [countsByModule, setCountsByModule] = useState<Record<string, number>>({});
  const [countsByStatus, setCountsByStatus] = useState<Record<string, number>>({});
  const [modulesCatalog, setModulesCatalog] = useState<CmsModuleCatalogItem[]>(FALLBACK_MODULES_CATALOG);

  const [moduleFilter, setModuleFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Full-page rich text editor state (replaces legacy modal)
  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [openingId, setOpeningId] = useState<string>('');

  const canWrite =
    me.is_super_admin ||
    me.permissions.includes('tenant.settings') ||
    me.permissions.includes('capability.manage') ||
    me.permissions.includes('tenant.manage');

  const sectionLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of modulesCatalog) {
      for (const s of m.sections) {
        map[s.route] = s.label;
      }
    }
    return map;
  }, [modulesCatalog]);

  const activeModuleSections = useMemo(() => {
    if (!moduleFilter) return [];
    return modulesCatalog.find((m) => m.id === moduleFilter)?.sections || [];
  }, [modulesCatalog, moduleFilter]);

  const load = async (opts?: { targetPage?: number; targetModule?: string; targetSection?: string; targetStatus?: string; targetQ?: string }) => {
    setLoading(true);
    const p = opts?.targetPage ?? page;
    const mod = opts?.targetModule !== undefined ? opts.targetModule : moduleFilter;
    const sec = opts?.targetSection !== undefined ? opts.targetSection : sectionFilter;
    const st = opts?.targetStatus !== undefined ? opts.targetStatus : statusFilter;
    const kw = opts?.targetQ !== undefined ? opts.targetQ : q;
    try {
      const res = await adminApi.listCmsContents({
        module: mod || undefined,
        section_route: sec || undefined,
        status: st || undefined,
        q: kw,
        limit: PAGE_SIZE,
        offset: (p - 1) * PAGE_SIZE,
        lite: true,
      });
      setItems(res.items || []);
      setTotal(res.total ?? (res.items || []).length);
      setCountsByModule(res.counts_by_module || {});
      setCountsByStatus(res.counts_by_status || {});
      if (Array.isArray(res.modules_catalog) && res.modules_catalog.length) {
        setModulesCatalog(res.modules_catalog);
      }
    } catch (err: any) {
      onToast(err?.message || '加载全站 CMS 内容失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'list') {
      load();
    }
  }, [moduleFilter, sectionFilter, statusFilter, page, mode]);

  const totalAllModules = useMemo(
    () => Object.values(countsByModule).reduce((acc, n) => acc + Number(n || 0), 0),
    [countsByModule],
  );

  const openCreateEditor = () => {
    setEditingItem(null);
    setMode('editor');
  };

  const openEditEditor = async (it: any) => {
    setOpeningId(it.id);
    try {
      const res = await adminApi.getCmsContent(it.id);
      setEditingItem(res.item);
      setMode('editor');
    } catch (err: any) {
      onToast(err?.message || '读取文章全文失败', false);
    } finally {
      setOpeningId('');
    }
  };

  const togglePublish = async (it: any) => {
    const next = it.status === 'published' ? 'draft' : 'published';
    try {
      await adminApi.updateCmsContent(it.id, { status: next });
      onToast(next === 'published' ? `已上线发布「${it.title}」` : `已下线转为草稿「${it.title}」`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '切换状态失败', false);
    }
  };

  const togglePin = async (it: any) => {
    try {
      await adminApi.updateCmsContent(it.id, { pinned: !it.pinned });
      onToast(!it.pinned ? `已置顶「${it.title}」` : `已取消置顶「${it.title}」`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '置顶操作失败', false);
    }
  };

  const handleDelete = async (it: any) => {
    const tip = it.source_route
      ? `确认删除「${it.title}」？删除后该条目将立即从前台板块隐藏（可通过「同步存量」恢复）。`
      : `确认永久删除文章「${it.title}」？`;
    if (!window.confirm(tip)) return;
    try {
      await adminApi.deleteCmsContent(it.id);
      onToast(`已删除「${it.title}」`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const handleSyncCatalog = async () => {
    setSyncing(true);
    try {
      const res = await adminApi.syncCmsCatalog(false);
      onToast(`全站 5 大板块同步完成：新增 ${res.inserted} 篇，已存在跳过 ${res.skipped} 篇（总计存量 ${res.total_seed} 篇）`);
      await load({ targetPage: 1 });
      setPage(1);
    } catch (err: any) {
      onToast(err?.message || '同步存量文章失败', false);
    } finally {
      setSyncing(false);
    }
  };

  // Full-Page Rich Text Article Studio Mode
  if (mode === 'editor') {
    return (
      <CmsEditorView
        me={me}
        initialItem={editingItem}
        defaultModule={moduleFilter || 'community'}
        defaultSection={sectionFilter || ''}
        modulesCatalog={modulesCatalog}
        onBack={() => {
          setMode('list');
          setEditingItem(null);
        }}
        onSaved={(saved) => {
          setEditingItem(saved);
        }}
        onToast={onToast}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <SectionHeader
        title="阿吉社区全板块内容 CMS 发布台"
        subtitle="统一管理「阿吉社区 / AI 学习 / AI 能力 / AI 硬件 / 阿吉创作」5 大板块全部文章与栏目，内置专业富文本编辑器，修改或发布后实时同步前台"
        actions={
          <>
            {canWrite && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncCatalog}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer disabled:opacity-50"
                title="补齐前台 5 大板块尚未入库的存量文章，不覆盖已编辑内容"
              >
                <DownloadCloud className={`w-3.5 h-3.5 ${syncing ? 'animate-bounce' : ''}`} />
                {syncing ? '同步中...' : '同步全站存量'}
              </button>
            )}
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={openCreateEditor}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                写新文章（富文本编辑器）
              </button>
            )}
          </>
        }
      />

      {/* 5-Module Visual Quick Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setModuleFilter('');
            setSectionFilter('');
            setPage(1);
          }}
          className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
            moduleFilter === ''
              ? 'bg-brand-soft border-brand/40 shadow-xs'
              : 'bg-surface border-line hover:border-brand/30'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <Layers className={`w-4 h-4 ${moduleFilter === '' ? 'text-brand' : 'text-muted'}`} />
            <span className="text-[10px]">全站</span>
          </div>
          <div className="text-lg font-extrabold text-ink">{totalAllModules}</div>
          <div className={`text-xs font-semibold ${moduleFilter === '' ? 'text-brand' : 'text-muted'}`}>全部板块</div>
        </button>

        {(['community', 'learning', 'capabilities', 'hardware', 'creation'] as const).map((mid) => {
          const meta = MODULE_META[mid];
          const Icon = meta.icon;
          const active = moduleFilter === mid;
          const cnt = countsByModule[mid] || 0;
          return (
            <button
              key={mid}
              type="button"
              onClick={() => {
                setModuleFilter(mid);
                setSectionFilter('');
                setPage(1);
              }}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                active
                  ? 'bg-brand-soft border-brand/40 shadow-xs'
                  : 'bg-surface border-line hover:border-brand/30'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted mb-1">
                <Icon className={`w-4 h-4 ${active ? 'text-brand' : 'text-muted'}`} />
                <a
                  href={meta.route}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title={`打开前台 ${meta.label}`}
                  className="text-[10px] hover:text-brand inline-flex items-center gap-0.5"
                >
                  前台
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <div className="text-lg font-extrabold text-ink">{cnt}</div>
              <div className={`text-xs font-semibold ${active ? 'text-brand' : 'text-muted'}`}>{meta.label}</div>
            </button>
          );
        })}
      </div>

      {/* Article Filter & List Card */}
      <Card>
        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1);
                  load({ targetPage: 1, targetQ: q });
                }
              }}
              placeholder="按标题、摘要、作者或标签搜索..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
            />
          </div>

          {activeModuleSections.length > 0 && (
            <select
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
            >
              <option value="">全部子栏目</option>
              {activeModuleSections.map((s) => (
                <option key={s.route} value={s.route}>
                  {s.label}
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
          >
            <option value="">全部状态（{totalAllModules}）</option>
            <option value="published">已发布（{countsByStatus.published || 0}）</option>
            <option value="draft">草稿（{countsByStatus.draft || 0}）</option>
            <option value="archived">已归档（{countsByStatus.archived || 0}）</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setPage(1);
              load({ targetPage: 1 });
            }}
            className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink hover:bg-brand-soft hover:text-brand cursor-pointer"
          >
            查询
          </button>

          <span className="ml-auto text-[11px] text-muted">
            当前筛选共 <b className="text-ink">{total}</b> 篇
          </span>
        </div>

        {loading && items.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="w-4 h-4 animate-spin text-brand" />
            正在加载文章列表...
          </div>
        ) : items.length === 0 ? (
          <EmptyState text="当前筛选条件下暂无文章，可点击右上角「写新文章」或「同步全站存量」" />
        ) : (
          <div className="space-y-2.5">
            {items.map((it) => {
              const modMeta = MODULE_META[it.module] || MODULE_META.community;
              const secLabel = sectionLabelMap[it.section_route] || '';
              const liveUrl = it.source_route || `/article/${it.id}`;
              return (
                <div
                  key={it.id}
                  className="p-3.5 rounded-2xl bg-panel border border-line hover:border-brand/35 transition flex items-start gap-3.5"
                >
                  {/* Cover Thumbnail */}
                  {it.cover_url ? (
                    <img
                      src={it.cover_url}
                      alt={it.title}
                      className="hidden sm:block w-24 h-16 rounded-xl object-cover border border-line shrink-0 bg-surface"
                    />
                  ) : (
                    <div className="hidden sm:flex w-24 h-16 rounded-xl border border-line bg-surface items-center justify-center text-[11px] text-muted shrink-0">
                      {modMeta.label}
                    </div>
                  )}

                  {/* Main Meta */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {it.pinned && (
                        <Badge tone="amber">
                          <Pin className="w-3 h-3" />
                          置顶
                        </Badge>
                      )}
                      <Badge tone={it.status === 'published' ? 'green' : it.status === 'draft' ? 'blue' : 'default'}>
                        {it.status === 'published' ? '已发布' : it.status === 'draft' ? '草稿' : '已归档'}
                      </Badge>
                      <Badge tone="brand">{modMeta.label}</Badge>
                      {secLabel && (
                        <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[10px] font-medium text-ink">
                          {secLabel}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded-md bg-subtle text-[10px] text-muted">{it.kind}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => (canWrite ? openEditEditor(it) : undefined)}
                      className="text-left text-sm font-bold text-ink hover:text-brand transition line-clamp-1 cursor-pointer"
                    >
                      {it.title}
                    </button>

                    {it.summary && <p className="text-xs text-muted line-clamp-1">{it.summary}</p>}

                    <div className="flex items-center gap-3 flex-wrap text-[11px] text-muted">
                      <span>作者：{it.author}</span>
                      <span>更新：{formatTime(it.updated_at)}</span>
                      {it.tags?.length > 0 && (
                        <span className="inline-flex items-center gap-1 flex-wrap">
                          {it.tags.slice(0, 4).map((t: string) => (
                            <span key={t} className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px]">
                              #{t}
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    {it.status === 'published' && (
                      <a
                        href={liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="在新标签页查看前台文章"
                        className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft transition"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => togglePin(it)}
                          title={it.pinned ? '取消置顶' : '置顶'}
                          className={`p-1.5 rounded-lg hover:bg-subtle cursor-pointer ${
                            it.pinned ? 'text-amber-600' : 'text-muted'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublish(it)}
                          title={it.status === 'published' ? '下线为草稿' : '立即发布'}
                          className="p-1.5 rounded-lg text-muted hover:text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          {it.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={openingId === it.id}
                          onClick={() => openEditEditor(it)}
                          title="进入富文本编辑器"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-line text-ink hover:border-brand hover:text-brand cursor-pointer disabled:opacity-50"
                        >
                          {openingId === it.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5" />
                          )}
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(it)}
                          title="删除"
                          className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-4 pt-4 border-t border-line flex items-center justify-between text-xs text-muted">
            <span>
              第 <b className="text-ink">{page}</b> / {totalPages} 页 · 共 {total} 篇
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-panel border border-line text-ink hover:bg-subtle disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                上一页
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-panel border border-line text-ink hover:bg-subtle disabled:opacity-40 cursor-pointer"
              >
                下一页
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
