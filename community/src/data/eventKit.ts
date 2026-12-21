/**
 * 活动详情数据（v8.29）
 *
 * 设计口径：活动页只承担四件事——活动内容、参与方式、报名、回放。
 * 主题 / 发起方 / 适合对象由组织者填写并前置展示，其余是正文与参与说明。
 *
 * 两种版式（对应活动后台的两个模板）：
 *   standard —— 结构化标准模板：标题 + 关键信息 + 内容 + 参与方式 + 回放
 *   poster   —— 海报式：组织者上传自制图文海报作为主体，只保留报名与回放入口
 *
 * 回放三种形态：
 *   none     —— 本期不设回放（页面只写这一句，不解释）
 *   inline   —— 站内播放（上传视频或可直链的视频文件）
 *   external —— 跳转外部平台（无法内嵌播放时）
 */

export type EventFee =
  | { kind: "free"; note?: string }
  | { kind: "paid"; price: string; note?: string };

export type EventReplay =
  | { kind: "none" }
  | {
      kind: "inline";
      title: string;
      meta: string;
      poster: string;
      /** 视频地址：上传后的站内文件或可直链的 mp4 */
      src: string;
    }
  | {
      kind: "external";
      title: string;
      meta: string;
      /** 外部播放页地址 */
      url: string;
      /** 外部平台名，按钮上写“在 X 观看” */
      host: string;
    };

export interface EventKit {
  /** 版式：标准模板 / 海报式 */
  layout: "standard" | "poster";
  /** 海报式主体图（组织者上传的自制图文海报） */
  poster?: string;
  /** 主题：这场活动讲什么，一行说清 */
  theme: string;
  /** 发起方（组织者） */
  host: string;
  /** 适合对象 */
  audience: string;
  when: string;
  where: string;
  fee: EventFee;
  seats?: { total: number; joined: number };
  /** open=可报名；closed=报名已结束 */
  signup: "open" | "closed";
  /** 活动内容：组织者填写的正文段落 */
  content: string[];
  /** 内容要点（组织者填写，可留空） */
  points?: string[];
  /** 参与方式：键值行 */
  rows: { k: string; v: string }[];
  replay: EventReplay;
  /** 结束后的去向（可选，只写去了哪里，不解释） */
  afterword?: string;
}

const DEMO_VIDEO = "/media/argi-short-film-demo.mp4";

