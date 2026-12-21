import { type PageNavTab } from "../components/PageNav";

export const TABS: PageNavTab[] = [
  {
    id: "paths", label: "学习路径",
    children: [
      { id: "ai-intro", label: "AI入门路径", desc: "零基础入门AI概念与工具使用", children: [{ id: "basics", label: "AI基础认知" }, { id: "tools-exp", label: "工具体验" }, { id: "prompt-intro", label: "Prompt入门" }] },
      { id: "ai-create", label: "AI内容创作路径", desc: "掌握AIGC内容创作全流程", children: [{ id: "text-create", label: "文字创作" }, { id: "image-create", label: "图像创作" }, { id: "video-create", label: "视频创作" }] },
      { id: "agent-practice", label: "Agent实践路径", desc: "从使用到构建智能体", children: [{ id: "agent-use", label: "Agent使用" }, { id: "agent-dev", label: "Agent开发" }, { id: "agent-deploy", label: "部署与优化" }] },
      { id: "ai-coding", label: "AI编程路径", desc: "AI辅助编程与全栈开发", children: [{ id: "vibe-coding", label: "Vibe Coding" }, { id: "ai-dev-tools", label: "AI编程工具" }, { id: "fullstack", label: "全栈项目实战" }] },
      { id: "hw-practice", label: "硬件实践路径", desc: "机器人与无人机AI应用", children: [{ id: "robot-basics", label: "机器人基础" }, { id: "drone-basics", label: "无人机入门" }, { id: "edge-ai", label: "边缘AI实践" }] },
    ],
  },
  {
    id: "courses", label: "课程中心",
    children: [
      { id: "free-courses", label: "免费课程", children: [{ id: "intro-free", label: "入门免费课" }, { id: "tool-free", label: "工具使用课" }] },
      { id: "paid-courses", label: "付费课程", children: [{ id: "advanced", label: "进阶课程" }, { id: "master-class", label: "精品课程" }] },
      { id: "live-courses", label: "直播课", children: [{ id: "upcoming-live", label: "即将开播" }, { id: "course-replay", label: "往期直播" }] },
      { id: "text-tutorials", label: "图文教程", desc: "图文并茂的快速上手教程" },
      { id: "projects", label: "实战项目", children: [{ id: "beginner-proj", label: "入门项目" }, { id: "advanced-proj", label: "进阶项目" }, { id: "challenge-proj", label: "挑战项目" }] },
    ],
  },
  {
    id: "camps", label: "实训营",
    children: [
      { id: "online-camp", label: "线上实训", children: [{ id: "short-camp", label: "短期集训" }, { id: "long-camp", label: "长期养成" }] },
      { id: "offline-camp", label: "线下实训", children: [{ id: "camp-shenzhen", label: "深圳营" }, { id: "camp-other", label: "其他城市" }] },
      { id: "enterprise-camp", label: "企业定制实训", desc: "为企业团队定制的AI实训方案" },
    ],
  },
  {
    id: "competitions", label: "竞赛挑战",
    children: [
      { id: "aigc-comp", label: "AIGC创作赛", children: [{ id: "image-comp", label: "图像创作赛" }, { id: "video-comp", label: "视频创作赛" }, { id: "story-comp", label: "故事创作赛" }] },
      { id: "agent-comp", label: "智能体开发赛", children: [{ id: "tool-agent-comp", label: "工具型Agent赛" }, { id: "app-agent-comp", label: "应用型Agent赛" }] },
      { id: "hardware-comp", label: "硬件实践赛", children: [{ id: "robot-comp", label: "机器人赛" }, { id: "drone-comp", label: "无人机赛" }] },
      { id: "knowledge-comp", label: "知识竞赛", desc: "AI知识与应用能力测评赛" },
    ],
  },
  {
    id: "outcomes", label: "学习成果",
    children: [
      { id: "great-works", label: "优秀作业", desc: "学员优秀课程作业展示" },
      { id: "camp-outcomes", label: "实训成果", desc: "实训营产出的项目与作品" },
      { id: "award-works", label: "获奖作品", desc: "竞赛中脱颖而出的优秀作品" },
      { id: "certificates", label: "完成证明", desc: "课程与实训完成证书展示" },
    ],
  },
  {
    id: "partners", label: "校企合作",
    children: [
      { id: "training-base", label: "实训基地", desc: "合作学校与实训场所" },
      { id: "internship", label: "企业实习", children: [{ id: "tech-intern", label: "科技企业" }, { id: "media-intern", label: "内容机构" }] },
      { id: "course-coop", label: "课程共建", desc: "与院校共建课程体系" },
      { id: "certification", label: "联合认证", desc: "产学研合作认证体系" },
    ],
  },
];

// ─── Data ─────────────────────────────────────────────────────────────────────

