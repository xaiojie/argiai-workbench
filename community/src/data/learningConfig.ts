import type { IconKey } from "./productTypes";

export type LearningDrawerMode = "detail" | "assessment";

export interface LearningDrawerState {
  mode: LearningDrawerMode;
  eyebrow: string;
  title: string;
  desc: string;
  tags?: string[];
  details?: { label: string; value: string }[];
  learningPlan?: { title: string; desc: string }[];
  actions?: string[];
  reviewNote?: string;
}

export type LearningActionFieldType = "text" | "textarea" | "select" | "date" | "url";

export interface LearningActionField {
  name: string;
  label: string;
  type: LearningActionFieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  help?: string;
}

export interface LearningActionDefinition {
  title: string;
  purpose: string;
  submitLabel: string;
  outputFormat: string[];
  fields: LearningActionField[];
}

export const LEARNING_PAGE_CONFIG = {
  pageTitle: "AI学习",
  kicker: "AI Learning",
  mission: "共同学习 AI，掌握未来能力，把学习变成作品、项目和机会。",
  summary: "从能力测试开始，选择路径，完成课程和任务，记录作品与等级，再连接社区、工具、创作和机会。",
  anchors: [
    { id: "assessment", label: "能力测试", desc: "找到学习起点", iconKey: "target" as IconKey },
    { id: "paths", label: "学习路径", desc: "按目标进入", iconKey: "book" as IconKey },
    { id: "courses", label: "精选课程", desc: "课程与认证", iconKey: "graduation" as IconKey },
    { id: "tasks", label: "实训任务", desc: "学完要产出", iconKey: "zap" as IconKey },
    { id: "colearn", label: "共学空间", desc: "自习室和搭子", iconKey: "users" as IconKey },
    { id: "outcomes", label: "成果等级", desc: "作品和证明", iconKey: "trophy" as IconKey },
    { id: "partners", label: "合作实训", desc: "高校与品牌", iconKey: "building" as IconKey },
  ],
};

export const LEARNING_VISUAL_ASSETS = {
  hero: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1600&h=1000&fit=crop",
  classroom: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1200&h=800&fit=crop",
  workshop: "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1200&h=800&fit=crop",
  robotics: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&h=800&fit=crop",
  coding: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&h=800&fit=crop",
};

export const LEARNING_POSTERS = [
  {
    title: "AI未来能力公开课",
    desc: "面向学生、职场人和普通人的 AI素养入门。",
    tag: "内容示例",
    image: LEARNING_VISUAL_ASSETS.classroom,
  },
  {
    title: "数字人讲师体验课",
    desc: "用数字人讲解 Prompt、Agent 和内容创作任务。",
    tag: "数字人课",
    image: LEARNING_VISUAL_ASSETS.coding,
  },
  {
    title: "高校 AI 实训营",
    desc: "连接课程、硬件、项目任务和学习成果展示。",
    tag: "合作实训",
    image: LEARNING_VISUAL_ASSETS.robotics,
  },
];

export const LEARNING_LEVELS = [
  { level: "L0", title: "AI认知", desc: "理解 AI 能做什么，能判断常见应用场景。", proof: "学习阶段参考" },
  { level: "L1", title: "工具使用", desc: "能稳定使用主流 AI 工具完成日常任务。", proof: "学习阶段参考" },
  { level: "L2", title: "作品产出", desc: "能用 AI 完成内容、Agent 或 Workflow 作品。", proof: "学习阶段参考" },
  { level: "L3", title: "项目实践", desc: "能围绕真实问题完成项目拆解和交付。", proof: "学习阶段参考" },
  { level: "L4", title: "行业应用", desc: "能把 AI 方法迁移到行业业务流程。", proof: "学习阶段参考" },
  { level: "L5", title: "共创导师", desc: "能带领他人共学、共创和完成项目。", proof: "学习阶段参考" },
];

