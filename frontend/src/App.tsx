import React, { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { api, setToken, setUnauthorizedHandler } from './lib/api';
import type { HealthSummary, Session } from './types/api';
import { LoginView } from './components/LoginView';
import { Sidebar, type NavTab } from './components/Sidebar';
import { WorkspaceChat } from './components/WorkspaceChat';
import { TasksView } from './components/TasksView';
import { BrainView } from './components/BrainView';
import { SettingsView } from './components/SettingsView';
import { BrandMark } from './components/BrandMark';

export const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [subject, setSubject] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(
    () => (localStorage.getItem('argiai_theme') || localStorage.getItem('way-theme')) === 'dark',
  );

  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [focusedTaskId, setFocusedTaskId] = useState('');
  const [initialAsk, setInitialAsk] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('ask');
    return q ? q.trim() : '';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    const val = dark ? 'dark' : 'light';
    localStorage.setItem('argiai_theme', val);
    localStorage.setItem('way-theme', val);
  }, [dark]);

  // 全局 401 监听：token 过期或被吊销时平滑回到登录页
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSubject('');
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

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

  const bootstrapAuthed = async (sub: string, fromFreshLogin = false) => {
    const params = new URLSearchParams(window.location.search);
    const nextPath = params.get('next') || '';
    const requestedSession = params.get('session') || '';
    if (fromFreshLogin && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.startsWith('/workbench')) {
      window.location.href = nextPath;
      return;
    }
    setSessionExpired(false);
    setSubject(sub);
    setAuthChecked(true);
    await Promise.all([refreshHealth(), refreshSessions(true, requestedSession), refreshApprovalsCount()]);
    if (requestedSession || params.has('ask') || params.has('next')) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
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
    }, 15000);
    return () => window.clearInterval(timer);
  }, [subject]);

  const handleCreateSession = async () => {
    const created = await api.createSession('新对话', health?.default_runner || 'hermes');
    await refreshSessions();
    setActiveSessionId(created.id);
    setActiveTab('chat');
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
    setSessionExpired(false);
    setSubject('');
  };

  if (!authChecked) {
    return (
      <div className="h-screen flex items-center justify-center bg-surface text-xs text-muted">
        正在初始化 ArgiAI 工作台...
      </div>
    );
  }

  if (!subject) {
    return <LoginView sessionExpired={sessionExpired} onSuccess={(sub) => bootstrapAuthed(sub, true)} />;
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-surface text-ink">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        onCreateSession={handleCreateSession}
        onDeleteSession={handleDeleteSession}
        health={health}
        pendingApprovals={pendingApprovals}
        subject={subject}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile Top Nav Bar */}
        <div className="md:hidden h-12 px-3 border-b border-line bg-panel flex items-center justify-between shrink-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg text-ink hover:bg-subtle cursor-pointer"
            aria-label="打开菜单"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandMark height={18} />
          <div className="w-8" />
        </div>

        <main className="flex-1 flex min-h-0 overflow-hidden">
          {activeTab === 'chat' && (
            <WorkspaceChat
              sessionId={activeSessionId}
              sessions={sessions}
              health={health}
              initialPrompt={initialAsk}
              onConsumeInitialPrompt={() => setInitialAsk('')}
              onSessionMutated={() => refreshSessions()}
              onApprovalsChanged={refreshApprovalsCount}
              onPromotedToTask={(tid) => {
                setFocusedTaskId(tid);
                setActiveTab('tasks');
              }}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}
          {activeTab === 'tasks' && (
            <TasksView initialTaskId={focusedTaskId} onApprovalsChanged={refreshApprovalsCount} />
          )}
          {activeTab === 'brain' && <BrainView />}
          {activeTab === 'settings' && <SettingsView onConfigChanged={refreshHealth} />}
        </main>
      </div>
    </div>
  );
};
