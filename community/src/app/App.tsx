import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Users,
  BookOpen,
  Bot,
  Sparkles,
  Cpu,
  User,
  LogIn,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Send,
  Bell,
  MessageCircle,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Languages,
} from "lucide-react";
import { type NavId, StatusBadge } from "../components/common";
import {
  createInteractionRequest,
  getInteractionContextTitle,
  InteractionModal,
  InteractionToast,
  type InteractionRequest,
  type InteractionToastState,
} from "../components/ProductInteractionLayer";
import {
  APP_COPY,
  LOCALE_OPTIONS,
  THEME_OPTIONS,
  type LocaleId,
  type ThemeId,
} from "../data/appPreferences";
import { getContentDetailSample } from "../data/contentDetailSamples";
import { resolveV2Page, type V2PageConfig } from "../data/v2PageCatalog";
import { assistantConsumerApi, fallbackInvocation, localGrantRef } from "../data/assistantConsumerApi";
const CommunityPage = lazy(() => import("../pages/CommunityPage"));
const ContentDetailPage = lazy(() => import("../pages/ContentDetailPage"));
const V2RoutePage = lazy(() => import("../pages/V2RoutePage"));
const PublishedKnowledgeDetailPage = lazy(() =>
  import("../pages/KnowledgePublishedPages").then((module) => ({
    default: module.PublishedKnowledgeDetailPage,
  })),
);
const PublishedDailyDetailPage = lazy(() =>
  import("../pages/DailyPublishedPages").then((module) => ({
    default: module.PublishedDailyDetailPage,
  })),
);
const PublishedEventDetailPage = lazy(() =>
  import("../pages/EventPublishedPages").then((module) => ({
    default: module.PublishedEventDetailPage,
  })),
);
const EventEditorPage = lazy(() =>
  import("../pages/EventPublishedPages").then((module) => ({
    default: module.EventEditorPage,
  })),
);
const PublishedCircleDetailPage = lazy(() =>
  import("../pages/CirclePublishedPages").then((module) => ({
    default: module.PublishedCircleDetailPage,
  })),
);
const CircleApplicationPage = lazy(() =>
  import("../pages/CirclePublishedPages").then((module) => ({
    default: module.CircleApplicationPage,
  })),
);
const PublishedOpcSpaceDetailPage = lazy(() =>
  import("../pages/OpcSpacePublishedPages").then((module) => ({
    default: module.PublishedOpcSpaceDetailPage,
  })),
);
const OpcSpaceApplicationPage = lazy(() =>
  import("../pages/OpcSpacePublishedPages").then((module) => ({
    default: module.OpcSpaceApplicationPage,
  })),
);
const PublishedOpportunityDetailPage = lazy(() =>
  import("../pages/OpportunityPublishedPages").then((module) => ({
    default: module.PublishedOpportunityDetailPage,
  })),
);
const OpportunityApplyPage = lazy(() =>
  import("../pages/OpportunityPublishedPages").then((module) => ({
    default: module.OpportunityApplyPage,
  })),
);
const OpportunityPublisherPage = lazy(() =>
  import("../pages/OpportunityPublishedPages").then((module) => ({
    default: module.OpportunityPublisherPage,
  })),
);
const OpportunityApplicationStatusPage = lazy(() =>
  import("../pages/OpportunityPublishedPages").then((module) => ({
    default: module.OpportunityApplicationStatusPage,
  })),
);
const LearningCourseListPage = lazy(() =>
  import("../pages/LearningPublishedPages").then((module) => ({
    default: module.LearningCourseListPage,
  })),
);
const PublishedLearningCourseDetailPage = lazy(() =>
  import("../pages/LearningPublishedPages").then((module) => ({
    default: module.PublishedLearningCourseDetailPage,
  })),
);
const Learning助理服务WorkspacePage = lazy(() =>
  import("../pages/LearningPublishedPages").then((module) => ({
    default: module.Learning助理服务WorkspacePage,
  })),
);
const LearningParticipationPage = lazy(() =>
  import("../pages/LearningPublishedPages").then((module) => ({
    default: module.LearningParticipationPage,
  })),
);
const PublishedToolListPage = lazy(() =>
  import("../pages/CapabilityToolPublishedPages").then((module) => ({
    default: module.PublishedToolListPage,
  })),
);
const PublishedToolDetailPage = lazy(() =>
  import("../pages/CapabilityToolPublishedPages").then((module) => ({
    default: module.PublishedToolDetailPage,
  })),
);
const CapabilityMyToolsLivePage = lazy(() =>
  import("../pages/CapabilityToolPublishedPages").then((module) => ({
    default: module.CapabilityMyToolsLivePage,
  })),
);
const PublishedWorkflowListPage = lazy(() =>
  import("../pages/WorkflowTemplatePublishedPages").then((module) => ({
    default: module.PublishedWorkflowListPage,
  })),
);
const PublishedWorkflowDetailPage = lazy(() =>
  import("../pages/WorkflowTemplatePublishedPages").then((module) => ({
    default: module.PublishedWorkflowDetailPage,
  })),
);
const MyWorkflowCopiesPage = lazy(() =>
  import("../pages/WorkflowTemplatePublishedPages").then((module) => ({
    default: module.MyWorkflowCopiesPage,
  })),
);
const PublishedSolutionListPage = lazy(() =>
  import("../pages/SolutionPublishedPages").then((module) => ({
    default: module.PublishedSolutionListPage,
  })),
);
const PublishedSolutionDetailPage = lazy(() =>
  import("../pages/SolutionPublishedPages").then((module) => ({
    default: module.PublishedSolutionDetailPage,
  })),
);
const PublishedDataResourceListPage = lazy(() =>
  import("../pages/DataResourcePublishedPages").then((module) => ({
    default: module.PublishedDataResourceListPage,
  })),
);
const PublishedDataResourceDetailPage = lazy(() =>
  import("../pages/DataResourcePublishedPages").then((module) => ({
    default: module.PublishedDataResourceDetailPage,
  })),
);
const PublishedCreationWorkListPage = lazy(() =>
  import("../pages/CreationWorkPublishedPages").then((module) => ({
    default: module.CreationWorkListPage,
  })),
);
const PublishedCreationWorkDetailPage = lazy(() =>
  import("../pages/CreationWorkPublishedPages").then((module) => ({
    default: module.CreationWorkDetailPage,
  })),
);
const PublishedCreationWorkReadingPage = lazy(() =>
  import("../pages/CreationWorkPublishedPages").then((module) => ({
    default: module.CreationWorkReadingPage,
  })),
);
const DataDemandWallPage = lazy(() =>
  import("../pages/DataResourcePublishedPages").then((module) => ({
    default: module.DataDemandWallPage,
  })),
);
const DataDemandFormPage = lazy(() =>
  import("../pages/DataResourcePublishedPages").then((module) => ({
    default: module.DataDemandFormPage,
  })),
);
const AssistantWorkspacePage = lazy(
  () => import("../pages/AssistantWorkspacePage"),
);
type AssistantSourceContext =
  import("../pages/AssistantWorkspacePage").AssistantSourceContext;
const CommunityConversationPage = lazy(
  () => import("../pages/CommunityConversationPage"),
);
const ProfilePage = lazy(() => import("../pages/ProfilePage"));
const ResumeMaterialPage = lazy(() => import("../pages/ResumeMaterialPage"));
const LearningRecordAuthorizationPage = lazy(
  () => import("../pages/LearningRecordAuthorizationPage"),
);

// ─── Nav Config ───────────────────────────────────────────────────────────────

const NAV_ITEMS: { id: NavId; icon: React.ReactNode }[] = [
  { id: "community", icon: <Users size={20} /> },
  { id: "learning", icon: <BookOpen size={20} /> },
  { id: "capabilities", icon: <Bot size={20} /> },
  { id: "creation", icon: <Sparkles size={20} /> },
  { id: "hardware", icon: <Cpu size={20} /> },
];

const APP_BASE = "/apps/argiai-v8";
const NAV_PATHS: Record<NavId, string> = {
  home: `${APP_BASE}/`,
  learning: `${APP_BASE}/learning`,
  capabilities: `${APP_BASE}/capabilities`,
  creation: `${APP_BASE}/creation`,
  hardware: `${APP_BASE}/hardware`,
  community: `${APP_BASE}/`,
  profile: `${APP_BASE}/profile/overview`,
};

