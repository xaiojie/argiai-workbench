export type LearningModuleId = "assessment" | "goals" | "resources" | "camps" | "competitions";

export type LearningResourceCategory = "foundation" | "skills" | "certification" | "industry";

export type LearningResource = {
  slug: string;
  title: string;
  provider: string;
  category: LearningResourceCategory;
  level: string;
  format: "视频课程" | "学习模块" | "学习路径" | "认证准备" | "教程与案例";
  duration: string;
  summary: string;
  outcomes: string[];
  outline: string[];
  tags: string[];
  sourceUrl: string;
  sourceLabel: string;
  imageUrl?: string;
  imageAlt?: string;
  checkedAt: string;
};

export const LEARNING_CATEGORY_LABELS: Record<LearningResourceCategory, string> = {
  foundation: "AI基础能力",
  skills: "工具与专项技能",
  certification: "专业考试与认证准备",
  industry: "职业与行业应用",
};

// 原型内容只引用外部官方页面；标题、时长和学习目标均以来源页在 2026-07-20 的公开信息为准。
export const OFFICIAL_LEARNING_RESOURCES: LearningResource[] = [
  {
    slug: "google-ai-essentials",
    title: "Google AI Essentials",
    provider: "Google",
    category: "foundation",
    level: "零基础",
    format: "视频课程",
    duration: "少于 5 小时 · 5 个模块",
    summary: "面向没有技术背景的学习者，涵盖 AI 基础、效率工具、提示词、负责任使用和持续学习。",
    outcomes: ["建立基础 AI 使用判断", "完成提示词与工作任务练习", "理解负责任使用的基本边界"],
    outline: ["Introduction to AI", "Maximize Productivity With AI Tools", "Discover the Art of Prompting", "Use AI Responsibly", "Stay Ahead of the AI Curve"],
    tags: ["AI素养", "提示词", "工作效率"],
    sourceUrl: "https://grow.google/ai-essentials/",
    sourceLabel: "Google 官方课程页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "microsoft-generative-ai-agents",
    title: "Introduction to generative AI and agents",
    provider: "Microsoft Learn",
    category: "foundation",
    level: "入门",
    format: "学习模块",
    duration: "7 个单元",
    summary: "从生成式 AI、LLM、提示词到智能体概念，适合作为有一点 AI 概念基础后的系统梳理。",
    outcomes: ["理解生成式 AI 与 LLM 基础", "知道什么是有效提示词", "能描述智能体的基本概念"],
    outline: ["Introduction", "Large language models", "Prompts", "AI agents", "Explore generative AI", "Module assessment"],
    tags: ["生成式AI", "LLM", "智能体"],
    sourceUrl: "https://learn.microsoft.com/en-us/training/modules/fundamentals-generative-ai/",
    sourceLabel: "Microsoft Learn 官方模块",
    checkedAt: "2026-07-20",
  },
  {
    slug: "openai-ai-foundations",
    title: "AI Foundations",
    provider: "OpenAI Academy",
    category: "foundation",
    level: "初学者",
    format: "学习路径",
    duration: "以官方当前安排为准",
    summary: "围绕 AI、语言模型和 ChatGPT 基础，练习给出清晰指令、补充上下文、审阅输出并负责任地用于日常工作。",
    outcomes: ["建立清晰提问习惯", "能补充任务上下文", "能审阅并改进输出"],
    outline: ["AI 与语言模型基础", "清晰指令", "有效上下文", "输出审阅", "负责任使用"],
    tags: ["ChatGPT", "基础", "工作方法"],
    sourceUrl: "https://academy.openai.com/",
    sourceLabel: "OpenAI Academy 官方课程页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "microsoft-genai-beginners",
    title: "Generative AI for Beginners",
    provider: "Microsoft Learn",
    category: "skills",
    level: "入门到初级",
    format: "视频课程",
    duration: "18 节课",
    summary: "由 Microsoft Cloud Advocates 制作的生成式 AI 应用入门课程，提供连续课程与配套代码资源。",
    outcomes: ["理解生成式 AI 应用的组成", "跟随连续课程学习", "查看配套代码与材料"],
    outline: ["生成式 AI 与 LLM", "应用场景", "连续课程", "配套代码资源"],
    tags: ["视频", "生成式AI", "应用开发"],
    sourceUrl: "https://learn.microsoft.com/en-us/shows/generative-ai-for-beginners/",
    sourceLabel: "Microsoft Learn 官方课程页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "agentic-ai-dlai",
    title: "Agentic AI",
    provider: "DeepLearning.AI",
    category: "skills",
    level: "中级",
    format: "视频课程",
    duration: "7 小时 45 分 · 31 节视频",
    summary: "面向具备 Python 与 LLM/API 基础的开发者，系统学习反思、工具使用、规划和多智能体等工作流设计模式。",
    outcomes: ["拆解可执行的智能体工作流", "理解工具调用与评估", "完成代码示例与练习"],
    outline: ["Agentic workflows", "Reflection", "Tool use", "Planning", "Multi-agent workflows", "Evaluation"],
    tags: ["智能体", "Python", "工作流"],
    sourceUrl: "https://www.deeplearning.ai/courses/agentic-ai",
    sourceLabel: "DeepLearning.AI 官方课程页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "google-ai-professional-certificate",
    title: "Google AI Professional Certificate",
    provider: "Google",
    category: "certification",
    level: "基础到进阶",
    format: "认证准备",
    duration: "7 门课程 · 每门约 1 小时",
    summary: "由七门课程组成，覆盖 AI 基础、提示词、研究、规划和工作应用；完成要求与可用地区以官方页面为准。",
    outcomes: ["按课程体系组织学习", "完成多项工作实践活动", "了解官方证书获取条件"],
    outline: ["AI Fundamentals", "Brainstorming and Planning", "Research and Insights", "以官方课程大纲为准"],
    tags: ["职业发展", "认证", "工作应用"],
    sourceUrl: "https://grow.google/ai-professional/",
    sourceLabel: "Google 官方证书页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "microsoft-ai-900",
    title: "Microsoft Certified: Azure AI Fundamentals",
    provider: "Microsoft",
    category: "certification",
    level: "AI 职业入门",
    format: "认证准备",
    duration: "以考试与地区安排为准",
    summary: "AI-900 面向 AI 解决方案开发职业起点，覆盖 AI 工作负载、机器学习、计算机视觉、NLP 和生成式 AI 的基础概念。",
    outcomes: ["判断是否适合参加 AI-900", "了解需要覆盖的能力范围", "进入官方考试与准备页面"],
    outline: ["AI 工作负载", "机器学习基础", "计算机视觉", "自然语言处理", "生成式 AI 工作负载"],
    tags: ["AI-900", "Azure", "认证"],
    sourceUrl: "https://learn.microsoft.com/en-us/credentials/certifications/azure-ai-fundamentals/",
    sourceLabel: "Microsoft 官方认证页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "google-small-business-ai",
    title: "AI training and tools for small businesses",
    provider: "Google",
    category: "industry",
    level: "经营者与小团队",
    format: "教程与案例",
    duration: "按专题选择",
    summary: "围绕客服、营销、财务分析和业务策略，提供面向小企业的 AI 教程、实践建议与工作坊信息。",
    outcomes: ["从业务问题选择 AI 场景", "查看营销、运营与策略专题", "形成可复用提示词和工作方法"],
    outline: ["Marketing", "Operations & Training", "Business Strategy", "Live Workshops", "Small Business Resource Hub"],
    tags: ["企业应用", "运营", "案例"],
    sourceUrl: "https://grow.google/ai-for-small-businesses/",
    sourceLabel: "Google 官方资源页",
    checkedAt: "2026-07-20",
  },
];

