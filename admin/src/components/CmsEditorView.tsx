import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  Pin,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { ensureHtmlContent, RichTextEditor } from './RichTextEditor';
import { Badge } from './UiKit';

export interface CmsModuleCatalogItem {
  id: string;
  label: string;
  route: string;
  sections: Array<{ route: string; label: string; default_kind: string }>;
}

export const FALLBACK_MODULES_CATALOG: CmsModuleCatalogItem[] = [
  {
    id: 'community',
    label: '阿吉社区',
    route: '/',
    sections: [
      { route: '/', label: '首页最新动态与公告', default_kind: '公告' },
      { route: '/community/daily', label: '阿吉观察', default_kind: 'AI资讯' },
      { route: '/community/events', label: '社区活动', default_kind: '活动' },
      { route: '/community/circles', label: '兴趣圈子', default_kind: '方向' },
      { route: '/community/opc', label: 'OPC 空间', default_kind: '个人 OPC' },
      { route: '/community/opportunities', label: '点将台', default_kind: '项目接单' },
      { route: '/community/co-creation', label: '社区共创', default_kind: '内容创作' },
      { route: '/community/knowledge', label: '社区知识库', default_kind: 'AI工具教程' },
      { route: '/community/assignments', label: '公开成果', default_kind: '作业展示' },
    ],
  },
  {
    id: 'learning',
    label: 'AI 学习',
    route: '/learning',
    sections: [
      { route: '/learning/courses', label: '课程', default_kind: '课程' },
      { route: '/learning/instructors', label: '讲师', default_kind: '讲师' },
      { route: '/learning/institutions', label: '机构', default_kind: '机构' },
      { route: '/learning/co-learning', label: '共学', default_kind: '共学' },
      { route: '/learning/bootcamps', label: '训练营', default_kind: '训练营' },
      { route: '/learning/competitions', label: '比赛', default_kind: '比赛' },
    ],
  },
  {
    id: 'capabilities',
    label: 'AI 能力',
    route: '/capabilities',
    sections: [
      { route: '/capabilities/models', label: '模型', default_kind: '通用对话' },
      { route: '/capabilities/tools', label: '工具', default_kind: '应用软件' },
      { route: '/capabilities/workflows', label: 'Agent 与工作流', default_kind: '工作流' },
      { route: '/capabilities/solutions', label: '场景方案', default_kind: '场景方案' },
      { route: '/capabilities/datasets', label: '数据集', default_kind: '多模态' },
      { route: '/capabilities/islands', label: '工具岛', default_kind: '工具岛' },
    ],
  },
  {
    id: 'hardware',
    label: 'AI 硬件',
    route: '/hardware',
    sections: [
      { route: '/hardware/products', label: '产品与方案', default_kind: '开发板与套件' },
      { route: '/hardware/reviews', label: '测评', default_kind: '测评' },
      { route: '/hardware/tutorials', label: '二开指南', default_kind: '二开指南' },
      { route: '/hardware/vendors', label: '厂商', default_kind: '厂商' },
    ],
  },
  {
    id: 'creation',
    label: '阿吉创作',
    route: '/creation',
    sections: [
      { route: '/creation/works', label: '作品', default_kind: '漫剧' },
      { route: '/creation/columns', label: '专栏', default_kind: '系列专栏' },
      { route: '/creation/critics', label: '影评', default_kind: '影评人' },
      { route: '/creation/ips', label: 'IP 世界观', default_kind: '角色IP' },
      { route: '/creation/authors', label: '作者', default_kind: '作者' },
      { route: '/creation/tool-reviews', label: '工具评测', default_kind: '工具评测' },
    ],
  },
];

const KIND_PRESETS: Record<string, string[]> = {
  community: ['公告', 'AI资讯', '行业观点', '活动', '方向', 'AI工具教程', '经验分享', '行业案例'],
  learning: ['课程', '讲师', '机构', '共学', '训练营', '比赛'],
  capabilities: ['通用对话', '应用软件', 'MCP', 'Skill', 'Agent', '工作流', '场景方案', '数据集'],
  hardware: ['开发板与套件', '机器人', '电脑与边缘算力', '测评', '二开指南', '厂商'],
  creation: ['漫剧', '剧本', '小说', '系列专栏', '签约专栏', '影评人', '角色IP', '作者'],
};

