/**
 * 详情页补充数据层（PRD 契约实装 · 2026-11-02）
 * 按《内容页面UI-PRD-19模板字段契约》第七/八节（回播与联系通道）及各模板
 * 新增字段（邀约状态/近期动态/权利说明/实测环境/场景标签/适用前提/Baseline/坐堂），
 * 以路由为键补充 facts，渲染时与目录 facts 合并。未配置 → 对应区块整体隐藏（宁缺勿假）。
 * 注：本工程为演示环境，数值沿用合成口径；正式环境由运营录入真实数据。
 */

export const DETAIL_EXTRAS: Record<string, string[]> = {
  /* ---- 回播（站内 ≤3 条，官方账号内容；深色块） ---- */
  "/community/events/campus-night": [
    "回播：上期「校园 AI 夜谈」全程回放|视频号 @Argi社区|52 分钟",
    "回播：圆桌「职校里的 AI 课」片段|B站 @Argi社区|18 分钟",
  ],
  "/learning/competitions/kaggle": [
    "回播：上届颁奖与获奖方案分享|B站 @Argi社区|63 分钟",
    "起点：官方 Baseline 笔记（报名后开放）",
  ],
  "/community/circles/embodied-ai": [
    "回播：9 月坐堂「人形机器人落地现场」|B站 @Argi社区|47 分钟",
    "坐堂：每月第三个周五 20:00",
    "节奏：周更精选 + 月度坐堂",
  ],
  "/learning/courses/d2l": [
    "回播：第 01 讲「产品经理看大模型」免费试看|B站 @课程官方|32 分钟",
  ],

  /* ---- person：邀约状态 / 近期动态 ---- */
  "/creation/authors/author-linyan": [
    "邀约：开放邀约",
    "动态：11-02 新课「AI 产品实践」上线",
    "动态：10-20 做客「教育现场」访谈",
  ],

  /* ---- work：参数包 + 权利说明 ---- */
  "/creation/works/last-train": [
    "参数包：格式 图文连载|篇幅 6 章|更新 每周四",
    "权利：可分享链接|不可商用|转载需署名并告知作者",
  ],

  /* ---- review：实测环境 + 不适合场景 ---- */
  "/capabilities/reviews/coding-assistants": [
    "环境：2026-10 · 三位编辑各实测 40 小时",
    "不适合：需内网离线部署的团队|强合规审计场景",
  ],

  /* ---- tool：场景标签 ---- */
  "/capabilities/models/kimi": [
    "场景：读长文档|写周报|做出行计划",
  ],

  /* ---- workflow：适用前提 ---- */
  "/capabilities/workflows/content-distribution": [
    "前提：需自有发布渠道账号|适合中文长文",
  ],
};

/** 取某条目的合并 facts（目录 + 补充层） */
export function factsOf(item: { route: string; facts?: string[] }): string[] {
  return [...(item.facts ?? []), ...(DETAIL_EXTRAS[item.route] ?? [])];
}