export type PracticeAssessment = {
  id: string;
  title: string;
  desc: string;
  evidence: string;
  tags: string[];
};

export const ASSESSMENT_PROTOTYPE: PracticeAssessment[] = [
  { id: "brief", title: "把模糊问题说清楚", desc: "面对一个真实需求，先判断目标、限制、已有材料和需要交付什么。", evidence: "一段任务说明与完成标准", tags: ["任务判断", "表达"] },
  { id: "context", title: "给出足够的上下文", desc: "让 AI 理解对象、语气、边界和已有事实，而不是只给一句模糊指令。", evidence: "一份可复用的上下文卡", tags: ["上下文", "提示词"] },
  { id: "method", title: "选择合适的方法", desc: "判断该直接对话、查资料、调用工具，还是拆成几个小任务。", evidence: "一张方法选择说明", tags: ["工具判断", "任务拆解"] },
  { id: "review", title: "核验并改进结果", desc: "判断输出是否可靠、哪里需要补证据、怎样进行下一轮修改。", evidence: "一次结果核验与修改记录", tags: ["核验", "复盘"] },
];

export const GOAL_STARTERS = [
  { id: "create", title: "完成一个内容作品", desc: "例如短片脚本、视觉作品、音乐或数字人项目。", next: "选一份创作课程或实践材料" },
  { id: "build", title: "做出一个 AI 小工具", desc: "从一个真实工作问题开始，做出能演示的原型。", next: "看工具与专项技能资源" },
  { id: "compete", title: "准备一场 AI 或机器人赛事", desc: "从赛题、规则、工具和阶段任务开始准备。", next: "查看赛事准备包" },
  { id: "career", title: "准备职业或认证方向", desc: "把需要学习的能力、资料和练习安排清楚。", next: "浏览认证准备资源" },
];

