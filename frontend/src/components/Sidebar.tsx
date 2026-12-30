import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Brain,
  Briefcase,
  Check,
  CheckSquare,
  Coins,
  Compass,
  FolderKanban,
  HardHat,
  KeyRound,
  Layers,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Trash2,
  UserRound,
  Webhook,
  X,
} from 'lucide-react';
import type { HealthSummary, Session } from '../types/api';
import { LangSwitcher } from '../lib/i18n';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';
import type { ProfileSubTab } from './ProfileView';

export type NavTab = 'chat' | 'projects' | 'im' | 'tasks' | 'brain' | 'services' | 'apps' | 'settings' | 'profile';

interface SidebarProps {
  activeTab: NavTab;
  visibleTabs?: NavTab[];
  readOnly?: boolean;
  onSelectTab: (tab: NavTab) => void;
  onOpenProfile: (subTab?: ProfileSubTab) => void;
  sessions: Session[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onRenameSession: (id: string, title: string) => Promise<void>;
  onDeleteSession: (id: string) => void;
  health: HealthSummary | null;
  pendingApprovals: number;
  unreadNotifications?: number;
  subject: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string;
  roleTitle: string;
  creditsBalance?: number;
  billingEnabled?: boolean;
  creditsExempt?: boolean;
  onOpenRecharge?: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: Exclude<NavTab, 'profile'>; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'chat', label: '我的助理', icon: MessageSquare },
  { id: 'projects', label: '项目', icon: FolderKanban },
  { id: 'tasks', label: '任务', icon: CheckSquare },
  { id: 'im', label: '外部渠道与推送', icon: Webhook },
  { id: 'brain', label: '第二大脑', icon: Brain },
  { id: 'services', label: '专业服务', icon: HardHat },
  { id: 'apps', label: '企业应用', icon: Briefcase },
  { id: 'settings', label: '能力与扩展', icon: Settings },
];