export const CERTIFICATION_TYPES = [
  { label: "学习记录参考", desc: "用于整理课程、任务或打卡的学习过程和阶段成果；当前不发放证明。" },
  { label: "Argi AI能力等级参考", desc: "用于说明 L0-L5 的学习阶段和作品产出方向；当前不构成认证。" },
  { label: "品牌认证准备", desc: "整理华为、科大讯飞、NVIDIA、阿里云、百度飞桨等方向的公开学习准备信息。" },
];

export const LEARNER_SEGMENTS = ["学生", "职场人", "企业经营者", "普通人", "创作者", "开发者"];

export const LEARNING_CAPABILITY_TAGS = ["AI素养", "工具效率", "内容创作", "Agent", "AI编程", "硬件实践", "企业应用", "OPC能力"];

export const ASSESSMENT_QUESTIONS = [
  { prompt: "你现在使用 AI 工具的频率如何？", options: ["刚开始", "偶尔使用", "经常使用", "每天使用"] },
  { prompt: "你最想通过 AI 改变什么？", options: ["提升工作效率", "完成内容作品", "解决学习任务", "推进业务项目"] },
  { prompt: "你更希望先学哪一个方向？", options: ["工具效率", "内容创作", "AI编程", "Agent实践", "企业应用", "硬件实践"] },
  { prompt: "你希望用什么方式验证学习成果？", options: ["先完成小练习", "完成一件作品", "参加实训任务", "解决一个真实问题"] },
  { prompt: "你学习 AI 的主要身份是什么？", options: ["学生", "职场人", "企业经营者", "创作者", "开发者"] },
];

const baseLearningFields: LearningActionField[] = [
  {
    name: "learner_goal",
    label: "学习目标",
    type: "select",
    required: true,
    options: ["AI入门", "工具效率", "内容创作", "Agent实践", "AI编程", "硬件实践", "企业应用"],
  },
  {
    name: "current_level",
    label: "当前阶段",
    type: "select",
    required: true,
    options: ["刚开始", "有一点基础", "能完成简单任务", "想做项目", "想带团队学习"],
  },
];

