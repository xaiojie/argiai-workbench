/* ============================================================
   圈子「圈内精华」数据层（v8.30）
   - 精华可以是文章、活动或资源，每条都指向真实详情页；
   - 详情页按内容自己的模板渲染（文章就是文章页，活动就是活动页），不套圈子模板；
   - 没有可读内容的圈子整块不展示。
   ============================================================ */

export type EssenceKind = "文章" | "活动" | "资源";

export interface CircleEssence {
  title: string;
  excerpt: string;
  meta: string;
  kind: EssenceKind;
  /** 圈内正文地址；打开后按内容自己的模板渲染 */
  route?: string;
}

const HAND_WRITTEN: Record<string, CircleEssence[]> = {
  "/community/circles/shenzhen-ai": [
    {
      title: "深圳场地索引（2026 版）",
      excerpt: "能办 30 人以上技术活动的场地、价格和联系方式，主理人逐个核过一遍。",
      meta: "精华 · 按月更新",
      kind: "资源",
      route: "/community/circles/shenzhen-ai/highlights/venues",
    },
    {
      title: "上个月的活动回顾合辑",
      excerpt: "四场活动的照片、讲者 slides 链接和现场问答，都整理在这一个帖子里。",
      meta: "精华 · 月度合辑",
      kind: "文章",
      route: "/community/circles/shenzhen-ai/posts/weekend-events",
    },
    {
      title: "AI 开放夜：作品、课程与机会",
      excerpt: "本月的线下开放夜，社区作者现场演示，会后有回放。",
      meta: "活动 · 11 月",
      kind: "活动",
      route: "/community/events/campus-night",
    },
  ],
  "/community/circles/embodied-ai": [
    {
      title: "开放日体验记录：抓取任务的真实误差",
      excerpt: "六台构型轮流上手，同一套抓取任务跑下来，迁移误差差得比预期大。记录了每台的参数和现场调法。",
      meta: "主理人整理 · 精华",
      kind: "文章",
      route: "/community/circles/embodied-ai/posts/practice-record",
    },
    {
      title: "二开资源索引（10 月版）",
      excerpt: "把圈内反复要的开源驱动、仿真环境和标定脚本整理成一个帖子，每月更新一次版本。",
      meta: "精华 · 每月更新",
      kind: "资源",
      route: "/community/circles/embodied-ai/highlights/open-source-index",
    },
    {
      title: "学生作品：机床视觉检测改造第三周",
      excerpt: "从识别率达到可用到现场噪声问题，第三周记录。上一期在精华区可以对照着看。",
      meta: "精华 · 系列记录",
      kind: "文章",
      route: "/community/circles/embodied-ai/posts/student-intro",
    },
  ],
  "/community/circles/ai-film": [
    {
      title: "从 0 到成片：一部漫剧的制作流程复盘",
      excerpt: "设定、分镜、生成、配音、剪辑五步，每步用的工具和踩的坑都写清楚了。",
      meta: "精华 · 流程复盘",
      kind: "文章",
      route: "/community/circles/ai-film/posts/story-first",
    },
    {
      title: "角色 IP 溯源与授权边界",
      excerpt: "同一个角色在不同作者手里怎么保持一致性，以及授权到哪一步必须重新谈。",
      meta: "精华 · 授权说明",
      kind: "资源",
      route: "/community/circles/ai-film/highlights/ip-trace",
    },
  ],
  "/community/circles/product-practice": [
    {
      title: "做 AI 产品时，如何判断是真问题还是伪需求",
      excerpt: "从用户行为、使用场景与现有替代方案出发的讨论，附三个反例。",
      meta: "热门讨论",
      kind: "文章",
      route: "/community/circles/product-practice/posts/real-problem",
    },
    {
      title: "一份可复用的 AI 产品案例拆解清单",
      excerpt: "用目标用户、问题、核心动作、结果和边界检查产品案例。",
      meta: "精华 · 模板",
      kind: "资源",
      route: "/community/circles/product-practice/highlights/case-review",
    },
  ],
  "/community/circles/learning": [
    {
      title: "选课前应该先看讲师、目录还是学习方式",
      excerpt: "学习者、讲师和编辑共同整理的选课判断讨论。",
      meta: "讨论 · 持续更新",
      kind: "文章",
      route: "/community/circles/learning/posts/course-choice",
    },
    {
      title: "共学怎样嵌入课程，而不是再建一个空群",
      excerpt: "从课程内容、学习节奏、公告、讨论与可选提交组织共学。",
      meta: "精华 · 组织方法",
      kind: "资源",
      route: "/community/circles/learning/highlights/co-learning-guide",
    },
  ],
};

/** 只返回真有正文可读的精华；没有就返回空数组，前端整块隐藏 */
export function circleEssenceOf(route: string): CircleEssence[] {
  return HAND_WRITTEN[route] ?? [];
}

/** 加入前先给几条（少量试读） */
export const ESSENCE_PREVIEW = 3;
