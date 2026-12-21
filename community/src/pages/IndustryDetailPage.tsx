import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Heart,
  Layers3,
  MapPin,
  MessageSquareText,
  PackageCheck,
  PlayCircle,
  Route,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = {
  config: V2PageConfig;
  onBack: () => void;
  onNavigate: (path: string) => void;
};

type DetailKind =
  | "course"
  | "person"
  | "program"
  | "competition"
  | "daily"
  | "event"
  | "opportunity"
  | "community"
  | "knowledge"
  | "tool"
  | "dataset"
  | "workflow"
  | "solution"
  | "work"
  | "critic"
  | "ip"
  | "team"
  | "hardware"
  | "hardware-review"
  | "tutorial"
  | "vendor";

type StorySection = {
  title: string;
  intro: string;
  points: string[];
  icon: LucideIcon;
  numbered?: boolean;
};

type DetailBlueprint = {
  kind: DetailKind;
  kicker: string;
  promise: string;
  decisionFacts: string[];
  primaryAction: string;
  primaryRoute?: string;
  externalUrl?: string;
  primaryDisabled?: boolean;
  secondaryAction: string;
  actionNote: string;
  sections: StorySection[];
  relatedTitle: string;
  related: { title: string; meta: string; route: string }[];
};

const routeHas = (route: string, segment: string) =>
  route.split("/").includes(segment);

const kindFor = (route: string): DetailKind => {
  if (route.startsWith("/hardware/products/")) return "hardware";
  if (route.startsWith("/hardware/reviews/")) return "hardware-review";
  if (route.startsWith("/hardware/tutorials/")) return "tutorial";
  if (route.startsWith("/hardware/vendors/")) return "vendor";
  if (routeHas(route, "courses")) return "course";
  if (routeHas(route, "instructors") || routeHas(route, "institutions") || routeHas(route, "creators")) return "person";
  if (routeHas(route, "bootcamps") || routeHas(route, "co-learning") || routeHas(route, "assignments")) return "program";
  if (routeHas(route, "competitions") || routeHas(route, "contests")) return "competition";
  if (routeHas(route, "daily")) return "daily";
  if (routeHas(route, "events")) return "event";
  if (routeHas(route, "opportunities")) return "opportunity";
  if (routeHas(route, "knowledge")) return "knowledge";
  if (routeHas(route, "tools") || routeHas(route, "reviews")) return "tool";
  if (routeHas(route, "datasets")) return "dataset";
  if (routeHas(route, "workflows")) return "workflow";
  if (routeHas(route, "solutions") || routeHas(route, "islands")) return "solution";
  if (routeHas(route, "works") || routeHas(route, "relay") || routeHas(route, "materials")) return "work";
  if (routeHas(route, "critics")) return "critic";
  if (routeHas(route, "ips") || routeHas(route, "topics")) return "ip";
  if (routeHas(route, "teams")) return "team";
  return "community";
};

