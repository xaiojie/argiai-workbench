import React, { lazy, Suspense } from "react";
import {
  V2_PAGE_CONFIGS,
  resolveV2Page,
  resolveV2Alias,
  type V2CatalogItem,
  type V2Module,
} from "../data/v2PageCatalog";
import "./way.css";
import { moduleOf, WayShell } from "./WayShell";
import { WayHome } from "./WayHome";
import { WayLanding } from "./WayLanding";
import { WayList } from "./WayList";
import { normalize } from "./wayLang";
import { consumeOpsUnlockFromUrl, isOpsUnlocked } from "./wayOpsGate";
import { installConsoleApi, trackPage } from "./wayAnalytics";
import { recordVisit } from "../data/navTrail";
import { AuthModal } from "./AuthModal";
import { CommunityI18nBridge } from "./LangSwitcher";

// 非首页的二级/工具/后台页面按需懒加载，大幅缩减阿吉社区首屏 JS 体积
const WayDetail = lazy(() => import("./WayDetail").then((m) => ({ default: m.WayDetail })));
const WayForm = lazy(() => import("./WayForm").then((m) => ({ default: m.WayForm })));
const WayProfile = lazy(() => import("./WayProfile").then((m) => ({ default: m.WayProfile })));
const OpsBoard = lazy(() => import("./Ops").then((m) => ({ default: m.OpsBoard })));
const OpsGate = lazy(() => import("./Ops").then((m) => ({ default: m.OpsGate })));
const CircleJoinPage = lazy(() => import("./CircleJoin").then((m) => ({ default: m.CircleJoinPage })));
const CircleDetail = lazy(() => import("./CircleDetail").then((m) => ({ default: m.CircleDetail })));
const CoCreationDetail = lazy(() => import("./CoCreationDetail").then((m) => ({ default: m.CoCreationDetail })));
const ContestDetail = lazy(() => import("./ContestDetail").then((m) => ({ default: m.ContestDetail })));
const CircleGuide = lazy(() => import("./CircleGuide").then((m) => ({ default: m.CircleGuide })));
const MessagesPage = lazy(() => import("./Messages").then((m) => ({ default: m.MessagesPage })));
const GuideStudio = lazy(() => import("./GuideStudio").then((m) => ({ default: m.GuideStudio })));
const EventStudio = lazy(() => import("./EventStudio").then((m) => ({ default: m.EventStudio })));
const KnowledgeStudio = lazy(() => import("./KnowledgeStudio").then((m) => ({ default: m.KnowledgeStudio })));
const WaySearchPage = lazy(() => import("./WaySearch").then((m) => ({ default: m.WaySearchPage })));
const DailyEntryPage = lazy(() => import("./Daily").then((m) => ({ default: m.DailyEntryPage })));
const DailyPastIssuePage = lazy(() => import("./Daily").then((m) => ({ default: m.DailyPastIssuePage })));
const DailyPastPage = lazy(() => import("./Daily").then((m) => ({ default: m.DailyPastPage })));
const AssistantDrawer = lazy(() => import("./AssistantDrawer").then((m) => ({ default: m.AssistantDrawer })));
const WayCmsArticle = lazy(() => import("./WayCmsArticle").then((m) => ({ default: m.WayCmsArticle })));
import {
  buildCmsSnapshot,
  EMPTY_CMS_SNAPSHOT,
  mergeCatalogItems,
  mergePageConfig,
  type CmsSnapshot,
} from "./cmsCatalog";
import {
  checkBackendAuth,
  EMPTY_AUTH,
  fetchCmsCatalogSnapshot,
  logoutBackend,
  type AuthState,
} from "./workbenchBridge";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

const stripBase = (p: string) => {
  const out = p.replace(new RegExp(`^${BASE}(?=/|$)`), "");
  return out || "/";
};

const POOL: Record<V2Module, V2CatalogItem[]> = (() => {
  const pool = {
    learning: [],
    capabilities: [],
    creation: [],
    hardware: [],
    community: [],
    profile: [],
  } as Record<V2Module, V2CatalogItem[]>;
  const seen = new Set<string>();
  for (const page of V2_PAGE_CONFIGS) {
    const items = page.items ?? (page.item ? [page.item] : []);
    for (const it of items) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      pool[page.module].push(it);
    }
    for (const s of page.sections ?? []) {
      for (const it of s.items ?? []) {
        if (!it?.id || seen.has(it.id)) continue;
        seen.add(it.id);
        pool[page.module].push(it);
      }
    }
  }
  return pool;
})();