export const EVENT_KIT: Record<string, EventKit> = {
  "/community/events/campus-night": {
    layout: "standard",
    theme: "作品、课程与机会：AI 实践怎么做出来",
    host: "Argi社区",
    audience: "高校学生、刚进团队的新人、想找搭档的创作者",
    when: "11 月 23 日（周日）18:30–21:30",
    where: "深圳南山 · 大学城（报名后通知具体场地与入场方式）",
    fee: { kind: "free" },
    seats: { total: 80, joined: 63 },
    signup: "open",
    content: [
      "学生团队的课程作品、企业开放的项目、讲师的实践复盘在同一场地展示：7 组项目各讲 10 分钟，讲的是「怎么做的、卡在哪、后来怎么改」，不是成品发布。",
      "中场留 40 分钟自由交流，结尾拼桌深聊。想找实习、找队友、找课程的，中场是重点环节——每组展位都有人守着，可以直接问。",
    ],
    points: ["7 组项目 · 每组 10 分钟", "中场自由交流 40 分钟", "结尾拼桌深聊"],
    rows: [
      { k: "时间", v: "11 月 23 日 18:30 入场，19:00 开始" },
      { k: "地点", v: "深圳南山 · 大学城；报名后通知具体场地与入场方式" },
      { k: "费用", v: "免费" },
      { k: "名额", v: "80 人，按报名顺序确认" },
      { k: "报名", v: "本站报名；来不了请在个人中心取消，名额释放给候补" },
    ],
    replay: { kind: "none" },
  },

  "/community/events/creator-relay": {
    layout: "standard",
    theme: "同一个角色，多人接力做出完整档案",
    host: "Argi内容创作",
    audience: "写作者、分镜与美术、配音与音乐",
    when: "11 月 12 日开轮，每轮 48 小时",
    where: "线上 · 共创页提交",
    fee: { kind: "free" },
    signup: "open",
    content: [
      "官方给出角色的性格、背景与视觉关键词，每轮由一位参与者推进一个维度：这一轮写人物小传，下一轮在这个基础上出三视图，再下一轮配声音。不推翻前作，只往后接。",
      "产出归档到角色页，署名永久保留。接完四轮的角色会整理成可下载的设定集，用于短片、漫剧或游戏原型。",
    ],
    points: ["每轮 48 小时", "一轮一个维度", "署名永久保留"],
    rows: [
      { k: "时间", v: "11 月 12 日开轮；当前轮次与截止时间在共创页" },
      { k: "地点", v: "线上，共创页提交" },
      { k: "费用", v: "免费" },
      { k: "参与", v: "报名后进入共创群，在共创页认领未完成的一轮" },
    ],
    replay: { kind: "none" },
  },

  "/community/events/daily-live": {
    layout: "standard",
    theme: "本周值得关注的工具、课程与实践",
    host: "阿吉观察编辑组",
    audience: "想跟上变化但没时间逐条读的人",
    when: "11 月 13 日（周四）20:00–21:00",
    where: "线上直播（报名后收到观看链接）",
    fee: { kind: "free" },
    signup: "open",
    content: [
      "把本周观察里的线索按「工具、课程、案例」三组讲一遍，每条讲清判断理由：为什么值得看、适合谁、坑在哪。上次讲过的不重复。",
      "最后 20 分钟回答提问，现场没答完的，第二天补在观察评论区。回放一周内可看。",
    ],
    points: ["三组线索 · 每条带判断", "20 分钟现场提问", "回放保留 7 天"],
    rows: [
      { k: "时间", v: "11 月 13 日 20:00–21:00" },
      { k: "地点", v: "线上直播；报名后收到观看链接" },
      { k: "费用", v: "免费" },
      { k: "提问", v: "直播中在聊天区打字，主持人挑高频问题现场回答" },
    ],
    replay: {
      kind: "inline",
      title: "本周观察 · 完整回放",
      meta: "62 分钟 · 11 月 13 日录制",
      poster: "/img/daily.jpg",
      src: DEMO_VIDEO,
    },
  },

  "/community/events/hardware-open-day": {
    layout: "standard",
    theme: "具身智能产品体验与资源导览",
    host: "Argi 社区 × 高校机器人联合社",
    audience: "想动手但没设备的学生、在选方向的开发者、要配实践环节的老师",
    when: "11 月 2 日（周日）13:30–17:00",
    where: "深圳南山 · 南山机器人实践基地",
    fee: { kind: "free" },
    signup: "closed",
    content: [
      "前 1.5 小时分批体验机械臂、桌面机器人、传感器套件，每批 20 人，有人带着上手；后 1 小时资源导览：二开指南、实训基地、能借的设备清单。",
      "最后自由交流。设备操作前须听安全讲解，16 岁以下需监护人陪同。",
    ],
    points: ["三类设备上手", "二开与实训资源导览", "分批进入体验区"],
    rows: [
      { k: "时间", v: "11 月 2 日 13:30–17:00（已结束）" },
      { k: "地点", v: "深圳南山 · 南山机器人实践基地" },
      { k: "费用", v: "免费" },
      { k: "注意", v: "设备操作前须听安全讲解；16 岁以下需监护人陪同" },
    ],
    replay: { kind: "none" },
    afterword: "体验记录与设备清单已同步到「具身智能探索圈」的圈内精华。",
  },

  "/community/events/product-night": {
    layout: "standard",
    theme: "在做的 AI 产品，真实进展与卡点",
    host: "社区自办",
    audience: "产品经理、独立开发者、想找方向的人",
    when: "11 月 14 日（周五）19:30，19:00 签到",
    where: "深圳南山 · 科技园（报名后通知具体地址）",
    fee: { kind: "free" },
    seats: { total: 60, joined: 52 },
    signup: "open",
    content: [
      "第 12 期，只讲 3 个正在做的产品，不是发布稿：现在做到哪、数据怎样、下一步打算怎么走。每个 20 分钟，讲完直接提问。",
      "讲到一半被打断是常态。来的多是同行，问的问题都比较直接，讲者也愿意答。",
    ],
    points: ["3 个在做的产品", "每个 20 分钟 + 提问", "60 人小场"],
    rows: [
      { k: "时间", v: "11 月 14 日 19:30，19:00 开始签到" },
      { k: "地点", v: "深圳南山 · 科技园；报名后通知具体地址" },
      { k: "费用", v: "免费" },
      { k: "名额", v: "60 人，报满即止" },
      { k: "报名", v: "本站报名；临时来不了请提前取消" },
    ],
    replay: { kind: "none" },
  },

  "/community/events/film-screening": {
    layout: "poster",
    poster: "/img/poster-film-screening.png",
    theme: "社区作者短片放映与映后交流",
    host: "Argi内容创作",
    audience: "影像创作者、想看完整作品的人",
    when: "11 月 22 日（周六）14:00",
    where: "杭州西湖区 · 小型放映厅（报名后通知地址）",
    fee: { kind: "free" },
    seats: { total: 90, joined: 74 },
    signup: "open",
    content: [
      "六部社区作者的短片：剧情、纪录、实验三类各两部，每部 5–12 分钟，放映顺序按叙事节奏排。",
      "映后 3 位导演各讲 12 分钟：制作流程、AI 环节放在哪、踩过的坑。",
    ],
    rows: [
      { k: "时间", v: "11 月 22 日 14:00，13:40 入场" },
      { k: "地点", v: "杭州西湖区 · 小型放映厅；报名后通知地址" },
      { k: "费用", v: "免费，按报名顺序入场，坐满为止" },
      { k: "注意", v: "迟到 15 分钟不再放人" },
    ],
    replay: {
      kind: "external",
      title: "映后交流回放",
      meta: "40 分钟 · 官方账号发布",
      url: "https://www.bilibili.com/",
      host: "哔哩哔哩",
    },
  },

  "/community/events/agent-night": {
    layout: "standard",
    theme: "真实在跑的 Agent 工作流拆解",
    host: "社区自办",
    audience: "正在搭 Agent、卡在稳定性与成本上的人",
    when: "11 月 18 日（周二）20:00",
    where: "线上直播（报名后收到观看链接）",
    fee: { kind: "free" },
    signup: "open",
    content: [
      "拆三个真在生产里跑的 Agent：客服分流、资料整理、内容分发。每个 30 分钟，全程屏幕共享，看触发条件、工具链、失败重试和成本。",
      "三个都跑了三个月以上，讲者会讲上线之后改了什么、哪一段最容易被忽略。",
    ],
    points: ["3 个生产环境 Agent", "看真实运行数据", "含成本与重试逻辑"],
    rows: [
      { k: "时间", v: "11 月 18 日 20:00" },
      { k: "地点", v: "线上直播；报名后收到观看链接" },
      { k: "费用", v: "免费" },
      { k: "提问", v: "聊天区打字，主持人统一读" },
    ],
    replay: {
      kind: "external",
      title: "本场完整回放",
      meta: "2 小时 08 分 · 官方账号发布",
      url: "https://www.bilibili.com/",
      host: "哔哩哔哩",
    },
  },

  "/community/events/open-kickoff": {
    layout: "standard",
    theme: "组队学习开营与现场分组",
    host: "Datawhale",
    audience: "想按周推进、需要同伴监督的人",
    when: "11 月 16 日（周日）20:00",
    where: "线上 · 会议链接在报名后发送",
    fee: { kind: "free" },
    signup: "open",
    content: [
      "30 分钟讲规则：打卡方式、退组规则、材料在哪拿；30 分钟现场分组，分完组当场进群。",
      "组队学习的效果主要看队里活跃度，现场分组能避免进「死组」，所以开营后不接受中途加入。",
    ],
    points: ["规则说明 30 分钟", "现场分组 30 分钟", "分完组当场进群"],
    rows: [
      { k: "时间", v: "11 月 16 日 20:00" },
      { k: "地点", v: "线上；报名后收到会议链接" },
      { k: "费用", v: "免费" },
      { k: "注意", v: "错过开营只能等下一期；营期每周在共学组打卡" },
    ],
    replay: { kind: "none" },
  },

  "/community/events/storyboard-workshop": {
    layout: "standard",
    theme: "两天做出可拍的分镜脚本",
    host: "Argi内容创作",
    audience: "有故事想法但落不到镜头的编剧、短片导演、AI 影像创作者",
    when: "11 月 29–30 日（周六日）10:00–17:00",
    where: "上海徐汇 · 西岸智塔 12F（报名后通知入场方式）",
    fee: { kind: "paid", price: "¥680", note: "含两天午餐与资料包；10 人开班，20 人满班" },
    seats: { total: 20, joined: 13 },
    signup: "open",
    content: [
      "第一天上午讲镜头语法，下午把学员带来的故事拆成场景表；第二天上午画关键帧分镜，下午两人一组互评，最后交一份能直接开拍的分镜脚本。",
      "带电脑，装上自己常用的绘图或生成工具即可。课前会发一份 38 分钟的预习课，讲分镜的三种语法，现场不再重复。",
    ],
    points: ["两天 12 小时", "带走一份可拍脚本", "两人一组互评"],
    rows: [
      { k: "时间", v: "11 月 29–30 日 10:00–17:00，午休 1 小时" },
      { k: "地点", v: "上海徐汇 · 西岸智塔 12F；报名后通知入场方式" },
      { k: "费用", v: "¥680，含两天午餐与资料包" },
      { k: "名额", v: "10 人开班，20 人满班" },
      { k: "退改", v: "开班前 7 天可全额退；之后可转下一期一次" },
    ],
    replay: {
      kind: "inline",
      title: "课前预习课 · 分镜的三种语法",
      meta: "38 分钟 · 报名后可看",
      poster: "/img/work.jpg",
      src: DEMO_VIDEO,
    },
  },
};

export function eventKitOf(route: string): EventKit | undefined {
  return EVENT_KIT[route];
}

/** 费用展示文案 */
export function feeText(fee: EventFee): string {
  return fee.kind === "paid" ? fee.price : "免费";
}