const blueprintFor = (config: V2PageConfig): DetailBlueprint => {
  const item = config.item!;
  const route = config.route;
  const kind = kindFor(route);
  const sourceLine = `内容来自${item.provider}，最后更新于 ${item.updatedAt}`;

  if (kind === "course")
    return {
      kind,
      kicker: "课程与学习",
      promise: "先看清适合谁、能学会什么、需要投入多少，再决定是否开始。",
      decisionFacts: ["难度 · 入门", "6 个主题", "约 4 周", "支持自愿记录"],
      primaryAction: route === "/learning/courses/d2l" ? "进入课程共学" : "查看学习方式",
      primaryRoute: route === "/learning/courses/d2l" ? "/learning/co-learning/pumpkin-book" : undefined,
      secondaryAction: "收藏课程",
      actionNote: "课程可由平台、联合机构或外部提供。进入前会明确去向；学习记录默认仅本人可见。",
      sections: [
        { title: "你会学到什么", intro: "把课程价值放在目录之前，让用户先判断结果。", points: ["识别真实用户问题与 AI 能力边界", "完成一个可展示的小型实践", "理解如何记录过程与下一步"], icon: Sparkles },
        { title: "课程内容", intro: "按真实学习顺序展开，六个主题都说明时长与练习。", points: ["找到值得解决的问题 · 35 分钟 · 练习：写下一个真实用户场景", "确定首个用户和可见结果 · 40 分钟 · 练习：完成结果句", "判断 AI 能力与人工责任 · 45 分钟 · 练习：标出需确认的节点", "设计从入口到结果的最小链路 · 50 分钟 · 练习：画出一条用户流", "用原型检查价值和边界 · 60 分钟 · 练习：完成一个可点击样例", "完成复盘并记录下一步 · 30 分钟 · 练习：自愿保存个人学习记录"], icon: Layers3, numbered: true },
        { title: "讲师与提供方", intro: "讲师是学习板块的核心资产，页面必须交代专业背景与内容责任。", points: [item.provider, "课程经验、专业方向与其他公开课程", sourceLine], icon: Users },
        { title: "学习与共学", intro: "作业和共学是课程可配置的参与方式，不是所有人必须通过的固定路径。", points: ["课程可选择是否开放共学空间", "学习者自愿提交作业或作品", "学习记录是个人中心中的私有记录，其他用途需单独同意"], icon: MessageSquareText },
      ],
      relatedTitle: "继续了解",
      related: [
        { title: "讲师与其他课程", meta: "查看专业方向和教学经验", route: "/learning/instructors/limu" },
        { title: "第一个 AI Agent 共学", meta: "自愿参与讨论与实践", route: "/learning/co-learning/datawhale-llm" },
      ],
    };

  if (kind === "event")
    return {
      kind,
      kicker: "社区活动",
      promise: "把时间、地点、议程、发起方和参与结果放在同一条活动链里。",
      decisionFacts: ["线下活动", "深圳", "限额参与", "可收藏提醒"],
      primaryAction: "查看参与方式",
      primaryRoute: route === "/community/events/campus-night" ? `${route}/apply` : undefined,
      secondaryAction: "收藏活动",
      actionNote: "活动可采用站内报名、外部报名或无需报名；参与前会说明去向和结果。",
      sections: [
        { title: "为什么值得参与", intro: item.summary, points: ["看到真实作品与实践方法", "认识讲师、团队和兴趣相近的人", "获得后续课程、活动或合作线索"], icon: Sparkles },
        { title: "时间与地点", intro: "参与决策首先需要的信息。", points: ["2026 年 8 月 · 具体时间以活动通知为准", "深圳 · 线下交流", "收藏后可查看时间或场地变更"], icon: CalendarDays },
        { title: "当日议程", intro: "按时间顺序直接展开，不把关键内容藏在标签中。", points: ["14:00 · 真实案例与主题分享", "15:10 · 学生作品与团队展示", "16:20 · 自由交流与合作连接", "17:30 · 后续活动与参与说明"], icon: Clock3, numbered: true },
        { title: "嘉宾与发起方", intro: "公开展示身份、参与环节和责任主体。", points: [item.provider, "高校实践团队与作品主创", sourceLine], icon: Users },
      ],
      relatedTitle: "相关活动与内容",
      related: [
        { title: "AI 硬件开放日", meta: "线下开放活动", route: "/community/events/hardware-open-day" },
        { title: "校园 AI 作品展", meta: "作品与项目对接", route: "/community/opportunities/campus-showcase" },
      ],
    };

  if (kind === "opportunity")
    return {
      kind,
      kicker: "机会与点将",
      promise: "先让用户看清机会是什么、谁发布、适合谁和申请后会发生什么。",
      decisionFacts: ["实习 / 项目", "深圳或远程", "按发布方流程处理", "独立申请记录"],
      primaryAction: "查看申请要求",
      primaryRoute: route === "/community/opportunities/ai-product-intern" ? `${route}/apply` : undefined,
      secondaryAction: "收藏机会",
      actionNote: "申请时只附带你明确选择的资料；学习记录、作品或简历需要分别同意。",
      sections: [
        { title: "机会说明", intro: item.summary, points: ["发布方、机会类型与真实目标", "地点、时间、工作方式和报酬边界", "申请方式、处理节点与联系人"], icon: Building2 },
        { title: "你将参与", intro: "用实际责任代替空泛的职位宣传。", points: ["理解真实用户和业务问题", "协助整理产品、内容或运营资料", "跟进可验证的任务与阶段结果"], icon: Route },
        { title: "我们在寻找", intro: "让用户在申请前自我判断匹配度。", points: ["对 AI 产品、内容或社区有真实兴趣", "能把复杂问题转成清晰步骤", "愿意提供作品、经历或学习记录中自己选择的部分"], icon: CheckCircle2 },
        { title: "申请和回执", intro: "不把点击按钮写成已投递或已成功。", points: ["选择要附带的资料和可见范围", "提交后生成独立申请记录", "状态可为已提交、处理中、需补充、通过或未通过"], icon: ShieldCheck },
      ],
      relatedTitle: "更多机会",
      related: [
        { title: "校园 AI 作品展", meta: "展示与项目对接", route: "/community/opportunities/campus-showcase" },
        { title: "AI 创作者征集", meta: "内容与 IP 合作", route: "/community/opportunities/creator-call" },
      ],
    };

  if (kind === "program")
    return {
      kind,
      kicker: routeHas(route, "bootcamps") ? "训练营" : "共学空间",
      promise: "说清谁发起、围绕什么内容、怎样参与和完成后能留下什么。",
      decisionFacts: ["自愿参与", "按周组织", "有发起人", "个人记录默认私有"],
      primaryAction: "查看参与方式",
      secondaryAction: "收藏共学",
      actionNote: "共学、作业和分享均为可选参与；是否公开成果或用于其他场景，由用户单独同意。",
      sections: [
        { title: "这次一起学什么", intro: item.summary, points: ["一个明确主题与可理解的目标", "关联课程、公开资料和实践工具", "发起人、协作者与当前参与状态"], icon: Sparkles },
        { title: "共学安排", intro: "用连续的时间线告诉参与者每个阶段会发生什么。", points: ["了解主题与准备资料", "一起学习、提问与交流", "自愿完成实践或作品", "选择是否保存、分享或继续参与"], icon: CalendarDays, numbered: true },
        { title: "参与和提交", intro: "作业区是运营可配置的能力，不是固定强制流程。", points: ["课程或发起人决定是否开放提交", "参与者自己决定是否提交和公开", "点评、精选与奖励需要说明规则和状态"], icon: MessageSquareText },
        { title: "记录与继续", intro: "让用户看到自己的学习轨迹，不把它做成强结果认证。", points: ["个人中心可自愿记录学过的内容", "作品或作业与学习记录分开管理", "Argi 助理可根据授权帮用户继续安排下一步"], icon: Route },
      ],
      relatedTitle: "课程与实践",
      related: [
        { title: "零基础搭建第一个 AI Agent", meta: "关联课程", route: "/learning/courses/prompt-engineering" },
        { title: "公开成果", meta: "只展示学习者主动公开的内容", route: "/community/assignments" },
      ],
    };

  if (kind === "person" || kind === "critic" || kind === "team")
    return {
      kind,
      kicker: kind === "critic" ? "影评专栏" : kind === "team" ? "创作团队" : "作者与专业者",
      promise: "不只放一张头像和简介，通过代表内容、专业方向和真实合作方式建立信任。",
      decisionFacts: ["专业方向", "代表作品", "公开身份", "合作状态可见"],
      primaryAction: "查看合作方式",
      secondaryAction: "关注",
      actionNote: "联系和合作不等于合作已成立；页面只提供公开信息与受控联系入口。",
      sections: [
        { title: "专业方向", intro: item.summary, points: ["作者包括作家、编辑等专业方向", "专注的主题、媒介、工具和创作方法", "公开身份、所在机构或团队关系"], icon: Users },
        { title: "代表内容", intro: "作品、课程、影评或项目是理解一个人最重要的证据。", points: ["代表作品与创作背景", "课程、活动、专栏或公开分享", "所属团队、共创项目与其他参与者"], icon: Layers3 },
        { title: "观点与方法", intro: "保留专业者的独立判断，不把人物页做成简历陈列。", points: ["对 AI 文化、教育或创作的核心判断", "实际工作流与取舍方法", "建议继续阅读或观看的内容"], icon: Sparkles },
        { title: "合作和来源", intro: "说明可接受的合作类型和当前状态。", points: ["授课、内容、创作、项目或活动合作", "联系前必须提供的目标、时间和预期结果", sourceLine], icon: ShieldCheck },
      ],
      relatedTitle: "代表作品与活动",
      related: [
        { title: "机器人社团的第七次招新", meta: "AI 影像作品", route: "/creation/works/seventh-recruit" },
        { title: "AI 校园实践夜", meta: "作品、课程与交流", route: "/community/events/campus-night" },
      ],
    };

  if (kind === "knowledge" || kind === "daily")
    return {
      kind,
      kicker: kind === "daily" ? "Argi 日报" : "知识精选",
      promise: "在 Argi 内看到有判断的导读和精华，需要深入时精准跳转到飞书知识主库或原始来源。",
      decisionFacts: ["编辑导读", "来源可见", "精准跳转", "持续更新"],
      primaryAction: "打开原文",
      secondaryAction: "收藏",
      actionNote: "Argi 保留导读、精华和准确入口；完整知识主库优先使用飞书，原始事实以权威来源为准。",
      sections: [
        { title: "编辑导读", intro: item.summary, points: ["这份内容为什么值得看", "适合哪类用户与什么场景", "阅读前需要知道的限制和背景"], icon: Sparkles },
        { title: kind === "daily" ? "今日精选" : "内容要点", intro: "用有判断的摘要帮用户决定是否深入阅读。", points: ["AI 产品、工具与方法更新", "课程、活动、作品与社区实践", "人物、机构、硬件与行业观察"], icon: FileText },
        { title: "来源与跳转", intro: "不在 Argi 重做一座庞大知识库，也不用模糊链接让用户猜去向。", points: [sourceLine, "飞书原文、官方网站或权威资料的精准链接", "来源失效、内容下线或无法核验时显示明确状态"], icon: ExternalLink },
        { title: "继续探索", intro: "相关课程、工具、作品和社区活动使知识真正进入用户的下一步。", points: ["查看相关课程或实践", "找到相关工具、数据或硬件", "进入相关圈子、活动或共创"], icon: Route },
      ],
      relatedTitle: "相关课程与实践",
      related: [
        { title: "AI 产品从想法到首个可用版本", meta: "入门课程", route: "/learning/courses/d2l" },
        { title: "具身智能兴趣圈", meta: "人、内容与活动", route: "/community/circles/embodied-ai" },
      ],
    };

  if (kind === "community")
    return {
      kind,
      kicker: routeHas(route, "circles") ? "兴趣圈" : routeHas(route, "opc") ? "OPC 空间与共创" : "社区内容",
      promise: "社区对象不是信息流；页面要展示主理人、当前正在发生的事、参与规则和可退出的关系。",
      decisionFacts: ["有主理人", "有公告与活动", "参与方式可配置", "可退出"],
      primaryAction: "查看参与规则",
      secondaryAction: "关注",
      actionNote: "圈子可开放加入、申请加入或受邀加入；提交申请不代表已加入。",
      sections: [
        { title: "定位与主理人", intro: item.summary, points: ["社区主题、地域或共同兴趣", "主理人、管理团队与责任边界", "当前状态、成员构成和公开规则"], icon: Users },
        { title: "正在发生", intro: "用具体内容、活动和共创项目表达社区活力。", points: ["本周公告和讨论主题", "即将开始的活动与报名状态", "正在进行的共创、作品或实践项目"], icon: CalendarDays },
        { title: "内容与贡献", intro: "展示成员主动公开的优秀内容，不复制私域交流。", points: ["公开作品、作业、资料和活动回顾", "贡献者、版本、权利来源和可见范围", "从内容精准返回作者、课程、活动或项目"], icon: Layers3 },
        { title: "参与、沟通与退出", intro: "人与人的社区沟通进入社区消息，不冒充 Argi 助理。", points: ["关注、加入、申请或受邀的条件", "公告、群聊、活动室与未来的语音 / 视频空间", "举报、退出、内容归属和关系结束后的数据处理"], icon: MessageSquareText },
      ],
      relatedTitle: "圈子、活动与共创",
      related: [
        { title: "AI 校园实践夜", meta: "线下活动", route: "/community/events/campus-night" },
        { title: "城市记忆共创", meta: "临时团队与版本记录", route: "/creation/relay/city-memory" },
      ],
    };

  if (kind === "ip")
    return {
      kind,
      kicker: "IP 与创作资源",
      promise: "把角色、世界观、故事可能性、已有作品和权利边界放在同一个创作资源页中。",
      decisionFacts: ["角色与世界观", "已有作品", "可合作方向", "权利状态可见"],
      primaryAction: "查看合作说明",
      secondaryAction: "收藏 IP",
      actionNote: "当前以展示为主；任何授权、商务合作或对外发布都不会因点击页面自动成立。",
      sections: [
        { title: "IP 概念", intro: item.summary, points: ["核心主题、角色和世界观", "最有识别度的视觉、语言或叙事元素", "适合的观众和内容形式"], icon: Sparkles },
        { title: "角色与关系", intro: "用角色档案和关系说明支撑后续创作。", points: ["主要角色的目标、冲突与变化", "角色之间的关系与关键事件", "可继续扩展的故事线和未完成问题"], icon: Users },
        { title: "作品与素材", intro: "连接已有作品、海报、分镜、声音和其他可用资源。", points: ["已公开的短片、文本、视觉和角色设定", "素材来源、创作者、版本和可用范围", "从作品返回主创团队和其他作品"], icon: Layers3 },
        { title: "权利与合作", intro: "展示可以讨论的合作方向，不把页面写成已授权。", points: ["创作者、权利主体和当前状态", "可讨论的改编、展示、联合创作或活动合作", "合作必须另行确认的范围、期限、媒介和商务条件"], icon: ShieldCheck },
      ],
      relatedTitle: "作品、作者与创作资源",
      related: [
        { title: "机器人社团的第七次招新", meta: "相关作品", route: "/creation/works/seventh-recruit" },
        { title: "作者与专业者", meta: "创作人和代表内容", route: "/creation/authors" },
      ],
    };

  if (kind === "dataset")
    return {
      kind,
      kicker: "数据资源",
      promise: "用版本、授权、结构和样例判断一份数据是否真的可用。",
      decisionFacts: ["开放资源", "版本可追溯", "许可需核对", "下载以来源为准"],
      primaryAction: "数据来源待接入",
      primaryDisabled: true,
      secondaryAction: "收藏数据",
      actionNote: "当前还没有绑定可核对的单一数据来源，因此不提供误导性下载或打开按钮。",
      sections: [
        { title: "数据说明", intro: item.summary, points: ["数据收集目的和适用任务", "来源主体、更新时间和当前版本", "许可、引用和已知限制"], icon: FileText },
        { title: "结构与规模", intro: "像查看一份真实数据资源一样展示组成。", points: ["主要字段：标识、内容、标签、时间与来源", "子集与切分：训练、验证、测试", "数量、文件大小、格式与最后生成时间"], icon: Layers3 },
        { title: "样例预览", intro: "在下载前先看数据长什么样。", points: ["样例 001 · 文本 / 图像 / 音频内容摘要", "样例 002 · 标签、来源和可见字段", "样例 003 · 空值、异常和可能偏差"], icon: PlayCircle },
        { title: "适用与风险", intro: "不只告诉用户可以下载，也要告诉他什么时候不该用。", points: ["适用的模型、工具和场景", "不适用的人群、结论或商业用途", "隐私、授权、偏差和更新风险"], icon: ShieldCheck },
      ],
      relatedTitle: "相关工具与实践",
      related: [
        { title: "工具精选", meta: "查看可处理此类数据的工具", route: "/capabilities/tools" },
        { title: "发布数据需求", meta: "说明场景、字段与权利边界", route: "/capabilities/datasets/request" },
      ],
    };

  if (kind === "competition")
    return {
      kind,
      kicker: route.startsWith("/creation") ? "作品月赛" : "竞赛与实践",
      promise: "把主题、时间线、规则、提交物、评选和结果放在一个连续页面里。",
      decisionFacts: ["开放参与", "作品提交", "公开规则", "结果留痕"],
      primaryAction: "查看参赛方式",
      primaryRoute: route === "/creation/contests/august-city" ? "/creation/contests/august-city/submit" : undefined,
      secondaryAction: "收藏本期",
      actionNote: "提交、投票和评选是不同动作；页面会分别显示可用时间、处理状态和结果。",
      sections: [
        { title: "本期主题", intro: item.summary, points: ["用一个明确问题组织创作或实践", "允许的作品形式、参与对象和组队方式", "主办方、协作方与资料来源"], icon: Flag },
        { title: "时间线", intro: "用可追踪的节点代替一个含糊的“报名中”。", points: ["作品准备与提交窗口", "资格检查与补件截止", "展示、评选或公开投票", "结果公布、回执与后续展示"], icon: CalendarDays, numbered: true },
        { title: "提交要求", intro: "让创作者在开始前就知道交什么。", points: ["作品文件或公开观看链接", "作品简介、作者 / 团队和工具说明", "原创、素材、音乐、肖像与授权声明"], icon: PackageCheck },
        { title: "评选与结果", intro: "把评判标准与奖项告诉参与者，不做不透明黑箱。", points: ["主题表达、创作质量、完成度与权利合规", "五类月赛奖项与各自的评判方式", "获奖作品、评语、团队与后续机会"], icon: Trophy },
      ],
      relatedTitle: "作品与创作者",
      related: [
        { title: "本期获奖作品", meta: "作品、评语与主创", route: "/creation/contests/august-city/winners" },
        { title: "《第七次招聘》", meta: "AI 短片与制作记录", route: "/creation/works/seventh-recruit" },
      ],
    };

  if (kind === "work")
    return {
      kind,
      kicker: "作品与故事",
      promise: "作品页先让人沉浸地看完，再理解创作过程、作者、团队和权利来源。",
      decisionFacts: ["AI 影像", "约 6 分钟", "主创公开", "可收藏与分享"],
      primaryAction: "开始观看",
      primaryRoute: route === "/creation/works/seventh-recruit" ? `${route}/read` : undefined,
      secondaryAction: "收藏作品",
      actionNote: "页面展示作品、创作者和制作资料；外部观看或版权状态以来源说明为准。",
      sections: [
        { title: "作品导语", intro: item.summary, points: ["故事主题、叙事视角和情绪基调", "创作者希望观众注意的一个细节", "建议观看环境、时长与内容提示"], icon: PlayCircle },
        { title: "关键场景", intro: "用影像和少量文字展开作品，不把它做成普通产品说明页。", points: ["开场：人物、场景与冲突", "转折：技术与人的关系发生变化", "结尾：作品留下的问题与回声"], icon: Layers3, numbered: true },
        { title: "创作过程", intro: "展示从构思到成片的真实过程和取舍。", points: ["故事大纲、角色和分镜的形成", "图像、视频、声音与剪辑工具", "作者对 AI 参与程度和人工判断的说明"], icon: Wrench },
        { title: "作者、团队与权利", intro: "固定工作室和临时共创团队都放在作品的真实制作关系里。", points: ["作者、编辑、导演、美术与技术协作者", "团队形成方式、成员贡献与其他作品", "原创声明、素材来源、使用范围与合作联系"], icon: Users },
      ],
      relatedTitle: "作者与相关作品",
      related: [
        { title: "周言", meta: "作者 · AI 影像叙事", route: "/creation/authors/zhouyan" },
        { title: "城市记忆接龙", meta: "临时共创与版本记录", route: "/creation/relay/city-memory" },
      ],
    };

  if (kind === "tool" || kind === "workflow" || kind === "solution") {
    const isWorkflow = kind === "workflow";
    const isSolution = kind === "solution";
    return {
      kind,
      kicker: isWorkflow ? "工作流" : isSolution ? "解决方案" : "AI 工具与能力",
      promise: isWorkflow ? "从输入到输出说清每一步做什么、用什么、失败后如何回退。" : "不做工具大全，用真实场景、能力边界和适配判断帮用户做选择。",
      decisionFacts: [isWorkflow ? "可复用流程" : "精选工具", "适用场景", "来源可追溯", "当前可用性需确认"],
      primaryAction: isWorkflow ? "复制工作流" : item.id === "tool-cursor" ? "打开 Cursor 官方网站" : "官方来源待接入",
      externalUrl: item.id === "tool-cursor" ? "https://www.cursor.com/" : undefined,
      primaryDisabled: !isWorkflow && item.id !== "tool-cursor",
      secondaryAction: "加入我的工具",
      actionNote: "Argi 提供精选、评测和适配判断；账号、价格、运行与外部结果以工具提供方为准。",
      sections: [
        { title: "它解决什么", intro: item.summary, points: ["一个明确用户问题与代替方案", "最适合的使用者和前置条件", "它做不到或不应承担的事"], icon: Sparkles },
        { title: isWorkflow ? "完整步骤" : "核心体验", intro: isWorkflow ? "按执行顺序直接展开。" : "用一条真实任务看能力，不堆砌功能名词。", points: ["准备输入：资料、权限与期望结果", "执行处理：关键操作、用户判断与可见状态", "检查输出：质量、风险、保存或导出", "失败处理：原因、重试、替代方案与退出"], icon: Route, numbered: true },
        { title: "Argi 评测", intro: "评价不使用伪造分数，而是展示可解释的判断维度。", points: ["效果与稳定性：能否稳定完成目标任务", "学习成本：上手、配置和长期使用门槛", "数据与权限：上传、保存、分享与退出边界", "价格与适配：当前资费及与目标用户的匹配"], icon: Star },
        { title: "来源、版本与安全", intro: "让用户知道正在了解的是哪个版本，资料来自哪里。", points: [sourceLine, "官方页面、当前版本、许可或服务条款", "已知限制、数据风险与停止使用的方法"], icon: ShieldCheck },
      ],
      relatedTitle: "配套实践",
      related: [
        { title: "课程研究工作流", meta: "从需求到可核对资料", route: "/capabilities/workflows/course-research" },
        { title: "AI 工具对比", meta: "按同一任务比较适配度", route: "/capabilities/compare" },
      ],
    };
  }

  if (kind === "hardware" || kind === "hardware-review" || kind === "tutorial" || kind === "vendor")
    return {
      kind,
      kicker: kind === "tutorial" ? "开发教程" : kind === "hardware-review" ? "选型测评" : kind === "vendor" ? "厂商与生态" : "AI 硬件",
      promise: "从场景出发看产品、参数、开发资源、安全和服务，不做硬件大全。",
      decisionFacts: ["选型参考", "规格可追溯", "开发资源", "购买与服务以厂商为准"],
      primaryAction: kind === "tutorial" ? "开始按步骤操作" : item.id === "hardware-g1" ? "打开 Unitree G1 官方页" : "产品来源待接入",
      externalUrl: item.id === "hardware-g1" ? "https://www.unitree.com/g1/" : undefined,
      primaryDisabled: kind !== "tutorial" && item.id !== "hardware-g1",
      secondaryAction: "加入对比",
      actionNote: "Argi 提供选型判断、测评、教程与服务连接；价格、库存、规格和外部行动以厂商当前信息为准。",
      sections: [
        { title: "产品与场景", intro: item.summary, points: ["产品类别、适用对象和最有价值的场景", "实验室、教学、创作或工程使用的前置条件", "与同类产品的差别和不适合的情况"], icon: PackageCheck },
        { title: "关键规格", intro: "规格服务于选择，不堆成难以理解的参数墙。", points: item.id === "hardware-g1" ? ["G1 / G1 EDU · 站立尺寸 1320 × 450 × 200 mm · 含电池约 35 kg", "23 至 43 个关节自由度 · G1 膝关节最大扭矩 90 N·m · G1 EDU 120 N·m", "深度相机 + 3D 激光雷达 · Wi-Fi 6 · Bluetooth 5.2 · 4 麦克风阵列", "9000 mAh 快拆电池 · 官方标称续航约 2 小时 · 参数随配置和场景变化"] : ["型号、尺寸、重量、供电与环境要求", "算力、传感、连接、接口与扩展能力", "操作系统、SDK、开发语言和兼容版本"], icon: Layers3 },
        { title: "开发与上手", intro: "连接产品、教程、下载与社区资源。", points: ["环境准备、安装、连接与首次验证", "官方文档、SDK、示例与开发者社区", "常见失败、诊断方法、回退与恢复"], icon: Wrench, numbered: true },
        { title: "安全、服务与来源", intro: "不把硬件说成一个无风险的玩具。", points: ["场地、操作者、电气、机械与数据安全", "质保、维修、培训、备件与服务联系", sourceLine], icon: ShieldCheck },
      ],
      relatedTitle: "测评、教程与厂商",
      related: [
        { title: "ROS 2 开发环境搭建", meta: "按步骤完成首次验证", route: "/hardware/tutorials/ros2-setup" },
        { title: "高校机器人选型测评", meta: "场景、成本与安全", route: "/hardware/reviews/g1-campus" },
      ],
    };

  const personLike = kind === "person" || kind === "critic" || kind === "team";
  const knowledgeLike = kind === "knowledge" || kind === "daily";
  return {
    kind,
    kicker: personLike ? "作者与专业方向" : knowledgeLike ? "知识与精选" : kind === "ip" ? "IP 与创作资源" : "社区内容",
    promise: personLike ? "通过真实作品、专业方向和合作方式了解一个人或团队。" : "把内容、来源、关系、状态和可执行的下一步连在一起。",
    decisionFacts: [item.type, item.statusLabel, item.provider, "来源可追溯"],
    primaryAction: config.primaryAction,
    secondaryAction: config.secondaryAction || "收藏",
    actionNote: "这里只记录你的选择；需要外部打开、申请、发布或联系时，会另行说明对象和结果。",
    sections: [
      { title: personLike ? "专业与创作" : "内容导读", intro: item.summary, points: item.facts?.length ? item.facts : ["核心内容和适合对象", "主要作品、资源或公开活动", "与其他板块的直接关系"], icon: Sparkles },
      { title: personLike ? "代表作品" : "关键内容", intro: "不用空栏目，直接呈现可以阅读、观看或进入的对象。", points: ["一个完整内容对象与精准去向", "与本对象相关的课程、活动、作品或资源", "后续阅读、合作或参与方式"], icon: Layers3 },
      { title: "来源与当前状态", intro: "区分内容提供方、Argi 编辑信息和外部事实。", points: [sourceLine, `当前状态：${item.statusLabel}`, "内容变更、下线或来源失效时显示可理解的状态和替代去向"], icon: ShieldCheck },
    ],
    relatedTitle: "相关内容",
    related: [
      { title: "本周精选", meta: "课程、活动、作品与工具", route: "/community/daily/today" },
      { title: "兴趣圈与活动", meta: "找到相关的人和参与机会", route: "/community/circles" },
    ],
  };
};

