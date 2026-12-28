import type { V2CatalogItem, V2Module } from "../data/v2PageCatalog";

/**
 * way 皮肤的语言层：
 * 1) 把数据层里的内部/流程术语翻译成用户能理解的说法
 * 2) 状态、类型、行动统一口径
 * 3) 模块中文名与视觉标识
 */

export const MODULE_LABEL: Record<V2Module, string> = {
  learning: "AI 学习",
  capabilities: "AI 能力",
  creation: "阿吉创作",
  hardware: "AI 硬件",
  community: "阿吉社区",
  profile: "个人中心",
};

export const MODULE_HREF: Record<V2Module, string> = {
  learning: "/learning",
  capabilities: "/capabilities",
  creation: "/creation",
  hardware: "/hardware",
  /* v8.18：社区主页即站点首页 /，不再有第二个 /community 落地页 */
  community: "/",
  profile: "/profile/overview",
};

/** 模块二级菜单（与产品页面矩阵一致；顺序即导航顺序） */
export const MODULE_MENU: Record<
  V2Module,
  { label: string; route: string }[]
> = {
  learning: [
    { label: "课程", route: "/learning/courses" },
    { label: "讲师", route: "/learning/instructors" },
    { label: "机构", route: "/learning/institutions" },
    { label: "共学", route: "/learning/co-learning" },
    { label: "训练营", route: "/learning/bootcamps" },
    { label: "比赛", route: "/learning/competitions" },
  ],
  capabilities: [
    /* v8.28：模型独立成二级（选模型/用工具/抄流程三个动作各归其位）；工具岛并入社区圈子；Skill、MCP 以工具类型标签呈现 */
    { label: "模型", route: "/capabilities/models" },
    { label: "工具", route: "/capabilities/tools" },
    { label: "Agent 与工作流", route: "/capabilities/workflows" },
    { label: "场景方案", route: "/capabilities/solutions" },
    { label: "数据集", route: "/capabilities/datasets" },
    { label: "我的工具箱", route: "/capabilities/my-tools" },
  ],
  /* v8.22 起为「阿吉内容」，v8.42 定名「阿吉创作」——作品/专栏/影评/IP 世界观/作者；
     月赛接龙归社区，工具评测挂工具页，引导页工坊归运营后台 */
  creation: [
    { label: "作品", route: "/creation/works" },
    { label: "专栏", route: "/creation/columns" },
    { label: "影评", route: "/creation/critics" },
    { label: "IP 世界观", route: "/creation/ips" },
    { label: "作者", route: "/creation/authors" },
  ],
  /* 2026-12-28：智能硬件板块统一调整为六个精简栏目（产品与方案 / 实验室与实训 / 共享算力 / 硬件测评 / 二开指南 / 厂商） */
  hardware: [
    { label: "产品与方案", route: "/hardware/products" },
    { label: "实验室与实训", route: "/hardware/labs" },
    { label: "共享算力", route: "/hardware/compute" },
    { label: "硬件测评", route: "/hardware/reviews" },
    { label: "二开指南", route: "/hardware/tutorials" },
    { label: "厂商", route: "/hardware/vendors" },
  ],
  community: [
    { label: "阿吉观察", route: "/community/daily" },
    { label: "活动", route: "/community/events" },
    { label: "圈子", route: "/community/circles" },
    { label: "OPC 空间", route: "/community/opc" },
    { label: "点将台", route: "/community/opportunities" },
    { label: "共创", route: "/community/co-creation" },
    /* v8.31：知识库后移到「共创」之后——阅读型内容排在参与型板块后面 */
    { label: "知识库", route: "/community/knowledge" },
  ],
  profile: [
    { label: "总览", route: "/profile/overview" },
    { label: "我的学习", route: "/profile/learning" },
    { label: "我的收藏", route: "/profile/favorites" },
    { label: "我的创作", route: "/profile/creations" },
    { label: "成长", route: "/profile/growth" },
    { label: "设置与授权", route: "/profile/settings" },
  ],
};

/** 活动结束时间：只从条目自己写的「M月D日」取，取不到返回 null（不猜日期） */
function eventEndOf(item: V2CatalogItem): Date | null {
  const text = (item.facts ?? []).join(" ");
  const m = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return null;
  const d = new Date(new Date().getFullYear(), Number(m[1]) - 1, Number(m[2]), 23, 59, 59);
  return isNaN(d.getTime()) ? null : d;
}

/** v8.18（L05）：竞赛/训练营等带绝对日期（YYYY-MM-DD）的对象，日期已过即视为结束 */
function pastDateOf(item: V2CatalogItem): Date | null {
  const text = (item.facts ?? []).join(" ");
  const m = text.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
  return isNaN(d.getTime()) ? null : d;
}

const DAY_MS = 86400000;

/* P1-5：同类内容的对外状态词收敛。数据侧保留了细分说法（便于后台区分），
   展示侧只出 3 个词：免费可学 / 示例资料 / 已结束。
   新增同义词时只在这里映射，不允许再让新词直接出现在界面上。 */
