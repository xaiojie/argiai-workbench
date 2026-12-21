import React, { useEffect, useState } from 'react';
import { Building2, PauseCircle, Pencil, PlayCircle, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { adminApi, type AuthMe, type TenantItem } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader } from './UiKit';

const QUOTA_LABELS: Record<string, string> = {
  max_users: '最大用户数',
  max_sessions: '最大会话数',
  max_tasks: '最大任务数',
  max_parallel_runs: '最大并发运行数',
  max_storage_mb: '存储空间上限 (MB)',
  daily_run_limit: '每日调用上限',
};

export const TenantsSection: React.FC<{
  me: AuthMe;
  onTenantsChanged: () => void;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onTenantsChanged, onToast }) => {
  const [items, setItems] = useState<TenantItem[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cSlug, setCSlug] = useState('');
  const [cName, setCName] = useState('');
  const [cPlan, setCPlan] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [cNotes, setCNotes] = useState('');
  const [cAdminUser, setCAdminUser] = useState('');
  const [cAdminPass, setCAdminPass] = useState('');
  const [cAdminDisplay, setCAdminDisplay] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<TenantItem | null>(null);
  const [eName, setEName] = useState('');
  const [ePlan, setEPlan] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [eNotes, setENotes] = useState('');
  const [ePrompt, setEPrompt] = useState('');
  const [eQuota, setEQuota] = useState<Record<string, number>>({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listTenants({ status: statusFilter || undefined, q });
      setItems(res.items);
    } catch (err: any) {
      onToast(err?.message || '加载租户失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const openEdit = (t: TenantItem) => {
    setEditing(t);
    setEName(t.name);
    setEPlan(t.plan);
    setENotes(t.notes || '');
    setEPrompt(String(t.config?.system_prompt || ''));
    setEQuota({ ...t.quota });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createTenant({
        slug: cSlug.trim().toLowerCase(),
        name: cName.trim(),
        plan: cPlan,
        notes: cNotes.trim(),
        ...(cAdminUser.trim()
          ? {
              init_admin_username: cAdminUser.trim(),
              init_admin_password: cAdminPass.trim(),
              init_admin_display_name: cAdminDisplay.trim() || `${cName.trim()} 管理员`,
            }
          : {}),
      });
      onToast(`租户「${cName.trim()}」创建成功，已初始化独立工作区沙箱`);
      setCreateOpen(false);
      setCSlug('');
      setCName('');
      setCNotes('');
      setCAdminUser('');
      setCAdminPass('');
      setCAdminDisplay('');
      await load();
      onTenantsChanged();
    } catch (err: any) {
      onToast(err?.message || '创建租户失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.updateTenant(editing.id, {
        name: eName.trim(),
        notes: eNotes.trim(),
        config: { system_prompt: ePrompt.trim() },
        ...(me.is_super_admin ? { plan: ePlan, quota: eQuota } : {}),
      });
      onToast('租户配置与配额已保存并实时生效');
      setEditing(null);
      await load();
      onTenantsChanged();
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (t: TenantItem) => {
    const next = t.status === 'active' ? 'suspended' : 'active';
    const label = next === 'suspended' ? '暂停服务（该租户所有活跃 JWT 将立即被拦截）' : '恢复服务';
    if (!window.confirm(`确认将租户「${t.name}」${label}？`)) return;
    try {
      await adminApi.updateTenant(t.id, { status: next });
      onToast(`租户「${t.name}」已${next === 'active' ? '恢复启用' : '暂停服务'}`);
      await load();
      onTenantsChanged();
    } catch (err: any) {
      onToast(err?.message || '操作失败', false);
    }
  };

  const handleDelete = async (t: TenantItem) => {
    const force = (t.stats?.users || 0) > 0;
    const msg = force
      ? `租户「${t.name}」下仍有 ${t.stats?.users} 名用户及相关记录。确认执行【强制删除】并清空其全部业务数据？此操作不可恢复！`
      : `确认删除租户「${t.name}」？`;
    if (!window.confirm(msg)) return;
    try {
      await adminApi.deleteTenant(t.id, force);
      onToast(`已删除租户「${t.name}」`);
      await load();
      onTenantsChanged();
    } catch (err: any) {
      onToast(err?.message || '删除租户失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="多租户空间与配额治理"
        subtitle="每个租户拥有严格隔离的数据库行级数据、独立工作区文件目录、专属能力开关与配额上限"
        actions={
          <>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            {me.is_super_admin && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新建租户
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
              placeholder="按租户名称、slug 或 ID 搜索..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
          >
            <option value="">全部状态</option>
            <option value="active">正常运行</option>
            <option value="suspended">已暂停</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink hover:bg-line cursor-pointer"
          >
            搜索
          </button>
        </div>

        {items.length === 0 ? (
          <EmptyState text="暂无符合条件的租户" />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {items.map((t) => {
              const st = t.stats || {};
              const enabledFeatures = Object.values(t.effective_features || t.features || {}).filter(Boolean).length;
              const totalFeatures = Object.keys(t.effective_features || t.features || {}).length || 10;
              return (
                <div key={t.id} className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-ink truncate">{t.name}</span>
                          <Badge tone="brand">{t.plan}</Badge>
                          <Badge tone={t.status === 'active' ? 'green' : 'red'}>
                            {t.status === 'active' ? '正常' : '已暂停'}
                          </Badge>
                        </div>
                        <div className="text-[11px] text-muted font-mono mt-0.5">
                          ID: {t.id} · slug: {t.slug} · 创建于 {formatTime(t.created_at)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {t.notes && <p className="text-xs text-muted">{t.notes}</p>}

                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <div className="p-2 rounded-xl bg-surface border border-line">
                      <div className="text-[10px] text-muted">成员数</div>
                      <div className="text-xs font-bold text-ink font-mono mt-0.5">
                        {st.users ?? 0} / {t.quota?.max_users ?? 50}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-surface border border-line">
                      <div className="text-[10px] text-muted">会话 / 任务</div>
                      <div className="text-xs font-bold text-ink font-mono mt-0.5">
                        {st.sessions ?? 0} / {st.tasks ?? 0}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-surface border border-line">
                      <div className="text-[10px] text-muted">长期记忆</div>
                      <div className="text-xs font-bold text-ink font-mono mt-0.5">{st.memories ?? 0}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-surface border border-line">
                      <div className="text-[10px] text-muted">能力开关</div>
                      <div className="text-xs font-bold text-brand font-mono mt-0.5">
                        {enabledFeatures} / {totalFeatures}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface border border-line text-ink hover:border-brand cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      配置与配额
                    </button>
                    {me.is_super_admin && t.id !== 'default' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface border border-line text-ink hover:border-amber-500 cursor-pointer"
                        >
                          {t.status === 'active' ? <PauseCircle className="w-3.5 h-3.5 text-amber-600" /> : <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />}
                          {t.status === 'active' ? '暂停服务' : '恢复服务'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          删除
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Create Tenant Modal */}
      <Modal
        open={createOpen}
        title="新建独立租户"
        subtitle="自动创建数据库隔离标识、独立物理文件目录，可选同步开通该租户首位管理员账号"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">租户名称 *</label>
              <input
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                required
                placeholder="例如：星辰科技"
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">租户标识 (slug) *</label>
              <input
                value={cSlug}
                onChange={(e) => setCSlug(e.target.value)}
                required
                placeholder="例如：star-tech"
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">套餐等级</label>
              <select
                value={cPlan}
                onChange={(e) => setCPlan(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              >
                <option value="starter">Starter（基础版）</option>
                <option value="pro">Pro（专业版）</option>
                <option value="enterprise">Enterprise（企业版）</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">备注说明</label>
              <input
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="可选：客户主体或项目说明"
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-line space-y-3">
            <div className="text-xs font-semibold text-ink">可选：同步创建租户管理员账号</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">管理员用户名</label>
                <input
                  value={cAdminUser}
                  onChange={(e) => setCAdminUser(e.target.value)}
                  placeholder="留空则暂不创建"
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">初始密码（≥6位）</label>
                <input
                  type="password"
                  value={cAdminPass}
                  onChange={(e) => setCAdminPass(e.target.value)}
                  required={Boolean(cAdminUser.trim())}
                  placeholder="设置初始登录密码"
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                />
              </div>
            </div>
            {cAdminUser.trim() && (
              <div>
                <label className="block text-xs font-medium text-muted mb-1">显示昵称</label>
                <input
                  value={cAdminDisplay}
                  onChange={(e) => setCAdminDisplay(e.target.value)}
                  placeholder={`${cName || '租户'} 管理员`}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted hover:text-ink cursor-pointer">
              取消
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50">
              {saving ? '创建中...' : '确认创建'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Tenant Modal */}
      <Modal
        open={Boolean(editing)}
        title={`编辑租户：${editing?.name || ''}`}
        subtitle={`ID: ${editing?.id || ''} · 独立沙箱与配额限制实时生效`}
        onClose={() => setEditing(null)}
        wide
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">租户名称</label>
              <input
                value={eName}
                onChange={(e) => setEName(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">套餐等级</label>
              <select
                value={ePlan}
                disabled={!me.is_super_admin}
                onChange={(e) => setEPlan(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
              >
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">租户专属系统提示词（可选覆盖默认助理角色）</label>
            <textarea
              rows={3}
              value={ePrompt}
              onChange={(e) => setEPrompt(e.target.value)}
              placeholder="留空则使用 ArgiAI 默认助理提示词..."
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">租户备注</label>
            <input
              value={eNotes}
              onChange={(e) => setENotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>

          {me.is_super_admin && (
            <div className="pt-2 border-t border-line">
              <div className="text-xs font-semibold text-ink mb-2.5">资源配额上限</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.entries(QUOTA_LABELS).map(([k, label]) => (
                  <div key={k}>
                    <label className="block text-[11px] text-muted mb-1">{label}</label>
                    <input
                      type="number"
                      min={1}
                      value={eQuota[k] ?? 0}
                      onChange={(e) => setEQuota((prev) => ({ ...prev, [k]: Number(e.target.value) || 1 }))}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted hover:text-ink cursor-pointer">
              取消
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50">
              {saving ? '保存中...' : '保存配置'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
