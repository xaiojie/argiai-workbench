import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, CircleDot, Layers3, Map, Rows3, Route, Sparkles } from "lucide-react";

// PROTOTYPE — answers: which visual review surface helps us clarify one Argi page at a time?
// Development route: /apps/argiai/prototype/module-review?variant=map|journey|queue

type ModuleId = "home" | "learning" | "capabilities" | "creation" | "hardware" | "community" | "profile";
type VariantId = "map" | "journey" | "queue";

type ReviewPage = {
  id: string;
  title: string;
  role: "主功能" | "辅助功能";
  purpose: string;
  mainAction: string;
  question: string;
  status: "已具备页面" | "需要梳理" | "需要真实功能";
  functions?: string[];
};

type ReviewModule = { id: ModuleId; title: string; purpose: string; pages: ReviewPage[] };

const MODULES: ReviewModule[] = [
  { id: "home", title: "首页", purpose: "让第一次到访的人理解平台，并进入一件想做的事。", pages: [
    { id: "home-main", title: "首页", role: "主功能", purpose: "识别身份与当下目标，进入学习、创作、能力、硬件或社区。", mainAction: "选择一条开始路径", question: "首页应该优先帮助新用户找到方向，还是优先展示平台内容？", status: "已具备页面" },
  ] },
  { id: "learning", title: "AI学习", purpose: "把资料变成可以完成、保存和回看的学习任务。", pages: [
    { id: "learning-start", title: "从一件事开始", role: "主功能", purpose: "让用户直接选择或写下今天要推进的一件事，而不是先做测评。", mainAction: "进入一项具体任务", question: "首页给用户的四到六件事，应按工作场景、最终成果，还是当前热门问题来组织？", status: "已具备页面", functions: ["用一句话写下要处理的工作、创作或项目问题", "提供少量可立即开始的任务卡，不要求选择水平", "每张卡直接说明预计投入、需要准备什么和完成后得到什么", "游客直接浏览任务；用户决定保存时再登录"] },
    { id: "learning-path", title: "我的学习脉络", role: "辅助功能", purpose: "基于用户做过的任务，帮助他回看已经获得的能力和下一步。", mainAction: "查看下一项建议", question: "学习脉络是完全自动生成，还是允许用户自行调整自己的长期方向？", status: "需要梳理", functions: ["根据完成任务形成个人能力脉络", "展示已经做过的任务、成果与相邻建议", "允许跳过、调整或隐藏不需要的建议", "不作为首次进入的必经步骤"] },
    { id: "learning-task", title: "学习任务", role: "主功能", purpose: "用户在这里真正完成一件学习工作，并交付可回看的结果。", mainAction: "开始、保存或完成任务", question: "一个学习任务的完成标准，应以看完资料为准，还是以交付一份可验证成果为准？", status: "需要真实功能", functions: ["说明本次目标、适合对象和完成标准", "列出需要准备的资料、工具与步骤", "保存过程输入、链接、文件或说明", "完成后生成个人学习记录与下一步建议"] },
    { id: "learning-library", title: "课程与资料", role: "辅助功能", purpose: "为任务提供视频、图文、案例、工具和参考资料。", mainAction: "学习或保存资料", question: "课程与资料页应独立成为内容中心，还是始终围绕某个学习任务出现？", status: "需要梳理", functions: ["按学习目标、难度和内容形态查找资料", "展示资料来源、更新日期、适合人群和使用边界", "把资料保存到个人学习记录", "从资料进入对应学习任务"] },
    { id: "learning-practice", title: "实训与挑战", role: "辅助功能", purpose: "为需要监督、协作或集中练习的用户提供活动型学习入口。", mainAction: "查看安排或提交参与意向", question: "实训、活动和挑战在前期是否需要独立入口，还是只在学习任务完成后作为下一步推荐？", status: "需要梳理", functions: ["展示时间、适合对象、任务安排和成果要求", "提供回放、资料和成果案例", "保存参与意向或提醒，不伪造报名成功", "活动结束后回到个人学习记录"] },
    { id: "learning-progress", title: "我的学习", role: "主功能", purpose: "让用户回到未完成任务、查看成果并确定下一步。", mainAction: "继续一项任务", question: "“我的学习”首页最应该突出未完成任务、已完成成果，还是长期能力成长？", status: "需要真实功能", functions: ["显示正在进行、待继续和已完成的任务", "回看笔记、文件、链接和交付成果", "展示当前阶段与下一项建议", "支持删除、归档或重新开始个人记录"] },
    { id: "learning-showcase", title: "学习成果", role: "辅助功能", purpose: "展示用户选择公开的学习作品和实践案例。", mainAction: "查看案例或申请展示", question: "学习成果应放在学习板块内，还是统一进入内容创作与个人中心，只在这里作为关联展示？", status: "需要梳理", functions: ["展示任务成果、实践案例与作者说明", "标明来源、公开范围与授权状态", "从成果返回对应学习任务", "仅在真实作者和审核规则到位后开放公开展示"] },
  ] },
  { id: "capabilities", title: "AI能力", purpose: "让用户理解能力边界，并把能力连接到具体任务。", pages: [
    { id: "capability-catalog", title: "能力与工具目录", role: "主功能", purpose: "按任务和场景找到合适的工具、工作流或服务。", mainAction: "查看使用方式", question: "这里应先按用户要完成的事分类，还是按模型、工具、Agent等技术类型分类？", status: "已具备页面" },
    { id: "capability-detail", title: "能力详情", role: "辅助功能", purpose: "说明适用场景、准备事项、使用边界和下一步。", mainAction: "进入任务或外部服务", question: "用户看完能力详情后，平台要承接到任务，还是只做可信的使用说明？", status: "需要梳理" },
  ] },
  { id: "creation", title: "内容创作", purpose: "从发现作品到私有项目、发布申请和带出处的分享。", pages: [
    { id: "creation-discover", title: "发现作品", role: "主功能", purpose: "按作品类型、专题和作者寻找灵感。", mainAction: "打开作品详情", question: "发现作品时，分类应以作品形式、主题，还是创作目的为第一层？", status: "已具备页面" },
    { id: "creation-project", title: "开始创作与我的项目", role: "主功能", purpose: "用模板建立并持续推进一个私有项目。", mainAction: "新建或继续项目", question: "新建项目第一步应选择作品类型，还是先描述想完成的内容？", status: "已具备页面" },
    { id: "creation-work", title: "作品详情", role: "辅助功能", purpose: "让读者看作品、作者、来源、授权和可做的下一步。", mainAction: "收藏、分享或申请共创", question: "作品页的唯一主行动应该是分享、关注作者，还是申请共创？", status: "需要梳理" },
    { id: "creation-publish", title: "发布与合作", role: "辅助功能", purpose: "提交作品发布、授权范围和合作意向。", mainAction: "提交发布申请", question: "发布申请与合作申请需要分成两个页面，还是一份表单按选择展开？", status: "需要真实功能" },
  ] },
  { id: "hardware", title: "AI硬件", purpose: "让用户从产品、参数、资料和案例中做选择，再提交明确需求。", pages: [
    { id: "hardware-catalog", title: "硬件目录", role: "主功能", purpose: "按硬件类型和应用场景发现产品。", mainAction: "查看产品", question: "硬件首页优先让用户按设备类型找，还是按教育、研究、行业场景找？", status: "已具备页面" },
    { id: "hardware-product", title: "产品详情", role: "主功能", purpose: "提供产品参数、官方资料、视频、案例和适用边界。", mainAction: "获取资料或咨询", question: "产品详情先帮助用户自行判断，还是先引导咨询？", status: "已具备页面" },
    { id: "hardware-consult", title: "咨询与合作", role: "辅助功能", purpose: "收集明确需求并形成可跟进的记录。", mainAction: "提交咨询", question: "咨询预约、获取资料、合作入驻三类需求应如何分流，才不会打扰只想看产品的人？", status: "需要真实功能" },
  ] },
  { id: "community", title: "Argi AI社区", purpose: "让用户获得可靠内容、活动与合作机会，而不是进入空洞的列表。", pages: [
    { id: "community-daily", title: "AI日报", role: "主功能", purpose: "浏览每日精选内容并进入来源或相关主题。", mainAction: "阅读、收藏或分享", question: "日报详情的核心价值是快速扫读，还是沉淀为可以继续行动的主题入口？", status: "需要梳理" },
    { id: "community-video", title: "活动与视频", role: "主功能", purpose: "看直播、回放、活动资料与成果。", mainAction: "观看或保存资料", question: "活动页应先展示回放内容，还是先展示参与者需要知道的时间、资料和成果？", status: "需要梳理" },
    { id: "community-knowledge", title: "知识资料", role: "辅助功能", purpose: "阅读实践文档、方法和工具资料。", mainAction: "阅读、保存或进入来源", question: "资料页如何让用户真正获得内容，而不是只看到一个下载或外链？", status: "需要梳理" },
    { id: "community-project", title: "项目与机会", role: "辅助功能", purpose: "了解项目背景、需求和参与方式。", mainAction: "保存或申请参与", question: "项目页在没有真实撮合前，用户提交后应该得到怎样明确、诚实的反馈？", status: "需要梳理" },
    { id: "community-network", title: "组织与圈子", role: "辅助功能", purpose: "找到主题组织、活动和可参与的话题。", mainAction: "关注或申请加入", question: "组织和圈子分别解决什么问题，是否需要在前期同时开放？", status: "需要真实功能" },
  ] },
  { id: "profile", title: "个人中心", purpose: "管理个人资料、作品、学习、资产、收藏和 Argi 助理。", pages: [
    { id: "profile-overview", title: "个人概览", role: "主功能", purpose: "回看正在进行的学习、项目、收藏和待办。", mainAction: "继续一件事", question: "个人中心打开后，应该首先展示用户的下一步，还是完整的个人资料与资产？", status: "已具备页面" },
    { id: "profile-assets", title: "资料与收藏", role: "辅助功能", purpose: "整理用户拥有、上传或保存的内容。", mainAction: "查看、分类或继续使用", question: "作品、上传资料、收藏和硬件清单应该统一成资产库，还是分别管理？", status: "需要真实功能" },
    { id: "profile-argi", title: "Argi 助理", role: "辅助功能", purpose: "保存用户确认过的偏好、任务清单与助理配置。", mainAction: "查看并继续任务", question: "Argi 的设置应独立为平台板块，还是作为个人空间中的长期工作分身？", status: "需要真实功能" },
  ] },
];