export const LEARNING_PATHS = [
  {
    id: 1, title: "AI入门路径",
    target: "零基础 / 想了解AI的人",
    goal: "理解AI概念，能使用主流AI工具",
    output: "完成一个AI生成内容作品",
    difficulty: "入门", color: "#14D1A0",
    steps: ["AI基础认知", "主流工具体验", "Prompt入门", "第一件作品"],
    enrolled: "3.2k",
  },
  {
    id: 2, title: "AI内容创作路径",
    target: "创作者 / 自媒体 / 学生",
    goal: "掌握AI辅助创作工具与工作流",
    output: "独立完成一套AI内容生产系统",
    difficulty: "初级", color: "#a78bfa",
    steps: ["内容策划", "AI文案生成", "图像与视频", "工作流搭建"],
    enrolled: "2.1k",
  },
  {
    id: 3, title: "Agent实践路径",
    target: "开发者 / 产品经理",
    goal: "构建并部署一个实用的AI Agent",
    output: "发布Agent作品并获得用户反馈",
    difficulty: "中级", color: "#60a5fa",
    steps: ["Agent概念", "工具组合", "Skill调用", "部署与发布"],
    enrolled: "1.4k",
  },
  {
    id: 4, title: "AI编程路径",
    target: "程序员 / 技术爱好者",
    goal: "用AI辅助完成完整项目开发",
    output: "完成一个有实际功能的AI应用",
    difficulty: "中级", color: "#34d399",
    steps: ["AI辅助编程", "API调用", "项目架构", "上线发布"],
    enrolled: "980",
  },
  {
    id: 5, title: "硬件实践路径",
    target: "创客 / 工程师 / 硬件爱好者",
    goal: "掌握AI与硬件结合的基本方法",
    output: "完成一个软硬件融合的AI项目",
    difficulty: "进阶", color: "#fb923c",
    steps: ["硬件入门", "AI模型部署", "传感器与控制", "项目集成"],
    enrolled: "620",
  },
];

export const COURSES = [
  {
    id: 1, title: "Prompt工程实战：从入门到精通",
    level: "入门", target: "所有人", method: "视频课程",
    lessons: 12, hours: "6h", status: "planned", statusLabel: "资料示例",
    tags: ["Prompt", "实战"], goal: "建立可复用的提示词结构，并完成一次实际任务练习", prerequisite: "无需技术基础；准备一个学习、工作或创作中的真实问题", outcome: "一份可复用的提示词模板与练习记录", completion: "完成四个模块的练习，并保留一份可复用模板、一次输入输出记录和复盘说明。", outline: ["提示词结构", "角色与上下文", "多轮优化", "任务复盘"],
    cover: "https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=600&h=400&fit=crop",
  },
  {
    id: 2, title: "ComfyUI工作流搭建完全指南",
    level: "初级", target: "AIGC创作者", method: "图文+视频",
    lessons: 18, hours: "9h", status: "planned", statusLabel: "资料示例",
    tags: ["ComfyUI", "工作流"], goal: "理解节点式图像工作流，并搭建一条可复用的视觉生产流程", prerequisite: "建议先了解基础图像生成概念，并准备参考图或创作主题", outcome: "一条可复用的工作流与一组视觉练习", completion: "完成一条工作流、保留关键节点说明，并整理一组输入与成图对照。", outline: ["节点与模型", "参考图控制", "工作流搭建", "成图整理"],
    cover: "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?w=600&h=400&fit=crop",
  },
  {
    id: 3, title: "LangChain构建AI应用实战",
    level: "中级", target: "开发者", method: "代码实战",
    lessons: 24, hours: "16h", status: "planned", statusLabel: "资料示例",
    tags: ["LangChain", "Python"], goal: "用代码组织模型、资料和工具，完成一个小型 AI 应用原型", prerequisite: "建议具备 Python 基础，并准备本地开发环境", outcome: "一个可运行的应用原型与代码说明", completion: "完成可运行原型，附上运行步骤、资料来源和一项可复现的测试结果。", outline: ["应用结构", "模型调用", "资料与工具", "原型部署"],
    cover: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=600&h=400&fit=crop",
  },
  {
    id: 4, title: "AI短视频脚本创作系统",
    level: "初级", target: "自媒体 / 创作者", method: "视频课程",
    lessons: 10, hours: "5h", status: "planned", statusLabel: "资料示例",
    tags: ["短视频", "内容创作"], goal: "把选题、脚本和分镜组织成可继续制作的短视频方案", prerequisite: "准备一个选题、目标受众或已有素材", outcome: "一份短视频脚本与分镜练习", completion: "完成一个明确受众的选题、脚本和分镜，并说明下一步制作计划。", outline: ["选题与受众", "脚本结构", "分镜规划", "复盘优化"],
    cover: "https://images.unsplash.com/photo-1589903308904-1010c2294adc?w=600&h=400&fit=crop",
  },
  {
    id: 5, title: "机器人控制与AI视觉入门",
    level: "进阶", target: "工程师 / 创客", method: "线下+视频",
    lessons: 20, hours: "40h", status: "planned", statusLabel: "资料示例",
    tags: ["机器人", "计算机视觉"], goal: "理解机器人控制与视觉任务的基本协作方式", prerequisite: "建议有基础编程或硬件实践经验，并遵守设备安全要求", outcome: "一份机器人视觉任务方案或实验记录", completion: "完成安全检查、记录一次视觉或控制实验，并写明设备、条件、结果与风险。", outline: ["设备与安全", "视觉基础", "控制任务", "项目集成"],
    cover: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=600&h=400&fit=crop",
  },
  {
    id: 6, title: "行业AI应用落地方法论",
    level: "中级", target: "企业从业者 / 管理者", method: "直播课",
    lessons: 8, hours: "8h", status: "planned", statusLabel: "资料示例",
    tags: ["行业应用", "落地"], goal: "从业务问题出发，整理一份 AI 应用的试点方案", prerequisite: "准备一个所在行业的真实业务问题或流程", outcome: "一份场景分析与试点方案草稿", completion: "完成问题定义、可用资料盘点、试点范围和一项可衡量的结果指标。", outline: ["问题界定", "工具与数据", "试点设计", "结果复盘"],
    cover: "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=600&h=400&fit=crop",
  },
];

