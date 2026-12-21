import React from "react";
import {
  GraduationCap,
  Rocket,
  Users,
  Landmark,
  Wrench,
  Workflow,
  Layers,
  Database,
  Palette,
  Cpu,
  ShieldCheck,
  CalendarDays,
  Trophy,
  MessagesSquare,
  Boxes,
  Newspaper,
  Briefcase,
  UserRound,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

/**
 * 类型图标层：
 * 每种内容类型一个固定图标，卡片类型标签、详情页、空封面兜底统一使用，
 * 让用户不读字也能一眼分辨内容类型（图标在全站是稳定契约，不得随页变化）。
 */

/** 中文类型词 → 图标；顺序即判定优先级（评测先于工具，与 templateOf 一致）
 *  v8.35：补工具形式（应用软件/Skill/MCP）与数据集六类 */
const TYPE_RE: [RegExp, LucideIcon][] = [
  [/测评|评测|口碑/, ShieldCheck],
  [/训练营/, Rocket],
  [/共学/, Users],
  [/竞赛|比赛|大赛/, Trophy],
  [/课程|课/, GraduationCap],
  [/机构|院校/, Landmark],
  [/讲师|导师|嘉宾/, UserRound],
  [/作者|主理人/, UserRound],
  [/Skill/i, Sparkles],
  [/MCP/i, Boxes],
  [/应用软件|App/i, Wrench],
  [/工具|插件|智能体/, Wrench],
  [/工作流|流程/, Workflow],
  [/方案|SOP/i, Layers],
  [/多模态|文本|图片|音频|视频|结构化|数据|语料/, Database],
  [/作品|影评|漫画|小说|短剧/, Palette],
  [/硬件|设备|开发板|机器人/, Cpu],
  [/活动|沙龙|直播|坐堂/, CalendarDays],
  [/圈子|社群|小组/, MessagesSquare],
  [/空间|OPC|基地/i, Boxes],
  [/观察|日报|文章|教程|专栏|知识/, Newspaper],
  [/机会|招募|项目|接龙|共创|需求/, Briefcase],
];

const BY_TMPL: Record<string, LucideIcon> = {
  course: GraduationCap,
  bootcamp: Rocket,
  colearn: Users,
  institution: Landmark,
  tool: Wrench,
  workflow: Workflow,
  solution: Layers,
  dataset: Database,
  work: Palette,
  product: Cpu,
  review: ShieldCheck,
  event: CalendarDays,
  contest: Trophy,
  circle: MessagesSquare,
  space: Boxes,
  article: Newspaper,
  opportunity: Briefcase,
  person: UserRound,
  generic: Sparkles,
};

export function typeIconOf(type: string, tmpl?: string): LucideIcon {
  if (tmpl && BY_TMPL[tmpl]) return BY_TMPL[tmpl];
  for (const [re, icon] of TYPE_RE) {
    if (re.test(type || "")) return icon;
  }
  return Sparkles;
}

export function TypeIcon({
  type,
  tmpl,
  size = 12,
  strokeWidth = 2.4,
}: {
  type: string;
  tmpl?: string;
  size?: number;
  strokeWidth?: number;
}) {
  const Icon = typeIconOf(type, tmpl);
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
