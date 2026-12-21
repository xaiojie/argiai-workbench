import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Brain,
  Check,
  CheckSquare,
  Compass,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { HealthSummary, Session } from '../types/api';
import { BrandMark } from './BrandMark';

export type NavTab = 'chat' | 'tasks' | 'brain' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  visibleTabs?: NavTab[];
  readOnly?: boolean;
  onSelectTab: (tab: NavTab) => void;
  sessions: Session[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onRenameSession: (id: string, title: string) => Promise<void>;
  onDeleteSession: (id: string) => void;
  health: HealthSummary | null;
  pendingApprovals: number;
  subject: string;
  displayName: string;
  avatarColor: string;
  roleTitle: string;
  canAccessAdmin?: boolean;
  onProfileUpdated: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'chat', label: '我的助理', icon: MessageSquare },
  { id: 'tasks', label: '任务中心', icon: CheckSquare },
  { id: 'brain', label: '第二大脑', icon: Brain },
  { id: 'settings', label: '能力与配置', icon: Settings },
];

const AVATAR_SWATCHES = ['#7C3AED', '#2563EB', '#059669', '#D97706', '#DC2626', '#0F172A'];
const LEFT_DEFAULT_W = 256;
const LEFT_MIN_W = 200;
const LEFT_MAX_W = 420;

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  visibleTabs,
  readOnly = false,
  onSelectTab,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onDeleteSession,
  health,
  pendingApprovals,
  subject,
  displayName,
  avatarColor,
  roleTitle,
  canAccessAdmin = false,
  onProfileUpdated,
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

  // Inline session rename state
  const [editingId, setEditingId] = useState('');
  const [editingTitle, setEditingTitle] = useState('');

  // Account menu + Profile/Password Modal
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [profileModal, setProfileModal] = useState<'profile' | 'password' | null>(null);

  const [formName, setFormName] = useState(displayName);
  const [formRole, setFormRole] = useState(roleTitle);
  const [formBio, setFormBio] = useState('');
  const [formColor, setFormColor] = useState(avatarColor);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [modalMsg, setModalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [modalSaving, setModalSaving] = useState(false);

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

  const openProfileEditor = async (mode: 'profile' | 'password') => {
    setAccountOpen(false);
    setModalMsg(null);
    setProfileModal(mode);
    if (mode === 'profile') {
      try {
        const res = await api.getProfile();
        setFormName(res.profile.display_name || displayName);
        setFormRole(res.profile.role_title || roleTitle);
        setFormBio(res.profile.bio || '');
        setFormColor(res.profile.avatar_color || avatarColor);
      } catch {
        setFormName(displayName);
        setFormRole(roleTitle);
        setFormColor(avatarColor);
      }
    } else {
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSaving(true);
    setModalMsg(null);
    try {
      await api.updateProfile({
        display_name: formName.trim(),
        role_title: formRole.trim(),
        bio: formBio.trim(),
        avatar_color: formColor,
      });
      onProfileUpdated();
      setModalMsg({ ok: true, text: '个人资料已保存并同步至阿吉社区。' });
    } catch (err: any) {
      setModalMsg({ ok: false, text: err?.message || '保存失败' });
    } finally {
      setModalSaving(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalMsg(null);
    if (newPwd.length < 6) {
      setModalMsg({ ok: false, text: '新密码至少 6 位' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setModalMsg({ ok: false, text: '两次输入的新密码不一致' });
      return;
    }
    setModalSaving(true);
    try {
      await api.changePassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setModalMsg({ ok: true, text: '密码已更新，下次登录请使用新密码。' });
    } catch (err: any) {
      setModalMsg({ ok: false, text: err?.message || '修改失败' });
    } finally {
      setModalSaving(false);
    }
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
  const initial = (displayName || subject || 'A').slice(0, 1).toUpperCase();

  const accountPopover = accountOpen ? (
    <div className="absolute bottom-full left-2 right-2 mb-2 min-w-[220px] bg-surface border border-line rounded-2xl shadow-xl p-2 z-50 space-y-0.5">
      <div className="px-2.5 py-2 border-b border-line mb-1 flex items-center gap-2.5">
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
          style={{ background: avatarColor || '#7C3AED' }}
        >
          {initial}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink truncate">{displayName || subject}</div>
          <div className="text-[11px] text-muted truncate">@{subject} · {roleTitle}</div>
        </div>
      </div>

      <a
        href="/profile/overview"
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-ink hover:bg-brand-soft hover:text-brand transition"
      >
        <span className="flex items-center gap-2">
          <UserRound className="w-3.5 h-3.5" />
          个人中心（社区与工作台）
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
      </a>
      {canAccessAdmin && (
        <a
          href="/admin/"
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-ink hover:bg-brand-soft hover:text-brand transition"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            管理后台 (/admin)
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
        </a>
      )}
      <button
        type="button"
        onClick={() => openProfileEditor('profile')}
        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <Pencil className="w-3.5 h-3.5" />
        编辑个人资料
      </button>
      <button
        type="button"
        onClick={() => openProfileEditor('password')}
        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-ink hover:bg-subtle transition cursor-pointer text-left"
      >
        <KeyRound className="w-3.5 h-3.5" />
        修改登录密码
      </button>
      <a
        href="/"
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-ink hover:bg-subtle transition"
      >
        <span className="flex items-center gap-2">
          <Compass className="w-3.5 h-3.5" />
          返回阿吉社区首页
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
      </a>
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
      <div className="p-2.5 space-y-1 shrink-0">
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
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition cursor-pointer ${
                active
                  ? 'bg-brand-soft text-brand font-semibold border border-brand/20'
                  : 'text-muted hover:text-ink hover:bg-subtle/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'chat' && pendingApprovals > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                  <ShieldAlert className="w-3 h-3" />
                  {pendingApprovals}
                </span>
              )}
            </button>
          );
        })}
        <a
          href="/"
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm text-muted hover:text-brand hover:bg-brand-soft/50 border border-transparent transition cursor-pointer"
          title="返回阿吉社区首页"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">阿吉社区</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
        </a>
      </div>

      {/* Sessions Section */}
      <div className="px-3 pt-2 pb-1.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">最近会话</span>
        {!readOnly && (
          <button
            onClick={() => {
              onSelectTab('chat');
              onCreateSession();
              onCloseMobile();
            }}
            className="inline-flex items-center gap-1 text-xs text-brand hover:bg-brand-soft px-2 py-1 rounded-full font-medium transition cursor-pointer"
            title="新建对话"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-0.5">
        {sessions.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted">
            暂无会话，点击上方「新建」开始对话
          </div>
        ) : (
          sessions.map((s) => {
            const isSelected = activeTab === 'chat' && s.id === activeSessionId;
            const isEditing = editingId === s.id;
            return (
              <div
                key={s.id}
                onClick={() => {
                  if (isEditing) return;
                  onSelectTab('chat');
                  onSelectSession(s.id);
                  onCloseMobile();
                }}
                title={s.title}
                className={`group flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                  isSelected
                    ? 'bg-surface border border-line text-ink font-medium shadow-2xs'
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
                ) : (
                  <>
                    <span className="truncate flex-1">{s.title}</span>
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition shrink-0">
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
                          onDeleteSession(s.id);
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

      {/* Footer: Interactive Avatar Menu */}
      <div className="p-2.5 border-t border-line flex items-center justify-between shrink-0 gap-1.5 relative" ref={accountMenuRef}>
        {accountPopover}
        <button
          type="button"
          onClick={() => setAccountOpen((v) => !v)}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-xl hover:bg-subtle/80 transition cursor-pointer text-left"
          title="打开个人中心与账号菜单"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
            style={{ background: avatarColor || '#7C3AED' }}
          >
            {initial}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-ink truncate">{displayName || subject}</div>
            <div className="text-[10px] text-muted truncate">{roleTitle || '个人中心'}</div>
          </div>
        </button>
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
              {item.id === 'chat' && pendingApprovals > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>
          );
        })}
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
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white cursor-pointer hover:opacity-90 transition"
          style={{ background: avatarColor || '#7C3AED' }}
          title={`${displayName || subject} · 打开个人中心菜单`}
        >
          {initial}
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

      {/* In-Workbench Profile / Password Modal */}
      {profileModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[4px] flex items-center justify-center p-4"
          onClick={() => setProfileModal(null)}
        >
          <div
            className="w-full max-w-md bg-surface border border-line rounded-3xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                {profileModal === 'profile' ? '编辑个人资料（全站同步）' : '修改登录密码'}
              </h3>
              <button
                type="button"
                onClick={() => setProfileModal(null)}
                className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {profileModal === 'profile' ? (
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">显示昵称</label>
                  <input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    required
                    maxLength={32}
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">角色 / 头衔</label>
                  <input
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    maxLength={48}
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">个人简介</label>
                  <textarea
                    rows={2}
                    value={formBio}
                    onChange={(e) => setFormBio(e.target.value)}
                    maxLength={160}
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">头像主题色</label>
                  <div className="flex items-center gap-2">
                    {AVATAR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFormColor(c)}
                        className={`w-7 h-7 rounded-full cursor-pointer transition ${
                          formColor === c ? 'ring-2 ring-offset-2 ring-ink scale-110' : ''
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
                {modalMsg && (
                  <div
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      modalMsg.ok
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {modalMsg.text}
                  </div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <a href="/profile/overview" className="text-xs text-brand hover:underline">
                    去完整个人中心 →
                  </a>
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="px-4 py-2 rounded-full bg-brand text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {modalSaving ? '保存中...' : '保存资料'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSavePassword} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">当前密码</label>
                  <input
                    type="password"
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">新密码（至少 6 位）</label>
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    required
                    minLength={6}
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">确认新密码</label>
                  <input
                    type="password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    required
                    minLength={6}
                    className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                {modalMsg && (
                  <div
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      modalMsg.ok
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {modalMsg.text}
                  </div>
                )}
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="px-4 py-2 rounded-full bg-brand text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {modalSaving ? '更新中...' : '更新密码'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
