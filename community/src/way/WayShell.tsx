import React from "react";
import {
  Briefcase,
  ChevronDown,
  Coins,
  Languages,
  LogOut,
  MessagesSquare,
  Moon,
  Search,
  Sparkles,
  Sun,
  UserRound,
} from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { MODULE_LABEL } from "./wayLang";
import type { Nav } from "./WayBits";
import { BrandMark } from "./BrandMark";
import { UserAvatar } from "./UserAvatar";
import { NAV_ITEMS } from "./wayNav";
import { useUiLang, useUiTheme } from "./i18n";
import { CommunityLangSwitcher } from "./LangSwitcher";
import type { AuthState } from "./workbenchBridge";

const SHORT_MTAB_LABEL: Record<string, string> = {
  阿吉社区: "社区",
  "AI 学习": "学习",
  "AI 能力": "能力",
  "AI 硬件": "硬件",
  阿吉创作: "创作",
};

const COMPACT_DESKTOP_NAV: Record<string, Record<"zh" | "ja" | "en", string>> = {
  阿吉社区: { zh: "阿吉社区", ja: "コミュニティ", en: "Community" },
  "AI 学习": { zh: "AI 学习", ja: "AI 学習", en: "Learning" },
  "AI 能力": { zh: "AI 能力", ja: "AI 能力", en: "Tools" },
  "AI 硬件": { zh: "AI 硬件", ja: "AI ハード", en: "Hardware" },
  阿吉创作: { zh: "阿吉创作", ja: "Argi 創作", en: "Creation" },
};

const MTAB: { label: string; route: string; module?: V2Module; icon: React.ReactNode }[] =
  NAV_ITEMS.map((n) => ({
    label: SHORT_MTAB_LABEL[n.label] || n.label.replace("AI ", ""),
    route: n.route,
    module: n.module,
    icon: React.cloneElement(n.icon as React.ReactElement, { size: 19 }),
  }));

