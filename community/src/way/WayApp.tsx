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
import { JoyceShell } from "./JoyceShell";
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
import { checkBackendAuth, openWorkbench } from "./workbenchBridge";

// 跟随 vite base：主库为 /apps/argiai-v8/，本项目副本为 /
const BASE = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

const stripBase = (p: string) => {
  const out = p.replace(new RegExp(`^${BASE}(?=/|$)`), "");
  return out || "/";
};

/** 汇总每个模块的全部条目，供列表、相关推荐与首页使用 */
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

type LayoutMode = "flow" | "joyce";

/** 环境默认布局：5321（三栏版）= joyce，5322（阅览版）= flow */
const ENV_DEFAULT: LayoutMode =
  import.meta.env.VITE_DEFAULT_LAYOUT === "joyce" ? "joyce" : "flow";

function readLayout(): LayoutMode {
  try {
    const url = new URLSearchParams(window.location.search).get("layout");
    if (url === "joyce" || url === "flow") return url;
    const saved = window.localStorage.getItem("way-layout");
    if (saved === "joyce" || saved === "flow") return saved;
    return ENV_DEFAULT;
  } catch {
    return ENV_DEFAULT;
  }
}

function NotFound({ onNavigate }: { onNavigate: (p: string) => void }) {
  return (
    <div className="way-wrap">
      <div style={{ padding: "90px 0", textAlign: "center" }}>
        <h1 style={{ fontSize: 40, fontWeight: 900, letterSpacing: "-1px", margin: "0 0 10px" }}>
          这个页面还没做
        </h1>
        <p style={{ color: "var(--w-txt-2)", marginBottom: 22 }}>
          可能是链接过期，或者内容已经下架。回社区首页看看现在有什么。
        </p>
        <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate("/")}>
          回社区首页
        </button>
      </div>
    </div>
  );
}

/** 旧链接进入时把地址栏改写到新地址（别名常驻，后退键历史不受影响） */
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

/** v8.35：能力详情的跨模块关联池——能力 + 学习 + 社区 + 内容创作，
    供「相关课程、教程与圈子」按 crossIds 计算（没配不显示） */
const CAPABILITY_CROSS_POOL: V2CatalogItem[] = [
  ...POOL.capabilities,
  ...POOL.learning,
  ...POOL.community,
  ...POOL.creation,
];

/** v8.36：硬件详情的跨模块关联池——硬件 + 学习 + 社区，
    供产品/测评/二开/厂商按 crossIds 关联课程与产品圈子（没配不显示） */
const HARDWARE_CROSS_POOL: V2CatalogItem[] = [
  ...POOL.hardware,
  ...POOL.learning,
  ...POOL.community,
];

