import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, BriefcaseBusiness, Building2, CheckCircle2, GraduationCap, Users } from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";

type Navigate = (path: string) => void;
type ListProps = { config: V2PageConfig; onNavigate: Navigate };
type DetailProps = { config: V2PageConfig; onNavigate: Navigate };
type ProviderProfile = {
  identity: string;
  direction: string;
  focus: string[];
  approach: string[];
  background: string;
  course?: { title: string; summary: string; route: string };
};

const INSTRUCTOR_PROFILES: Record<string, ProviderProfile> = {
  "/learning/instructors/limu": {
    identity: "独立讲师",
    direction: "行业应用",
    focus: ["AI产品", "真实场景", "产品验证"],
    approach: ["从用户正在经历的问题开始", "用案例拆解AI能力与人工责任", "通过小型原型和复盘形成判断"],
    background: "关注AI产品、真实场景和团队协作，课程内容以案例讨论与产品实践为主。",
    course: { title: "AI产品从想法到首个可用版本", summary: "从真实问题、能力边界到首个可点击原型。", route: "/learning/courses/d2l" },
  },
  "/learning/instructors/andrew-ng": {
    identity: "独立讲师",
    direction: "技能",
    focus: ["AI影像", "剧本结构", "角色创作"],
    approach: ["从作品和叙事问题切入", "结合剧本结构与角色练习", "围绕作品进行复盘交流"],
    background: "聚焦AI影像叙事、剧本结构与角色创作。",
  },
  "/learning/instructors/hung-yi-lee": {
    identity: "独立讲师",
    direction: "技术",
    focus: ["大模型应用", "工作流", "数据实践"],
    approach: ["用实际任务解释技术概念", "把工作流拆成可验证步骤", "围绕数据和结果进行复盘"],
    background: "围绕大模型应用、工作流和数据实践组织案例教学。",
  },
  "/learning/instructors/qiuxipeng": {
    identity: "高校团队讲师",
    direction: "工具",
    focus: ["机器人", "高校实践", "项目制学习"],
    approach: ["从机器人系统组成开始", "连接公开资料与校园项目", "强调设备与场地安全"],
    background: "关注具身智能、机器人教育和校园项目实践。",
  },
};

const INSTITUTION_PROFILES: Record<string, ProviderProfile> = {
  "/learning/institutions/datawhale": {
    identity: "高校团队",
    direction: "工具",
    focus: ["机器人", "高校", "实训"],
    approach: ["连接教师、实验室与学生项目", "整理公开学习和开发资源", "组织课程、共读与实践交流"],
    background: "连接高校教师、实验室和学生项目的开放实践社群。",
    course: { title: "具身智能与机器人入门导览", summary: "认识本体、感知、控制和二次开发资源。", route: "/learning/courses/hung-yi-lee-ml" },
  },
  "/learning/institutions/geekbang": {
    identity: "教育机构",
    direction: "技术",
    focus: ["开源", "数据科学", "共学"],
    approach: ["整理公开学习资料", "围绕主题组织共读", "连接开源实践与交流"],
    background: "围绕AI基础、数据科学和开源实践组织学习内容。",
  },
  "/learning/institutions/icourse163": {
    identity: "高校团队",
    direction: "行业应用",
    focus: ["校园", "课程", "竞赛"],
    approach: ["围绕校园场景组织实践", "连接课程、竞赛和学生作品", "提供公开活动与交流机会"],
    background: "组织课程、竞赛、公开活动和学生作品交流。",
  },
  "/learning/institutions/xinpianchang": {
    identity: "教育机构",
    direction: "技能",
    focus: ["AI影像", "作者", "作品"],
    approach: ["从剧本和角色开始", "连接影像制作与作品复盘", "组织作者之间的学习交流"],
    background: "围绕剧本、角色、影像制作和作品复盘组织学习。",
  },
};

const profileFor = (entry: V2CatalogItem, institution: boolean) =>
  (institution ? INSTITUTION_PROFILES : INSTRUCTOR_PROFILES)[entry.route] ?? {
    identity: institution ? "教育机构" : "独立讲师",
    direction: entry.tags[0] ?? "行业应用",
    focus: entry.tags,
    approach: ["介绍专业方向和适合对象", "展示当前课程与公开内容", "提供清楚的继续了解方式"],
    background: entry.summary,
  };