export const LEARNING_ACTION_DEFINITIONS: Record<string, LearningActionDefinition> = {
  生成学习路线: {
    title: "生成学习路线",
    purpose: "根据目标、阶段和每周可投入时间，生成一条可执行的学习路径。",
    submitLabel: "生成路线",
    outputFormat: ["推荐路径", "本周课程", "实训练习", "预计学习时长", "阶段成果"],
    fields: [
      ...baseLearningFields,
      { name: "weekly_time", label: "每周学习时间", type: "select", required: true, options: ["1-2小时", "3-5小时", "6-10小时", "10小时以上"] },
      { name: "preferred_output", label: "希望产出", type: "select", required: true, options: ["学习证明", "内容作品", "Agent作品", "行业方案", "硬件项目"] },
    ],
  },
  保存学习档案: {
    title: "保存学习档案",
    purpose: "记录用户学习目标、能力阶段和阶段成果，方便持续查看成长记录。",
    submitLabel: "保存档案",
    outputFormat: ["用户身份", "能力阶段", "目标方向", "学习记录", "阶段证明"],
    fields: [
      { name: "profile_name", label: "档案名称", type: "text", required: true, placeholder: "例如：我的AI学习档案" },
      ...baseLearningFields,
      { name: "note", label: "补充说明", type: "textarea", placeholder: "写下学习背景、目标或约束条件" },
    ],
  },
  查看课程内容: {
    title: "课程内容",
    purpose: "展示课程大纲、课时、讲师、适合人群和学习产出。",
    submitLabel: "保存到学习计划",
    outputFormat: ["课程大纲", "课时安排", "讲师信息", "适合人群", "学习产出"],
    fields: [
      { name: "focus", label: "关注重点", type: "select", required: true, options: ["课程大纲", "讲师信息", "适合人群", "学习产出", "课程证明"] },
      { name: "learn_goal", label: "学习目标", type: "select", options: ["入门了解", "完成作品", "项目实践", "职业提升", "企业内训"] },
    ],
  },
  查看配套练习: {
    title: "配套练习",
    purpose: "明确课程对应的练习任务、提交格式和完成标准。",
    submitLabel: "保存练习计划",
    outputFormat: ["练习目标", "操作步骤", "工具清单", "提交格式", "完成标准"],
    fields: [
      { name: "task_type", label: "练习类型", type: "select", required: true, options: ["Prompt练习", "工具工作流", "内容作品", "Agent原型", "行业方案"] },
      { name: "work_url", label: "作品链接", type: "url", placeholder: "可选，填写作品或笔记链接" },
    ],
  },
  查看完成证明: {
    title: "学习记录",
    purpose: "查看可保存的课程学习记录、练习成果与能力阶段说明；目前不发放平台证明。",
    submitLabel: "保存学习记录",
    outputFormat: ["课程名称", "学习时间", "记录类型", "当前阶段", "成果链接"],
    fields: [
      { name: "certificate_type", label: "记录类型", type: "select", required: true, options: ["课程学习记录", "练习成果记录", "实训过程记录", "认证资料清单"] },
      { name: "complete_date", label: "完成日期", type: "date" },
    ],
  },
  查看任务说明: {
    title: "任务说明",
    purpose: "说明任务目标、任务材料、提交格式和评价标准。",
    submitLabel: "保存任务计划",
    outputFormat: ["任务目标", "任务材料", "提交格式", "评价标准", "推荐工具"],
    fields: [
      { name: "task_goal", label: "任务目标", type: "select", required: true, options: ["课程作业", "实训项目", "挑战赛作品", "企业命题", "个人作品"] },
      { name: "deadline", label: "计划完成时间", type: "select", options: ["今天", "3天内", "1周内", "2周内", "暂不确定"] },
    ],
  },
  查看作品标准: {
    title: "作品标准",
    purpose: "检查作品是否具备目标、过程、工具、结果和复用价值。",
    submitLabel: "检查作品",
    outputFormat: ["作品目标", "使用工具", "制作过程", "最终成果", "改进建议"],
    fields: [
      { name: "work_title", label: "作品名称", type: "text", required: true, placeholder: "填写作品名称" },
      { name: "work_desc", label: "作品说明", type: "textarea", required: true, placeholder: "说明目标、工具、过程和结果" },
    ],
  },
  查看示例: {
    title: "示例作品",
    purpose: "按类型查看优秀课程作业、挑战赛作品和实训项目样例。",
    submitLabel: "筛选示例",
    outputFormat: ["示例类型", "适合阶段", "使用工具", "亮点说明", "参考链接"],
    fields: [
      { name: "example_type", label: "示例类型", type: "select", required: true, options: ["入门作品", "内容作品", "Agent作品", "硬件项目", "行业方案"] },
    ],
  },
  查看等级含义: {
    title: "等级含义",
    purpose: "查看 L0-L5 每个等级代表的能力、证明和典型作品。",
    submitLabel: "查看等级",
    outputFormat: ["等级名称", "能力描述", "证明材料", "典型作品", "升级建议"],
    fields: [
      { name: "level", label: "能力等级", type: "select", required: true, options: ["L0 AI认知", "L1 工具使用", "L2 作品产出", "L3 项目实践", "L4 行业应用", "L5 共创导师"] },
    ],
  },
  查看认证路径: {
    title: "认证路径",
    purpose: "查看不同品牌和技术方向的学习准备、课程建议和认证材料。",
    submitLabel: "保存认证路径",
    outputFormat: ["认证方向", "准备课程", "实训任务", "参考资料", "公开入口说明"],
    fields: [
      { name: "cert_direction", label: "认证方向", type: "select", required: true, options: ["华为AI", "科大讯飞AI", "NVIDIA AI", "阿里云AI", "百度飞桨", "智能硬件"] },
      { name: "cert_goal", label: "认证目的", type: "select", options: ["求职", "企业培训", "教学认证", "项目合作", "个人成长"] },
    ],
  },
  查看学习证明: {
    title: "学习记录预览",
    purpose: "查看课程、任务、打卡和作品可整理的学习记录；当前不生成或发放证明。",
    submitLabel: "保存学习记录",
    outputFormat: ["学习项目", "完成记录", "记录类型", "能力阶段", "作品链接"],
    fields: [
      { name: "proof_source", label: "证明来源", type: "select", required: true, options: ["课程完成", "实训任务", "共学打卡", "挑战赛作品", "项目实践"] },
    ],
  },
  查看共学方式: {
    title: "共学方式",
    purpose: "选择适合自己的共学方式和参与节奏。",
    submitLabel: "查看共学",
    outputFormat: ["共学类型", "参与节奏", "适合人群", "任务安排", "成果记录"],
    fields: [
      { name: "colearn_type", label: "共学方式", type: "select", required: true, options: ["AI自习室", "学习搭子", "共学营", "打卡任务"] },
    ],
  },
  寻找学习搭子: {
    title: "寻找学习搭子",
    purpose: "按学习目标、能力阶段和可用时间整理自己的共学偏好；当前不会匹配或联系其他用户。",
    submitLabel: "保存共学偏好",
    outputFormat: ["学习目标", "当前阶段", "可用时间", "偏好同伴", "个人记录"],
    fields: [
      ...baseLearningFields,
      { name: "available_time", label: "可学习时间", type: "select", required: true, options: ["工作日晚上", "周末白天", "周末晚上", "时间灵活"] },
      { name: "colearn_style", label: "共学方式", type: "select", options: ["互相提醒", "一起练习", "项目组队", "作品互评", "线下自习"] },
      { name: "partner_preference", label: "同伴偏好", type: "textarea", placeholder: "例如：希望找同方向、同城市或同时间段的同伴" },
    ],
  },
  查看打卡任务: {
    title: "打卡任务",
    purpose: "查看今日学习主题、任务要求和完成记录格式。",
    submitLabel: "保存打卡记录",
    outputFormat: ["打卡主题", "今日任务", "完成标准", "记录格式", "连续天数"],
    fields: [
      { name: "checkin_topic", label: "打卡主题", type: "select", required: true, options: ["AI工具体验", "Prompt练习", "课程笔记", "作品推进", "复盘总结"] },
      { name: "checkin_note", label: "打卡内容", type: "textarea", placeholder: "写下今天完成了什么" },
    ],
  },
  查看合作资源: {
    title: "合作资源",
    purpose: "按资源类型查看可支持的课程、实训、认证和活动内容。",
    submitLabel: "筛选资源",
    outputFormat: ["资源类型", "适合课程", "支持任务", "合作形式", "联系人备注"],
    fields: [
      { name: "resource_type", label: "资源类型", type: "select", required: true, options: ["高校合作", "企业实训", "品牌认证", "赛事命题", "导师资源"] },
    ],
  },
  查看资源详情: {
    title: "资源详情",
    purpose: "查看单个合作资源能提供的课程、任务、设备、导师或机会。",
    submitLabel: "保存资源",
    outputFormat: ["资源名称", "资源类型", "可提供内容", "适合人群", "相关课程"],
    fields: [
      { name: "resource_focus", label: "关注内容", type: "select", required: true, options: ["课程共建", "实训项目", "导师点评", "设备资源", "实习机会"] },
    ],
  },
  查看相关课程: {
    title: "相关课程",
    purpose: "根据资源类型查看匹配的课程、实训营和认证路径。",
    submitLabel: "查看课程",
    outputFormat: ["课程名称", "资源来源", "适合人群", "学习产出", "认证信息"],
    fields: [
      { name: "course_focus", label: "课程方向", type: "select", required: true, options: ["AI入门", "内容创作", "Agent实践", "AI编程", "硬件实践", "企业应用"] },
    ],
  },
};