export default function WayApp() {
  const [path, setPath] = React.useState(() => canonical(stripBase(window.location.pathname)));
  const [layout, setLayout] = React.useState<LayoutMode>(readLayout);
  const [loggedIn, setLoggedIn] = React.useState(false);
  const [authSubject, setAuthSubject] = React.useState("");

  const [opsOpen, setOpsOpen] = React.useState(() => isOpsUnlocked());

  React.useEffect(() => {
    let active = true;
    checkBackendAuth().then((st) => {
      if (!active) return;
      setLoggedIn(st.authenticated);
      setAuthSubject(st.subject);
      try {
        if (st.authenticated) {
          window.localStorage.setItem("way-login", "1");
          window.localStorage.setItem("way-user", JSON.stringify({ name: st.subject || "owner", phone: "" }));
        } else {
          window.localStorage.removeItem("way-login");
        }
      } catch {
        /* ignore */
      }
    });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const onPop = () => setPath(canonical(stripBase(window.location.pathname)));
    window.addEventListener("popstate", onPop);
    /* P1-7：把 __wayAnalytics.export() 挂到控制台，供运营取 PV/点击 */
    installConsoleApi();
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  React.useEffect(() => {
    window.scrollTo({ top: 0 });
    /* P1-7：页面级 PV，只写本机 localStorage */
    trackPage(path);
    /* 运营门禁：?ops=1 解锁本机查看权限（钥匙不留在地址栏） */
    setOpsOpen(consumeOpsUnlockFromUrl());
    /* 记录访问轨迹：圈子详情的「返回」按进入来源走（首页 / 列表） */
    recordVisit(path);
  }, [path]);

  const navigate = React.useCallback((next: string) => {
    const url = next.startsWith("http") ? next : `${BASE}${next}`;
    if (next.startsWith("http")) {
      window.open(next, "_blank", "noreferrer");
      return;
    }
    window.history.pushState({ way: true }, "", url);
    /* 只把路径放进状态：查询串留给页面读 location.search，
       否则带 ?q= 的地址会被当成不存在的页面（v8.12 修复） */
    setPath(next.split("?")[0] || "/");
  }, []);

  const switchLayout = React.useCallback((next: LayoutMode) => {
    try {
      window.localStorage.setItem("way-layout", next);
    } catch {
      /* ignore */
    }
    setLayout(next);
  }, []);

  const login = () => {
    openWorkbench({ next: `${path}${window.location.search || ""}` });
  };

  const handleAuthExpired = React.useCallback(() => {
    setLoggedIn(false);
    setAuthSubject("");
    try {
      window.localStorage.removeItem("way-login");
    } catch {
      /* ignore */
    }
  }, []);

  const module = moduleOf(path);
  const config = resolveV2Page(path);

  /** 按当前布局模式包一层外壳；内容按路径做轻过渡 */
  const shell = (children: React.ReactNode, m?: V2Module) => {
    const content = <div key={path} className="way-page-in">{children}</div>;
    return layout === "joyce" ? (
      <JoyceShell
        currentPath={path}
        module={m}
        onNavigate={navigate}
        isLoggedIn={loggedIn}
        authSubject={authSubject}
        onLogin={login}
        onAuthExpired={handleAuthExpired}
        onSwitchLayout={() => switchLayout("flow")}
      >
        {content}
      </JoyceShell>
    ) : (
      <WayShell
        currentPath={path}
        module={m}
        onNavigate={navigate}
        isLoggedIn={loggedIn}
        authSubject={authSubject}
        onLogin={login}
        onSwitchLayout={() => switchLayout("joyce")}
      >
        {content}
      </WayShell>
    );
  };

  /* ---------- 首页 = 阿吉社区（不再有独立营销首页） ---------- */
  if (path === "/" || path === "") {
    return shell(
      <WayHome onNavigate={navigate} community={POOL.community} />,
      "community",
    );
  }

  /* ---------- 全站搜索（v8.18：修复 G01——顶栏搜索此前只查课程） ---------- */
  if (path === "/search") {
    return shell(<WaySearchPage onNavigate={navigate} />);
  }

  /* ---------- 个人中心 ---------- */
  if (path.startsWith("/profile")) {
    return shell(
      <WayProfile
        onNavigate={navigate}
        favorites={POOL.creation}
        currentPath={path}
        isLoggedIn={loggedIn}
      />,
      "profile",
    );
  }

  /* ---------- 运营看板（Argi 运营中枢）：仅管理者可见 ---------- */
  if (path === "/ops") {
    return shell(opsOpen ? <OpsBoard onNavigate={navigate} /> : <OpsGate />, "community");
  }

  /* ---------- 阿吉观察（v8.19）：主页不再拦截，/community/daily 走标准列表页，
     与圈子同形态（hero + 模块切换 + 搜索 + 标签筛选 + 卡片），点进来随时能切回其他版块 ---------- */
  /* ---------- 阿吉观察：单篇文章页（放在别名改写之后、栏目匹配位置已删除） ---------- */
  const dailyEntry = path.match(/^\/community\/daily\/entry\/(.+)$/);
  if (dailyEntry) {
    return shell(
      <DailyEntryPage id={decodeURIComponent(dailyEntry[1])} onNavigate={navigate} />,
      "community",
    );
  }
  /* v8.19：栏目聚合页（today/learning/creation/community）已撤——
     前期不做三级菜单，栏目降级为主页上的标签筛选；旧地址由别名表并入 /community/daily */
  /* ---------- 阿吉观察：往期单期（每期独立地址，只保留近半年） ---------- */
  const dailyPast = path.match(/^\/community\/daily\/issue\/(\d+)$/);
  if (dailyPast) {
    return shell(<DailyPastIssuePage no={Number(dailyPast[1])} onNavigate={navigate} />, "community");
  }

  /* ---------- 阿吉观察：往期归档（v8.32），查看历史内容的入口 ---------- */
  if (path === "/community/daily/past") {
    return shell(<DailyPastPage onNavigate={navigate} />, "community");
  }

  /* ---------- 消息（圈子群与主理人私信） ---------- */
  if (path === "/community/messages") {
    return shell(<MessagesPage onNavigate={navigate} circles={POOL.community} />, "community");
  }

  /* ---------- 圈子说明：平台通用规则只在这里讲一次 ---------- */
  if (path === "/community/circles/guide") {
    return shell(<CircleGuide onNavigate={navigate} />, "community");
  }

  /* ---------- 圈子：独立加入页（v8.17，费用与审核条件在这里讲清） ---------- */
  const circleJoin = path.match(/^\/community\/circles\/([^/]+)\/join$/);
  if (circleJoin) {
    return shell(<CircleJoinPage slug={circleJoin[1]} onNavigate={navigate} />, "community");
  }

  /* ---------- 活动后台（原型）：组织者创建活动、选版式、设回放 ---------- */
  if (path === "/community/events/studio") {
    return shell(<EventStudio onNavigate={navigate} />, "community");
  }

  /* ---------- 知识内容编辑（原型）：作者/运营改标题、作者与正文，插图或视频 ---------- */
  if (path === "/community/knowledge/studio") {
    return shell(<KnowledgeStudio onNavigate={navigate} items={POOL.community} />, "community");
  }

  /* ---------- 引导页工坊（做门面 → 提交 → 上线信息流） ---------- */
  if (path.startsWith("/creation/guides") || path.startsWith("/creation/posters")) {
    const from =
      new URLSearchParams(window.location.search).get("from") || undefined;
    return shell(<GuideStudio onNavigate={navigate} initialFrom={from} />, "creation");
  }

  /* ---------- 其余页面按 kind 渲染 ---------- */
  let body: React.ReactNode;
  if (!config) {
    body = <NotFound onNavigate={navigate} />;
  } else if (config.kind === "landing") {
    body = <WayLanding config={config} onNavigate={navigate} />;
  } else if (config.kind === "detail" && /^\/community\/circles\/[^/]+$/.test(path)) {
    /* 圈子走独立模板：介绍 / 加入 / 精华 / 圈子群，与通用详情页分开 */
    body = <CircleDetail config={config} onNavigate={navigate} allItems={POOL.community} />;
  } else if (config.kind === "detail" && /^\/community\/co-creation\/.+/.test(path)) {
    /* 共创走独立模板（v8.33）：发起人海报为主体 + 申请加入/收藏/联系发起人 + 相关共创 */
    body = <CoCreationDetail config={config} onNavigate={navigate} allItems={POOL.community} />;
  } else if (config.kind === "detail" && /^\/learning\/competitions\/[^/]+$/.test(path)) {
    /* 比赛走独立模板（v8.34）：主办方海报为主体 + 报名/资料紧凑呈现 */
    body = <ContestDetail config={config} onNavigate={navigate} allItems={POOL.learning} />;
  } else if (config.kind === "detail") {
    body = (
      <WayDetail
        config={config}
        onNavigate={navigate}
        isLoggedIn={loggedIn}
        onLogin={login}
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
    body = <WayForm config={config} onNavigate={navigate} isLoggedIn={loggedIn} />;
  } else if (config.kind === "dashboard" && config.route.startsWith("/profile")) {
    /* 只有个人中心才走个人中心；「我的工具」「对比」「获奖名单」这类
       仪表盘型页面此前一律被渲染成个人中心，与菜单文字完全无关（v8.12 修复） */
    body = <WayProfile onNavigate={navigate} favorites={POOL.creation} />;
  } else {
    body = <WayList config={config} onNavigate={navigate} />;
  }

  return shell(body, config?.module ?? module);
}

export { normalize };
