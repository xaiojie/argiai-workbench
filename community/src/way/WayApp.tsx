import React from "react";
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
import { WayDetail } from "./WayDetail";
import { WayForm } from "./WayForm";
import { WayProfile } from "./WayProfile";
import { OpsBoard, OpsGate } from "./Ops";
import { CircleJoinPage } from "./CircleJoin";
import { CircleDetail } from "./CircleDetail";
import { CoCreationDetail } from "./CoCreationDetail";
import { ContestDetail } from "./ContestDetail";
import { CircleGuide } from "./CircleGuide";
import { MessagesPage } from "./Messages";
import { GuideStudio } from "./GuideStudio";
import { EventStudio } from "./EventStudio";
import { KnowledgeStudio } from "./KnowledgeStudio";
import { WaySearchPage } from "./WaySearch";
import { DailyEntryPage, DailyPastIssuePage, DailyPastPage } from "./Daily";
import { normalize } from "./wayLang";
import { consumeOpsUnlockFromUrl, isOpsUnlocked } from "./wayOpsGate";
import { installConsoleApi, trackPage } from "./wayAnalytics";
import { recordVisit } from "../data/navTrail";
import { AuthModal } from "./AuthModal";
import { AssistantDrawer } from "./AssistantDrawer";
import {
  checkBackendAuth,
  EMPTY_AUTH,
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
  const [auth, setAuth] = React.useState<AuthState>(EMPTY_AUTH);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);
  const [authModalHint, setAuthModalHint] = React.useState<string | undefined>(undefined);
  const [assistantOpen, setAssistantOpen] = React.useState(false);
  const [opsOpen, setOpsOpen] = React.useState(() => isOpsUnlocked());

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
  }, [refreshAuth]);

  React.useEffect(() => {
    const onPop = () => setPath(canonical(stripBase(window.location.pathname)));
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
  const config = resolveV2Page(path);

  const shell = (children: React.ReactNode, m?: V2Module) => {
    const content = <div key={path} className="way-page-in">{children}</div>;
    const overlays = (
      <>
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
    return shell(<WayHome onNavigate={navigate} community={POOL.community} />, "community");
  }
  if (path === "/search") {
    return shell(<WaySearchPage onNavigate={navigate} />);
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
      />,
      "profile",
    );
  }
  if (path === "/ops") {
    return shell(opsOpen ? <OpsBoard onNavigate={navigate} /> : <OpsGate />, "community");
  }
  const dailyEntry = path.match(/^\/community\/daily\/entry\/(.+)$/);
  if (dailyEntry) {
    return shell(<DailyEntryPage id={decodeURIComponent(dailyEntry[1])} onNavigate={navigate} />, "community");
  }
  const dailyPast = path.match(/^\/community\/daily\/issue\/(\d+)$/);
  if (dailyPast) {
    return shell(<DailyPastIssuePage no={Number(dailyPast[1])} onNavigate={navigate} />, "community");
  }
  if (path === "/community/daily/past") {
    return shell(<DailyPastPage onNavigate={navigate} />, "community");
  }
  if (path === "/community/messages") {
    return shell(<MessagesPage onNavigate={navigate} circles={POOL.community} />, "community");
  }
  if (path === "/community/circles/guide") {
    return shell(<CircleGuide onNavigate={navigate} />, "community");
  }
  const circleJoin = path.match(/^\/community\/circles\/([^/]+)\/join$/);
  if (circleJoin) {
    return shell(<CircleJoinPage slug={circleJoin[1]} onNavigate={navigate} />, "community");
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
  if (!config) {
    body = <NotFound onNavigate={navigate} />;
  } else if (config.kind === "landing") {
    body = <WayLanding config={config} onNavigate={navigate} />;
  } else if (config.kind === "detail" && /^\/community\/circles\/[^/]+$/.test(path)) {
    body = <CircleDetail config={config} onNavigate={navigate} allItems={POOL.community} />;
  } else if (config.kind === "detail" && /^\/community\/co-creation\/.+/.test(path)) {
    body = <CoCreationDetail config={config} onNavigate={navigate} allItems={POOL.community} />;
  } else if (config.kind === "detail" && /^\/learning\/competitions\/[^/]+$/.test(path)) {
    body = <ContestDetail config={config} onNavigate={navigate} allItems={POOL.learning} />;
  } else if (config.kind === "detail") {
    body = (
      <WayDetail
        config={config}
        onNavigate={navigate}
        isLoggedIn={auth.authenticated}
        onLogin={() => openLogin("登录后即可收藏内容、提交报名并同步至个人中心。")}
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
    body = <WayForm config={config} onNavigate={navigate} isLoggedIn={auth.authenticated} />;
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
