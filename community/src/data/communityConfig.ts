import { type IconKey } from "./productTypes";

export type CommunityDrawerMode = "detail" | "form" | "list";

export interface CommunityListRow {
  label: string;
  value: string;
  status?: string;
  tags?: string[];
}

export interface CommunityDetailItem {
  label: string;
  value: string;
}

export interface CommunityDrawerState {
  mode: CommunityDrawerMode;
  title: string;
  eyebrow: string;
  desc: string;
  tags?: string[];
  fields?: string[];
  details?: CommunityDetailItem[];
  rows?: CommunityListRow[];
  actions?: string[];
  reviewNote?: string;
}

export interface CommunityActionConfig {
  label: string;
  desc: string;
  tone: "green" | "blue" | "amber" | "slate";
}

export const COMMUNITY_PAGE_CONFIG = {
  pageTitle: "Argi AI社区",
  assistantName: "Argi AI助理",
  dailyName: "Argi AI日报",
  anchors: [
    { id: "daily", label: "Argi AI日报", desc: "每日AI精选与订阅", iconKey: "flame" as IconKey },
    { id: "activities", label: "活动直播", desc: "活动资料与回放", iconKey: "radio" as IconKey },
    { id: "knowledge", label: "知识库", desc: "通往AGI之路", iconKey: "book" as IconKey },
    { id: "opc", label: "OPC广场", desc: "项目协作与承接", iconKey: "briefcase" as IconKey },
    { id: "jobs", label: "招聘求职", desc: "AI岗位与求职", iconKey: "building" as IconKey },
    { id: "orgs", label: "组织和圈子", desc: "组织任务与主题互动", iconKey: "users" as IconKey },
  ],
  floatingExtra: { id: "showcase", label: "社区风采", desc: "成果与动态", iconKey: "sparkles" as IconKey },
  feishuKnowledgeUrl: "https://www.feishu.cn/product/wiki",
};

export const DETAIL_PRESETS = {
  daily: {
    mode: "detail" as const,
    eyebrow: "Daily Detail",
    fields: ["正文摘要", "来源与日期", "标签与相关阅读", "收藏 / 分享 / 订阅"],
    details: [
      { label: "内容定位", value: "每日AI重点、工具测评、活动报道、榜单观察和项目机会精选。" },
      { label: "用户动作", value: "阅读、收藏、分享、订阅，并可进入往期归档。" },
      { label: "相关内容", value: "可查看知识、活动、项目和社区风采等相关入口。" },
      { label: "承接入口", value: "邮件、公众号、社群和站内通知可作为订阅接收渠道。" },
    ],
    actions: ["收藏", "订阅日报", "查看往期"],
  },
  activity: {
    mode: "detail" as const,
    eyebrow: "Activity Detail",
    fields: ["活动时间", "适合人群", "日程安排", "参与 / 回放资料"],
    details: [
      { label: "内容定位", value: "竞赛、直播、沙龙、挑战赛、回放和复盘。" },
      { label: "可查看内容", value: "活动主题、时间、适合人群、回放资料和成果方向。" },
      { label: "资料保存", value: "可先保存参与或回放资料，并在我的活动中回看。" },
      { label: "当前范围", value: "页面不会代替活动方完成报名、预约、通知或评审。" },
    ],
    actions: ["保存参与资料", "查看回放资料", "查看活动成果"],
  },
  knowledge: {
    mode: "detail" as const,
    eyebrow: "Knowledge Detail",
    fields: ["精选摘要", "路线位置", "来源与更新", "飞书完整内容"],
    details: [
      { label: "内容定位", value: "站内只放精选路线、工具导航、案例、Prompt/Workflow和精华帖。" },
      { label: "用户动作", value: "查看路线、收藏知识、打开飞书完整知识库、参与共建。" },
      { label: "收藏说明", value: "收藏会保存在此设备，可在个人中心继续查看。" },
      { label: "承接入口", value: "飞书知识空间、知识共建状态和个人知识库授权。" },
    ],
    actions: ["收藏知识", "打开飞书知识库", "参与共建"],
  },
  project: {
    mode: "detail" as const,
    eyebrow: "OPC Project Detail",
    fields: ["项目背景", "交付目标", "预算周期", "适合角色"],
    details: [
      { label: "内容定位", value: "项目方、OPC、一人公司和共创者之间的AI项目协作入口。" },
      { label: "可整理内容", value: "项目需求、能力案例、可投入时间、预算与合作资料。" },
      { label: "联系信息", value: "联系方式默认不公开。" },
      { label: "资料位置", value: "保存的项目或参与资料可在我的OPC中回看。" },
    ],
    actions: ["保存参与资料", "查看合作方向", "查看我的OPC"],
  },
  job: {
    mode: "detail" as const,
    eyebrow: "Job Detail",
    fields: ["岗位职责", "任职要求", "薪资地点", "投递方式"],
    details: [
      { label: "内容定位", value: "AI岗位、实习、远程、项目制机会和人才连接。" },
      { label: "可查看内容", value: "岗位方向、职责要求、地点、薪资范围与工作方式。" },
      { label: "可整理内容", value: "岗位资料、简历、作品链接与求职说明。" },
      { label: "当前范围", value: "保存的资料不会向企业发送，也不会形成真实投递状态。" },
    ],
    actions: ["保存投递资料", "保存求职资料", "查看我的投递"],
  },
  org: {
    mode: "detail" as const,
    eyebrow: "Organization Detail",
    fields: ["组织介绍", "加入条件", "活动与任务", "资源包与权益"],
    details: [
      { label: "内容定位", value: "官方、高校、城市、创作者和行业组织入口。" },
      { label: "用户动作", value: "申请加入、接收活动通知、参与组织任务、展示成果。" },
      { label: "加入状态", value: "当前浏览记录可保存在个人中心。" },
      { label: "承接入口", value: "组织主页、成员权限、组织任务和资源包。" },
    ],
    actions: ["申请加入", "查看组织活动", "进入我的组织"],
  },
  circle: {
    mode: "detail" as const,
    eyebrow: "Circle Detail",
    fields: ["主题帖", "问答帖", "挑战帖", "精华帖"],
    details: [
      { label: "内容定位", value: "圈子不是泛论坛，主要承载主题帖、问答帖、挑战帖和精华帖。" },
      { label: "用户动作", value: "加入圈子、发起主题、收藏精华、参与挑战。" },
      { label: "发布状态", value: "当前可保存草稿，不会公开发布。" },
      { label: "承接入口", value: "圈子详情、帖子列表、评论和圈主规则。" },
    ],
    actions: ["加入圈子", "发起主题", "查看精华帖"],
  },
  showcase: {
    mode: "detail" as const,
    eyebrow: "Showcase Detail",
    fields: ["成果来源", "成员 / 组织", "关联活动", "推荐理由"],
    details: [
      { label: "内容定位", value: "展示活动成果、成员风采、组织动态和荣誉，不做独立作品库。" },
      { label: "用户动作", value: "查看风采、申请展示、查看我的成果和精选状态。" },
      { label: "展示位置", value: "当前提交不会公开展示。" },
      { label: "承接入口", value: "成果详情、精选推荐、展示位置和首页推荐状态。" },
    ],
    actions: ["查看关联内容", "申请展示", "保存到我的"],
  },
};

