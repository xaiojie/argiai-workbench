import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BellOff,
  Bot,
  Briefcase,
  Check,
  CheckSquare,
  Coins,
  Compass,
  Copy,
  Hash,
  LogOut,
  MessageSquare,
  Moon,
  Pin,
  Search,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { imApi, setToken, setUnauthorizedHandler, type AuthMe } from './lib/imApi';
import { BrandMark } from './components/BrandMark';
import { UserAvatar } from './components/UserAvatar';
import { BotRoleAvatar } from './components/BotRoleAvatar';
import { ImLoginView } from './components/ImLoginView';
import { ChatPane } from './components/ChatPane';
import { RightDrawer } from './components/RightDrawer';
import { I18nDomBridge, LangSwitcher } from './lib/i18n';

const ContactsPane = lazy(() => import('./components/ContactsPane').then((m) => ({ default: m.ContactsPane })));
const DigitalEmployeesPane = lazy(() =>
  import('./components/DigitalEmployeesPane').then((m) => ({ default: m.DigitalEmployeesPane })),
);
const ImRechargeModal = lazy(() =>
  import('./components/ImRechargeModal').then((m) => ({ default: m.ImRechargeModal })),
);

const IM_ME_CACHE_KEY = 'argiai_me_cache_v1';

function readImToken(): string {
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

function readImCachedMe(): AuthMe | null {
  try {
    const tok = readImToken();
    if (!tok) return null;
    const raw = localStorage.getItem(IM_ME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.tokTail === tok.slice(-16) && parsed.me?.authenticated && parsed.me?.subject) {
      return parsed.me as AuthMe;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeImCachedMe(me: AuthMe | null) {
  try {
    if (!me) {
      localStorage.removeItem(IM_ME_CACHE_KEY);
      return;
    }
    const tok = readImToken();
    if (tok) localStorage.setItem(IM_ME_CACHE_KEY, JSON.stringify({ tokTail: tok.slice(-16), me }));
  } catch {
    // ignore
  }
}

const IM_TITLES = {
  zh: 'Argi IM · 人机协作沟通主阵地',
  ja: 'Argi IM · AI協働メッセンジャー',
  en: 'Argi IM · Human-AI Collaboration',
};

type RailTab = 'messages' | 'contacts' | 'employees' | 'tasks';
type FilterKind = 'all' | 'group' | 'dm' | 'bot_dm';

export const App: React.FC = () => {
  const [initialImMe] = useState<AuthMe | null>(() => readImCachedMe());
  const [authChecked, setAuthChecked] = useState<boolean>(() => Boolean(initialImMe) || !readImToken());
  const [me, setMe] = useState<AuthMe | null>(() => initialImMe);
  const [tenantPolicy, setTenantPolicy] = useState<any>(null);
  const [rail, setRail] = useState<RailTab>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'contacts' || t === 'employees' || t === 'tasks') return t;
    return 'messages';
  });
  const [dark, setDark] = useState(
    () => (localStorage.getItem('argiai_theme') || localStorage.getItem('way-theme')) === 'dark',
  );

  const [channels, setChannels] = useState<any[]>([]);
  const [bots, setBots] = useState<any[]>([]);
  const [allTasks, setAllTasks] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState('');
  const refreshSeqRef = useRef(0);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [convSearch, setConvSearch] = useState('');
  const [rightDrawerOpen, setRightDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1200 : true,
  );
  const [rightTab, setRightTab] = useState<'tasks' | 'settings'>('tasks');
  const [drawerTick, setDrawerTick] = useState(0);
  const [highlightMid, setHighlightMid] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [creditsBalance, setCreditsBalance] = useState<number>(() =>
    typeof initialImMe?.credits_balance === 'number' ? initialImMe.credits_balance : 0,
  );
  const [billingEnabled, setBillingEnabled] = useState<boolean>(() =>
    typeof initialImMe?.billing_enabled === 'boolean' ? initialImMe.billing_enabled : true,
  );
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [rechargeHint, setRechargeHint] = useState('');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<any[]>([]);
  const [demoPwd, setDemoPwd] = useState('ArgiDemo@2026!');
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);

  const openDemoModal = async () => {
    setDemoModalOpen(true);
    try {
      const res = await imApi.getDemoAccounts();
      setDemoAccounts(res.accounts || []);
      if (res.default_password) setDemoPwd(res.default_password);
    } catch {
      // ignore
    }
  };

  const handleSeedDemoOrg = async (reset = false) => {
    setSeedingDemo(true);
    try {
      const res = await imApi.seedDemoOrg(reset);
      setDemoAccounts(res.accounts || []);
      setDemoPwd(res.demo_password || 'ArgiDemo@2026!');
      await refreshData(res.group_channel_id);
      setActiveChannelId(res.group_channel_id);
      setMobileChatOpen(true);
      setRail('messages');
      showToast(`已就绪演示组织（4 位可登录同事 + 3 位数字员工），已进入「${res.group_name}」`);
    } catch (e: any) {
      showToast(e?.message || '初始化演示组织失败', false);
    } finally {
      setSeedingDemo(false);
    }
  };

  const refreshCredits = async () => {
    try {
      const res = await imApi.getBillingWallet();
      if (typeof res.wallet?.balance === 'number') setCreditsBalance(res.wallet.balance);
      if (typeof res.config?.billing_enabled === 'boolean') setBillingEnabled(res.config.billing_enabled);
    } catch {
      // ignore
    }
  };

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3800);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    const v = dark ? 'dark' : 'light';
    localStorage.setItem('argiai_theme', v);
    localStorage.setItem('way-theme', v);
  }, [dark]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      writeImCachedMe(null);
      setMe(null);
      setChannels([]);
      setActiveChannelId('');
    });
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'argiai_auth_token' && ev.key !== 'argiai_token') return;
      if (!ev.newValue) {
        writeImCachedMe(null);
        setMe(null);
        setChannels([]);
        setActiveChannelId('');
        return;
      }
      window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      setUnauthorizedHandler(null);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // 仅当调用方显式要求跳转（如建群/私聊/URL深链）才切会话；常规刷新绝不篡改用户当前正在聊的对象
  const refreshData = useCallback(async (forceSelectChannelId = '') => {
    const seq = ++refreshSeqRef.current;
    try {
      const [cRes, bRes, pRes] = await Promise.all([imApi.listChannels(), imApi.listBots(), imApi.getProfile()]);
      if (seq !== refreshSeqRef.current) return;
      const chs = cRes.items || [];
      setChannels((prev) => {
        const sig = (list: any[]) =>
          list
            .map(
              (c) =>
                `${c.id}:${c.display_name || c.name}:${c.unread_count || 0}:${c.pinned ? 1 : 0}:${c.muted ? 1 : 0}:${c.announcement || ''}:${c.updated_at || ''}`,
            )
            .join('|');
        return sig(prev) === sig(chs) ? prev : chs;
      });
      setBots(bRes.items || []);
      setTenantPolicy(pRes.tenant_policy || null);
      if (forceSelectChannelId && chs.some((c: any) => c.id === forceSelectChannelId)) {
        setActiveChannelId(forceSelectChannelId);
      } else {
        setActiveChannelId((cur) => {
          if (cur && chs.some((c: any) => c.id === cur)) return cur;
          return chs.length > 0 ? chs[0].id : '';
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const markChannelReadLocally = useCallback((cid: string) => {
    if (!cid) return;
    setChannels((prev) => {
      let changed = false;
      const next = prev.map((c) => {
        if (c.id === cid && Number(c.unread_count || 0) > 0) {
          changed = true;
          return { ...c, unread_count: 0 };
        }
        return c;
      });
      return changed ? next : prev;
    });
  }, []);

  const bootstrap = async () => {
    const tok = readImToken();
    if (!tok) {
      setMe(null);
      setAuthChecked(true);
      return;
    }
    try {
      const user = await imApi.me();
      if (!user?.authenticated) {
        writeImCachedMe(null);
        setMe(null);
        setAuthChecked(true);
        return;
      }
      writeImCachedMe(user);
      setMe(user);
      if (typeof user.credits_balance === 'number') setCreditsBalance(user.credits_balance);
      if (typeof user.billing_enabled === 'boolean') setBillingEnabled(user.billing_enabled);
      setAuthChecked(true);

      const sp = new URLSearchParams(window.location.search);
      const qChannel = sp.get('channel') || '';
      const srcType = sp.get('source_type') || '';
      const srcId = sp.get('source_id') || '';
      const srcTitle = sp.get('title') || '';

      let targetCid = qChannel;
      if (srcType && srcId) {
        try {
          const ensured = await imApi.ensureCommunityGroup({
            source_object_type: srcType,
            source_object_id: srcId,
            title: srcTitle || `${srcType} · ${srcId}`,
          });
          targetCid = ensured.item?.id || targetCid;
          setRail('messages');
        } catch {
          // ignore
        }
      }
      await refreshData(targetCid);
      if (srcType || qChannel) {
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {
          // ignore
        }
      }
    } catch {
      setMe(null);
      setAuthChecked(true);
    }
  };

  useEffect(() => {
    bootstrap();
  }, []);

  useEffect(() => {
    if (rail === 'tasks' && me) {
      imApi
        .listAllTasks()
        .then((r) => setAllTasks(r.items || []))
        .catch(() => {});
    }
  }, [rail, me, drawerTick]);

  if (!authChecked) {
    return (
      <>
        <I18nDomBridge portalTitle={IM_TITLES} />
        <div className="min-h-screen bg-surface flex items-center justify-center text-xs text-muted">
          正在连接 Argi IM...
        </div>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <I18nDomBridge portalTitle={IM_TITLES} />
        <ImLoginView onAuthenticated={bootstrap} />
      </>
    );
  }

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const filteredChannels = channels.filter((c) => {
    if (filterKind !== 'all' && c.kind !== filterKind) return false;
    if (!convSearch.trim()) return true;
    const kw = convSearch.trim().toLowerCase();
    return (c.display_name || c.name || '').toLowerCase().includes(kw);
  });

  const totalUnread = channels.reduce((acc, c) => acc + (c.muted ? 0 : Number(c.unread_count || 0)), 0);

  const openAndSelectChannel = async (ch: any) => {
    setChannels((prev) => (prev.some((c) => c.id === ch.id) ? prev : [ch, ...prev]));
    setActiveChannelId(ch.id);
    setMobileChatOpen(true);
    setRail('messages');
    void refreshData();
  };

  const handleCopyArgiId = () => {
    if (!me.argi_id) return;
    navigator.clipboard?.writeText(me.argi_id).catch(() => {});
    setCopiedId(true);
    showToast(`已复制 Argi ID：${me.argi_id}`);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="h-screen w-screen flex flex-col md:flex-row bg-surface text-ink overflow-hidden">
      <I18nDomBridge portalTitle={IM_TITLES} />
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[60] px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-medium flex items-center gap-2 max-w-[90vw] ${
            toast.ok
              ? 'bg-surface border-brand/30 text-ink'
              : 'bg-red-500/15 border-red-500/35 text-red-600 dark:text-red-300'
          }`}
        >
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Column 1: Left Icon Rail (Desktop md+ only, 76px so EN/JA labels fit cleanly) */}
      <nav className="hidden md:flex w-[76px] border-r border-line bg-panel flex-col items-center justify-between py-3 shrink-0 select-none">
        <div className="flex flex-col items-center gap-2 w-full px-1.5">
          <a href="/" title="返回阿吉社区" className="py-1.5 hover:opacity-85 transition">
            <BrandMark showWordmark={false} height={26} />
          </a>

          <div className="w-7 h-px bg-line my-1" />

          {[
            { id: 'messages' as const, label: '消息', icon: MessageSquare, badge: totalUnread },
            { id: 'contacts' as const, label: '通讯录', icon: Users, badge: 0 },
            { id: 'employees' as const, label: '数字员工', icon: Bot, badge: 0 },
            { id: 'tasks' as const, label: '任务', icon: CheckSquare, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const on = rail === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRail(item.id)}
                title={item.label}
                className={`relative w-full min-h-[48px] px-1 py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition cursor-pointer ${
                  on ? 'bg-brand text-white shadow-sm' : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full leading-tight">{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Switchers (Community & Workbench ONLY — ZERO /admin links!) */}
        <div className="flex flex-col items-center gap-2 w-full px-1.5">
          {billingEnabled && (
            <button
              type="button"
              onClick={() => {
                setRechargeHint('');
                setRechargeOpen(true);
              }}
              title={`可用积分：${creditsBalance} · 点击充值`}
              className="w-full py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold bg-brand-soft/60 text-brand hover:bg-brand hover:text-white transition cursor-pointer"
            >
              <Coins className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">充值</span>
            </button>
          )}
          <a
            href="/workbench/?pack_demo=ai-hardware"
            title="一键进入跨境电商行业包 Demo"
            className="w-full py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted hover:text-brand hover:bg-brand-soft transition"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">工作台</span>
          </a>
          <button
            type="button"
            onClick={openDemoModal}
            title="演示组织与可登录测试账号"
            className="w-full py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition cursor-pointer"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">演示号</span>
          </button>
          <a
            href="/"
            title="前往阿吉社区"
            className="w-full py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted hover:text-brand hover:bg-brand-soft transition"
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">社区</span>
          </a>
          <a
            href="/lanyun/"
            title="前往小蓝云 AI"
            className="w-full py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted hover:text-brand hover:bg-brand-soft transition"
          >
            <Briefcase className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-full">小蓝云</span>
          </a>
          <LangSwitcher variant="rail" dropUp align="left" />
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            title={dark ? '切换浅色' : '切换深色'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleCopyArgiId}
            title={`点击复制我的 Argi ID：${me.argi_id}`}
            className="relative rounded-full ring-2 ring-brand/30 hover:ring-brand transition cursor-pointer"
          >
            <UserAvatar name={me.display_name || me.subject} avatarUrl={me.avatar_url} avatarColor={me.avatar_color} size={34} />
          </button>
          <button
            type="button"
            onClick={async () => {
              await imApi.logout().catch(() => {});
              writeImCachedMe(null);
              setToken('');
              setMe(null);
            }}
            title="退出登录"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Main Content Area by Rail Tab */}
      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden">
      {rail === 'messages' && (
        <>
          {/* Column 2: Conversation List (full width on mobile when chat closed, fixed sidebar on md+) */}
          <aside className={`${mobileChatOpen ? 'hidden md:flex' : 'flex'} w-full md:w-56 xl:w-64 border-r border-line bg-panel/40 flex-col shrink-0`}>
            <div className="p-3 border-b border-line space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-ink flex items-center gap-1.5">
                    <span>Argi IM</span>
                    {billingEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setRechargeHint('');
                          setRechargeOpen(true);
                        }}
                        className="px-1.5 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-semibold hover:bg-brand hover:text-white transition cursor-pointer"
                        title="点击充值积分"
                      >
                        ⚡ {Math.round(creditsBalance).toLocaleString()}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyArgiId}
                    className="text-[10px] font-mono text-muted hover:text-brand inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{me.argi_id}</span>
                    {copiedId ? <Check className="w-2.5 h-2.5 text-emerald-500" /> : <Copy className="w-2.5 h-2.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setRail('contacts')}
                  className="px-2.5 py-1 rounded-xl bg-brand-soft text-brand text-[11px] font-semibold hover:bg-brand hover:text-white transition cursor-pointer shrink-0"
                >
                  + 建群/私聊
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={convSearch}
                  onChange={(e) => setConvSearch(e.target.value)}
                  placeholder="筛选会话..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {[
                  { id: 'all' as const, label: '全部' },
                  { id: 'group' as const, label: '群聊' },
                  { id: 'dm' as const, label: '单聊' },
                  { id: 'bot_dm' as const, label: '数字员工' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterKind(f.id)}
                    className={`px-2 py-0.5 rounded-lg cursor-pointer ${
                      filterKind === f.id ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredChannels.map((c) => {
                const on = c.id === activeChannelId;
                const title = c.display_name || c.name;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveChannelId(c.id);
                      setMobileChatOpen(true);
                    }}
                    className={`w-full text-left px-2.5 py-2.5 rounded-2xl flex items-center gap-2.5 transition cursor-pointer ${
                      on ? 'bg-surface border border-brand/30 shadow-2xs' : 'border border-transparent hover:bg-subtle/60'
                    }`}
                  >
                    {c.kind === 'bot_dm' ? (
                      <BotRoleAvatar handle={c.peer_bot?.handle || 'argi'} name={title} color={c.peer_bot?.avatar_color} size={34} />
                    ) : c.kind === 'dm' ? (
                      <UserAvatar name={title} avatarUrl={c.peer_user?.avatar_url} avatarColor={c.peer_user?.avatar_color} size={34} />
                    ) : (
                      <div className="w-[34px] h-[34px] rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                        <Hash className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-ink truncate flex items-center gap-1">
                          {c.pinned && <Pin className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                          {title}
                        </span>
                        {c.unread_count > 0 && !c.muted && (
                          <span className="px-1.5 py-0.2 rounded-full bg-brand text-white text-[10px] font-bold shrink-0">
                            {c.unread_count}
                          </span>
                        )}
                        {c.muted && <BellOff className="w-3 h-3 text-muted shrink-0" />}
                      </div>
                      <div className="text-[11px] text-muted truncate mt-0.5">
                        {c.kind === 'bot_dm' ? '数字员工 1v1' : c.kind === 'dm' ? '单聊' : c.description || '人机协作群'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Column 3: Chat Stream (full width on mobile when open, flex-1 min-w-0 on md+) */}
          <div className={`${mobileChatOpen ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 h-full overflow-hidden`}>
            <ChatPane
              me={me}
              channel={activeChannel}
              channels={channels}
              bots={bots}
              emergencyMuted={Boolean(tenantPolicy?.im_emergency_muted)}
              highlightMessageId={highlightMid}
              rightDrawerOpen={rightDrawerOpen}
              onMobileBack={() => setMobileChatOpen(false)}
              onToggleRightDrawer={(tab) => {
                if (tab && (!rightDrawerOpen || rightTab !== tab)) {
                  setRightTab(tab);
                  setRightDrawerOpen(true);
                } else {
                  setRightDrawerOpen((v) => !v);
                }
              }}
              onChannelUpdated={() => refreshData()}
              onChannelReadLocally={markChannelReadLocally}
              onTasksChanged={() => setDrawerTick((n) => n + 1)}
              onOpenRecharge={(hint) => {
                setRechargeHint(hint || '');
                setRechargeOpen(true);
              }}
              onCreditsChanged={refreshCredits}
              onToast={showToast}
            />
          </div>

          {/* Column 4: Collapsible Right Drawer (Flex side-by-side on lg+, slide-over on < lg) */}
          {rightDrawerOpen && activeChannel && (
            <RightDrawer
              me={me}
              channel={activeChannel}
              activeTab={rightTab}
              refreshTick={drawerTick}
              onChangeTab={setRightTab}
              onClose={() => setRightDrawerOpen(false)}
              onLocateMessage={(mid) => setHighlightMid(mid)}
              onChannelUpdated={() => refreshData()}
              onToast={showToast}
            />
          )}
        </>
      )}

      {rail === 'contacts' && (
        <Suspense fallback={<div className="flex-1 flex items-center justify-center text-xs text-muted">正在加载通讯录...</div>}>
          <ContactsPane me={me} onOpenChannel={openAndSelectChannel} onToast={showToast} />
        </Suspense>
      )}

      {rail === 'employees' && (
        <Suspense fallback={<div className="flex-1 flex items-center justify-center text-xs text-muted">正在加载数字员工...</div>}>
          <DigitalEmployeesPane
            me={me}
            onOpenChannel={openAndSelectChannel}
            onBotsChanged={() => refreshData()}
            onToast={showToast}
          />
        </Suspense>
      )}

      {rail === 'tasks' && (
        <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
          <header className="h-14 px-5 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink truncate">任务（唯一执行主账）</h2>
              <p className="text-[11px] text-muted truncate">所有在 Argi IM 中「转为工作」的任务均统一汇总于此，与工作台实时同步</p>
            </div>
            <a
              href="/workbench/?tab=tasks"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold shrink-0"
            >
              工作台任务 <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </header>
          <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-2.5">
            {allTasks.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted">暂无任务，可在任意会话中点击消息「转为工作」发起。</div>
            ) : (
              allTasks.map((t) => {
                const statusLabel =
                  t.status === 'pending'
                    ? '待执行'
                    : t.status === 'running'
                      ? '执行中'
                      : t.status === 'waiting_approval'
                        ? '待确认'
                        : t.status === 'done'
                          ? '已完成'
                          : t.status === 'failed'
                            ? '执行异常'
                            : t.status === 'cancelled'
                              ? '已取消'
                              : t.status;
                return (
                <div key={t.id} className="p-4 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-muted">{t.id}</span>
                      <span className="text-sm font-bold text-ink truncate">{t.title}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-soft text-brand shrink-0">{statusLabel}</span>
                    </div>
                    <p className="text-xs text-muted line-clamp-1 mt-1">{t.description}</p>
                  </div>
                  <a
                    href="/workbench/?tab=tasks"
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink hover:border-brand shrink-0"
                  >
                    查看回执 →
                  </a>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}
      </div>

      {/* Mobile Bottom Navigation Bar (< md) — restores full 390px width for chat & prevents off-screen controls */}
      {!(rail === 'messages' && mobileChatOpen) && (
        <nav className="md:hidden h-14 border-t border-line bg-panel flex items-center justify-around px-1 shrink-0 select-none">
          {[
            { id: 'messages' as const, label: '消息', icon: MessageSquare, badge: totalUnread },
            { id: 'contacts' as const, label: '通讯录', icon: Users, badge: 0 },
            { id: 'employees' as const, label: '数字员工', icon: Bot, badge: 0 },
            { id: 'tasks' as const, label: '任务', icon: CheckSquare, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const on = rail === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRail(item.id);
                  setMobileChatOpen(false);
                }}
                className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
                  on ? 'text-brand font-semibold' : 'text-muted'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-0.5 right-1/4 min-w-[15px] h-3.5 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <a
            href="/workbench/"
            className="flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium text-muted hover:text-brand"
          >
            <Sparkles className="w-4 h-4" />
            <span>工作台</span>
          </a>
        </nav>
      )}
      {rechargeOpen && (
        <Suspense fallback={null}>
          <ImRechargeModal
            open={rechargeOpen}
            hint={rechargeHint}
            onClose={() => {
              setRechargeOpen(false);
              setRechargeHint('');
            }}
            onRecharged={(bal) => {
              setCreditsBalance(bal);
              showToast(`积分充值成功，当前余额 ${bal} 积分`);
            }}
          />
        </Suspense>
      )}

      {/* Batch 1 · Argi IM 演示组织与测试账号面板 */}
      {demoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDemoModalOpen(false);
          }}
        >
          <div className="bg-surface border border-line rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Argi IM 演示组织 & 双端实测账号</h2>
                <p className="text-xs text-muted mt-0.5">
                  预置明确标注的模拟同事账号、岗位数字员工、协作群、私聊、任务卡与行业包审批卡，支持另开无痕窗口实测真人互聊。
                </p>
              </div>
              <button type="button" onClick={() => setDemoModalOpen(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-brand-soft/50 border border-brand/20 text-xs">
              <span className="text-ink font-medium">统一演示密码：<code className="px-1.5 py-0.5 rounded bg-surface font-mono text-brand">{demoPwd}</code></span>
              <button
                type="button"
                disabled={seedingDemo}
                onClick={() => handleSeedDemoOrg(false)}
                className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {seedingDemo ? '正在初始化…' : '一键初始化 / 补齐演示组织'}
              </button>
            </div>

            {demoAccounts.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted rounded-xl border border-dashed border-line">
                当前空间尚未初始化演示组织，点击上方按钮即可一键创建张伟、李娜、王磊、陈静 4 位可登录演示同事与完整群聊场景。
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {demoAccounts.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl border border-line bg-panel/60 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-ink">{a.display_name} <span className="text-muted font-normal">· {a.job_title}</span></div>
                      <div className="text-[11px] text-muted mt-0.5">
                        登录账号：<code className="font-mono text-brand">{a.username}</code> · {a.department}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${a.username} / ${a.password || demoPwd}`).catch(() => {});
                        showToast(`已复制 ${a.display_name} 登录凭据`);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-line bg-surface hover:border-brand text-[11px] cursor-pointer shrink-0"
                    >
                      复制账号
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3 rounded-xl bg-panel border border-line text-[11px] text-muted leading-relaxed">
              <b className="text-ink">关于语音 / 视频通话说明：</b>
              浏览器实时音视频（WebRTC / TRTC / LiveKit）依赖正式域名与 HTTPS 安全环境，待正式域名与 SSL 证书绑定后按独立实时通话模块接入。
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