const MODULE_ROOT_REDIRECTS: Record<string, string> = {
  [`${APP_BASE}/community`]: NAV_PATHS.community,
  [`${APP_BASE}/profile`]: NAV_PATHS.profile,
  // V4 不再把平台自建学习任务或能力测试作为学习入口；保留旧页面源码，
  // 但历史直链回到课程市场，避免把未确认能力继续呈现为当前功能。
  [`${APP_BASE}/learning/assessment`]: NAV_PATHS.learning,
  [`${APP_BASE}/learning/goals`]: NAV_PATHS.learning,
  // 学习成果属于个人记录；社区仅在作品或活动关系中呈现经过用户明确公开的内容。
  [`${APP_BASE}/community/assignments`]: `${APP_BASE}/profile/learning`,
};

const pathToNavId = (pathname: string): NavId => {
  const appPath = pathname.replace(/^\/apps\/argiai-v8(?=\/|$)/, "") || "/";
  if (appPath.startsWith("/learning")) return "learning";
  if (appPath.startsWith("/capabilities")) return "capabilities";
  if (appPath.startsWith("/creation")) return "creation";
  if (appPath.startsWith("/hardware")) return "hardware";
  if (appPath.startsWith("/community")) return "community";
  if (appPath.startsWith("/profile")) return "profile";
  return "community";
};

// ─── TopBar ───────────────────────────────────────────────────────────────────

