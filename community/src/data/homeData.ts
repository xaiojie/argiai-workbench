import {
  type Activity,
  type Capability,
  type EntryCard,
  type LearningPath,
  type Opportunity,
  type Work,
} from "./productTypes";

export const ASSISTANT_PRESET_QUESTIONS = [
  "我想从零开始学 AI",
  "我想做一个 AI 作品",
  "最近有什么活动可以参加",
  "根据我的情况推荐下一步",
  "我想了解机器人 / 智能硬件",
  "我想找项目或合作机会",
];

export const FEATURED_ACTIVITIES: Activity[] = [
  {
    id: 1,
    title: "AI作品创作挑战赛 · 第三届",
    type: "AIGC创作赛",
    targetUsers: ["学生", "创作者", "AI入门用户"],
    deadline: "2026-07-20",
    status: "registration",
    statusLabel: "内容示例",
    recommendReason: "展示面向创作者的挑战赛信息结构与可准备的作品方向。",
    cover:
      "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?w=900&h=500&fit=crop",
  },
  {
    id: 2,
    title: "Agent应用开发马拉松",
    type: "智能体开发赛",
    targetUsers: ["开发者", "AI爱好者"],
    deadline: "2026-07-28",
    status: "upcoming",
    statusLabel: "内容示例",
    recommendReason: "展示面向开发者的实战主题与学习任务组织方式。",
    cover:
      "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=900&h=500&fit=crop",
  },
  {
    id: 3,
    title: "机器人 × AI 创客挑战赛",
    type: "智能硬件实践赛",
    targetUsers: ["创客", "学生", "工程师"],
    deadline: "2026-08-10",
    status: "registration",
    statusLabel: "内容示例",
    recommendReason: "结合软件与硬件，探索AI与机器人融合的前沿方向。",
    cover:
      "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=900&h=500&fit=crop",
  },
];

export const FEATURED_WORKS: Work[] = [
  {
    id: 1,
    title: "赛博都市：文生图工作流实录",
    author: "陈望",
    authorAvatar: "https://api.dicebear.com/9.x/shapes/svg?seed=chenwang",
    type: "文化视觉",
    tools: ["文生图", "节点工作流"],
    relatedTag: "未来社会",
    featured: true,
    cover:
      "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?w=600&h=400&fit=crop",
  },
  {
    id: 2,
    title: "迷失数字城：第一支预告",
    author: "陆青",
    authorAvatar: "https://api.dicebear.com/9.x/shapes/svg?seed=luqing",
    type: "AI 短剧 / 视频",
    tools: ["分镜脚本", "视频生成"],
    relatedTag: "城市青年",
    featured: true,
    cover:
      "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=600&h=400&fit=crop",
  },
  {
    id: 3,
    title: "城市节奏 Vol.1",
    author: "许音",
    authorAvatar: "https://api.dicebear.com/9.x/shapes/svg?seed=xuyin",
    type: "AI 音乐 / 声音",
    tools: ["声音草图", "影像配乐"],
    relatedTag: "人文科技",
    featured: true,
    cover:
      "https://images.unsplash.com/photo-1589903308904-1010c2294adc?w=600&h=400&fit=crop",
  },
  {
    id: 4,
    title: "晨曦：一个数字角色的表达练习",
    author: "林叙",
    authorAvatar: "https://api.dicebear.com/9.x/shapes/svg?seed=linxu",
    type: "数字人 IP",
    tools: ["角色设定", "口播脚本"],
    relatedTag: "未来社会",
    featured: false,
    cover:
      "https://images.unsplash.com/photo-1509228627152-72ae9ae6848d?w=600&h=400&fit=crop",
  },
];

export const LEARNING_PATHS: LearningPath[] = [
  {
    id: 1,
    title: "AI入门精选",
    targetUsers: "零基础 / 想了解AI的人",
    goal: "理解AI概念，能使用主流AI工具",
    output: "完成一个AI生成内容作品",
    difficulty: "入门",
    accentColor: "#14D1A0",
  },
  {
    id: 2,
    title: "AI内容创作精选",
    targetUsers: "创作者 / 自媒体 / 学生",
    goal: "掌握AI辅助创作工具与工作流",
    output: "独立完成一套AI内容生产系统",
    difficulty: "初级",
    accentColor: "#a78bfa",
  },
  {
    id: 3,
    title: "Agent应用精选",
    targetUsers: "开发者 / 产品经理",
    goal: "构建并部署一个实用的AI Agent",
    output: "发布Agent作品并获得用户反馈",
    difficulty: "中级",
    accentColor: "#60a5fa",
  },
  {
    id: 4,
    title: "AI编程精选",
    targetUsers: "程序员 / 技术爱好者",
    goal: "用AI辅助完成完整项目开发",
    output: "完成一个有实际功能的AI应用",
    difficulty: "中级",
    accentColor: "#34d399",
  },
  {
    id: 5,
    title: "机器人 / 智能硬件实践",
    targetUsers: "创客 / 工程师 / 硬件爱好者",
    goal: "掌握AI与硬件结合的基本方法",
    output: "完成一个软硬件融合的AI项目",
    difficulty: "进阶",
    accentColor: "#fb923c",
  },
];

