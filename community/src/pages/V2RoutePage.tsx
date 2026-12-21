import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  BookOpen,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  Cpu,
  ExternalLink,
  Filter,
  FolderHeart,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";
import {
  HARDWARE_CATEGORY_LABELS,
  hardwareCatalogForCatalogItem,
  hardwareCompareRows,
} from "../data/hardwareCatalogApi";
import CommunityDetailPage from "./CommunityDetailPage";
import {
  CapabilityToolComparePage,
  CapabilityToolDetailPage,
  CapabilityToolListPage,
} from "./CapabilityToolPages";
import {
  CapabilityWorkflowDetailPage,
  CapabilityWorkflowListPage,
} from "./CapabilityWorkflowPages";
import {
  CapabilitySolutionDetailPage,
  CapabilitySolutionListPage,
} from "./CapabilitySolutionPages";
import {
  CapabilityDatasetDetailPage,
  CapabilityDatasetListPage,
  isCapabilityDatasetRoute,
} from "./CapabilityDatasetPages";
import {
  CapabilityDatasetDemandDetailPage,
  CapabilityDatasetDemandFormPage,
} from "./CapabilityDatasetDemandPages";
import {
  CapabilityIslandDetailPage,
  CapabilityIslandListPage,
} from "./CapabilityIslandPages";
import CapabilityMyToolsPage from "./CapabilityMyToolsPage";
import {
  CapabilityReviewDetailPage,
  isCapabilityReviewRoute,
} from "./CapabilityReviewPages";
import IndustryDetailPage from "./IndustryDetailPage";
import OpportunityApplicationPage from "./OpportunityApplicationPage";
import ResumeManagementPage from "./ResumeManagementPage";
import LearningCourseDetailPage from "./LearningCourseDetailPage";
import LearningCoLearningDetailPage from "./LearningCoLearningDetailPage";
import {
  LearningBootcampDetailPage,
  LearningBootcampListPage,
  LearningTrainingBaseDetailPage,
} from "./LearningBootcampPages";
import {
  LearningCompetitionDetailPage,
  LearningCompetitionListPage,
  LearningCompetitionRecordPage,
} from "./LearningCompetitionPages";
import {
  LearningInstitutionDetailPage,
  LearningInstructorDetailPage,
  LearningProviderListPage,
} from "./LearningProviderPages";
import {
  CreationWorkDetailPage,
  CreationWorkListPage,
  CreationWorkMediaPreparationPage,
  CreationWorkReadingPage,
  isCreationWorkRoute,
} from "./CreationWorkPublishedPages";
import {
  CreationContestDetailPage,
  CreationContestListPage,
  CreationContestSubmitPage,
  CreationContestVotePage,
  CreationContestWinnersPage,
  isCreationContestRoute,
} from "./CreationContestPages";
import {
  CreationRelayDetailPage,
  CreationRelayListPage,
  CreationRelayOutcomePage,
  CreationRelayWritePage,
  isCreationRelayOutcomeRoute,
  isCreationRelayRoute,
} from "./CreationRelayPages";
import {
  CreationAuthorDetailPage,
  CreationAuthorListPage,
  isCreationAuthorRoute,
} from "./CreationAuthorPages";
import {
  CreationIpDetailPage,
  CreationIpListPage,
  isCreationIpRoute,
} from "./CreationIpPages";
import {
  CreationMaterialDetailPage,
  CreationMaterialListPage,
  isCreationMaterialRoute,
} from "./CreationMaterialPages";
import {
  CreationCriticDetailPage,
  CreationCriticListPage,
  isCreationCriticRoute,
} from "./CreationCriticPages";
import {
  CreationCurationDetailPage,
  CreationCurationTopicListPage,
  isCreationReviewRoute,
  isCreationTopicRoute,
} from "./CreationCurationPages";
import {
  CreationTeamDetailPage,
  isCreationTeamRoute,
} from "./CreationTeamPages";
import HardwareProductDetailPage from "./HardwareProductDetailPage";
import HardwareConsultationPage from "./HardwareConsultationPages";
import StructuredApplicationFormPage, {
  isStructuredApplicationRoute,
} from "./StructuredApplicationFormPage";
import {
  HardwareReviewDetailPage,
  HardwareTutorialDetailPage,
  HardwareVendorDetailPage,
} from "./HardwareContentPages";
import { KnowledgeListPage } from "./KnowledgePublishedPages";
import { DailyListPage } from "./DailyPublishedPages";
import { EventEditorPage, EventListPage } from "./EventPublishedPages";
import { CircleListPage } from "./CirclePublishedPages";
import { OpcSpaceListPage } from "./OpcSpacePublishedPages";
import { OpportunityListPage } from "./OpportunityPublishedPages";

const statusStyle: Record<V2CatalogItem["status"], string> = {
  open: "border-[#14D1A0]/30 bg-[#14D1A0]/10 text-[#14D1A0]",
  active: "border-[#2B59C3]/35 bg-[#2B59C3]/12 text-[#91B7FF]",
  external: "border-[#F6C177]/30 bg-[#F6C177]/10 text-[#F6C177]",
  saved: "border-white/10 bg-white/5 text-slate-400",
  closed: "border-white/8 bg-white/3 text-slate-600",
};

type DetailSection = { id: string; title: string; body: string };

const detailPoints = (
  route: string,
  section: DetailSection,
  item: V2CatalogItem,
): string[] => {
  const facts = item.facts ?? [];
  const bySection: Record<string, string[]> = {
    intro: [item.summary, ...facts.slice(0, 2)],
    syllabus: [
      "从基础概念进入真实案例，再完成一次可以保存的实践。",
      "每一章显示内容形式、预计时间和可参与方式。",
      "课程更新由讲师或机构维护，页面保留最近更新时间。",
    ],
    instructor: [
      `由 ${item.provider} 提供课程介绍与公开资料。`,
      "讲师主页关联其课程、公开动态与来源说明。",
      "咨询和报名分别记录，不把咨询当作报名成功。",
    ],
    review: [
      "页面区分平台收录、提供方更新和外部来源状态。",
      "来源或内容变化时显示最后核验时间。",
      "内容下线后保留用户本人已有学习记录。",
    ],
    "co-learning": [
      "共学只在课程明确启用后出现。",
      "公告、资料、讨论和可选提交围绕同一课程组织。",
      "未参与用户只看到公开预览，个人学习记录默认私有。",
    ],
    courses: [
      "课程卡显示课程名称、对象、形式、难度和当前状态。",
      "从讲师主页直达课程详情，不返回泛入口。",
      "课程来源与讲师身份分别显示。",
    ],
    updates: [
      "只展示讲师主动公开的内容。",
      "每条动态保留发布时间和关联课程。",
      "暂停状态下不再开放新的报名动作。",
    ],
    notice: [
      "公告由课程讲师或空间管理员发布。",
      "重要变化显示更新时间并回到课程详情。",
      "关闭后仍可查看本人已有参与记录。",
    ],
    posts: [
      "讨论按主题与课程章节组织。",
      "讲师回复、成员交流和作品提交使用不同内容类型。",
      "举报、屏蔽和退出在群组资料中处理。",
    ],
    permission: [
      "加入共学由课程参与关系决定。",
      "学习提交是可选能力，不构成平台统一作业路径。",
      "公开作品必须由用户主动选择可见范围。",
    ],
    goal: [
      "先说明训练目标、适用对象和需要投入的时间。",
      "训练营与课程、活动或竞赛的关联可直接进入。",
      "完成状态以组织方公开规则为准。",
    ],
    outline: [
      "按训练主题、实践内容和反馈方式连续展示。",
      "不把课程目录包装成平台统一学习路径。",
      "资料变化显示版本与来源。",
    ],
    mentor: [
      "导师、合作机构和主办方分别标注角色。",
      "公开资料可进入对应讲师或机构主页。",
      "合作关系只按已公开信息展示。",
    ],
    schedule: [
      "显示招募、开始、进行和结束时间。",
      "报名入口按站内、联合或外部三种形态处理。",
      "取消或延期时保留状态通知。",
    ],
    certificate: [
      "是否提供证明、形成条件和发放方必须明确。",
      "平台学习记录不等同第三方证书。",
      "用户可选择是否将记录用于其他用途。",
    ],
    tracks: [
      "每个赛道说明对象、题目、提交内容和评审方式。",
      "备赛资源与竞赛详情直接关联。",
      "外部赛事结果以主办方页面为准。",
    ],
    timeline: [
      "报名、提交、评审与结果公布使用同一时间轴。",
      "每个阶段只显示当下可执行动作。",
      "延期和取消状态保留历史通知。",
    ],
    awards: [
      "奖项名称、评审方式与公布状态在同一处说明。",
      "获奖记录只在来源可核验后进入个人记录。",
      "平台不代替主办方确认结果。",
    ],
    resources: [
      "资源显示来源、许可、适用版本和更新时间。",
      "站内精华可直接阅读，完整资料可进入官方来源。",
      "来源失效时保留说明并停止误导性入口。",
    ],
    organizer: [
      "主办方、联合方和内容来源分别显示。",
      "报名成功与否以对应受理结果为准。",
      "需要外部账号时在行动前提示。",
    ],
    position: [
      item.summary,
      `由 ${item.provider} 提供或维护公开信息。`,
      "工具版本、价格与可用范围会随来源变化。",
    ],
    scenarios: [
      "用具体任务描述适合场景，不用功能口号代替。",
      ...item.tags.slice(0, 2).map((tag) => `适用方向：${tag}`),
    ],
    price: [
      "价格模式、试用条件和支持平台分别显示。",
      "外部价格以工具官方页面为准。",
      "收藏与比较不会自动创建外部账号。",
    ],
    island: [
      "工具岛围绕具体任务组织工具、经验和成员。",
      "加入资格和内容权限由工具岛状态决定。",
      "工具岛不代表平台替用户执行外部动作。",
    ],
    overview: [item.summary, ...facts.slice(0, 2)],
    license: [
      "显示许可类型、使用限制、费用和官方来源。",
      "受限数据在访问前说明申请条件。",
      "来源失效或许可变化时停止访问入口。",
    ],
    cases: [
      "案例说明任务、输入、使用方式和可核验结果。",
      "不把提供方宣传直接写成平台实测结论。",
      "关联方案和工具可从本页精准进入。",
    ],
    provider: [
      `内容提供或维护方：${item.provider}`,
      "页面显示公开来源与最后更新时间。",
      "联系、咨询或合作不会被表述为已经达成。",
    ],
    steps: [
      "每一步显示输入、所用工具、输出和人工确认点。",
      "涉及账号、数据或外发时单独说明权限。",
      "步骤失败时保留重试、退出和结果状态。",
    ],
    permissions: [
      "默认不读取未授权账号和个人资料。",
      "发布、投递、报名、删除和权限变化由用户确认。",
      "退出后停止后续调用，并保留必要回执。",
    ],
    problem: [
      "先描述谁在什么场景遇到什么问题。",
      "方案边界与不适用情形同时展示。",
      "咨询入口不承诺服务已经受理。",
    ],
    plan: [
      "方案由工具组合、数据边界、实施步骤和人工责任构成。",
      "每个组成部分可回到对应工具或资源详情。",
      "实际落地前仍需确认账号、权限和数据条件。",
    ],
    case: [
      "案例区分公开案例、提供方资料和平台核验。",
      "效果说明同时呈现条件、成本与限制。",
      "无法核验的结果不作为承诺。",
    ],
    content: [
      "正文按章节连续阅读，不以标签页切断内容。",
      "阅读位置只保存在用户本人记录中。",
      "版权或来源变化时显示对应限制。",
    ],
    chapters: [
      "目录用于页内定位和上下章节切换。",
      "章节缺失时明确提示并保留返回详情入口。",
      "移动端保持正文宽度与阅读节奏。",
    ],
    settings: [
      "支持字号、行距和显示偏好。",
      "设置只影响本人当前设备。",
      "恢复默认不会删除阅读记录。",
    ],
    progress: [
      "记录最近阅读位置和更新时间。",
      "默认仅本人可见。",
      "用于推荐或分享前需按具体用途授权。",
    ],
    team: [
      "作者是统一身份，作家与编辑作为专业方向呈现。",
      "固定工作室与临时共创团队都通过作品参与关系说明。",
      "每位参与者的公开贡献与可合作范围分别显示。",
    ],
    tools: [
      "只展示作者主动公开的 AI 工具使用说明。",
      "工具使用不替代作品本身的作者与权利关系。",
      "相关工具可进入 AI 能力详情。",
    ],
    actions: [
      "收藏保留作品来源，分享带回作品详情。",
      "参与玩法前先显示规则、状态和提交结果。",
      "外部观看或阅读以内容提供方状态为准。",
    ],
    related: [
      "按主题、作者、IP/角色和专题展示关联内容。",
      "关联卡片直达对应详情。",
      "下线对象不再提供误导性行动。",
    ],
    theme: [
      "命题、规则、时间与参与方式集中展示。",
      "所有参赛或接龙内容回到具体作品。",
      "当前阶段决定页面可用动作。",
    ],
    stage: [
      "征集、评审、投票与获奖展使用明确状态。",
      "未到阶段的动作不提前开放。",
      "异常投票或来源未核验时显示原因。",
    ],
    works: [
      "作品卡显示作者、内容类型、状态和进入方式。",
      "视频、图文与小说使用各自合适的观看或阅读页面。",
      "获奖、参赛和推荐关系分别记录。",
    ],
    previous: [
      "按顺序展示前文、作者和公开贡献。",
      "接龙参与不会改变原作者署名。",
      "每段内容保留采用、退回或待审状态。",
    ],
    result: [
      "完成后进入连续阅读或观看页面。",
      "完整作品保留每位作者与项目关系。",
      "未完成时不伪装成正式成品。",
    ],
    profile: [
      item.summary,
      `公开身份或来源：${item.provider}`,
      ...item.tags.slice(0, 2).map((tag) => `专业方向：${tag}`),
    ],
    creator: [
      "作者主页展示统一作者身份与专业方向。",
      "作品、IP/角色和参与项目互相可追溯。",
      "合作范围由作者主动公开。",
    ],
    cooperation: [
      "显示当前是否开放合作及适合的合作方式。",
      "联系只是意向入口，不等于合作成立。",
      "涉及权利和外发时由相关权利人确认。",
    ],
    highlights: ["亮点与适用场景对应，不堆叠孤立参数。", ...facts.slice(0, 2)],
    materials: [
      "规格文件显示版本、来源和更新时间。",
      "缺失参数明确标注，不用推测补齐。",
      "下载或跳转前显示来源边界。",
    ],
    reviews: [
      "区分厂商资料、公开测评和平台实测。",
      "测评说明环境、版本和限制。",
      "相关教程与产品详情可相互进入。",
    ],
    development: [
      "开发资料显示平台、SDK版本、难度和前置条件。",
      "教程步骤与官方文档并列提供。",
      "版本不兼容时明确停止条件。",
    ],
    vendor: [
      "厂商主页集中展示产品、方案、资料和公开活动。",
      "咨询记录只反映用户提交与平台受理状态。",
      "合作关系未经确认不作承诺。",
    ],
    conclusion: [
      "结论先说明适合与不适合的场景。",
      "优点、限制和风险使用同一证据标准。",
      "版本变化后标记测评时点。",
    ],
    method: [
      "记录测试环境、设备版本、方法和数据来源。",
      "厂商提供内容与平台实测明确区分。",
      "无法复现的结果不扩大解释。",
    ],
    experience: [
      "围绕真实使用任务描述体验。",
      "问题、限制和替代方案同时呈现。",
      "不把一次体验概括为所有场景结论。",
    ],
    "tutorial-fit": [
      "适用于支持 ROS 2 的机器人、仿真环境与开发工作站。",
      "页面显示硬件型号、系统与 ROS 2 版本的适配关系。",
      "版本不匹配时先停止安装并返回产品或厂商资料确认。",
    ],
    "tutorial-prerequisites": [
      "准备受支持的操作系统、网络、存储空间和普通用户权限。",
      "开始前备份现有工作区和重要配置。",
      "实体设备需先完成供电、安全区域与急停检查。",
    ],
    "tutorial-steps": [
      "确认系统与 ROS 2 发行版后建立独立工作区。",
      "安装基础依赖并验证命令行、节点发现和示例消息。",
      "再连接仿真或实体硬件，逐步验证感知、控制和日志。",
    ],
    "tutorial-output": [
      "完成后应获得可重建的工作区、依赖清单和一次基础通信结果。",
      "记录硬件型号、系统、SDK 与 ROS 2 版本。",
      "结果只说明当前环境验证，不扩大为所有设备可用。",
    ],
    "tutorial-troubleshooting": [
      "节点不可发现时先检查网络域、环境变量和中间件配置。",
      "设备无法连接时核对供电、接口、权限和厂商驱动版本。",
      "失败后保留日志并回退到安装前工作区或仿真环境。",
    ],
    "tutorial-source": [
      "SDK、驱动和命令以厂商或 ROS 官方资料为准。",
      "每条外部资料显示来源、适用版本和最后核验时间。",
      "失效链接停止推荐，并保留替代资料入口。",
    ],
    "tutorial-products": [
      "从教程返回关联产品，查看参数、测评、二开资源和版本限制。",
      "同一教程可关联多个适用硬件，但分别显示兼容状态。",
      "加入对比或咨询不会被表述为设备已经可用。",
    ],
  };
  return (bySection[section.id] ?? [section.body, ...facts.slice(0, 2)])
    .filter(Boolean)
    .slice(0, 3);
};