export const CAMP_MODELS = [
  {
    slug: "campus-base",
    title: "高校与基地实训",
    eyebrow: "面向学校与基地",
    summary: "把课程、实验室、设备、安全要求和项目任务组织成可交付的实训。",
    required: ["适合对象与前置条件", "营期地点、时间与现场安全要求", "课程包、任务包、导师与设备清单", "明确的完成方式与学习记录"],
    connectsTo: "可从课程、硬件资料与竞赛准备进入；完成记录回到个人中心。",
  },
  {
    slug: "regional",
    title: "区域联合实训",
    eyebrow: "多校与产业协同",
    summary: "由平台统一组织品牌、课程与线上运营，线下由学校、基地和企业共同交付。",
    required: ["联合组织与职责边界", "区域、营期与容量", "统一课程和任务标准", "线上准备、线下交付与成果归档"],
    connectsTo: "适合形成区域专题页，再落到具体营期详情与申请页。",
  },
  {
    slug: "enterprise",
    title: "企业场景实训",
    eyebrow: "围绕真实工作问题",
    summary: "把工具、案例、设备或业务流程转为可完成、可复盘的训练任务。",
    required: ["真实问题与资料范围", "可使用的工具或设备", "阶段任务与辅导方式", "成果交付与保密边界"],
    connectsTo: "可连接职业与行业应用资源，不在学习页伪装成已经开放的企业项目。",
  },
];

export const OFFICIAL_COMPETITIONS = [
  {
    slug: "robomaster",
    title: "RoboMaster University Championship",
    provider: "RoboMaster / DJI",
    category: "机器人与智能硬件",
    summary: "官方页面提供参赛指南、规则与资源入口；适合作为“赛题—设备—技术检查—团队协作”准备包的参考。",
    preparation: ["规则与版本", "参赛手册", "设备与技术资料", "阶段技术检查"],
    sourceUrl: "https://www.robomaster.com/en-US/robo/rm",
    sourceLabel: "RoboMaster 官方赛事页",
    checkedAt: "2026-07-20",
  },
  {
    slug: "huawei-ict",
    title: "Huawei ICT Competition",
    provider: "Huawei",
    category: "AI 与 ICT 应用",
    summary: "官方赛事以学院、课程、认证与竞赛结合为特点；可参考其“学习体系—区域赛—决赛”的组织方式。",
    preparation: ["赛道与规则", "课程与实验资源", "认证与能力准备", "区域训练组织"],
    sourceUrl: "https://www.huawei.com/en/news/2026/6/ict-competition-global",
    sourceLabel: "华为官方赛事信息",
    checkedAt: "2026-07-20",
  },
  {
    slug: "google-solution-challenge",
    title: "Google Solution Challenge",
    provider: "Google Developers",
    category: "产品与社会创新",
    summary: "面向学生团队的项目型挑战，提供资源中心、案例、设计与技术学习材料；适合参考作品型赛事的准备包。",
    preparation: ["项目方向与规则", "Design Sprint 与案例", "技术学习资源", "作品展示与评审准备"],
    sourceUrl: "https://developers.google.com/community/gdsc-solution-challenge/resources",
    sourceLabel: "Google Developers 官方资源中心",
    checkedAt: "2026-07-20",
  },
  {
    slug: "kaggle",
    title: "Kaggle Competitions",
    provider: "Kaggle",
    category: "数据与 AI 应用",
    summary: "竞赛、数据集、公开 Notebook 和学习内容在同一平台；适合参考公开资料、实践与社区协作如何围绕挑战组织。",
    preparation: ["竞赛规则与评估方式", "数据与 Notebook", "学习课程", "讨论与复盘"],
    sourceUrl: "https://www.kaggle.com/competitions",
    sourceLabel: "Kaggle 官方赛事页",
    checkedAt: "2026-07-20",
  },
];
