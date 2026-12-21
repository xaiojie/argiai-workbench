import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Brain,
  CheckSquare,
  Compass,
  LogOut,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldAlert,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { HealthSummary, Session } from '../types/api';
import { BrandMark } from './BrandMark';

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

const LEFT_DEFAULT_W = 256;
const LEFT_MIN_W = 200;
const LEFT_MAX_W = 420;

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
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem('argiai_left_collapsed') === '1');
  const [width, setWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('argiai_left_width'));
    return Number.isFinite(saved) && saved >= LEFT_MIN_W && saved <= LEFT_MAX_W ? saved : LEFT_DEFAULT_W;
  });
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef(width);
  widthRef.current = width;

  useEffect(() => {
    localStorage.setItem('argiai_left_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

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

  const serviceOk = Boolean(
    health?.default_runner === 'direct' ? health?.direct?.ok : health?.hermes?.ok ?? true,
  );

  const renderExpandedBody = (isMobile: boolean) => (
    <div
      className="h-full flex flex-col bg-panel border-r border-line select-none w-full"
      style={isMobile ? { width: 272 } : undefined}
    >
      {/* Header with Official ARGI BrandMark */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-line shrink-0 gap-2">
        <div className="flex flex-col gap-0.5 min-w-0">
          <BrandMark height={21} />
          <div className="flex items-center gap-1.5 text-[10px] text-muted">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${serviceOk ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="truncate">{serviceOk ? '助理在线' : '连接异常'}</span>
          </div>
        </div>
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
          title="返回阿吉社区门户"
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
                title={s.title}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                  isSelected
                    ? 'bg-surface border border-line text-ink font-medium shadow-2xs'
                    : 'text-muted hover:text-ink hover:bg-subtle/60 border border-transparent'
                }`}
              >
                <span className="truncate flex-1">{s.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(s.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-subtle text-muted hover:text-red-500 transition cursor-pointer shrink-0"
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
      <div className="p-3 border-t border-line flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-brand-soft border border-brand/20 flex items-center justify-center text-xs font-semibold text-brand uppercase shrink-0">
            {subject.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-ink truncate">{subject}</div>
            <div className="text-[10px] text-muted truncate">智能工作台</div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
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

  const collapsedRail = (
    <div className="h-full w-14 flex flex-col items-center bg-panel border-r border-line select-none py-2.5 justify-between">
      <div className="flex flex-col items-center gap-2 w-full px-1.5">
        <button
          onClick={() => setCollapsed(false)}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
          title="展开左侧栏"
          aria-label="展开左侧栏"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <div className="py-1">
          <BrandMark showWordmark={false} height={22} />
        </div>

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

        {NAV_ITEMS.map((item) => {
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
          title="阿吉社区"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-brand hover:bg-brand-soft/50 transition cursor-pointer"
        >
          <Compass className="w-4 h-4" />
        </a>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
          onClick={onToggleTheme}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
          title={dark ? '切换浅色主题' : '切换深色主题'}
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          onClick={onLogout}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-red-500 hover:bg-subtle transition cursor-pointer"
          title="退出登录"
        >
          <LogOut className="w-4 h-4" />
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
          {/* Draggable Right Edge Handle */}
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