export const LEARNING_DETAIL_PRESETS = {
  assessment: {
    mode: "assessment" as const,
    eyebrow: "能力测试",
    title: "AI能力测试",
    desc: "通过 5 个问题快速判断你的学习起点，并推荐适合的路径、课程和任务。",
    tags: ["能力测试", "学习等级", "推荐路径"],
    details: [
      { label: "学习路线", value: "能力测试 → 选择路径 → 完成课程 → 实训练习 → 形成作品或项目。" },
      { label: "测试结果", value: "给出当前能力阶段、适合课程、练习任务和推荐学习节奏。" },
    ],
    actions: ["生成学习路线", "保存学习档案"],
  },
  course: {
    mode: "detail" as const,
    eyebrow: "课程详情",
    title: "课程详情",
    desc: "课程内容围绕视频讲解、案例拆解、工具练习和实训任务组织。",
    tags: ["课程", "任务", "学习记录"],
    details: [
      { label: "课程内容", value: "核心概念、工具操作、真实案例和可复用的方法模板。" },
      { label: "实训练习", value: "每门课配套一个小任务，帮助用户把知识变成作品或项目片段。" },
      { label: "学习记录", value: "完成学习与练习后，可将成果和学习进度保存为个人学习记录。" },
    ],
    actions: ["查看课程内容", "查看配套练习", "查看完成证明"],
  },
  task: {
    mode: "detail" as const,
    eyebrow: "实训任务",
    title: "实训任务",
    desc: "通过课程作业、项目练习和挑战赛，把学到的方法变成作品、项目或行业方案。",
    tags: ["实训", "成果展示", "等级"],
    details: [
      { label: "任务类型", value: "课程作业、实训项目、挑战赛任务、企业命题。" },
      { label: "成果展示", value: "优秀成果可进入社区风采、内容创作展示或项目机会推荐。" },
      { label: "作品标准", value: "作品需要说明目标、工具、过程、成果和可复用价值。" },
    ],
    actions: ["查看任务说明", "查看作品标准", "查看示例"],
  },
  certificate: {
    mode: "detail" as const,
    eyebrow: "证书等级",
    title: "证书与能力等级",
    desc: "用学习记录、能力阶段说明和品牌认证资料路径，帮助用户梳理学习进度。",
    tags: ["学习记录", "能力阶段", "认证资料"],
    details: [
      { label: "学习记录", value: "课程、任务或打卡完成后，可保存对应的学习与成果记录。" },
      { label: "能力等级", value: "L0-L5 记录用户从认知到共创导师的成长阶段。" },
      { label: "品牌认证路径", value: "整理华为、科大讯飞、NVIDIA、阿里云、百度飞桨等方向的学习要求和准备材料。" },
      { label: "学习价值", value: "学习记录可用于回看个人成长、整理作品与准备后续学习材料。" },
    ],
    actions: ["查看等级含义", "查看认证路径", "查看学习证明"],
  },
  colearn: {
    mode: "detail" as const,
    eyebrow: "共学空间",
    title: "共学空间",
    desc: "和同伴一起完成课程、打卡、项目练习和阶段复盘，让学习更容易坚持。",
    tags: ["自习室", "学习搭子", "共学营"],
    details: [
      { label: "AI自习室", value: "每天固定主题，一起完成课程学习、工具练习和复盘记录。" },
      { label: "学习搭子", value: "按目标、时间和能力阶段匹配同伴，相互提醒和交流经验。" },
      { label: "共学营", value: "围绕一条路径或一门课程开营，周期完成任务和成果展示。" },
    ],
    actions: ["查看共学方式", "寻找学习搭子", "查看打卡任务"],
  },
};