const STATUS_CANON: Record<string, string> = {
  免费在线: "免费可学",
  免费短课: "免费可学",
  免费公开课: "免费可学",
  免费开放: "免费可学",
  资料示例: "示例资料",
  计划示例: "示例资料",
  招集中: "招募中",
};

/** 状态 → 用户语言 + 语义色 */
export function statusOf(item: V2CatalogItem): {
  text: string;
  tone: "green" | "amber" | "gray" | "purple";
} {
  const rawLabel = item.statusLabel ?? "";
  const raw = STATUS_CANON[rawLabel] ?? rawLabel;

  /* P0-5：活动状态按日期算，不再照抄手填的 statusLabel。
     日期来源只有两处：facts 里的「M月D日」；无日期时按 updatedAt 判过期（>90 天不再声称在招）。 */
  if (item.type === "活动") {
    const end = eventEndOf(item);
    if (end) {
      return end.getTime() < Date.now()
        ? { text: "已结束", tone: "gray" }
        : { text: "报名中", tone: "green" };
    }
    const upd = Date.parse(item.updatedAt || "");
    if (!isNaN(upd) && Date.now() - upd > 90 * DAY_MS) return { text: "已结束", tone: "gray" };
    if (/报名中|进行中|开放|可参与/.test(raw)) return { text: "日期待定", tone: "amber" };
  }

  /* v8.18（L05）：比赛的报名截止日期已过 → 一律「已结束」，不再展示「征集中/报名参赛」 */
  if (item.type === "竞赛" || item.type === "比赛") {
    const end = pastDateOf(item);
    if (end && end.getTime() < Date.now()) return { text: "已结束", tone: "gray" };
  }

  if (/开放|进行中|本周|报名中|可参与|可学|可看|可读/.test(raw))
    return { text: normalize(raw), tone: "green" };
  if (/即将|待开|预告/.test(raw)) return { text: "报名未开始", tone: "amber" };
  if (/结束|关闭|下架/.test(raw)) return { text: normalize(raw), tone: "gray" };
  if (item.status === "external") return { text: "官方渠道", tone: "gray" };
  return { text: normalize(raw) || "可查看", tone: "purple" };
}

/** 术语清洗：对外不出现内部流程词汇。
 *  v8.27：不再把「候选」改写为「推荐」——数据性质合同要求页面原样显示
 *  「候选示例」（见 data/dataNature.ts），术语清洗不能覆盖治理口径。 */
export function normalize(text: string): string {
  if (!text) return "";
  return text
    .replace(/LOCAL_SYNTHETIC\s*\/?\s*/gi, "")
    .replace(/PREPARATION_ONLY/gi, "")
    .replace(/SDK/gi, "接口")
    .replace(/合成边界/g, "内容说明")
    .replace(/待提供方核验/g, "由提供方维护")
    .replace(/待核验/g, "待确认")
    .replace(/演示环境/g, "体验版")
    .replace(/示例内容/g, "编辑精选")
    .replace(/Mock\s*数据/gi, "示例数据")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** 卡片头像：取标题首字，按类型分配色 */
const AVATAR_TONES = [
  "linear-gradient(135deg,#7c3aed,#a855f7)",
  "linear-gradient(135deg,#f97316,#fbbf24)",
  "linear-gradient(135deg,#0ea5e9,#22d3ee)",
  "linear-gradient(135deg,#10b981,#34d399)",
  "linear-gradient(135deg,#ec4899,#f472b6)",
  "linear-gradient(135deg,#6366f1,#818cf8)",
];

export function avatarOf(item: V2CatalogItem): {
  text: string;
  bg: string;
} {
  const seed = [...(item.id || item.title)].reduce(
    (s, c) => s + c.charCodeAt(0),
    0,
  );
  return {
    text: (item.title || "Ar").slice(0, 1),
    bg: AVATAR_TONES[seed % AVATAR_TONES.length],
  };
}

/** 从 facts 里挑出最适合做“字段行”的 2 条，避免卡片信息过密；只展示内容本身 */
export function fieldPairs(item: V2CatalogItem): string[] {
  const facts = (item.facts ?? [])
    .filter(Boolean)
    .map(normalize)
    .filter((f) => !/^(重点|Stats)\s*[:：]/i.test(f));
  const out: string[] = [];
  /* 工具岛先亮「含 N 个工具」：数字由关系数据算，不手写 */
  if (item.relatedIds?.length) out.push(`含 ${item.relatedIds.length} 个工具`);
  for (const f of facts) {
    if (out.length >= 2) break;
    const m = f.match(/^[^·:：]{1,8}[·:：]\s*(.+)$/);
    out.push(m ? m[1].trim() : f);
  }
  if (out.length === 0) {
    out.push(`提供方 ${normalize(item.provider)}`, `更新于 ${item.updatedAt}`);
  }
  return out;
}

/** 详情页主行动文案：统一为动词开头的用户语言 */
export function primaryActionOf(raw: string | undefined, kind?: string): string {
  const t = normalize(raw || "");
  if (!t) return kind === "form" ? "开始填写" : "查看详情";
  if (/查看参与方式/.test(t)) return "报名参加";
  if (/查看课程/.test(t)) return "查看课程详情";
  return t;
}