export function LearningProviderListPage({ config, onNavigate }: ListProps) {
  const institution = config.route === "/learning/institutions";
  const [direction, setDirection] = useState("全部");
  const [identity, setIdentity] = useState("全部");
  const [notice, setNotice] = useState("");
  const items = config.items ?? [];
  const directions = ["全部", "技术", "行业", "技能", "工具", "行业应用"];
  const identities = institution ? ["全部", "高校团队", "教育机构", "实训基地"] : ["全部", "独立讲师", "高校团队讲师"];
  const visible = useMemo(() => items.filter((entry) => {
    const profile = profileFor(entry, institution);
    return (direction === "全部" || profile.direction === direction) && (identity === "全部" || profile.identity === identity);
  }), [direction, identity, institution, items]);

  return (
    <div className="mx-auto max-w-7xl pb-20">
      <header className="mb-8 grid gap-6 border-b border-white/8 pb-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"><div><p className="text-xs text-[#14D1A0]">AI 学习</p><h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100 md:text-5xl">{institution ? "机构" : "讲师"}</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400">{institution ? "查看高校团队、教育机构与学习社区的方向、课程和公开内容。" : "按专业方向和身份发现讲师，查看介绍、教学方式与课程。"}</p></div>{!institution && <button type="button" data-skip-product-interaction onClick={() => setNotice("讲师入驻申请暂未开放。开放后，这里会说明所需资料、授权范围和申请结果。")} className="min-h-11 rounded-2xl border border-[#14D1A0]/30 px-5 text-sm font-medium text-[#14D1A0] hover:bg-[#14D1A0]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">申请成为讲师</button>}</header>
      {notice && <div role="status" aria-live="polite" className="mb-6 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-sm leading-7 text-[#7DECCF]">{notice}</div>}
      <div className="mb-7 space-y-3"><div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"><span className="w-14 shrink-0 text-xs text-slate-500">方向</span>{directions.map((value) => <button key={value} type="button" aria-pressed={direction === value} onClick={() => setDirection(value)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${direction === value ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 text-slate-400 hover:border-white/15"}`}>{value}</button>)}</div><div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"><span className="w-14 shrink-0 text-xs text-slate-500">身份</span>{identities.map((value) => <button key={value} type="button" aria-pressed={identity === value} onClick={() => setIdentity(value)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${identity === value ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 text-slate-400 hover:border-white/15"}`}>{value}</button>)}</div></div>
      {visible.length ? <div className="grid gap-5 md:grid-cols-2">{visible.map((entry) => { const profile = profileFor(entry, institution); return <article key={entry.id} className="group overflow-hidden rounded-[28px] border border-white/8 bg-[#06101A]"><button type="button" data-skip-product-interaction onClick={() => onNavigate(entry.route)} aria-label={`打开${entry.title}`} className="relative block h-52 w-full overflow-hidden bg-[radial-gradient(circle_at_75%_20%,rgba(20,209,160,.22),transparent_34%),linear-gradient(145deg,#0A2630,#040A11)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#14D1A0]"><span className="absolute inset-0 flex items-center justify-center text-6xl font-semibold tracking-[-0.06em] text-white/85 transition duration-500 group-hover:scale-105">{institution ? <Building2 size={62} strokeWidth={1.2} aria-hidden="true" /> : entry.title.slice(0, 1)}</span><span className="absolute bottom-5 left-6 text-xs text-[#7DECCF]">{profile.identity} · {profile.direction}</span></button><div className="p-6"><div className="flex flex-wrap gap-2 text-xs"><span className="text-[#14D1A0]">{profile.identity}</span><span className="text-slate-600">·</span><span className="text-slate-400">{profile.direction}</span></div><h2 className="mt-3 text-2xl font-semibold text-slate-100">{entry.title}</h2><p className="mt-3 text-sm leading-7 text-slate-400">{entry.summary}</p><div className="mt-5 flex flex-wrap gap-2">{profile.focus.map((tag) => <span key={tag} className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500">{tag}</span>)}</div><button type="button" data-skip-product-interaction onClick={() => onNavigate(entry.route)} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">{institution ? "查看机构" : "查看讲师"}<ArrowRight size={14} aria-hidden="true" /></button></div></article>; })}</div> : <div className="rounded-[24px] border border-white/8 bg-white/[0.03] px-6 py-14 text-center text-sm text-slate-500">筛选结果下暂无内容。</div>}
    </div>
  );
}