const VisualStory = ({ kind, cover, title }: { kind: DetailKind; cover: string; title: string }) => {
  if (kind !== "work")
    return (
      <img
        src={cover}
        alt={`${title}封面`}
        width={1200}
        height={760}
        className="aspect-[16/10] h-full w-full object-cover"
      />
    );
  return (
    <div className="grid min-h-[520px] grid-cols-2 grid-rows-2 gap-2 bg-[#010409] p-2 md:grid-cols-[1.3fr_.7fr]">
      <img src={cover} alt={`${title}主视觉`} width={900} height={900} className="row-span-2 h-full w-full rounded-[22px] object-cover" />
      <img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?w=900&h=700&fit=crop" alt="作品场景" width={900} height={700} loading="lazy" className="h-full w-full rounded-[22px] object-cover" />
      <img src="https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=900&h=700&fit=crop" alt="放映与观看场景" width={900} height={700} loading="lazy" className="h-full w-full rounded-[22px] object-cover" />
    </div>
  );
};

export default function IndustryDetailPage({ config, onBack, onNavigate }: Props) {
  const entry = config.item!;
  const blueprint = useMemo(() => blueprintFor(config), [config]);
  const [saved, setSaved] = useState(false);
  const [liked, setLiked] = useState(false);
  const [notice, setNotice] = useState("");

  const runPrimary = () => {
    if (blueprint.primaryDisabled) return;
    if (blueprint.primaryRoute) {
      onNavigate(blueprint.primaryRoute);
      return;
    }
    setNotice(blueprint.actionNote);
  };

  return (
    <div className="industry-detail mx-auto max-w-[1380px] pb-20">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 outline-none hover:bg-white/5 hover:text-[#14D1A0] focus-visible:ring-2 focus-visible:ring-[#14D1A0]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回上一页
      </button>

      <article className="v2-detail overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.08fr)_minmax(400px,.92fr)]">
          <div className="flex flex-col justify-between p-7 md:p-11 lg:min-h-[560px]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#14D1A0]">
                <span>{blueprint.kicker}</span>
                <span aria-hidden="true" className="text-slate-700">·</span>
                <span className="text-slate-500">{entry.statusLabel}</span>
              </div>
              <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">
                {entry.title}
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-slate-400 md:text-lg">
                {entry.summary}
              </p>
              <p className="mt-5 max-w-xl text-sm leading-7 text-slate-500">
                {blueprint.promise}
              </p>
            </div>
            <div className="mt-10">
              <div className="flex flex-wrap gap-2">
                {entry.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-white/9 bg-white/4 px-3 py-1.5 text-xs text-slate-300">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-2"><Building2 size={14} aria-hidden="true" />{entry.provider}</span>
                <span className="inline-flex items-center gap-2"><Clock3 size={14} aria-hidden="true" />{entry.updatedAt}</span>
              </div>
            </div>
          </div>
          <div className="relative min-h-[360px] overflow-hidden bg-[#02070c] lg:min-h-[560px]">
            <VisualStory kind={blueprint.kind} cover={entry.cover} title={entry.title} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
            {(blueprint.kind === "hardware" || blueprint.kind === "hardware-review") && (
              <span className="absolute bottom-4 left-4 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[11px] text-white/70 backdrop-blur">
                场景示意图 · 产品外观以厂商页面为准
              </span>
            )}
          </div>
        </header>

        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_360px]">
          <main className="min-w-0 p-6 md:p-10 lg:p-12">
            <section aria-labelledby="quick-decision" className="border-b border-white/8 pb-10">
              <h2 id="quick-decision" className="text-sm font-medium text-slate-500">快速判断</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {blueprint.decisionFacts.map((fact) => (
                  <div key={fact} className="rounded-[20px] border border-white/8 bg-white/[0.035] p-4 text-sm leading-6 text-slate-200">
                    {fact}
                  </div>
                ))}
              </div>
            </section>

            {blueprint.sections.map((section, sectionIndex) => {
              const Icon = section.icon;
              return (
                <section key={section.title} aria-labelledby={`section-${sectionIndex}`} className="grid gap-6 border-b border-white/8 py-11 md:grid-cols-[210px_minmax(0,1fr)] md:py-14">
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 text-[#14D1A0]">
                      <Icon size={18} aria-hidden="true" />
                    </div>
                    <h2 id={`section-${sectionIndex}`} className="mt-4 text-2xl font-semibold tracking-tight text-slate-100">
                      {section.title}
                    </h2>
                  </div>
                  <div>
                    <p className="max-w-3xl text-sm leading-7 text-slate-400 md:text-base md:leading-8">
                      {section.intro}
                    </p>
                    <ol className="mt-6 grid gap-3">
                      {section.points.map((point, pointIndex) => (
                        <li key={point} className="flex gap-4 rounded-[22px] border border-white/7 bg-white/[0.028] p-5 text-sm leading-7 text-slate-300">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[11px] font-medium text-[#14D1A0]">
                            {section.numbered ? String(pointIndex + 1).padStart(2, "0") : <CheckCircle2 size={14} aria-hidden="true" />}
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </section>
              );
            })}

            <section aria-labelledby="related-content" className="pt-12">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-[#14D1A0]">与当前内容直接相关</p>
                  <h2 id="related-content" className="mt-2 text-2xl font-semibold text-slate-100">{blueprint.relatedTitle}</h2>
                </div>
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {blueprint.related.map((related) => (
                  <button key={related.route} type="button" onClick={() => onNavigate(related.route)} className="group min-h-32 rounded-[24px] border border-white/8 bg-white/[0.035] p-5 text-left outline-none hover:border-[#14D1A0]/30 hover:bg-white/[0.055] focus-visible:ring-2 focus-visible:ring-[#14D1A0]">
                    <span className="text-lg font-semibold text-slate-100">{related.title}</span>
                    <span className="mt-2 block text-sm leading-6 text-slate-500">{related.meta}</span>
                    <span className="mt-5 inline-flex items-center gap-2 text-xs text-[#14D1A0]">查看详情 <ArrowRight size={14} aria-hidden="true" /></span>
                  </button>
                ))}
              </div>
            </section>
          </main>

          <aside className="industry-action-panel border-t border-white/8 bg-[#040b12] p-6 lg:border-l lg:border-t-0 lg:p-7">
            <div className="lg:sticky lg:top-24">
              <p className="text-xs text-slate-500">可执行的下一步</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">{blueprint.primaryAction}</h2>
              <p className="mt-4 text-sm leading-7 text-slate-500">{blueprint.actionNote}</p>
              {blueprint.externalUrl ? (
                <a href={blueprint.externalUrl} target="_blank" rel="noopener noreferrer" className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#010409] outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#040b12]">
                  {blueprint.primaryAction}
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              ) : (
                <button type="button" disabled={blueprint.primaryDisabled} onClick={runPrimary} className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#010409] outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#040b12] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400">
                  {blueprint.primaryAction}
                  {blueprint.primaryRoute ? <ArrowRight size={15} aria-hidden="true" /> : <ExternalLink size={15} aria-hidden="true" />}
                </button>
              )}
              <button type="button" aria-pressed={saved} onClick={() => { setSaved((value) => !value); setNotice(!saved ? "已加入个人收藏，可从个人中心继续查看。" : "已取消收藏。"); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-4 text-sm text-slate-300 outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#14D1A0]">
                <Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
                {saved ? "已收藏" : blueprint.secondaryAction}
              </button>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button type="button" aria-label={liked ? "取消喜欢" : "喜欢"} aria-pressed={liked} onClick={() => setLiked((value) => !value)} className="flex min-h-11 items-center justify-center rounded-2xl border border-white/8 text-slate-400 outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><Heart size={16} fill={liked ? "currentColor" : "none"} aria-hidden="true" /></button>
                <button type="button" aria-label="分享" onClick={() => setNotice("已准备此内容的分享链接；分享前请确认内容的可见范围。")} className="flex min-h-11 items-center justify-center rounded-2xl border border-white/8 text-slate-400 outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><Share2 size={16} aria-hidden="true" /></button>
                <button type="button" aria-label="反馈问题" onClick={() => setNotice("可以反馈来源、状态或内容问题；反馈不会公开显示。")} className="flex min-h-11 items-center justify-center rounded-2xl border border-white/8 text-slate-400 outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><MessageSquareText size={16} aria-hidden="true" /></button>
              </div>
              {notice && (
                <div role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#14D1A0]">
                  {notice}
                </div>
              )}
              <div className="mt-8 border-t border-white/8 pt-6 text-xs leading-6 text-slate-600">
                <p className="inline-flex items-center gap-2 text-slate-500"><ShieldCheck size={14} aria-hidden="true" />来源与状态</p>
                <p className="mt-3">内容提供：{entry.provider}</p>
                <p>来源：{entry.source}</p>
                <p>更新：{entry.updatedAt}</p>
                <p>状态：{entry.statusLabel}</p>
              </div>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
