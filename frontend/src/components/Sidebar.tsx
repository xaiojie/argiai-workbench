import React from 'react';
import {
  Brain,
  CheckSquare,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  ShieldAlert,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { HealthSummary, Session } from '../types/api';

export type NavTab = 'chat' | 'tasks' | 'brain' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  sessions: Session[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string) => void;
  health: HealthSummary | null;
  pendingApprovals: number;
  subject: string;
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

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  health,
  pendingApprovals,
  subject,
  dark,
  onToggleTheme,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const hermesOk = Boolean(health?.hermes?.ok);

  const body = (
    <div className="h-full flex flex-col bg-panel border-r border-line w-[264px] select-none">
      {/* Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-line shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-accent text-surface flex items-center justify-center font-semibold text-sm">
            A
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-ink">ArgiAI</div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted">
              <span className={`w-1.5 h-1.5 rounded-full ${hermesOk ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span>{hermesOk ? 'Hermes 在线' : 'Hermes 未启动'}</span>
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="md:hidden p-1.5 rounded-lg text-muted hover:bg-subtle hover:text-ink cursor-pointer"
          aria-label="关闭侧栏"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary 4 Menus */}
      <div className="p-2.5 space-y-1 shrink-0">
        {NAV_ITEMS.map((item) => {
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
                  ? 'bg-surface text-ink font-medium shadow-xs border border-line'
                  : 'text-muted hover:text-ink hover:bg-subtle/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </span>
              {item.id === 'chat' && pendingApprovals > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="w-3 h-3" />
                  {pendingApprovals}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sessions Section */}
      <div className="px-3 pt-2 pb-1.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">最近会话</span>
        <button
          onClick={() => {
            onSelectTab('chat');
            onCreateSession();
            onCloseMobile();
          }}
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink px-2 py-1 rounded-lg hover:bg-subtle transition cursor-pointer"
          title="新建对话"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新建</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-0.5">
        {sessions.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted">
            暂无会话，点击上方「新建」开始对话
          </div>
        ) : (
          sessions.map((s) => {
            const isSelected = activeTab === 'chat' && s.id === activeSessionId;
            return (
              <div
                key={s.id}
                onClick={() => {
                  onSelectTab('chat');
                  onSelectSession(s.id);
                  onCloseMobile();
                }}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                  isSelected
                    ? 'bg-subtle text-ink font-medium'
                    : 'text-muted hover:text-ink hover:bg-subtle/60'
                }`}
              >
                <span className="truncate flex-1">{s.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(s.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-surface text-muted hover:text-red-500 transition cursor-pointer"
                  title="删除会话"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-line flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-subtle border border-line flex items-center justify-center text-xs font-medium text-ink uppercase">
            {subject.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-ink truncate">{subject}</div>
            <div className="text-[10px] text-muted truncate">
              {health?.default_runner === 'direct' ? '直连模型模式' : 'Hermes 内核模式'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
            title={dark ? '切换浅色主题' : '切换深色主题'}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={onLogout}
            className="p-1.5 rounded-lg text-muted hover:text-red-500 hover:bg-subtle transition cursor-pointer"
            title="退出登录"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="hidden md:block shrink-0 h-full">{body}</aside>
      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{body}</div>
        </div>
      )}
    </>
  );
};
