import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { api, setToken, setUnauthorizedHandler } from './lib/api';
import type { HealthSummary, Session } from './types/api';
import { LoginView } from './components/LoginView';
import { Sidebar, type NavTab } from './components/Sidebar';
import { PackWorkspace } from './components/packs/PackWorkspace';
import { WorkspaceChat } from './components/WorkspaceChat';
import type { ProfileSubTab } from './components/ProfileView';
import { BrandMark } from './components/BrandMark';
import { I18nDomBridge } from './lib/i18n';

// 非首屏重型视图全部按需懒加载，首屏仅加载侧栏 + 对话核心，大幅缩减初始 JS 体积
const ProjectsView = lazy(() => import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView })));
const ImWorkspaceView = lazy(() => import('./components/ImWorkspaceView').then((m) => ({ default: m.ImWorkspaceView })));
const TasksView = lazy(() => import('./components/TasksView').then((m) => ({ default: m.TasksView })));
const BrainView = lazy(() => import('./components/BrainView').then((m) => ({ default: m.BrainView })));
const ProServicesView = lazy(() => import('./components/ProServicesView').then((m) => ({ default: m.ProServicesView })));
const EnterpriseAppsView = lazy(() => import('./components/EnterpriseAppsView').then((m) => ({ default: m.EnterpriseAppsView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const ProfileView = lazy(() => import('./components/ProfileView').then((m) => ({ default: m.ProfileView })));
const RechargeModal = lazy(() => import('./components/RechargeModal').then((m) => ({ default: m.RechargeModal })));

const ME_CACHE_KEY = 'argiai_me_cache_v1';

function readStoredToken(): string {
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

function readCachedMe(): any | null {
  try {
    const tok = readStoredToken();
    if (!tok) return null;
    const raw = localStorage.getItem(ME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.tokTail === tok.slice(-16) && parsed.me?.authenticated && parsed.me?.subject) {
      return parsed.me;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCachedMe(me: any | null) {
  try {
    if (!me) {
      localStorage.removeItem(ME_CACHE_KEY);
      return;
    }
    const tok = readStoredToken();
    if (!tok) return;
    localStorage.setItem(ME_CACHE_KEY, JSON.stringify({ tokTail: tok.slice(-16), me }));
  } catch {
    // ignore
  }
}

const TabLoadingFallback = (
  <div className="flex-1 flex items-center justify-center text-xs text-muted">正在加载模块...</div>
);

const WORKBENCH_TITLES = {
  zh: 'Argi 工作台 · 行业智能体工作平台',
  ja: 'Argi ワークベンチ · AI作業プラットフォーム',
  en: 'Argi Workbench · Industry Agent Platform',
};

function readInitialTab(): NavTab {
  const t = new URLSearchParams(window.location.search).get('tab');
  if (t === 'projects' || t === 'tasks' || t === 'brain' || t === 'services' || t === 'settings' || t === 'chat' || t === 'profile' || t === 'im' || t === 'apps') return t;
  return 'chat';
}

function readInitialProfileSubTab(): ProfileSubTab {
  const s = new URLSearchParams(window.location.search).get('sub');
  if (s === 'billing' || s === 'edit' || s === 'saved' || s === 'security' || s === 'overview') return s;
  return 'overview';
}

class ModuleErrorBoundary extends React.Component<
  { resetKey: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { resetKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || '页面渲染遇到异常' };
  }
  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full p-6 rounded-2xl bg-panel border border-line text-center space-y-3">
            <div className="text-sm font-semibold text-ink">当前页面模块渲染异常</div>
            <p className="text-xs text-muted break-all">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
            >
              重新加载该模块
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  // 零延迟首屏秒开：无 Token 直接跳过 /api/auth/me 401 探测；有匹配缓存则首帧即渲染工作台骨架，后台静默校验
  const [initialCache] = useState<any | null>(() => readCachedMe());
  const [authChecked, setAuthChecked] = useState<boolean>(() => Boolean(initialCache) || !readStoredToken());
  const [subject, setSubject] = useState<string>(() => initialCache?.subject || '');
  const [packUser, setPackUser] = useState(() => ({
    id: initialCache?.user_id || initialCache?.subject || '',
    tenant: initialCache?.tenant_id || '',
  }));
  const [displayName, setDisplayName] = useState<string>(() => initialCache?.display_name || initialCache?.subject || '');
  const [avatarColor, setAvatarColor] = useState<string>(() => initialCache?.avatar_color || '#7C3AED');
  const [avatarUrl, setAvatarUrl] = useState<string>(() => initialCache?.avatar_url || '');
  const [roleTitle, setRoleTitle] = useState<string>(() => initialCache?.role_title || 'ArgiAI 工作台成员');
  const [canAutoApprove, setCanAutoApprove] = useState<boolean>(() => Boolean(initialCache?.can_auto_approve));
  const [features, setFeatures] = useState<Record<string, boolean>>(() => initialCache?.features || {});
  const [permissions, setPermissions] = useState<string[]>(() => initialCache?.permissions || []);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>(readInitialTab);
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>(readInitialProfileSubTab);
  const [creditsBalance, setCreditsBalance] = useState<number>(() =>
    typeof initialCache?.credits_balance === 'number' ? initialCache.credits_balance : 0,
  );
  const [billingEnabled, setBillingEnabled] = useState<boolean>(() =>
    typeof initialCache?.billing_enabled === 'boolean' ? initialCache.billing_enabled : true,
  );
  const [creditsExempt, setCreditsExempt] = useState<boolean>(() => Boolean(initialCache?.credits_exempt));
  const [rechargeOpen, setRechargeOpen] = useState<boolean>(() => new URLSearchParams(window.location.search).get('recharge') === '1');
  const [rechargeHint, setRechargeHint] = useState<string>('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(
    () => (localStorage.getItem('argiai_theme') || localStorage.getItem('way-theme')) === 'dark',
  );

  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [focusedTaskId, setFocusedTaskId] = useState('');
  const [focusedProjectId, setFocusedProjectId] = useState('');
  const [initialChannelId] = useState(() => new URLSearchParams(window.location.search).get('channel') || '');
  const [initialAsk, setInitialAsk] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('ask');
    return q ? q.trim() : '';
  });
  const [initialRefRoute, setInitialRefRoute] = useState(() => {
    const r = new URLSearchParams(window.location.search).get('ref_route');
    return r ? r.trim() : '';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    const val = dark ? 'dark' : 'light';
    localStorage.setItem('argiai_theme', val);
    localStorage.setItem('way-theme', val);
  }, [dark]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      writeCachedMe(null);
      setSubject('');
      setPackUser({ id: '', tenant: '' });
      setSessions([]);
      setActiveSessionId('');
      setSessionExpired(true);
    });
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'argiai_auth_token' && ev.key !== 'argiai_token') return;
      if (!ev.newValue) {
        writeCachedMe(null);
        setSubject('');
        setPackUser({ id: '', tenant: '' });
        setSessions([]);
        setActiveSessionId('');
        return;
      }
      // 另一标签页切换了账号登录态 -> 重新同步身份与会话列表，杜绝跨账号头像/会话串台
      window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      setUnauthorizedHandler(null);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const applyMeProfile = (me: any) => {
    if (!me?.authenticated) return;
    writeCachedMe(me);
    setPackUser({ id: me.user_id || me.subject, tenant: me.tenant_id || '' });
    setDisplayName(me.display_name || me.subject);
    setAvatarColor(me.avatar_color || '#7C3AED');
    setAvatarUrl(me.avatar_url || '');
    setRoleTitle(me.role_title || 'ArgiAI 工作台成员');
    setCanAutoApprove(Boolean(me.can_auto_approve));
    setFeatures(me.features || {});
    setPermissions(me.permissions || []);
    if (typeof me.credits_balance === 'number') setCreditsBalance(me.credits_balance);
    if (typeof me.billing_enabled === 'boolean') setBillingEnabled(me.billing_enabled);
    if (typeof me.credits_exempt === 'boolean') setCreditsExempt(me.credits_exempt);
  };

  const refreshProfileIdentity = async () => {
    try {
      const me = await api.me();
      applyMeProfile(me);
    } catch {
      // ignore
    }
  };

  const refreshHealth = async () => {
    try {
      const h = await api.health();
      setHealth(h);
      setPendingApprovals(h.stats?.pending_approvals || 0);
    } catch {
      // ignore
    }
  };

  const lastSessionStorageKey = (uid: string) => (uid ? `argiai_last_session_${uid}` : '');

  const selectSessionAndRemember = (id: string, uidOverride?: string) => {
    setActiveSessionId(id);
    const key = lastSessionStorageKey(uidOverride || subject);
    if (key && id) {
      try {
        localStorage.setItem(key, id);
      } catch {
        // ignore
      }
    }
  };

  const refreshSessions = async (ensureOne = false, preferredSessionId = '', uidOverride = '') => {
    try {
      const res = await api.listSessions();
      if (res.items.length === 0 && ensureOne) {
        const created = await api.createSession('新对话');
        setSessions([created]);
        selectSessionAndRemember(created.id, uidOverride);
        return;
      }
      setSessions(res.items);
      const savedKey = lastSessionStorageKey(uidOverride || subject);
      const rememberedSid = savedKey ? localStorage.getItem(savedKey) || '' : '';
      if (preferredSessionId && res.items.some((s) => s.id === preferredSessionId)) {
        selectSessionAndRemember(preferredSessionId, uidOverride);
      } else if (!activeSessionId && rememberedSid && res.items.some((s) => s.id === rememberedSid)) {
        selectSessionAndRemember(rememberedSid, uidOverride);
      } else if ((!activeSessionId || !res.items.some((s) => s.id === activeSessionId)) && res.items.length > 0) {
        selectSessionAndRemember(res.items[0].id, uidOverride);
      }
    } catch {
      // ignore
    }
  };

  const refreshApprovalsCount = async () => {
    try {
      const res = await api.listApprovals('PENDING');
      setPendingApprovals(res.pending);
    } catch {
      // ignore
    }
  };

  const refreshUnreadNotifications = async () => {
    try {
      const res = await api.listNotifications(true);
      setUnreadNotifications(res.unread || 0);
    } catch {
      // ignore
    }
  };

  const bootstrapAuthed = async (sub: string, fromFreshLogin = false, skipProfileFetch = false) => {
    const params = new URLSearchParams(window.location.search);
    const nextPath = params.get('next') || '';
    const requestedSession = params.get('session') || '';
    const hasAskParam = Boolean((params.get('ask') || '').trim());
    if (fromFreshLogin && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.startsWith('/workbench')) {
      window.location.href = nextPath;
      return;
    }
    setSessionExpired(false);
    if (fromFreshLogin || (subject && subject !== sub)) {
      setActiveSessionId('');
      setSessions([]);
    }
    setSubject(sub);
    setAuthChecked(true);
    let preferredSid = requestedSession;
    // 从阿吉社区文章带着 ?ask=... 跳转追问时，自动新建独立会话，避免混进旧对话
    if (hasAskParam && !preferredSid) {
      try {
        const fresh = await api.createSession('新对话');
        preferredSid = fresh.id;
      } catch {
        // fallback to latest session
      }
    }
    const jobs: Array<Promise<unknown>> = [
      refreshSessions(true, preferredSid, sub),
      refreshHealth(),
      refreshApprovalsCount(),
      refreshUnreadNotifications(),
    ];
    if (!skipProfileFetch) jobs.unshift(refreshProfileIdentity());
    await Promise.all(jobs);
    if (requestedSession || params.has('ask') || params.has('ref_route') || params.has('next') || params.has('tab') || params.has('channel')) {
      try {
        const retained = new URLSearchParams();
        for (const key of ['pack_slug', 'pack_instance', 'pack_demo', 'deliverable', 'revision', 'pack_task']) {
          if (params.get(key)) retained.set(key, params.get(key)!);
        }
        window.history.replaceState({}, '', window.location.pathname + (retained.size ? '?' + retained : ''));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    const tok = readStoredToken();
    if (!tok) {
      setAuthChecked(true);
      return;
    }
    // 若已有首帧缓存身份，立即并行拉取会话/健康/审批数据，同时静默校验最新 /api/auth/me（杜绝串行阻塞与重复请求）
    if (initialCache?.subject) {
      void bootstrapAuthed(initialCache.subject, false, false);
      return;
    }
    (async () => {
      try {
        const me = await api.me();
        if (me.authenticated) {
          applyMeProfile(me);
          await bootstrapAuthed(me.subject, false, true);
          return;
        }
      } catch {
        // Not logged in
      }
      setAuthChecked(true);
    })();
  }, []);

  useEffect(() => {
    if (!subject) return;
    const timer = window.setInterval(() => {
      refreshHealth();
      refreshUnreadNotifications();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [subject]);

  const handleCreateSession = async () => {
    const created = await api.createSession('新对话', health?.default_runner || 'hermes');
    // 立即同步把新会话置顶并设为当前会话，消除点击「新建」后立刻发送落到旧会话的竞态
    setSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
    selectSessionAndRemember(created.id);
    setActiveTab('chat');
    void refreshSessions(false, created.id);
  };

  const handleInvalidSession = async (badId: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== badId);
      if (activeSessionId === badId) {
        if (remaining.length > 0) {
          selectSessionAndRemember(remaining[0].id);
        } else {
          setActiveSessionId('');
        }
      }
      return remaining;
    });
    await refreshSessions(true);
  };

  const handleRenameSession = async (id: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    await api.updateSession(id, { title: clean });
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: clean } : s)));
  };

  const handleDeleteSession = async (id: string) => {
    await api.deleteSession(id);
    const next = sessions.filter((s) => s.id !== id);
    setSessions(next);
    if (activeSessionId === id) {
      if (next.length > 0) {
        setActiveSessionId(next[0].id);
      } else {
        const created = await api.createSession('新对话');
        setSessions([created]);
        setActiveSessionId(created.id);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    writeCachedMe(null);
    setToken('');
    setPackUser({ id: '', tenant: '' });
    setSessionExpired(false);
    setSubject('');
  };

  const isFeatOn = (k: string) => features[k] !== false;
  const hasPerm = (p: string) => permissions.length === 0 || permissions.includes('*') || permissions.includes(p);
  const readOnlyChat = !hasPerm('session.write');

  const visibleTabs: NavTab[] = (['chat', 'projects', 'im', 'tasks', 'brain', 'services', 'apps', 'settings'] as NavTab[]).filter((t) => {
    if (t === 'chat') return isFeatOn('chat');
    if (t === 'projects') return isFeatOn('tasks');
    if (t === 'im') return isFeatOn('im_group_chat');
    if (t === 'tasks') return isFeatOn('tasks');
    if (t === 'brain') return isFeatOn('memory') || isFeatOn('files') || isFeatOn('knowledge_base');
    if (t === 'services') return true;
    if (t === 'apps') return isFeatOn('mail_butler') || isFeatOn('odoo_erp');
    if (t === 'settings') return true;
    return true;
  });

  useEffect(() => {
    if (!subject) return;
    if (activeTab === 'profile') return;
    if (visibleTabs.length > 0 && !visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0]);
    }
  }, [subject, features, permissions, activeTab]);

  if (!authChecked) {
    return (
      <>
        <I18nDomBridge portalTitle={WORKBENCH_TITLES} />
        <div className="h-screen flex items-center justify-center bg-surface text-xs text-muted">
          正在初始化 ArgiAI 工作台...
        </div>
      </>
    );
  }

  if (!subject) {
    return (
      <>
        <I18nDomBridge portalTitle={WORKBENCH_TITLES} />
        <LoginView sessionExpired={sessionExpired} onSuccess={(sub) => bootstrapAuthed(sub, true)} />
      </>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-surface text-ink">
      <I18nDomBridge portalTitle={WORKBENCH_TITLES} />
      <PackWorkspace
        key={subject}
        userId={packUser.id}
        tenantId={packUser.tenant}
        canRead={isFeatOn('tasks') && (hasPerm('task.read') || hasPerm('task.*'))}
        canUseKnowledge={isFeatOn('knowledge_base')}
        canRun={isFeatOn('tasks') && (hasPerm('task.write') || hasPerm('task.*'))}
        canApprove={hasPerm('approval.decide') || hasPerm('approval.*')}
        sidebar={<Sidebar
          activeTab={activeTab}
          visibleTabs={visibleTabs}
          readOnly={readOnlyChat}
          onSelectTab={setActiveTab}
          onOpenProfile={(sub = 'overview') => {
            setProfileSubTab(sub);
            setActiveTab('profile');
          }}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={(sid) => selectSessionAndRemember(sid)}
          onCreateSession={handleCreateSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
          health={health}
          pendingApprovals={pendingApprovals}
          unreadNotifications={unreadNotifications}
          subject={subject}
          displayName={displayName || subject}
          avatarColor={avatarColor}
          avatarUrl={avatarUrl}
          roleTitle={roleTitle}
          creditsBalance={creditsBalance}
          billingEnabled={billingEnabled}
          creditsExempt={creditsExempt}
          onOpenRecharge={() => {
            setRechargeHint('');
            setRechargeOpen(true);
          }}
          dark={dark}
          onToggleTheme={() => setDark((d) => !d)}
          onLogout={handleLogout}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />}
      >
        {/* Mobile Top Nav Bar */}
        <div className="md:hidden h-12 px-3 border-b border-line bg-panel flex items-center justify-between shrink-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg text-ink hover:bg-subtle cursor-pointer"
            aria-label="打开菜单"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a href="/" title="返回阿吉社区首页">
            <BrandMark height={18} />
          </a>
          <div className="w-8" />
        </div>

        <main className="flex-1 flex min-h-0 overflow-hidden">
          {/* 保持对话组件常驻挂载，切换第二大脑/任务/个人中心后切回不重置、不丢流、不丢选定模型 */}
          {isFeatOn('chat') && (
            <div className={activeTab === 'chat' ? 'flex-1 flex min-w-0 h-full overflow-hidden' : 'hidden'}>
              <ModuleErrorBoundary resetKey={`chat-${subject}`}>
                <WorkspaceChat
                  sessionId={activeSessionId}
                  sessions={sessions}
                  health={health}
                  readOnly={readOnlyChat}
                  canAutoApprove={canAutoApprove}
                  initialPrompt={initialAsk}
                  initialRefRoute={initialRefRoute}
                  onConsumeInitialPrompt={() => setInitialAsk('')}
                  onConsumeInitialRefRoute={() => setInitialRefRoute('')}
                  onSessionMutated={() => refreshSessions()}
                  onInvalidSession={handleInvalidSession}
                  onApprovalsChanged={refreshApprovalsCount}
                  onPromotedToTask={(tid) => {
                    setFocusedTaskId(tid);
                    setActiveTab('tasks');
                  }}
                  onOpenProjects={(pid) => {
                    if (pid) setFocusedProjectId(pid);
                    setActiveTab('projects');
                  }}
                  onOpenSettings={() => setActiveTab('settings')}
                  onOpenRecharge={(hint) => {
                    setRechargeHint(hint || '');
                    setRechargeOpen(true);
                  }}
                  onCreditsChanged={refreshProfileIdentity}
                />
              </ModuleErrorBoundary>
            </div>
          )}
          {activeTab !== 'chat' && (
          <ModuleErrorBoundary resetKey={activeTab}>
          <Suspense fallback={TabLoadingFallback}>
          {activeTab === 'projects' && isFeatOn('tasks') && (
            <ProjectsView
              initialProjectId={focusedProjectId}
              onOpenSession={(sid) => {
                if (sid) selectSessionAndRemember(sid);
                setActiveTab('chat');
              }}
              onOpenTask={(tid) => {
                if (tid) setFocusedTaskId(tid);
                setActiveTab('tasks');
              }}
              onSessionsChanged={() => refreshSessions()}
            />
          )}
          {activeTab === 'im' && isFeatOn('im_group_chat') && (
            <ImWorkspaceView
              initialChannelId={initialChannelId}
              scheduledPushEnabled={isFeatOn('scheduled_push')}
              onPromotedToTask={(tid) => {
                setFocusedTaskId(tid);
                setActiveTab('tasks');
              }}
              onNotificationsChanged={refreshUnreadNotifications}
            />
          )}
          {activeTab === 'tasks' && isFeatOn('tasks') && (
            <TasksView initialTaskId={focusedTaskId} onApprovalsChanged={refreshApprovalsCount} />
          )}
          {activeTab === 'brain' && (isFeatOn('memory') || isFeatOn('files') || isFeatOn('knowledge_base')) && (
            <BrainView kbEnabled={isFeatOn('knowledge_base')} />
          )}
          {activeTab === 'services' && <ProServicesView />}
          {activeTab === 'apps' && (isFeatOn('mail_butler') || isFeatOn('odoo_erp')) && (
            <EnterpriseAppsView
              mailEnabled={isFeatOn('mail_butler')}
              odooEnabled={isFeatOn('odoo_erp')}
              onApprovalsChanged={refreshApprovalsCount}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView canManageCapabilities={hasPerm('capability.manage')} onConfigChanged={refreshHealth} />
          )}
          {activeTab === 'profile' && (
            <ProfileView
              initialSubTab={profileSubTab}
              dark={dark}
              onToggleTheme={() => setDark((d) => !d)}
              onProfileUpdated={refreshProfileIdentity}
              onCreditsChanged={refreshProfileIdentity}
              onOpenSession={(sid) => {
                if (sid) selectSessionAndRemember(sid);
                setActiveTab('chat');
              }}
              onOpenTasks={(tid) => {
                if (tid) setFocusedTaskId(tid);
                setActiveTab('tasks');
              }}
              onOpenBrain={() => setActiveTab('brain')}
              onLogout={handleLogout}
            />
          )}
          {visibleTabs.length === 0 && activeTab !== 'profile' && (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="max-w-sm space-y-2">
                <div className="text-sm font-semibold text-ink">当前租户暂未开启任何工作台能力模块</div>
                <p className="text-xs text-muted">请联系平台或租户管理员开启对话、任务、第二大脑等能力开关。</p>
              </div>
            </div>
          )}
          </Suspense>
          </ModuleErrorBoundary>
          )}
        </main>
      </PackWorkspace>
      {rechargeOpen && (
        <Suspense fallback={null}>
          <RechargeModal
            open={rechargeOpen}
            hint={rechargeHint}
            onClose={() => {
              setRechargeOpen(false);
              setRechargeHint('');
            }}
            onRecharged={(bal) => {
              setCreditsBalance(bal);
              refreshProfileIdentity();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
