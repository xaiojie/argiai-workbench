import { type PageNavTab } from "../components/PageNav";

export const PROFILE_TABS: PageNavTab[] = [
  { id: "overview", label: "概览" },
  { id: "learning", label: "学习" },
  { id: "creation", label: "创作" },
  { id: "opportunities", label: "活动与机会" },
  { id: "library", label: "资料与收藏" },
  { id: "authorization", label: "授权" },
  { id: "argi", label: "助理" },
  { id: "settings", label: "账户与设置" },
];

export type ProfileTabId = (typeof PROFILE_TABS)[number]["id"];

export const PROFILE_DESTINATIONS = {
  hardware: "/apps/argiai-v8/hardware",
  learning: "/apps/argiai-v8/learning",
  creation: "/apps/argiai-v8/creation",
  community: "/apps/argiai-v8/",
  capabilities: "/apps/argiai-v8/capabilities",
} as const;

export const EMPTY_STATE_COPY: Record<Exclude<ProfileTabId, "overview">, { title: string; body: string; action: string; href?: string }> = {
  learning: {
    title: "从一门课程开始建立学习记录",
    body: "从一门课程开始，逐步留下章节笔记和学习计划。",
    action: "去学习页面",
    href: PROFILE_DESTINATIONS.learning,
  },
  creation: {
    title: "把一个想法变成可以继续的创作草稿",
    body: "从一个主题开始整理素材，把想法变成可以继续的作品。",
    action: "开始创作",
    href: PROFILE_DESTINATIONS.creation,
  },
  opportunities: {
    title: "活动与合作机会会在这里汇总",
    body: "把感兴趣的活动、合作和咨询安排放到同一处。",
    action: "浏览社区机会",
    href: PROFILE_DESTINATIONS.community,
  },
  library: {
    title: "资料、收藏与硬件清单将在这里管理",
    body: "管理你关心的资料、笔记、产品和收藏。",
    action: "浏览能力资料",
    href: PROFILE_DESTINATIONS.capabilities,
  },
  authorization: {
    title: "按用途管理资料授权",
    body: "每次公开、申请或交给 Argi 使用，都由你逐项确认，也可以随时撤销。",
    action: "查看授权",
  },
  argi: {
    title: "Argi 是独立助理，不是普通聊天记录",
    body: "在右侧 Argi 工作区准备下一步动作，高影响事项会先停在确认前。",
    action: "使用右侧 Argi 助理",
  },
  settings: {
    title: "管理账户、隐私与通知",
    body: "在这里维护资料、登录设备、通知方式和资料授权。",
    action: "返回概览",
  },
};
