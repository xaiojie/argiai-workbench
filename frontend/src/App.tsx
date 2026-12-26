import React, { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { api, setToken, setUnauthorizedHandler } from './lib/api';
import type { HealthSummary, Session } from './types/api';
import { LoginView } from './components/LoginView';
import { Sidebar, type NavTab } from './components/Sidebar';
import { PackWorkspace } from './components/packs/PackWorkspace';
import { WorkspaceChat } from './components/WorkspaceChat';
import { ImWorkspaceView } from './components/ImWorkspaceView';
import { TasksView } from './components/TasksView';
import { BrainView } from './components/BrainView';
import { EnterpriseAppsView } from './components/EnterpriseAppsView';
import { SettingsView } from './components/SettingsView';
import { ProfileView, type ProfileSubTab } from './components/ProfileView';
import { RechargeModal } from './components/RechargeModal';
import { BrandMark } from './components/BrandMark';
import { I18nDomBridge } from './lib/i18n';

const WORKBENCH_TITLES = {
  zh: 'ArgiAI · 智能工作台',
  ja: 'ArgiAI · AIワークベンチ',
  en: 'ArgiAI · AI Workbench',
};

function readInitialTab(): NavTab {
  const t = new URLSearchParams(window.location.search).get('tab');
  if (t === 'tasks' || t === 'brain' || t === 'settings' || t === 'chat' || t === 'profile' || t === 'im' || t === 'apps') return t;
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
  const [authChecked, setAuthChecked] = useState(false);
  const [subject, setSubject] = useState('');
  const [packUser, setPackUser] = useState({ id: '', tenant: '' });
  const [displayName, setDisplayName] = useState('');
  const [avatarColor, setAvatarColor] = useState('#7C3AED');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [roleTitle, setRoleTitle] = useState('ArgiAI 工作台成员');
  const [canAutoApprove, setCanAutoApprove] = useState(false);
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  const [permissions, setPermissions] = useState<string[]>([]);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>(readInitialTab);
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>(readInitialProfileSubTab);
  const [creditsBalance, setCreditsBalance] = useState<number>(0);
  const [billingEnabled, setBillingEnabled] = useState<boolean>(true);
  const [creditsExempt, setCreditsExempt] = useState<boolean>(false);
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
      setSubject('');
      setPackUser({ id: '', tenant: '' });
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const refreshProfileIdentity = async () => {
    try {
      const me = await api.me();
      if (me.authenticated) {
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
      }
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

  const refreshSessions = async (ensureOne = false, preferredSessionId = '') => {
    try {
      const res = await api.listSessions();
      if (res.items.length === 0 && ensureOne) {
        const created = await api.createSession('新对话');
        setSessions([created]);
        setActiveSessionId(created.id);
        return;
      }
      setSessions(res.items);
      if (preferredSessionId && res.items.some((s) => s.id === preferredSessionId)) {
        setActiveSessionId(preferredSessionId);
      } else if (!activeSessionId && res.items.length > 0) {
        setActiveSessionId(res.items[0].id);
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

  const bootstrapAuthed = async (sub: string, fromFreshLogin = false) => {
    const params = new URLSearchParams(window.location.search);
    const nextPath = params.get('next') || '';
    const requestedSession = params.get('session') || '';
    const hasAskParam = Boolean((params.get('ask') || '').trim());
    if (fromFreshLogin && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.startsWith('/workbench')) {
      window.location.href = nextPath;
      return;
    }
    setSessionExpired(false);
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
    await Promise.all([
      refreshProfileIdentity(),
      refreshHealth(),
      refreshSessions(true, preferredSid),
      refreshApprovalsCount(),
      refreshUnreadNotifications(),
    ]);
    if (requestedSession || params.has('ask') || params.has('ref_route') || params.has('next') || params.has('tab') || params.has('channel')) {
      try {
        const retained = new URLSearchParams();
        for (const key of ['pack_slug', 'pack_instance']) {
          if (params.get(key)) retained.set(key, params.get(key)!);
        }
        window.history.replaceState({}, '', window.location.pathname + (retained.size ? '?' + retained : ''));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const me = await api.me();
        if (me.authenticated) {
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
          await bootstrapAuthed(me.subject);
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
    await refreshSessions();
    setActiveSessionId(created.id);
    setActiveTab('chat');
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
    setToken('');
    setPackUser({ id: '', tenant: '' });
    setSessionExpired(false);
    setSubject('');
  };

  const isFeatOn = (k: string) => features[k] !== false;
  const hasPerm = (p: string) => permissions.length === 0 || permissions.includes('*') || permissions.includes(p);
  const readOnlyChat = !hasPerm('session.write');

  const visibleTabs: NavTab[] = (['chat', 'im', 'tasks', 'brain', 'apps', 'settings'] as NavTab[]).filter((t) => {
    if (t === 'chat') return isFeatOn('chat');
    if (t === 'im') return isFeatOn('im_group_chat');
    if (t === 'tasks') return isFeatOn('tasks');
    if (t === 'brain') return isFeatOn('memory') || isFeatOn('files') || isFeatOn('knowledge_base');
    if (t === 'apps') return isFeatOn('mail_butler') || isFeatOn('odoo_erp');
    if (t === 'settings') return isFeatOn('skills') || isFeatOn('mcp') || hasPerm('capability.manage');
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
          onSelectSession={setActiveSessionId}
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
          <ModuleErrorBoundary resetKey={activeTab}>
          {activeTab === 'chat' && isFeatOn('chat') && (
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
              onApprovalsChanged={refreshApprovalsCount}
              onPromotedToTask={(tid) => {
                setFocusedTaskId(tid);
                setActiveTab('tasks');
              }}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenRecharge={(hint) => {
                setRechargeHint(hint || '');
                setRechargeOpen(true);
              }}
              onCreditsChanged={refreshProfileIdentity}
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
          {activeTab === 'apps' && (isFeatOn('mail_butler') || isFeatOn('odoo_erp')) && (
            <EnterpriseAppsView
              mailEnabled={isFeatOn('mail_butler')}
              odooEnabled={isFeatOn('odoo_erp')}
              onApprovalsChanged={refreshApprovalsCount}
            />
          )}
          {activeTab === 'settings' && <SettingsView onConfigChanged={refreshHealth} />}
          {activeTab === 'profile' && (
            <ProfileView
              initialSubTab={profileSubTab}
              dark={dark}
              onToggleTheme={() => setDark((d) => !d)}
              onProfileUpdated={refreshProfileIdentity}
              onCreditsChanged={refreshProfileIdentity}
              onOpenSession={(sid) => {
                if (sid) setActiveSessionId(sid);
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
          </ModuleErrorBoundary>
        </main>
      </PackWorkspace>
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
    </div>
  );
};
