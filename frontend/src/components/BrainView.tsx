import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  CloudDownload,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, downloadFileUrl } from '../lib/api';
import { FeishuBrandIcon, FileTypeIcon } from './EcosystemIcons';
import type { FileItem, MemoryItem } from '../types/api';

interface BrainViewProps {
  kbEnabled?: boolean;
}

export const BrainView: React.FC<BrainViewProps> = ({ kbEnabled = true }) => {
  const [subTab, setSubTab] = useState<'files' | 'memory' | 'kb'>('files');

  // Files state
  const [cwd, setCwd] = useState('');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [activeFile, setActiveFile] = useState<{ path: string; content: string; dirty: boolean } | null>(null);
  const [mobileShowEditor, setMobileShowEditor] = useState(false);
  const [fileQuery, setFileQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ path: string; name: string; snippet: string }> | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Memory state
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memFilter, setMemFilter] = useState('');
  const [memScopeFilter, setMemScopeFilter] = useState('');
  const [memQuery, setMemQuery] = useState('');
  const [newMemContent, setNewMemContent] = useState('');
  const [newMemScope, setNewMemScope] = useState('personal');
  const [autoExtractMem, setAutoExtractMem] = useState(true);
  const [distillingMem, setDistillingMem] = useState(false);
  const [editingMemId, setEditingMemId] = useState('');
  const [editingMemText, setEditingMemText] = useState('');

  // 3-Tier Knowledge Base state (personal | tenant | site)
  const [kbScopeTab, setKbScopeTab] = useState<'personal' | 'tenant' | 'site'>('personal');
  const [kbSpaces, setKbSpaces] = useState<any[]>([]);
  const [siteArticlesCount, setSiteArticlesCount] = useState(0);
  const [activeSpaceId, setActiveSpaceId] = useState('');
  const [kbDocs, setKbDocs] = useState<any[]>([]);
  const [siteArticles, setSiteArticles] = useState<any[]>([]);
  const [siteModule, setSiteModule] = useState('');
  const [activeSiteArticle, setActiveSiteArticle] = useState<any | null>(null);
  const [kbQuery, setKbQuery] = useState('');
  const [kbLoading, setKbLoading] = useState(false);
  const [activeDoc, setActiveDoc] = useState<{ id?: string; title: string; content: string; tags: string; dirty: boolean; readonly?: boolean } | null>(null);
  const [syncingFeishu, setSyncingFeishu] = useState(false);
  const kbUploadRef = useRef<HTMLInputElement | null>(null);

  const [notice, setNotice] = useState('');

  const loadFiles = async (dir = cwd) => {
    try {
      const res = await api.listFiles(dir);
      setFiles(res.items);
      setCwd(res.path);
      setSearchResults(null);
    } catch (err: any) {
      setNotice(err?.message || '读取目录失败');
    }
  };

  const loadMemories = async (scopeOverride?: string) => {
    try {
      const sc = scopeOverride !== undefined ? scopeOverride : memScopeFilter;
      const res = await api.listMemories(memFilter, memQuery, sc);
      setMemories(res.items);
      if (typeof res.auto_extract === 'boolean') setAutoExtractMem(res.auto_extract);
    } catch (err: any) {
      setNotice(err?.message || '读取记忆失败');
    }
  };

  const loadKb = async (scopeTab = kbScopeTab, spaceId = activeSpaceId, q = kbQuery, mod = siteModule) => {
    setKbLoading(true);
    try {
      const sRes = await api.listKbSpaces();
      const allSpaces = sRes.items || [];
      setKbSpaces(allSpaces);
      setSiteArticlesCount(Number(sRes.site_articles_count || 0));

      const scopedSpaces = allSpaces.filter((s: any) => (s.scope || 'tenant') === scopeTab);
      const targetSpace =
        spaceId && scopedSpaces.some((s: any) => s.id === spaceId)
          ? spaceId
          : scopedSpaces[0]?.id || '';
      setActiveSpaceId(targetSpace);

      if (scopeTab === 'site') {
        const [dRes, aRes] = await Promise.all([
          targetSpace ? api.listKbDocuments(targetSpace, q, 'site') : Promise.resolve({ items: [] }),
          api.listSiteKbArticles(mod, q),
        ]);
        setKbDocs(dRes.items || []);
        setSiteArticles(aRes.items || []);
      } else {
        const dRes = targetSpace
          ? await api.listKbDocuments(targetSpace, q, scopeTab)
          : { items: [] };
        setKbDocs(dRes.items || []);
      }
    } catch (err: any) {
      setNotice(err?.message || '读取知识库失败');
    } finally {
      setKbLoading(false);
    }
  };

  useEffect(() => {
    loadFiles('');
  }, []);

  useEffect(() => {
    if (subTab === 'memory') loadMemories();
  }, [subTab, memFilter]);

  useEffect(() => {
    if (subTab !== 'kb' || !kbEnabled) return;
    const timer = window.setTimeout(() => {
      loadKb(kbScopeTab, '', kbQuery, siteModule);
    }, kbQuery ? 260 : 0);
    return () => window.clearTimeout(timer);
  }, [subTab, kbEnabled, kbScopeTab, siteModule, kbQuery]);

  const openFile = async (path: string) => {
    try {
      const res = await api.readFile(path);
      setActiveFile({ path: res.path, content: res.content, dirty: false });
      setMobileShowEditor(true);
    } catch (err: any) {
      setNotice(err?.message || '读取文件失败');
    }
  };

  const saveFile = async () => {
    if (!activeFile) return;
    try {
      await api.writeFile(activeFile.path, activeFile.content);
      setActiveFile({ ...activeFile, dirty: false });
      setNotice(`已保存 ${activeFile.path}`);
      loadFiles(cwd);
    } catch (err: any) {
      setNotice(err?.message || '保存失败');
    }
  };

  const handleNewFile = async () => {
    const name = window.prompt('请输入新建文件名（例如 notes.md）：');
    if (!name || !name.trim()) return;
    const rel = cwd ? `${cwd}/${name.trim()}` : name.trim();
    try {
      await api.writeFile(rel, '');
      await loadFiles(cwd);
      await openFile(rel);
    } catch (err: any) {
      setNotice(err?.message || '创建文件失败');
    }
  };

  const handleNewDir = async () => {
    const name = window.prompt('请输入新建目录名：');
    if (!name || !name.trim()) return;
    const rel = cwd ? `${cwd}/${name.trim()}` : name.trim();
    try {
      await api.mkdir(rel);
      await loadFiles(cwd);
    } catch (err: any) {
      setNotice(err?.message || '创建目录失败');
    }
  };

  const uploadBatch = async (fileList: File[]) => {
    if (!fileList.length) return;
    try {
      const names: string[] = [];
      for (const f of fileList.slice(0, 10)) {
        const res = await api.uploadFile(f, cwd);
        names.push(res.file.path);
      }
      setNotice(`已上传 ${names.length} 个文件：${names.join(', ')}`);
      await loadFiles(cwd);
    } catch (err: any) {
      setNotice(err?.message || '上传失败');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    await uploadBatch(picked);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    await uploadBatch(Array.from(e.dataTransfer.files || []));
  };

  const handleDeleteFile = async (path: string) => {
    if (!window.confirm(`确认删除工作区中的「${path}」？此操作不可恢复。`)) return;
    try {
      await api.deleteFile(path);
      if (activeFile?.path === path) {
        setActiveFile(null);
        setMobileShowEditor(false);
      }
      await loadFiles(cwd);
      setNotice(`已删除 ${path}`);
    } catch (err: any) {
      setNotice(err?.message || '删除失败');
    }
  };

  const handleSearchFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await api.searchFiles(fileQuery.trim());
      setSearchResults(res.items);
    } catch (err: any) {
      setNotice(err?.message || '搜索失败');
    }
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemContent.trim()) return;
    try {
      await api.createMemory(newMemContent.trim(), newMemScope, false);
      setNewMemContent('');
      await loadMemories();
      setNotice('长期记忆已保存，跨引擎（Hermes / Octop / 直连）自动按相关性召回');
    } catch (err: any) {
      setNotice(err?.message || '新增记忆失败');
    }
  };

  const handleDistillFromInput = async () => {
    if (!newMemContent.trim() || distillingMem) return;
    setDistillingMem(true);
    try {
      const res = await api.distillMemory(newMemContent.trim());
      setNewMemContent('');
      await loadMemories();
      setNotice(res.count > 0 ? `已智能提炼并写入 ${res.count} 条去重记忆` : '未检测到需要长期沉淀的新增事实');
    } catch (err: any) {
      setNotice(err?.message || '智能提炼失败');
    } finally {
      setDistillingMem(false);
    }
  };

  const handleToggleAutoExtract = async () => {
    const next = !autoExtractMem;
    setAutoExtractMem(next);
    try {
      await api.saveMemorySettings(next);
      setNotice(next ? '已开启对话自动提炼记忆（去重合并）' : '已暂停对话自动提炼记忆');
    } catch (err: any) {
      setAutoExtractMem(!next);
      setNotice(err?.message || '保存设置失败');
    }
  };

  const handleCreateKbSpace = async () => {
    const scopeLabel = kbScopeTab === 'personal' ? '个人私有' : kbScopeTab === 'site' ? '整站公共' : '租户团队';
    const name = window.prompt(`请输入新建${scopeLabel}知识库空间名称（例如：我的读书笔记 / 客户SOP）：`);
    if (!name || !name.trim()) return;
    try {
      const res = await api.createKbSpace({ name: name.trim(), scope: kbScopeTab, source_type: 'local' });
      const sid = res.item?.id || '';
      setActiveSpaceId(sid);
      await loadKb(kbScopeTab, sid, '');
      setNotice(`已创建${scopeLabel}知识库空间「${name.trim()}」`);
    } catch (err: any) {
      setNotice(err?.message || '新建知识库失败');
    }
  };

  const handleSaveKbDoc = async () => {
    if (!activeDoc || !activeDoc.title.trim()) {
      setNotice('请填写文档标题');
      return;
    }
    const scopedSpaces = kbSpaces.filter((s: any) => (s.scope || 'tenant') === kbScopeTab);
    const sid = activeSpaceId || scopedSpaces[0]?.id;
    if (!sid) {
      setNotice('请先选择一个知识库空间');
      return;
    }
    const tags = activeDoc.tags
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      const isEdit = Boolean(activeDoc.id);
      const res = await api.saveKbDocument({
        space_id: sid,
        doc_id: activeDoc.id || '',
        title: activeDoc.title.trim(),
        content: activeDoc.content,
        tags,
      });
      setActiveDoc({
        id: res.item.id,
        title: res.item.title,
        content: res.item.content || '',
        tags: (res.item.tags || []).join(', '),
        dirty: false,
      });
      setNotice(isEdit ? `已更新知识库文档「${res.item.title}」` : `已入库新文档「${res.item.title}」`);
      await loadKb(kbScopeTab, sid, kbQuery);
    } catch (err: any) {
      setNotice(err?.message || '保存文档失败');
    }
  };

  const handleUploadKbDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const scopedSpaces = kbSpaces.filter((s: any) => (s.scope || 'tenant') === kbScopeTab);
    const sid = activeSpaceId || scopedSpaces[0]?.id;
    if (!sid) {
      setNotice('请先选择知识库空间');
      return;
    }
    try {
      const res = await api.uploadKbDocument(sid, f);
      setNotice(`已导入文档「${res.item?.title || f.name}」至知识库`);
      await loadKb(kbScopeTab, sid, kbQuery);
      if (res.item) {
        setActiveDoc({
          id: res.item.id,
          title: res.item.title,
          content: res.item.content || '',
          tags: (res.item.tags || []).join(', '),
          dirty: false,
        });
      }
    } catch (err: any) {
      setNotice(err?.message || '上传入库失败');
    }
  };

  const handleSyncFeishu = async () => {
    const scopedSpaces = kbSpaces.filter((s: any) => (s.scope || 'tenant') === kbScopeTab);
    const sid = activeSpaceId || scopedSpaces[0]?.id;
    if (!sid) return;
    setSyncingFeishu(true);
    try {
      const res = await api.syncFeishuKb(sid);
      setNotice(`飞书知识库同步完成（共同步 ${res.synced || 0} 篇文档）`);
      await loadKb(kbScopeTab, sid, kbQuery);
    } catch (err: any) {
      setNotice(err?.message || '飞书同步失败（请先在后台绑定飞书 App 凭证与 Space ID）');
    } finally {
      setSyncingFeishu(false);
    }
  };

  const handleSaveSiteArticleToPersonal = async (art: any) => {
    try {
      await api.saveCommunityToPersonalKb({ content_id: art.id });
      setNotice(`已将《${art.title}》转存至「我的个人知识库」，可随时二次批注并在对话中优先召回`);
    } catch (err: any) {
      setNotice(err?.message || '转存到个人知识库失败');
    }
  };

  const breadcrumbs = cwd ? cwd.split('/') : [];

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <h2 className="text-sm font-semibold text-ink">第二大脑</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs">
            <button
              onClick={() => setSubTab('files')}
              className={`px-3.5 py-1 rounded-full transition cursor-pointer ${
                subTab === 'files' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              工作区文件
            </button>
            <button
              onClick={() => setSubTab('memory')}
              className={`px-3.5 py-1 rounded-full transition cursor-pointer ${
                subTab === 'memory' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              长期记忆
            </button>
            {kbEnabled && (
              <button
                onClick={() => setSubTab('kb')}
                className={`px-3.5 py-1 rounded-full transition cursor-pointer ${
                  subTab === 'kb' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                }`}
              >
                知识库
              </button>
            )}
          </div>
        </div>
      </header>

      {notice && (
        <div className="px-6 py-2 bg-brand-soft/60 border-b border-brand/15 flex items-center justify-between text-xs text-ink">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'files' ? (
        <div
          className="flex-1 flex min-h-0 overflow-hidden relative"
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragging(false);
          }}
          onDrop={handleDrop}
        >
          {dragging && (
            <div className="absolute inset-0 z-30 bg-brand-soft/85 border-2 border-dashed border-brand m-3 rounded-3xl flex flex-col items-center justify-center gap-2 pointer-events-none">
              <Upload className="w-8 h-8 text-brand" />
              <div className="text-sm font-semibold text-ink">松开鼠标，上传文件到 workspace/{cwd || ''}</div>
            </div>
          )}

          {/* File Explorer Left */}
          <div
            className={`${
              mobileShowEditor ? 'hidden md:flex' : 'flex'
            } w-full md:w-80 border-r border-line flex-col bg-panel/40 shrink-0`}
          >
            <div className="p-3 border-b border-line space-y-2">
              <div className="flex items-center gap-1.5">
                <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleUpload} />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  上传 / 拖拽
                </button>
                <button
                  onClick={handleNewFile}
                  className="p-1.5 rounded-full border border-line bg-surface text-ink hover:border-brand/40 cursor-pointer"
                  title="新建文件"
                >
                  <FilePlus className="w-4 h-4" />
                </button>
                <button
                  onClick={handleNewDir}
                  className="p-1.5 rounded-full border border-line bg-surface text-ink hover:border-brand/40 cursor-pointer"
                  title="新建文件夹"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSearchFiles} className="relative">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={fileQuery}
                  onChange={(e) => setFileQuery(e.target.value)}
                  placeholder="搜索文件名或内容..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface border border-line rounded-full text-ink focus:outline-none focus:border-brand"
                />
              </form>
              <div className="flex items-center flex-wrap gap-1 text-[11px] text-muted">
                <button onClick={() => loadFiles('')} className="hover:text-brand cursor-pointer">
                  workspace
                </button>
                {breadcrumbs.map((part, idx) => {
                  const full = breadcrumbs.slice(0, idx + 1).join('/');
                  return (
                    <React.Fragment key={full}>
                      <ChevronRight className="w-3 h-3" />
                      <button onClick={() => loadFiles(full)} className="hover:text-brand cursor-pointer">
                        {part}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {searchResults ? (
                <>
                  <div className="px-2 py-1 flex items-center justify-between text-[11px] text-muted">
                    <span>搜索结果（{searchResults.length}）</span>
                    <button onClick={() => setSearchResults(null)} className="text-brand underline cursor-pointer">
                      清除
                    </button>
                  </div>
                  {searchResults.map((item) => (
                    <div key={item.path} onClick={() => openFile(item.path)} className="p-2 rounded-xl hover:bg-subtle cursor-pointer">
                      <div className="text-xs font-medium text-ink truncate">{item.path}</div>
                      {item.snippet && <div className="text-[11px] text-muted truncate mt-0.5">{item.snippet}</div>}
                    </div>
                  ))}
                </>
              ) : files.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted">目录为空，可点击上方上传或直接拖拽文件进来</div>
              ) : (
                files.map((item) => (
                  <div
                    key={item.path}
                    onClick={() => (item.is_dir ? loadFiles(item.path) : openFile(item.path))}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition ${
                      activeFile?.path === item.path
                        ? 'bg-brand-soft text-brand font-medium border border-brand/20'
                        : 'hover:bg-subtle/70 text-ink border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileTypeIcon name={item.name} isDir={item.is_dir} size={18} />
                      <span className="truncate">{item.name}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteFile(item.path);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-muted hover:text-red-500 cursor-pointer"
                      title="删除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* File Editor Right (Responsive on Mobile) */}
          <div className={`${mobileShowEditor ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0`}>
            {!activeFile ? (
              <div className="flex-1 flex items-center justify-center text-xs text-muted px-6 text-center">
                选择左侧工作区文件进行在线预览或编辑，对话中键入 `@` 可直接引用任意目录文件
              </div>
            ) : (
              <>
                <div className="h-12 px-4 border-b border-line flex items-center justify-between gap-2 bg-panel/40 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => setMobileShowEditor(false)}
                      className="md:hidden p-1 rounded-lg text-brand hover:bg-brand-soft cursor-pointer"
                      aria-label="返回文件列表"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-mono text-ink truncate">{activeFile.path}</span>
                    {activeFile.dirty && <span className="text-[10px] text-amber-600 shrink-0">未保存</span>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={downloadFileUrl(activeFile.path)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line text-xs text-muted hover:text-ink"
                    >
                      <Download className="w-3.5 h-3.5" />
                      下载
                    </a>
                    <button
                      onClick={saveFile}
                      disabled={!activeFile.dirty}
                      className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-accent text-surface text-xs font-medium disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      保存
                    </button>
                  </div>
                </div>
                <textarea
                  value={activeFile.content}
                  onChange={(e) => setActiveFile({ ...activeFile, content: e.target.value, dirty: true })}
                  className="flex-1 w-full p-5 bg-surface text-xs font-mono text-ink leading-relaxed focus:outline-none resize-none"
                  spellCheck={false}
                />
              </>
            )}
          </div>
        </div>
      ) : subTab === 'memory' ? (
        /* Long-Term Memory Manager (4-Layer Engine-Independent Memory Hub) */
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-brand-soft/50 border border-brand/20 text-xs">
              <div className="text-ink">
                <span className="font-semibold text-brand">统一记忆中枢（跨引擎零丢失）</span>
                <span className="text-muted ml-2">由 ArgiAI 独立托管，切换 Hermes / Octop / 直连引擎或 Argi IM 均自动精准召回</span>
              </div>
              <button
                type="button"
                onClick={handleToggleAutoExtract}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
                  autoExtractMem
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-surface text-muted border-line'
                }`}
              >
                对话自动提炼：{autoExtractMem ? '已开启' : '已关闭'}
              </button>
            </div>

            <form onSubmit={handleCreateMemory} className="bg-panel border border-line rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Save className="w-3.5 h-3.5 text-muted" />
                写入或智能提炼长期记忆（按相关性精准 Top-K 召回）
              </div>
              <textarea
                rows={2}
                value={newMemContent}
                onChange={(e) => setNewMemContent(e.target.value)}
                placeholder="例如：输出方案时优先给出结论与风险清单；或粘贴一段会议纪要点击右侧「智能提炼」自动拆解去重..."
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={newMemScope}
                  onChange={(e) => setNewMemScope(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-surface border border-line rounded-full text-ink"
                >
                  <option value="personal">个人记忆 (personal · 仅本人可见)</option>
                  <option value="preference">输出偏好 (preference · 仅本人可见)</option>
                  <option value="team">团队共享记忆 (team · 企业共享)</option>
                  <option value="project">项目专属记忆 (project)</option>
                  <option value="bot">数字员工岗位记忆 (bot)</option>
                  <option value="workspace">工作区事实 (workspace)</option>
                </select>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={distillingMem || !newMemContent.trim()}
                    onClick={handleDistillFromInput}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-brand/30 bg-brand-soft/60 text-brand text-xs font-medium hover:bg-brand hover:text-white transition cursor-pointer disabled:opacity-40"
                  >
                    {distillingMem ? '提炼中…' : '智能提炼去重'}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    直接保存
                  </button>
                </div>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: '', label: '全部状态' },
                  { id: 'adopted', label: '已生效' },
                  { id: 'cand', label: '待确认候选' },
                  { id: 'revoked', label: '已撤销' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setMemFilter(f.id)}
                    className={`px-3 py-1 rounded-full border transition cursor-pointer ${
                      memFilter === f.id
                        ? 'bg-brand-soft text-brand border-brand/30 font-semibold'
                        : 'bg-surface border-line text-muted hover:text-ink'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <select
                  value={memScopeFilter}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMemScopeFilter(v);
                    void loadMemories(v);
                  }}
                  className="px-2.5 py-1 text-xs bg-surface border border-line rounded-full text-ink"
                >
                  <option value="">全部层级</option>
                  <option value="personal">个人记忆</option>
                  <option value="preference">输出偏好</option>
                  <option value="project">项目记忆</option>
                  <option value="team">团队记忆</option>
                  <option value="workspace">工作区事实</option>
                  <option value="bot">数字员工记忆</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  value={memQuery}
                  onChange={(e) => setMemQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadMemories()}
                  placeholder="检索记忆关键词..."
                  className="px-3 py-1 text-xs bg-panel border border-line rounded-full text-ink focus:outline-none focus:border-brand"
                />
                <button onClick={() => loadMemories()} className="px-3 py-1 rounded-full border border-line text-xs text-ink cursor-pointer">
                  搜索
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {memories.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                  暂无记忆条目，在上方写入或正常对话后将自动提炼并跨引擎生效
                </div>
              ) : (
                memories.map((m) => (
                  <div key={m.id} className="p-4 rounded-2xl bg-panel/60 border border-line space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-surface border border-line font-medium text-ink">
                          {m.scope === 'personal'
                            ? '个人记忆'
                            : m.scope === 'preference'
                              ? '输出偏好'
                              : m.scope === 'project'
                                ? '项目记忆'
                                : m.scope === 'team' || m.scope === 'workspace'
                                  ? '团队记忆'
                                  : m.scope === 'bot'
                                    ? '数字员工记忆'
                                    : m.scope}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            m.state === 'adopted'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : m.state === 'cand'
                                ? 'bg-brand-soft text-brand'
                                : 'bg-subtle text-muted'
                          }`}
                        >
                          {m.state === 'adopted' ? '已生效' : m.state === 'cand' ? '待确认候选' : '已撤销'}
                        </span>
                        {m.source_ref && (
                          <span className="px-2 py-0.5 rounded-full bg-surface border border-line text-muted font-mono">
                            来源：{m.source_ref.startsWith('session:') ? '对话自动提炼' : m.source_ref.startsWith('file:') ? '文件提炼' : m.source_ref === 'manual' ? '手动写入' : m.source_ref}
                          </span>
                        )}
                        {typeof m.hit_count === 'number' && m.hit_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium">
                            已命中 {m.hit_count} 次
                          </span>
                        )}
                      </div>
                      <span className="text-muted font-mono">{m.updated_at}</span>
                    </div>

                    {editingMemId === m.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editingMemText}
                          onChange={(e) => setEditingMemText(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                        />
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditingMemId('')} className="px-2.5 py-1 text-xs text-muted cursor-pointer">
                            取消
                          </button>
                          <button
                            onClick={async () => {
                              await api.updateMemory(m.id, { content: editingMemText });
                              setEditingMemId('');
                              loadMemories();
                            }}
                            className="px-3.5 py-1 rounded-full bg-accent text-surface text-xs cursor-pointer"
                          >
                            保存修改
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-ink whitespace-pre-wrap leading-relaxed">{m.content}</div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-1 text-xs">
                      <button
                        onClick={() => {
                          setEditingMemId(m.id);
                          setEditingMemText(m.content);
                        }}
                        className="text-muted hover:text-ink cursor-pointer"
                      >
                        编辑
                      </button>
                      {m.state === 'cand' && (
                        <button
                          onClick={async () => {
                            await api.adoptMemory(m.id);
                            loadMemories();
                          }}
                          className="inline-flex items-center gap-1 text-emerald-600 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          采纳
                        </button>
                      )}
                      {m.state === 'adopted' && (
                        <button
                          onClick={async () => {
                            await api.revokeMemory(m.id);
                            loadMemories();
                          }}
                          className="text-amber-600 cursor-pointer"
                        >
                          撤销
                        </button>
                      )}
                      {m.state === 'revoked' && (
                        <button
                          onClick={async () => {
                            await api.restoreMemory(m.id);
                            loadMemories();
                          }}
                          className="inline-flex items-center gap-1 text-brand cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          恢复
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          await api.deleteMemory(m.id);
                          loadMemories();
                        }}
                        className="text-muted hover:text-red-500 cursor-pointer"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        /* 3-Tier Knowledge Base: Personal / Tenant Team / Site-Wide (incl. 282 Community Articles) */
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* 3-Tier Scope Bar */}
          <div className="px-4 py-2.5 border-b border-line bg-panel/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: 'personal' as const, label: '个人知识库（私有）' },
                { id: 'tenant' as const, label: '团队知识库（共享）' },
                { id: 'site' as const, label: `整站知识库（含 ${siteArticlesCount || 282} 篇）` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setKbScopeTab(t.id);
                    setKbQuery('');
                    setActiveDoc(null);
                    setActiveSiteArticle(null);
                  }}
                  className={`px-3 py-1 rounded-full border transition cursor-pointer ${
                    kbScopeTab === t.id
                      ? 'bg-brand-soft text-brand border-brand/30 font-semibold'
                      : 'bg-surface border-line text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-muted">
              {kbScopeTab === 'personal'
                ? '仅本人可见，支持上传笔记与社区收藏，对话时由 AI 优先召回'
                : kbScopeTab === 'tenant'
                  ? '本租户成员共享的企业文档与飞书知识库'
                  : '全站公共文档与阿吉社区全部已发布文章实时纳入 AI 对话召回'}
            </span>
          </div>

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div className="w-full md:w-84 border-r border-line flex flex-col bg-panel/40 shrink-0">
              <div className="p-3 border-b border-line space-y-2">
                {kbScopeTab !== 'site' ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={activeSpaceId}
                        onChange={(e) => {
                          setActiveSpaceId(e.target.value);
                          loadKb(kbScopeTab, e.target.value, kbQuery);
                        }}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink"
                      >
                        {kbSpaces
                          .filter((s: any) => (s.scope || 'tenant') === kbScopeTab)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.doc_count || 0})
                            </option>
                          ))}
                      </select>
                      <button
                        onClick={handleCreateKbSpace}
                        className="p-1.5 rounded-xl border border-line bg-surface text-muted hover:text-brand cursor-pointer"
                        title="新建知识库空间"
                      >
                        <FolderPlus className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input ref={kbUploadRef} type="file" accept=".md,.txt,.json,.csv,.html,.xml" className="hidden" onChange={handleUploadKbDoc} />
                      <button
                        onClick={() => setActiveDoc({ title: '', content: '', tags: '', dirty: true })}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        新建文档
                      </button>
                      <button
                        onClick={() => kbUploadRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-full border border-line bg-surface text-xs text-ink hover:border-brand/40 cursor-pointer inline-flex items-center gap-1"
                        title="导入本地文本/Markdown文件"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        导入
                      </button>
                      {kbScopeTab === 'tenant' && (
                        <button
                          onClick={handleSyncFeishu}
                          disabled={syncingFeishu}
                          className="px-2.5 py-1.5 rounded-full border border-line bg-surface text-xs text-brand hover:border-brand/40 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                          title="同步飞书开放平台知识库/云文档"
                        >
                          <FeishuBrandIcon size={14} />
                          飞书
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap gap-1 text-[11px]">
                    {[
                      { id: '', label: '全部板块' },
                      { id: 'community', label: '阿吉社区' },
                      { id: 'learning', label: 'AI 学习' },
                      { id: 'capabilities', label: 'AI 能力' },
                      { id: 'hardware', label: 'AI 硬件' },
                      { id: 'creation', label: '阿吉创作' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setSiteModule(m.id)}
                        className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                          siteModule === m.id ? 'bg-brand-soft text-brand border-brand/30 font-semibold' : 'bg-surface border-line text-muted'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadKb(kbScopeTab, activeSpaceId, kbQuery, siteModule);
                  }}
                  className="relative"
                >
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={kbQuery}
                    onChange={(e) => setKbQuery(e.target.value)}
                    placeholder={kbScopeTab === 'site' ? '搜索全站 282 篇文章与公共文档...' : '全文检索当前知识库...'}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface border border-line rounded-full text-ink focus:outline-none focus:border-brand"
                  />
                </form>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {kbLoading ? (
                  <div className="py-10 text-center text-xs text-muted px-4">正在加载知识库...</div>
                ) : kbScopeTab === 'site' ? (
                  <>
                    {kbDocs.length === 0 && siteArticles.length === 0 ? (
                      <div className="py-10 text-center text-xs text-muted px-4">未找到匹配的整站文章或公共文档</div>
                    ) : null}
                    {kbDocs.map((d) => (
                      <div
                        key={d.id}
                        onClick={() => {
                          setActiveSiteArticle(null);
                          setActiveDoc({
                            id: d.id,
                            title: d.title,
                            content: d.content || '',
                            tags: Array.isArray(d.tags) ? d.tags.join(', ') : '',
                            dirty: false,
                            readonly: true,
                          });
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition space-y-1 ${
                          activeDoc?.id === d.id ? 'bg-brand-soft/60 border-brand/30' : 'bg-surface border-line hover:border-brand/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-ink truncate">{d.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-brand-soft text-brand shrink-0">公共文档</span>
                        </div>
                      </div>
                    ))}
                    {siteArticles.map((a) => (
                      <div
                        key={a.id}
                        onClick={() => {
                          setActiveDoc(null);
                          setActiveSiteArticle(a);
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition space-y-1 ${
                          activeSiteArticle?.id === a.id ? 'bg-brand-soft/60 border-brand/30' : 'bg-surface border-line hover:border-brand/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <BookOpen className="w-3.5 h-3.5 text-brand shrink-0" />
                            <span className="text-xs font-medium text-ink truncate">{a.title}</span>
                          </div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-panel text-muted shrink-0">{a.kind}</span>
                        </div>
                        {a.summary && <div className="text-[11px] text-muted line-clamp-1">{a.summary}</div>}
                      </div>
                    ))}
                  </>
                ) : kbDocs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted px-4">
                    {kbScopeTab === 'personal'
                      ? '你的个人知识库还是空的，点击「新建文档」「导入」或去「整站知识库」一键转存喜欢的文章'
                      : '当前团队知识库暂无文档，点击「新建文档」「导入」或「飞书」同步企业资料'}
                  </div>
                ) : (
                  kbDocs.map((d) => (
                    <div
                      key={d.id}
                      onClick={() =>
                        setActiveDoc({
                          id: d.id,
                          title: d.title,
                          content: d.content || '',
                          tags: Array.isArray(d.tags) ? d.tags.join(', ') : '',
                          dirty: false,
                        })
                      }
                      className={`group p-2.5 rounded-xl border cursor-pointer transition space-y-1 ${
                        activeDoc?.id === d.id
                          ? 'bg-brand-soft/60 border-brand/30'
                          : 'bg-surface border-line hover:border-brand/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BookOpen className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span className="text-xs font-medium text-ink truncate">{d.title}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-panel text-muted shrink-0">
                          {d.source_type === 'feishu' && <FeishuBrandIcon size={11} />}
                          {d.source_type === 'feishu' ? '飞书' : d.source_type === 'community' ? '社区收藏' : '本地'}
                        </span>
                      </div>
                      {Array.isArray(d.tags) && d.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {d.tags.slice(0, 3).map((t: string) => (
                            <span key={t} className="text-[10px] px-1.5 py-0.2 rounded bg-panel text-muted">
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="hidden md:flex flex-1 flex-col min-w-0">
              {activeSiteArticle ? (
                <>
                  <div className="p-4 border-b border-line bg-panel/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-ink truncate">{activeSiteArticle.title}</div>
                      <div className="text-[11px] text-muted mt-0.5">
                        整站知识库实时索引 · {activeSiteArticle.kind} · {activeSiteArticle.route}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleSaveSiteArticleToPersonal(activeSiteArticle)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        转存到我的个人知识库
                      </button>
                      <a
                        href={activeSiteArticle.route}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-full border border-line text-xs text-brand hover:bg-brand-soft"
                      >
                        查看原文 ↗
                      </a>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6 space-y-3">
                    {activeSiteArticle.summary && (
                      <div className="p-3.5 rounded-xl bg-brand-soft/40 border border-brand/20 text-xs text-ink leading-relaxed">
                        {activeSiteArticle.summary}
                      </div>
                    )}
                    <pre className="text-xs text-ink whitespace-pre-wrap leading-relaxed font-sans">
                      {activeSiteArticle.content_text}
                    </pre>
                  </div>
                </>
              ) : !activeDoc ? (
                <div className="flex-1 flex items-center justify-center text-xs text-muted px-6 text-center">
                  {kbScopeTab === 'site'
                    ? '选择左侧整站知识库文章在线阅读，支持一键转存到你的个人私有知识库；所有文章已自动接入工作台 AI 对话召回'
                    : '选择左侧知识库文档查看或编辑，支持 Markdown 编写、本地文件导入与 AI 对话自动召回'}
                </div>
              ) : (
                <>
                  <div className="p-3.5 border-b border-line bg-panel/40 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex-1 flex flex-wrap items-center gap-2 min-w-0">
                      <input
                        value={activeDoc.title}
                        readOnly={activeDoc.readonly}
                        onChange={(e) => setActiveDoc({ ...activeDoc, title: e.target.value, dirty: true })}
                        placeholder="输入知识库文档标题..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-semibold bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                      />
                      <input
                        value={activeDoc.tags}
                        readOnly={activeDoc.readonly}
                        onChange={(e) => setActiveDoc({ ...activeDoc, tags: e.target.value, dirty: true })}
                        placeholder="标签（逗号分隔）"
                        className="w-44 px-3 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                      />
                    </div>
                    {!activeDoc.readonly && (
                      <div className="flex items-center gap-2">
                        {activeDoc.id && (
                          <button
                            onClick={async () => {
                              if (!window.confirm(`确认删除文档「${activeDoc.title}」？`)) return;
                              await api.deleteKbDocument(activeDoc.id!);
                              setActiveDoc(null);
                              await loadKb(kbScopeTab, activeSpaceId, kbQuery);
                              setNotice('文档已删除');
                            }}
                            className="px-3 py-1 rounded-full border border-red-500/30 text-red-600 text-xs cursor-pointer"
                          >
                            删除
                          </button>
                        )}
                        <button
                          onClick={handleSaveKbDoc}
                          className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          保存文档
                        </button>
                      </div>
                    )}
                  </div>
                  <textarea
                    value={activeDoc.content}
                    readOnly={activeDoc.readonly}
                    onChange={(e) => setActiveDoc({ ...activeDoc, content: e.target.value, dirty: true })}
                    placeholder="支持 Markdown 与纯文本知识库内容..."
                    className="flex-1 w-full p-5 bg-surface text-xs font-mono text-ink leading-relaxed focus:outline-none resize-none"
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
