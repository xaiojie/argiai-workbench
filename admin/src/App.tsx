import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  ClipboardList,
  Coins,
  Cpu,
  Database,
  FileSearch,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessagesSquare,
  Moon,
  Newspaper,
  Package,
  Server,
  Shield,
  ShieldAlert,
  Sliders,
  Sun,
  ToggleRight,
  Users,
  X,
} from 'lucide-react';
import {
  adminApi,
  setAdminScopeTenant,
  setToken,
  setUnauthorizedHandler,
  type AuthMe,
  type TenantItem,
} from './lib/adminApi';
import { AdminLogin } from './components/AdminLogin';
import { BrandMark } from './components/BrandMark';
import { InfraIcon } from './components/EcosystemIcons';
import { I18nDomBridge, LangSwitcher } from './lib/i18n';

// 所有后台重型业务模块按需懒加载（TipTap 富文本、进化实验室、计费、IM 等均从首屏剥离）
const OverviewSection = lazy(() => import('./components/OverviewSection').then((m) => ({ default: m.OverviewSection })));
const TenantsSection = lazy(() => import('./components/TenantsSection').then((m) => ({ default: m.TenantsSection })));
const UsersSection = lazy(() => import('./components/UsersRolesSection').then((m) => ({ default: m.UsersSection })));
const RolesSection = lazy(() => import('./components/UsersRolesSection').then((m) => ({ default: m.RolesSection })));
const FeaturesPolicySection = lazy(() => import('./components/FeaturesPolicySection').then((m) => ({ default: m.FeaturesPolicySection })));
const CapabilitiesSection = lazy(() => import('./components/CapabilitiesSection').then((m) => ({ default: m.CapabilitiesSection })));
const ApprovalsSection = lazy(() => import('./components/RecordsApprovalsSection').then((m) => ({ default: m.ApprovalsSection })));
const RecordsSection = lazy(() => import('./components/RecordsApprovalsSection').then((m) => ({ default: m.RecordsSection })));
const AuditLogsSection = lazy(() => import('./components/DataSystemAuditSection').then((m) => ({ default: m.AuditLogsSection })));
const DataAssetsSection = lazy(() => import('./components/DataSystemAuditSection').then((m) => ({ default: m.DataAssetsSection })));
const SystemSection = lazy(() => import('./components/DataSystemAuditSection').then((m) => ({ default: m.SystemSection })));
const CmsSection = lazy(() => import('./components/CmsSection').then((m) => ({ default: m.CmsSection })));
const PlatformSwitchesSection = lazy(() => import('./components/PlatformSwitchesSection').then((m) => ({ default: m.PlatformSwitchesSection })));
const ImOpsSection = lazy(() => import('./components/ImOpsSection').then((m) => ({ default: m.ImOpsSection })));
const CommunityOpsSection = lazy(() => import('./components/CommunityOpsSection').then((m) => ({ default: m.CommunityOpsSection })));
const SolutionRequestsSection = lazy(() => import('./components/SolutionRequestsSection').then((m) => ({ default: m.SolutionRequestsSection })));
const IndustryToolsSection = lazy(() => import('./components/IndustryToolsSection').then((m) => ({ default: m.IndustryToolsSection })));
const PacksSection = lazy(() => import('./components/PacksSection').then((m) => ({ default: m.PacksSection })));
const EvolutionLabSection = lazy(() => import('./components/EvolutionLabSection').then((m) => ({ default: m.EvolutionLabSection })));
const BillingSection = lazy(() => import('./components/BillingSection').then((m) => ({ default: m.BillingSection })));

