import React, { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Cloud,
  Copy,
  HardDrive,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Square,
  Ticket,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import { adminApi, type AuthMe, type TenantItem } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, SectionHeader, ToggleSwitch } from './UiKit';
import { InfraIcon, StorageProviderIcon } from './EcosystemIcons';

type SubTab = 'auth' | 'storage' | 'sandbox';

const STORAGE_PRESETS = [
  { id: 'local', label: '本地磁盘（默认）', endpoint: '', region: 'local' },
  { id: 'oss', label: '阿里云 OSS', endpoint: 'https://oss-cn-hangzhou.aliyuncs.com', region: 'cn-hangzhou' },
  { id: 'r2', label: 'Cloudflare R2', endpoint: 'https://<account_id>.r2.cloudflarestorage.com', region: 'auto' },
  { id: 'cos', label: '腾讯云 COS', endpoint: 'https://cos.ap-guangzhou.myqcloud.com', region: 'ap-guangzhou' },
  { id: 's3', label: 'AWS S3', endpoint: 'https://s3.us-east-1.amazonaws.com', region: 'us-east-1' },
  { id: 'minio', label: '自建 MinIO', endpoint: 'http://127.0.0.1:9000', region: 'us-east-1' },
];

export const PlatformSwitchesSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  tenants: TenantItem[];
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, tenants, onToast }) => {
  const [tab, setTab] = useState<SubTab>('auth');
  const canManage = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.manage');

  // --- Auth / Invite / SMS ---
  const [authCfg, setAuthCfg] = useState<any>({});
  const [savingAuth, setSavingAuth] = useState(false);
  const [invites, setInvites] = useState<any[]>([]);
  const [invTenant, setInvTenant] = useState(scopeTenant !== '*' ? scopeTenant : 'default');
  const [invRole, setInvRole] = useState('member');
  const [invMaxUses, setInvMaxUses] = useState(10);
  const [invDays, setInvDays] = useState(30);
  const [invNote, setInvNote] = useState('');

  // --- Object Storage ---
  const [stCfg, setStCfg] = useState<any>({});
  const [savingSt, setSavingSt] = useState(false);
  const [testingSt, setTestingSt] = useState(false);
  const [stTestRes, setStTestRes] = useState<any>(null);

  // --- Plan B Ephemeral Sandbox ---
  const [sbxCfg, setSbxCfg] = useState<any>({});
  const [sbxRt, setSbxRt] = useState<any>({});
  const [sbxItems, setSbxItems] = useState<any[]>([]);
  const [savingSbx, setSavingSbx] = useState(false);
  const [provUser, setProvUser] = useState('demo_member');

  const loadAll = async () => {
    try {
      const [aRes, iRes, sRes, xRes, xiRes] = await Promise.all([
        adminApi.getPlatformAuthConfig(),
        adminApi.listInviteCodes({ tenant_id: scopeTenant !== '*' ? scopeTenant : undefined }),
        adminApi.getStorageConfig(),
        adminApi.getSandboxConfig(),
        adminApi.listSandboxInstances({ tenant_id: scopeTenant !== '*' ? scopeTenant : undefined }),
      ]);
      setAuthCfg(aRes.config || {});
      setInvites(iRes.items || []);
      setStCfg(sRes.config || {});
      setSbxCfg(xRes.config || {});
      setSbxRt(xRes.runtime || {});
      setSbxItems(xiRes.items || []);
    } catch (err: any) {
      onToast(err?.message || '加载平台基础设施配置失败', false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [scopeTenant]);

  const saveAuth = async (patch?: any) => {
    setSavingAuth(true);
    try {
      const res = await adminApi.savePlatformAuthConfig(patch || authCfg);
      setAuthCfg(res.config || {});
      onToast('注册、邀请码与手机号登录开关配置已保存生效');
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSavingAuth(false);
    }
  };

  const createInvite = async () => {
    try {
      const res = await adminApi.createInviteCode({
        tenant_id: invTenant,
        role_id: invRole,
        max_uses: invMaxUses,
        expires_days: invDays,
        note: invNote,
      });
      setInvNote('');
      onToast(`已生成邀请码：${res.item.code}`);
      await loadAll();
    } catch (err: any) {
      onToast(err?.message || '生成邀请码失败', false);
    }
  };

  const saveStorage = async (patch?: any) => {
    setSavingSt(true);
    try {
      const res = await adminApi.saveStorageConfig(patch || stCfg);
      setStCfg(res.config || {});
      onToast(`对象存储配置已保存（当前状态：${res.config.enabled ? '已开启 ' + res.config.provider : '本地磁盘'}）`);
    } catch (err: any) {
      onToast(err?.message || '保存对象存储配置失败', false);
    } finally {
      setSavingSt(false);
    }
  };

  const testStorage = async () => {
    setTestingSt(true);
    setStTestRes(null);
    try {
      const res = await adminApi.testStorageConnection(stCfg);
      setStTestRes(res);
      onToast(res.ok ? `对象存储连通测试通过（${res.ms || 1} ms）` : `连通失败：${res.error}`, res.ok);
    } catch (err: any) {
      onToast(err?.message || '测试失败', false);
    } finally {
      setTestingSt(false);
    }
  };

  const saveSandbox = async (patch?: any) => {
    setSavingSbx(true);
    try {
      const res = await adminApi.saveSandboxConfig(patch || sbxCfg);
      setSbxCfg(res.config || {});
      setSbxRt(res.runtime || {});
      onToast(`方案 B 沙箱容器开关已${res.config.enabled ? '开启' : '关闭'}`);
    } catch (err: any) {
      onToast(err?.message || '保存方案 B 配置失败', false);
    } finally {
      setSavingSbx(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="平台开关与基础设施配置中心"
        subtitle="将 C 端注册/邀请码/手机号登录、对象存储 OSS/R2、方案 B 每用户独立沙箱容器全部做成随时可启停的配置开关"
        actions={
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            刷新状态
          </button>
        }
      />

      {/* Top Switch Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'auth' as SubTab, label: '注册 / 邀请码 / 手机号登录', icon: Smartphone, on: authCfg.allow_self_register || authCfg.allow_phone_login },
          { id: 'storage' as SubTab, label: '对象存储（OSS / R2 / S3）', icon: Cloud, on: stCfg.enabled },
          { id: 'sandbox' as SubTab, label: '方案 B · 独立沙箱容器', icon: Box, on: sbxCfg.enabled },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-brand text-white border-brand shadow-xs'
                  : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  active
                    ? 'bg-white/20 text-white'
                    : t.on
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-subtle text-muted'
                }`}
              >
                {t.on ? '已开' : '未开'}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Self-Register, Invite Codes & Phone SMS Login */}
      {tab === 'auth' && (
        <div className="space-y-5">
          <Card
            title="C 端自助注册与手机号验证码登录开关"
            subtitle="关闭时仅管理员可在后台建号；开启后社区登录弹窗与工作台登录页自动露出注册 / 手机验证码登录入口"
            right={
              canManage && (
                <button
                  type="button"
                  disabled={savingAuth}
                  onClick={() => saveAuth()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingAuth ? '保存中...' : '保存开关与短信配置'}
                </button>
              )
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
              {[
                {
                  key: 'allow_self_register',
                  title: '开放 C 端自助注册',
                  desc: '允许访客在登录页自行创建普通成员账号',
                  icon: UserPlus,
                },
                {
                  key: 'require_invite_code',
                  title: '注册必须校验邀请码',
                  desc: '开启后必须输入下方签发的有效邀请码方可完成注册',
                  icon: Ticket,
                },
                {
                  key: 'allow_phone_login',
                  title: '开启手机号短信验证码登录',
                  desc: '登录页自动展示「手机验证码」标签页，支持 60 秒防刷频控',
                  icon: Smartphone,
                },
                {
                  key: 'auto_create_on_phone_login',
                  title: '新手机号验证后自动建号',
                  desc: '未绑定手机号通过验证码校验后自动创建普通成员并登录',
                  icon: KeyRound,
                },
              ].map((sw) => {
                const Icon = sw.icon;
                const val = Boolean(authCfg[sw.key]);
                return (
                  <div key={sw.key} className="p-3.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">{sw.title}</div>
                        <div className="text-[11px] text-muted mt-0.5">{sw.desc}</div>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={val}
                      disabled={!canManage}
                      onChange={(next) => {
                        const updated = { ...authCfg, [sw.key]: next };
                        setAuthCfg(updated);
                        void saveAuth({ [sw.key]: next });
                      }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-4 border-t border-line">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">新用户默认落入租户</label>
                <select
                  value={authCfg.default_tenant_id || 'default'}
                  disabled={!canManage}
                  onChange={(e) => setAuthCfg({ ...authCfg, default_tenant_id: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.slug})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">新用户默认角色</label>
                <select
                  value={authCfg.default_role_id || 'member'}
                  disabled={!canManage}
                  onChange={(e) => setAuthCfg({ ...authCfg, default_role_id: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  <option value="member">标准工作台成员 (member)</option>
                  <option value="viewer">只读访客成员 (viewer)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1 flex items-center gap-1.5">
                  <span>短信通道驱动</span>
                  {authCfg.sms_provider === 'aliyun' && <InfraIcon kind="aliyun" size={14} />}
                  {authCfg.sms_provider === 'tencent' && <InfraIcon kind="tencent" size={14} />}
                </label>
                <select
                  value={authCfg.sms_provider || 'debug'}
                  disabled={!canManage}
                  onChange={(e) => setAuthCfg({ ...authCfg, sms_provider: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  <option value="debug">调试演示模式（验证码页面回显，零费用测试）</option>
                  <option value="webhook">自定义 HTTP Webhook 短信网关</option>
                  <option value="aliyun">阿里云短信服务 (Aliyun SMS)</option>
                  <option value="tencent">腾讯云短信服务 (Tencent SMS)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">短信网关 Webhook / Endpoint</label>
                <input
                  value={authCfg.sms_webhook_url || ''}
                  disabled={!canManage}
                  onChange={(e) => setAuthCfg({ ...authCfg, sms_webhook_url: e.target.value })}
                  placeholder="https://sms-gateway.example.com/send"
                  className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">短信签名名称</label>
                <input
                  value={authCfg.sms_sign_name || ''}
                  disabled={!canManage}
                  onChange={(e) => setAuthCfg({ ...authCfg, sms_sign_name: e.target.value })}
                  placeholder="ArgiAI"
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">短信模板 ID / Access Key</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={authCfg.sms_template_code || ''}
                    disabled={!canManage}
                    onChange={(e) => setAuthCfg({ ...authCfg, sms_template_code: e.target.value })}
                    placeholder="SMS_123456"
                    className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                  <input
                    type="password"
                    value={authCfg.sms_api_key || ''}
                    disabled={!canManage}
                    onChange={(e) => setAuthCfg({ ...authCfg, sms_api_key: e.target.value })}
                    placeholder={authCfg.has_sms_key ? '已保存（留空不变）' : 'API Key'}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Invite Code Pool */}
          <Card title="注册邀请码管理池" subtitle="支持指定目标租户、默认角色、最大可用次数与过期天数，随时一键吊销">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 mb-4 p-3 rounded-xl bg-panel border border-line">
              <select value={invTenant} onChange={(e) => setInvTenant(e.target.value)} className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink">
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select value={invRole} onChange={(e) => setInvRole(e.target.value)} className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink">
                <option value="member">member</option>
                <option value="viewer">viewer</option>
                <option value="operator">operator</option>
              </select>
              <input type="number" min={1} value={invMaxUses} onChange={(e) => setInvMaxUses(Number(e.target.value) || 1)} placeholder="可用次数" title="最大使用次数" className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink" />
              <input type="number" min={1} value={invDays} onChange={(e) => setInvDays(Number(e.target.value) || 30)} placeholder="有效天数" title="有效天数" className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink" />
              <input value={invNote} onChange={(e) => setInvNote(e.target.value)} placeholder="备注（如：首批内测）" className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink" />
              <button type="button" onClick={createInvite} className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> 签发邀请码
              </button>
            </div>

            {invites.length === 0 ? (
              <EmptyState text="尚未签发邀请码，可在上方一键生成" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-muted border-b border-line">
                      <th className="pb-2">邀请码</th>
                      <th className="pb-2">目标租户 / 角色</th>
                      <th className="pb-2">用量</th>
                      <th className="pb-2">状态</th>
                      <th className="pb-2">过期时间</th>
                      <th className="pb-2">备注</th>
                      <th className="pb-2 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {invites.map((it) => (
                      <tr key={it.id} className="hover:bg-panel/60">
                        <td className="py-2.5 font-mono font-bold text-ink">
                          <span className="inline-flex items-center gap-1.5">
                            {it.code}
                            <button
                              type="button"
                              title="复制邀请码"
                              onClick={() => {
                                navigator.clipboard?.writeText(it.code);
                                onToast(`已复制邀请码 ${it.code}`);
                              }}
                              className="text-muted hover:text-brand cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </span>
                        </td>
                        <td className="py-2.5 text-muted">{it.tenant_id} · {it.role_id}</td>
                        <td className="py-2.5 font-mono">{it.used_count} / {it.max_uses}</td>
                        <td className="py-2.5">
                          <Badge tone={it.status === 'active' ? 'green' : it.status === 'exhausted' ? 'amber' : 'red'}>
                            {it.status === 'active' ? '有效' : it.status === 'exhausted' ? '已用完' : '已吊销'}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-muted">{formatTime(it.expires_at)}</td>
                        <td className="py-2.5 text-muted">{it.note || '—'}</td>
                        <td className="py-2.5 text-right space-x-1">
                          {it.status === 'active' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateInviteCode(it.id, 'revoked');
                                onToast(`已吊销 ${it.code}`);
                                await loadAll();
                              }}
                              className="px-2 py-1 rounded-lg text-[11px] bg-amber-500/10 text-amber-700 dark:text-amber-300 cursor-pointer"
                            >
                              吊销
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await adminApi.deleteInviteCode(it.id);
                              await loadAll();
                            }}
                            className="p-1 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: Object Storage (OSS / R2 / S3 / COS / MinIO) */}
      {tab === 'storage' && (
        <Card
          title="对象存储配置（阿里云 OSS / Cloudflare R2 / 腾讯云 COS / AWS S3 / MinIO）"
          subtitle="开启后，用户头像上传与 CMS 富文本插图/视频直传至目标存储桶；关闭则自动回落本地磁盘 var/avatars 与 var/cms_media"
          right={
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testingSt}
                onClick={testStorage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-panel border border-line text-ink hover:border-brand cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                {testingSt ? '探测中...' : '测试连通性'}
              </button>
              {canManage && (
                <button
                  type="button"
                  disabled={savingSt}
                  onClick={() => saveStorage()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSt ? '保存中...' : '保存存储配置'}
                </button>
              )}
            </div>
          }
        >
          <div className="p-3.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <HardDrive className="w-4 h-4 text-brand" />
              <div>
                <div className="text-xs font-semibold text-ink">启用远程对象存储（OSS / R2 / S3）</div>
                <div className="text-[11px] text-muted">随时可开关切换；开启前建议先点右上角「测试连通性」验证签名与 Bucket 权限</div>
              </div>
            </div>
            <ToggleSwitch
              checked={Boolean(stCfg.enabled)}
              disabled={!canManage}
              onChange={(v) => {
                setStCfg({ ...stCfg, enabled: v });
                void saveStorage({ enabled: v });
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
            {STORAGE_PRESETS.map((p) => {
              const active = (stCfg.provider || 'local') === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setStCfg({
                      ...stCfg,
                      provider: p.id,
                      endpoint: p.endpoint || stCfg.endpoint,
                      region: p.region || stCfg.region,
                    })
                  }
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border text-left transition cursor-pointer ${
                    active ? 'bg-brand-soft text-brand border-brand/40 font-semibold shadow-2xs' : 'bg-panel text-ink border-line hover:border-brand/30'
                  }`}
                >
                  <StorageProviderIcon provider={p.id} size={18} />
                  <span className="truncate">{p.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">S3 兼容 Endpoint 地址</label>
              <input value={stCfg.endpoint || ''} onChange={(e) => setStCfg({ ...stCfg, endpoint: e.target.value })} placeholder="https://oss-cn-hangzhou.aliyuncs.com" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Bucket 存储桶名</label>
                <input value={stCfg.bucket || ''} onChange={(e) => setStCfg({ ...stCfg, bucket: e.target.value })} placeholder="argiai-media" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Region 区域</label>
                <input value={stCfg.region || 'auto'} onChange={(e) => setStCfg({ ...stCfg, region: e.target.value })} placeholder="auto / cn-hangzhou" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Access Key ID</label>
              <input value={stCfg.access_key_id || ''} onChange={(e) => setStCfg({ ...stCfg, access_key_id: e.target.value })} placeholder="LTAI5t..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Secret Access Key</label>
              <input type="password" value={stCfg.secret_access_key || ''} onChange={(e) => setStCfg({ ...stCfg, secret_access_key: e.target.value })} placeholder={stCfg.has_secret ? '已加密保存（留空不变）' : '输入 Secret Key'} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">自定义 CDN 公网访问域名（可选）</label>
              <input value={stCfg.public_base_url || ''} onChange={(e) => setStCfg({ ...stCfg, public_base_url: e.target.value })} placeholder="https://cdn.argi.example.com" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">对象路径前缀</label>
                <input value={stCfg.key_prefix || 'argiai'} onChange={(e) => setStCfg({ ...stCfg, key_prefix: e.target.value })} placeholder="argiai" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink cursor-pointer">
                <input type="checkbox" checked={stCfg.path_style !== false} onChange={(e) => setStCfg({ ...stCfg, path_style: e.target.checked })} className="accent-brand" />
                <span>Path-Style 路径</span>
              </label>
            </div>
          </div>

          {stTestRes && (
            <div className={`mt-4 p-3 rounded-xl text-xs border ${stTestRes.ok ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'}`}>
              {stTestRes.ok ? <CheckCircle2 className="w-4 h-4 inline mr-1.5" /> : null}
              {stTestRes.ok ? stTestRes.detail : `测试失败：${stTestRes.error}`}
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Plan B Ephemeral Per-User Sandbox Containers */}
      {tab === 'sandbox' && (
        <div className="space-y-5">
          <Card
            title="方案 B · 每用户独立短生命周期沙箱容器开关与配额"
            subtitle="默认关闭（C 端成员走无 Shell 租户目录沙箱）；开启后按配额为 C 端用户动态拉起隔离 Docker 容器并在到期后自动回收"
            right={
              canManage && (
                <button
                  type="button"
                  disabled={savingSbx}
                  onClick={() => saveSandbox()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存沙箱配额
                </button>
              )
            }
          >
            <div className="p-3.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <InfraIcon kind="docker" size={20} withBadge />
                <div>
                  <div className="text-xs font-semibold text-ink">启用每用户独立短生命周期沙箱容器（方案 B）</div>
                  <div className="text-[11px] text-muted">
                    运行时状态：<b className="text-ink">{sbxRt.docker_available ? 'Docker Live 就绪' : '安全最小权限模式（未挂宿主机 docker.sock）'}</b> — {sbxRt.detail}
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={Boolean(sbxCfg.enabled)}
                disabled={!canManage}
                onChange={(v) => {
                  setSbxCfg({ ...sbxCfg, enabled: v });
                  void saveSandbox({ enabled: v });
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">基础沙箱镜像</label>
                <input value={sbxCfg.image || 'python:3.12-slim'} onChange={(e) => setSbxCfg({ ...sbxCfg, image: e.target.value })} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">单容器 CPU / 内存上限</label>
                <div className="grid grid-cols-2 gap-2">
                  <input value={sbxCfg.cpus || '0.5'} onChange={(e) => setSbxCfg({ ...sbxCfg, cpus: e.target.value })} placeholder="0.5" className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
                  <input value={sbxCfg.mem_limit || '256m'} onChange={(e) => setSbxCfg({ ...sbxCfg, mem_limit: e.target.value })} placeholder="256m" className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">网络隔离模式</label>
                <select value={sbxCfg.network_mode || 'none'} onChange={(e) => setSbxCfg({ ...sbxCfg, network_mode: e.target.value })} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                  <option value="none">完全断网 none（推荐，防内网扫描与反弹 Shell）</option>
                  <option value="bridge">受限桥接 bridge</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">最大进程数 (pids_limit)</label>
                <input type="number" value={sbxCfg.pids_limit || 64} onChange={(e) => setSbxCfg({ ...sbxCfg, pids_limit: Number(e.target.value) || 64 })} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">自动回收周期 TTL（分钟）</label>
                <input type="number" value={sbxCfg.ttl_minutes || 30} onChange={(e) => setSbxCfg({ ...sbxCfg, ttl_minutes: Number(e.target.value) || 30 })} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">全平台并发沙箱上限</label>
                <input type="number" value={sbxCfg.max_concurrent_containers || 10} onChange={(e) => setSbxCfg({ ...sbxCfg, max_concurrent_containers: Number(e.target.value) || 10 })} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>
          </Card>

          <Card
            title="沙箱容器生命周期管理"
            subtitle="实时查看、按用户测试拉起、手动停止及批量回收过期沙箱实例"
            right={
              canManage && (
                <div className="flex items-center gap-2 flex-wrap">
                  <input value={provUser} onChange={(e) => setProvUser(e.target.value)} placeholder="用户名" className="w-32 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await adminApi.provisionSandboxInstance({ username: provUser, tenant_id: scopeTenant !== '*' ? scopeTenant : 'default' });
                        onToast(`已为用户 ${provUser} 分配沙箱 ${res.item.container_name}`);
                        await loadAll();
                      } catch (err: any) {
                        onToast(err?.message || '拉起失败', false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> 测试拉起
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await adminApi.reapSandboxInstances();
                      onToast(`已清理过期沙箱：${res.reaped} 个`);
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs bg-panel border border-line text-ink hover:bg-subtle cursor-pointer"
                  >
                    清理过期
                  </button>
                </div>
              )
            }
          >
            {sbxItems.length === 0 ? (
              <EmptyState text="当前暂无运行或历史沙箱实例" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-muted border-b border-line">
                      <th className="pb-2">容器名</th>
                      <th className="pb-2">所属用户 / 租户</th>
                      <th className="pb-2">镜像 / 配额</th>
                      <th className="pb-2">状态</th>
                      <th className="pb-2">到期时间</th>
                      <th className="pb-2 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {sbxItems.map((it) => (
                      <tr key={it.id} className="hover:bg-panel/60">
                        <td className="py-2.5 font-mono text-ink">{it.container_name}</td>
                        <td className="py-2.5">{it.username} <span className="text-muted">({it.tenant_id})</span></td>
                        <td className="py-2.5 font-mono text-muted">{it.image} · {it.cpu_limit}c/{it.mem_limit}</td>
                        <td className="py-2.5">
                          <Badge tone={it.status === 'running' ? 'green' : it.status === 'simulated' ? 'blue' : 'default'}>{it.status}</Badge>
                        </td>
                        <td className="py-2.5 text-muted">{formatTime(it.expires_at)}</td>
                        <td className="py-2.5 text-right">
                          {it.status !== 'stopped' && canManage && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.stopSandboxInstance(it.id);
                                onToast(`已回收沙箱 ${it.container_name}`);
                                await loadAll();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 text-red-600 cursor-pointer"
                            >
                              <Square className="w-3 h-3" /> 停止回收
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
