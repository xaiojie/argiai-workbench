/* ============================================================
   圈子配置（v8.30）
   - 「做什么 / 适合谁 / 主理人说明」由主理人填写，这里只放样例；
   - 费用、加入条件、审核、退出按圈子单独配置，详情页只照实展示，不套统一话术；
   - 每个圈子对应一个 Argi IM 圈子群；外部群（微信 / 飞书）由主理人自选配置。
   ============================================================ */

export type CircleJoinConfig = {
  /** 圈子做什么（一句话，主理人填写） */
  what: string;
  /** 适合谁 */
  who: string;
  /** 主理人一句说明 */
  hostNote: string;
  /** 费用说明：免费 / 收费（含周期） */
  fee: string;
  paid: boolean;
  /** 加入条件 */
  review: string;
  /** 是否需审核 */
  reviewMode: "open" | "review";
  /** 加入后能拿到什么 */
  benefits: string[];
  /** 退出与退款 */
  exit: string;
  /** 加入后自动进入的 Argi IM 群名 */
  imGroup: string;
  /** 主理人可选的站外群（仅成员可见） */
  external?: { channel: string; name: string; how: string };
};

const JOIN: Record<string, CircleJoinConfig> = {
  "shenzhen-ai": {
    what: "把深圳本地的 AI 活动、学习者、作者和实践项目连在一起。",
    who: "在深圳做 AI 的学生、独立开发者、公司里的实践者，以及愿意开放场地和组织活动的人。",
    hostNote: "本地活动优先，外地话题请发到对应的主题圈；活动信息我们自己核过再发。",
    fee: "免费",
    paid: false,
    review: "开放加入，写明你在深圳做什么即可。",
    reviewMode: "open",
    benefits: ["本地活动预告与回顾", "场地与组织索引", "找队友、找项目的帖子"],
    exit: "随时可退，退出后不再收到圈内更新；已发布的内容保留署名。",
    imGroup: "深圳 AI 青年圈 · 圈子群",
    external: { channel: "微信", name: "SZ AI 青年群", how: "入群后在群公告里查看二维码，主理人每周更新一次。" },
  },
  "embodied-ai": {
    what: "围绕人形机器人与具身智能，分享产品、二开资源、实训活动和学生作品。",
    who: "高校实验室、做二开的学生、硬件产品团队，以及准备引入设备的院校。",
    hostNote: "开放日与组队任务在圈内置顶；不发未授权的内部资料。",
    fee: "免费",
    paid: false,
    review: "开放加入，需同意圈规并写明关注方向。",
    reviewMode: "open",
    benefits: ["二开资源索引（每月更新）", "开放日与实训活动通知", "学生作品与项目进展记录"],
    exit: "随时可退；已认领的任务请先交接给接手人。",
    imGroup: "具身智能探索圈 · 圈子群",
    external: { channel: "飞书", name: "具身智能开放日", how: "入群后查看群公告里的飞书邀请链接。" },
  },
  "ai-film": {
    what: "围绕 AI 影像与漫剧：作品、角色 IP、制作团队和行业活动。",
    who: "做 AI 影像与漫剧的创作者、编剧、制片，以及需要找团队的项目方。",
    hostNote: "直接点评作品，说具体哪里好哪里差；行业新闻不做搬运。",
    fee: "¥99 / 年",
    paid: true,
    review: "提交一个你做过的作品（任意完成度），由主理人审核。",
    reviewMode: "review",
    benefits: ["月赛与放映厅的优先报名", "角色 IP 与授权说明的完整档案", "制作流程复盘与素材授权清单"],
    exit: "到期不续费自动退出；未使用满 7 天可申请全额退款。",
    imGroup: "AI 影像与漫剧圈 · 圈子群",
    external: { channel: "微信", name: "AI 影像创作群", how: "入群后在群公告里查看二维码。" },
  },
  "product-practice": {
    what: "交流产品判断、案例拆解和真实场景的实践心得，核心是讲数据讲边界。",
    who: "正在做 AI 产品的产品经理、创业者，以及需要判断需求真假的团队。",
    hostNote: "拆解用统一清单：目标用户、问题、核心动作、结果指标、边界条件。",
    fee: "免费",
    paid: false,
    review: "开放加入，附一句你在做的产品或最近拆的案例。",
    reviewMode: "open",
    benefits: ["案例拆解清单与模板", "产品决策复盘", "真实场景的验证记录"],
    exit: "随时可退，已发布内容保留署名。",
    imGroup: "AI 产品实践圈 · 圈子群",
  },
  learning: {
    what: "围绕课程、讲师、共学和赛事准备，交流可复用的学习经验。",
    who: "正在选课的学习者、带班的讲师，以及组织共学的志愿者。",
    hostNote: "问「怎么选」请附上目标和现状，不然得到的建议都是猜。",
    fee: "免费",
    paid: false,
    review: "开放加入，无门槛。",
    reviewMode: "open",
    benefits: ["选课判断与共学组织经验", "赛事组队与备赛讨论", "讲师官方动态"],
    exit: "随时可退。",
    imGroup: "AI 学习与讲师圈 · 圈子群",
  },
  "hardware-diy": {
    what: "从一块开发板开始，把想法做成能亮灯、能说话的原型。",
    who: "刚买第一块板子的新手、做结构和小批量的团队，以及愿意答疑的工程师。",
    hostNote: "不发淘宝链接，买什么用型号说话；翻车帖最受欢迎。",
    fee: "免费",
    paid: false,
    review: "开放加入，无门槛。",
    reviewMode: "open",
    benefits: ["开发板选型与调试经验", "翻车记录与排查思路", "工程师答疑"],
    exit: "随时可退。",
    imGroup: "AI 硬件 DIY 圈 · 圈子群",
  },
  "indie-dev": {
    what: "做小产品、找冷启动、聊支付和合规，只认真实数据和真实踩坑。",
    who: "独立开发者、两人以下的小团队，以及准备做出海产品的开发者。",
    hostNote: "带数据再发言：说增长了要给出从多少到多少、多长时间。",
    fee: "免费",
    paid: false,
    review: "开放加入，附产品或想法。",
    reviewMode: "open",
    benefits: ["带数据的产品复盘", "冷启动渠道实测", "支付与合规踩坑记录"],
    exit: "随时可退。",
    imGroup: "独立开发者出海圈 · 圈子群",
  },
  "campus-clubs": {
    what: "各校社团在这里对接讲师、共享活动方案、联合办赛。",
    who: "高校 AI 社团负责人，以及愿意给社团做分享的讲师和团队。",
    hostNote: "精华区有 6 套活动方案，含物料清单和预算表。",
    fee: "免费",
    paid: false,
    review: "仅社团负责人或指导老师可申请，需填写所属高校、社团名称及本校证明方式（经运营核验）。",
    reviewMode: "review",
    benefits: ["6 套活动方案模板（含物料清单与预算表）", "讲师对接与联合办赛", "跨校赛事信息"],
    exit: "负责人换届时请在后台/主理人处办理组织管理权移交，严禁共享个人账号；退出后模板仍可继续使用。",
    imGroup: "高校 AI 社团联盟 · 圈子群",
    external: { channel: "微信", name: "高校社团负责人群", how: "入群后在群公告里查看二维码。" },
  },
};

export function circleJoinOf(slug: string): CircleJoinConfig {
  return (
    JOIN[slug] ?? {
      what: "",
      who: "",
      hostNote: "",
      fee: "免费",
      paid: false,
      review: "开放加入。",
      reviewMode: "open",
      benefits: ["圈内更新与精华", "参与圈内讨论"],
      exit: "随时可退。",
      imGroup: "圈子群",
    }
  );
}

/** 有没有单独配置过这个圈子（没有就只按条目字段兜底展示） */
export function hasCircleConfig(slug: string): boolean {
  return Boolean(JOIN[slug]);
}