const detailSections = (config: V2PageConfig): DetailSection[] => {
  const route = config.route;
  if (route.startsWith("/learning/courses/"))
    return [
      {
        id: "intro",
        title: "课程介绍",
        body: "能学到什么、适合谁、前置要求和交付方式。",
      },
      { id: "syllabus", title: "课程大纲", body: "课程内容按章节展开。" },
      {
        id: "instructor",
        title: "讲师简介",
        body: "讲师资质、介绍和其他课程入口。",
      },
      { id: "review", title: "平台审核状态", body: "显示课程当前审核状态。" },
      {
        id: "co-learning",
        title: "共学空间预览",
        body: "展示最新公开内容，完整内容报名后可见。",
      },
      { id: "related", title: "相关课程推荐", body: "查看同方向课程。" },
    ];
  if (route.startsWith("/learning/instructors/"))
    return [
      { id: "intro", title: "讲师介绍", body: "身份标签、简介和关注入口。" },
      { id: "courses", title: "课程列表", body: "查看讲师或机构发布的课程。" },
      { id: "updates", title: "讲师动态", body: "显示公开内容。" },
    ];
  if (route.startsWith("/learning/co-learning/"))
    return [
      { id: "notice", title: "置顶公告", body: "由讲师设置。" },
      { id: "posts", title: "帖子列表", body: "按最新、最热和讲师回复查看。" },
      {
        id: "permission",
        title: "报名与查看权限",
        body: "未报名用户只查看公开预览。",
      },
    ];
  if (route.startsWith("/learning/bootcamps/"))
    return [
      { id: "goal", title: "训练目标", body: "查看训练目标和适合对象。" },
      { id: "outline", title: "训练大纲", body: "查看内容与安排。" },
      { id: "mentor", title: "导师与合作机构", body: "显示导师、机构和来源。" },
      { id: "schedule", title: "营期", body: "查看时间与参与安排。" },
      {
        id: "certificate",
        title: "证书说明",
        body: "证书以作业考核通过为依据。",
      },
    ];
  if (route.startsWith("/learning/competitions/"))
    return [
      { id: "intro", title: "赛事介绍", body: "查看赛事定位与参赛对象。" },
      { id: "tracks", title: "赛道", body: "查看赛道与要求。" },
      { id: "timeline", title: "时间轴", body: "查看报名、提交和评审时间。" },
      { id: "awards", title: "奖项", body: "查看奖项设置。" },
      { id: "resources", title: "备赛资源包", body: "查看公开备赛资源。" },
      {
        id: "organizer",
        title: "主办方与来源",
        body: "显示主办方和官方入口。",
      },
    ];
  if (route.startsWith("/community/daily/"))
    return [
      { id: "guide", title: "编辑导读", body: "查看当期导读。" },
      { id: "news", title: "资讯列表", body: "标题、摘要、来源和标签。" },
      { id: "navigation", title: "上下期导航", body: "查看上一期和下一期。" },
    ];
  if (route.startsWith("/community/events/"))
    return [
      {
        id: "intro",
        title: "活动介绍",
        body: "查看类型、城市、时间和发起人。",
      },
      { id: "guests", title: "嘉宾与议程", body: "查看嘉宾与活动安排。" },
      {
        id: "status",
        title: "活动状态",
        body: "报名中、进行中和已结束展示对应行动。",
      },
      {
        id: "review",
        title: "活动回顾",
        body: "活动结束后展示回放、图片和总结。",
      },
    ];
  if (route.startsWith("/community/knowledge/"))
    return [
      { id: "article", title: "正文", body: "查看知识内容与代码块。" },
      { id: "source", title: "来源", body: "查看来源与更新时间。" },
      {
        id: "actions",
        title: "收藏、分享与纠错",
        body: "使用知识库详情页定义的操作。",
      },
    ];
  if (route.startsWith("/community/opportunities/"))
    return [
      {
        id: "job",
        title: "岗位信息",
        body: "查看方向、类型、地区和岗位要求。",
      },
      { id: "company", title: "发布企业", body: "查看企业信息和审核状态。" },
      { id: "apply", title: "投递", body: "用户逐次决定是否附带学习档案。" },
    ];
  if (
    route.startsWith("/community/circles/") ||
    route.startsWith("/community/opc/")
  )
    return [
      { id: "intro", title: "介绍", body: "查看空间或圈子的介绍和类型。" },
      { id: "events", title: "近期活动", body: "查看相关活动。" },
      { id: "updates", title: "成员动态", body: "查看公开动态。" },
      { id: "owner", title: "主理方", body: "查看主理方和加入方式。" },
    ];
  if (route.startsWith("/community/assignments/"))
    return [
      {
        id: "work",
        title: "作业内容",
        body: "查看课程作业、作品说明和成果证据。",
      },
      { id: "course", title: "关联课程", body: "返回课程详情和共学空间。" },
      {
        id: "visibility",
        title: "公开范围",
        body: "仅展示用户主动公开的内容，个人学习记录仍在个人中心。",
      },
    ];
  if (route.startsWith("/capabilities/tools/"))
    return [
      { id: "position", title: "一句话定位", body: "先说明工具解决什么问题。" },
      { id: "review", title: "Argi 评测", body: "易用性、效果和性价比。" },
      { id: "scenarios", title: "适用场景", body: "使用统一场景分类。" },
      { id: "price", title: "价格与平台", body: "显示价格模式与支持平台。" },
      { id: "courses", title: "相关教程与课程", body: "连接知识库和AI学习。" },
      { id: "island", title: "工具岛", body: "查看岛主、成员和精华内容。" },
    ];
  if (route.startsWith("/capabilities/datasets/"))
    return [
      {
        id: "overview",
        title: "数据集概览",
        body: "领域、数据类型、格式、规模和更新时间。",
      },
      {
        id: "license",
        title: "许可与获取方式",
        body: "显示许可、费用和官方来源。",
      },
      {
        id: "cases",
        title: "适用任务与案例",
        body: "查看适用任务和关联案例。",
      },
      { id: "provider", title: "提供方", body: "查看提供方和联系方式。" },
    ];
  if (route.startsWith("/capabilities/workflows/"))
    return [
      {
        id: "overview",
        title: "工作流说明",
        body: "查看场景、输入、输出和复杂度。",
      },
      { id: "steps", title: "步骤", body: "显示每一步使用的工具。" },
      {
        id: "permissions",
        title: "账号与权限",
        body: "查看外部账号、授权和退出方式。",
      },
    ];
  if (route.startsWith("/capabilities/solutions/"))
    return [
      { id: "problem", title: "场景问题", body: "查看方案解决的问题。" },
      { id: "plan", title: "方案架构", body: "查看工具组合与实施步骤。" },
      {
        id: "provider",
        title: "方案提供方",
        body: "显示方案方和联合发布状态。",
      },
      { id: "case", title: "案例与效果", body: "查看案例、成本和风险。" },
    ];
  if (route.endsWith("/read"))
    return [
      { id: "content", title: "正文", body: "按章节连续阅读作品正文。" },
      { id: "chapters", title: "章节导航", body: "在目录和上下章节之间切换。" },
      { id: "settings", title: "阅读设置", body: "调整字体和字号。" },
      {
        id: "progress",
        title: "阅读进度",
        body: "进度仅保存在用户本人记录中。",
      },
    ];
  if (route.startsWith("/creation/works/"))
    return [
      {
        id: "intro",
        title: "作品简介",
        body: "查看内容类型、简介和策展信息。",
      },
      {
        id: "team",
        title: "作者与项目关系",
        body: "查看作者、IP/角色和实际参与本作品的团队关系。",
      },
      {
        id: "tools",
        title: "AI 工具使用说明",
        body: "显示作品公开的AI使用说明。",
      },
      {
        id: "actions",
        title: "收藏、关注与分享",
        body: "使用作品详情页定义的互动。",
      },
      { id: "related", title: "相关作品推荐", body: "查看同类型作品。" },
    ];
  if (route.startsWith("/creation/contests/"))
    return [
      { id: "theme", title: "月赛主题", body: "查看主题和规则。" },
      { id: "stage", title: "当前阶段", body: "初选、评审、投票或获奖展。" },
      { id: "works", title: "参赛作品", body: "查看作品和当前票数。" },
      { id: "awards", title: "获奖作品展", body: "展示各奖项获奖作品。" },
    ];
  if (route.startsWith("/creation/relay/"))
    return [
      {
        id: "theme",
        title: "接龙命题",
        body: "查看命题、接龙形态和最终作品目标。",
      },
      {
        id: "previous",
        title: "已完成章节",
        body: "按顺序查看前文和每位参与者的公开贡献。",
      },
      {
        id: "progress",
        title: "接龙进度",
        body: "显示已完成、正在承接和待承接章节。",
      },
      {
        id: "result",
        title: "完整作品",
        body: "接龙完成后进入连续阅读，并保留个人贡献关系。",
      },
    ];
  if (route.startsWith("/creation/critics/"))
    return [
      {
        id: "profile",
        title: "影评人介绍",
        body: "查看公开身份、介绍和外部账号入口。",
      },
      { id: "works", title: "已推荐作品", body: "查看其公开推荐的作品。" },
      { id: "reviews", title: "已写评论", body: "查看公开评议内容。" },
    ];
  if (route.startsWith("/creation/authors/"))
    return [
      {
        id: "profile",
        title: "作者介绍",
        body: "查看创作方向、简介和可合作范围。",
      },
      { id: "works", title: "作品列表", body: "查看已公开作品。" },
      {
        id: "relay",
        title: "参与接龙项目",
        body: "查看其在命题接龙中的公开贡献。",
      },
    ];
  if (route.startsWith("/creation/ips/"))
    return [
      {
        id: "profile",
        title: "角色介绍",
        body: "查看角色设定和公开使用边界。",
      },
      { id: "works", title: "关联作品", body: "查看该角色出现的作品。" },
      { id: "creator", title: "创作者", body: "查看角色创作者与权利说明。" },
    ];
  if (route.startsWith("/creation/authors/"))
    return [
      {
        id: "profile",
        title: "制作团队介绍",
        body: "查看成员分工、擅长方向和可合作范围。",
      },
      { id: "works", title: "团队作品", body: "查看已公开作品和参与关系。" },
      {
        id: "cooperation",
        title: "合作方式",
        body: "联系前查看合作状态和授权边界。",
      },
    ];
  if (route.startsWith("/hardware/products/"))
    return [
      {
        id: "overview",
        title: "产品概览",
        body: "产品名称、厂商、定位和适用人群。",
      },
      { id: "highlights", title: "核心亮点", body: "展示核心亮点。" },
      {
        id: "scenarios",
        title: "应用场景",
        body: "查看厂商案例和平台收录案例。",
      },
      {
        id: "materials",
        title: "完整规格资料",
        body: "通过文件查看参数，不在页面堆砌参数。",
      },
      {
        id: "reviews",
        title: "实测与测评",
        body: "区分厂商提供、官方公开和平台实测。",
      },
      {
        id: "development",
        title: "二开与学习资源",
        body: "查看SDK、教程、案例和环境。",
      },
      { id: "vendor", title: "厂商信息", body: "查看厂商主页与联系边界。" },
    ];
  if (route.startsWith("/hardware/reviews/"))
    return [
      { id: "conclusion", title: "测评结论", body: "查看适合与不适合的场景。" },
      { id: "method", title: "测试方法", body: "查看环境、方法和证据来源。" },
      { id: "experience", title: "实际体验", body: "查看优点、限制和风险。" },
    ];
  if (route.startsWith("/hardware/tutorials/"))
    return [
      {
        id: "tutorial-fit",
        title: "适用硬件与版本",
        body: "先确认硬件、系统、SDK 与 ROS 2 版本关系。",
      },
      {
        id: "tutorial-prerequisites",
        title: "前置条件",
        body: "准备环境、权限、安全与恢复条件。",
      },
      {
        id: "tutorial-steps",
        title: "连续步骤",
        body: "按环境、依赖、基础通信和硬件联调顺序推进。",
      },
      {
        id: "tutorial-output",
        title: "预期输出",
        body: "说明完成后应得到什么可核验结果。",
      },
      {
        id: "tutorial-troubleshooting",
        title: "失败处理",
        body: "按网络、驱动、权限和硬件连接定位问题并回退。",
      },
      {
        id: "tutorial-source",
        title: "SDK 与资料来源",
        body: "显示官方来源、适用版本和最后核验时间。",
      },
      {
        id: "tutorial-products",
        title: "对应产品",
        body: "返回适用产品，继续查看参数、测评和二开资源。",
      },
    ];
  if (route.startsWith("/hardware/vendors/"))
    return [
      {
        id: "profile",
        title: "厂商简介",
        body: "查看厂商公开介绍和资料来源。",
      },
      {
        id: "products",
        title: "产品与方案",
        body: "查看厂商已收录的产品和方案。",
      },
      { id: "resources", title: "开发资料", body: "查看公开SDK、文档和教程。" },
      { id: "events", title: "厂商活动", body: "查看公开活动和当前状态。" },
    ];
  return [
    { id: "overview", title: "介绍", body: config.summary },
    {
      id: "relations",
      title: "相关内容",
      body: "查看与本对象直接关联的公开内容。",
    },
    {
      id: "source",
      title: "来源与状态",
      body: "查看来源、更新时间和当前状态。",
    },
  ];
};