export function WayShell({
  children,
  overlays,
  currentPath,
  module,
  onNavigate,
  auth,
  onOpenLogin,
  onLogout,
  onOpenAssistant,
}: {
  children: React.ReactNode;
  overlays?: React.ReactNode;
  currentPath: string;
  module?: V2Module;
  onNavigate: Nav;
  auth: AuthState;
  onOpenLogin: (hint?: string) => void;
  onLogout: () => void;
  onOpenAssistant: () => void;
}) {
  const { lang, t } = useUiLang();
  const { theme, toggle: toggleTheme } = useUiTheme();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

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
            title="返回阿吉社区首页"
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
                {COMPACT_DESKTOP_NAV[n.label]?.[lang] ?? t(n.label)}
              </a>
            ))}
          </nav>

          {/* 精简为 4 项清晰层级：搜索 / 浅深色 / AI 工作台主 CTA / 登录或用户头像菜单 */}
          <div className="way-nav-act">
            <button
              type="button"
              className="way-icon-btn way-hide-sm"
              aria-label={t("搜索")}
              title={t("搜索")}
              onClick={() => {
                const el = document.querySelector<HTMLInputElement>("#way-global-search, .way-search input");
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
              aria-label={t("切换深浅色主题")}
              title={t("切换深浅色主题")}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <CommunityLangSwitcher variant="pill" />

            <a
              href="/workbench/"
              className="argi-wb-cta"
              title="进入 ArgiAI 智能工作台"
            >
              <Sparkles size={14} />
              <span>{t("AI 工作台")}</span>
            </a>

            {auth.authenticated ? (
              <div className="argi-user-menu" ref={menuRef}>
                <button
                  type="button"
                  className="argi-avatar-btn"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                >
                  <UserAvatar
                    name={auth.displayName || auth.subject}
                    avatarUrl={auth.avatarUrl}
                    avatarColor={auth.avatarColor}
                    size={26}
                  />
                  <span className="argi-avatar-name way-hide-sm">{auth.displayName || auth.subject}</span>
                  <ChevronDown size={13} className="way-hide-sm" />
                </button>

                {menuOpen ? (
                  <div className="argi-user-dropdown" role="menu">
                    <div className="argi-ud-head">
                      <UserAvatar
                        name={auth.displayName || auth.subject}
                        avatarUrl={auth.avatarUrl}
                        avatarColor={auth.avatarColor}
                        size={36}
                      />
                      <div className="argi-ud-meta">
                        <b>{auth.displayName || auth.subject}</b>
                        <span>@{auth.subject} · {auth.roleTitle || "成员"}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="argi-ud-item"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate("/profile/overview");
                      }}
                    >
                      <UserRound size={14} />
                      <span>{t("个人中心")}</span>
                    </button>
                    <a href="/workbench/" className="argi-ud-item">
                      <Sparkles size={14} />
                      <span>{t("AI 工作台")}</span>
                    </a>
                    <a href="/im/" className="argi-ud-item">
                      <MessagesSquare size={14} />
                      <span>{t("Argi IM")}</span>
                    </a>
                    <a href="/lanyun/" className="argi-ud-item">
                      <Briefcase size={14} />
                      <span>{t("小蓝云 AI")}</span>
                    </a>
                    <a href="/workbench/?tab=profile&sub=billing" className="argi-ud-item">
                      <Coins size={14} />
                      <span>
                        {t("积分充值与账单")}
                        {typeof auth.creditsBalance === "number" ? `（${Math.round(auth.creditsBalance).toLocaleString()}）` : ""}
                      </span>
                    </a>
                    <div
                      className="argi-ud-item"
                      style={{
                        flexDirection: "column",
                        alignItems: "stretch",
                        gap: 6,
                        cursor: "default",
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                        <Languages size={14} />
                        <span>{t("语言")}</span>
                      </span>
                      <CommunityLangSwitcher variant="inline" />
                    </div>
                    <div className="argi-ud-sep" />
                    <button
                      type="button"
                      className="argi-ud-item danger"
                      onClick={() => {
                        setMenuOpen(false);
                        onLogout();
                      }}
                    >
                      <LogOut size={14} />
                      <span>{t("退出登录")}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                className="argi-login-btn"
                onClick={() => onOpenLogin()}
              >
                {t("登录")}
              </button>
            )}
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
              {t("阿吉社区：课程、工具、作品与活动集中在这里，并与 ArgiAI 智能工作台全栈打通。")}
            </p>
          </div>
          <div>
            <h4>{t("学习与能力")}</h4>
            <ul>
              <li><a href="/learning/courses" onClick={(e) => { e.preventDefault(); onNavigate("/learning/courses"); }}>{t("课程")}</a></li>
              <li><a href="/capabilities/tools" onClick={(e) => { e.preventDefault(); onNavigate("/capabilities/tools"); }}>{t("AI 工具")}</a></li>
              <li><a href="/community/circles" onClick={(e) => { e.preventDefault(); onNavigate("/community/circles"); }}>{t("圈子（含工具岛）")}</a></li>
              <li><a href="/capabilities/workflows" onClick={(e) => { e.preventDefault(); onNavigate("/capabilities/workflows"); }}>{t("Agent 与工作流")}</a></li>
            </ul>
          </div>
          <div>
            <h4>{t("创作与硬件")}</h4>
            <ul>
              <li><a href="/creation/works" onClick={(e) => { e.preventDefault(); onNavigate("/creation/works"); }}>{t("作品广场")}</a></li>
              <li><a href="/hardware/products" onClick={(e) => { e.preventDefault(); onNavigate("/hardware/products"); }}>{t("产品与方案")}</a></li>
              <li><a href="/hardware/reviews" onClick={(e) => { e.preventDefault(); onNavigate("/hardware/reviews"); }}>{t("真实测评")}</a></li>
            </ul>
          </div>
          <div>
            <h4>{t("社区与工作台")}</h4>
            <ul>
              <li><a href="/community/daily" onClick={(e) => { e.preventDefault(); onNavigate("/community/daily"); }}>{t("阿吉观察")}</a></li>
              <li><a href="/community/events" onClick={(e) => { e.preventDefault(); onNavigate("/community/events"); }}>{t("线下活动")}</a></li>
              <li><a href="/im/">{t("Argi IM")}</a></li>
              <li><a href="/workbench/">{t("Argi 工作台")}</a></li>
              <li><a href="/lanyun/">{t("小蓝云 AI")}</a></li>
            </ul>
          </div>
        </div>
        <div className="way-footer-bottom">
          <span>© 2026 Argi·阿吉社区 · 蔚蓝智能科技</span>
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
          <span>{t("我的")}</span>
        </a>
      </nav>

      <button
        type="button"
        className="way-fab"
        title="展开 Argi 智能助理，实时解答当前页面内容"
        onClick={onOpenAssistant}
      >
        <Sparkles size={17} />
        <span>{t("问 Argi 助理")}</span>
      </button>
      {overlays}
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
