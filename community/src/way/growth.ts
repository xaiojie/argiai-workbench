/* ============================================================
   吉序与吉值（对齐主库 09-角色体系 PRD：R-69 / D-099）
   吉序 = 六阶身份；吉值 = 跨板块累计的贡献值，只涨不跌。
   本文件只放规则与展示数据，真实计分需服务端接入。
   ============================================================ */

export interface Rank {
  key: string;
  name: string;
  min: number;
  /** 晋升除吉值外的附加条件 */
  extra: string;
  /** 一句话权益概述 */
  grant: string;
  color: string;
}

export const RANKS: Rank[] = [
  {
    key: "jiren",
    name: "吉人",
    min: 0,
    extra: "完成注册",
    grant: "看阿吉观察、浏览公开内容",
    color: "#94a3b8",
  },
  {
    key: "jishi",
    name: "吉士",
    min: 100,
    extra: "完善资料",
    grant: "收藏、报名活动、申请进圈",
    color: "#0ea5e9",
  },
  {
    key: "jiang",
    name: "吉将",
    min: 800,
    extra: "1 项独立产出（作业 / 作品 / 案例）",
    grant: "发布作品、认领共创、点将台投递、个人主页",
    color: "#7c3aed",
  },
  {
    key: "zun",
    name: "吉尊",
    min: 2500,
    extra: "3 项独立产出 + 1 次被引用",
    grant: "发起共创、组织共学、作品优先推荐",
    color: "#db2777",
  },
  {
    key: "wang",
    name: "吉王",
    min: 6000,
    extra: "被他人引用 20 次",
    grant: "开圈子、带训练营、参与内容评审",
    color: "#ea580c",
  },
  {
    key: "shen",
    name: "吉神",
    min: 12000,
    extra: "社区提名 + 年度评审",
    grant: "名人堂、联合署名、年度席位",
    color: "#ca8a04",
  },
];

export interface PointRule {
  action: string;
  value: number;
  cap: string;
  where: string;
}

/** 吉值行为表：value 为正即加分；cap 为上限说明 */
export const POINT_RULES: PointRule[] = [
  { action: "每日首次进入社区", value: 5, cap: "每日 5", where: "全站" },
  { action: "读完一篇阿吉观察", value: 3, cap: "每日 15", where: "社区 / 阿吉观察" },
  { action: "完成一次作业并被采用", value: 20, cap: "每日 20", where: "社区 / 作业" },
  { action: "发布一件作品并通过审核", value: 50, cap: "每周 100", where: "内容创作" },
  { action: "作品被收藏", value: 2, cap: "每日 10", where: "内容创作" },
  { action: "评论被点赞", value: 1, cap: "每日 5", where: "社区 / 圈子" },
  { action: "报名并到场一场活动", value: 30, cap: "每场 30", where: "社区 / 活动" },
  { action: "加入一个圈子并完成自我介绍", value: 10, cap: "一次性", where: "社区 / 圈子" },
  { action: "在圈子里发起一次有效讨论", value: 2, cap: "每日 10", where: "社区 / 圈子" },
  { action: "提交一个真实 Agent 案例", value: 25, cap: "每周 50", where: "能力 / 工作流" },
  { action: "认领一章开源教材并交付", value: 40, cap: "每章 40", where: "社区 / 共创" },
  { action: "在点将台投递并被查看", value: 5, cap: "每周 15", where: "社区 / 点将台" },
  { action: "完成一次共学作业互评", value: 8, cap: "每日 16", where: "学习 / 共学" },
  { action: "连续学习 7 天", value: 30, cap: "每周 30", where: "学习" },
  { action: "把内容分享到站外并带来回访", value: 3, cap: "每日 9", where: "全站" },
  { action: "完善个人资料与作品集", value: 10, cap: "一次性", where: "个人中心" },
];

/** 演示账户：吉将，距吉尊还差 1260 */
export const ME = {
  name: "林夏",
  title: "产品经理 · 把 AI 用进日常工作",
  days: 128,
  points: 1240,
  rank: "jiang",
  thisWeek: 145,
  lastWeek: 118,
};

export const rankOf = (points: number): Rank => {
  let out = RANKS[0];
  for (const rk of RANKS) if (points >= rk.min) out = rk;
  return out;
};

export const nextRankOf = (points: number): Rank | null => {
  for (const rk of RANKS) if (points < rk.min) return rk;
  return null;
};

/** 进度：当前阶内的百分比 */
export const rankProgress = (points: number) => {
  const cur = rankOf(points);
  const next = nextRankOf(points);
  if (!next) return { pct: 100, cur, next, need: 0 };
  const span = next.min - cur.min;
  const pct = Math.min(100, Math.max(0, Math.round(((points - cur.min) / span) * 100)));
  return { pct, cur, next, need: next.min - points };
};

/** 最近获取记录（演示） */
export const LEDGER: { when: string; what: string; value: number; from: string }[] = [
  { when: "今天 09:12", what: "读完《开源模型这周更新了什么》", value: 3, from: "阿吉观察" },
  { when: "昨天 21:40", what: "提交作业《把模糊需求改写成可执行提示》", value: 20, from: "作业" },
  { when: "昨天 19:05", what: "在「AI 产品实践圈」发起讨论", value: 2, from: "圈子" },
  { when: "10 月 30 日", what: "参加 Agent 工作流拆解夜", value: 30, from: "活动" },
  { when: "10 月 28 日", what: "作品《夜班公交》被收藏 6 次", value: 12, from: "作品" },
  { when: "10 月 27 日", what: "连续学习第 7 天", value: 30, from: "学习" },
];

/** 今日三件事：把吉值变成可执行动作 */
export const TODAY_TASKS = [
  {
    title: "读完今天的三条阿吉观察",
    value: 9,
    done: false,
    route: "/community/daily",
    hint: "约 6 分钟",
  },
  {
    title: "给一条作业留一句具体意见",
    value: 8,
    done: false,
    route: "/community/assignments",
    hint: "约 3 分钟",
  },
  {
    title: "报名本周的一场活动",
    value: 30,
    done: true,
    route: "/community/events",
    hint: "已完成 · 11 月 14 日产品夜",
  },
];