const VARIANTS: Array<{ id: VariantId; label: string; icon: React.ReactNode }> = [
  { id: "map", label: "模块地图", icon: <Map size={14} /> },
  { id: "journey", label: "用户路径", icon: <Route size={14} /> },
  { id: "queue", label: "页面清单", icon: <Rows3 size={14} /> },
];

const STATUS_STYLE: Record<ReviewPage["status"], string> = {
  "已具备页面": "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  "需要梳理": "border-amber-400/25 bg-amber-400/10 text-amber-200",
  "需要真实功能": "border-sky-400/25 bg-sky-400/10 text-sky-200",
};

function PageInspector({ page, module }: { page: ReviewPage; module: ReviewModule }) {
  return <aside className="rounded-[26px] border border-[#14D1A0]/20 bg-[#071611]/65 p-5 shadow-[0_22px_70px_rgba(0,0,0,0.24)]">
    <p className="text-[10px] uppercase tracking-[0.22em] text-[#14D1A0]">本轮只确认一个问题</p>
    <h2 className="mt-3 text-xl font-semibold text-slate-50">{page.title}</h2>
    <p className="mt-1 text-xs text-slate-500">{module.title} · {page.role}</p>
    <div className="mt-5 rounded-2xl border border-white/8 bg-black/20 p-4">
      <p className="text-xs leading-6 text-slate-300">{page.question}</p>
    </div>
    <dl className="mt-5 space-y-3 text-xs">
      <div><dt className="text-slate-600">用户得到什么</dt><dd className="mt-1 leading-5 text-slate-300">{page.purpose}</dd></div>
      <div><dt className="text-slate-600">页面主行动</dt><dd className="mt-1 text-[#14D1A0]">{page.mainAction}</dd></div>
    </dl>
    <div className="mt-5 border-t border-white/8 pt-4"><p className="text-[10px] tracking-[0.14em] text-slate-600">本页包含的功能</p><ul className="mt-3 space-y-2">{(page.functions ?? [page.mainAction]).map((item) => <li key={item} className="flex gap-2 text-xs leading-5 text-slate-400"><Sparkles size={12} className="mt-1 shrink-0 text-[#14D1A0]/75" />{item}</li>)}</ul></div>
    <p className={`mt-5 inline-flex rounded-full border px-2.5 py-1 text-[10px] ${STATUS_STYLE[page.status]}`}>{page.status}</p>
  </aside>;
}