function NotFound({ onNavigate }: { onNavigate: (p: string) => void }) {
  return (
    <div className="way-wrap">
      <div style={{ padding: "90px 0", textAlign: "center" }}>
        <h1 style={{ fontSize: 40, fontWeight: 900, letterSpacing: "-1px", margin: "0 0 10px" }}>
          页面走丢了
        </h1>
        <p style={{ color: "var(--w-txt-2)", marginBottom: 22 }}>
          可能是链接已过期，回阿吉社区首页看看最新内容吧。
        </p>
        <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate("/")}>
          回社区首页
        </button>
      </div>
    </div>
  );
}

const canonical = (p: string) => {
  const resolved = resolveV2Alias(p);
  if (resolved !== p) {
    try {
      window.history.replaceState({ way: true }, "", `${BASE}${resolved}`);
    } catch {
      /* ignore */
    }
  }
  return resolved;
};

const CAPABILITY_CROSS_POOL: V2CatalogItem[] = [
  ...POOL.capabilities,
  ...POOL.learning,
  ...POOL.community,
  ...POOL.creation,
];

const HARDWARE_CROSS_POOL: V2CatalogItem[] = [
  ...POOL.hardware,
  ...POOL.learning,
  ...POOL.community,
];

export default function WayApp() {
  const [path, setPath] = React.useState(() => canonical(stripBase(window.location.pathname)));
  const [search, setSearch] = React.useState(window.location.search);
  const [auth, setAuth] = React.useState<AuthState>(EMPTY_AUTH);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);
  const [authModalHint, setAuthModalHint] = React.useState<string | undefined>(undefined);
  const [assistantOpen, setAssistantOpen] = React.useState(false);
  const [opsOpen, setOpsOpen] = React.useState(() => isOpsUnlocked());
  const [cms, setCms] = React.useState<CmsSnapshot>(EMPTY_CMS_SNAPSHOT);

  const lastCmsFetchRef = React.useRef<number>(0);

  const refreshCms = React.useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && lastCmsFetchRef.current && now - lastCmsFetchRef.current < 30_000) return;
    lastCmsFetchRef.current = now;
    const snap = await fetchCmsCatalogSnapshot();
    setCms(buildCmsSnapshot(snap.items, snap.hidden_routes));
  }, []);

  React.useEffect(() => {
    refreshCms(true);
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        refreshCms(false);
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refreshCms]);

  const refreshAuth = React.useCallback(async () => {
    const st = await checkBackendAuth();
    setAuth(st);
    try {
      if (st.authenticated) {
        window.localStorage.setItem("way-login", "1");
        window.localStorage.setItem("way-user", JSON.stringify({ name: st.displayName || st.subject, phone: "" }));
      } else {
        window.localStorage.removeItem("way-login");
      }
    } catch {
      /* ignore */
    }
  }, []);

  React.useEffect(() => {
    refreshAuth();
    // 跨标签页登录态同步（P3-05）
    const onStorage = (e: StorageEvent) => {
      if (e.key === "argiai_auth_token" || e.key === "argiai_token" || e.key === null) {
        refreshAuth();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refreshAuth]);

  React.useEffect(() => {
    const onPop = () => {
      setPath(canonical(stripBase(window.location.pathname)));
      setSearch(window.location.search);
    };
    window.addEventListener("popstate", onPop);
    installConsoleApi();
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  React.useEffect(() => {
    window.scrollTo({ top: 0 });
    trackPage(path);
    setOpsOpen(consumeOpsUnlockFromUrl());
    recordVisit(path);
  }, [path]);

  const navigate = React.useCallback((next: string) => {
    if (next.startsWith("http")) {
      window.open(next, "_blank", "noreferrer");
      return;
    }
    if (next.startsWith("/workbench")) {
      window.location.href = next;
      return;
    }
    const url = `${BASE}${next}`;
    window.history.pushState({ way: true }, "", url);
    setPath(next.split("?")[0] || "/");
    setSearch(window.location.search);
  }, []);

  const openLogin = React.useCallback((hint?: string) => {
    setAuthModalHint(hint);
    setAuthModalOpen(true);
  }, []);

  const handleLoginSuccess = React.useCallback((nextAuth: AuthState) => {
    setAuth(nextAuth);
    setAuthModalOpen(false);
    setAuthModalHint(undefined);
    try {
      window.localStorage.setItem("way-login", "1");
      window.localStorage.setItem("way-user", JSON.stringify({ name: nextAuth.displayName || nextAuth.subject, phone: "" }));
    } catch {
      /* ignore */
    }
  }, []);

  const handleLogout = React.useCallback(async () => {
    await logoutBackend();
    setAuth(EMPTY_AUTH);
    try {
      window.localStorage.removeItem("way-login");
    } catch {
      /* ignore */
    }
  }, []);

  const module = moduleOf(path);
  const rawConfig = resolveV2Page(path);
  const config = React.useMemo(
    () => (rawConfig ? mergePageConfig(rawConfig, cms) : undefined),
    [rawConfig, cms],
  );
  const mergedCommunity = React.useMemo(
    () => mergeCatalogItems(POOL.community, cms, { module: "community" }),
    [cms],
  );

  // 动态按当前路由更新浏览器标签标题（P3-02）
  React.useEffect(() => {
    const cmsMatch = path.match(/^\/article\/([^/]+)$/);
    if (cmsMatch) {
      const hit = cms.byId.get(decodeURIComponent(cmsMatch[1]));
      document.title = hit?.title ? `${hit.title} · Argi 阿吉社区` : "文章阅读 · Argi 阿吉社区";
      return;
    }
    if (path === "/" || path === "") {
      document.title = "Argi · 阿吉社区";
      return;
    }
    if (path === "/search") {
      document.title = "站内搜索 · Argi 阿吉社区";
      return;
    }
    if (path.startsWith("/profile")) {
      document.title = "个人中心 · Argi 阿吉社区";
      return;
    }
    if (config?.item?.title) {
      document.title = `${config.item.title} · Argi 阿吉社区`;
      return;
    }
    if (config?.eyebrow || config?.title) {
      document.title = `${config.eyebrow || config.title} · Argi 阿吉社区`;
      return;
    }
    document.title = "Argi · 阿吉社区";
  }, [path, config, cms]);

  const shell = (children: React.ReactNode, m?: V2Module) => {
    const content = (
      <div key={path} className="way-page-in">
        <Suspense fallback={<div style={{ padding: "80px 0", textAlign: "center", fontSize: 13, color: "var(--w-txt-2)" }}>正在加载页面...</div>}>
          {children}
        </Suspense>
      </div>
    );
    const overlays = (
      <>
        <CommunityI18nBridge />
        {assistantOpen && (
          <Suspense fallback={null}>
            <AssistantDrawer
              open={assistantOpen}
              onClose={() => setAssistantOpen(false)}
              currentPath={path}
              module={m}
              onNavigate={navigate}
              auth={auth}
              onOpenLogin={openLogin}
              onAuthExpired={() => setAuth(EMPTY_AUTH)}
            />
          </Suspense>
        )}
        <AuthModal
          open={authModalOpen}
          hint={authModalHint}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleLoginSuccess}
        />
      </>
    );
    return (
      <WayShell
        currentPath={path}
        module={m}
        onNavigate={navigate}
        auth={auth}
        onOpenLogin={openLogin}
        onLogout={handleLogout}
        onOpenAssistant={() => setAssistantOpen(true)}
        overlays={overlays}
      >
        {content}
      </WayShell>
    );
  };

  if (path === "/" || path === "") {
    return shell(<WayHome onNavigate={navigate} community={mergedCommunity} cms={cms} />, "community");
  }
  const cmsArticleMatch = path.match(/^\/article\/([^/]+)$/);
  if (cmsArticleMatch) {
    const aid = decodeURIComponent(cmsArticleMatch[1]);
    const itemMod = (cms.byId.get(aid)?.module as V2Module | undefined) ?? "community";
    return shell(<WayCmsArticle id={aid} onNavigate={navigate} cms={cms} />, itemMod);
  }
  if (path === "/search") {
    return shell(<WaySearchPage key={search} onNavigate={navigate} cms={cms} />);
  }
  if (path.startsWith("/profile")) {
    return shell(
      <WayProfile
        onNavigate={navigate}
        currentPath={path}
        auth={auth}
        onOpenLogin={openLogin}
        onLogout={handleLogout}
        onProfileUpdated={refreshAuth}
        cms={cms}
      />,
      "profile",
    );
  }
  if (path === "/ops") {
    return shell(opsOpen ? <OpsBoard onNavigate={navigate} /> : <OpsGate />, "community");
  }
  const dailyEntry = path.match(/^\/community\/daily\/entry\/(.+)$/);
  if (dailyEntry) {
    return shell(<DailyEntryPage id={decodeURIComponent(dailyEntry[1])} onNavigate={navigate} cms={cms} />, "community");
  }
  const dailyPast = path.match(/^\/community\/daily\/issue\/(\d+)$/);
  if (dailyPast) {
    return shell(<DailyPastIssuePage no={Number(dailyPast[1])} onNavigate={navigate} />, "community");
  }
  if (path === "/community/daily/past") {
    return shell(<DailyPastPage onNavigate={navigate} />, "community");
  }
  if (path === "/community/messages" || path === "/messages") {
    return shell(<MessagesPage onNavigate={navigate} circles={POOL.community} />, "community");
  }
  if (path === "/community/circles/guide") {
    return shell(<CircleGuide onNavigate={navigate} />, "community");
  }
  const circleJoin = path.match(/^\/community\/circles\/([^/]+)\/join$/);
  if (circleJoin) {
    return shell(
      <CircleJoinPage slug={circleJoin[1]} onNavigate={navigate} isLoggedIn={auth.authenticated} onLogin={openLogin} />,
      "community",
    );
  }
  if (path === "/community/events/studio") {
    return shell(<EventStudio onNavigate={navigate} />, "community");
  }
  if (path === "/community/knowledge/studio") {
    return shell(<KnowledgeStudio onNavigate={navigate} items={POOL.community} />, "community");
  }
  if (path.startsWith("/creation/guides") || path.startsWith("/creation/posters")) {
    const from = new URLSearchParams(window.location.search).get("from") || undefined;
    return shell(<GuideStudio onNavigate={navigate} initialFrom={from} />, "creation");
  }

  let body: React.ReactNode;
  if (!config || (config.kind === "detail" && !config.item)) {
    body = <NotFound onNavigate={navigate} />;
  } else if (config.kind === "landing") {
    body = <WayLanding config={config} onNavigate={navigate} />;
  } else if (config.kind === "detail" && /^\/community\/circles\/[^/]+$/.test(path)) {
    body = (
      <CircleDetail
        config={config}
        onNavigate={navigate}
        allItems={mergedCommunity}
        isLoggedIn={auth.authenticated}
        onLogin={openLogin}
      />
    );
  } else if (config.kind === "detail" && /^\/community\/co-creation\/.+/.test(path)) {
    body = <CoCreationDetail config={config} onNavigate={navigate} allItems={mergedCommunity} />;
  } else if (config.kind === "detail" && /^\/learning\/competitions\/[^/]+$/.test(path)) {
    body = <ContestDetail config={config} onNavigate={navigate} allItems={POOL.learning} />;
  } else if (config.kind === "detail") {
    const cmsRecord = cms.bySourceRoute.get(config.route);
    body = (
      <WayDetail
        config={config}
        onNavigate={navigate}
        isLoggedIn={auth.authenticated}
        onLogin={() => openLogin("登录后即可收藏内容、提交报名并同步至个人中心。")}
        cmsEdited={Boolean(cmsRecord?.cms_edited)}
        allItems={
          config.module === "capabilities"
            ? CAPABILITY_CROSS_POOL
            : config.module === "hardware"
              ? HARDWARE_CROSS_POOL
              : POOL[config.module]
        }
      />
    );
  } else if (config.kind === "form") {
    body = <WayForm key={auth.subject} config={config} onNavigate={navigate} isLoggedIn={auth.authenticated} onLogin={openLogin} />;
  } else if (config.kind === "dashboard" && config.route.startsWith("/profile")) {
    body = (
      <WayProfile
        onNavigate={navigate}
        currentPath={path}
        auth={auth}
        onOpenLogin={openLogin}
        onLogout={handleLogout}
        onProfileUpdated={refreshAuth}
      />
    );
  } else {
    body = <WayList config={config} onNavigate={navigate} />;
  }

  return shell(body, config?.module ?? module);
}

export { normalize };
