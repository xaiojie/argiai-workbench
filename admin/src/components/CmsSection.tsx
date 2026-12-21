import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Newspaper,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader } from './UiKit';

const MODULE_OPTIONS = [
  { id: 'community', label: '阿吉社区（首页动态）' },
  { id: 'learning', label: 'AI 学习（课程/共学）' },
  { id: 'capabilities', label: 'AI 能力（工具/模型）' },
  { id: 'hardware', label: 'AI 硬件（产品/评测）' },
  { id: 'creation', label: '阿吉创作（作品/专栏）' },
];

const KIND_OPTIONS = ['公告', '资讯', '课程', '工具', '活动', '圈子', '硬件', '案例'];

export const CmsSection: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onToast }) => {
  const [items, setItems] = useState<any[]>([]);
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [title, setTitle] = useState('');
  const [module, setModule] = useState('community');
  const [kind, setKind] = useState('公告');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [status, setStatus] = useState<'published' | 'draft' | 'archived'>('published');
  const [pinned, setPinned] = useState(false);
  const [sortOrder, setSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  const canWrite = me.is_super_admin || me.permissions.includes('tenant.settings') || me.permissions.includes('capability.manage');

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listCmsContents({
        module: moduleFilter || undefined,
        status: statusFilter || undefined,
        q,
      });
      setItems(res.items);
    } catch (err: any) {
      onToast(err?.message || '加载社区 CMS 内容失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [moduleFilter, statusFilter]);

  const openCreate = () => {
    setEditingId('');
    setTitle('');
    setModule('community');
    setKind('公告');
    setSummary('');
    setBody('');
    setCoverUrl('');
    setLinkUrl('');
    setTagsText('');
    setStatus('published');
    setPinned(false);
    setSortOrder(0);
    setModalOpen(true);
  };

  const openEdit = (it: any) => {
    setEditingId(it.id);
    setTitle(it.title || '');
    setModule(it.module || 'community');
    setKind(it.kind || '资讯');
    setSummary(it.summary || '');
    setBody(it.body || '');
    setCoverUrl(it.cover_url || '');
    setLinkUrl(it.link_url || '');
    setTagsText((it.tags || []).join(', '));
    setStatus(it.status || 'published');
    setPinned(Boolean(it.pinned));
    setSortOrder(Number(it.sort_order || 0));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        module,
        kind,
        summary: summary.trim(),
        body,
        cover_url: coverUrl.trim(),
        link_url: linkUrl.trim(),
        tags: tagsText.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
        status,
        pinned,
        sort_order: Number(sortOrder) || 0,
      };
      if (editingId) {
        await adminApi.updateCmsContent(editingId, payload);
        onToast(`已更新社区内容「${title.trim()}」`);
      } else {
        await adminApi.createCmsContent(payload);
        onToast(`已发布社区内容「${title.trim()}」（实时同步至阿吉社区首页）`);
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSaving(false);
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
    if (!window.confirm(`确认删除社区内容「${it.title}」？`)) return;
    try {
      await adminApi.deleteCmsContent(it.id);
      onToast(`已删除「${it.title}」`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="阿吉社区内容 CMS 发布台"
        subtitle="基于 MySQL 动态管理社区公告、AI 资讯、课程、活动与工具卡片，发布后即时展示在阿吉社区门户首页（/）"
        actions={
          <>
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            {canWrite && (
              <button type="button" onClick={openCreate} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                发布新内容
              </button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="按标题、摘要或作者搜索..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
            <option value="">全部板块</option>
            {MODULE_OPTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
            <option value="">全部状态</option>
            <option value="published">已发布 (published)</option>
            <option value="draft">草稿 (draft)</option>
            <option value="archived">已归档 (archived)</option>
          </select>
          <button type="button" onClick={load} className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink cursor-pointer">查询</button>
        </div>

        {items.length === 0 ? (
          <EmptyState text="尚未通过 CMS 发布动态内容，点击右上角「发布新内容」即可实时同步至阿吉社区首页" />
        ) : (
          <div className="space-y-3">
            {items.map((it) => (
              <div key={it.id} className="p-4 rounded-2xl bg-panel border border-line flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {it.pinned && <Badge tone="amber"><Pin className="w-3 h-3" />置顶</Badge>}
                    <Badge tone={it.status === 'published' ? 'green' : it.status === 'draft' ? 'blue' : 'default'}>
                      {it.status === 'published' ? '已发布' : it.status === 'draft' ? '草稿' : '已归档'}
                    </Badge>
                    <Badge tone="brand">{it.kind}</Badge>
                    <span className="text-[11px] font-mono text-muted">{it.module}</span>
                    <span className="text-sm font-bold text-ink">{it.title}</span>
                  </div>
                  {it.summary && <p className="text-xs text-muted line-clamp-2">{it.summary}</p>}
                  <div className="flex items-center gap-3 flex-wrap text-[11px] text-muted">
                    <span>作者：{it.author}</span>
                    <span>更新：{formatTime(it.updated_at)}</span>
                    {it.tags?.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        {it.tags.map((t: string) => (
                          <span key={t} className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px]">#{t}</span>
                        ))}
                      </span>
                    )}
                  </div>
                </div>

                {canWrite && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => togglePin(it)} title={it.pinned ? '取消置顶' : '置顶'} className={`p-1.5 rounded-lg hover:bg-subtle cursor-pointer ${it.pinned ? 'text-amber-600' : 'text-muted'}`}>
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => togglePublish(it)} title={it.status === 'published' ? '下线为草稿' : '立即发布'} className="p-1.5 rounded-lg text-muted hover:text-emerald-600 hover:bg-emerald-500/10 cursor-pointer">
                      {it.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button type="button" onClick={() => openEdit(it)} title="编辑" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => handleDelete(it)} title="删除" className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        title={editingId ? '编辑社区 CMS 内容' : '发布社区动态内容'}
        subtitle="发布状态为 published 时，访客在阿吉社区首页无需登录即可实时浏览"
        onClose={() => setModalOpen(false)}
        wide
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">内容标题 *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="例如：ArgiAI 行业工作流实战分享会开放报名" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">所属板块</label>
              <select value={module} onChange={(e) => setModule(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {MODULE_OPTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">内容类型</label>
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {KIND_OPTIONS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">发布状态</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="published">立即发布 (published)</option>
                <option value="draft">保存草稿 (draft)</option>
                <option value="archived">归档隐藏 (archived)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">卡片摘要（建议 30–80 字）</label>
            <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="展示在首页动态卡片上的简短导语" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">详细正文（支持多段文本）</label>
            <textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder="填写完整活动详情、课程大纲或公告正文，访客点击卡片即可在弹窗中阅读" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">封面图 URL（可选，支持 /img/daily.jpg）</label>
              <input value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="/img/daily.jpg 或 https://..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">跳转外链 / 站内路由（可选）</label>
              <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="例如 /workbench/ 或 https://..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted mb-1">标签（逗号分隔）</label>
              <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="AI Agent, 活动, 企业实战" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div className="flex items-center justify-between gap-2 pb-1">
              <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-brand" />
                <span>首页置顶</span>
              </label>
              <input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value) || 0)} title="排序权重（越大越靠前）" className="w-16 px-2 py-1 text-xs font-mono bg-panel border border-line rounded-lg text-ink" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? '保存中...' : '保存发布'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
