import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  adminApi,
  type AuthMe,
  type PermissionDef,
  type RoleItem,
  type TenantItem,
  type UserItem,
} from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader } from './UiKit';

export const UsersSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  tenants: TenantItem[];
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, tenants, onToast }) => {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cUsername, setCUsername] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cDisplay, setCDisplay] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRole, setCRole] = useState('member');
  const [cTenant, setCTenant] = useState(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
  const [saving, setSaving] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [eDisplay, setEDisplay] = useState('');
  const [eTitle, setETitle] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eRole, setERole] = useState('');
  const [eTenant, setETenant] = useState('');

  // Reset pwd modal
  const [resetTarget, setResetTarget] = useState<UserItem | null>(null);
  const [newPwd, setNewPwd] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const tid = scopeTenant === '*' ? undefined : scopeTenant;
      const [uRes, rRes] = await Promise.all([
        adminApi.listUsers({ tenant_id: tid, role_id: roleFilter || undefined, status: statusFilter || undefined, q }),
        adminApi.listRoles(tid),
      ]);
      setUsers(uRes.items);
      setRoles(rRes.items);
    } catch (err: any) {
      onToast(err?.message || '加载用户列表失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCTenant(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
    load();
  }, [scopeTenant, roleFilter, statusFilter]);

  const assignableRoles = useMemo(
    () => (me.is_super_admin ? roles : roles.filter((r) => r.id !== 'super_admin' && !r.permissions.includes('*'))),
    [roles, me.is_super_admin],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createUser({
        username: cUsername.trim(),
        password: cPassword.trim(),
        display_name: cDisplay.trim() || cUsername.trim(),
        email: cEmail.trim(),
        role_id: cRole,
        tenant_id: me.is_super_admin ? cTenant : me.tenant_id,
      });
      onToast(`用户 ${cUsername.trim()} 创建成功`);
      setCreateOpen(false);
      setCUsername('');
      setCPassword('');
      setCDisplay('');
      setCEmail('');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建用户失败', false);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u: UserItem) => {
    setEditing(u);
    setEDisplay(u.display_name);
    setETitle(u.role_title || '');
    setEEmail(u.email || '');
    setERole(u.role_id);
    setETenant(u.tenant_id);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.updateUser(editing.id, {
        display_name: eDisplay.trim(),
        role_title: eTitle.trim(),
        email: eEmail.trim(),
        role_id: eRole,
        ...(me.is_super_admin ? { tenant_id: eTenant } : {}),
      });
      onToast(`已更新用户 ${editing.username}`);
      setEditing(null);
      await load();
    } catch (err: any) {
      onToast(err?.message || '更新失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUser = async (u: UserItem) => {
    const next = u.status === 'active' ? 'disabled' : 'active';
    if (!window.confirm(`确认${next === 'disabled' ? '禁用' : '启用'}账号 ${u.username}？`)) return;
    try {
      await adminApi.updateUser(u.id, { status: next });
      onToast(`账号 ${u.username} 已${next === 'active' ? '启用' : '禁用（活跃令牌已立即失效）'}`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '操作失败', false);
    }
  };

  const handleForceLogout = async (u: UserItem) => {
    if (!window.confirm(`确认强制账号 ${u.username} 全终端下线？其现有所有 JWT 将立即失效。`)) return;
    try {
      await adminApi.forceLogoutUser(u.id);
      onToast(`已强制 ${u.username} 下线`);
    } catch (err: any) {
      onToast(err?.message || '强退失败', false);
    }
  };

  const handleResetPwd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await adminApi.resetUserPassword(resetTarget.id, newPwd.trim());
      onToast(`已重置 ${resetTarget.username} 的登录密码`);
      setResetTarget(null);
      setNewPwd('');
    } catch (err: any) {
      onToast(err?.message || '重置密码失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: UserItem) => {
    if (!window.confirm(`确认永久删除账号 ${u.username}？`)) return;
    try {
      await adminApi.deleteUser(u.id);
      onToast(`已删除账号 ${u.username}`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const canWrite = me.permissions.includes('*') || me.permissions.includes('user.write');

  return (
    <div className="space-y-5">
      <SectionHeader
        title="用户与身份账号管理"
        subtitle="支持多租户账号分配、RBAC 角色授权、即时启停封禁、密码重置与强制全终端下线"
        actions={
          <>
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            {canWrite && (
              <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                新建用户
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
              placeholder="搜索用户名、昵称或邮箱..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
            <option value="">全部角色</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </select>
          <button type="button" onClick={load} className="px-3 py-1.5 rounded-xl text-xs bg-subtle text-ink hover:bg-line cursor-pointer">查询</button>
        </div>

        {users.length === 0 ? (
          <EmptyState text="暂无匹配的用户账号" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-muted border-b border-line">
                  <th className="pb-2.5 font-medium">用户</th>
                  <th className="pb-2.5 font-medium">所属租户</th>
                  <th className="pb-2.5 font-medium">RBAC 角色</th>
                  <th className="pb-2.5 font-medium">状态</th>
                  <th className="pb-2.5 font-medium">最近登录</th>
                  {canWrite && <th className="pb-2.5 font-medium text-right">操作</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-panel/60">
                    <td className="py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ background: u.avatar_color || '#7C3AED' }}
                        >
                          {(u.display_name || u.username).slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <div className="font-semibold text-ink">{u.display_name}</div>
                          <div className="text-[11px] text-muted font-mono">@{u.username}{u.email ? ` · ${u.email}` : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3">
                      <div className="text-ink">{u.tenant_name || u.tenant_id}</div>
                      <div className="text-[10px] text-muted font-mono">{u.tenant_id}</div>
                    </td>
                    <td className="py-3">
                      <Badge tone={u.role_id === 'super_admin' ? 'brand' : u.role_id === 'tenant_admin' ? 'blue' : 'default'}>
                        {u.role_name || u.role_id}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Badge tone={u.status === 'active' ? 'green' : 'red'}>
                        {u.status === 'active' ? '正常' : '已禁用'}
                      </Badge>
                    </td>
                    <td className="py-3 text-muted">{formatTime(u.last_login_at)}</td>
                    {canWrite && (
                      <td className="py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEdit(u)} title="编辑信息与角色" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => { setResetTarget(u); setNewPwd(''); }} title="重置密码" className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-brand-soft cursor-pointer">
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => handleForceLogout(u)} title="强制全终端下线" className="p-1.5 rounded-lg text-muted hover:text-amber-600 hover:bg-amber-500/10 cursor-pointer">
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => handleToggleUser(u)} title={u.status === 'active' ? '禁用账号' : '启用账号'} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer">
                            {u.status === 'active' ? <UserX className="w-3.5 h-3.5 text-amber-600" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-600" />}
                          </button>
                          {u.id !== me.user_id && (
                            <button type="button" onClick={() => handleDelete(u)} title="删除账号" className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create User Modal */}
      <Modal open={createOpen} title="新建用户账号" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">登录用户名 *</label>
              <input value={cUsername} onChange={(e) => setCUsername(e.target.value)} required placeholder="例如：zhangsan" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">初始密码（≥6位）*</label>
              <input type="password" value={cPassword} onChange={(e) => setCPassword(e.target.value)} required minLength={6} placeholder="请输入初始密码" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">显示昵称</label>
              <input value={cDisplay} onChange={(e) => setCDisplay(e.target.value)} placeholder="张三" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">联系邮箱</label>
              <input type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="可选" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">所属租户</label>
              <select
                value={cTenant}
                disabled={!me.is_super_admin}
                onChange={(e) => setCTenant(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.slug})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">分配角色</label>
              <select value={cRole} onChange={(e) => setCRole(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {assignableRoles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50">
              {saving ? '创建中...' : '确认创建'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal open={Boolean(editing)} title={`编辑账号：@${editing?.username || ''}`} onClose={() => setEditing(null)}>
        <form onSubmit={handleSaveEdit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">显示昵称</label>
              <input value={eDisplay} onChange={(e) => setEDisplay(e.target.value)} required className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">职位头衔</label>
              <input value={eTitle} onChange={(e) => setETitle(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">邮箱</label>
            <input value={eEmail} onChange={(e) => setEEmail(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">RBAC 角色</label>
              <select value={eRole} onChange={(e) => setERole(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {assignableRoles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">所属租户</label>
              <select value={eTenant} disabled={!me.is_super_admin} onChange={(e) => setETenant(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink disabled:opacity-60">
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50">保存更改</button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal open={Boolean(resetTarget)} title={`重置密码：@${resetTarget?.username || ''}`} onClose={() => setResetTarget(null)}>
        <form onSubmit={handleResetPwd} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">新密码（至少 6 位，PBKDF2-SHA256 落库）</label>
            <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={6} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50">确认重置</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const RolesSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [catalog, setCatalog] = useState<PermissionDef[]>([]);
  const [selected, setSelected] = useState<RoleItem | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftPerms, setDraftPerms] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await adminApi.listRoles(scopeTenant === '*' ? undefined : scopeTenant);
      setRoles(res.items);
      setCatalog(res.permission_catalog);
      if (selected) {
        const refreshed = res.items.find((r) => r.id === selected.id) || res.items[0] || null;
        if (refreshed) pickRole(refreshed);
      } else if (res.items[0]) {
        pickRole(res.items[0]);
      }
    } catch (err: any) {
      onToast(err?.message || '加载角色列表失败', false);
    }
  };

  useEffect(() => {
    load();
  }, [scopeTenant]);

  const pickRole = (r: RoleItem) => {
    setCreating(false);
    setSelected(r);
    setDraftName(r.name);
    setDraftDesc(r.description || '');
    setDraftPerms([...r.permissions]);
  };

  const startCreate = () => {
    setCreating(true);
    setSelected(null);
    setDraftName('');
    setDraftDesc('');
    setDraftPerms(['session.read', 'session.write', 'task.read', 'memory.read', 'file.read']);
  };

  const groupedPerms = useMemo(() => {
    const map: Record<string, PermissionDef[]> = {};
    catalog.forEach((p) => {
      (map[p.group] ||= []).push(p);
    });
    return Object.entries(map);
  }, [catalog]);

  const canWrite = me.permissions.includes('*') || me.permissions.includes('role.write');
  const isWildcard = draftPerms.includes('*');
  const editableCurrent =
    canWrite && (creating || (selected && (me.is_super_admin || selected.tenant_id === me.tenant_id)));

  const togglePerm = (code: string) => {
    if (!editableCurrent || isWildcard) return;
    setDraftPerms((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  };

  const handleSave = async () => {
    if (!draftName.trim()) {
      onToast('请输入角色名称', false);
      return;
    }
    setSaving(true);
    try {
      if (creating) {
        const res = await adminApi.createRole({
          name: draftName.trim(),
          description: draftDesc.trim(),
          tenant_id: scopeTenant === '*' ? '*' : scopeTenant,
          permissions: draftPerms,
        });
        onToast(`已新建角色「${res.role.name}」`);
        setCreating(false);
        await load();
        pickRole(res.role);
      } else if (selected) {
        const res = await adminApi.updateRole(selected.id, {
          name: draftName.trim(),
          description: draftDesc.trim(),
          permissions: draftPerms,
        });
        onToast(`角色「${res.role.name}」权限矩阵已更新并实时生效`);
        await load();
      }
    } catch (err: any) {
      onToast(err?.message || '保存角色失败', false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: RoleItem) => {
    if (!window.confirm(`确认删除自定义角色「${r.name}」？`)) return;
    try {
      await adminApi.deleteRole(r.id);
      onToast(`已删除角色「${r.name}」`);
      setSelected(null);
      await load();
    } catch (err: any) {
      onToast(err?.message || '删除角色失败', false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="RBAC 角色与 24 项细粒度权限矩阵"
        subtitle="内置 5 套企业级标准角色，支持创建租户级/平台级自定义角色，权限变更实时校验生效"
        actions={
          canWrite && (
            <button type="button" onClick={startCreate} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              新建自定义角色
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Role List */}
        <div className="lg:col-span-4 space-y-2.5">
          {roles.map((r) => {
            const active = !creating && selected?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => pickRole(r)}
                className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                  active ? 'bg-brand-soft/60 border-brand' : 'bg-surface border-line hover:border-brand/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className={`w-4 h-4 ${active ? 'text-brand' : 'text-muted'}`} />
                    <span className="text-sm font-bold text-ink">{r.name}</span>
                  </div>
                  <Badge tone={r.is_system ? 'brand' : 'blue'}>{r.is_system ? '系统内置' : '自定义'}</Badge>
                </div>
                <p className="text-[11px] text-muted mt-1.5 line-clamp-2">{r.description || '无描述'}</p>
                <div className="flex items-center justify-between text-[11px] text-muted mt-2.5 font-mono">
                  <span>{r.id}</span>
                  <span>{r.permissions.includes('*') ? '全部权限 (*)' : `${r.permissions.length} 项权限`} · {r.user_count ?? 0} 人</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Permission Matrix Editor */}
        <div className="lg:col-span-8">
          <Card
            title={creating ? '新建自定义角色' : `权限配置：${selected?.name || ''}`}
            subtitle={
              creating
                ? '勾选该角色允许调用的 API 与后台功能权限'
                : selected
                  ? `角色标识：${selected.id} · 作用域：${selected.tenant_id === '*' ? '全局通用' : `租户 ${selected.tenant_id}`}`
                  : '正在加载角色详情…'
            }
            right={
              <div className="flex items-center gap-2">
                {!creating && selected && !selected.is_system && editableCurrent && (
                  <button
                    type="button"
                    onClick={() => handleDelete(selected)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs text-red-600 bg-red-500/10 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    删除角色
                  </button>
                )}
                {editableCurrent && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? '保存中...' : '保存权限矩阵'}
                  </button>
                )}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">角色名称</label>
                  <input
                    value={draftName}
                    disabled={!editableCurrent}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="例如：财务审计员"
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">职责描述</label>
                  <input
                    value={draftDesc}
                    disabled={!editableCurrent}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="简述该角色的权限边界"
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
                  />
                </div>
              </div>

              {isWildcard ? (
                <div className="p-4 rounded-xl bg-brand-soft border border-brand/25 text-xs text-brand font-medium">
                  该角色拥有最高级别全量通配权限（<code>*</code>），覆盖所有现有及未来新增的平台与租户权限码。
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedPerms.map(([group, perms]) => (
                    <div key={group} className="p-3.5 rounded-xl bg-panel border border-line">
                      <div className="text-xs font-bold text-ink mb-2.5">{group}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {perms.map((p) => {
                          const checked = draftPerms.includes(p.code);
                          const locked = !me.is_super_admin && (p.code === 'tenant.manage' || p.code === 'capability.manage');
                          return (
                            <label
                              key={p.code}
                              className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs transition ${
                                checked ? 'bg-brand-soft/50 border-brand/30 text-ink' : 'bg-surface border-line text-muted'
                              } ${editableCurrent && !locked ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!editableCurrent || locked}
                                onChange={() => togglePerm(p.code)}
                                className="mt-0.5 accent-brand"
                              />
                              <div>
                                <div className="font-medium text-ink">{p.label}</div>
                                <div className="text-[10px] font-mono text-muted">{p.code}</div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