export const FORM_PRESETS = {
  subscribe: {
    mode: "form" as const,
    eyebrow: "Subscribe Form",
    title: "订阅 Argi AI日报",
    desc: "确认订阅渠道、接收频率和内容偏好，可选择邮件、公众号和站内通知。",
    fields: ["订阅渠道", "接收频率", "内容偏好", "联系方式"],
    reviewNote: "保存后可在我的日报订阅中查看；当前不会发送订阅通知。",
  },
  activity: {
    mode: "form" as const,
    eyebrow: "Activity Form",
    title: "活动参与 / 直播资料",
    desc: "填写参与人信息、身份类型、参加目的、选择场次和资料偏好。",
    fields: ["参与人信息", "身份类型", "参加目的", "选择场次", "通知方式"],
    reviewNote: "保存后可在我的活动中查看；当前不会产生报名、预约或通知。",
  },
  publishProject: {
    mode: "form" as const,
    eyebrow: "Project Form",
    title: "发布 OPC 项目",
    desc: "填写发布身份、项目背景、交付目标、预算周期、需求标签和联系方式。",
    fields: ["发布身份", "项目背景", "交付目标", "预算周期", "需求标签", "联系方式"],
    reviewNote: "当前可保存项目草稿，不会公开发布。",
  },
  applyProject: {
    mode: "form" as const,
    eyebrow: "Application Form",
    title: "申请接项目",
    desc: "填写能力标签、过往案例、可投入时间、报价方式和联系方式。",
    fields: ["能力标签", "过往案例", "可投入时间", "报价方式", "联系方式"],
    reviewNote: "保存后可在我的OPC中查看；联系方式不会公开或发送给项目方。",
  },
  publishJob: {
    mode: "form" as const,
    eyebrow: "Hiring Form",
    title: "发布岗位",
    desc: "填写企业信息、岗位名称、职责、要求、薪资地点和招聘联系人。",
    fields: ["企业信息", "岗位名称", "职责要求", "薪资地点", "招聘联系"],
    reviewNote: "保存后可在我的招聘/投递中查看；当前不会公开为岗位信息。",
  },
  resume: {
    mode: "form" as const,
    eyebrow: "Resume Form",
    title: "提交简历",
    desc: "填写个人信息，上传简历，补充技能标签、项目经历、作品链接和求职意向。",
    fields: ["个人信息", "上传简历", "技能标签", "作品链接", "求职意向"],
    reviewNote: "保存后可在我的招聘/投递中查看；当前不会向企业发送资料。",
  },
  applyJob: {
    mode: "form" as const,
    eyebrow: "Job Application",
    title: "保存投递资料",
    desc: "确认投递岗位，选择简历，补充求职说明、作品链接、期望沟通方式和联系方式。",
    fields: ["投递岗位", "选择简历", "求职说明", "作品链接", "期望沟通方式", "联系方式"],
    reviewNote: "保存后可在我的招聘/投递中查看；当前不会形成实际投递或沟通状态。",
  },
  joinOrg: {
    mode: "form" as const,
    eyebrow: "Join Form",
    title: "加入组织",
    desc: "确认用户身份、所在城市或学校、兴趣方向和加入理由。",
    fields: ["身份信息", "城市 / 学校", "兴趣方向", "加入理由"],
    reviewNote: "保存后可在我的组织/帖子中查看；当前不会发送加入申请。",
  },
  newPost: {
    mode: "form" as const,
    eyebrow: "Post Form",
    title: "发起主题",
    desc: "选择帖子类型，填写标题、正文、标签和附件链接。",
    fields: ["帖子类型", "标题", "正文", "标签"],
    reviewNote: "保存后可在我的组织/帖子中查看；当前不会公开发布或进入推荐。",
  },
};
