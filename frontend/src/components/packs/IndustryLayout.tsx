import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Menu, Search, Settings2, X, type LucideIcon } from 'lucide-react';
import './industry.css';

export type MenuGroup = { title?: string; items: { id: string; label: string; icon: LucideIcon; count?: number }[] };

// The workspace owns navigation. The mounted industry supplies its search, mobile menu, and IM toggle.
export const IndustryToolbar = createContext<{
  menu: HTMLElement | null;
  search: HTMLElement | null;
  imToggle: HTMLElement | null;
}>({
  menu: null,
  search: null,
  imToggle: null,
});

export function IndustryLayout({
  groups,
  active,
  onSelect,
  onSearch,
  searchPlaceholder,
  onSettings,
  rightPanel,
  children,
}: {
  groups: MenuGroup[];
  active: string;
  onSelect: (id: string) => void;
  onSearch: (query: string) => void;
  searchPlaceholder: string;
  onSettings?: () => void;
  rightPanel?: ReactNode;
  children: ReactNode;
}) {
  const { menu, search } = useContext(IndustryToolbar);
  const drawer = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (active !== 'approvals') main.current?.scrollTo(0, 0);
    setExpanded(false);
  }, [active]);
  useEffect(() => {
    if (expanded) input.current?.focus();
  }, [expanded]);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        setExpanded(true);
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);
  const nav = (
    <nav aria-label="行业业务菜单" className="flex min-h-full flex-col gap-5 p-3.5 pt-5">
      {groups.map((group) => (
        <div key={group.title || 'common'} className="space-y-1">
          {group.title && <h2 className="text-[11px] font-semibold tracking-wider px-3 pb-1.5 text-muted">{group.title}</h2>}
          {group.items.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              aria-current={active === id ? 'page' : undefined}
              className={'industry-nav-item ' + (active === id ? 'bg-subtle font-medium text-ink' : 'hover:bg-subtle/60')}
              onClick={() => {
                drawer.current?.close();
                onSelect(id);
              }}
            >
              <Icon size={15} className={active === id ? 'text-brand shrink-0' : 'shrink-0'} />
              {label}
              {!!count && (
                <span className="ml-auto rounded px-1.5 py-0.5 bg-panel border border-line text-muted text-[11px] font-medium tabular-nums">
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      ))}
      {onSettings && (
        <div className="mt-auto pt-3 border-t border-line">
          <button
            type="button"
            className="industry-nav-item hover:bg-subtle"
            onClick={() => {
              drawer.current?.close();
              onSettings();
            }}
          >
            <Settings2 size={17} />
            工作区设置
          </button>
        </div>
      )}
    </nav>
  );

  return (
    <>
      {menu &&
        createPortal(
          <button className="cursor-pointer p-1" aria-label="打开行业菜单" onClick={() => drawer.current?.showModal()}>
            <Menu size={18} />
          </button>,
          menu
        )}
      {search &&
        createPortal(
          <>
            <button
              aria-label="打开搜索"
              className="lg:hidden p-1.5 cursor-pointer"
              onClick={() => {
                setExpanded(true);
                input.current?.focus();
              }}
            >
              <Search size={16} />
            </button>
            <form
              role="search"
              className={
                'items-center bg-panel border border-line rounded-lg px-2.5 py-2 text-xs text-muted gap-2 lg:static lg:flex ' +
                (expanded ? 'flex absolute z-20 inset-x-2 top-2 shadow-md lg:shadow-none' : 'hidden')
              }
              onSubmit={(event) => {
                event.preventDefault();
                onSearch(input.current?.value.trim() || '');
                event.currentTarget.reset();
                setExpanded(false);
              }}
            >
              <Search size={14} />
              <input
                ref={input}
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                className="flex-1 min-w-0 w-28 text-ink outline-none"
                type="search"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setExpanded(false);
                }}
              />
              <kbd className="hidden lg:block text-[10px] border border-line px-1 rounded">⌘ K</kbd>
              <button type="button" aria-label="收起搜索" className="lg:hidden p-1" onClick={() => setExpanded(false)}>
                <X size={14} />
              </button>
            </form>
          </>,
          search
        )}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden lg:block w-[206px] shrink-0 bg-panel border-r border-line overflow-y-auto">{nav}</aside>
        <dialog
          ref={drawer}
          aria-label="行业导航"
          className="industry-drawer left-0 right-auto w-[min(280px,88vw)] flex-col open:flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) drawer.current?.close();
          }}
        >
          <div className="p-3 pb-0 flex justify-between items-center font-semibold">
            行业工作区
            <button aria-label="关闭行业菜单" className="p-1" onClick={() => drawer.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <div className="flex-1">{nav}</div>
        </dialog>
        <main
          ref={main}
          className="min-w-0 flex-1 overflow-y-auto bg-panel px-3.5 py-5 sm:p-6 xl:px-8 xl:py-7 [overflow-wrap:anywhere]"
        >
          {children}
        </main>
        {rightPanel}
      </div>
    </>
  );
}
