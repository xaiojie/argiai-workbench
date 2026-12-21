import { V2_PAGE_CONFIGS, type V2CatalogItem } from "../data/v2PageCatalog";

/**
 * way 皮肤的图片层：
 * 每种对象类型对应一张本地图库图（public/img/*.jpg），
 * 卡片、封面、详情页大图统一从这里取，保证全站视觉一致。
 */

export type ImgKey =
  | "course"
  | "bootcamp"
  | "colearn"
  | "institution"
  | "tool"
  | "workflow"
  | "dataset"
  | "work"
  | "hardware"
  | "contest"
  | "event"
  | "circle"
  | "space"
  | "daily"
  | "opportunity";

const BY_TYPE: [RegExp, ImgKey][] = [
  [/评测|测评|口碑/, "hardware"],
  [/训练营/, "bootcamp"],
  [/共学/, "colearn"],
  [/竞赛|比赛|大赛|月赛/, "contest"],
  [/圈子|主题圈|地域圈|学习圈|社群|小组/, "circle"],
  [/课程|学习资源|学习/, "course"],
  [/机构|厂商|院校|生态/, "institution"],
  [/讲师|导师|嘉宾/, "course"],
  [/工具|插件|智能体/, "tool"],
  [/工作流|流程/, "workflow"],
  [/方案/, "workflow"],
  [/数据|语料/, "dataset"],
  [/接龙|征集|共创|需求|招募|机会|项目|实习|志愿/, "opportunity"],
  [/作品|影评|作业|短剧|剧本|素材|IP|团队|世界观|资料/, "work"],
  [/产品|硬件|设备|开发板|机器人|算力|套件/, "hardware"],
  [/活动|沙龙|直播|坐堂/, "event"],
  [/空间|OPC|基地/i, "space"],
  [/观察|日报|文章|教程|专栏|知识|报告|案例|分享/, "daily"],
];

const BY_MODULE: Record<string, ImgKey> = {
  "/learning": "course",
  "/capabilities": "tool",
  "/creation": "work",
  "/hardware": "hardware",
  "/community": "event",
  "/profile": "work",
};

const img = (k: ImgKey) => `/img/${k}.jpg`;

/**
 * 类型图池：本类图 + 借用图。
 * 池展开时本类图占 3 位（头/中/尾），保证"大多数卡片配本类图"的亲和性，
 * 借用图填补剩余位置避免同屏重复；贪心分配时按池位置计数。
 */
const BORROW: Record<ImgKey, ImgKey[]> = {
  course: ["colearn", "bootcamp", "daily", "work"],
  bootcamp: ["contest", "course", "event", "workflow"],
  colearn: ["circle", "course", "event", "space"],
  institution: ["course", "bootcamp", "opportunity", "space"],
  tool: ["workflow", "dataset", "daily", "work"],
  workflow: ["tool", "dataset", "work", "daily"],
  dataset: ["tool", "workflow", "work", "daily"],
  work: ["daily", "tool", "workflow", "course"],
  hardware: ["work", "dataset", "tool", "workflow"],
  contest: ["event", "bootcamp", "opportunity", "space"],
  event: ["bootcamp", "contest", "circle", "space"],
  circle: ["colearn", "space", "event", "daily"],
  space: ["event", "circle", "opportunity", "institution"],
  daily: ["work", "tool", "workflow", "course"],
  opportunity: ["institution", "event", "space", "work"],
};

function poolOf(key: ImgKey): ImgKey[] {
  const b = BORROW[key] ?? [];
  return [key, b[0], key, b[1], b[2], key, b[3] ?? b[0]];
}

function resolveKey(item: V2CatalogItem): ImgKey {
  const t = item.type || "";
  for (const [re, k] of BY_TYPE) {
    if (re.test(t)) return k;
  }
  const mod = Object.keys(BY_MODULE).find((m) => item.route?.startsWith(m));
  return mod ? BY_MODULE[mod] : "course";
}

function idHash(item: V2CatalogItem): number {
  return [...(item.id || item.title)].reduce((s, c) => s + c.charCodeAt(0), 0);
}

/* ---------------- 全站预分配 ----------------
 * 条目是静态数据：模块加载时按目录出现顺序，为每条贪心分配封面图——
 * 在本类图池里从 id 散列位开始，取当前「使用次数最少」的一张，
 * 于是同屏同类型卡片互不撞图（池不够长时才均匀复用），且分配结果稳定可预期。
 */
