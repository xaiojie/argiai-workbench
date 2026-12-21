/* ============================================================
   P1-7 最小埋点：页面级 PV + 点击，全部写本机 localStorage，
   不发网络请求、不采集身份信息。演示态也能看到"哪些页面有人看"。
   导出：控制台执行 __wayAnalytics.export() 得到 JSON。
   ============================================================ */

const KEY = "way.analytics.v1";
const MAX_EVENTS = 600;

export type WayEvent = {
  /** page = 页面浏览，click = 关键点击 */
  k: "page" | "click";
  /** 路由或点击目标 */
  target: string;
  /** 毫秒时间戳 */
  t: number;
};

type Store = { events: WayEvent[] };

function read(): Store {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { events: [] };
    const parsed = JSON.parse(raw) as Store;
    return Array.isArray(parsed?.events) ? parsed : { events: [] };
  } catch {
    return { events: [] };
  }
}

function write(s: Store) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ events: s.events.slice(-MAX_EVENTS) }));
  } catch {
    /* 隐私模式写不进去时静默放弃：埋点失败不该影响页面 */
  }
}

function push(e: WayEvent) {
  const s = read();
  s.events.push(e);
  write(s);
}

/** 页面浏览 */
export function trackPage(route: string) {
  push({ k: "page", target: route, t: Date.now() });
}

/** 关键点击（只记目标名，不记用户输入） */
export function trackClick(target: string) {
  push({ k: "click", target, t: Date.now() });
}

/** 聚合快照：按目标计数 + 最近 50 条明细 */
export function snapshot() {
  const { events } = read();
  const count = (k: WayEvent["k"]) => {
    const m = new Map<string, number>();
    events.filter((e) => e.k === k).forEach((e) => m.set(e.target, (m.get(e.target) || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).map(([target, n]) => ({ target, n }));
  };
  return {
    total: events.length,
    pages: count("page"),
    clicks: count("click"),
    recent: events.slice(-50),
  };
}

export function clear() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/* 控制台入口：__wayAnalytics.export() */
export function installConsoleApi() {
  const w = window as unknown as { __wayAnalytics?: unknown };
  w.__wayAnalytics = { snapshot, export: () => JSON.stringify(snapshot(), null, 2), clear };
}