export const AI_CAPABILITIES: Capability[] = [
  {
    id: 1,
    name: "DeepSeek × 学习助理路径",
    type: "大模型",
    scenario: "围绕学习问答、资料整理和代码辅助，形成入门到实战的模型使用路径",
    targetUsers: "学生 / 教师 / 开发者",
    threshold: "可查看学习问答、资料整理和代码辅助的使用场景",
    status: "available",
    statusLabel: "精选",
  },
  {
    id: 2,
    name: "Coze / Dify 智能体工作流",
    type: "Agent",
    scenario: "用智能体和工作流完成客服、内容生成、资料问答和任务自动化",
    targetUsers: "产品经理 / 开发者 / 运营",
    threshold: "可查看客服、内容生成、资料问答和任务自动化的案例",
    status: "trial",
    statusLabel: "资料收录",
  },
  {
    id: 3,
    name: "Runway / 可灵 AI 视频创作",
    type: "内容创作",
    scenario: "围绕短片、数字人和课程视频整理创作方向与公开资料",
    targetUsers: "创作者 / 内容机构 / 学生",
    threshold: "可查看短片、广告、数字人和课程视频的创作方向",
    status: "available",
    statusLabel: "内容示例",
  },
  {
    id: 4,
    name: "DJI / NVIDIA Jetson 硬件实践",
    type: "智能硬件",
    scenario: "围绕机器人、无人机和边缘算力整理实践场景与公开资料",
    targetUsers: "创客 / 工程师 / 学校",
    threshold: "可按机器人、无人机与边缘算力的实践场景浏览资料",
    status: "planned",
    statusLabel: "资料收录",
  },
];

export const OPPORTUNITIES: Opportunity[] = [
  {
    id: 1,
    title: "AI传媒与内容创作者共建计划",
    type: "内容共创",
    publisher: "Argi AI平台",
    targetUsers: "AI博主 / 内容机构 / 教师 / 领域专家",
    recommendReason: "共建栏目、测评、案例和活动报道，沉淀社区第一批高质量内容。",
  },
  {
    id: 2,
    title: "智能硬件实训与城市活动合作",
    type: "硬件实训",
    publisher: "Argi AI平台 · 硬件实践",
    targetUsers: "机器人厂商 / 学校 / 创客团队",
    recommendReason: "围绕机器人、无人机和边缘 AI，联合组织实训、赛事和作品展示。",
  },
  {
    id: 3,
    title: "学校 AI 课程与训练营共建",
    type: "教育合作",
    publisher: "Argi AI平台 · 教育共建",
    targetUsers: "教师 / 教育机构 / 课程开发者",
    recommendReason: "整理 AI 通识课、Agent 实战课、AIGC 创作课和线下实训的共建方向。",
  },
];

export const COMMUNITY_ENTRIES: EntryCard[] = [
  {
    iconKey: "trophy",
    title: "参加活动",
    desc: "浏览活动资料与参与方向",
    color: "#14D1A0",
    bg: "rgba(20,209,160,0.1)",
  },
  {
    iconKey: "sparkles",
    title: "整理作品资料",
    desc: "记录作品、署名与使用范围",
    color: "#a78bfa",
    bg: "rgba(167,139,250,0.1)",
  },
  {
    iconKey: "users",
    title: "浏览共创方向",
    desc: "了解创作者、开发者和教师的协作方向",
    color: "#60a5fa",
    bg: "rgba(96,165,250,0.1)",
  },
  {
    iconKey: "book",
    title: "整理知识资料",
    desc: "记录学习内容与教学资源线索",
    color: "#34d399",
    bg: "rgba(52,211,153,0.1)",
  },
  {
    iconKey: "graduation",
    title: "了解创作者与导师方向",
    desc: "浏览作品、课程与能力展示方向",
    color: "#fb923c",
    bg: "rgba(251,146,60,0.1)",
  },
];
