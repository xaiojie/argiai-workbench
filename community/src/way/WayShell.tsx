import React from "react";
import {
  Bell,
  Cpu,
  GraduationCap,
  Languages,
  LayoutGrid,
  Moon,
  PenTool,
  Search,
  Sparkles,
  Sun,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { MODULE_LABEL } from "./wayLang";
import type { Nav } from "./WayBits";
import { BrandMark } from "./BrandMark";
import { NAV_ITEMS } from "./wayNav";
import { useUiLang, useUiTheme } from "./i18n";

/* v8.18：一级导航改用共享源 wayNav.tsx——与三栏工作区（JoyceShell）同一份，
   两个浏览模式互不依赖；本文件只保留浏览模式特有的顶栏/移动端 tab/FAB。 */

const MTAB: { label: string; route: string; module?: V2Module; icon: React.ReactNode }[] =
  NAV_ITEMS.map((n) => ({
    label: n.label.replace("AI ", ""),
    route: n.route,
    module: n.module,
    icon: React.cloneElement(n.icon as React.ReactElement, { size: 19 }),
  }));

export function WayShell({
  children,
  currentPath,
  module,
  onNavigate,
  isLoggedIn,
  authSubject,
  onLogin,
  onOpenAssistant,
  onSwitchLayout,
}: {
  children: React.ReactNode;
  currentPath: string;
  module?: V2Module;
  onNavigate: Nav;
  isLoggedIn: boolean;
  authSubject?: string;
  onLogin: () => void;
  onOpenAssistant?: () => void;
  onSwitchLayout?: () => void;
}) {
  const [q, setQ] = React.useState("");
  /* v8.38：主题与语言（吸收原 UI 能力） */
  const { lang, setLang, t } = useUiLang();
  const { theme, toggle: toggleTheme } = useUiTheme();

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const key = q.trim();
    if (!key) return;
    /* v8.18：全站搜索（G01）——不再把所有查询都送进课程列表 */
    onNavigate(`/search?q=${encodeURIComponent(key)}`);
  };

  return (
    <div className="way-root" data-theme={theme}>
      <a className="way-skip" href="#main">
        {t("跳到主要内容")}
      </a>
      <header className="way-nav">
        <div className="way-nav-in">
          <a
            className="way-logo"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/");
            }}
          >
            <BrandMark />
          </a>

          <nav className="way-menu">
            {NAV_ITEMS.map((n) => (
              <a
                key={n.route}
                href={n.route}
                aria-current={module && n.module === module ? "page" : currentPath === n.route ? "page" : undefined}
                className={`${module && n.module === module ? "on" : currentPath === n.route ? "on" : ""} m-${n.module}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(n.route);
                }}
              >
                {t(n.label)}
              </a>
            ))}
          </nav>

          <div className="way-nav-act">
            <a
              href="/workbench/"
              className="way-btn way-btn-purple way-wb-cta"
              title="进入 ArgiAI 智能工作台"
            >
              <Sparkles size={14} />
              <span>{t("AI 工作台")}</span>
            </a>
            {onSwitchLayout ? (
              <button
                type="button"
                className="way-icon-btn"
                aria-label={t("切换三栏工作区")}
                title={t("切换为三栏工作区（左导航 · 中内容 · 右助理）")}
                onClick={onSwitchLayout}
              >
                <LayoutGrid size={16} />
              </button>
            ) : null}
            {/* v8.38：深浅色主题切换 */}
            <button
              type="button"
              className="way-icon-btn way-hide-sm"
              aria-label={t("切换深浅色主题")}
              title={t("切换深浅色主题")}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {/* v8.38：语言切换（先做英语） */}
            <button
              type="button"
              className="way-icon-btn way-hide-sm"
              aria-label={t("切换语言")}
              title={t("切换语言")}
              onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 700 }}>
                <Languages size={16} />
                {lang === "zh" ? "EN" : "中"}
              </span>
            </button>
            <button
              type="button"
              className="way-icon-btn way-hide-sm"
              aria-label={t("搜索")}
              onClick={() => {
                /* 先找当前页的搜索框；没有就带到有搜索框的列表页，不再空点 */
                const el = document.querySelector<HTMLInputElement>(
                  "#way-global-search, .way-search input",
                );
                if (el) {
                  el.focus();
                  el.select();
                  return;
                }
                onNavigate("/search");
              }}
            >
              <Search size={16} />
            </button>
            <button
              type="button"
              className="way-icon-btn way-hide-sm"
              aria-label={t("通知")}
              onClick={() => onNavigate("/profile/notifications")}
            >
              <Bell size={16} />
            </button>
            {isLoggedIn ? (
              <button
                type="button"
                className="way-icon-btn"
                aria-label={t("个人中心")}
                title={authSubject ? `${authSubject} · 个人中心` : t("个人中心")}
                onClick={() => onNavigate("/profile/overview")}
              >
                <UserRound size={16} />
              </button>
            ) : (
              <button type="button" className="way-btn way-btn-ghost" onClick={onLogin}>
                {t("登录")}
              </button>
            )}
            {/* v8.17：撤掉全局「发布内容」——发布入口跟随板块与权限（活动申请、圈子创建、圈内发帖各归各处） */}

          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>{children}</main>

      <footer className="way-footer">
        <div className="way-footer-in">
          <div>
            <a
              className="way-logo"
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/");
              }}
            >
              <BrandMark />
            </a>
            <p className="about">
              {t("阿吉社区：课程、工具、作品与活动集中在这里，报名、投稿与共创都可以在站内完成。")}
            </p>
          </div>
          <div>
            <h4>{t("学习与能力")}</h4>
            <ul>
              <li>
                <a href="/learning/courses" onClick={(e) => { e.preventDefault(); onNavigate("/learning/courses"); }}>
                  {t("课程")}
                </a>
              </li>
              <li>
                <a href="/capabilities/tools" onClick={(e) => { e.preventDefault(); onNavigate("/capabilities/tools"); }}>
                  {t("AI 工具")}
                </a>
              </li>
              <li>
                <a href="/community/circles" onClick={(e) => { e.preventDefault(); onNavigate("/community/circles"); }}>
                  {t("圈子（含工具岛）")}
                </a>
              </li>
              <li>
                <a href="/capabilities/workflows" onClick={(e) => { e.preventDefault(); onNavigate("/capabilities/workflows"); }}>
                  {t("Agent 与工作流")}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4>{t("创作与硬件")}</h4>
            <ul>
              <li>
                <a href="/creation/works" onClick={(e) => { e.preventDefault(); onNavigate("/creation/works"); }}>
                  {t("作品广场")}
                </a>
              </li>
              <li>
                <a href="/hardware/products" onClick={(e) => { e.preventDefault(); onNavigate("/hardware/products"); }}>
                  {t("产品与方案")}
                </a>
              </li>
              <li>
                <a href="/hardware/reviews" onClick={(e) => { e.preventDefault(); onNavigate("/hardware/reviews"); }}>
                  {t("真实测评")}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4>{t("社区")}</h4>
            <ul>
              <li>
                <a href="/community/daily" onClick={(e) => { e.preventDefault(); onNavigate("/community/daily"); }}>
                  {t("阿吉观察")}
                </a>
              </li>
              <li>
                <a href="/community/events" onClick={(e) => { e.preventDefault(); onNavigate("/community/events"); }}>
                  {t("线下活动")}
                </a>
              </li>
              <li>
                <a href="/community/opportunities" onClick={(e) => { e.preventDefault(); onNavigate("/community/opportunities"); }}>
                  {t("点将台")}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="way-footer-bottom">
          <span>© 2026 Argi 社区</span>
          <span>{t("内容规范 · 隐私与授权 · 联系我们")}</span>
        </div>
      </footer>

      <nav className="mtab" aria-label={t("主导航")}>
        {MTAB.map((m) => (
          <a
            key={m.route}
            href={m.route}
            aria-current={module === m.module || (m.route === "/" && currentPath === "/") ? "page" : undefined}
            className={`${module === m.module || (m.route === "/" && currentPath === "/") ? "on" : ""} m-${m.module}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(m.route);
            }}
          >
            {m.icon}
            <span>{t(m.label)}</span>
          </a>
        ))}
        <a
          href="/profile/overview"
          aria-current={module === "profile" ? "page" : undefined}
          className={`${module === "profile" ? "on" : ""} m-profile`}
          onClick={(e) => {
            e.preventDefault();
            onNavigate("/profile/overview");
          }}
        >
          <UserRound size={19} />
          <span>我的</span>
        </a>
      </nav>

      <button
        type="button"
        className="way-fab"
        title="展开 Argi 智能助理，实时解答当前页面内容"
        onClick={onOpenAssistant ?? onSwitchLayout}
      >
        <Sparkles size={17} />
        <span>{t("问 Argi 助理")}</span>
      </button>
    </div>
  );
}

export function moduleOf(path: string): V2Module | undefined {
  if (path.startsWith("/learning")) return "learning";
  if (path.startsWith("/capabilities")) return "capabilities";
  if (path.startsWith("/creation")) return "creation";
  if (path.startsWith("/hardware")) return "hardware";
  if (path.startsWith("/community")) return "community";
  if (path.startsWith("/profile")) return "profile";
  return undefined;
}

export { MODULE_LABEL };