function ProviderDetail({ config, onNavigate, institution }: DetailProps & { institution: boolean }) {
  const item = config.item!;
  const profile = profileFor(item, institution);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const listRoute = institution ? "/learning/institutions" : "/learning/instructors";
  return (
    <div className="mx-auto max-w-[1240px] pb-20">
      <button type="button" data-skip-product-interaction onClick={() => onNavigate(listRoute)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回{institution ? "机构" : "讲师"}</button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,.95fr)]"><div className="flex min-w-0 flex-col justify-between p-7 md:p-11 lg:min-h-[520px]"><div><div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-[#14D1A0]">AI 学习 · {institution ? "机构" : "讲师"}</span><span className="text-slate-700" aria-hidden="true">·</span><span className="text-slate-400">{profile.identity}</span></div><h1 className="mt-6 text-pretty text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">{item.title}</h1><p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 md:text-lg">{item.summary}</p><div className="mt-8 flex flex-wrap gap-2">{profile.focus.map((tag) => <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">{tag}</span>)}</div></div><dl className="mt-10 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">身份</dt><dd className="mt-2 text-sm text-slate-200">{profile.identity}</dd></div><div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">方向</dt><dd className="mt-2 text-sm text-slate-200">{profile.direction}</dd></div></dl></div><div className="relative flex min-h-[340px] items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_70%_25%,rgba(20,209,160,.26),transparent_33%),linear-gradient(150deg,#0A2630,#03080D)] lg:min-h-[520px]"><div className="absolute h-72 w-72 rounded-full border border-[#14D1A0]/15 bg-[#14D1A0]/5 blur-[1px]" /><div className="relative flex h-44 w-44 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-black/20 text-7xl font-semibold tracking-[-0.06em] text-white shadow-[0_0_80px_rgba(20,209,160,.14)]">{institution ? <Building2 size={74} strokeWidth={1.1} aria-hidden="true" /> : item.title.slice(0, 1)}</div><p className="absolute bottom-8 left-8 right-8 text-center text-sm text-[#7DECCF]">{profile.focus.join(" · ")}</p></div></header>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_350px]"><div className="min-w-0 p-6 md:p-10 lg:p-12"><section aria-labelledby="provider-approach" className="border-b border-white/8 pb-12"><div className="flex items-center gap-3 text-[#14D1A0]">{institution ? <Building2 size={19} aria-hidden="true" /> : <GraduationCap size={19} aria-hidden="true" />}<span className="text-xs">{institution ? "机构方向" : "教学方式"}</span></div><h2 id="provider-approach" className="mt-3 text-3xl font-semibold text-slate-100">{institution ? "主要做什么" : "怎样组织学习"}</h2><div className="mt-7 grid gap-4 md:grid-cols-3">{profile.approach.map((value) => <div key={value} className="rounded-[22px] border border-white/8 bg-white/[0.035] p-5"><CheckCircle2 size={18} aria-hidden="true" className="text-[#14D1A0]" /><p className="mt-4 text-sm leading-7 text-slate-200">{value}</p></div>)}</div></section><section aria-labelledby="provider-course" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><BookOpen size={19} aria-hidden="true" /><span className="text-xs">当前课程</span></div><h2 id="provider-course" className="mt-3 text-3xl font-semibold text-slate-100">查看课程</h2>{profile.course ? <button type="button" data-skip-product-interaction onClick={() => onNavigate(profile.course!.route)} className="mt-7 block w-full rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><span className="text-xl font-semibold text-slate-100">{profile.course.title}</span><span className="mt-3 block text-sm leading-7 text-slate-400">{profile.course.summary}</span><span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">查看课程详情<ArrowRight size={14} aria-hidden="true" /></span></button> : <div className="mt-7 rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-sm text-slate-400">暂无公开课程。</div>}</section><section aria-labelledby="provider-background" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Users size={19} aria-hidden="true" /><span className="text-xs">介绍</span></div><h2 id="provider-background" className="mt-3 text-3xl font-semibold text-slate-100">{institution ? "关于机构" : "背景与方向"}</h2><p className="mt-6 max-w-3xl text-sm leading-8 text-slate-300">{profile.background}</p></section><section aria-labelledby="provider-feedback" className="pt-12"><div className="flex items-center gap-3 text-[#14D1A0]"><BriefcaseBusiness size={19} aria-hidden="true" /><span className="text-xs">反馈</span></div><h2 id="provider-feedback" className="mt-3 text-3xl font-semibold text-slate-100">课程反馈</h2><div className="mt-7 rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-sm text-slate-400">暂无公开课程反馈。</div></section></div><aside className="border-t border-white/8 bg-[#040B12] p-6 lg:border-l lg:border-t-0 lg:p-7"><div className="lg:sticky lg:top-24"><p className="text-xs text-slate-500">{institution ? "机构" : "讲师"}</p><h2 className="mt-3 text-2xl font-semibold text-slate-100">{item.title}</h2><p className="mt-4 text-sm leading-7 text-slate-400">{item.summary}</p><button type="button" data-skip-product-interaction onClick={() => setNotice("合作咨询暂未开放。开放后，这里会说明联系范围、资料用途和提交结果。")} className="mt-7 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">查看合作方式</button><button type="button" data-skip-product-interaction aria-pressed={saved} onClick={() => { setSaved((value) => !value); setNotice(saved ? "已取消关注。" : `已关注${institution ? "机构" : "讲师"}，可从个人中心继续查看。`); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />{saved ? "已关注" : `关注${institution ? "机构" : "讲师"}`}</button>{notice && <div role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#7DECCF]">{notice}</div>}<button type="button" data-skip-product-interaction onClick={() => onNavigate(listRoute)} className="mt-7 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/8 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回{institution ? "机构" : "讲师"}</button></div></aside></div>
      </article>
    </div>
  );
}

export const LearningInstructorDetailPage = (props: DetailProps) => <ProviderDetail {...props} institution={false} />;
export const LearningInstitutionDetailPage = (props: DetailProps) => <ProviderDetail {...props} institution />;