export const CAMPS = [
  {
    id: 1, title: "AI内容创作实训营 · 第二期",
    type: "线上实训", duration: "4周",
    date: "2026-07-20", location: "线上",
    target: "创作者 / 自媒体",
    tasks: ["每周作品挑战", "工作流搭建", "导师点评", "结营作品展"],
    status: "planned", statusLabel: "计划示例",
    accent: "#a78bfa",
  },
  {
    id: 2, title: "机器人实践营 · 深圳站",
    type: "线下实训", duration: "3天",
    date: "2026-08-02", location: "深圳·南山",
    target: "创客 / 学生 / 工程师",
    tasks: ["硬件组装", "AI模型烧录", "实战挑战赛", "成果展示"],
    status: "planned", statusLabel: "计划示例",
    accent: "#fb923c",
  },
  {
    id: 3, title: "Agent应用开发实训 · 企业专场",
    type: "定制实训", duration: "2天",
    date: "2026-08-15", location: "可定制",
    target: "企业团队 / 开发者",
    tasks: ["需求分析", "Agent设计", "工具集成", "企业场景部署"],
    status: "planned", statusLabel: "计划示例",
    accent: "#60a5fa",
  },
];

export const COMPETITIONS = [
  {
    id: 1, title: "AI作品创作挑战赛 · 第三届",
    type: "AIGC创作赛", date: "截至 2026-07-20",
    status: "planned", statusLabel: "计划示例",
    prize: "精选展示 + 合作资源", target: "学生 / 创作者",
    cover: "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?w=900&h=500&fit=crop",
  },
  {
    id: 2, title: "Agent应用开发马拉松",
    type: "智能体开发赛", date: "截至 2026-07-28",
    status: "planned", statusLabel: "计划示例",
    prize: "奖金 + 合作资源对接", target: "开发者 / 产品经理",
    cover: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=900&h=500&fit=crop",
  },
  {
    id: 3, title: "机器人 × AI 创客挑战赛",
    type: "智能硬件实践赛", date: "截至 2026-08-10",
    status: "planned", statusLabel: "计划示例",
    prize: "设备资源 + 展示机会", target: "创客 / 学生 / 工程师",
    cover: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=900&h=500&fit=crop",
  },
];

export const OUTCOMES = [
  {
    id: 1, author: "CreatorX", avatar: "https://api.dicebear.com/9.x/shapes/svg?seed=creatorx",
    title: "AI驱动的多平台内容生产系统", type: "工作流作品",
    path: "AI内容创作路径", badge: "精选",
    cover: "https://images.unsplash.com/photo-1589903308904-1010c2294adc?w=600&h=400&fit=crop",
  },
  {
    id: 2, author: "DevMaster", avatar: "https://api.dicebear.com/9.x/shapes/svg?seed=devmaster",
    title: "个人知识管理Agent系统", type: "Agent应用",
    path: "Agent实践路径", badge: "精选",
    cover: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=600&h=400&fit=crop",
  },
  {
    id: 3, author: "MakerZhang", avatar: "https://api.dicebear.com/9.x/shapes/svg?seed=makerzhang",
    title: "AI视觉巡线机器人", type: "硬件实践",
    path: "硬件实践路径", badge: "优秀",
    cover: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=600&h=400&fit=crop",
  },
  {
    id: 4, author: "EduBuilder", avatar: "https://api.dicebear.com/9.x/shapes/svg?seed=edubuilder",
    title: "小学数学AI辅导系统", type: "Agent应用",
    path: "AI编程路径", badge: "优秀",
    cover: "https://images.unsplash.com/photo-1509228627152-72ae9ae6848d?w=600&h=400&fit=crop",
  },
];

export const PARTNERS = [
  { id: 1, name: "高校实训合作方向", type: "合作方向示例", desc: "可围绕课程共建、学生实践与成果展示组织合作。", color: "#14D1A0" },
  { id: 2, name: "机器人企业实训方向", type: "合作方向示例", desc: "可围绕设备、项目任务与工程实践组织合作。", color: "#60a5fa" },
  { id: 3, name: "内容机构实习方向", type: "合作方向示例", desc: "可围绕内容创作实践与作品展示组织合作。", color: "#a78bfa" },
  { id: 4, name: "AI教育课程方向", type: "合作方向示例", desc: "可围绕行业 AI 应用课程与学习任务组织合作。", color: "#fb923c" },
];