const ASSIGN = new Map<string, string>();
(() => {
  /* 组内计数：同一类型的条目在各自图池里尽量摊匀，池不够长时才均匀复用 */
  const usedByGroup = new Map<ImgKey, Map<ImgKey, number>>();
  const pick = (key: ImgKey, seed: number): ImgKey => {
    const pool = poolOf(key);
    const used = usedByGroup.get(key) ?? new Map<ImgKey, number>();
    usedByGroup.set(key, used);
    let best = pool[seed % pool.length];
    let bestN = used.get(best) ?? 0;
    for (let d = 1; d < pool.length; d++) {
      const cand = pool[(seed + d) % pool.length];
      const n = used.get(cand) ?? 0;
      if (n < bestN) {
        best = cand;
        bestN = n;
        if (n === 0) break;
      }
    }
    used.set(best, bestN + 1);
    return best;
  };
  const feed = (items?: V2CatalogItem[]) => {
    for (const it of items ?? []) {
      if (!it?.id || ASSIGN.has(it.id)) continue;
      ASSIGN.set(it.id, img(pick(resolveKey(it), idHash(it))));
    }
  };
  for (const page of V2_PAGE_CONFIGS) {
    feed(page.items);
    if (page.item) feed([page.item]);
    for (const s of page.sections ?? []) feed(s.items);
  }
})();

/** 按条目取封面图：优先展示 CMS 上传/配置的自定义封面图，其次回退本地静态图池 */
export function imageOf(item: V2CatalogItem, _siblingIndex = 0): string {
  void _siblingIndex;
  const custom = (item.cover || "").trim();
  if (
    custom &&
    (custom.startsWith("/api/cms-media/") ||
      custom.startsWith("/img/") ||
      (!custom.includes("images.unsplash.com") && /^https?:\/\//i.test(custom)))
  ) {
    return custom;
  }
  return ASSIGN.get(item.id) ?? img(resolveKey(item));
}

/* ---------------- 模块色系 ----------------
 * 六个模块各占一个色相：学习=紫、能力=青蓝、创作=珊瑚、硬件=石墨橙、社区=青绿、个人=灰蓝。
 * 用于卡片封面的染色层、类型标签底色与图片加载失败的兜底渐变，
 * 让全站列表一眼能按颜色分辨模块，也让缺图时呈现"设计过的底色"而非破损。
 */
export type ModuleTint = "learning" | "capabilities" | "creation" | "hardware" | "community" | "profile";

export const TINT_BY_MODULE: Record<string, ModuleTint> = {
  learning: "learning",
  capabilities: "capabilities",
  creation: "creation",
  hardware: "hardware",
  community: "community",
  profile: "profile",
};

/** 类型词兜底：条目没有模块路由线索时（如首页精选混排）按类型判断色系 */
const TINT_BY_TYPE: [RegExp, ModuleTint][] = [
  [/作品|专栏|作者|接龙|IP|素材|团队|引导|月赛/, "creation"],
  [/课程|训练营|共学|机构|讲师|竞赛|比赛|大赛|学员/, "learning"],
  [/工具|插件|工作流|方案|数据|语料|智能体|评测|测评/, "capabilities"],
  [/硬件|设备|开发板|机器人|产品/, "hardware"],
  [/活动|圈子|空间|沙龙|日报|观察|夜话/, "community"],
  [/机会|招募|需求|投递|简历|档案/, "profile"],
];

export function tintOf(item: V2CatalogItem): ModuleTint {
  const route = item.route || "";
  for (const m of Object.keys(TINT_BY_MODULE)) {
    if (route.startsWith(`/${m}`)) return TINT_BY_MODULE[m];
  }
  const t = item.type || item.title || "";
  for (const [re, tint] of TINT_BY_TYPE) {
    if (re.test(t)) return tint;
  }
  return "learning";
}

/** 详情页 hero 用的：模板 → 色系 */
export const TINT_BY_TMPL: Record<string, ModuleTint> = {
  course: "learning",
  bootcamp: "learning",
  colearn: "learning",
  institution: "learning",
  person: "learning",
  tool: "capabilities",
  workflow: "capabilities",
  solution: "capabilities",
  dataset: "capabilities",
  work: "creation",
  article: "creation",
  product: "hardware",
  review: "hardware",
  event: "community",
  contest: "learning",
  circle: "community",
  space: "community",
  opportunity: "profile",
  generic: "community",
};

export function imgByKey(k: ImgKey): string {
  return img(k);
}

/** 详情页导语段的配图（与正文模板一一对应） */
export const TEMPLATE_IMG: Record<string, ImgKey> = {
  course: "course",
  bootcamp: "bootcamp",
  colearn: "colearn",
  institution: "institution",
  tool: "tool",
  workflow: "workflow",
  solution: "workflow",
  dataset: "dataset",
  work: "work",
  product: "hardware",
  review: "hardware",
  event: "event",
  contest: "contest",
  circle: "circle",
  space: "space",
  article: "daily",
  opportunity: "opportunity",
  generic: "daily",
};

/** 详情页顶部大图：该类型的主图 */
export function heroImage(tmpl: string): string {
  return img(TEMPLATE_IMG[tmpl] ?? "daily");
}

/** 详情页正文配图：图池里避开主图的另一张，避免同页重复 */
export function bodyImage(tmpl: string, item: V2CatalogItem): string {
  const key = TEMPLATE_IMG[tmpl] ?? "daily";
  const pool = poolOf(key);
  const base = pool.indexOf(key) >= 0 ? pool.indexOf(key) : 0;
  return img(pool[(base + 1 + (idHash(item) % (pool.length - 1))) % pool.length]);
}