const SourceLine = ({ item }: { item: V2CatalogItem }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-slate-600">
    <span className="inline-flex items-center gap-1.5">
      <ShieldCheck size={12} /> 内容提供：{item.provider}
    </span>
    <span className="inline-flex items-center gap-1.5">
      <Clock3 size={12} /> 更新于 {item.updatedAt}
    </span>
  </div>
);

const CatalogCard = ({
  item,
  onNavigate,
}: {
  item: V2CatalogItem;
  onNavigate: (path: string) => void;
}) => {
  const hardware = hardwareCatalogForCatalogItem(item);
  return (
    <article className="v2-card group flex min-h-[280px] flex-col overflow-hidden rounded-[24px] border border-white/8 bg-white/[0.035] argi-transition duration-300 hover:-translate-y-1 hover:border-[#14D1A0]/28 hover:bg-white/[0.055]">
      <button
        data-skip-product-interaction
        onClick={() => onNavigate(item.route)}
        className="relative h-28 overflow-hidden border-b border-white/6 text-left"
        aria-label={`打开${item.title}`}
      >
        <img
          width={1200}
          height={800}
          src={item.cover}
          alt=""
          className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#010409] via-[#010409]/25 to-transparent" />
        <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
          <span className="text-[10px] uppercase tracking-[0.2em] text-white/55">
            {hardware?.categoryLabel ?? item.type}
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 text-[9px] ${statusStyle[item.status]}`}
          >
            {hardware?.availabilityLabel ?? item.statusLabel}
          </span>
        </div>
      </button>
      <div className="flex flex-1 flex-col p-5">
        <p className="mb-2 text-[11px] font-mono text-slate-600">
          {hardware ? `${hardware.vendorName} · ${hardware.cooperationLabel}` : item.provider}
        </p>
        <h2 className="text-lg font-semibold leading-snug text-slate-100">
          {item.title}
        </h2>
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-500">
          {hardware?.summary ?? item.summary}
        </p>
        {hardware ? (
          <div className="mt-4 grid gap-2 text-[11px] text-slate-500">
            <p><span className="text-slate-300">产品类型</span>：{hardware.productType}</p>
            <p><span className="text-slate-300">适合人群</span>：{hardware.userTypes.join(" / ")}</p>
            <p><span className="text-slate-300">应用场景</span>：{hardware.scenarios.join(" / ")}</p>
            <p><span className="text-slate-300">来源</span>：{hardware.sourceName} · {hardware.materialAsOf}</p>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/7 bg-white/4 px-2.5 py-1 text-[10px] text-slate-500"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="truncate text-[10px] text-slate-600">
            {hardware ? hardware.dataNature : item.provider}
          </span>
          <button
            data-skip-product-interaction
            onClick={() => onNavigate(item.route)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-[#14D1A0] argi-transition group-hover:gap-2"
          >
            {item.action}
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
};

const HardwareCompareTable = ({
  items,
  onNavigate,
}: {
  items: V2CatalogItem[];
  onNavigate: (path: string) => void;
}) => {
  const { products, rows } = hardwareCompareRows(items);
  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-[#14D1A0]/20 bg-[#14D1A0]/7 p-5">
        <p className="text-[10px] uppercase tracking-widest text-[#14D1A0]">LOCAL_SYNTHETIC</p>
        <h2 className="mt-2 text-xl font-semibold text-slate-100">最多比较 4 项硬件产品</h2>
        <p className="mt-2 text-sm leading-7 text-slate-400">
          参数来自产品对应来源与模板；缺失字段显示“待核验”，不会补造参数、合作、在售、报价或交易结果。
        </p>
      </div>
      <div className="overflow-x-auto rounded-[26px] border border-white/8 bg-white/[0.035]">
        <table className="min-w-[860px] w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/8 text-xs text-slate-500">
              <th className="p-5">对比维度</th>
              {products.map((product) => (
                <th key={product.id} className="p-5 text-slate-200">
                  {product.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { label: "六类目录", values: products.map((product) => product.categoryLabel) },
              { label: "产品类型", values: products.map((product) => product.productType) },
              { label: "适合人群", values: products.map((product) => product.userTypes.join(" / ")) },
              { label: "应用场景", values: products.map((product) => product.scenarios.join(" / ")) },
              { label: "厂商与来源", values: products.map((product) => `${product.vendorName} · ${product.sourceName}`) },
              { label: "合作/交易边界", values: products.map((product) => `${product.cooperationLabel} · ${product.availabilityLabel}`) },
              ...rows.map((row) => ({ label: row.field, values: row.values.map((value) => value.displayValue) })),
            ].map((row) => (
              <tr key={row.label} className="border-b border-white/6 last:border-0">
                <th className="p-5 text-xs font-medium text-slate-500">{row.label}</th>
                {row.values.map((value, index) => (
                  <td key={`${row.label}-${products[index]?.id ?? index}`} className={value === "待核验" ? "p-5 text-[#F6C177]" : "p-5 text-slate-400"}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th className="p-5 text-xs font-medium text-slate-500">查看</th>
              {products.map((product) => (
                <td key={product.id} className="p-5">
                  <button data-skip-product-interaction onClick={() => onNavigate(product.route)} className="text-[#14D1A0]">
                    查看详情
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};

const LandingPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) => {
  const heroItems = (config.sections ?? [])
    .flatMap((section) => section.items)
    .slice(0, 3);
  const hardwareCategories = [
    ["具身智能与机器人", "机器人本体、控制与二次开发"],
    ["AI算力硬件", "训练、推理与边缘部署"],
    ["智能感知", "视觉、传感与现场数据采集"],
    ["AI二开资源与生态", "SDK、教程与开发资料"],
    ["AI消费硬件", "面向个人体验的智能设备"],
    ["AI 实验室建设", "设备组合、课程与共建方案"],
  ];
  const openHardwareCategory = (category: string) => {
    window.sessionStorage.setItem("argiai-v8-hardware-category", category);
    onNavigate("/hardware/products");
  };
  return (
    <div className="mx-auto max-w-7xl space-y-12 pb-12">
      <header className="v2-hero relative grid overflow-hidden rounded-[32px] border border-white/8 bg-white/[0.035] lg:grid-cols-[minmax(0,1fr)_42%]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(20,209,160,0.18),transparent_34%),radial-gradient(circle_at_85%_75%,rgba(43,89,195,0.24),transparent_38%)]" />
        <div className="relative max-w-3xl px-6 py-12 md:px-10 md:py-16">
          <h1 className="text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            {config.title}
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400 md:text-base">
            {config.summary}
          </p>
        </div>
        <div className="relative hidden min-h-[420px] grid-cols-2 gap-2 p-3 lg:grid">
          {heroItems.map((entry, index) => (
            <button
              key={entry.id}
              data-skip-product-interaction
              onClick={() => onNavigate(entry.route)}
              className={`group relative overflow-hidden rounded-[24px] text-left ${index === 0 ? "row-span-2" : ""}`}
            >
              <img
                width={1200}
                height={800}
                src={entry.cover}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
              <div className="absolute inset-x-4 bottom-4">
                <span className="text-[10px] text-white/55">{entry.type}</span>
                <p className="mt-1 text-sm font-semibold text-white">
                  {entry.title}
                </p>
              </div>
            </button>
          ))}
        </div>
      </header>
      {config.route === "/hardware" && (
        <section aria-labelledby="hardware-categories-title">
          <div className="mb-5 border-b border-white/7 pb-4">
            <h2
              id="hardware-categories-title"
              className="text-2xl font-semibold text-slate-100"
            >
              按产品类型查看
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              从产品类型进入，再按使用人群和应用场景缩小范围。
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {hardwareCategories.map(([title, summary]) => (
              <button
                key={title}
                type="button"
                onClick={() => openHardwareCategory(title)}
                className="group min-h-32 rounded-[24px] border border-white/8 bg-white/[0.025] p-5 text-left transition hover:-translate-y-0.5 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#14D1A0]"
              >
                <span className="text-lg font-semibold text-slate-100 group-hover:text-[#14D1A0]">
                  {title}
                </span>
                <span className="mt-3 block text-sm leading-6 text-slate-500">
                  {summary}
                </span>
                <span className="mt-5 inline-flex items-center gap-1 text-xs text-[#14D1A0]">
                  查看产品与方案
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {(config.sections ?? []).map((section) => (
        <section key={section.title}>
          <div className="mb-5 flex items-end justify-between gap-5 border-b border-white/7 pb-4">
            <div>
              <h2 className="text-2xl font-semibold text-slate-100">
                {section.title}
              </h2>
              <p className="mt-2 text-sm text-slate-500">{section.summary}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-2">
              <button
                data-skip-product-interaction
                onClick={() => onNavigate(section.route)}
                className="inline-flex min-h-11 items-center gap-1 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                {section.actionLabel ?? "查看全部"}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
              {section.secondaryRoute && (
                <button
                  data-skip-product-interaction
                  onClick={() => onNavigate(section.secondaryRoute!)}
                  className="inline-flex min-h-11 items-center gap-1 text-xs text-[#9A8CFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A8CFF]"
                >
                  {section.secondaryActionLabel ?? "继续查看"}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {section.items.slice(0, 4).map((entry) => (
              <CatalogCard
                key={entry.id}
                item={entry}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

const ListPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) => {
  const initialHardwareCategory =
    config.route === "/hardware/products"
      ? (window.sessionStorage.getItem("argiai-v8-hardware-category") ?? "全部")
      : "全部";
  const [activeFilter, setActiveFilter] = useState(initialHardwareCategory);
  const [hardwareAudience, setHardwareAudience] = useState("全部");
  const [hardwareScenario, setHardwareScenario] = useState("全部");
  useEffect(() => {
    const nextHardwareCategory =
      config.route === "/hardware/products"
        ? (window.sessionStorage.getItem("argiai-v8-hardware-category") ??
          "全部")
        : "全部";
    setActiveFilter(nextHardwareCategory);
    setHardwareAudience("全部");
    setHardwareScenario("全部");
    window.sessionStorage.removeItem("argiai-v8-hardware-category");
  }, [config.route]);
  const allItems = config.items ?? [];
  const visibleItems = (() => {
    if (config.route === "/hardware/products") {
      return allItems.filter(
        (entry) =>
          (activeFilter === "全部" || entry.tags.includes(activeFilter)) &&
          (hardwareAudience === "全部" ||
            entry.tags.includes(hardwareAudience)) &&
          (hardwareScenario === "全部" ||
            entry.tags.includes(hardwareScenario)),
      );
    }
    if (activeFilter === "全部") return allItems;
    if (config.route === "/community/opc") {
      return allItems.filter((entry) =>
        activeFilter === "城市"
          ? entry.type.includes("城市")
          : entry.type.includes("主题"),
      );
    }
    if (config.route === "/community/circles") {
      if (activeFilter === "最活跃") return [...allItems];
      return allItems.filter((entry) => entry.type === activeFilter);
    }
    if (config.route === "/community/co-creation") {
      return allItems.filter((entry) => entry.type === activeFilter);
    }
    if (config.route === "/community/knowledge") {
      return allItems.filter((entry) => entry.type === activeFilter);
    }
    if (config.route === "/community/opportunities") {
      return allItems.filter((entry) => entry.type === activeFilter);
    }
    return allItems;
  })();
  const actionMap: Record<string, { label: string; route: string }[]> = {
    "/learning/instructors": [
      { label: "讲师入驻申请", route: "/learning/instructors/apply" },
    ],
    "/learning/co-learning": [
      {
        label: "提交学习内容",
        route: "/learning/co-learning/datawhale-llm/submit",
      },
    ],
    "/community/events": [
      { label: "发起活动", route: "/community/events/create" },
    ],
    "/community/opc": [
      { label: "申请创建 OPC 空间", route: "/community/opc/apply" },
    ],
    "/community/circles": [
      { label: "申请创建圈子", route: "/community/circles/apply" },
    ],
    "/community/knowledge": [
      { label: "知识库投稿", route: "/community/knowledge/submit" },
    ],
    "/community/opportunities": [
      { label: "发布机会", route: "/community/opportunities/publish" },
      {
        label: "企业合作申请",
        route: "/community/opportunities/company/apply",
      },
    ],
    "/capabilities/tools": [
      { label: "比较工具", route: "/capabilities/compare" },
    ],
    "/capabilities/datasets": [
      { label: "发布数据需求", route: "/capabilities/datasets/request" },
    ],
    "/creation/works": [{ label: "提交作品", route: "/creation/works/submit" }],
  };
  const pageActions = actionMap[config.route] ?? [];
  return (
    <div
      data-page-id={config.route === "/community/knowledge" ? "UI-C015" : undefined}
      className="mx-auto max-w-7xl"
    >
      <header className="mb-8 border-b border-white/7 pb-8">
        <div>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-slate-100 md:text-5xl">
            {config.title}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-500 md:text-base">
            {config.summary}
          </p>
          {!!pageActions.length && (
            <div className="mt-5 flex flex-wrap gap-2">
              {pageActions.map((action) => (
                <button
                  key={action.route}
                  data-skip-product-interaction
                  onClick={() => onNavigate(action.route)}
                  className="rounded-2xl border border-[#14D1A0]/28 bg-[#14D1A0]/8 px-4 py-2.5 text-xs font-medium text-[#14D1A0]"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      {config.route === "/hardware/products" && (
        <div className="mb-7 space-y-3 rounded-[24px] border border-white/8 bg-white/[0.025] p-4">
          {[
            [
              "产品类型",
              ["全部", ...HARDWARE_CATEGORY_LABELS],
              activeFilter,
              setActiveFilter,
            ],
            [
              "适合人群",
              ["全部", "个人", "开发者", "企业", "教育"],
              hardwareAudience,
              setHardwareAudience,
            ],
            [
              "应用场景",
              [
                "全部",
                "具身智能研究",
                "边缘推理",
                "机器人感知",
                "机器人学习",
                "实验室建设",
              ],
              hardwareScenario,
              setHardwareScenario,
            ],
          ].map(([label, options, value, setter]) => (
            <div
              key={label as string}
              className="grid gap-2 sm:grid-cols-[76px_minmax(0,1fr)] sm:items-center"
            >
              <span className="text-xs text-slate-500">{label as string}</span>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {(options as string[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={value === option}
                    onClick={() =>
                      (setter as React.Dispatch<React.SetStateAction<string>>)(
                        option,
                      )
                    }
                    className={`min-h-10 shrink-0 rounded-full border px-3 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${value === option ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 bg-white/3 text-slate-500 hover:border-[#14D1A0]/25 hover:text-slate-300"}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div
        className={`${config.route === "/hardware/products" ? "hidden" : "mb-7 flex"} items-center gap-2 overflow-x-auto pb-2 no-scrollbar`}
      >
        <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-[10px] text-slate-600">
          <Filter size={12} />
          筛选
        </span>
        {["全部", ...(config.filters ?? [])].map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={activeFilter === filter}
            onClick={() => setActiveFilter(filter)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${
              activeFilter === filter
                ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]"
                : "border-white/8 bg-white/3 text-slate-500 hover:border-[#14D1A0]/25 hover:text-slate-300"
            }`}
          >
            {filter}
          </button>
        ))}
      </div>
      {visibleItems.length && config.route === "/community/knowledge" ? (
        <div className="divide-y divide-white/8 border-y border-white/8">
          {visibleItems.map((entry) => (
            <article
              key={entry.id}
              className="grid gap-5 py-6 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-center"
            >
              <img
                width={1200}
                height={800}
                src={entry.cover}
                alt=""
                className="h-28 w-full rounded-2xl object-cover md:h-24"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#60A5FA]">{entry.type}</span>
                  <span className="text-slate-600">{entry.provider}</span>
                  <span className="text-slate-600">{entry.updatedAt}</span>
                </div>
                <h2 className="mt-2 text-xl font-semibold leading-8 text-white">
                  {entry.title}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-400">
                  {entry.summary}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {entry.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/8 px-2.5 py-1 text-[11px] text-slate-500"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate(entry.route)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-[#60A5FA]/30 px-4 text-sm font-medium text-[#93C5FD] hover:bg-[#60A5FA]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
              >
                查看导读
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      ) : visibleItems.length ? (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {visibleItems.map((entry) => (
            <CatalogCard key={entry.id} item={entry} onNavigate={onNavigate} />
          ))}
        </div>
      ) : (
        <div className="rounded-[24px] border border-white/8 bg-white/[0.035] px-6 py-12 text-center text-sm text-slate-500">
          当前分类暂无可展示内容。
        </div>
      )}
    </div>
  );
};

const DashboardPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) => {
  const items = config.items ?? [];
  const isCompare = config.route === "/hardware/compare";
  const compareItems = isCompare ? items.slice(0, 4) : items;
  const isProfileOverview =
    config.route === "/profile" || config.route === "/profile/overview";
  const profileDestinations = [
    ["我的学习", "课程、共学、训练营、竞赛与本人学习记录", "/profile/learning"],
    ["我的工具", "收藏、分类、排序与可恢复的工具关系", "/profile/tools"],
    ["我的收藏", "从课程、作品、活动与硬件回到原始内容", "/profile/favorites"],
    ["我的创作", "作品、投稿、月赛与接龙参与", "/profile/creations"],
    ["我的机会", "申请、发布、沟通与状态记录", "/profile/opportunities"],
    ["我的硬件", "收藏、对比清单与咨询记录", "/profile/hardware"],
    ["通知", "从状态变化回到对应内容", "/profile/notifications"],
    [
      "学习记录与授权",
      "默认私有，按具体用途授权或撤回",
      "/profile/learning-records",
    ],
    ["个人设置", "账号、隐私、通知与 Argi 设置入口", "/profile/settings"],
  ];
  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-8 border-b border-white/7 pb-8">
        <h1 className="text-3xl font-semibold text-slate-100 md:text-5xl">
          {config.title}
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-500">
          {config.summary}
        </p>
      </header>
      {isProfileOverview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {profileDestinations.map(([title, body, route]) => (
              <button
                key={route}
                data-skip-product-interaction
                onClick={() => onNavigate(route)}
                className="group rounded-3xl border border-white/8 bg-white/3 p-6 text-left transition hover:-translate-y-0.5 hover:border-[#14D1A0]/28"
              >
                <p className="text-lg font-semibold text-slate-100 group-hover:text-[#14D1A0]">
                  {title}
                </p>
                <p className="mt-3 text-sm leading-6 text-slate-500">{body}</p>
                <span className="mt-6 inline-flex items-center gap-1 text-xs text-[#14D1A0]">
                  查看
                  <ArrowRight size={13} />
                </span>
              </button>
            ))}
          </div>
          <section className="mt-10">
            <div className="mb-5 flex items-end justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-100">
                  最近参与
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  从个人记录回到原始课程、工具、作品或活动。
                </p>
              </div>
            </div>
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {items.map((entry) => (
                <CatalogCard
                  key={entry.id}
                  item={entry}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </section>
        </>
      ) : isCompare ? (
        <HardwareCompareTable items={compareItems} onNavigate={onNavigate} />
      ) : (
        <>
          <div className="mb-7 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/8 bg-white/3 p-5">
              <p className="text-[10px] text-slate-600">当前记录</p>
              <p className="mt-2 text-3xl font-semibold text-slate-100">
                {items.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/3 p-5">
              <p className="text-[10px] text-slate-600">可见范围</p>
              <p className="mt-2 text-sm font-medium text-slate-200">
                默认仅本人
              </p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/3 p-5">
              <p className="text-[10px] text-slate-600">最近更新</p>
              <p className="mt-2 text-sm font-medium text-slate-200">
                来自你的最新活动
              </p>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {items.map((entry) => (
              <CatalogCard
                key={entry.id}
                item={entry}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const DetailPage = ({
  config,
  onBack,
  onNavigate,
}: {
  config: V2PageConfig;
  onBack: () => void;
  onNavigate: (path: string) => void;
}) => {
  const entry = config.item!;
  const longSections = detailSections(config);
  const [state, setState] = useState<"idle" | "confirm" | "done">("idle");
  const relatedActionMap: Record<string, { label: string; route: string }[]> = {
    "/learning/co-learning/datawhale-llm": [
      {
        label: "提交学习内容",
        route: "/learning/co-learning/datawhale-llm/submit",
      },
    ],
    "/creation/works/seventh-recruit": [
      { label: "开始阅读", route: "/creation/works/seventh-recruit/read" },
    ],
    "/creation/contests/august-city": [
      { label: "投票", route: "/creation/contests/august-city/vote" },
      {
        label: "月赛获奖作品展",
        route: "/creation/contests/august-city/winners",
      },
    ],
    "/creation/relay/city-memory": [
      { label: "我来接下一段", route: "/creation/relay/write" },
      { label: "查看公开成果", route: "/creation/relay/city-memory/outcome" },
    ],
    "/hardware/tutorials/ros2-setup": [
      { label: "查看对应产品", route: "/hardware/products/unitree-g1" },
    ],
  };
  const relatedActions = relatedActionMap[config.route] ?? [];
  const primaryRouteMap: Record<string, string> = {
    "/community/events/campus-night": "/community/events/campus-night/apply",
    "/community/opportunities/ai-product-intern":
      "/community/opportunities/ai-product-intern/apply",
  };
  const primaryRoute = primaryRouteMap[config.route];
  const actionResult = (() => {
    const action = config.primaryAction;
    if (entry.status === "external" || /前往|打开|观看|阅读/.test(action)) {
      return "已确认继续前往内容提供方；最终结果以对方页面显示为准。";
    }
    if (/报名|申请|加入|参与|咨询|联系|投递/.test(action)) {
      return "已记录你的选择；请在对应页面继续填写，并以提交后的状态为准。";
    }
    if (/收藏|保存|记录|关注|比较|对比/.test(action)) {
      return "已加入你的个人清单，可从个人中心继续查看或撤销。";
    }
    return "操作已记录，可在这里继续查看结果。";
  })();
  return (
    <div className="mx-auto max-w-7xl">
      <button
        data-skip-product-interaction
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]"
      >
        <ArrowLeft size={14} />
        返回列表
      </button>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <article className="v2-detail overflow-hidden rounded-[28px] border border-white/8 bg-white/[0.035]">
          <div className="relative min-h-72 overflow-hidden border-b border-white/7 p-7 md:min-h-[430px] md:p-10">
            <img
              width={1200}
              height={800}
              src={entry.cover}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#010409] via-[#010409]/45 to-black/5" />
            <div className="relative z-10 flex min-h-44 flex-col justify-end">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className="text-[10px] uppercase tracking-[0.24em] text-[#14D1A0]">
                  {config.eyebrow}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[9px] ${statusStyle[entry.status]}`}
                >
                  {entry.statusLabel}
                </span>
              </div>
              <h1 className="max-w-4xl text-3xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
                {entry.title}
              </h1>
              <p className="mt-4 text-sm text-white/55">{entry.provider}</p>
            </div>
          </div>
          <div className="space-y-8 p-6 md:p-9">
            <section>
              <h2 className="text-lg font-semibold text-slate-100">内容简介</h2>
              <p className="mt-3 text-sm leading-7 text-slate-400">
                {entry.summary}
              </p>
            </section>
            {!!entry.facts?.length && (
              <section className="grid gap-3 md:grid-cols-2">
                {entry.facts.map((fact) => (
                  <div
                    key={fact}
                    className="flex items-start gap-3 rounded-2xl border border-white/7 bg-white/3 p-4 text-sm leading-6 text-slate-400"
                  >
                    <CheckCircle2
                      size={16}
                      className="mt-1 shrink-0 text-[#14D1A0]"
                    />
                    {fact}
                  </div>
                ))}
              </section>
            )}
            {longSections.map((section) => (
              <section
                id={section.id}
                key={section.id}
                className="border-t border-white/7 pt-8"
              >
                <div className="grid gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
                  <h2 className="text-xl font-semibold text-slate-100">
                    {section.title}
                  </h2>
                  <div>
                    <p className="max-w-3xl text-sm leading-7 text-slate-400">
                      {section.body}
                    </p>
                    <div className="mt-5 grid gap-3">
                      {detailPoints(config.route, section, entry).map(
                        (point, index) => (
                          <div
                            key={`${section.id}-${index}`}
                            className="flex items-start gap-3 rounded-2xl border border-white/7 bg-white/3 p-4 text-sm leading-6 text-slate-400"
                          >
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#14D1A0]" />
                            {point}
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              </section>
            ))}
            <SourceLine item={entry} />
          </div>
        </article>
        <aside className="xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-[24px] border border-white/9 bg-[#07111D]/90 p-5 shadow-2xl shadow-black/30 backdrop-blur-xl">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-600">
              下一步
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-100">
              {config.primaryAction}
            </h2>
            {state === "idle" && (
              <button
                data-skip-product-interaction
                onClick={() =>
                  primaryRoute ? onNavigate(primaryRoute) : setState("confirm")
                }
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#010409] hover:bg-[#14D1A0]/90"
              >
                {config.primaryAction}
                <ArrowRight size={15} />
              </button>
            )}
            {state === "confirm" && (
              <div className="mt-5 rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/8 p-4">
                <p className="text-xs leading-6 text-[#F6C177]">
                  确认继续此操作？
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    data-skip-product-interaction
                    onClick={() => setState("done")}
                    className="flex-1 rounded-xl bg-[#14D1A0] px-3 py-2 text-xs font-medium text-[#010409]"
                  >
                    确认
                  </button>
                  <button
                    data-skip-product-interaction
                    onClick={() => setState("idle")}
                    className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400"
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
            {state === "done" && (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#14D1A0]"
              >
                <CheckCircle2 size={16} className="mb-2" />
                {actionResult}
              </div>
            )}
            {!!relatedActions.length && (
              <div className="mt-3 grid gap-2">
                {relatedActions.map((action) => (
                  <button
                    key={action.route}
                    data-skip-product-interaction
                    onClick={() => onNavigate(action.route)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/7 text-xs font-medium text-[#14D1A0]"
                  >
                    {action.label}
                    <ArrowRight size={13} />
                  </button>
                ))}
              </div>
            )}
            <button className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/9 bg-white/4 text-xs text-slate-400 hover:bg-white/7">
              <Bookmark size={14} />
              {config.secondaryAction}
            </button>
            {entry.status === "external" && (
              <p className="mt-4 flex items-start gap-2 text-[10px] leading-5 text-slate-600">
                <ExternalLink size={12} className="mt-0.5 shrink-0" />
                离开 Argi 后，请以内容提供方页面显示的状态为准。
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

const ArgiSettingsPage = ({ config }: { config: V2PageConfig }) => {
  const [languageStyle, setLanguageStyle] = useState<"正式" | "轻松">("正式");
  const [detailLevel, setDetailLevel] = useState<"简洁" | "详细">("简洁");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [preferences, setPreferences] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const modules = ["AI学习", "AI能力", "内容创作", "AI硬件", "社区"];

  const saveSettings = () => {
    window.localStorage.setItem(
      "argiai.assistant.preferences",
      JSON.stringify({
        languageStyle,
        detailLevel,
        memoryEnabled,
        preferences,
      }),
    );
    setSaved(true);
  };

  const togglePreference = (module: string) => {
    setPreferences((current) =>
      current.includes(module)
        ? current.filter((item) => item !== module)
        : [...current, module],
    );
    setSaved(false);
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="v2-detail rounded-[28px] border border-white/8 bg-white/[0.035] p-6 md:p-10">
        <h1 className="text-3xl font-semibold text-slate-100 md:text-5xl">
          {config.title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-500">
          {config.summary}
        </p>
        <div className="mt-8 space-y-6">
          <section className="rounded-2xl border border-white/8 bg-white/3 p-5">
            <h2 className="text-base font-semibold text-slate-100">语言风格</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {(["正式", "轻松"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setLanguageStyle(option);
                    setSaved(false);
                  }}
                  className={`rounded-xl px-4 py-2.5 text-sm transition ${languageStyle === option ? "bg-[#14D1A0] font-medium text-[#010409]" : "border border-white/10 bg-white/4 text-slate-400 hover:text-slate-200"}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-white/8 bg-white/3 p-5">
            <h2 className="text-base font-semibold text-slate-100">
              回答详细程度
            </h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {(["简洁", "详细"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setDetailLevel(option);
                    setSaved(false);
                  }}
                  className={`rounded-xl px-4 py-2.5 text-sm transition ${detailLevel === option ? "bg-[#14D1A0] font-medium text-[#010409]" : "border border-white/10 bg-white/4 text-slate-400 hover:text-slate-200"}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-white/8 bg-white/3 p-5">
            <div className="flex items-center justify-between gap-5">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  记忆开关
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  允许 Argi 记住我的偏好。
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={memoryEnabled}
                aria-label="允许 Argi 记住我的偏好"
                onClick={() => {
                  setMemoryEnabled((current) => !current);
                  setSaved(false);
                }}
                className={`relative h-7 w-12 rounded-full transition ${memoryEnabled ? "bg-[#14D1A0]" : "bg-slate-700"}`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${memoryEnabled ? "left-6" : "left-1"}`}
                />
              </button>
            </div>
          </section>
          <section className="rounded-2xl border border-white/8 bg-white/3 p-5">
            <h2 className="text-base font-semibold text-slate-100">推荐偏好</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              编辑感兴趣的板块。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {modules.map((module) => (
                <button
                  key={module}
                  type="button"
                  aria-pressed={preferences.includes(module)}
                  onClick={() => togglePreference(module)}
                  className={`rounded-xl px-4 py-2.5 text-sm transition ${preferences.includes(module) ? "bg-[#2B59C3] text-white" : "border border-white/10 bg-white/4 text-slate-400 hover:text-slate-200"}`}
                >
                  {module}
                </button>
              ))}
            </div>
          </section>
        </div>
        {saved ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-6 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-4 text-sm text-[#14D1A0]"
          >
            设置已保存。
          </div>
        ) : (
          <button
            type="button"
            data-skip-product-interaction
            onClick={saveSettings}
            className="mt-6 rounded-2xl bg-[#14D1A0] px-6 py-3 text-sm font-semibold text-[#010409]"
          >
            保存设置
          </button>
        )}
      </div>
    </div>
  );
};

const profileRouteContent: Record<
  string,
  {
    description: string;
    sections: Array<{
      title: string;
      body: string;
      action: string;
      route: string;
    }>;
  }
> = {
  "/profile/learning": {
    description:
      "查看课程、共学、训练营、竞赛和你主动保留的学习记录。学习记录默认仅自己可见。",
    sections: [
      {
        title: "课程与共学",
        body: "回到报名课程或共学页面，继续查看课程内容与可选参与方式。",
        action: "查看课程",
        route: "/learning/courses",
      },
      {
        title: "作业与练习",
        body: "作业是否需要提交，由课程或活动安排决定；不会因为浏览课程自动生成完成结果。",
        action: "查看共学空间",
        route: "/learning/co-learning",
      },
      {
        title: "学习记录与授权",
        body: "按单条记录决定是否公开、用于申请或允许 Argi 读取。",
        action: "管理记录授权",
        route: "/profile/learning-records",
      },
    ],
  },
  "/profile/tools": {
    description:
      "个人中心只提供聚合入口；收藏、分类和最近打开仍在 AI 能力的“我的工具”中管理。",
    sections: [
      {
        title: "我的工具工作台",
        body: "查看收藏工具、个人分类和最近打开，所有调整都回到同一工具工作台。",
        action: "进入我的工具",
        route: "/capabilities/my-tools",
      },
    ],
  },
  "/profile/favorites": {
    description:
      "集中查看你收藏的课程、工具、作品、活动和硬件；打开后回到原内容页面。",
    sections: [
      {
        title: "课程与知识",
        body: "查看收藏课程和社区精选资料。",
        action: "浏览学习内容",
        route: "/learning/courses",
      },
      {
        title: "工具",
        body: "在我的工具中整理收藏和个人分类。",
        action: "查看我的工具",
        route: "/capabilities/my-tools",
      },
      {
        title: "作品与硬件",
        body: "回到作品或产品详情，查看最新内容和可用操作。",
        action: "查看作品",
        route: "/creation/works",
      },
    ],
  },
  "/profile/creations": {
    description:
      "查看收藏作品、关注作者，以及你参与的月赛和接龙；普通用户不会看到不存在的创作进度。",
    sections: [
      {
        title: "收藏的作品",
        body: "回到作品详情继续观看、阅读或查看作者信息。",
        action: "查看作品",
        route: "/creation/works",
      },
      {
        title: "关注的作者",
        body: "通过作品、擅长方向和公开合作范围认识作者。",
        action: "查看作者",
        route: "/creation/authors",
      },
      {
        title: "月赛与接龙",
        body: "查看你参与过的作品月赛、投票和接龙内容。",
        action: "查看作品月赛",
        route: "/creation/contests",
      },
    ],
  },
  "/profile/opportunities": {
    description:
      "查看收藏、申请和参与过的机会。外部处理结果未知时，不会显示为成功。",
    sections: [
      {
        title: "申请记录",
        body: "回到具体机会查看申请材料、当前状态和下一步。",
        action: "查看机会",
        route: "/community/opportunities",
      },
      {
        title: "简历与申请资料",
        body: "维护最多三份简历；每次申请再选择简历、学习记录和作品范围。",
        action: "管理我的简历",
        route: "/profile/resumes",
      },
      {
        title: "学习记录授权",
        body: "学习记录不会自动附带；需要时只选择与本次申请有关的记录。",
        action: "管理学习记录",
        route: "/profile/learning-records",
      },
    ],
  },
  "/profile/hardware": {
    description:
      "查看收藏产品、对比清单和咨询入口；平台不会把厂商尚未确认的结果写成已受理。",
    sections: [
      {
        title: "收藏产品",
        body: "回到产品详情查看参数、适用对象、测评和厂商资料。",
        action: "查看产品",
        route: "/hardware/products",
      },
      {
        title: "对比清单",
        body: "最多选择四项同类产品，使用同一组参数进行比较。",
        action: "开始对比",
        route: "/hardware/compare",
      },
      {
        title: "咨询",
        body: "提交前确认需求和联系方式；这里不会向真实厂商发送信息。",
        action: "查看咨询入口",
        route: "/hardware/consultation",
      },
    ],
  },
  "/profile/notifications": {
    description:
      "按来源查看活动、学习、机会、互动和 Argi 相关通知，每条通知回到对应内容。",
    sections: [
      {
        title: "活动与参与",
        body: "查看活动提醒、月赛投票和社区互动。",
        action: "查看社区活动",
        route: "/community/events",
      },
      {
        title: "学习与作业",
        body: "查看课程、共学和作业相关通知。",
        action: "查看学习内容",
        route: "/learning/courses",
      },
      {
        title: "机会与申请",
        body: "查看申请提交、补充材料和处理结果。",
        action: "查看机会",
        route: "/community/opportunities",
      },
    ],
  },
};

const profileOverviewDestinations = [
  [
    BookOpen,
    "我的学习",
    "课程、共学、训练营、竞赛与学习记录",
    "/profile/learning",
    "2 项",
  ],
  [Wrench, "我的工具", "收藏、个人分类与最近打开", "/profile/tools", "5 项"],
  [
    FolderHeart,
    "我的收藏",
    "课程、工具、作品、活动与硬件",
    "/profile/favorites",
    "4 类",
  ],
  [
    Sparkles,
    "我的创作",
    "收藏作品、关注作者、月赛与接龙",
    "/profile/creations",
    "4 项",
  ],
  [
    BriefcaseBusiness,
    "我的机会",
    "申请记录与本次选择的资料",
    "/profile/opportunities",
    "4 项",
  ],
  [Cpu, "我的硬件", "收藏、对比清单与咨询入口", "/profile/hardware", "5 项"],
] as const;

const ProfileDashboardPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) => {
  const isOverview =
    config.route === "/profile" || config.route === "/profile/overview";
  const content = profileRouteContent[config.route];
  const items = config.items ?? [];

  return (
    <div className="mx-auto max-w-7xl pb-24">
      {!isOverview && (
        <button
          type="button"
          data-skip-product-interaction
          onClick={() => onNavigate("/profile/overview")}
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-4 text-sm text-slate-400 hover:border-[#14D1A0]/30 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          返回个人中心
        </button>
      )}
      <header className="border-b border-white/8 pb-8">
        <p className="text-xs text-[#14D1A0]">个人中心</p>
        <h1 className="mt-3 text-pretty text-3xl font-semibold text-slate-100 md:text-5xl">
          {config.title}
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">
          {content?.description ?? config.summary}
        </p>
      </header>

      {isOverview ? (
        <>
          <section className="mt-8 grid gap-5 rounded-[30px] border border-[#14D1A0]/20 bg-[radial-gradient(circle_at_80%_10%,rgba(20,209,160,.13),transparent_34%),#06101A] p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-8">
            <div className="flex min-w-0 items-center gap-5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#14D1A0]/30 bg-[#14D1A0]/10 text-xl font-semibold text-[#14D1A0]">
                AI
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold text-slate-100">
                    你的个人主页
                  </h2>
                  <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-slate-400">
                    个人账户
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  完善昵称、头像和简介后，可以按自己的选择展示个人资料。
                </p>
              </div>
            </div>
            <button
              type="button"
              data-skip-product-interaction
              onClick={() => onNavigate("/profile/settings")}
              className="inline-flex min-h-11 w-fit items-center justify-center rounded-full border border-white/10 px-5 text-sm text-slate-200 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              编辑资料
            </button>
          </section>

          <section aria-labelledby="profile-modules" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[#14D1A0]">你的内容</p>
                <h2
                  id="profile-modules"
                  className="mt-2 text-2xl font-semibold text-slate-100"
                >
                  从这里回到每一项记录
                </h2>
              </div>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate("/profile/notifications")}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-4 text-sm text-slate-300 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <Bell size={15} aria-hidden="true" />
                查看通知
                <span className="rounded-full bg-[#14D1A0]/12 px-2 py-0.5 text-xs text-[#14D1A0]">
                  3
                </span>
              </button>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {profileOverviewDestinations.map(
                ([Icon, title, body, route, count]) => (
                  <button
                    key={route}
                    type="button"
                    data-skip-product-interaction
                    onClick={() => onNavigate(route)}
                    className="group rounded-[26px] border border-white/8 bg-white/3 p-6 text-left hover:border-[#14D1A0]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#14D1A0]/9 text-[#14D1A0]">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="text-xs tabular-nums text-slate-500">
                        {count}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-slate-100 group-hover:text-[#14D1A0]">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      {body}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-1 text-xs text-[#14D1A0]">
                      查看全部
                      <ArrowRight size={13} aria-hidden="true" />
                    </span>
                  </button>
                ),
              )}
            </div>
          </section>

          <section aria-labelledby="profile-recent" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[#14D1A0]">最近参与</p>
                <h2
                  id="profile-recent"
                  className="mt-2 text-2xl font-semibold text-slate-100"
                >
                  继续查看最近打开的内容
                </h2>
              </div>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate("/profile/settings")}
                className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <Settings2 size={15} aria-hidden="true" />
                账户、隐私与 Argi 设置
              </button>
            </div>
            <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {items.map((entry) => (
                <CatalogCard
                  key={entry.id}
                  item={entry}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(content?.sections ?? []).map((section) => (
              <button
                key={section.title}
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate(section.route)}
                className="group rounded-[26px] border border-white/8 bg-[#06101A] p-6 text-left hover:border-[#14D1A0]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <h2 className="text-lg font-semibold text-slate-100">
                  {section.title}
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-500">
                  {section.body}
                </p>
                <span className="mt-5 inline-flex items-center gap-1 text-xs text-[#14D1A0]">
                  {section.action}
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
              </button>
            ))}
          </section>
          {items.length > 0 && config.route !== "/profile/tools" && (
            <section aria-labelledby="profile-source-items" className="mt-10">
              <p className="text-xs text-[#14D1A0]">相关内容</p>
              <h2
                id="profile-source-items"
                className="mt-2 text-2xl font-semibold text-slate-100"
              >
                打开原内容查看最新信息
              </h2>
              <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {items.map((entry) => (
                  <CatalogCard
                    key={entry.id}
                    item={entry}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

const StandardFormPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) => {
  const draftStorageKey = `argiai-v8-form-draft:${config.route}`;
  const storedDraft = (() => {
    try {
      return JSON.parse(
        window.sessionStorage.getItem(draftStorageKey) ?? "{}",
      ) as {
        values?: Record<number, string>;
        selectedAssets?: string[];
        visibility?: string;
      };
    } catch {
      return {};
    }
  })();
  const [submitted, setSubmitted] = useState(false);
  const [values, setValues] = useState<Record<number, string>>(
    storedDraft.values ?? {},
  );
  const [selectedAssets, setSelectedAssets] = useState<string[]>(
    storedDraft.selectedAssets ?? [],
  );
  const [visibility, setVisibility] = useState(
    storedDraft.visibility ?? "仅本次申请可见",
  );
  const [formError, setFormError] = useState("");
  const isOpportunityApplication =
    config.route.startsWith("/community/opportunities/") &&
    config.route.endsWith("/apply") &&
    config.route !== "/community/opportunities/company/apply";
  const isActivityApplication =
    config.route === "/community/events/campus-night/apply";
  const isOpcObjectApplication =
    config.route.startsWith("/community/opc/") &&
    config.route.endsWith("/apply");
  const isCircleObjectApplication =
    config.route.startsWith("/community/circles/") &&
    config.route.endsWith("/apply");
  const isCocreationObjectApplication =
    config.route.startsWith("/community/co-creation/") &&
    config.route.endsWith("/apply");
  const returnRouteMap: Record<string, { route: string; label: string }> = {
    "/profile/learning-records": {
      route: "/profile/overview",
      label: "返回个人中心",
    },
    "/profile/settings": {
      route: "/profile/overview",
      label: "返回个人中心",
    },
    "/community/events/campus-night/apply": {
      route: "/community/events/campus-night",
      label: "返回活动详情",
    },
    "/community/opportunities/ai-product-intern/apply": {
      route: "/community/opportunities/ai-product-intern",
      label: "返回机会详情",
    },
    "/community/opportunities/campus-showcase/apply": {
      route: "/community/opportunities/campus-showcase",
      label: "返回本机会",
    },
    "/community/opportunities/creator-call/apply": {
      route: "/community/opportunities/creator-call",
      label: "返回本机会",
    },
    "/community/opportunities/robotics-volunteer/apply": {
      route: "/community/opportunities/robotics-volunteer",
      label: "返回本机会",
    },
  };
  const returnTarget =
    returnRouteMap[config.route] ??
    (config.route === "/hardware/consultation"
      ? {
          route:
            window.sessionStorage.getItem(
              "argiai-v8-hardware-consult-return",
            ) ?? "/hardware/products",
          label: "返回产品详情",
        }
      : isOpcObjectApplication
        ? {
            route: config.route.slice(0, -"/apply".length),
            label:
              config.eyebrow === "OPC 项目参与"
                ? "返回项目详情"
                : "返回空间详情",
          }
        : isCircleObjectApplication
          ? {
              route: config.route.slice(0, -"/apply".length),
              label: "返回圈子详情",
            }
          : isCocreationObjectApplication
            ? {
                route: config.route.slice(0, -"/apply".length),
                label: "返回本次共创",
              }
            : undefined);
  useEffect(() => {
    window.sessionStorage.setItem(
      draftStorageKey,
      JSON.stringify({ values, selectedAssets, visibility }),
    );
  }, [draftStorageKey, selectedAssets, values, visibility]);
  const fieldMap: Record<string, string[]> = {
    "/profile/settings": [
      "公开昵称",
      "学习档案可见范围",
      "通知偏好",
      "Argi 设置",
    ],
    "/profile/learning-records": [
      "选择要授权的记录",
      "选择具体用途",
      "接收对象与有效期",
      "撤回方式与影响",
    ],
    "/hardware/consultation": [
      "需求说明",
      "身份与联系方式",
      "应用场景与数量",
      "时间与预算",
    ],
    "/learning/instructors/apply": [
      "讲师 / 机构介绍",
      "擅长方向",
      "拟发布课程",
      "联系方式",
    ],
    "/community/events/create": [
      "活动介绍",
      "时间与地点",
      "参与方式",
      "发起人联系方式",
    ],
    "/community/events/campus-night/apply": [
      "参与人信息",
      "联系方式",
      "参与方式",
      "补充说明",
    ],
    "/community/opc/apply": [
      "空间定位",
      "主理人与团队",
      "城市与场地",
      "内容计划与联系方式",
    ],
    "/community/circles/apply": [
      "圈子主题",
      "主理人介绍",
      "成员与内容规则",
      "活动计划与联系方式",
    ],
    "/community/knowledge/submit": [
      "投稿摘要",
      "内容分类",
      "来源与权利说明",
      "联系方式",
    ],
    "/community/opportunities/company/apply": [
      "企业介绍",
      "招聘方向",
      "联系人",
      "资料来源",
    ],
    "/community/opportunities/publish": [
      "机会介绍",
      "类型与要求",
      "地区与时间",
      "申请方式与联系人",
    ],
    "/community/opportunities/ai-product-intern/apply": [
      "申请说明",
      "与本机会相关的经验",
      "联系信息",
      "可投入时间",
    ],
    "/community/opportunities/campus-showcase/apply": [
      "作品介绍与观看入口",
      "作品类型与完成情况",
      "作者 / 团队与联系信息",
      "素材来源与展示授权说明",
    ],
    "/community/opportunities/creator-call/apply": [
      "作品与创作方向",
      "希望参与的专题内容",
      "作者 / 团队与联系信息",
      "公开展示范围与权利说明",
    ],
    "/community/opportunities/robotics-volunteer/apply": [
      "参与说明",
      "可到场时间",
      "相关活动或内容经验",
      "联系信息",
    ],
    "/learning/co-learning/datawhale-llm/submit": [
      "提交内容",
      "关联课程与章节",
      "可见范围",
      "补充说明",
    ],
    "/capabilities/datasets/request": [
      "数据需求",
      "任务与格式",
      "许可要求",
      "联系信息",
    ],
    "/creation/works/submit": [
      "作品内容",
      "作品类型与标签",
      "作者与团队",
      "素材与权利说明",
    ],
    "/creation/relay/write": [
      "接龙内容",
      "承接章节",
      "素材与权利说明",
      "提交说明",
    ],
    "/creation/contests/august-city/submit": [
      "作品标题与简介",
      "作品文件或可观看链接",
      "作者 / 团队与联系方式",
      "原创、素材与权利说明",
    ],
    "/profile/argi-settings": [
      "语言风格",
      "回答详细程度",
      "记忆开关",
      "推荐偏好",
    ],
  };
  const contextualLabels =
    config.eyebrow === "空间加入"
      ? [
          "希望参与的活动或项目",
          "参与方式与可投入时间",
          "可公开的个人资料",
          "联系方式与补充说明",
        ]
      : config.eyebrow === "OPC 项目参与"
        ? [
            "希望承接的工作",
            "可交付内容与过往案例",
            "可投入时间与协作方式",
            "联系方式与补充说明",
          ]
        : config.eyebrow === "圈子加入"
          ? [
              "关注方向",
              "同意的圈子规则",
              "选择公开的个人资料",
              "参与方式与联系方式",
            ]
          : config.eyebrow === "共创参与"
            ? config.route.includes("/short-drama/")
              ? [
                  "下一段标题与正文",
                  "与上一段的衔接说明",
                  "作者署名",
                  "原创与素材说明",
                ]
              : config.route.includes("/ip-archive/")
                ? [
                    "要补充的角色资料",
                    "与已有设定的关系",
                    "贡献者署名",
                    "素材来源与使用说明",
                  ]
                : config.route.includes("/film-review/")
                  ? [
                      "影评观点与短评正文",
                      "对应的作品内容",
                      "作者署名",
                      "引用与公开素材说明",
                    ]
                  : [
                      "希望补充的内容",
                      "可贡献内容与时间",
                      "作者署名与协作方式",
                      "素材来源与使用说明",
                    ]
            : null;
  const labels = fieldMap[config.route] ??
    contextualLabels ?? ["内容说明", "相关对象", "来源与状态", "联系方式"];
  return (
    <div className="mx-auto max-w-4xl">
      {returnTarget && (
        <div className="mb-5 flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-skip-product-interaction
            onClick={() => onNavigate(returnTarget.route)}
            className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]"
          >
            <ArrowLeft size={14} />
            {returnTarget.label}
          </button>
          {isOpportunityApplication && (
            <button
              type="button"
              data-skip-product-interaction
              onClick={() => onNavigate("/profile/opportunities")}
              className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]"
            >
              我的机会
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}
      <div className="v2-detail rounded-[28px] border border-white/8 bg-white/[0.035] p-6 md:p-10">
        <h1 className="text-3xl font-semibold text-slate-100 md:text-5xl">
          {config.title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-500">
          {config.summary}
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {labels.map((label, index) => {
            const fieldId = `${config.route.replaceAll("/", "-").replace(/^-/, "")}-field-${index + 1}`;
            const hintId = `${fieldId}-label`;
            return (
              <div key={label} className={index === 0 ? "md:col-span-2" : ""}>
                <label
                  htmlFor={fieldId}
                  id={hintId}
                  className="mb-2 block text-xs text-slate-400"
                >
                  {label}
                </label>
                {index === 0 ? (
                  <textarea
                    id={fieldId}
                    name={fieldId}
                    aria-describedby={hintId}
                    required
                    value={values[index] ?? ""}
                    onChange={(event) => {
                      setValues((current) => ({
                        ...current,
                        [index]: event.target.value,
                      }));
                      setFormError("");
                      setSubmitted(false);
                    }}
                    className="min-h-32 w-full rounded-2xl border border-white/9 bg-white/4 p-4 text-sm text-slate-200 focus-visible:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                    placeholder="请填写必要信息…"
                  />
                ) : (
                  <input
                    id={fieldId}
                    name={fieldId}
                    aria-describedby={hintId}
                    required
                    value={values[index] ?? ""}
                    onChange={(event) => {
                      setValues((current) => ({
                        ...current,
                        [index]: event.target.value,
                      }));
                      setFormError("");
                      setSubmitted(false);
                    }}
                    className="h-12 w-full rounded-2xl border border-white/9 bg-white/4 px-4 text-sm text-slate-200 focus-visible:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                    placeholder="请填写…"
                  />
                )}
              </div>
            );
          })}
        </div>
        {isOpportunityApplication && (
          <fieldset className="mt-6 rounded-2xl border border-white/9 bg-white/3 p-5">
            <legend className="px-1 text-sm font-semibold text-slate-100">
              选择本次申请附带的资料
            </legend>
            <p className="mt-2 text-xs leading-6 text-slate-500">
              每项资料分别选择；所选资料仅用于本次申请，提交前可查看接收方和用途，也可以不附带非公开资料。
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {["简历", "学习记录", "作品", "个人公开资料"].map((asset) => {
                const checked = selectedAssets.includes(asset);
                return (
                  <label
                    key={asset}
                    className="flex min-h-12 items-center gap-3 rounded-xl border border-white/8 bg-white/3 px-4 text-sm text-slate-300"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedAssets((current) =>
                          checked
                            ? current.filter((value) => value !== asset)
                            : [...current, asset],
                        );
                        setFormError("");
                        setSubmitted(false);
                      }}
                      className="h-4 w-4 accent-[#14D1A0]"
                    />
                    {asset}
                  </label>
                );
              })}
            </div>
            <label
              className="mt-5 block text-xs text-slate-400"
              htmlFor="opportunity-visibility"
            >
              可见范围
            </label>
            <select
              id="opportunity-visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              className="mt-2 h-12 w-full rounded-xl border border-white/9 bg-[#07111D] px-4 text-sm text-slate-200"
            >
              <option>仅本次申请可见</option>
              <option>发布方处理期内可见</option>
              <option>不附带任何非公开资料</option>
            </select>
          </fieldset>
        )}
        {formError && (
          <p
            role="alert"
            className="mt-5 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-300"
          >
            {formError}
          </p>
        )}
        {submitted ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-6 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-4 text-sm text-[#14D1A0]"
          >
            {isActivityApplication
              ? "报名草稿已保存在此设备，尚未报名。"
              : isOpcObjectApplication
                ? config.eyebrow === "OPC 项目参与"
                  ? "项目参与资料已保存在此设备，尚未发送给项目方。"
                  : "空间加入资料已保存在此设备，尚未发送给主理方。"
                : isCircleObjectApplication
                  ? "圈子加入资料已保存在此设备，尚未发送给主理人。"
                  : isCocreationObjectApplication
                    ? "共创内容草稿已保存在此设备，尚未提交给发起方，也不代表已经加入项目。"
                    : isOpportunityApplication
                      ? `申请草稿已保存在此设备，尚未申请。已选资料：${selectedAssets.join("、")}；可见范围：${visibility}。`
                      : "草稿已保存在此设备，尚未对外提交。"}
          </div>
        ) : (
          <button
            type="button"
            data-skip-product-interaction
            onClick={() => {
              const hasMissingField = labels.some(
                (_, index) => !(values[index] ?? "").trim(),
              );
              if (hasMissingField) {
                setFormError("请先完成所有必填信息。");
                return;
              }
              if (isOpportunityApplication && selectedAssets.length === 0) {
                setFormError("请至少选择一项本次申请附带的资料。");
                return;
              }
              setFormError("");
              setSubmitted(true);
            }}
            className="mt-6 rounded-2xl bg-[#14D1A0] px-6 py-3 text-sm font-semibold text-[#010409]"
          >
            {config.primaryAction}
          </button>
        )}
      </div>
    </div>
  );
};

const FormPage = ({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) =>
  isStructuredApplicationRoute(config.route) ? (
    <StructuredApplicationFormPage
      route={config.route}
      onNavigate={onNavigate}
    />
  ) : config.route === "/profile/argi-settings" ? (
    <ArgiSettingsPage config={config} />
  ) : (
    <StandardFormPage config={config} onNavigate={onNavigate} />
  );

export default function V2RoutePage({
  config,
  onNavigate,
  isLoggedIn,
  onLogin,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  if (!isLoggedIn && config.route === "/community/knowledge/submit")
    return (
      <div data-page-id="UI-C017" className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/4 text-[#60A5FA]">
          <ShieldCheck size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-slate-100">
          登录后提交知识资料
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          投稿包含署名、联系方式和权利说明；登录后再填写，资料不会自动公开或写入飞书主库。
        </p>
        <button
          type="button"
          data-skip-product-interaction
          onClick={onLogin}
          className="mt-7 min-h-12 rounded-full bg-[#60A5FA] px-7 text-sm font-semibold text-[#06101A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#93C5FD]"
        >
          登录 / 注册
        </button>
      </div>
    );
  if (!isLoggedIn && config.route === "/capabilities/datasets/request")
    return (
      <div className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/4 text-[#14D1A0]">
          <ShieldCheck size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-slate-100">
          登录后保存数据需求
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          用途、联系方式和合规声明属于你的提交资料；登录后再保存，不会自动公开或发送。
        </p>
        <button
          type="button"
          data-skip-product-interaction
          onClick={onLogin}
          className="mt-7 min-h-12 rounded-full bg-[#14D1A0] px-7 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
        >
          登录 / 注册
        </button>
      </div>
    );
  if (
    !isLoggedIn &&
    (config.route === "/capabilities/my-tools" ||
      config.route === "/capabilities/compare")
  )
    return (
      <div className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/4 text-[#14D1A0]">
          <Wrench size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-slate-100">
          登录后管理你的工具
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          收藏、个人分类和对比清单只属于你；登录后再保存或调整。
        </p>
        <button
          type="button"
          data-skip-product-interaction
          onClick={onLogin}
          className="mt-7 min-h-12 rounded-full bg-[#14D1A0] px-7 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
        >
          登录 / 注册
        </button>
      </div>
    );
  if (config.module === "profile" && !isLoggedIn)
    return (
      <div className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/4 text-[#14D1A0]">
          <UserRound size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-slate-100">
          登录后进入个人中心
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          查看你的学习、收藏、参与记录、通知和个人设置。
        </p>
        <button
          type="button"
          data-skip-product-interaction
          onClick={onLogin}
          className="mt-7 min-h-12 rounded-full bg-[#14D1A0] px-7 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
        >
          登录 / 注册
        </button>
      </div>
    );
  if (config.route === "/profile/resumes")
    return <ResumeManagementPage onNavigate={onNavigate} />;
  if (
    config.route.startsWith("/community/opportunities/") &&
    config.route.endsWith("/apply") &&
    config.route !== "/community/opportunities/company/apply"
  )
    return (
      <OpportunityApplicationPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.module === "profile" && config.kind === "dashboard")
    return <ProfileDashboardPage config={config} onNavigate={onNavigate} />;
  if (config.route === "/creation/works/seventh-recruit/read")
    return <CreationWorkReadingPage config={config} onNavigate={onNavigate} />;
  if (config.route === "/creation/works/seventh-recruit/media-preparation")
    return (
      <CreationWorkMediaPreparationPage
        config={config}
        onNavigate={onNavigate}
      />
    );
  if (config.route === "/hardware/consultation")
    return <HardwareConsultationPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "landing")
    return <LandingPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/knowledge")
    return <KnowledgeListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/daily")
    return <DailyListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/events")
    return <EventListPage onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/circles")
    return <CircleListPage onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/opc")
    return <OpcSpaceListPage onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/community/opportunities")
    return <OpportunityListPage onNavigate={onNavigate} />;
  if (config.route === "/community/events/create")
    return <EventEditorPage onNavigate={onNavigate} />;
  if (
    config.kind === "list" &&
    (config.route === "/learning/instructors" ||
      config.route === "/learning/institutions")
  )
    return <LearningProviderListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/learning/bootcamps")
    return <LearningBootcampListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/learning/competitions")
    return (
      <LearningCompetitionListPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "list" && config.route === "/capabilities/tools")
    return (
      <CapabilityToolListPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "list" && config.route === "/capabilities/workflows")
    return (
      <CapabilityWorkflowListPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "list" && config.route === "/capabilities/solutions")
    return (
      <CapabilitySolutionListPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "list" && config.route === "/capabilities/datasets")
    return (
      <CapabilityDatasetListPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "list" && config.route === "/capabilities/islands")
    return <CapabilityIslandListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/works")
    return <CreationWorkListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/contests")
    return <CreationContestListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/relay")
    return <CreationRelayListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/authors")
    return <CreationAuthorListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/ips")
    return <CreationIpListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/ips")
    return <CreationMaterialListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/critics")
    return <CreationCriticListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "list" && config.route === "/creation/columns")
    return (
      <CreationCurationTopicListPage
        config={config}
        onNavigate={onNavigate}
      />
    );
  if (config.kind === "list")
    return <ListPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "dashboard" && config.route === "/capabilities/compare")
    return <CapabilityToolComparePage onNavigate={onNavigate} />;
  if (
    config.kind === "dashboard" &&
    (config.route === "/capabilities/my-tools" ||
      config.route === "/profile/tools")
  )
    return <CapabilityMyToolsPage config={config} onNavigate={onNavigate} />;
  if (
    config.kind === "dashboard" &&
    config.route === "/creation/contests/august-city/winners"
  )
    return (
      <CreationContestWinnersPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "dashboard" && isCreationRelayOutcomeRoute(config.route))
    return <CreationRelayOutcomePage config={config} onNavigate={onNavigate} />;
  if (config.kind === "dashboard")
    return <DashboardPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail")
    if (config.route.startsWith("/community/"))
      return (
        <CommunityDetailPage
          config={config}
          onBack={() => window.history.back()}
          onNavigate={onNavigate}
          isLoggedIn={isLoggedIn}
          onLogin={onLogin}
        />
      );
  if (config.kind === "detail" && config.route.startsWith("/learning/courses/"))
    return <LearningCourseDetailPage config={config} onNavigate={onNavigate} />;

  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/co-learning/")
  )
    return (
      <LearningCoLearningDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/bootcamps/")
  )
    return (
      <LearningBootcampDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/competitions/")
  )
    return (
      <LearningCompetitionDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/training-bases/")
  )
    return (
      <LearningTrainingBaseDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/instructors/")
  )
    return (
      <LearningInstructorDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/learning/institutions/")
  )
    return (
      <LearningInstitutionDetailPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/capabilities/tools/")
  )
    return (
      <CapabilityToolDetailPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/capabilities/workflows/")
  )
    return (
      <CapabilityWorkflowDetailPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/capabilities/solutions/")
  )
    return (
      <CapabilitySolutionDetailPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "detail" && isCapabilityDatasetRoute(config.route))
    return (
      <CapabilityDatasetDetailPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (
    config.kind === "detail" &&
    config.route === "/capabilities/datasets/campus-needs"
  )
    return (
      <CapabilityDatasetDemandDetailPage
        config={config}
        onNavigate={onNavigate}
      />
    );
  if (
    config.kind === "detail" &&
    config.route.startsWith("/capabilities/islands/")
  )
    return (
      <CapabilityIslandDetailPage
        config={config}
        onNavigate={onNavigate}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  if (config.kind === "detail" && isCapabilityReviewRoute(config.route))
    return (
      <CapabilityReviewDetailPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "detail" && isCreationWorkRoute(config.route))
    return <CreationWorkDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail" && isCreationContestRoute(config.route))
    return (
      <CreationContestDetailPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "detail" && isCreationRelayRoute(config.route))
    return <CreationRelayDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail" && isCreationAuthorRoute(config.route))
    return <CreationAuthorDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail" && isCreationIpRoute(config.route))
    return <CreationIpDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail" && isCreationMaterialRoute(config.route))
    return (
      <CreationMaterialDetailPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "detail" && isCreationCriticRoute(config.route))
    return <CreationCriticDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail" && isCreationReviewRoute(config.route))
    return (
      <CreationCurationDetailPage
        config={config}
        onNavigate={onNavigate}
        kind="review"
      />
    );
  if (config.kind === "detail" && isCreationTopicRoute(config.route))
    return (
      <CreationCurationDetailPage
        config={config}
        onNavigate={onNavigate}
        kind="topic"
      />
    );
  if (config.kind === "detail" && isCreationTeamRoute(config.route))
    return <CreationTeamDetailPage config={config} onNavigate={onNavigate} />;
  if (
    config.kind === "detail" &&
    config.route.startsWith("/hardware/products/")
  )
    return (
      <HardwareProductDetailPage
        config={config}
        onBack={() => onNavigate("/hardware/products")}
        onNavigate={onNavigate}
      />
    );
  if (config.kind === "detail" && config.route.startsWith("/hardware/reviews/"))
    return <HardwareReviewDetailPage config={config} onNavigate={onNavigate} />;
  if (
    config.kind === "detail" &&
    config.route.startsWith("/hardware/tutorials/")
  )
    return (
      <HardwareTutorialDetailPage config={config} onNavigate={onNavigate} />
    );
  if (config.kind === "detail" && config.route.startsWith("/hardware/vendors/"))
    return <HardwareVendorDetailPage config={config} onNavigate={onNavigate} />;
  if (config.kind === "detail")
    return (
      <IndustryDetailPage
        config={config}
        onBack={() => window.history.back()}
        onNavigate={onNavigate}
      />
    );
  if (
    config.kind === "form" &&
    config.route.startsWith("/learning/competitions/") &&
    config.route.endsWith("/record")
  )
    return (
      <LearningCompetitionRecordPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "form" &&
    config.route === "/creation/contests/august-city/submit"
  )
    return (
      <CreationContestSubmitPage config={config} onNavigate={onNavigate} />
    );
  if (
    config.kind === "form" &&
    config.route === "/creation/contests/august-city/vote"
  )
    return <CreationContestVotePage config={config} onNavigate={onNavigate} />;
  if (config.kind === "form" && config.route === "/creation/relay/write")
    return <CreationRelayWritePage config={config} onNavigate={onNavigate} />;
  if (
    config.kind === "form" &&
    config.route === "/capabilities/datasets/request"
  )
    return (
      <CapabilityDatasetDemandFormPage
        config={config}
        onNavigate={onNavigate}
      />
    );
  return <FormPage config={config} onNavigate={onNavigate} />;
}