interface CmsEditorViewProps {
  me: AuthMe;
  initialItem: any | null;
  defaultModule?: string;
  defaultSection?: string;
  modulesCatalog: CmsModuleCatalogItem[];
  onBack: () => void;
  onSaved: (item: any) => void;
  onToast: (msg: string, ok?: boolean) => void;
}

export const CmsEditorView: React.FC<CmsEditorViewProps> = ({
  me,
  initialItem,
  defaultModule = 'community',
  defaultSection = '',
  modulesCatalog,
  onBack,
  onSaved,
  onToast,
}) => {
  const catalog = modulesCatalog.length ? modulesCatalog : FALLBACK_MODULES_CATALOG;
  const initMod = initialItem?.module || defaultModule || 'community';
  const initModObj = catalog.find((m) => m.id === initMod) || catalog[0];
  const initSec = initialItem?.section_route ?? (defaultSection || initModObj.sections[0]?.route || '');
  const initSecObj = initModObj.sections.find((s) => s.route === initSec);

  const [itemId, setItemId] = useState<string>(initialItem?.id || '');
  const [sourceRoute] = useState<string>(initialItem?.source_route || '');
  const [title, setTitle] = useState<string>(initialItem?.title || '');
  const [module, setModule] = useState<string>(initMod);
  const [sectionRoute, setSectionRoute] = useState<string>(initSec);
  const [kind, setKind] = useState<string>(initialItem?.kind || initSecObj?.default_kind || '资讯');
  const [summary, setSummary] = useState<string>(initialItem?.summary || '');
  const [body, setBody] = useState<string>(ensureHtmlContent(initialItem?.body || ''));
  const [coverUrl, setCoverUrl] = useState<string>(initialItem?.cover_url || '');
  const [linkUrl, setLinkUrl] = useState<string>(initialItem?.link_url || '');
  const [tags, setTags] = useState<string[]>(Array.isArray(initialItem?.tags) ? initialItem.tags : []);
  const [tagDraft, setTagDraft] = useState<string>('');
  const [status, setStatus] = useState<'published' | 'draft' | 'archived'>(initialItem?.status || 'published');
  const [statusLabel, setStatusLabel] = useState<string>(initialItem?.status_label || '');
  const [pinned, setPinned] = useState<boolean>(Boolean(initialItem?.pinned));
  const [sortOrder, setSortOrder] = useState<number>(Number(initialItem?.sort_order ?? 100));
  const [author, setAuthor] = useState<string>(initialItem?.author || me.display_name || me.subject || '阿吉社区');

  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingCover, setUploadingCover] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [charCount, setCharCount] = useState<number>(0);

  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const activeModuleObj = useMemo(
    () => catalog.find((m) => m.id === module) || catalog[0],
    [catalog, module],
  );
  const activeSectionObj = useMemo(
    () => activeModuleObj.sections.find((s) => s.route === sectionRoute),
    [activeModuleObj, sectionRoute],
  );

  const handleModuleChange = (nextMod: string) => {
    setModule(nextMod);
    setDirty(true);
    const modObj = catalog.find((m) => m.id === nextMod);
    if (modObj && modObj.sections.length) {
      setSectionRoute(modObj.sections[0].route);
      if (!itemId) {
        setKind(modObj.sections[0].default_kind);
      }
    }
  };

  const handleSectionChange = (nextSec: string) => {
    setSectionRoute(nextSec);
    setDirty(true);
    const secObj = activeModuleObj.sections.find((s) => s.route === nextSec);
    if (secObj && !itemId) {
      setKind(secObj.default_kind);
    }
  };

  const addTag = (raw: string) => {
    const parts = raw.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.includes(p)) next.push(p);
      }
      return next.slice(0, 12);
    });
    setTagDraft('');
    setDirty(true);
  };

  const handleCoverUpload = async (file: File) => {
    if (!file || !file.type.startsWith('image/')) {
      onToast('请选择 PNG、JPG、WebP 或 GIF 图片作为封面', false);
      return;
    }
    setUploadingCover(true);
    try {
      const res = await adminApi.uploadCmsMedia(file);
      setCoverUrl(res.url);
      setDirty(true);
      onToast('封面图已上传');
    } catch (err: any) {
      onToast(err?.message || '封面图上传失败', false);
    } finally {
      setUploadingCover(false);
    }
  };

  const saveArticle = async (overrideStatus?: 'published' | 'draft' | 'archived') => {
    if (!title.trim()) {
      onToast('请先输入文章标题', false);
      return;
    }
    const finalStatus = overrideStatus || status;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        module,
        section_route: sectionRoute,
        source_route: sourceRoute,
        kind: kind.trim() || '资讯',
        summary: summary.trim(),
        body,
        body_format: 'html',
        cover_url: coverUrl.trim(),
        link_url: linkUrl.trim(),
        tags,
        status: finalStatus,
        status_label: statusLabel.trim(),
        pinned,
        sort_order: Number(sortOrder) || 0,
        author: author.trim() || me.display_name || '阿吉社区',
      };
      let saved: any;
      if (itemId) {
        const res = await adminApi.updateCmsContent(itemId, payload);
        saved = res.item;
        onToast(
          finalStatus === 'published'
            ? `已保存并实时同步「${saved.title}」至「${activeModuleObj.label}」板块`
            : `已保存草稿「${saved.title}」`,
        );
      } else {
        const res = await adminApi.createCmsContent(payload);
        saved = res.item;
        setItemId(saved.id);
        onToast(
          finalStatus === 'published'
            ? `已发布「${saved.title}」至「${activeModuleObj.label}」板块`
            : `已创建草稿「${saved.title}」`,
        );
      }
      setStatus(finalStatus);
      setDirty(false);
      onSaved(saved);
    } catch (err: any) {
      onToast(err?.message || '保存文章失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (dirty && !window.confirm('当前文章有尚未保存的改动，确定返回列表吗？')) return;
    onBack();
  };

  const livePreviewUrl = itemId
    ? sourceRoute || `/article/${itemId}`
    : '';
  const readMins = Math.max(1, Math.round(charCount / 360));

  return (
    <div className="space-y-4">
      {/* Sticky Studio Top Action Bar */}
      <div className="sticky top-0 z-30 -mx-1 px-4 py-3 rounded-2xl bg-surface/95 backdrop-blur border border-line shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:bg-subtle transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回列表
          </button>

          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <Badge tone={status === 'published' ? 'green' : status === 'draft' ? 'blue' : 'default'}>
              {status === 'published' ? '已发布' : status === 'draft' ? '草稿' : '已归档'}
            </Badge>
            <span className="text-xs font-semibold text-ink truncate">
              {activeModuleObj.label}
              {activeSectionObj ? ` · ${activeSectionObj.label}` : ''}
            </span>
            {dirty && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">● 未保存</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-muted px-2">
            <FileText className="w-3 h-3" />
            {charCount} 字 · 约 {readMins} 分钟阅读
          </span>

          {/* Edit / Preview Switch */}
          <div className="inline-flex rounded-xl bg-panel border border-line p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'edit' ? 'bg-surface text-brand shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <PenLine className="w-3 h-3" />
              富文本编辑
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'preview' ? 'bg-surface text-brand shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <Eye className="w-3 h-3" />
              效果预览
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? '收起右侧发布设置（专注写作）' : '展开右侧发布设置'}
            className="p-1.5 rounded-xl bg-panel border border-line text-muted hover:text-ink cursor-pointer"
          >
            {sidebarOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>

          {livePreviewUrl && status === 'published' && (
            <a
              href={livePreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:border-brand hover:text-brand transition"
            >
              前台查看
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => saveArticle('draft')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:bg-subtle cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            存为草稿
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => saveArticle('published')}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50 shadow-sm"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            {itemId ? '保存并同步发布' : '立即发布上线'}
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Layout */}
      <div className="flex flex-col xl:flex-row items-start gap-5">
        {/* Left/Center Main Document Canvas */}
        <div className="flex-1 min-w-0 w-full bg-surface border border-line rounded-2xl shadow-xs overflow-hidden">
          {viewMode === 'edit' ? (
            <>
              {/* Document Header: Borderless Big Title */}
              <div className="px-6 pt-6 pb-4 sm:px-9 sm:pt-7 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span className="px-2 py-0.5 rounded-md bg-brand-soft text-brand font-semibold">
                    {activeModuleObj.label}
                  </span>
                  {activeSectionObj && (
                    <span className="px-2 py-0.5 rounded-md bg-panel border border-line text-ink">
                      {activeSectionObj.label}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-panel border border-line">{kind || '资讯'}</span>
                  {pinned && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                      <Pin className="w-3 h-3" /> 置顶
                    </span>
                  )}
                  {sourceRoute && (
                    <span className="font-mono text-[10px] opacity-75">源路由：{sourceRoute}</span>
                  )}
                </div>

                <input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="请输入文章标题（建议简洁清晰，25 字以内）..."
                  className="w-full text-2xl sm:text-3xl font-extrabold tracking-tight text-ink bg-transparent border-none focus:outline-none placeholder:text-muted/50"
                />

                <input
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="可选：填写一句导语 / 列表卡片摘要（建议 30–80 字）..."
                  className="w-full text-sm text-muted bg-transparent border-none focus:outline-none placeholder:text-muted/45"
                />
              </div>

              {/* WYSIWYG TipTap Rich Text Surface */}
              <RichTextEditor
                value={body}
                onChange={(html) => {
                  setBody(html);
                  setDirty(true);
                }}
                onStatsChange={({ characters }) => setCharCount(characters)}
                onToast={onToast}
              />
            </>
          ) : (
            /* Live Rendered Article Preview */
            <article className="px-6 py-8 sm:px-12 sm:py-10 max-w-3xl mx-auto space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand font-semibold">
                    {activeModuleObj.label}
                  </span>
                  {activeSectionObj && <span>/ {activeSectionObj.label}</span>}
                  <span>·</span>
                  <span>{kind}</span>
                  <span>·</span>
                  <span>作者：{author}</span>
                  <span>·</span>
                  <span>约 {readMins} 分钟阅读</span>
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight text-ink leading-tight">
                  {title.trim() || '（未填写标题）'}
                </h1>
                {summary.trim() && (
                  <p className="text-base text-muted leading-relaxed">{summary}</p>
                )}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tags.map((tg) => (
                      <span key={tg} className="px-2.5 py-0.5 rounded-full text-xs bg-panel border border-line text-muted">
                        #{tg}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {coverUrl && (
                <img
                  src={coverUrl}
                  alt={title}
                  className="w-full max-h-96 object-cover rounded-2xl border border-line"
                />
              )}

              <div
                className="argi-tiptap !min-h-0 !p-0"
                dangerouslySetInnerHTML={{ __html: body || '<p>（正文为空）</p>' }}
              />
            </article>
          )}
        </div>

        {/* Right Publishing Settings Sidebar */}
        {sidebarOpen && (
          <aside className="w-full xl:w-80 shrink-0 space-y-4">
            {/* Module & Sub-section Card */}
            <div className="p-4 rounded-2xl bg-surface border border-line space-y-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                板块归属与栏目分类
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">所属一级板块 *</label>
                <select
                  value={module}
                  onChange={(e) => handleModuleChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                >
                  {catalog.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.route})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">二级展示栏目 *</label>
                <select
                  value={sectionRoute}
                  onChange={(e) => handleSectionChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                >
                  {activeModuleObj.sections.map((s) => (
                    <option key={s.route} value={s.route}>
                      {s.label} ({s.route})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">内容类型标签</label>
                <input
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="例如：课程、测评、工具、公告"
                  className="w-full px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {(KIND_PRESETS[module] || KIND_PRESETS.community).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setKind(preset);
                        setDirty(true);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] border transition cursor-pointer ${
                        kind === preset
                          ? 'bg-brand-soft text-brand border-brand/30 font-semibold'
                          : 'bg-panel text-muted border-line hover:text-ink'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Cover Image Card */}
            <div className="p-4 rounded-2xl bg-surface border border-line space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <ImagePlus className="w-3.5 h-3.5 text-brand" />
                  文章封面图
                </span>
                {coverUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverUrl('');
                      setDirty(true);
                    }}
                    className="text-[11px] text-red-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> 移除
                  </button>
                )}
              </div>

              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleCoverUpload(f);
                }}
              />

              {coverUrl ? (
                <div className="relative group rounded-xl overflow-hidden border border-line aspect-video bg-panel">
                  <img src={coverUrl} alt="封面预览" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1.5 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    更换封面图
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full aspect-video rounded-xl border-2 border-dashed border-line hover:border-brand/60 bg-panel/60 flex flex-col items-center justify-center gap-1.5 text-muted hover:text-brand transition cursor-pointer"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-5 h-5 animate-spin text-brand" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                  <span className="text-xs font-medium">{uploadingCover ? '上传中...' : '点击上传封面图'}</span>
                  <span className="text-[10px] opacity-75">PNG / JPG / WebP，建议 16:9</span>
                </button>
              )}

              <input
                value={coverUrl}
                onChange={(e) => {
                  setCoverUrl(e.target.value);
                  setDirty(true);
                }}
                placeholder="或直接粘贴封面图地址 /img/... / https://..."
                className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
              />
            </div>

            {/* Tags & Publishing Options Card */}
            <div className="p-4 rounded-2xl bg-surface border border-line space-y-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Tag className="w-3.5 h-3.5 text-brand" />
                标签与发布属性
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">文章标签（回车或逗号添加）</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {tags.map((tg) => (
                    <span
                      key={tg}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-brand-soft text-brand text-[11px] font-medium"
                    >
                      #{tg}
                      <button
                        type="button"
                        onClick={() => {
                          setTags((prev) => prev.filter((x) => x !== tg));
                          setDirty(true);
                        }}
                        className="hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag(tagDraft);
                      }
                    }}
                    placeholder="输入标签如：AI基础、评测..."
                    className="flex-1 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => addTag(tagDraft)}
                    className="px-2.5 py-1.5 rounded-xl text-xs bg-subtle text-ink hover:bg-brand-soft hover:text-brand cursor-pointer"
                  >
                    添加
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">作者 / 提供方</label>
                  <input
                    value={author}
                    onChange={(e) => {
                      setAuthor(e.target.value);
                      setDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">卡片状态角标</label>
                  <input
                    value={statusLabel}
                    onChange={(e) => {
                      setStatusLabel(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="免费可学 / 精选"
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">发布状态</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as any);
                      setDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
                  >
                    <option value="published">已发布</option>
                    <option value="draft">草稿</option>
                    <option value="archived">归档隐藏</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">排序权重（越大越靠前）</label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => {
                      setSortOrder(Number(e.target.value) || 0);
                      setDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-panel border border-line cursor-pointer">
                <span className="text-xs font-medium text-ink inline-flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-amber-500" />
                  置顶展示在板块前排
                </span>
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => {
                    setPinned(e.target.checked);
                    setDirty(true);
                  }}
                  className="accent-brand w-4 h-4"
                />
              </label>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  自定义跳转外链（可选，留空自动进入站内文章页）
                </label>
                <input
                  value={linkUrl}
                  onChange={(e) => {
                    setLinkUrl(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="例如 https://... 或 /workbench/"
                  className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-panel border border-line rounded-xl text-ink"
                />
              </div>

              {sourceRoute && (
                <div className="p-2.5 rounded-xl bg-brand-soft/60 border border-brand/20 text-[11px] text-muted leading-relaxed">
                  <div className="font-semibold text-brand mb-0.5">已绑定前台存量路由</div>
                  <div className="font-mono text-[10px] break-all text-ink">{sourceRoute}</div>
                  <div className="mt-1">修改标题、摘要、封面、正文或切换为草稿/删除，将实时同步生效于前台对应板块页面。</div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