const ADMIN_ME_CACHE_KEY = 'argiai_me_cache_v1';
function readAdminToken(): string {
  try {
    return (
      localStorage.getItem('argiai_auth_token') ||
      localStorage.getItem('argiai_token') ||
      sessionStorage.getItem('argiai_auth_token') ||
      ''
    ).trim();
  } catch {
    return '';
  }
}
function readAdminCachedMe(): AuthMe | null {
  try {
    const tok = readAdminToken();
    if (!tok) return null;
    const raw = localStorage.getItem(ADMIN_ME_CACHE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && p.tokTail === tok.slice(-16) && p.me?.authenticated) return p.me as AuthMe;
  } catch {}
  return null;
}
function writeAdminCachedMe(me: AuthMe | null) {
  try {
    if (!me) {
      localStorage.removeItem(ADMIN_ME_CACHE_KEY);
      return;
    }
    const tok = readAdminToken();
    if (tok) localStorage.setItem(ADMIN_ME_CACHE_KEY, JSON.stringify({ tokTail: tok.slice(-16), me }));
  } catch {}
}

const ADMIN_TITLES = {
  zh: 'ArgiAI · 企业级管理后台',
  ja: 'ArgiAI · エンタープライズ管理コンソール',
  en: 'ArgiAI · Enterprise Admin Console',
};

type NavKey =
  | 'dashboard'
  | 'tenants'
  | 'users'
  | 'roles'
  | 'billing'
  | 'features'
  | 'platform'
  | 'capabilities'
  | 'cms'
  | 'im_ops'
  | 'community_ops'
  | 'solutions'
  | 'packs'
  | 'industry'
  | 'evolution'
  | 'records'
  | 'approvals'
  | 'data'
  | 'system'
  | 'audit';

interface NavGroup {
  title: string;
  items: Array<{ id: NavKey; label: string; icon: React.ComponentType<{ className?: string }>; perm?: string }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: '运营总览',
    items: [{ id: 'dashboard', label: '总览仪表盘', icon: LayoutDashboard, perm: 'admin.access' }],
  },
  {
    title: '多租户与权限治理',
    items: [
      { id: 'tenants', label: '租户与配额', icon: Building2, perm: 'tenant.read' },
      { id: 'users', label: '用户与账号', icon: Users, perm: 'user.read' },
      { id: 'roles', label: '角色与 RBAC', icon: Shield, perm: 'role.read' },
      { id: 'billing', label: '计费、积分与支付', icon: Coins, perm: 'admin.access' },
    ],
  },
  {
    title: '能力开关与引擎运维',
    items: [
      { id: 'features', label: '20 项能力开关与安全', icon: Sliders, perm: 'tenant.read' },
      { id: 'platform', label: '注册 / OSS / 沙箱开关', icon: ToggleRight, perm: 'admin.access' },
      { id: 'capabilities', label: '模型 / Skill / MCP', icon: Cpu, perm: 'capability.read' },
      { id: 'cms', label: '社区内容 CMS', icon: Newspaper, perm: 'admin.access' },
    ],
  },
  {
    title: '协作、行业与进化',
    items: [
      { id: 'im_ops', label: 'Argi IM 与风控治理', icon: MessagesSquare, perm: 'admin.access' },
      { id: 'community_ops', label: '社区运营（活动/圈子/投稿）', icon: Users, perm: 'admin.access' },
      { id: 'solutions', label: '方案受理', icon: MessagesSquare, perm: 'admin.access' },
      { id: 'packs', label: '行业包与授权', icon: Package, perm: 'admin.access' },
      { id: 'industry', label: '知识库 / 邮件 / Odoo', icon: Briefcase, perm: 'admin.access' },
      { id: 'evolution', label: '进化实验室（沙箱研发）', icon: FlaskConical, perm: 'admin.access' },
    ],
  },
  {
    title: '记录、数据与审计',
    items: [
      { id: 'records', label: '全量业务记录', icon: ClipboardList, perm: 'session.read' },
      { id: 'approvals', label: '高危安全审批', icon: ShieldAlert, perm: 'approval.read' },
      { id: 'data', label: '记忆 / 文件 / 社区', icon: FolderKanban, perm: 'memory.read' },
      { id: 'system', label: '系统与 MySQL 运维', icon: Server, perm: 'capability.read' },
      { id: 'audit', label: '全量操作审计', icon: FileSearch, perm: 'audit.read' },
    ],
  },
];

