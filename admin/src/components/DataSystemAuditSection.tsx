import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Brain,
  Check,
  Database,
  Download,
  FileText,
  Folder,
  FolderPlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react';
import { adminApi, type AuthMe, type TenantItem } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatBytes, formatTime, Modal, SectionHeader } from './UiKit';
import { InfraIcon } from './EcosystemIcons';

export const DataAssetsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  tenants: TenantItem[];
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, tenants, onToast }) => {
  const [tab, setTab] = useState<'memories' | 'files' | 'community'>('memories');
  const tid = scopeTenant === '*' ? undefined : scopeTenant;

  // Memories state
  const [memories, setMemories] = useState<any[]>([]);
  const [mState, setMState] = useState('');
  const [mQuery, setMQuery] = useState('');
  const [memModal, setMemModal] = useState(false);
  const [mTenant, setMTenant] = useState(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
  const [mScope, setMScope] = useState('personal');
  const [mContent, setMContent] = useState('');

  // Files state
  const [fileTenant, setFileTenant] = useState(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
  const [curDir, setCurDir] = useState('');
  const [fileRoot, setFileRoot] = useState('');
  const [files, setFiles] = useState<any[]>([]);
  const [editingFile, setEditingFile] = useState<{ path: string; content: string; isNew?: boolean } | null>(null);

  // Community state
  const [bookmarks, setBookmarks] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);

  useEffect(() => {
    const resolved = scopeTenant !== '*' ? scopeTenant : me.tenant_id;
    setMTenant(resolved);
    setFileTenant(resolved);
    setCurDir('');
  }, [scopeTenant, me.tenant_id]);

  const loadMemories = async () => {
    const res = await adminApi.listMemories({ tenant_id: tid, state: mState || undefined, q: mQuery });
    setMemories(res.items);
  };

  const loadFiles = async (dir = curDir, targetT = fileTenant) => {
    const res = await adminApi.listFiles({ tenant_id: targetT, path: dir });
    setFiles(res.items);
    setFileRoot(res.root);
    setCurDir(res.path);
  };

  const loadCommunity = async () => {
    const res = await adminApi.communityRecords(tid);
    setBookmarks(res.bookmarks || []);
    setEnrollments(res.enrollments || []);
  };

  useEffect(() => {
    (async () => {
      try {
        if (tab === 'memories') await loadMemories();
        else if (tab === 'files') await loadFiles(curDir, fileTenant);
        else await loadCommunity();
      } catch (err: any) {
        onToast(err?.message || '加载数据资产失败', false);
      }
    })();
  }, [tab, scopeTenant, mState, fileTenant]);

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createMemory({ tenant_id: mTenant, scope: mScope, content: mContent.trim() });
      onToast('已新增长期记忆');
      setMemModal(false);
      setMContent('');
      await loadMemories();
    } catch (err: any) {
      onToast(err?.message || '新增记忆失败', false);
    }
  };

  const handleSaveFile = async () => {
    if (!editingFile || !editingFile.path.trim()) return;
    try {
      await adminApi.writeFile({
        tenant_id: fileTenant,
        path: editingFile.path.trim(),
        content: editingFile.content,
      });
      onToast(`文件 ${editingFile.path} 已写入租户 ${fileTenant} 沙箱`);
      setEditingFile(null);
      await loadFiles(curDir, fileTenant);
    } catch (err: any) {
      onToast(err?.message || '保存文件失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="数据资产与租户隔离存储管理"
        subtitle="集中管理第二大脑长期记忆、各租户物理隔离工作区文件沙箱以及阿吉社区收藏与活动报名数据"
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'memories', label: '第二大脑长期记忆', icon: Brain },
          { id: 'files', label: '租户隔离工作区文件', icon: Folder },
          { id: 'community', label: '社区收藏与报名记录', icon: Bookmark },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Memories */}
      {tab === 'memories' && (
        <Card
          title="长期记忆库"
          right={
            <button type="button" onClick={() => setMemModal(true)} className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              新增记忆
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={mQuery}
                onChange={(e) => setMQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadMemories()}
                placeholder="检索记忆正文..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
            <select value={mState} onChange={(e) => setMState(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
              <option value="">全部状态</option>
              <option value="adopted">已采用 (adopted)</option>
              <option value="cand">候选 (cand)</option>
              <option value="revoked">已撤销 (revoked)</option>
            </select>
            <button type="button" onClick={loadMemories} className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink cursor-pointer">查询</button>
          </div>

          {memories.length === 0 ? (
            <EmptyState text="暂无长期记忆条目" />
          ) : (
            <div className="space-y-2.5">
              {memories.map((m) => (
                <div key={m.id} className="p-3.5 rounded-xl bg-panel border border-line flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge tone={m.state === 'adopted' ? 'green' : m.state === 'cand' ? 'blue' : 'amber'}>{m.state}</Badge>
                      <Badge tone="brand">{m.scope}</Badge>
                      <span className="text-[10px] font-mono text-muted">租户: {m.tenant_id} · @{m.owner_id} · {formatTime(m.updated_at)}</span>
                    </div>
                    <p className="text-xs text-ink whitespace-pre-wrap">{m.content}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {m.state === 'cand' && (
                      <button type="button" onClick={async () => { await adminApi.memoryAction(m.id, 'adopt'); onToast('已采纳记忆'); await loadMemories(); }} title="采纳" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 cursor-pointer">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {m.state === 'adopted' && (
                      <button type="button" onClick={async () => { await adminApi.memoryAction(m.id, 'revoke'); onToast('已撤销记忆'); await loadMemories(); }} title="撤销" className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-500/10 cursor-pointer">
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {m.state === 'revoked' && (
                      <button type="button" onClick={async () => { await adminApi.memoryAction(m.id, 'restore'); onToast('已恢复记忆'); await loadMemories(); }} title="恢复" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 cursor-pointer">
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('确认永久删除该条记忆？')) return;
                        await adminApi.deleteMemory(m.id);
                        onToast('已删除记忆');
                        await loadMemories();
                      }}
                      title="删除"
                      className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 2. Tenant Isolated Files */}
      {tab === 'files' && (
        <Card
          title="租户隔离工作区文件浏览器"
          subtitle={`物理根路径：${fileRoot || '/workspace'} · 当前目录：/${curDir}`}
          right={
            <div className="flex items-center gap-2 flex-wrap">
              {me.is_super_admin && (
                <select value={fileTenant} onChange={(e) => { setFileTenant(e.target.value); setCurDir(''); }} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>租户：{t.name} ({t.slug})</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={async () => {
                  const name = window.prompt('输入新建目录名：');
                  if (!name?.trim()) return;
                  const rel = curDir ? `${curDir}/${name.trim()}` : name.trim();
                  await adminApi.mkdir({ tenant_id: fileTenant, path: rel });
                  onToast(`已新建目录 ${rel}`);
                  await loadFiles(curDir, fileTenant);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-line text-ink hover:bg-subtle cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                新建目录
              </button>
              <button
                type="button"
                onClick={() => setEditingFile({ path: curDir ? `${curDir}/note.md` : 'note.md', content: '', isNew: true })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新建文件
              </button>
            </div>
          }
        >
          {curDir && (
            <div className="mb-3">
              <button
                type="button"
                onClick={() => {
                  const parent = curDir.split('/').slice(0, -1).join('/');
                  loadFiles(parent, fileTenant);
                }}
                className="text-xs text-brand hover:underline cursor-pointer"
              >
                ← 返回上一级目录
              </button>
            </div>
          )}

          {files.length === 0 ? (
            <EmptyState text="当前工作区目录为空" />
          ) : (
            <div className="divide-y divide-line">
              {files.map((f) => (
                <div key={f.path} className="py-2.5 flex items-center justify-between gap-3 hover:bg-panel/60 px-2 rounded-lg">
                  <button
                    type="button"
                    onClick={async () => {
                      if (f.is_dir) {
                        await loadFiles(f.path, fileTenant);
                      } else {
                        try {
                          const data = await adminApi.readFile(f.path, fileTenant);
                          setEditingFile({ path: f.path, content: data.content || '' });
                        } catch (err: any) {
                          onToast(err?.message || '该文件不可按文本预览', false);
                        }
                      }
                    }}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    {f.is_dir ? <Folder className="w-4 h-4 text-amber-500 shrink-0" /> : <FileText className="w-4 h-4 text-brand shrink-0" />}
                    <span className="text-xs font-medium text-ink truncate">{f.name}</span>
                  </button>
                  <div className="flex items-center gap-3 shrink-0 text-[11px] text-muted">
                    <span className="font-mono">{f.is_dir ? '目录' : formatBytes(f.size)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`确认删除 ${f.path}？`)) return;
                        await adminApi.deleteFile(f.path, fileTenant);
                        onToast(`已删除 ${f.path}`);
                        await loadFiles(curDir, fileTenant);
                      }}
                      className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 3. Community Records */}
      {tab === 'community' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <Card title={`阿吉社区收藏记录 (${bookmarks.length})`}>
            {bookmarks.length === 0 ? <EmptyState text="暂无社区收藏记录" /> : (
              <div className="space-y-2">
                {bookmarks.map((b, idx) => (
                  <div key={`${b.route}-${idx}`} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">{b.title}</div>
                      <div className="text-[10px] text-muted font-mono">{b.route} · @{b.username} ({b.tenant_id})</div>
                    </div>
                    <Badge tone="brand">{b.kind || '收藏'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={`阿吉社区活动/课程报名 (${enrollments.length})`}>
            {enrollments.length === 0 ? <EmptyState text="暂无报名记录" /> : (
              <div className="space-y-2">
                {enrollments.map((e, idx) => (
                  <div key={`${e.route}-${idx}`} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">{e.title}</div>
                      <div className="text-[10px] text-muted font-mono">{e.route} · @{e.username} ({e.tenant_id})</div>
                      {e.note && <div className="text-[11px] text-muted mt-0.5">{e.note}</div>}
                    </div>
                    <Badge tone="green">{e.state || '已报名'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Create Memory Modal */}
      <Modal open={memModal} title="后台新增长期记忆" onClose={() => setMemModal(false)}>
        <form onSubmit={handleCreateMemory} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">归属租户</label>
              <select value={mTenant} disabled={!me.is_super_admin} onChange={(e) => setMTenant(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">记忆范围</label>
              <select value={mScope} onChange={(e) => setMScope(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="personal">personal（个人）</option>
                <option value="workspace">workspace（工作区）</option>
                <option value="preference">preference（偏好）</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">记忆内容 *</label>
            <textarea rows={4} required value={mContent} onChange={(e) => setMContent(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMemModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存</button>
          </div>
        </form>
      </Modal>

      {/* Edit File Modal */}
      <Modal open={Boolean(editingFile)} title={editingFile?.isNew ? '新建工作区文件' : `编辑文件：${editingFile?.path}`} onClose={() => setEditingFile(null)} wide>
        {editingFile && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">相对路径</label>
              <input
                value={editingFile.path}
                disabled={!editingFile.isNew}
                onChange={(e) => setEditingFile({ ...editingFile, path: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">文本内容</label>
              <textarea
                rows={12}
                value={editingFile.content}
                onChange={(e) => setEditingFile({ ...editingFile, content: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingFile(null)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
              <button type="button" onClick={handleSaveFile} className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Save className="w-3.5 h-3.5" />
                写入沙箱
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const SystemSection: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onToast }) => {
  const [data, setData] = useState<any>(null);
  const [secMetrics, setSecMetrics] = useState<any>(null);
  const [tableCounts, setTableCounts] = useState<Record<string, number>>({});
  const [maxParallel, setMaxParallel] = useState(4);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [res, ov, sec] = await Promise.all([
        adminApi.systemSettings(),
        me.is_super_admin ? adminApi.overview().catch(() => null) : Promise.resolve(null),
        me.is_super_admin ? adminApi.getSecurityMetrics().catch(() => null) : Promise.resolve(null),
      ]);
      setData(res);
      setSecMetrics(sec);
      setMaxParallel(res.max_parallel || 4);
      if (ov?.table_counts) setTableCounts(ov.table_counts);
    } catch (err: any) {
      onToast(err?.message || '加载系统配置失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const db = data?.db_info || {};
  const canManage = me.is_super_admin || me.permissions.includes('capability.manage');

  return (
    <div className="space-y-5">
      <SectionHeader
        title="系统运维、MySQL 存储与 JWT 令牌治理"
        subtitle="实时观测数据库引擎健康度、并发调度上限、系统配置表（自动脱敏）以及已吊销令牌黑名单"
        actions={
          <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="数据库引擎与持久化状态" right={<Badge tone="green"><InfraIcon kind="mysql" size={14} />{db.engine || 'MySQL'} {db.version || ''}</Badge>}>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-panel border border-line">
              <div className="text-[11px] text-muted">数据库引擎</div>
              <div className="font-bold text-ink mt-0.5 font-mono">{db.engine} ({db.dialect})</div>
            </div>
            <div className="p-3 rounded-xl bg-panel border border-line">
              <div className="text-[11px] text-muted">数据库实例</div>
              <div className="font-bold text-ink mt-0.5 font-mono truncate">{db.database}</div>
            </div>
            <div className="p-3 rounded-xl bg-panel border border-line">
              <div className="text-[11px] text-muted">数据库主机</div>
              <div className="font-bold text-ink mt-0.5 font-mono">{db.host}</div>
            </div>
            <div className="p-3 rounded-xl bg-panel border border-line">
              <div className="text-[11px] text-muted">Schema 版本 / 当前活跃 Run</div>
              <div className="font-bold text-ink mt-0.5 font-mono">
                {db.schema_version ? `v${db.schema_version}` : '—'} · {data?.active_runs ?? 0} 运行中
              </div>
            </div>
          </div>
        </Card>

        <Card title="并发执行调度参数">
          <div className="space-y-3">
            <p className="text-xs text-muted">控制后端全局并行执行的 Agent Run 最大线程数，同时受各租户独立配额限制。</p>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                max={32}
                disabled={!canManage}
                value={maxParallel}
                onChange={(e) => setMaxParallel(Number(e.target.value) || 1)}
                className="w-28 px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
              />
              {canManage && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.updateSystemSettings({ max_parallel: maxParallel });
                    onToast(`全局并发上限已调整为 ${maxParallel}`);
                    await load();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存生效
                </button>
              )}
            </div>
          </div>
        </Card>
      </div>

      {me.is_super_admin && secMetrics && (
        <Card
          title="高并发限流与防恶意攻击实时防护（Nginx 边缘 + FastAPI 应用双层）"
          subtitle={`分级滑动窗口：认证 ${secMetrics.rules?.auth?.limit ?? 15}/min · AI 算力 ${secMetrics.rules?.llm?.limit ?? 30}/min · 写入 ${secMetrics.rules?.write?.limit ?? 60}/min · 通用 API ${secMetrics.rules?.api?.limit ?? 300}/min；连续失败 ${secMetrics.brute_force?.max_failures ?? 6} 次锁定 ${secMetrics.brute_force?.lock_seconds ?? 180}s`}
          right={
            <div className="flex items-center gap-2">
              <Badge tone={secMetrics.enforced ? 'green' : 'amber'}>
                {secMetrics.enforced ? '防护生效中' : '测试模式'}
              </Badge>
              {(secMetrics.brute_force?.active_locks?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await adminApi.unlockSecurityLocks();
                    onToast(`已解除 ${res.unlocked} 条登录锁定`);
                    setSecMetrics(res.metrics);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs bg-amber-600 text-white font-medium cursor-pointer"
                >
                  一键解除锁定 ({secMetrics.brute_force.active_locks.length})
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">累计已检请求</div>
                <div className="text-base font-bold text-ink mt-0.5 font-mono">{secMetrics.stats?.total_checked ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">429 限流拦截</div>
                <div className="text-base font-bold text-amber-600 mt-0.5 font-mono">{secMetrics.stats?.rate_limited ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">防爆破登录锁定</div>
                <div className="text-base font-bold text-red-600 mt-0.5 font-mono">{secMetrics.stats?.brute_force_locked ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line">
                <div className="text-[11px] text-muted">413 异常大包拦截</div>
                <div className="text-base font-bold text-ink mt-0.5 font-mono">{secMetrics.stats?.payload_too_large ?? 0}</div>
              </div>
            </div>

            {(secMetrics.recent_blocks || []).length > 0 ? (
              <div className="overflow-x-auto border border-line rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-muted border-b border-line bg-panel/60">
                      <th className="px-3 py-2 font-medium">时间</th>
                      <th className="px-3 py-2 font-medium">规则</th>
                      <th className="px-3 py-2 font-medium">来源 IP</th>
                      <th className="px-3 py-2 font-medium">路径 / 详情</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {secMetrics.recent_blocks.slice(0, 10).map((b: any, i: number) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 text-muted whitespace-nowrap">{formatTime(b.at)}</td>
                        <td className="px-3 py-1.5 font-mono"><Badge tone="red">{b.kind}</Badge></td>
                        <td className="px-3 py-1.5 font-mono text-ink">{b.ip}</td>
                        <td className="px-3 py-1.5 text-muted">{b.path} · {b.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-[11px] text-muted">近期暂无异常拦截记录，请求体保护上限：普通 JSON {secMetrics.max_json_body_mb}MB / 上传 {secMetrics.max_upload_body_mb}MB。</div>
            )}
          </div>
        </Card>
      )}

      <Card
        title={`已吊销 JWT 令牌黑名单 (${data?.revoked_tokens?.length || 0})`}
        subtitle="主动登出或管理员撤销的 JWT jti 均持久化落库，容器重启后原令牌依然失效"
        right={
          canManage && (
            <button
              type="button"
              onClick={async () => {
                const res = await adminApi.purgeRevokedTokens();
                onToast(`已清理 ${res.purged} 条过期吊销记录`);
                await load();
              }}
              className="px-3 py-1.5 rounded-xl text-xs border border-line text-ink hover:bg-subtle cursor-pointer"
            >
              清理已过期记录
            </button>
          )
        }
      >
        {!(data?.revoked_tokens?.length) ? (
          <EmptyState text="当前黑名单为空" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-muted border-b border-line">
                  <th className="pb-2 font-medium">JWT ID (jti)</th>
                  <th className="pb-2 font-medium">用户 / 租户</th>
                  <th className="pb-2 font-medium">吊销原因</th>
                  <th className="pb-2 font-medium">吊销时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.revoked_tokens.map((t: any) => (
                  <tr key={t.jti}>
                    <td className="py-2 font-mono text-ink">{t.jti}</td>
                    <td className="py-2 font-mono text-muted">{t.username || '—'} ({t.tenant_id || '—'})</td>
                    <td className="py-2"><Badge>{t.reason || 'logout'}</Badge></td>
                    <td className="py-2 text-muted">{formatTime(t.revoked_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {me.is_super_admin && Object.keys(tableCounts).length > 0 && (
        <Card
          title={`数据库全表实时行数监控（共 ${Object.keys(tableCounts).length} 张表）`}
          subtitle={`${db.engine || 'MySQL'} · 库名 ${db.database || 'argiai'} · 主机 ${db.host || ''}`}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 max-h-96 overflow-y-auto pr-1">
            {Object.entries(tableCounts).map(([tbl, cnt]) => (
              <div key={tbl} className="p-2.5 rounded-xl bg-panel border border-line">
                <div className="text-[11px] font-mono text-muted truncate" title={tbl}>{tbl}</div>
                <div className="text-base font-bold text-ink mt-0.5 font-mono">{cnt}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {me.is_super_admin && (data?.settings?.length || 0) > 0 && (
        <Card title="系统配置表键值总览（敏感密钥已自动脱敏）">
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-muted border-b border-line">
                  <th className="pb-2 font-medium">分组</th>
                  <th className="pb-2 font-medium">配置键</th>
                  <th className="pb-2 font-medium">值</th>
                  <th className="pb-2 font-medium">更新时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.settings.map((s: any, idx: number) => (
                  <tr key={`${s.group}-${s.key}-${idx}`}>
                    <td className="py-2 font-mono text-brand">{s.group}</td>
                    <td className="py-2 font-mono text-ink">{s.key}</td>
                    <td className="py-2 font-mono text-[11px] text-muted max-w-md truncate">
                      {typeof s.value === 'string' ? s.value : JSON.stringify(s.value)}
                    </td>
                    <td className="py-2 text-muted whitespace-nowrap">{formatTime(s.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

export const AuditLogsSection: React.FC<{
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ scopeTenant, onToast }) => {
  const PAGE_SIZE = 30;
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [targetType, setTargetType] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await adminApi.listAuditLogs({
        tenant_id: scopeTenant === '*' ? undefined : scopeTenant,
        target_type: targetType || undefined,
        q,
        limit: PAGE_SIZE,
        offset: (targetPage - 1) * PAGE_SIZE,
      });
      setItems(res.items || []);
      setTotal(Number(res.total ?? (res.items || []).length));
    } catch (err: any) {
      onToast(err?.message || '加载审计日志失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    void load(1);
  }, [scopeTenant, targetType]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `argiai-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`已导出当前页 ${items.length} 条操作审计日志`);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="全量后台操作审计日志"
        subtitle={`完整追踪登录、多租户变更、用户权限授权、能力开关切换、安全策略调整与数据治理记录（共 ${total} 条）`}
        actions={
          <>
            <button type="button" onClick={exportJson} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              导出 JSON
            </button>
            <button type="button" onClick={() => load(page)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1);
                  void load(1);
                }
              }}
              placeholder="搜索摘要、操作人、动作码或目标 ID..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <select value={targetType} onChange={(e) => setTargetType(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
            <option value="">全部对象类型</option>
            <option value="tenant">租户 (tenant)</option>
            <option value="user">用户 (user)</option>
            <option value="role">角色 (role)</option>
            <option value="feature">能力开关 (feature)</option>
            <option value="approval">高危审批 (approval)</option>
            <option value="model">模型通道 (model)</option>
            <option value="skill">技能 (skill)</option>
            <option value="mcp">MCP 服务 (mcp)</option>
            <option value="hermes">Hermes 参数 (hermes)</option>
            <option value="session">会话 (session)</option>
            <option value="task">任务 (task)</option>
            <option value="memory">记忆 (memory)</option>
            <option value="file">文件 (file)</option>
            <option value="system">系统配置 (system)</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              void load(1);
            }}
            className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink cursor-pointer"
          >
            查询
          </button>
        </div>

        {loading && items.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted">正在加载操作审计日志…</div>
        ) : items.length === 0 ? (
          <EmptyState text="暂无审计日志记录" />
        ) : (
          <>
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-muted border-b border-line bg-panel/60">
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">时间</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">操作人 / IP</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">动作 / 租户</th>
                    <th className="px-4 py-2.5 font-medium">操作摘要与目标</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((a) => (
                    <tr key={a.id} className="hover:bg-panel/60">
                      <td className="px-4 py-3 text-muted whitespace-nowrap font-mono text-[11px]">{formatTime(a.created_at)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-ink">@{a.actor_username}</div>
                        <div className="text-[10px] text-muted font-mono">{a.actor_role} · {a.ip || 'local'}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge tone="brand">{a.action}</Badge>
                        <div className="text-[10px] text-muted font-mono mt-0.5">{a.tenant_id}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-ink leading-relaxed">{a.summary}</div>
                        <div className="text-[10px] text-muted font-mono mt-0.5">
                          {a.target_type}{a.target_id ? `:${a.target_id}` : ''}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="mt-4 pt-3 border-t border-line flex items-center justify-between gap-2 text-xs text-muted">
                <span>
                  第 {page} / {totalPages} 页 · 共 {total} 条
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => {
                      const next = Math.max(1, page - 1);
                      setPage(next);
                      void load(next);
                    }}
                    className="px-3 py-1 rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40 cursor-pointer"
                  >
                    上一页
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages || loading}
                    onClick={() => {
                      const next = Math.min(totalPages, page + 1);
                      setPage(next);
                      void load(next);
                    }}
                    className="px-3 py-1 rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40 cursor-pointer"
                  >
                    下一页
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
};