function ModulePicker({ modules, active, onSelect }: { modules: ReviewModule[]; active: ModuleId; onSelect: (id: ModuleId) => void }) {
  return <div className="flex flex-wrap gap-2">{modules.map((module) => <button key={module.id} onClick={() => onSelect(module.id)} className={`rounded-xl border px-3 py-2 text-xs transition ${active === module.id ? "border-[#14D1A0]/45 bg-[#14D1A0]/12 text-[#14D1A0]" : "border-white/8 bg-white/[0.025] text-slate-500 hover:text-slate-200"}`}>{module.title}</button>)}</div>;
}

function LearningStartPreview() {
  const tasks = [
    ["让 AI 帮我处理一项重复工作", "整理一份邮件、表格、方案或资料", "20 分钟"],
    ["把一个想法变成内容草稿", "完成选题、提纲、脚本或分镜初稿", "30 分钟"],
    ["做一个能回答问题的资料助手", "用已有资料完成一个问答方案", "45 分钟"],
    ["判断一套 AI 硬件是否适合我", "完成需求、参数与场景对照", "25 分钟"],
  ];
  return <section className="mb-5 overflow-hidden rounded-[28px] border border-[#14D1A0]/22 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,0.14),transparent_38%),#071017] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] tracking-[0.16em] text-[#14D1A0]">页面框架建议</p><h3 className="mt-2 text-xl font-semibold text-white">今天想推进哪一件事？</h3><p className="mt-1 text-xs leading-5 text-slate-500">不测评、不分级，先从一个真实问题开始。</p></div><span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-slate-400">游客可直接开始</span></div><div className="mt-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-slate-500"><Sparkles size={16} className="text-[#14D1A0]" /><span>例如：我想用 AI 把客户访谈整理成一份方案</span></div><div className="mt-3 grid gap-2 md:grid-cols-2">{tasks.map(([title, output, time]) => <div key={title} className="rounded-2xl border border-white/8 bg-black/15 p-4"><div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-slate-100">{title}</p><span className="shrink-0 text-[10px] text-[#14D1A0]">{time}</span></div><p className="mt-2 text-xs leading-5 text-slate-500">完成后：{output}</p><p className="mt-3 text-xs text-slate-300">查看任务说明 <span className="text-[#14D1A0]">→</span></p></div>)}</div><p className="mt-4 text-[11px] leading-5 text-slate-600">任务完成后，系统才把过程、成果和下一项建议整理进“我的学习”；学习路径不是入口，而是用户自己的回看结果。</p></section>;
}

function MapVariant({ module, selectedId, onSelect }: { module: ReviewModule; selectedId: string; onSelect: (id: string) => void }) {
  return <div className="grid gap-4 lg:grid-cols-2">{(["主功能", "辅助功能"] as const).map((role) => <section key={role} className="rounded-[24px] border border-white/8 bg-white/[0.025] p-4"><p className="text-[10px] tracking-[0.16em] text-slate-600">{role}</p><div className="mt-3 space-y-2">{module.pages.filter((page) => page.role === role).map((page) => <button key={page.id} onClick={() => onSelect(page.id)} className={`w-full rounded-2xl border p-4 text-left transition ${selectedId === page.id ? "border-[#14D1A0]/45 bg-[#14D1A0]/10" : "border-white/7 bg-black/10 hover:border-white/18"}`}><div className="flex items-center justify-between gap-3"><span className="font-medium text-slate-100">{page.title}</span><ChevronRight size={16} className="text-slate-600" /></div><p className="mt-2 text-xs leading-5 text-slate-500">{page.purpose}</p></button>)}</div></section>)}</div>;
}

function JourneyVariant({ module, selectedId, onSelect }: { module: ReviewModule; selectedId: string; onSelect: (id: string) => void }) {
  return <div className="rounded-[26px] border border-white/8 bg-white/[0.025] p-5"><p className="text-sm leading-6 text-slate-400">{module.purpose}</p><div className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{module.pages.map((page, index) => <button key={page.id} onClick={() => onSelect(page.id)} className={`relative rounded-[22px] border p-4 text-left transition ${selectedId === page.id ? "border-[#14D1A0]/50 bg-[#14D1A0]/10" : "border-white/8 bg-black/15 hover:border-white/20"}`}><span className="absolute -top-3 left-4 flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-[#0b1218] text-[10px] text-slate-400">{index + 1}</span><p className="mt-2 font-medium text-slate-100">{page.title}</p><p className="mt-2 text-xs leading-5 text-slate-500">{page.mainAction}</p></button>)}</div><p className="mt-6 text-xs text-slate-600">选择一个节点后，右侧只讨论该页面的一个决策问题。</p></div>;
}

function QueueVariant({ module, selectedId, onSelect }: { module: ReviewModule; selectedId: string; onSelect: (id: string) => void }) {
  return <div className="overflow-hidden rounded-[26px] border border-white/8 bg-white/[0.025]"><div className="grid grid-cols-[1.3fr_1fr_auto] gap-3 border-b border-white/8 px-4 py-3 text-[10px] text-slate-600"><span>页面</span><span>本轮主行动</span><span>状态</span></div>{module.pages.map((page) => <button key={page.id} onClick={() => onSelect(page.id)} className={`grid w-full grid-cols-[1.3fr_1fr_auto] gap-3 border-b border-white/5 px-4 py-4 text-left last:border-0 ${selectedId === page.id ? "bg-[#14D1A0]/9" : "hover:bg-white/[0.035]"}`}><span><strong className="block text-sm font-medium text-slate-100">{page.title}</strong><em className="mt-1 block not-italic text-[11px] text-slate-600">{page.role}</em></span><span className="text-xs leading-5 text-slate-400">{page.mainAction}</span><span className={`h-fit rounded-full border px-2 py-1 text-[9px] ${STATUS_STYLE[page.status]}`}>{page.status}</span></button>)}</div>;
}

export default function ModuleReviewPrototype() {
  const params = new URLSearchParams(window.location.search);
  const initialVariant = (params.get("variant") as VariantId) || "map";
  const [variant, setVariant] = useState<VariantId>(VARIANTS.some((item) => item.id === initialVariant) ? initialVariant : "map");
  const [moduleId, setModuleId] = useState<ModuleId>("learning");
  const module = useMemo(() => MODULES.find((item) => item.id === moduleId) ?? MODULES[0], [moduleId]);
  const [selectedId, setSelectedId] = useState("learning-start");
  const page = module.pages.find((item) => item.id === selectedId) ?? module.pages[0];

  const switchVariant = (next: VariantId) => { const url = new URL(window.location.href); url.searchParams.set("variant", next); window.history.pushState({}, "", url); setVariant(next); };
  const selectModule = (id: ModuleId) => { const next = MODULES.find((item) => item.id === id) ?? MODULES[0]; setModuleId(id); setSelectedId(next.pages[0].id); };

  useEffect(() => { const onKey = (event: KeyboardEvent) => { const target = event.target as HTMLElement | null; if (target?.matches("input, textarea, [contenteditable=true]")) return; if (event.key === "ArrowLeft" || event.key === "ArrowRight") { const index = VARIANTS.findIndex((item) => item.id === variant); const step = event.key === "ArrowLeft" ? -1 : 1; switchVariant(VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length].id); } }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [variant]);

  const content = variant === "map" ? <><>{moduleId === "learning" && page.id === "learning-start" ? <LearningStartPreview /> : null}</><MapVariant module={module} selectedId={page.id} onSelect={setSelectedId} /></> : variant === "journey" ? <JourneyVariant module={module} selectedId={page.id} onSelect={setSelectedId} /> : <QueueVariant module={module} selectedId={page.id} onSelect={setSelectedId} />;
  const variantIndex = VARIANTS.findIndex((item) => item.id === variant);

  return <div className="pb-28"><header className="rounded-[30px] border border-white/8 bg-[radial-gradient(circle_at_top_left,rgba(20,209,160,0.15),transparent_36%),#071017] px-6 py-7"><div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#14D1A0]"><Layers3 size={14} /> 评审原型 · 不进入正式产品</div><h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-slate-50">逐页把平台做清楚</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">先选一个板块，再选一个页面。右侧只保留当前需要我们确认的一个问题；确定后才进入内容、交互与功能实现。</p><div className="mt-6"><ModulePicker modules={MODULES} active={moduleId} onSelect={selectModule} /></div></header><div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]"><section><div className="mb-4 flex items-center gap-3"><CircleDot size={16} className="text-[#14D1A0]" /><div><h2 className="text-lg font-medium text-slate-100">{module.title}</h2><p className="mt-1 text-xs text-slate-500">{module.purpose}</p></div></div>{content}</section><PageInspector page={page} module={module} /></div><div className="fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#0b1118]/95 p-1.5 shadow-2xl backdrop-blur"><button aria-label="上一个布局" onClick={() => switchVariant(VARIANTS[(variantIndex - 1 + VARIANTS.length) % VARIANTS.length].id)} className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white"><ArrowLeft size={15} /></button>{VARIANTS.map((item) => <button key={item.id} onClick={() => switchVariant(item.id)} className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs transition ${variant === item.id ? "bg-[#14D1A0] text-[#020605]" : "text-slate-400 hover:bg-white/8 hover:text-white"}`}>{item.icon}{item.label}</button>)}<button aria-label="下一个布局" onClick={() => switchVariant(VARIANTS[(variantIndex + 1) % VARIANTS.length].id)} className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white"><ArrowRight size={15} /></button></div></div>;
}