const TopBar = ({
  isLoggedIn,
  onLogin,
  onProfile,
  onArgiSettings,
  theme,
  locale,
  onThemeChange,
  onLocaleChange,
}: {
  isLoggedIn: boolean;
  onLogin: () => void;
  onProfile: () => void;
  onArgiSettings: () => void;
  theme: ThemeId;
  locale: LocaleId;
  onThemeChange: (theme: ThemeId) => void;
  onLocaleChange: (locale: LocaleId) => void;
}) => {
  const copy = APP_COPY[locale];
  const themeLabels: Record<LocaleId, Record<ThemeId, string>> = {
    zh: { dark: "深色", blue: "蓝色", white: "白色" },
    en: { dark: "Dark", blue: "Blue", white: "White" },
  };

  return (
    <div className="app-topbar fixed top-0 left-0 right-0 h-16 z-50 flex items-center justify-between px-4 lg:px-6 border-b border-white/5 bg-[#010409]/90 backdrop-blur-xl">
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          data-skip-product-interaction
          onClick={onArgiSettings}
          aria-label="打开 Argi 设置"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#14D1A0] to-[#2B59C3] shadow-[0_0_16px_rgba(20,209,160,0.4)] transition-transform hover:scale-105"
        >
          <span
            className="text-[#010409] font-bold text-[11px] font-sans"
            translate="no"
          >
            AI
          </span>
        </button>
        <span
          className="font-display font-bold text-slate-100 tracking-tight text-sm hidden sm:block"
          translate="no"
        >
          {copy.brand}
        </span>
        <span
          className="text-[10px] text-slate-600 hidden lg:block"
          translate="no"
        >
          {copy.brandSuffix}
        </span>
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden items-center gap-1 rounded-full border border-white/8 bg-white/4 p-1 md:flex">
          <Palette
            size={14}
            className="ml-2 text-slate-600"
            aria-hidden="true"
          />
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.id}
              onClick={() => onThemeChange(option.id)}
              aria-label={`${copy.themeLabel}：${themeLabels[locale][option.id]}`}
              className={`min-h-6 rounded-full px-2.5 py-1 text-[10px] transition-colors ${
                theme === option.id
                  ? "bg-[#14D1A0] text-[#010409]"
                  : "text-slate-500 hover:bg-white/6 hover:text-slate-200"
              }`}
            >
              {themeLabels[locale][option.id]}
            </button>
          ))}
        </div>
        <div className="hidden items-center gap-1 rounded-full border border-white/8 bg-white/4 p-1 sm:flex">
          <Languages
            size={14}
            className="ml-2 text-slate-600"
            aria-hidden="true"
          />
          {LOCALE_OPTIONS.map((option) => (
            <button
              key={option.id}
              onClick={() => onLocaleChange(option.id)}
              aria-label={`${copy.languageLabel}：${option.label}`}
              className={`min-h-6 rounded-full px-2.5 py-1 text-[10px] transition-colors ${
                locale === option.id
                  ? "bg-[#2B59C3] text-white"
                  : "text-slate-500 hover:bg-white/6 hover:text-slate-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="查看通知"
          className="relative p-2 text-slate-600 hover:text-[#14D1A0] transition-colors hidden sm:flex"
        >
          <Bell size={18} aria-hidden="true" />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#14D1A0] rounded-full shadow-[0_0_6px_#14D1A0]" />
        </button>
        {isLoggedIn ? (
          <button
            onClick={onProfile}
            aria-label={copy.profile}
            className="flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 cursor-pointer hover:bg-white/8 argi-transition"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#14D1A0]/30 to-[#2B59C3]/30 flex items-center justify-center">
              <User size={13} className="text-[#14D1A0]" aria-hidden="true" />
            </div>
            <span className="text-xs text-slate-300 hidden sm:block">
              {copy.profile}
            </span>
          </button>
        ) : (
          <button
            onClick={onLogin}
            className="flex min-h-11 items-center gap-2 rounded-full bg-[#14D1A0] px-4 py-2 text-xs font-medium text-[#010409] shadow-[0_0_20px_rgba(20,209,160,0.3)] transition-colors hover:bg-[#14D1A0]/90"
          >
            <LogIn size={13} aria-hidden="true" />
            <span>{copy.login}</span>
          </button>
        )}
      </div>
    </div>
  );
};

// ─── SideNav ──────────────────────────────────────────────────────────────────

const SideNav = ({
  activeTab,
  onNavigate,
  locale,
}: {
  activeTab: NavId;
  onNavigate: (t: NavId) => void;
  locale: LocaleId;
}) => {
  const copy = APP_COPY[locale];

  return (
    <div className="app-sidenav fixed bottom-0 left-0 right-0 z-50 flex h-[4.5rem] items-center justify-around gap-0 border-t border-white/5 bg-[#010409]/95 px-1 backdrop-blur-xl md:top-16 md:right-auto md:h-auto md:w-20 md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:bg-[#010409]/80 md:px-0 md:pb-10 md:pt-6 lg:w-28">
      {NAV_ITEMS.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            aria-current={active ? "page" : undefined}
            className={`group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 transition-colors duration-200 md:w-16 md:flex-none md:gap-1.5 md:rounded-2xl md:px-2 md:py-3 lg:w-22 ${
              active
                ? "text-[#14D1A0]"
                : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
            }`}
          >
            {active && (
              <motion.div
                layoutId="nav-pill"
                className="absolute inset-0 rounded-2xl bg-[#14D1A0]/10 border border-[#14D1A0]/20"
              />
            )}
            {active && (
              <div className="absolute bottom-0 left-1/2 h-0.5 w-7 -translate-x-1/2 rounded-t-full bg-[#14D1A0] shadow-[0_0_8px_#14D1A0] md:bottom-auto md:left-0 md:top-1/2 md:h-7 md:w-0.5 md:-translate-x-0 md:-translate-y-1/2 md:rounded-r-full" />
            )}
            <span
              className={`relative z-10 transition-transform duration-300 ${active ? "scale-110" : "group-hover:scale-105"}`}
            >
              {item.icon}
            </span>
            <span className="relative z-10 text-[10px] font-medium tracking-wide text-center leading-tight">
              {copy.nav[item.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
};

// ─── ARGI Orb ─────────────────────────────────────────────────────────────────

const ArgiOrb = () => (
  <div className="relative w-20 h-20 mx-auto">
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
      className="absolute inset-0 rounded-full border border-dashed border-[#14D1A0]/25"
    />
    <motion.div
      animate={{ rotate: -360 }}
      transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
      className="absolute inset-2 rounded-full border border-dashed border-[#2B59C3]/30"
    />
    <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#14D1A0]/15 to-[#2B59C3]/10 blur-sm" />
    <div className="absolute inset-3 rounded-full bg-gradient-to-br from-[#14D1A0]/50 to-[#2B59C3]/40 flex items-center justify-center shadow-[0_0_20px_rgba(20,209,160,0.3)]">
      <span className="text-lg font-bold font-display text-[#010409]">AI</span>
    </div>
    <motion.div
      animate={{ opacity: [0.6, 1, 0.6] }}
      transition={{ duration: 2, repeat: Infinity }}
      className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-[#14D1A0] border-2 border-[#010409] shadow-[0_0_10px_#14D1A0]"
    />
  </div>
);

type AssistantCard = {
  kicker: string;
  tag: string;
  title: string;
  action: string;
  prompt: string;
  tone: "green" | "blue";
};

type AssistantPageContext = {
  subtitle: string;
  greeting: string;
  inputPlaceholder: string;
  modalSubtitle: string;
  modalPlaceholder: string;
  cards: [AssistantCard, AssistantCard];
  questions: string[];
  reply: string;
};

const assistantPageContexts: Record<
  LocaleId,
  Record<NavId, AssistantPageContext>
> = {
  zh: {
    home: {
      subtitle: "全站路径助理",
      greeting:
        "我会根据你当前浏览的位置，把学习、能力、硬件、社区和创作入口连接成可行动路径。",
      inputPlaceholder: "说出你的目标，例如学习AI、找工具、看硬件、找项目...",
      modalSubtitle: "围绕你正在查看的内容组织下一步",
      modalPlaceholder: "继续补充你的目标、基础和想完成的事...",
      cards: [
        {
          kicker: "社区精选",
          tag: "社区",
          title: "从社区精选内容进入学习、能力、创作或硬件",
          action: "帮我选择入口",
          prompt: "我应该从哪个板块开始？",
          tone: "green",
        },
        {
          kicker: "行动建议",
          tag: "路径",
          title: "把兴趣转成课程、工具、活动或项目线索",
          action: "生成路径",
          prompt: "帮我把兴趣变成行动路径",
          tone: "blue",
        },
      ],
      questions: [
        "我应该先学什么AI能力？",
        "帮我找适合新手的入口",
        "我想做AI作品该去哪里？",
        "我想找AI项目合作",
        "我想了解智能硬件",
      ],
      reply:
        "我会先按你的目标判断入口，再推荐这里能直接点击的内容、表单或收藏动作。",
    },
    learning: {
      subtitle: "AI学习内容助理",
      greeting:
        "我会帮你找课程、讲师、共学、实训和竞赛资源，再根据你的基础建议下一步。",
      inputPlaceholder: "说出你想学什么、现有基础或想解决的问题...",
      modalSubtitle: "围绕课程、讲师和实践机会给建议",
      modalPlaceholder: "补充你的基础、时间和想学会的事...",
      cards: [
        {
          kicker: "精选课程",
          tag: "课程",
          title: "按基础、方向和时间找到适合的课程",
          action: "找课程",
          prompt: "帮我找适合当前基础的AI课程",
          tone: "green",
        },
        {
          kicker: "实践与机会",
          tag: "实训 / 竞赛",
          title: "连接课程、共学、实训和竞赛机会",
          action: "看机会",
          prompt: "我学完后有哪些实践和竞赛机会？",
          tone: "blue",
        },
      ],
      questions: [
        "我是零基础，先看哪些课程？",
        "帮我找适合学生的AI课程",
        "有哪些真实实训或竞赛机会？",
        "如何把课程成果保存到个人中心？",
        "我想学AI产品，下一步看什么？",
      ],
      reply:
        "我会优先从当前可查的课程、讲师、共学、实训和竞赛资源中帮你找下一步，不伪造完成记录。",
    },
    capabilities: {
      subtitle: "AI能力库助理",
      greeting:
        "我会围绕AI能力库，帮你找工具、Prompt、Agent、Workflow、模型和行业方案。",
      inputPlaceholder:
        "说出你要完成的任务，例如写报告、做视频、找模型、做行业方案...",
      modalSubtitle: "围绕工具、模型和任务组合给建议",
      modalPlaceholder: "继续说你的任务、行业、预算或调用需求...",
      cards: [
        {
          kicker: "能力检索",
          tag: "工具",
          title: "按任务找到工具、Prompt、Agent和Workflow",
          action: "找能力",
          prompt: "帮我找一组能完成任务的AI能力",
          tone: "green",
        },
        {
          kicker: "行业应用",
          tag: "方案",
          title: "按教育、工业、专业服务等场景组合能力",
          action: "看方案",
          prompt: "这个行业怎么组合AI能力？",
          tone: "blue",
        },
      ],
      questions: [
        "帮我找一个AI工具组合",
        "哪些模型/API已经适合接入？",
        "Prompt和Agent怎么选？",
        "教育行业该用哪些AI能力？",
        "企业数字化适合哪些方案？",
      ],
      reply:
        "我会把你的任务拆成工具、Prompt、Agent、Workflow和模型选择，再指向当前能力库里的资源卡。",
    },
    creation: {
      subtitle: "内容创作助理",
      greeting:
        "我会帮你发现优秀作品、创作者和IP，理解参与玩法，并在明确授权后协助整理外部发布准备。",
      inputPlaceholder: "说出你想看的作品、题材、创作者或合作方向...",
      modalSubtitle: "围绕作品发现、IP和参与路径给建议",
      modalPlaceholder: "补充题材、作品形式、参与方式或合作方向...",
      cards: [
        {
          kicker: "作品发现",
          tag: "作品",
          title: "按题材、形式和口碑找到值得看的作品",
          action: "找作品",
          prompt: "帮我找值得看的AI作品",
          tone: "green",
        },
        {
          kicker: "参与建议",
          tag: "IP / 共创",
          title: "从作品进入月赛、IP合作或共创关系",
          action: "看参与路径",
          prompt: "我可以怎样参与作品和IP共创？",
          tone: "blue",
        },
      ],
      questions: [
        "有哪些本月精选作品？",
        "我可以参加哪个作品月赛？",
        "帮我找可合作的IP或团队",
        "外部发布前需要确认什么？",
        "我收藏的作品在哪里？",
      ],
      reply:
        "我会先从作品、人物、IP和玩法中找到准确入口；涉及外部发布时只做准备，确认授权后才执行并返回回执。",
    },
    hardware: {
      subtitle: "智能硬件选型助理",
      greeting:
        "我会围绕智能硬件页，帮你理解机器人、AI硬件实验室、算力基础设施、智能感知和二开资源。",
      inputPlaceholder: "说出你想了解的设备、场景、预算或合作方向...",
      modalSubtitle: "围绕硬件选型、体验和合作给建议",
      modalPlaceholder: "继续补充应用场景、城市、预算阶段或设备方向...",
      cards: [
        {
          kicker: "硬件选型",
          tag: "设备",
          title: "按场景查机器人、实验室、算力或智能感知资源",
          action: "找硬件",
          prompt: "帮我找适合这个场景的智能硬件",
          tone: "green",
        },
        {
          kicker: "需求整理",
          tag: "资料",
          title: "把关注方向整理为需求、样机资料或厂商资料",
          action: "整理资料",
          prompt: "这个硬件需求应该怎样整理？",
          tone: "blue",
        },
      ],
      questions: [
        "学校AI硬件实验室怎么选？",
        "机器人和机械臂适合哪些课程？",
        "智能感知传感器怎么选？",
        "AI算力设备适合什么场景？",
        "厂商想入驻需要提交什么？",
      ],
      reply:
        "我会先判断你属于选型、体验、实验室共建、算力部署还是厂商入驻，再指向当前硬件页的资源和表单。",
    },
    community: {
      subtitle: "社区参与助理",
      greeting:
        "我会围绕Argi AI社区，帮你理解日报、活动、OPC项目、招聘求职、组织圈子和社区风采。",
      inputPlaceholder: "说出你想订阅、参加、发布、投递或加入的方向...",
      modalSubtitle: "围绕社区参与和机会路径给建议",
      modalPlaceholder: "继续补充你的身份、资源、项目或岗位方向...",
      cards: [
        {
          kicker: "今日信息",
          tag: "日报",
          title: "从Argi AI日报理解今天的AI变化",
          action: "看重点",
          prompt: "今天 Argi AI日报有什么重点？",
          tone: "green",
        },
        {
          kicker: "共创机会",
          tag: "OPC",
          title: "找项目、发项目、看招聘或加入组织圈子",
          action: "找机会",
          prompt: "帮我找一个OPC项目",
          tone: "blue",
        },
      ],
      questions: [
        "今天有哪些值得我理解的AI变化？",
        "我应该参加哪类活动来提升自己？",
        "帮我找到可以共创的OPC机会",
        "哪些AI岗位代表未来能力方向？",
        "我适合加入哪个组织或圈子一起成长？",
      ],
      reply:
        "我会按社区链路帮你拆成：先看信息，再选活动或知识库，最后进入OPC项目、招聘求职或组织圈子。",
    },
    profile: {
      subtitle: "个人资产助理",
      greeting:
        "我会围绕个人中心，帮你整理学习、作品、活动、收藏、简历和知识库授权。",
      inputPlaceholder: "说出你想整理的个人资产或授权范围...",
      modalSubtitle: "围绕个人记录和助理授权给建议",
      modalPlaceholder: "继续补充你想整理的学习、作品、项目或知识库内容...",
      cards: [
        {
          kicker: "个人资产",
          tag: "记录",
          title: "整理学习、作品、活动和收藏状态",
          action: "整理资产",
          prompt: "帮我整理个人中心里的资产",
          tone: "green",
        },
        {
          kicker: "助理授权",
          tag: "知识库",
          title: "管理助理可读取的知识范围",
          action: "看授权",
          prompt: "我的助理可以读取哪些内容？",
          tone: "blue",
        },
      ],
      questions: [
        "帮我整理学习记录",
        "我的作品资产怎么管理？",
        "怎么设置助理知识库授权？",
        "我投递和报名的状态在哪里？",
        "如何完善个人标签画像？",
      ],
      reply:
        "我会优先帮你定位个人资产、授权范围和当前记录状态，再建议是否需要补充资料。",
    },
  },
  en: {
    home: {
      subtitle: "Platform path assistant",
      greeting:
        "I can help connect learning, capabilities, hardware, community, and creation into a practical next step.",
      inputPlaceholder:
        "Share your goal, such as learning AI, finding tools, exploring hardware, or joining a project...",
      modalSubtitle: "Plan the next step around this page",
      modalPlaceholder:
        "Add your goal, background, and what you want to finish...",
      cards: [
        {
          kicker: "Start here",
          tag: "Home",
          title:
            "Choose a path across learning, capability, creation, or community",
          action: "Choose path",
          prompt: "Which section should I start with?",
          tone: "green",
        },
        {
          kicker: "Action path",
          tag: "Path",
          title:
            "Turn an interest into courses, tools, events, or project leads",
          action: "Build path",
          prompt: "Turn my interest into an action path",
          tone: "blue",
        },
      ],
      questions: [
        "What AI capability should I learn first?",
        "Find an entry point for beginners",
        "Where should I go to make AI works?",
        "I want to find AI project partners",
        "I want to explore smart hardware",
      ],
      reply:
        "I will first identify the right entry point, then suggest clickable content, forms, or save actions on the current page.",
    },
    learning: {
      subtitle: "AI learning assistant",
      greeting:
        "I can help choose courses, training tasks, capability tests, and learning levels on the AI Learning page.",
      inputPlaceholder:
        "Share your background, learning goal, or capability you want to improve...",
      modalSubtitle: "Courses, tasks, and levels",
      modalPlaceholder:
        "Add your background, timeline, and expected learning result...",
      cards: [
        {
          kicker: "Learning path",
          tag: "Course",
          title:
            "Choose courses by background, career direction, and available time",
          action: "Pick course",
          prompt: "Help me choose an AI learning path",
          tone: "green",
        },
        {
          kicker: "Capability growth",
          tag: "Task",
          title: "Use tests, tasks, and works to prove progress",
          action: "View tasks",
          prompt: "How do I verify capability after learning?",
          tone: "blue",
        },
      ],
      questions: [
        "Where should a beginner start?",
        "Find AI courses for students",
        "How should a business owner learn AI?",
        "How do capability tests work?",
        "How can learning become a portfolio work?",
      ],
      reply:
        "I will focus on courses, training tasks, capability levels, and certificate paths that can be acted on from this page.",
    },
    capabilities: {
      subtitle: "AI capability library assistant",
      greeting:
        "I can help find tools, prompts, agents, workflows, models, and industry solutions.",
      inputPlaceholder:
        "Describe the task, such as writing reports, making videos, finding models, or building a solution...",
      modalSubtitle: "Tools, models, and task stacks",
      modalPlaceholder: "Add your task, industry, budget, or API needs...",
      cards: [
        {
          kicker: "Capability search",
          tag: "Tool",
          title: "Find tools, prompts, agents, and workflows by task",
          action: "Find capability",
          prompt: "Find an AI capability stack for my task",
          tone: "green",
        },
        {
          kicker: "Industry use",
          tag: "Solution",
          title:
            "Combine capabilities for education, industry, services, and more",
          action: "View solution",
          prompt: "How should this industry use AI capabilities?",
          tone: "blue",
        },
      ],
      questions: [
        "Find an AI tool stack for me",
        "Which models or APIs are ready to use?",
        "How should I choose prompts and agents?",
        "Which AI capabilities fit education?",
        "Which solutions fit enterprise digitization?",
      ],
      reply:
        "I will break the task into tools, prompts, agents, workflows, and model choices, then point to resources in the library.",
    },
    creation: {
      subtitle: "Content creation assistant",
      greeting:
        "I can help organize topics, scripts, videos, digital humans, and publishing paths.",
      inputPlaceholder:
        "Share the content you want to create, the platform, or target audience...",
      modalSubtitle: "Creation workflow and output",
      modalPlaceholder: "Add topic, platform, assets, or desired style...",
      cards: [
        {
          kicker: "Creation workflow",
          tag: "Work",
          title: "Move from topic and script to assets and publishing",
          action: "Make work",
          prompt: "Plan an AI creation workflow for me",
          tone: "green",
        },
        {
          kicker: "Creator growth",
          tag: "IP",
          title: "Build works, columns, and digital human IP over time",
          action: "View direction",
          prompt: "How can my content become personal IP?",
          tone: "blue",
        },
      ],
      questions: [
        "Help me write a short video script",
        "What AI content direction fits me?",
        "How should I plan a digital human IP?",
        "Where should I publish my work?",
        "How should I combine creation tools?",
      ],
      reply:
        "I will break the content type into topic, script, assets, tools, and publishing actions, then suggest page entries.",
    },
    hardware: {
      subtitle: "Smart hardware selection assistant",
      greeting:
        "I can help understand robotics, AI hardware labs, compute infrastructure, intelligent sensing, and development resources.",
      inputPlaceholder:
        "Share the device, scenario, budget, or cooperation direction you care about...",
      modalSubtitle: "Hardware selection, trials, and cooperation",
      modalPlaceholder:
        "Add scenario, city, budget stage, or device direction...",
      cards: [
        {
          kicker: "Hardware selection",
          tag: "Device",
          title:
            "Find robotics, labs, compute, or intelligent sensing resources by scenario",
          action: "Find hardware",
          prompt: "Find smart hardware for this scenario",
          tone: "green",
        },
        {
          kicker: "Platform lead",
          tag: "Need",
          title:
            "Turn interest into consultation, demo booking, or vendor onboarding",
          action: "Submit need",
          prompt: "How should I submit this hardware need?",
          tone: "blue",
        },
      ],
      questions: [
        "How should a school choose an AI hardware lab?",
        "Which courses fit robots and robotic arms?",
        "How do I choose intelligent sensing sensors?",
        "What scenarios fit AI compute devices?",
        "What should a vendor submit to join?",
      ],
      reply:
        "I will identify whether this is selection, demo, lab co-building, compute deployment, or vendor onboarding, then point to resources and forms.",
    },
    community: {
      subtitle: "Community participation assistant",
      greeting:
        "I can help navigate Argi AI Daily, events, OPC projects, AI jobs, organizations, circles, and community highlights.",
      inputPlaceholder:
        "Share what you want to subscribe to, join, publish, apply for, or contribute to...",
      modalSubtitle: "Community participation and opportunity path",
      modalPlaceholder:
        "Add your identity, resources, project, or job direction...",
      cards: [
        {
          kicker: "Daily signal",
          tag: "Daily",
          title: "Understand today's AI changes through Argi AI Daily",
          action: "Read signal",
          prompt: "What matters in Argi AI Daily today?",
          tone: "green",
        },
        {
          kicker: "Co-creation",
          tag: "OPC",
          title: "Find projects, post needs, browse jobs, or join circles",
          action: "Find opportunity",
          prompt: "Find an OPC project for me",
          tone: "blue",
        },
      ],
      questions: [
        "Which AI signals matter today?",
        "Which activity should I join to grow?",
        "Find an OPC co-creation opportunity",
        "Which AI roles point to future capabilities?",
        "Which organization or circle should I join?",
      ],
      reply:
        "I will map the community path from information to events, knowledge, OPC projects, jobs, organizations, or circles.",
    },
    profile: {
      subtitle: "Personal asset assistant",
      greeting:
        "I can help organize learning records, works, events, favorites, resume, and knowledge authorization.",
      inputPlaceholder:
        "Share the personal asset or authorization scope you want to manage...",
      modalSubtitle: "Personal records and assistant authorization",
      modalPlaceholder:
        "Add learning, works, projects, or knowledge base content...",
      cards: [
        {
          kicker: "Personal assets",
          tag: "Record",
          title: "Organize learning, works, events, and saved items",
          action: "Organize",
          prompt: "Help me organize my profile assets",
          tone: "green",
        },
        {
          kicker: "Assistant access",
          tag: "Knowledge",
          title: "Manage what the assistant can read",
          action: "View access",
          prompt: "What can my assistant read?",
          tone: "blue",
        },
      ],
      questions: [
        "Help me organize learning records",
        "How should I manage my works?",
        "How do I set knowledge authorization?",
        "Where are my applications and event status?",
        "How do I improve my profile tags?",
      ],
      reply:
        "I will help locate personal assets, authorization scope, and current records, then suggest what to complete next.",
    },
  },
};

// ─── Argi Panel ───────────────────────────────────────────────────────────────

const ArgiPanel = ({
  isOpen,
  setIsOpen,
  activeTab,
  locale,
  pendingPrompt,
  onPromptConsumed,
  onSettings,
  onWorkspace,
  onCommunityMessage,
  hideMobileLaunchers,
}: {
  isOpen: boolean;
  setIsOpen: (o: boolean) => void;
  activeTab: NavId;
  locale: LocaleId;
  pendingPrompt: string | null;
  onPromptConsumed: () => void;
  onSettings: () => void;
  onWorkspace: () => void;
  onCommunityMessage: (conversationId?: string) => void;
  hideMobileLaunchers: boolean;
}) => {
  type AssistantMessage = { role: "user" | "assistant"; text: string };
  const [input, setInput] = useState("");
  const [panelMode, setPanelMode] = useState<"assistant" | "messages">(
    "assistant",
  );
  const copy = APP_COPY[locale];
  const isHomeAssistantContext = activeTab === "home";
  const [chatState, setChatState] = useState<"closed" | "compact" | "expanded">(
    "closed",
  );
  const [chatMessages, setChatMessages] = useState<AssistantMessage[]>([]);
  const chatOpen = chatState !== "closed";
  const chatExpanded = chatState === "expanded";
  const [assistantState, setAssistantState] = useState<
    "ready" | "sending" | "unavailable" | "quota"
  >("ready");
  const chatLogRef = useRef<HTMLDivElement>(null);
  const shouldFollowChatRef = useRef(true);
  const [visitorId] = useState(() => {
    const storageKey = "argiai.assistant.visitor";
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const next =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `${Date.now()}${Math.random().toString(16).slice(2)}`;
    window.sessionStorage.setItem(storageKey, next);
    return next;
  });

  useEffect(() => {
    if (!chatOpen || !shouldFollowChatRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      const chatLog = chatLogRef.current;
      if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [assistantState, chatMessages, chatOpen]);

  useEffect(() => {
    if (!pendingPrompt) return;
    void sendAssistantMessage(pendingPrompt);
    onPromptConsumed();
  }, [pendingPrompt, onPromptConsumed]);

  const sendAssistantMessage = async (message?: string) => {
    const nextMessage = (message ?? input).trim();
    if (!nextMessage || assistantState === "sending") return;

    shouldFollowChatRef.current = true;
    setChatMessages((current) => [
      ...current,
      { role: "user", text: nextMessage },
    ]);
    setInput("");
    setChatState((current) =>
      current === "expanded" ? "expanded" : "compact",
    );
    setAssistantState("sending");
    const contextBinding = {
      space: activeTab,
      objectType: "page",
      objectId: activeTab,
      objectVersion: 1,
      route: `/apps/argiai-v8/${activeTab === "home" ? "" : activeTab}`,
      title: APP_COPY[locale].nav[activeTab],
    };
    try {
      const result = await assistantConsumerApi.invoke({
        message: nextMessage,
        contextBinding,
        grantRefs: [localGrantRef()],
        intent: "prepare_current_context",
        riskLevel: "HIGH_IMPACT",
        idempotencyKey: `dock-${visitorId}-${Date.now()}`,
      });
      const action = result.preparedActions[0];
      const receipt = result.receiptRefs[0];
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: `${action?.preview ?? "已根据正在看的内容准备结果。"} ${receipt ? "回执：仅准备，未执行；外部结果未核验。" : ""} 需要发布、外发、投递、删除或改权限时，会先停在人工确认前。`,
        },
      ]);
      setAssistantState("ready");
    } catch {
      const result = fallbackInvocation({
        message: nextMessage,
        contextBinding,
        grantRefs: [localGrantRef()],
        intent: "prepare_current_context",
        riskLevel: "HIGH_IMPACT",
        idempotencyKey: `dock-fallback-${visitorId}-${Date.now()}`,
      });
      const action = result.preparedActions[0];
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: `${action.preview} 这里使用演示接入；社区只保存回执引用，不直接执行助理动作。`,
        },
      ]);
      setAssistantState("ready");
    }
  };

  return (
    <>
      {!hideMobileLaunchers && (
        <>
          <button
            data-skip-product-interaction
            onClick={() => setChatState("compact")}
            className="fixed bottom-20 right-4 z-[65] flex h-12 items-center gap-2 rounded-full bg-[#14D1A0] px-4 text-xs font-semibold text-[#010409] shadow-[0_12px_36px_rgba(20,209,160,0.32)] md:hidden"
            aria-label="问 Argi，打开 Argi 助理"
          >
            <Bot size={16} aria-hidden="true" /> 问 Argi
          </button>
          <button
            data-skip-product-interaction
            onClick={() => onCommunityMessage("campus-night")}
            className="fixed bottom-20 left-4 z-[65] flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-[#07111D] text-[#14D1A0] shadow-[0_12px_36px_rgba(0,0,0,0.35)] md:hidden"
            aria-label="打开社区消息"
          >
            <MessageCircle size={17} aria-hidden="true" />
          </button>
        </>
      )}
      <div
        className={`fixed top-16 right-0 bottom-0 z-40 hidden argi-transition duration-500 md:flex ${
          isOpen ? "w-72 lg:w-80" : "w-11"
        }`}
      >
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-label={isOpen ? "收起 Argi 助理侧栏" : "打开 Argi 助理侧栏"}
          className="argi-panel-toggle absolute -left-7 top-1/2 -translate-y-1/2 w-7 h-20 bg-[#010409]/80 backdrop-blur-xl border border-white/8 border-r-0 rounded-l-xl flex flex-col items-center justify-center gap-1.5 text-[#14D1A0]/50 hover:text-[#14D1A0] transition-colors"
        >
          <motion.div
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 2.5, repeat: Infinity }}
            className="w-1 h-1 bg-[#14D1A0] rounded-full"
          />
          {isOpen ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>

        <div
          className={`argi-panel-shell flex-1 flex flex-col bg-[#010409]/95 backdrop-blur-xl border-l border-white/8 overflow-hidden transition-opacity duration-300 ${
            !isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <div className="flex items-center justify-center gap-3 border-b border-white/5 p-5">
            <button
              type="button"
              data-skip-product-interaction
              onClick={onSettings}
              aria-label="打开 Argi 设置"
              className="flex flex-col items-center gap-2 transition-opacity hover:opacity-85"
            >
              <ArgiOrb />
              <span className="font-mono text-sm font-bold tracking-tight text-slate-100">
                {copy.assistant.name}
              </span>
            </button>
            <button
              type="button"
              data-skip-product-interaction
              onClick={onWorkspace}
              aria-label="打开 Argi 助理完整工作页"
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/8 bg-white/4 text-[#14D1A0] transition-colors hover:bg-white/8"
            >
              <Bot size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 border-b border-white/7 p-2">
            <button
              type="button"
              onClick={() => setPanelMode("assistant")}
              className={`rounded-xl px-3 py-2 text-xs font-medium transition ${panelMode === "assistant" ? "bg-[#14D1A0]/12 text-[#14D1A0]" : "text-slate-500 hover:bg-white/4 hover:text-slate-300"}`}
            >
              Argi 助理
            </button>
            <button
              type="button"
              onClick={() => setPanelMode("messages")}
              className={`relative rounded-xl px-3 py-2 text-xs font-medium transition ${panelMode === "messages" ? "bg-[#2B59C3]/18 text-[#91B7FF]" : "text-slate-500 hover:bg-white/4 hover:text-slate-300"}`}
            >
              社区消息
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#F6C177]" />
            </button>
          </div>

          {panelMode === "assistant" ? (
            <div className="flex-1 p-4">
              {!isHomeAssistantContext && (
                <div className="relative">
                  <input
                    type="text"
                    id="argi-dock-message"
                    name="argiDockMessage"
                    aria-label="和 Argi 对话"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        sendAssistantMessage();
                      }
                    }}
                    placeholder={
                      locale === "zh" ? "和 Argi 对话" : "Talk to Argi"
                    }
                    className="w-full bg-white/4 border border-white/8 rounded-xl py-2.5 pl-3 pr-9 text-xs text-slate-300 placeholder:text-slate-700 outline-none focus:border-[#14D1A0]/30 argi-transition font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => sendAssistantMessage()}
                    disabled={
                      assistantState === "sending" || assistantState === "quota"
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg bg-[#14D1A0] text-[#010409] flex items-center justify-center hover:bg-[#14D1A0]/80 argi-transition active:scale-90"
                    aria-label={copy.assistant.sendLabel}
                  >
                    <Send size={11} />
                  </button>
                </div>
              )}
              <div aria-live="polite">
                {assistantState === "sending" && (
                  <p className="mt-2 text-[10px] text-[#14D1A0]">
                    阿吉正在整理建议…
                  </p>
                )}
                {assistantState === "unavailable" && (
                  <p className="mt-2 text-[10px] text-[#F6C177]">
                    阿吉暂时无法回应，请稍后再试。
                  </p>
                )}
                {assistantState === "quota" && (
                  <p className="mt-2 text-[10px] text-[#F6C177]">
                    今日体验次数已用完。
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-600">
                  与你参与的内容相连
                </p>
                <span className="rounded-full bg-[#F6C177]/10 px-2 py-1 text-[9px] text-[#F6C177]">
                  3 未读
                </span>
              </div>
              <div className="space-y-2">
                {[
                  [
                    "bind-event-campus",
                    "AI 校园实践夜",
                    "活动群",
                    "报名提醒已经更新",
                    "2",
                  ],
                  [
                    "bind-circle-embodied",
                    "具身智能实践圈",
                    "圈子群",
                    "周末拆机交流资料",
                    "1",
                  ],
                  [
                    "bind-course-first-agent",
                    "第一个 AI Agent 共学",
                    "课程共学群",
                    "讲师发布了本周公告",
                    "",
                  ],
                  [
                    "bind-collab-short-drama",
                    "短剧命题共创",
                    "共创项目群",
                    "等待新的分镜稿",
                    "",
                  ],
                  [
                    "bind-opportunity-ai-product",
                    "AI 产品实习机会",
                    "机会沟通",
                    "等待申请资料确认",
                    "",
                  ],
                ].map(([id, title, type, preview, unread]) => (
                  <button
                    key={id}
                    type="button"
                    data-skip-product-interaction
                    onClick={() => onCommunityMessage(id)}
                    className="group w-full rounded-2xl border border-white/7 bg-white/3 p-3 text-left transition hover:border-[#2B59C3]/35 hover:bg-white/5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#2B59C3]/18 text-[#91B7FF]">
                        <MessageCircle size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <strong className="truncate text-xs font-medium text-slate-200">
                            {title}
                          </strong>
                          {unread && (
                            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#F6C177] px-1 text-[9px] font-bold text-[#010409]">
                              {unread}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-[9px] text-slate-600">
                          {type}
                        </span>
                        <span className="mt-1.5 block truncate text-[11px] text-slate-500">
                          {preview}
                        </span>
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onCommunityMessage()}
                className="mt-3 w-full rounded-xl border border-white/8 px-3 py-2.5 text-xs text-slate-400 hover:bg-white/4 hover:text-slate-200"
              >
                查看全部会话
              </button>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className={`argi-chat-window fixed bottom-5 right-5 z-[70] flex max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#010409]/95 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-2xl ${
              chatExpanded
                ? "h-[min(680px,calc(100vh-6rem))] w-[min(720px,calc(100vw-2rem))]"
                : "h-[420px] w-[360px]"
            }`}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#14D1A0] text-[#010409] shadow-[0_0_18px_rgba(20,209,160,0.35)]">
                  <Bot size={16} />
                </div>
                <p className="truncate text-sm font-semibold text-slate-100">
                  {copy.assistant.name}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() =>
                    setChatState(chatExpanded ? "compact" : "expanded")
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/8 bg-white/4 text-slate-500 argi-transition hover:bg-white/8 hover:text-slate-200"
                  aria-label={chatExpanded ? "缩小对话窗口" : "放大对话窗口"}
                >
                  {chatExpanded ? (
                    <Minimize2 size={14} />
                  ) : (
                    <Maximize2 size={14} />
                  )}
                </button>
                <button
                  onClick={() => setChatState("closed")}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/8 bg-white/4 text-slate-500 argi-transition hover:bg-white/8 hover:text-slate-200"
                  aria-label="最小化对话窗口"
                >
                  <Minus size={14} />
                </button>
              </div>
            </div>

            <div
              ref={chatLogRef}
              onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } =
                  event.currentTarget;
                shouldFollowChatRef.current =
                  scrollHeight - scrollTop - clientHeight < 48;
              }}
              className="flex-1 space-y-3 overflow-y-auto p-4 no-scrollbar"
            >
              {chatMessages.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      message.role === "user"
                        ? "bg-[#14D1A0] text-[#010409]"
                        : "border border-white/8 bg-white/5 text-slate-300"
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              ))}
              {assistantState === "sending" && (
                <div className="flex justify-start">
                  <div className="rounded-2xl border border-white/8 bg-white/5 px-3.5 py-2.5 text-xs text-[#14D1A0]">
                    阿吉正在整理建议…
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/8 p-3">
              <div className="relative">
                <input
                  type="text"
                  id="argi-chat-message"
                  name="argiChatMessage"
                  aria-label="和 Argi 对话"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      sendAssistantMessage();
                    }
                  }}
                  placeholder={
                    locale === "zh" ? "和 Argi 对话" : "Talk to Argi"
                  }
                  className="h-11 w-full rounded-xl border border-white/8 bg-white/5 pl-3 pr-11 text-xs text-slate-200 outline-none argi-transition placeholder:text-slate-700 focus:border-[#14D1A0]/35"
                />
                <button
                  onClick={() => sendAssistantMessage()}
                  disabled={
                    assistantState === "sending" || assistantState === "quota"
                  }
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-[#14D1A0] text-[#010409] argi-transition hover:bg-[#14D1A0]/85 active:scale-90"
                  aria-label="发送对话消息"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

// ─── App Root ─────────────────────────────────────────────────────────────────

export default function App() {
  const mainRef = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<NavId>(() =>
    pathToNavId(window.location.pathname),
  );
  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname,
  );
  const [argiOpen, setArgiOpen] = useState(true);
  const [assistantPrompt, setAssistantPrompt] = useState<string | null>(null);
  const [assistantSourceContext, setAssistantSourceContext] =
    useState<AssistantSourceContext | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(
    () => window.sessionStorage.getItem("argiai.previewSession") === "active",
  );
  const [theme, setTheme] = useState<ThemeId>(() => {
    const savedTheme = window.localStorage.getItem(
      "argi-theme",
    ) as ThemeId | null;
    return savedTheme &&
      THEME_OPTIONS.some((option) => option.id === savedTheme)
      ? savedTheme
      : "dark";
  });
  const [locale, setLocale] = useState<LocaleId>(() => {
    const savedLocale = window.localStorage.getItem(
      "argi-locale",
    ) as LocaleId | null;
    return savedLocale &&
      LOCALE_OPTIONS.some((option) => option.id === savedLocale)
      ? savedLocale
      : "zh";
  });
  const [activeInteraction, setActiveInteraction] =
    useState<InteractionRequest | null>(null);
  const [toast, setToast] = useState<InteractionToastState | null>(null);
  const copy = APP_COPY[locale];

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      mainRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [currentPath]);

  useEffect(() => {
    const syncFromLocation = () => {
      setActiveTab(pathToNavId(window.location.pathname));
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  useEffect(() => {
    const canonicalPath = MODULE_ROOT_REDIRECTS[currentPath];
    if (!canonicalPath) return;
    window.history.replaceState(null, "", canonicalPath);
    setCurrentPath(canonicalPath);
    setActiveTab(pathToNavId(canonicalPath));
  }, [currentPath]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("argi-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    window.localStorage.setItem("argi-locale", locale);
  }, [locale]);

  const navigatePath = (nextPath: string) => {
    const nextTab = pathToNavId(nextPath);
    setActiveTab(nextTab);
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
      setCurrentPath(nextPath);
    }
  };

  const navigateTo = (tab: NavId) => {
    navigatePath(NAV_PATHS[tab]);
  };

  const contentDetail = getContentDetailSample(
    currentPath.replace(/^\/apps\/argiai-v8/, ""),
  );
  const v2RoutePath =
    currentPath.replace(/^\/apps\/argiai-v8(?=\/|$)/, "") || "/";
  const v2Page = resolveV2Page(v2RoutePath);
  const isAssistantWorkspace = v2RoutePath === "/assistant";
  const isCommunityConversation =
    v2RoutePath === "/community/messages" ||
    v2RoutePath.startsWith("/community/messages/");
  const publishedKnowledgeSlug =
    v2RoutePath.match(/^\/community\/knowledge\/published\/([^/]+)$/)?.[1] ??
    null;
  const publishedDailySlug =
    v2RoutePath.match(/^\/community\/daily\/published\/([^/]+)$/)?.[1] ?? null;
  const publishedEventSlug =
    v2RoutePath.match(/^\/community\/events\/published\/([^/]+)$/)?.[1] ?? null;
  const managedEventId =
    v2RoutePath.match(/^\/community\/events\/manage\/([^/]+)$/)?.[1] ?? null;
  const publishedCircleSlug =
    v2RoutePath.match(/^\/community\/circles\/published\/([^/]+)$/)?.[1] ??
    null;
  const circleApplicationId =
    v2RoutePath.match(/^\/community\/circles\/applications\/([^/]+)$/)?.[1] ??
    null;
  const publishedOpcSpaceSlug =
    v2RoutePath.match(/^\/community\/opc\/published\/([^/]+)$/)?.[1] ?? null;
  const opcSpaceApplicationId =
    v2RoutePath.match(/^\/community\/opc\/applications\/([^/]+)$/)?.[1] ?? null;
  const publishedOpportunitySlug =
    v2RoutePath.match(
      /^\/community\/opportunities\/published\/([^/]+)$/,
    )?.[1] ?? null;
  const opportunityApplySlug =
    v2RoutePath.match(
      /^\/community\/opportunities\/published\/([^/]+)\/apply$/,
    )?.[1] ?? null;
  const opportunityApplicationId =
    v2RoutePath.match(
      /^\/community\/opportunities\/applications\/([^/]+)$/,
    )?.[1] ?? null;
  const applicationMaterialSnapshotId =
    v2RoutePath.match(
      /^\/profile\/application-material-snapshots\/([^/]+)$/,
    )?.[1] ?? null;
  const publishedLearningCourseSlug =
    v2RoutePath.match(/^\/learning\/courses\/published\/([^/]+)$/)?.[1] ?? null;
  const publishedCapabilityToolSlug =
    v2RoutePath.match(/^\/capabilities\/tools\/([^/]+)$/)?.[1] ?? null;
  const publishedWorkflowSlug =
    v2RoutePath.match(/^\/capabilities\/workflows\/([^/]+)$/)?.[1] ?? null;
  const publishedSolutionSlug =
    v2RoutePath.match(/^\/capabilities\/solutions\/([^/]+)$/)?.[1] ?? null;
  const publishedDataResourceSlug =
    v2RoutePath.match(/^\/capabilities\/datasets\/([^/]+)$/)?.[1] ?? null;
  const isCreationWorkList = v2RoutePath === "/creation/works";
  const isCreationWorkDetail =
    /^\/creation\/works\/[^/]+$/.test(v2RoutePath);
  const isCreationWorkReading =
    /^\/creation\/works\/[^/]+\/read$/.test(v2RoutePath);
  const creationWorkRouteConfig: V2PageConfig = {
    route: v2RoutePath,
    module: "creation",
    kind: isCreationWorkList ? "list" : "detail",
    eyebrow: "内容创作",
    title: "公开作品",
    summary: "已发布作品、来源与站内阅读入口。",
  };

  useEffect(() => {
    if (isAssistantWorkspace) setArgiOpen(false);
  }, [isAssistantWorkspace]);
  const backFromContent = () => {
    const nextPath = NAV_PATHS.community;
    window.history.pushState(null, "", nextPath);
    setCurrentPath(nextPath);
    setActiveTab("community");
  };

  const showToast = (message: string) => {
    const nextToast = { id: Date.now(), message };
    setToast(nextToast);
    window.setTimeout(() => {
      setToast((current) => (current?.id === nextToast.id ? null : current));
    }, 2200);
  };

  const handleInteractionConfirm = (request: InteractionRequest) => {
    setActiveInteraction(null);
    if (request.kind !== "login") {
      window.localStorage.setItem(
        "argiai.interaction.lastAction",
        JSON.stringify({
          label: request.label,
          kind: request.kind,
          context: request.contextTitle,
          savedAt: new Date().toISOString(),
        }),
      );
    }
    const actionLabels: Record<InteractionRequest["kind"], string> = {
      apply: copy.toasts.apply,
      consult: copy.toasts.consult,
      detail: copy.toasts.detail,
      favorite: copy.toasts.favorite,
      login: copy.toasts.login,
      planned: copy.toasts.planned,
      publish: copy.toasts.publish,
    };
    showToast(actionLabels[request.kind]);
  };

  const handleLoginFromInteraction = () => {
    window.sessionStorage.setItem("argiai.previewSession", "active");
    setIsLoggedIn(true);
    setActiveInteraction(null);
    showToast(copy.toasts.simulatedLogin);
  };

  const handleContentClick = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const button = target.closest("button");
    if (!button || !event.currentTarget.contains(button)) return;
    if (button.closest("[data-skip-product-interaction]")) return;
    if (
      v2RoutePath === "/community/circles" ||
      v2RoutePath === "/community/circles/apply" ||
      v2RoutePath.startsWith("/community/circles/published/") ||
      v2RoutePath.startsWith("/community/circles/applications/") ||
      v2RoutePath === "/community/opc" ||
      v2RoutePath === "/community/opc/apply" ||
      v2RoutePath.startsWith("/community/opc/published/") ||
      v2RoutePath.startsWith("/community/opc/applications/") ||
      v2RoutePath === "/community/opportunities" ||
      v2RoutePath === "/community/opportunities/publish" ||
      v2RoutePath.startsWith("/community/opportunities/published/") ||
      v2RoutePath.startsWith("/community/opportunities/applications/") ||
      v2RoutePath === "/learning/courses" ||
      v2RoutePath === "/learning/instructors/apply" ||
      v2RoutePath === "/learning/providers/manage" ||
      v2RoutePath === "/learning/participations" ||
      v2RoutePath.startsWith("/learning/courses/published/") ||
      v2RoutePath === "/creation/works" ||
      v2RoutePath.startsWith("/creation/works/")
    ) {
      return;
    }

    const request = createInteractionRequest({
      label: button.textContent || "",
      pageId: activeTab,
      contextTitle: getInteractionContextTitle(button),
    });

    if (!request) return;

    event.preventDefault();
    event.stopPropagation();
    setActiveInteraction(request);
  };

  const pages: Record<NavId, React.ReactNode> = {
    home: (
      <CommunityPage
        isLoggedIn={isLoggedIn}
        onNavigatePath={(path) => navigatePath(`${APP_BASE}${path}`)}
      />
    ),
    community: (
      <CommunityPage
        isLoggedIn={isLoggedIn}
        onNavigatePath={(path) => navigatePath(`${APP_BASE}${path}`)}
      />
    ),
    learning: null,
    capabilities: null,
    creation: null,
    hardware: null,
    profile: null,
  };

  return (
    <div className="min-h-screen bg-background text-slate-200 font-sans">
      {/* 历史皮肤提示：?skin=v8 不是当前设计，避免评审误判 */}
      <div
        style={{
          background: "#fef3c7",
          color: "#78350f",
          fontSize: 13,
          lineHeight: 1.6,
          padding: "10px 16px",
          textAlign: "center",
        }}
      >
        内部回退视图（v8 旧皮肤），不代表当前设计；看当前设计请去掉地址里的 <code>?skin=v8</code>。
      </div>
      <div className="noise-overlay" />
      <TopBar
        isLoggedIn={isLoggedIn}
        onLogin={() => {
          window.sessionStorage.setItem("argiai.previewSession", "active");
          setIsLoggedIn(true);
          showToast(copy.toasts.simulatedLogin);
        }}
        onProfile={() => navigateTo("profile")}
        onArgiSettings={() => navigatePath(`${APP_BASE}/profile/argi-settings`)}
        theme={theme}
        locale={locale}
        onThemeChange={setTheme}
        onLocaleChange={setLocale}
      />
      <SideNav activeTab={activeTab} onNavigate={navigateTo} locale={locale} />
      <ArgiPanel
        isOpen={argiOpen}
        setIsOpen={setArgiOpen}
        activeTab={activeTab}
        locale={locale}
        pendingPrompt={assistantPrompt}
        onPromptConsumed={() => setAssistantPrompt(null)}
        onSettings={() => navigatePath(`${APP_BASE}/profile/argi-settings`)}
        onWorkspace={() => {
          if (!isAssistantWorkspace) {
            setAssistantSourceContext({
              title:
                v2Page?.title ?? contentDetail?.title ?? copy.nav[activeTab],
              route: v2RoutePath,
            });
          }
          navigatePath(`${APP_BASE}/assistant`);
        }}
        onCommunityMessage={(conversationId) =>
          navigatePath(
            `${APP_BASE}/community/messages${conversationId ? `/${conversationId}` : ""}`,
          )
        }
        hideMobileLaunchers={isAssistantWorkspace}
      />

      <main
        ref={mainRef}
        tabIndex={-1}
        onClickCapture={handleContentClick}
        className={`ml-0 pb-20 pt-16 outline-none transition-[margin] duration-300 md:ml-20 md:pb-0 lg:ml-28 ${
          argiOpen ? "md:mr-72 lg:mr-80" : "md:mr-11"
        }`}
      >
        <div className="argi-content-root px-5 py-8 lg:px-8">
          <Suspense
            fallback={
              <div
                className="flex min-h-[40vh] items-center justify-center text-sm text-slate-600"
                role="status"
              >
                正在加载内容…
              </div>
            }
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentPath}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {isAssistantWorkspace ? (
                  <AssistantWorkspacePage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    sourceContext={assistantSourceContext}
                  />
                ) : isCommunityConversation ? (
                  <CommunityConversationPage
                    path={v2RoutePath}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedKnowledgeSlug ? (
                  <PublishedKnowledgeDetailPage
                    slug={publishedKnowledgeSlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedDailySlug ? (
                  <PublishedDailyDetailPage
                    slug={publishedDailySlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedEventSlug ? (
                  <PublishedEventDetailPage
                    slug={publishedEventSlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : managedEventId ? (
                  <EventEditorPage
                    id={managedEventId}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedCircleSlug ? (
                  <PublishedCircleDetailPage
                    slug={publishedCircleSlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/community/circles/apply" ||
                  circleApplicationId ? (
                  <CircleApplicationPage
                    id={circleApplicationId ?? undefined}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedOpcSpaceSlug ? (
                  <PublishedOpcSpaceDetailPage
                    slug={publishedOpcSpaceSlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/community/opc/apply" ||
                  opcSpaceApplicationId ? (
                  <OpcSpaceApplicationPage
                    id={opcSpaceApplicationId ?? undefined}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : opportunityApplySlug ? (
                  <OpportunityApplyPage
                    slug={opportunityApplySlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedOpportunitySlug ? (
                  <PublishedOpportunityDetailPage
                    slug={publishedOpportunitySlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/community/opportunities/publish" ? (
                  <OpportunityPublisherPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : opportunityApplicationId ? (
                  <OpportunityApplicationStatusPage
                    id={opportunityApplicationId}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/learning/courses" ? (
                  <LearningCourseListPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedLearningCourseSlug ? (
                  <PublishedLearningCourseDetailPage
                    slug={publishedLearningCourseSlug}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/learning/instructors/apply" ||
                  v2RoutePath === "/learning/providers/manage" ? (
                  <Learning助理服务WorkspacePage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/learning/participations" ? (
                  <LearningParticipationPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/datasets" ? (
                  <PublishedDataResourceListPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/datasets/campus-needs" ? (
                  <DataDemandWallPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/datasets/request" ? (
                  <DataDemandFormPage
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedDataResourceSlug ? (
                  <PublishedDataResourceDetailPage
                    slug={publishedDataResourceSlug}
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : isCreationWorkList ? (
                  <PublishedCreationWorkListPage
                    config={creationWorkRouteConfig}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : isCreationWorkReading ? (
                  <PublishedCreationWorkReadingPage
                    config={creationWorkRouteConfig}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : isCreationWorkDetail ? (
                  <PublishedCreationWorkDetailPage
                    config={creationWorkRouteConfig}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/tools" ? (
                  <PublishedToolListPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedCapabilityToolSlug ? (
                  <PublishedToolDetailPage
                    slug={publishedCapabilityToolSlug}
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/my-tools" ||
                  v2RoutePath === "/profile/tools" ? (
                  isLoggedIn ? (
                    <CapabilityMyToolsLivePage
                      onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    />
                  ) : (
                    <V2RoutePage
                      config={v2Page!}
                      onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                      isLoggedIn={isLoggedIn}
                      onLogin={handleLoginFromInteraction}
                    />
                  )
                ) : v2RoutePath === "/capabilities/workflows" ? (
                  <PublishedWorkflowListPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedWorkflowSlug ? (
                  <PublishedWorkflowDetailPage
                    slug={publishedWorkflowSlug}
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2RoutePath === "/capabilities/my-workflows" ||
                  v2RoutePath === "/profile/workflows" ? (
                  isLoggedIn ? (
                    <MyWorkflowCopiesPage
                      onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    />
                  ) : (
                    <div className="mx-auto max-w-xl py-24 text-center">
                      <h1 className="text-3xl font-semibold text-white">
                        登录后查看我的工作流
                      </h1>
                      <p className="mt-4 text-sm leading-7 text-slate-400">
                        工作流快照和版本引用属于你的私人工作区。
                      </p>
                      <button
                        type="button"
                        onClick={handleLoginFromInteraction}
                        className="mt-7 min-h-12 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D]"
                      >
                        登录 / 注册
                      </button>
                    </div>
                  )
                ) : v2RoutePath === "/profile/learning-records" ? (
                  isLoggedIn ? (
                    <LearningRecordAuthorizationPage
                      onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    />
                  ) : (
                    <div className="mx-auto max-w-xl py-24 text-center">
                      <h1 className="text-3xl font-semibold text-white">
                        登录后管理学习记录
                      </h1>
                      <p className="mt-4 text-sm leading-7 text-slate-400">
                        学习记录默认私有，公开、申请、推荐和 Argi 读取都需要你逐项确认。
                      </p>
                      <button
                        type="button"
                        onClick={handleLoginFromInteraction}
                        className="mt-7 min-h-12 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D]"
                      >
                        登录 / 注册
                      </button>
                    </div>
                  )
                ) : v2RoutePath === "/profile/resumes" ||
                  applicationMaterialSnapshotId ? (
                  isLoggedIn ? (
                    <ResumeMaterialPage
                      snapshotId={applicationMaterialSnapshotId ?? undefined}
                      onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    />
                  ) : (
                    <div className="mx-auto max-w-xl py-24 text-center">
                      <h1 className="text-3xl font-semibold text-white">
                        登录后管理简历材料
                      </h1>
                      <p className="mt-4 text-sm leading-7 text-slate-400">
                        简历、材料和申请快照只属于你的个人空间。
                      </p>
                      <button
                        type="button"
                        onClick={handleLoginFromInteraction}
                        className="mt-7 min-h-12 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D]"
                      >
                        登录 / 注册
                      </button>
                    </div>
                  )
                ) : v2RoutePath.startsWith("/profile") ? (
                  <ProfilePage
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                  />
                ) : v2RoutePath === "/capabilities/solutions" ? (
                  <PublishedSolutionListPage
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : publishedSolutionSlug ? (
                  <PublishedSolutionDetailPage
                    slug={publishedSolutionSlug}
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                  />
                ) : v2Page ? (
                  <V2RoutePage
                    config={v2Page}
                    onNavigate={(path) => navigatePath(`${APP_BASE}${path}`)}
                    isLoggedIn={isLoggedIn}
                    onLogin={handleLoginFromInteraction}
                  />
                ) : contentDetail ? (
                  <ContentDetailPage
                    item={contentDetail}
                    onBack={backFromContent}
                  />
                ) : (
                  (pages[activeTab] ?? pages.community)
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </div>
      </main>
      <InteractionModal
        request={activeInteraction}
        isLoggedIn={isLoggedIn}
        onClose={() => setActiveInteraction(null)}
        onConfirm={handleInteractionConfirm}
        onLogin={handleLoginFromInteraction}
      />
      <InteractionToast toast={toast} />
    </div>
  );
}
