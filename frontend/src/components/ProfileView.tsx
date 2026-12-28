import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Brain,
  Calendar,
  Camera,
  CheckCircle2,
  CheckSquare,
  Coins,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Receipt,
  RotateCcw,
  Save,
  ShieldAlert,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { api } from '../lib/api';
import { LangSwitcher } from '../lib/i18n';
import type { UnifiedProfilePayload } from '../types/api';
import { AVATAR_SWATCHES, PRESET_AVATARS, UserAvatar } from './UserAvatar';
import { RechargeModal } from './RechargeModal';

export type ProfileSubTab = 'overview' | 'billing' | 'edit' | 'saved' | 'security';

interface ProfileViewProps {
  initialSubTab?: ProfileSubTab;
  dark: boolean;
  onToggleTheme: () => void;
  onProfileUpdated: () => void;
  onCreditsChanged?: () => void;
  onOpenSession: (sessionId: string) => void;
  onOpenTasks: (taskId?: string) => void;
  onOpenBrain: () => void;
  onLogout: () => void;
}

function formatShortTime(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return iso.slice(0, 10);
  }
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  initialSubTab = 'overview',
  dark,
  onToggleTheme,
  onProfileUpdated,
  onCreditsChanged,
  onOpenSession,
  onOpenTasks,
  onOpenBrain,
  onLogout,
}) => {
  const [subTab, setSubTab] = useState<ProfileSubTab>(initialSubTab);
  const [data, setData] = useState<UnifiedProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Editable profile fields
  const [displayName, setDisplayName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [avatarColor, setAvatarColor] = useState('#7C3AED');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Password change fields
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  // Billing tab state
  const [ledgerItems, setLedgerItems] = useState<any[]>([]);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [modelRates, setModelRates] = useState<any[]>([]);
  const [billingLoading, setBillingLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBillingDetails = async () => {
    setBillingLoading(true);
    try {
      const [lRes, oRes, pRes] = await Promise.all([
        api.listCreditLedger('', 60),
        api.listPaymentOrders(30),
        api.getBillingPackages(),
      ]);
      setLedgerItems(lRes.items || []);
      setOrderItems(oRes.items || []);
      setModelRates(pRes.model_rates || []);
    } catch {
      // ignore
    } finally {
      setBillingLoading(false);
    }
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (subTab === 'billing') {
      loadBillingDetails();
    }
  }, [subTab]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getProfile();
      setData(res);
      setDisplayName(res.profile.display_name || '');
      setRoleTitle(res.profile.role_title || '');
      setBio(res.profile.bio || '');
      setEmail(res.profile.email || '');
      setAvatarColor(res.profile.avatar_color || '#7C3AED');
      setAvatarUrl(res.profile.avatar_url || '');
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '加载个人资料失败' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ ok: false, text: '头像图片不能超过 2MB，请选择较小的图片' });
      return;
    }
    setUploadingAvatar(true);
    setNotice(null);
    try {
      const res = await api.uploadAvatar(file);
      setAvatarUrl(res.avatar_url);
      await load();
      onProfileUpdated();
      setNotice({ ok: true, text: '头像已上传并全站实时生效（工作台与阿吉社区已同步）。' });
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '上传头像失败' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSelectPresetAvatar = async (presetId: string) => {
    setAvatarUrl(presetId);
    setNotice(null);
    try {
      await api.updateProfile({ avatar_url: presetId });
      await load();
      onProfileUpdated();
      setNotice({ ok: true, text: presetId ? '已更换头像并全站同步。' : '已恢复文字头像并全站同步。' });
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '更新头像失败' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await api.updateProfile({
        display_name: displayName.trim(),
        role_title: roleTitle.trim(),
        bio: bio.trim(),
        email: email.trim(),
        avatar_color: avatarColor,
        avatar_url: avatarUrl,
      });
      await load();
      onProfileUpdated();
      setNotice({ ok: true, text: '个人资料已保存并实时同步至阿吉社区与工作台。' });
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '保存个人资料失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (newPwd.length < 6) {
      setNotice({ ok: false, text: '新密码至少需要 6 位字符' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setNotice({ ok: false, text: '两次输入的新密码不一致' });
      return;
    }
    setPwdSaving(true);
    try {
      await api.changePassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setNotice({ ok: true, text: '登录密码已更新，下次登录请使用新密码。' });
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '修改密码失败' });
    } finally {
      setPwdSaving(false);
    }
  };

  const profile = data?.profile;
  const stats = data?.stats;

  return (
    <div className="flex-1 h-full overflow-y-auto bg-surface">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={handleAvatarFileChange}
      />

      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-5">
        {/* Hero Profile Card */}
        <section className="p-5 md:p-6 rounded-3xl bg-panel border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              title="点击上传更换头像"
              className="relative group shrink-0 cursor-pointer rounded-2xl focus:outline-none"
            >
              <UserAvatar
                name={displayName || profile?.display_name || profile?.account || 'A'}
                avatarUrl={avatarUrl || profile?.avatar_url}
                avatarColor={avatarColor || profile?.avatar_color}
                size={68}
                rounded="2xl"
              />
              <span className="absolute inset-0 rounded-2xl bg-black/45 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center text-white text-[10px] font-medium gap-0.5">
                {uploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                <span>{uploadingAvatar ? '上传中' : '换头像'}</span>
              </span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-ink truncate">
                  {profile?.display_name || displayName || '阿吉成员'}
                </h1>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface border border-line text-muted">
                  @{profile?.account || 'owner'}
                </span>
              </div>
              <p className="text-xs font-medium text-brand mt-0.5">
                {profile?.role_title || roleTitle || 'ArgiAI 工作台成员'}
              </p>
              <p className="text-xs text-muted mt-1 line-clamp-2">
                {profile?.bio || '正在使用 ArgiAI 智能工作台与阿吉社区'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-accent text-surface hover:opacity-90 transition cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadingAvatar ? '上传中...' : '更换头像'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab(subTab === 'edit' ? 'overview' : 'edit')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:border-brand/50 transition cursor-pointer"
            >
              <UserRound className="w-3.5 h-3.5" />
              {subTab === 'edit' ? '返回概览' : '编辑资料'}
            </button>
          </div>
        </section>

        {/* Interactive Stats Strip (seamless in-workbench switching, zero jarring external reload) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onOpenSession(data?.recent_sessions?.[0]?.id || '')}
            className="p-4 rounded-2xl bg-panel border border-line hover:border-brand/50 transition text-left flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="text-lg font-bold text-ink leading-tight">{stats?.sessions ?? 0}</div>
              <div className="text-[11px] text-muted">工作台对话</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenTasks()}
            className="p-4 rounded-2xl bg-panel border border-line hover:border-brand/50 transition text-left flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="text-lg font-bold text-ink leading-tight">{stats?.tasks ?? 0}</div>
              <div className="text-[11px] text-muted">正式任务</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenBrain()}
            className="p-4 rounded-2xl bg-panel border border-line hover:border-brand/50 transition text-left flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            <div>
              <div className="text-lg font-bold text-ink leading-tight">{stats?.memories ?? 0}</div>
              <div className="text-[11px] text-muted">第二大脑记忆</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('saved')}
            className={`p-4 rounded-2xl bg-panel border transition text-left flex items-center gap-3 cursor-pointer ${
              subTab === 'saved' ? 'border-brand' : 'border-line hover:border-brand/50'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <div className="text-lg font-bold text-ink leading-tight">
                {(stats?.bookmarks ?? 0) + (stats?.enrollments ?? 0)}
              </div>
              <div className="text-[11px] text-muted">社区收藏与报名</div>
            </div>
          </button>
        </section>

        {stats && stats.pending_approvals > 0 && (
          <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-3 flex-wrap">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              当前有 <b>{stats.pending_approvals}</b> 项高危操作等待你的安全确认
            </span>
            <button
              type="button"
              onClick={() => onOpenSession(data?.recent_sessions?.[0]?.id || '')}
              className="font-semibold underline cursor-pointer"
            >
              立即前往处理 →
            </button>
          </div>
        )}

        {notice && (
          <div
            className={`px-4 py-2.5 rounded-2xl text-xs border flex items-center gap-2 ${
              notice.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        {/* Sub-tab bar */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: '工作台概览' },
            { id: 'billing', label: '积分与账单' },
            { id: 'edit', label: '头像与个人资料' },
            { id: 'saved', label: '社区收藏与报名' },
            { id: 'security', label: '账号与安全' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as ProfileSubTab)}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                subTab === t.id
                  ? 'bg-accent text-surface border-brand'
                  : 'bg-panel border-line text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && !data ? (
          <div className="py-12 text-center text-xs text-muted">正在加载个人中心数据...</div>
        ) : null}

        {/* Tab 1.5: Credits Recharge, Model Rates & Billing Ledger */}
        {subTab === 'billing' && (
          <div className="space-y-5">
            <section className="p-5 rounded-3xl bg-panel border border-line">
              <RechargeModal
                embedded
                onRecharged={() => {
                  load();
                  loadBillingDetails();
                  onProfileUpdated();
                  onCreditsChanged?.();
                }}
              />
            </section>

            {/* Transparent Model Multiplier Table */}
            {modelRates.length > 0 && (
              <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                    <Coins className="w-4 h-4 text-brand" />
                    当前模型计费倍率公示
                  </h2>
                  <span className="text-[11px] text-muted">基准价：2 积分 / 1K Tokens（¥1 = 1,000 积分）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {modelRates.map((m) => (
                    <div key={m.id} className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-ink truncate">{m.display_name}</div>
                        <div className="text-[10px] font-mono text-muted truncate">{m.model_id}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                          m.billing_mode === 'free'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-brand-soft text-brand'
                        }`}
                      >
                        {m.billing_mode === 'free'
                          ? '限免'
                          : m.billing_mode === 'per_call'
                            ? `${m.fixed_credits} 积分/次`
                            : `入 ${m.input_multiplier}x / 出 ${m.output_multiplier}x`}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Orders & Credit Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-brand" />
                    充值订单记录（{orderItems.length}）
                  </h2>
                  {billingLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted" />}
                </div>
                {orderItems.length === 0 ? (
                  <p className="text-xs text-muted py-6 text-center">暂无充值订单</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {orderItems.map((o) => (
                      <div key={o.order_no} className="p-3 rounded-xl bg-surface border border-line text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink truncate">{o.title}</div>
                          <div className="text-[10px] font-mono text-muted mt-0.5">
                            {o.order_no} · {o.channel} · {formatShortTime(o.created_at)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-brand">¥{Number(o.amount_cny).toFixed(2)}</div>
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                              o.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : o.status === 'refunded'
                                  ? 'bg-red-500/15 text-red-600'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {o.status === 'paid' ? `已到账 +${o.total_credits}` : o.status === 'refunded' ? '已退款' : o.status === 'pending_review' ? '待审核' : '待支付'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Coins className="w-4 h-4 text-brand" />
                  积分变动与消耗明细（{ledgerItems.length}）
                </h2>
                {ledgerItems.length === 0 ? (
                  <p className="text-xs text-muted py-6 text-center">暂无积分流水</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {ledgerItems.map((l) => (
                      <div key={l.id} className="p-3 rounded-xl bg-surface border border-line text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-ink truncate">{l.title || l.tx_type}</div>
                          <div className="text-[10px] text-muted mt-0.5 truncate">
                            {formatShortTime(l.created_at)}
                            {l.prompt_tokens || l.completion_tokens ? ` · 入 ${l.prompt_tokens} / 出 ${l.completion_tokens} tok` : ''}
                            {l.multiplier_info ? ` · ${l.multiplier_info}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`font-bold font-mono ${l.delta_credits >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink'}`}>
                            {l.delta_credits >= 0 ? `+${l.delta_credits}` : l.delta_credits}
                          </div>
                          <div className="text-[10px] text-muted font-mono">余 {l.balance_after}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* Tab 1: Overview */}
        {subTab === 'overview' && data && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-brand" />
                  最近 AI 对话
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenSession(data.recent_sessions[0]?.id || '')}
                  className="text-xs text-brand hover:underline cursor-pointer"
                >
                  回到对话 →
                </button>
              </div>
              {data.recent_sessions.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center">暂无会话记录</p>
              ) : (
                <div className="space-y-2">
                  {data.recent_sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onOpenSession(s.id)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-line hover:border-brand/50 transition flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="text-xs font-medium text-ink truncate">{s.title}</span>
                      <span className="text-[11px] text-muted shrink-0">{formatShortTime(s.updated_at)} · 继续 →</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-blue-500" />
                  最近正式任务
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenTasks()}
                  className="text-xs text-brand hover:underline cursor-pointer"
                >
                  进入任务中心 →
                </button>
              </div>
              {data.recent_tasks.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center">暂无正式任务，可在对话右上角一键转为正式任务</p>
              ) : (
                <div className="space-y-2">
                  {data.recent_tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenTasks(t.id)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-line hover:border-brand/50 transition flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="text-xs font-medium text-ink truncate">{t.title}</span>
                      <span className="text-[11px] text-muted shrink-0">{t.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="md:col-span-2 p-5 rounded-2xl bg-panel border border-line space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Brain className="w-4 h-4 text-emerald-500" />
                  最近沉淀的第二大脑记忆
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenBrain()}
                  className="text-xs text-brand hover:underline cursor-pointer"
                >
                  管理第二大脑 →
                </button>
              </div>
              {data.recent_memories.length === 0 ? (
                <p className="text-xs text-muted py-4 text-center">暂无已采用记忆</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {data.recent_memories.map((m) => (
                    <div key={m.id} className="px-3.5 py-2.5 rounded-xl bg-surface border border-line text-xs text-ink">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-brand-soft text-brand text-[10px] font-semibold mr-2">
                        {m.scope}
                      </span>
                      <span>{m.content}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 2: Avatar & Profile Editor */}
        {subTab === 'edit' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Avatar Studio */}
            <section className="lg:col-span-5 p-5 rounded-2xl bg-panel border border-line space-y-4">
              <div>
                <h2 className="text-sm font-bold text-ink">自定义头像</h2>
                <p className="text-[11px] text-muted mt-0.5">支持上传本地图片、挑选内置矢量头像或恢复文字头像</p>
              </div>

              <div className="flex items-center gap-4">
                <UserAvatar
                  name={displayName || profile?.account || 'A'}
                  avatarUrl={avatarUrl}
                  avatarColor={avatarColor}
                  size={72}
                  rounded="2xl"
                />
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-accent text-surface hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingAvatar ? '上传中...' : '上传本地图片'}
                  </button>
                  <div className="text-[10px] text-muted">PNG / JPG / WebP / GIF，最大 2MB</div>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-muted mb-2">内置精美头像</div>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_AVATARS.map((pr) => {
                    const active = avatarUrl === pr.id;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => handleSelectPresetAvatar(pr.id)}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition cursor-pointer ${
                          active ? 'border-brand bg-brand-soft/60' : 'border-line bg-surface hover:border-brand/40'
                        }`}
                      >
                        <UserAvatar avatarUrl={pr.id} size={40} rounded="xl" />
                        <span className="text-[10px] text-ink font-medium">{pr.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted">文字头像主题色</span>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => handleSelectPresetAvatar('')}
                      className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      恢复文字头像
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  {AVATAR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`w-7 h-7 rounded-full cursor-pointer transition ${
                        avatarColor === c ? 'ring-2 ring-offset-2 ring-ink scale-110' : ''
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* Basic Profile Form */}
            <section className="lg:col-span-7 p-5 rounded-2xl bg-panel border border-line">
              <h2 className="text-sm font-bold text-ink mb-4">基本资料（工作台与阿吉社区同步）</h2>
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">显示昵称 *</label>
                  <input
                    required
                    maxLength={32}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">角色 / 头衔</label>
                    <input
                      maxLength={48}
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">联系邮箱</label>
                    <input
                      type="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">个人简介</label>
                  <textarea
                    rows={3}
                    maxLength={160}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-surface hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? '保存中...' : '保存个人资料'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* Tab 3: Community Bookmarks & Enrollments */}
        {subTab === 'saved' && data && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-500" />
                  我的社区收藏 ({data.bookmarks.length})
                </h2>
                <a href="/" className="text-xs text-brand hover:underline inline-flex items-center gap-0.5">
                  去社区逛逛 <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              {data.bookmarks.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center">暂无社区收藏</p>
              ) : (
                <div className="space-y-2">
                  {data.bookmarks.map((b) => (
                    <div key={b.route} className="px-3.5 py-2.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                      <a href={b.route} className="text-xs font-medium text-ink hover:text-brand truncate flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-brand-soft text-brand text-[10px] font-semibold shrink-0">{b.kind}</span>
                        <span className="truncate">{b.title}</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.toggleBookmark(b.route, b.title);
                          await load();
                        }}
                        className="p-1 rounded-lg text-muted hover:text-red-500 cursor-pointer shrink-0"
                        title="取消收藏"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="p-5 rounded-2xl bg-panel border border-line space-y-3">
              <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand" />
                我的活动与圈子记录 ({data.enrollments.length})
              </h2>
              {data.enrollments.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center">暂无活动报名或加入圈子记录</p>
              ) : (
                <div className="space-y-2">
                  {data.enrollments.map((en) => (
                    <div key={en.route} className="px-3.5 py-2.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                      <a href={en.route} className="text-xs font-medium text-ink hover:text-brand truncate flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-brand-soft text-brand text-[10px] font-semibold shrink-0">{en.kind}</span>
                        <span className="truncate">{en.title}</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.removeEnrollment(en.route);
                          await load();
                        }}
                        className="p-1 rounded-lg text-muted hover:text-red-500 cursor-pointer shrink-0"
                        title="移除记录"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 4: Security & Preferences */}
        {subTab === 'security' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="p-5 rounded-2xl bg-panel border border-line">
              <h2 className="text-sm font-bold text-ink flex items-center gap-2 mb-4">
                <KeyRound className="w-4 h-4 text-brand" />
                修改登录密码
              </h2>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">当前密码</label>
                  <input
                    type="password"
                    required
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">新密码（至少 6 位）</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">确认新密码</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-surface hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {pwdSaving ? '更新中...' : '更新密码'}
                </button>
              </form>
            </section>

            <section className="p-5 rounded-2xl bg-panel border border-line flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-ink">外观偏好与会话管理</h2>
                <div className="flex items-center justify-between p-3 rounded-xl bg-surface border border-line">
                  <div>
                    <div className="text-xs font-semibold text-ink">界面深浅色主题</div>
                    <div className="text-[11px] text-muted">自动同步至阿吉社区与智能工作台</div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:border-brand/50 cursor-pointer"
                  >
                    {dark ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-brand" />}
                    {dark ? '切换浅色' : '切换深色'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-surface border border-line flex-wrap">
                  <div>
                    <div className="text-xs font-semibold text-ink">界面语言</div>
                    <div className="text-[11px] text-muted">全站四端同步（简体中文 / 日本語 / English）</div>
                  </div>
                  <LangSwitcher variant="inline" />
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between">
                <span className="text-xs text-muted">当前账号：@{profile?.account || 'owner'}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 bg-red-500/10 hover:bg-red-500/15 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  退出登录
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