const LEFT_DEFAULT_W = 256;
const LEFT_MIN_W = 200;
const LEFT_MAX_W = 420;

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  visibleTabs,
  readOnly = false,
  onSelectTab,
  onOpenProfile,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onDeleteSession,
  health,
  pendingApprovals,
  unreadNotifications = 0,
  subject,
  displayName,
  avatarColor,
  avatarUrl,
  roleTitle,
  creditsBalance = 0,
  billingEnabled = true,
  creditsExempt = false,
  onOpenRecharge,
  dark,
  onToggleTheme,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem('argiai_left_collapsed') === '1');
  const [width, setWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('argiai_left_width'));
    return Number.isFinite(saved) && saved >= LEFT_MIN_W && saved <= LEFT_MAX_W ? saved : LEFT_DEFAULT_W;
  });
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef(width);
  widthRef.current = width;

  // Inline session rename, confirm delete, search & pin state
  const [editingId, setEditingId] = useState('');
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [sessionSearch, setSessionSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('argiai_pinned_sessions') || '[]');
      return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const togglePinSession = (sid: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(sid) ? prev.filter((id) => id !== sid) : [sid, ...prev];
      try {
        localStorage.setItem('argiai_pinned_sessions', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const displaySessions = React.useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    const list = q ? sessions.filter((s) => (s.title || '').toLowerCase().includes(q)) : sessions;
    return [...list].sort((a, b) => {
      const pa = pinnedIds.includes(a.id) ? 1 : 0;
      const pb = pinnedIds.includes(b.id) ? 1 : 0;
      return pb - pa;
    });
  }, [sessions, sessionSearch, pinnedIds]);

  // Account menu popover
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    localStorage.setItem('argiai_left_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const jumpProfile = (sub: ProfileSubTab) => {
    setAccountOpen(false);
    onOpenProfile(sub);
    onCloseMobile();
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    setResizing(true);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(LEFT_MAX_W, Math.max(LEFT_MIN_W, startW + (ev.clientX - startX)));
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      localStorage.setItem('argiai_left_width', String(widthRef.current));
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const resetWidth = () => {
    setWidth(LEFT_DEFAULT_W);
    localStorage.setItem('argiai_left_width', String(LEFT_DEFAULT_W));
  };

  const commitRename = async () => {
    const id = editingId;
    const next = editingTitle.trim();
    setEditingId('');
    if (id && next) {
      await onRenameSession(id, next);
    }
  };

  const serviceOk = Boolean(
    health?.default_runner === 'direct' ? health?.direct?.ok : health?.hermes?.ok ?? true,
  );

  const accountPopover = accountOpen ? (
    <div className="absolute bottom-full left-2 right-2 mb-2 min-w-[220px] bg-surface border border-line rounded-xl shadow-lg p-1.5 z-50 space-y-0.5">
      <div className="px-2.5 py-2 border-b border-line mb-1 flex items-center gap-2.5">
        <UserAvatar name={displayName || subject} avatarUrl={avatarUrl} avatarColor={avatarColor} size={32} />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink truncate">{displayName || subject}</div>
          <div className="text-[11px] text-muted truncate">@{subject} · {roleTitle}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => jumpProfile('overview')}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <UserRound className="w-3.5 h-3.5 text-muted" />
        个人中心
      </button>
      <button
        type="button"
        onClick={() => jumpProfile('billing')}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <span className="flex items-center gap-2">
          <Coins className="w-3.5 h-3.5 text-muted" />
          积分充值与账单
        </span>
        <span className="text-[11px] font-mono text-muted font-medium">
          {Math.round(creditsBalance).toLocaleString()}
        </span>
      </button>
      <button
        type="button"
        onClick={() => jumpProfile('edit')}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <Pencil className="w-3.5 h-3.5 text-muted" />
        更换头像与个人资料
      </button>
      <button
        type="button"
        onClick={() => jumpProfile('security')}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <KeyRound className="w-3.5 h-3.5 text-muted" />
        修改登录密码
      </button>
      <a
        href="/im/"
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition"
      >
        <span className="flex items-center gap-2">
          <MessagesSquare className="w-3.5 h-3.5 text-muted" />
          打开 Argi IM 独立端
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 text-muted" />
      </a>
      <a
        href="/lanyun/"
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition"
      >
        <span className="flex items-center gap-2">
          <Briefcase className="w-3.5 h-3.5 text-muted" />
          进入小蓝云 AI
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 text-muted" />
      </a>
      <a
        href="/"
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-ink hover:bg-subtle transition"
      >
        <span className="flex items-center gap-2">
          <Compass className="w-3.5 h-3.5 text-muted" />
          返回阿吉社区首页
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 text-muted" />
      </a>
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">语言</span>
        <LangSwitcher variant="inline" />
      </div>
      <div className="h-px bg-line my-1" />
      <button
        type="button"
        onClick={() => {
          setAccountOpen(false);
          onLogout();
        }}
        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 transition cursor-pointer text-left"
      >
        <LogOut className="w-3.5 h-3.5" />
        退出登录
      </button>
    </div>
  ) : null;

  const renderExpandedBody = (isMobile: boolean) => (
    <div
      className="h-full flex flex-col bg-panel border-r border-line select-none w-full"
      style={isMobile ? { width: 272 } : undefined}
    >
      {/* Header: Clickable BrandMark -> Returns Home (/) */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-line shrink-0 gap-2">
        <a
          href="/"
          title="返回阿吉社区首页"
          className="flex flex-col gap-0.5 min-w-0 hover:opacity-85 transition cursor-pointer"
        >
          <BrandMark height={21} />
          <div className="flex items-center gap-1.5 text-[10px] text-muted">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${serviceOk ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="truncate">{serviceOk ? '助理在线' : '连接异常'}</span>
          </div>
        </a>
        {isMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-muted hover:bg-subtle hover:text-ink cursor-pointer shrink-0"
            aria-label="关闭侧栏"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(true)}
            className="p-1.5 rounded-lg text-muted hover:bg-subtle hover:text-ink transition cursor-pointer shrink-0"
            title="收起左侧栏"
            aria-label="收起左侧栏"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary Menus + Community Link */}
      <div className="p-2 space-y-0.5 shrink-0">
        {NAV_ITEMS.filter((it) => !visibleTabs || visibleTabs.includes(it.id)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] transition cursor-pointer ${
                active
                  ? 'bg-subtle text-ink font-medium'
                  : 'text-muted hover:text-ink hover:bg-subtle/60'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : ''}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'tasks' && pendingApprovals > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 shrink-0"
                  title={`有 ${pendingApprovals} 条待处理审批`}
                >
                  <ShieldAlert className="w-3 h-3" />
                  {pendingApprovals}
                </span>
              )}
              {item.id === 'im' && unreadNotifications > 0 && (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-soft text-brand shrink-0">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>
          );
        })}
        <div className="my-1.5 h-px bg-line/70 mx-1" />
        <a
          href="/im/"
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] text-muted hover:text-ink hover:bg-subtle/60 transition cursor-pointer"
          title="打开 Argi IM 独立端（企业单聊 · 群聊 · 数字员工协作）"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MessagesSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">Argi IM</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-50" />
        </a>
        <a
          href="/"
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] text-muted hover:text-ink hover:bg-subtle/60 transition cursor-pointer"
          title="返回阿吉社区首页"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">阿吉社区</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-50" />
        </a>
      </div>

      {/* Sessions Section */}
      <div className="px-3 pt-2 pb-1.5 space-y-1.5 shrink-0 border-t border-line/70">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium tracking-wide text-muted">最近会话</span>
          {!readOnly && (
            <button
              onClick={() => {
                onSelectTab('chat');
                onCreateSession();
                onCloseMobile();
              }}
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink hover:bg-subtle px-2 py-0.5 rounded-md font-medium transition cursor-pointer"
              title="新建对话"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建</span>
            </button>
          )}
        </div>
        {sessions.length > 3 && (
          <div className="relative">
            <Search className="w-3 h-3 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={sessionSearch}
              onChange={(e) => setSessionSearch(e.target.value)}
              placeholder="搜索历史会话..."
              className="w-full pl-7 pr-6 py-1 text-[11px] bg-surface border border-line rounded-lg text-ink placeholder:text-muted focus:outline-none focus:border-brand/50"
            />
            {sessionSearch && (
              <button
                type="button"
                onClick={() => setSessionSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                aria-label="清空搜索"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-0.5">
        {displaySessions.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted">
            {sessionSearch ? '未找到匹配的会话' : '暂无会话，点击上方「新建」开始对话'}
          </div>
        ) : (
          displaySessions.map((s) => {
            const isSelected = activeTab === 'chat' && s.id === activeSessionId;
            const isEditing = editingId === s.id;
            const isPinned = pinnedIds.includes(s.id);
            const isConfirmingDel = confirmDeleteId === s.id;
            return (
              <div
                key={s.id}
                onClick={() => {
                  if (isEditing || isConfirmingDel) return;
                  onSelectTab('chat');
                  onSelectSession(s.id);
                  onCloseMobile();
                }}
                title={s.title}
                className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md text-xs cursor-pointer transition ${
                  isSelected
                    ? 'bg-surface border border-line text-ink font-medium'
                    : 'text-muted hover:text-ink hover:bg-subtle/60 border border-transparent'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                    <input
                      autoFocus
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setEditingId('');
                      }}
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-panel border border-brand rounded text-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      className="p-0.5 text-brand cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : isConfirmingDel ? (
                  <div className="flex items-center justify-between gap-1.5 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[11px] text-red-600 dark:text-red-400 font-medium truncate">确认删除此会话？</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId('');
                          onDeleteSession(s.id);
                        }}
                        className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-medium hover:bg-red-700 cursor-pointer"
                      >
                        删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId('')}
                        className="px-1.5 py-0.5 rounded-md border border-line text-[10px] text-muted hover:text-ink cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5 truncate flex-1">
                      {isPinned && <Pin className="w-3 h-3 text-brand shrink-0" />}
                      <span className="truncate">{s.title}</span>
                    </span>
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinSession(s.id);
                        }}
                        className={`p-1 rounded-md hover:bg-subtle transition cursor-pointer ${isPinned ? 'text-brand' : 'text-muted hover:text-brand'}`}
                        title={isPinned ? '取消置顶' : '置顶会话'}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(s.id);
                          setEditingTitle(s.title);
                        }}
                        className="p-1 rounded-md hover:bg-subtle text-muted hover:text-brand transition cursor-pointer"
                        title="重命名会话"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(s.id);
                        }}
                        className="p-1 rounded-md hover:bg-subtle text-muted hover:text-red-500 transition cursor-pointer"
                        title="删除会话"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Industry Pack One-Click Demo Shortcut */}
      <div className="px-2.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            window.dispatchEvent(new CustomEvent('argiai:open-pack', { detail: { mode: 'demo', slug: 'ai-hardware' } }));
          }}
          className="w-full px-2.5 py-2 rounded-lg border border-line bg-surface hover:bg-subtle text-ink text-xs font-medium flex items-center justify-between gap-2 transition cursor-pointer"
          title="进入行业工作区，顶部切换电商和工程"
        >
          <span className="flex items-center gap-2 truncate">
            <Layers className="w-3.5 h-3.5 text-brand shrink-0" />
            <span className="truncate">行业工作区 · 电商 / 工程</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-muted shrink-0" />
        </button>
      </div>

      {/* Credits Balance & Quick Recharge Strip */}
      {billingEnabled && (
        <div className="px-2.5 pb-2 shrink-0">
          <div
            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
              !creditsExempt && creditsBalance < 50
                ? 'bg-amber-500/8 border-amber-500/30'
                : 'bg-surface border-line'
            }`}
          >
            <button
              type="button"
              onClick={() => jumpProfile('billing')}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
              title="查看积分明细与账单"
            >
              <Coins className="w-3.5 h-3.5 text-muted shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted leading-none">可用积分</div>
                <div className="text-xs font-semibold tabular-nums text-ink truncate mt-0.5">
                  {creditsBalance >= 1000
                    ? creditsBalance.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
                    : Math.round(creditsBalance * 100) / 100}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenRecharge?.();
              }}
              className="px-2 py-1 rounded-md border border-line bg-panel hover:bg-subtle text-ink text-[11px] font-medium transition cursor-pointer shrink-0"
            >
              充值
            </button>
          </div>
        </div>
      )}

      {/* Footer: Interactive Avatar Menu */}
      <div className="p-2.5 border-t border-line flex items-center justify-between shrink-0 gap-1.5 relative" ref={accountMenuRef}>
        {accountPopover}
        <button
          type="button"
          onClick={() => setAccountOpen((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-xl hover:bg-subtle/80 transition cursor-pointer text-left"
          title="打开个人中心与账号菜单"
        >
          <UserAvatar name={displayName || subject} avatarUrl={avatarUrl} avatarColor={avatarColor} size={32} />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-ink truncate">{displayName || subject}</div>
            <div className="text-[10px] text-muted truncate">{roleTitle || '个人中心'}</div>
          </div>
        </button>
        <LangSwitcher variant="compact" dropUp align="right" />
        <button
          type="button"
          onClick={onToggleTheme}
          className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition cursor-pointer shrink-0"
          title={dark ? '切换浅色主题' : '切换深色主题'}
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  const collapsedRail = (
    <div className="h-full w-14 flex flex-col items-center bg-panel border-r border-line select-none py-2.5 justify-between relative" ref={collapsed ? accountMenuRef : undefined}>
      <div className="flex flex-col items-center gap-2 w-full px-1.5">
        <button
          onClick={() => setCollapsed(false)}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
          title="展开左侧栏"
          aria-label="展开左侧栏"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <a href="/" title="返回阿吉社区首页" className="py-1 hover:opacity-80 transition">
          <BrandMark showWordmark={false} height={22} />
        </a>

        <button
          onClick={() => {
            onSelectTab('chat');
            onCreateSession();
          }}
          className="w-9 h-9 rounded-xl flex items-center justify-center bg-brand-soft text-brand hover:opacity-85 transition cursor-pointer"
          title="新建对话"
        >
          <Plus className="w-4 h-4" />
        </button>

        <div className="w-6 h-px bg-line my-1" />

        {NAV_ITEMS.filter((it) => !visibleTabs || visibleTabs.includes(it.id)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                active
                  ? 'bg-brand-soft text-brand border border-brand/20'
                  : 'text-muted hover:text-ink hover:bg-subtle/70 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.id === 'tasks' && pendingApprovals > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
              )}
              {item.id === 'im' && unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-brand" />
              )}
            </button>
          );
        })}
        <a
          href="/im/"
          title="打开 Argi IM 独立端"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-brand hover:bg-brand-soft/50 transition cursor-pointer"
        >
          <MessagesSquare className="w-4 h-4" />
        </a>
        <a
          href="/lanyun/"
          title="进入小蓝云 AI"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-brand hover:bg-brand-soft/50 transition cursor-pointer"
        >
          <Briefcase className="w-4 h-4" />
        </a>
        <a
          href="/"
          title="返回阿吉社区首页"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-brand hover:bg-brand-soft/50 transition cursor-pointer"
        >
          <Compass className="w-4 h-4" />
        </a>
      </div>

      <div className="flex flex-col items-center gap-2">
        {collapsed ? accountPopover : null}
        {billingEnabled && (
          <button
            type="button"
            onClick={() => onOpenRecharge?.()}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-brand-soft/70 text-brand hover:bg-brand hover:text-white transition cursor-pointer"
            title={`当前积分：${creditsBalance} · 点击充值`}
          >
            <Coins className="w-4 h-4" />
          </button>
        )}
        <LangSwitcher variant="rail" dropUp align="left" />
        <button
          onClick={onToggleTheme}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
          title={dark ? '切换浅色主题' : '切换深色主题'}
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setAccountOpen((v) => !v)}
          className="cursor-pointer hover:opacity-90 transition rounded-full"
          title={`${displayName || subject} · 打开个人中心菜单`}
        >
          <UserAvatar name={displayName || subject} avatarUrl={avatarUrl} avatarColor={avatarColor} size={32} />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {collapsed ? (
        <aside className="hidden md:block shrink-0 h-full">{collapsedRail}</aside>
      ) : (
        <aside className="hidden md:flex shrink-0 h-full relative" style={{ width }}>
          {renderExpandedBody(false)}
          <div
            onMouseDown={startResize}
            onDoubleClick={resetWidth}
            title="拖拽调整左侧栏宽度（双击恢复默认）"
            className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-20 transition-colors ${
              resizing ? 'bg-brand/60' : 'hover:bg-brand/40'
            }`}
          />
        </aside>
      )}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{renderExpandedBody(true)}</div>
        </div>
      )}
    </>
  );
};
