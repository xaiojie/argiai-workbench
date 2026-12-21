import { V2_PAGE_CONFIGS } from "./v2PageCatalog";

/* ============================================================
   引导页工坊数据层（v8.3）
   内容引导页 = 内容在信息流里的"门面"，决定用户是否点进来。
   - 平台提供简洁模板（大图 / 钩子 / 热点），AI 协助起草
   - 封面：上传 / AI 由素材生成 / 来源页带入 / 图库
   - 正文不在这里：正文走平台审核（质量与风险），这里只管门面
   - 用户端只见"提交 → 平台确认 → 上线"；发布、推荐、下线在运营端
   原型阶段持久化在 localStorage，接口接入后换服务端即可
   ============================================================ */

export type GuideTemplate = "photo" | "hook" | "hot";
export type GuideTone = "argi" | "night" | "cream" | "matcha";
export type GuideRole = "ops" | "creator";
export type GuideStatus = "draft" | "pending" | "live" | "rejected";

export interface GuideDoc {
  id: string;
  /** 钩子标题：信息流里最先被看到的一行 */
  title: string;
  /** 一句话：补足"这是什么" */
  hook: string;
  /** 兴趣点：最多 3 个，放大内容本质 */
  highlights: string[];
  sourceRoute: string;
  cover: string;
  coverKind: "source" | "upload" | "ai" | "library";
  template: GuideTemplate;
  tone: GuideTone;
  author: string;
  role: GuideRole;
  status: GuideStatus;
  reviewNote?: string;
  /** 运营推荐位：信息流置顶 */
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const GUIDE_TEMPLATES: { id: GuideTemplate; name: string; desc: string }[] = [
  { id: "photo", name: "大图卡", desc: "图为主，标题压图 · 作品、影像、现场" },
  { id: "hook", name: "钩子卡", desc: "大字标题 + 一句话 · 观点、笔记、教程" },
  { id: "hot", name: "热点卡", desc: "热点条 + 兴趣点 · 活动、名额、限时" },
];

export const GUIDE_TONES: { id: GuideTone; name: string; vars: Record<string, string> }[] = [
  {
    id: "argi",
    name: "阿吉紫",
    vars: { "--g-bg": "#f4f0ff", "--g-ink": "#241a4d", "--g-accent": "#6d28d9", "--g-soft": "#ece5fd" },
  },
  {
    id: "night",
    name: "夜航",
    vars: { "--g-bg": "#141322", "--g-ink": "#f2f0fa", "--g-accent": "#a78bfa", "--g-soft": "#252338" },
  },
  {
    id: "cream",
    name: "暖米",
    vars: { "--g-bg": "#faf5ec", "--g-ink": "#3d2f1e", "--g-accent": "#b45309", "--g-soft": "#f0e6d4" },
  },
  {
    id: "matcha",
    name: "抹茶",
    vars: { "--g-bg": "#f1f6f0", "--g-ink": "#1f3a2c", "--g-accent": "#0f766e", "--g-soft": "#dfeee2" },
  },
];

export const GUIDE_LIB_COVERS = [
  "https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=900&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1485846234645-a62644f84728?w=900&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=900&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=900&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=900&h=1100&fit=crop",
];

/** 从全站目录里找来源条目，用于「从内容页一键生成」自动带入 */
export function sourceItemOf(route: string):
  | { title: string; summary: string; cover: string; type: string }
  | null {
  if (!route || !route.startsWith("/")) return null;
  for (const page of V2_PAGE_CONFIGS) {
    const items = [...(page.items ?? []), ...(page.item ? [page.item] : [])];
    for (const s of page.sections ?? []) items.push(...(s.items ?? []));
    for (const it of items) {
      if (it && it.route === route) {
        return { title: it.title, summary: it.summary, cover: it.cover, type: it.type };
      }
    }
  }
  return null;
}

/* ---------------- AI 起草（原型：本地确定性生成，接口接入后换模型） ---------------- */

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

function short(t: string, max = 12): string {
  const s = t.replace(/[《》""''「」：:，。！!？?\s]+/g, "").trim();
  return s.length > max ? s.slice(0, max) : s || t;
}

const TITLE_PATTERNS: ((t: string) => string)[] = [
  (t) => t,
  (t) => `${short(t)}，从这开始`,
  (t) => `一次讲清${short(t)}`,
  (t) => `${short(t)}上手手记`,
  (t) => `这份${short(t)}笔记，收好`,
  (t) => `${short(t)}：少走弯路版`,
  (t) => `大家都在聊的${short(t)}`,
];

const HOOK_PATTERNS: ((s: string) => string)[] = [
  (s) => s,
  (s) => `${s}，看完就能动手`,
  (s) => `一篇讲清：${s}`,
  (s) => `${s}｜附完整参与路径`,
  (s) => `${s}，值得一个晚上`,
  (s) => `把${s}摊开说`,
];

const FALLBACK_TAGS = ["实操可跟", "新手上手", "进阶向", "资源打包", "免费参与", "名额有限", "线上可看", "线下可玩"];

/** 从摘要里挑兴趣点：优先用原文短语，不够再从常用词补 */
function pickHighlights(summary: string, type: string, seed: number): string[] {
  const out: string[] = [];
  const parts = (summary || "")
    .split(/[，。；、：:（()）\s·]+/)
    .map((s) => s.replace(/^[了是的与和及]+|[了吗呢吧]+$/g, "").trim())
    .filter((s) => s.length >= 2 && s.length <= 10);
  for (const p of parts) {
    if (out.length >= 2) break;
    if (!out.includes(p)) out.push(p);
  }
  if (type && out.length < 3) out.unshift(type);
  let h = seed;
  for (const t of FALLBACK_TAGS) {
    if (out.length >= 3) break;
    h = (h * 31 + 7) >>> 0;
    const t2 = t;
    if (!out.includes(t2)) out.push(t2);
  }
  return out.slice(0, 3);
}

/** AI 起草一版引导页文案：variant 递增可换一版 */
export function aiDraft(
  from: { title: string; summary?: string; type?: string },
  variant: number,
): { title: string; hook: string; highlights: string[]; tone: GuideTone; template: GuideTemplate } {
  const seed = hash(from.title || "argi") + variant * 7919;
  const t = TITLE_PATTERNS[seed % TITLE_PATTERNS.length](from.title || "这个内容");
  const base = (from.summary || "").split(/[。；\n]/)[0] || from.title || "";
  const s0 = base.length > 26 ? base.slice(0, 26) : base;
  const hook = HOOK_PATTERNS[(seed >> 3) % HOOK_PATTERNS.length](s0);
  const tones: GuideTone[] = ["argi", "night", "cream", "matcha"];
  return {
    title: t,
    hook,
    highlights: pickHighlights(from.summary || "", from.type || "", seed),
    tone: tones[(seed >> 5) % tones.length],
    template: "hook",
  };
}

/** AI 生成封面（原型：程序化生成一张几何渐变图，接口接入后换图像模型） */
export function aiCover(seedStr: string, tone: GuideTone): string {
  const h = hash(seedStr + tone);
  const palettes: Record<GuideTone, [string, string, string]> = {
    argi: ["#6d28d9", "#a78bfa", "#f4f0ff"],
    night: ["#1e1b3a", "#7c6cf0", "#141322"],
    cream: ["#b45309", "#f2c078", "#faf5ec"],
    matcha: ["#0f766e", "#7cc5ae", "#f1f6f0"],
  };
  const [a, b, c] = palettes[tone];
  const r1 = 90 + (h % 130);
  const cx1 = 40 + (h % 240);
  const cy1 = 40 + ((h >> 4) % 400);
  const cx2 = 40 + ((h >> 8) % 240);
  const cy2 = 40 + ((h >> 12) % 400);
  const rot = h % 90;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>
</linearGradient></defs>
<rect width="800" height="1000" fill="${c}"/>
<rect width="800" height="1000" fill="url(#g)" opacity="0.85"/>
<circle cx="${cx1 + 200}" cy="${cy1 + 150}" r="${r1 + 120}" fill="${b}" opacity="0.35"/>
<circle cx="${cx2 + 150}" cy="${cy2 + 200}" r="${r1}" fill="${a}" opacity="0.5"/>
<g transform="rotate(${rot} 400 500)" opacity="0.25">
${Array.from({ length: 6 }, (_, i) => `<rect x="${60 + i * 120}" y="80" width="34" height="840" rx="17" fill="${c}"/>`).join("")}
</g>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ---------------- 存储 ---------------- */

const KEY = "argi-guides-v1";
const EVT = "argi-guides-changed";

export const uid = () => `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

function seed(): GuideDoc[] {
  const now = "2026-11-02";
  return [
    {
      id: "g_seed_1",
      title: "机器人社团的第七次招新",
      hook: "全本 6000 字 · 六场戏 · 开放非商业排演",
      highlights: ["剧本全本", "校园题材", "可排演"],
      sourceRoute: "/creation/works/seventh-recruit",
      cover: GUIDE_LIB_COVERS[1],
      coverKind: "source",
      template: "photo",
      tone: "night",
      author: "林言",
      role: "creator",
      status: "live",
      featured: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "g_seed_2",
      title: "AI 产品夜 · 第 12 期",
      hook: "三个正在做的产品，各讲 20 分钟",
      highlights: ["11·14 深圳", "60 人小场", "不录播"],
      sourceRoute: "/community/events/product-night",
      cover: GUIDE_LIB_COVERS[2],
      coverKind: "library",
      template: "hot",
      tone: "argi",
      author: "阿吉社区",
      role: "ops",
      status: "live",
      featured: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "g_seed_3",
      title: "具身智能体验开放日",
      hook: "机械臂、桌面机器人、传感器套件，现场分批体验",
      highlights: ["免费", "半天", "学生友好"],
      sourceRoute: "/community/events/hardware-open-day",
      cover: GUIDE_LIB_COVERS[0],
      coverKind: "library",
      template: "photo",
      tone: "matcha",
      author: "阿吉社区",
      role: "ops",
      status: "live",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "g_seed_4",
      title: "先写清楚人物要什么",
      hook: "再谈工具——来自《故事优先》那晚的讨论",
      highlights: ["AI 影像", "漫剧", "方法论"],
      sourceRoute: "/community/circles/ai-film/posts/story-first",
      cover: aiCover("story-first", "cream"),
      coverKind: "ai",
      template: "hook",
      tone: "cream",
      author: "许澄",
      role: "creator",
      status: "live",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "g_seed_5",
      title: "夜班公交，一部短片的诞生",
      hook: "从分镜到配乐，前后期全记录",
      highlights: ["幕后", "分镜", "配乐"],
      sourceRoute: "/creation/works/night-bus",
      cover: aiCover("night-bus", "argi"),
      coverKind: "ai",
      template: "photo",
      tone: "argi",
      author: "陈序",
      role: "creator",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "g_seed_6",
      title: "限时扫码免费领课",
      hook: "十万人的 AI 大课",
      highlights: ["扫码进群", "领资料包"],
      sourceRoute: "",
      cover: GUIDE_LIB_COVERS[5],
      coverKind: "library",
      template: "hook",
      tone: "argi",
      author: "外部合作方",
      role: "creator",
      status: "rejected",
      reviewNote: "标题与利益点属于导流营销，不符合引导页内容要求；如为官方合作课，请以课程本身内容为主体重新起草。",
      createdAt: "2026-11-01",
      updatedAt: "2026-11-01",
    },
  ];
}

export function loadGuides(): GuideDoc[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      const s = seed();
      window.localStorage.setItem(KEY, JSON.stringify(s));
      return s;
    }
    return JSON.parse(raw) as GuideDoc[];
  } catch {
    return seed();
  }
}

export function saveGuides(docs: GuideDoc[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(docs));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVT));
}

export function upsertGuide(doc: GuideDoc) {
  const docs = loadGuides();
  const i = docs.findIndex((d) => d.id === doc.id);
  doc.updatedAt = new Date().toISOString().slice(0, 10);
  if (i >= 0) docs[i] = doc;
  else docs.unshift(doc);
  saveGuides(docs);
}

export function reviewGuide(id: string, pass: boolean, note?: string) {
  const docs = loadGuides();
  const d = docs.find((x) => x.id === id);
  if (!d) return;
  d.status = pass ? "live" : "rejected";
  d.reviewNote = pass ? undefined : note || "未通过，请调整后重新提交。";
  d.updatedAt = new Date().toISOString().slice(0, 10);
  saveGuides(docs);
}

/** 运营端发布动作：发布 / 下线 / 推荐位 */
export function setGuideStatus(id: string, status: GuideStatus) {
  const docs = loadGuides();
  const d = docs.find((x) => x.id === id);
  if (!d) return;
  d.status = status;
  d.updatedAt = new Date().toISOString().slice(0, 10);
  saveGuides(docs);
}

export function toggleFeatured(id: string) {
  const docs = loadGuides();
  const d = docs.find((x) => x.id === id);
  if (!d) return;
  d.featured = !d.featured;
  saveGuides(docs);
}

export function subscribeGuides(fn: () => void): () => void {
  window.addEventListener(EVT, fn);
  return () => window.removeEventListener(EVT, fn);
}

/** 用户端状态用语（克制、不带后台话语） */
export function statusText(s: GuideStatus): { text: string; tone: string } {
  switch (s) {
    case "draft": return { text: "草稿", tone: "gray" };
    case "pending": return { text: "平台确认中", tone: "amber" };
    case "live": return { text: "已上线", tone: "green" };
    case "rejected": return { text: "未通过", tone: "red" };
  }
}