export const App: React.FC = () => {
  const [initialAdminMe] = useState<AuthMe | null>(() => readAdminCachedMe());
  const [authChecked, setAuthChecked] = useState<boolean>(() => Boolean(initialAdminMe) || !readAdminToken());
  const [me, setMe] = useState<AuthMe | null>(() => initialAdminMe);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [activeNav, setActiveNav] = useState<NavKey>(() => {
    const h = window.location.hash.replace(/^#/, '');
    if (h === 'evolution' || h === 'lab') return 'evolution';
    return 'dashboard';
  });
  const [labFullscreen, setLabFullscreen] = useState(() => {
    const h = window.location.hash.replace(/^#/, '');
    return h === 'evolution' || h === 'lab';
  });
  const [mobileMenu, setMobileMenu] = useState(false);

  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [scopeTenant, setScopeTenant] = useState<string>(() => {
    if (!initialAdminMe) return '*';
    const initScope = initialAdminMe.is_super_admin ? '*' : initialAdminMe.tenant_id;
    setAdminScopeTenant(initScope);
    return initScope;
  });
  const [dbBadge, setDbBadge] = useState<string>('MySQL');
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const [dark, setDark] = useState(
    () => (localStorage.getItem('argiai_theme') || localStorage.getItem('way-theme')) === 'dark',
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    const val = dark ? 'dark' : 'light';
    localStorage.setItem('argiai_theme', val);
    localStorage.setItem('way-theme', val);
  }, [dark]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      writeAdminCachedMe(null);
      setMe(null);
      setSessionExpired(true);
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'argiai_auth_token' || e.key === 'argiai_token' || e.key === null) {
        const hasTok = Boolean(localStorage.getItem('argiai_auth_token') || sessionStorage.getItem('argiai_auth_token'));
        if (!hasTok) {
          writeAdminCachedMe(null);
          setMe(null);
          setSessionExpired(false);
        } else {
          adminApi.me().then((cur) => {
            if (cur?.authenticated) initSession(cur);
          }).catch(() => {});
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      setUnauthorizedHandler(null);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const showToast = (text: string, ok = true) => {
    setToast({ text, ok });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3600);
  };

  const refreshTenantsAndMeta = async (user: AuthMe) => {
    try {
      const [tRes, ov] = await Promise.all([
        adminApi.listTenants(),
        adminApi.overview(user.is_super_admin ? undefined : user.tenant_id),
      ]);
      setTenants(tRes.items);
      if (ov?.db_info?.engine) {
        setDbBadge(`${ov.db_info.engine} ${ov.db_info.version || ''}`.trim());
      }
      setPendingApprovals(ov?.stats?.pending_approvals || 0);
    } catch {
      // ignore
    }
  };

  const initSession = async (user: AuthMe) => {
    writeAdminCachedMe(user);
    setMe(user);
    if (!user.is_super_admin) setActiveNav((current) => ['packs', 'solutions'].includes(current) ? 'dashboard' : current);
    setSessionExpired(false);
    const initScope = user.is_super_admin ? '*' : user.tenant_id;
    setScopeTenant(initScope);
    setAdminScopeTenant(initScope);
    setAuthChecked(true);
    if (user.can_access_admin) {
      await refreshTenantsAndMeta(user);
    }
  };

  useEffect(() => {
    const tok = readAdminToken();
    if (!tok) {
      setAuthChecked(true);
      return;
    }
    const cached = readAdminCachedMe();
    if (cached) {
      setMe(cached);
      const initScope = cached.is_super_admin ? '*' : cached.tenant_id;
      setScopeTenant(initScope);
      setAdminScopeTenant(initScope);
      setAuthChecked(true);
    }
    (async () => {
      try {
        const cur = await adminApi.me();
        if (cur?.authenticated) {
          await initSession(cur);
          return;
        }
      } catch {
        // not logged in
      }
      writeAdminCachedMe(null);
      setMe(null);
      setAuthChecked(true);
    })();
  }, []);

  const handleChangeScope = (nextTid: string) => {
    setScopeTenant(nextTid);
    setAdminScopeTenant(nextTid);
  };

  const handleLogout = async () => {
    try {
      await adminApi.logout();
    } catch {
      // ignore
    }
    writeAdminCachedMe(null);
    setToken('');
    setMe(null);
    setSessionExpired(false);
  };

  if (!authChecked) {
    return (
      <>
        <I18nDomBridge portalTitle={ADMIN_TITLES} />
        <div className="h-screen flex items-center justify-center bg-panel text-xs text-muted">
          正在校验管理员权限与多租户上下文...
        </div>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <I18nDomBridge portalTitle={ADMIN_TITLES} />
        <AdminLogin sessionExpired={sessionExpired} onSuccess={initSession} />
      </>
    );
  }

  if (!me.can_access_admin) {
    return (
      <>
        <I18nDomBridge portalTitle={ADMIN_TITLES} />
        <AdminLogin forbiddenUser={me} onSwitchAccount={handleLogout} onSuccess={initSession} />
      </>
    );
  }

  const hasPerm = (perm?: string) => {
    if (!perm) return true;
    return me.permissions.includes('*') || me.permissions.includes(perm);
  };

  const sidebarBody = (
    <div className="h-full flex flex-col bg-surface border-r border-line w-60 select-none">
      <div className="h-14 px-4 border-b border-line flex items-center justify-between shrink-0">
        <a href="/" className="flex items-center gap-2 hover:opacity-85 transition" title="返回阿吉社区首页">
          <BrandMark height={20} />
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-soft text-brand">ADMIN</span>
        </a>
        <button
          type="button"
          onClick={() => setMobileMenu(false)}
          className="md:hidden p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {NAV_GROUPS.map((grp) => {
          const visible = grp.items.filter((i) => hasPerm(i.perm) && (!['packs', 'solutions'].includes(i.id) || me.is_super_admin));
          if (visible.length === 0) return null;
          return (
            <div key={grp.title}>
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {grp.title}
              </div>
              <div className="space-y-0.5">
                {visible.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenu(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                        active
                          ? 'bg-brand-soft text-brand font-semibold border border-brand/20'
                          : 'text-muted hover:text-ink hover:bg-panel border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'approvals' && pendingApprovals > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          {pendingApprovals}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-line space-y-2 shrink-0">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-panel">
          {me.avatar_url && (me.avatar_url.startsWith('/') || me.avatar_url.startsWith('http')) ? (
            <img
              src={me.avatar_url}
              alt={me.display_name || me.subject}
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-line"
            />
          ) : (
            <span
              className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
              style={{ background: me.avatar_color || '#7C3AED' }}
            >
              {(me.display_name || me.subject).slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-ink truncate">{me.display_name || me.subject}</div>
            <div className="text-[10px] text-muted truncate">{me.role_name}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="退出登录"
            className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const immersiveLab = activeNav === 'evolution' && labFullscreen;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-panel text-ink">
      <I18nDomBridge portalTitle={ADMIN_TITLES} />
      {/* Desktop Sidebar */}
      {!immersiveLab && <aside className="hidden md:block h-full shrink-0">{sidebarBody}</aside>}

      {/* Mobile Drawer */}
      {!immersiveLab && mobileMenu && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/45" onClick={() => setMobileMenu(false)} />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Governance Header */}
        {!immersiveLab && (
        <header className="h-14 px-4 lg:px-6 bg-surface border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="md:hidden p-1.5 rounded-lg text-ink hover:bg-subtle cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Tenant Isolation Scope Switcher */}
            {me.is_super_admin ? (
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-brand shrink-0 hidden sm:block" />
                <select
                  value={scopeTenant}
                  onChange={(e) => handleChangeScope(e.target.value)}
                  className="min-w-0 max-w-[180px] sm:max-w-[260px] truncate px-2.5 py-1.5 text-xs font-medium bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                >
                  <option value="*">全平台视角（所有租户）</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      租户隔离：{t.name} ({t.slug})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="inline-flex min-w-0 items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">租户隔离：{me.tenant_name}</span>
              </div>
            )}

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium border border-emerald-500/20 whitespace-nowrap shrink-0">
              <InfraIcon kind="mysql" size={14} />
              <span>{dbBadge}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/"
              className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-subtle transition"
            >
              阿吉社区
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
            </a>
            <a
              href="/im/"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium text-muted hover:text-brand hover:bg-brand-soft/60 transition"
            >
              Argi IM
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
            </a>
            <a
              href="/workbench/"
              title="智能工作台"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand-soft text-brand hover:bg-brand hover:text-white transition"
            >
              <span className="max-sm:sr-only">智能工作台</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <LangSwitcher variant="pill" />
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-xl text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              title={dark ? '切换浅色主题' : '切换深色主题'}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>
        )}

        {/* Scrollable Content */}
        <main className={`flex-1 ${immersiveLab ? 'overflow-hidden p-2 lg:p-3' : 'overflow-y-auto p-4 lg:p-6'}`}>
          <div className={immersiveLab ? 'w-full h-full' : 'max-w-7xl mx-auto'}>
            <Suspense fallback={<div className="py-16 text-center text-xs text-muted">正在加载管理模块...</div>}>
            {activeNav === 'dashboard' && (
              <OverviewSection
                me={me}
                scopeTenant={scopeTenant}
                onJump={(t) => setActiveNav(t as NavKey)}
                onToast={showToast}
                onPendingCountChange={setPendingApprovals}
              />
            )}
            {activeNav === 'tenants' && (
              <TenantsSection
                me={me}
                onTenantsChanged={() => refreshTenantsAndMeta(me)}
                onToast={showToast}
              />
            )}
            {activeNav === 'users' && (
              <UsersSection me={me} scopeTenant={scopeTenant} tenants={tenants} onToast={showToast} />
            )}
            {activeNav === 'roles' && (
              <RolesSection me={me} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'billing' && (
              <BillingSection me={me} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'features' && (
              <FeaturesPolicySection me={me} scopeTenant={scopeTenant} tenants={tenants} onToast={showToast} />
            )}
            {activeNav === 'platform' && (
              <PlatformSwitchesSection me={me} scopeTenant={scopeTenant} tenants={tenants} onToast={showToast} />
            )}
            {activeNav === 'capabilities' && (
              <CapabilitiesSection me={me} onToast={showToast} />
            )}
            {activeNav === 'cms' && (
              <CmsSection me={me} onToast={showToast} />
            )}
            {activeNav === 'im_ops' && (
              <ImOpsSection me={me} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'community_ops' && (
              <CommunityOpsSection scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'solutions' && me.is_super_admin && (
              <SolutionRequestsSection key={scopeTenant} />
            )}
            {activeNav === 'packs' && me.is_super_admin && (
              <PacksSection key={scopeTenant} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'industry' && (
              <IndustryToolsSection me={me} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'evolution' && (
              <EvolutionLabSection
                me={me}
                scopeTenant={scopeTenant}
                onToast={showToast}
                fullscreen={labFullscreen}
                onToggleFullscreen={() => setLabFullscreen((v) => !v)}
              />
            )}
            {activeNav === 'records' && (
              <RecordsSection me={me} scopeTenant={scopeTenant} onToast={showToast} />
            )}
            {activeNav === 'approvals' && (
              <ApprovalsSection
                me={me}
                scopeTenant={scopeTenant}
                onToast={showToast}
                onPendingCountChange={setPendingApprovals}
              />
            )}
            {activeNav === 'data' && (
              <DataAssetsSection me={me} scopeTenant={scopeTenant} tenants={tenants} onToast={showToast} />
            )}
            {activeNav === 'system' && (
              <SystemSection me={me} onToast={showToast} />
            )}
            {activeNav === 'audit' && (
              <AuditLogsSection scopeTenant={scopeTenant} onToast={showToast} />
            )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg border ${
            toast.ok
              ? 'bg-slate-900 text-white border-slate-700 dark:bg-white dark:text-slate-900'
              : 'bg-red-600 text-white border-red-500'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};
