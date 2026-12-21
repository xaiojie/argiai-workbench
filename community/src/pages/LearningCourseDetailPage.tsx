import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, BookOpen, Building2, CheckCircle2, ExternalLink, MessageCircle, Sparkles, Users } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = { config: V2PageConfig; onNavigate: (path: string) => void };
type CourseProfile = {
  audience: string;
  prerequisite: string;
  format: string;
  duration: string;
  fee: string;
  outcomes: string[];
  syllabus: { title: string; detail: string }[];
  providerRoute?: string;
  providerDescription: string;
  coLearningRoute?: string;
  coLearningDescription?: string;
  participation: string;
};

const COURSE_PROFILES: Record<string, CourseProfile> = {
  "/learning/courses/d2l": {
    audience: "刚开始接触 AI 产品，希望从真实问题而不是功能清单出发的人",
    prerequisite: "准备一个真实用户问题；不要求编程基础",
    format: "外部课程内容 + 站内课程说明 + 可选共学",
    duration: "6 个主题 · 建议 4 周",
    fee: "报名费用待提供方确认",
    outcomes: ["写清一个真实用户问题和首个可见结果", "完成一条从入口到结果的产品链路", "制作一个可点击的小型原型并记录复盘"],
    syllabus: [
      { title: "找到值得解决的问题", detail: "从真实场景、现有做法和用户困扰开始。" },
      { title: "确定首个用户与结果", detail: "把目标写成用户能理解、能判断的结果。" },
      { title: "划清 AI 与人工责任", detail: "识别自动处理、人工确认和拒绝执行的位置。" },
      { title: "画出产品链路", detail: "连接入口、对象、动作、结果和返回。" },
      { title: "用原型验证", detail: "制作一个可点击样例并检查信息与行动。" },
      { title: "复盘并继续", detail: "记录有效判断、未解决问题和下一步。" },
    ],
    providerRoute: "/learning/instructors/limu",
    providerDescription: "林夏 · 独立讲师，关注真实场景、产品验证和团队协作。",
    coLearningRoute: "/learning/co-learning/pumpkin-book",
    coLearningDescription: "每周围绕一个真实案例讨论用户问题、能力边界和产品取舍。",
    participation: "课程报名入口尚未接入；查看本页不会创建报名、支付或学习记录。",
  },
  "/learning/courses/prompt-engineering": {
    audience: "想亲手完成第一个 Agent 的大学生、职场新人和产品实践者",
    prerequisite: "会使用浏览器和常见 AI 对话工具；不要求工程经验",
    format: "4 次直播说明 + 实践资料 + 可选共学与作品提交",
    duration: "4 次主题学习 · 每次约 90 分钟",
    fee: "费用与名额待提供方确认",
    outcomes: ["把一个任务拆成输入、工具、处理和结果", "完成一次带明确回执的工具调用", "做出一个可展示的 Agent 小作品与复盘记录"],
    syllabus: [
      { title: "选择真实任务", detail: "确认使用者、输入材料和完成标准。" },
      { title: "拆解 Agent 工作", detail: "区分理解、工具调用、人工确认和结果回执。" },
      { title: "完成第一次运行", detail: "验证正常结果、失败状态和退出方式。" },
      { title: "整理作品与复盘", detail: "记录过程、结果、问题和下一步；是否公开由学习者决定。" },
    ],
    providerDescription: "南方 AI 共学社 · 课程与共学内容提供方。",
    coLearningRoute: "/learning/co-learning/datawhale-llm",
    coLearningDescription: "围绕同一课程分享问题、进度与自愿公开的实践成果。",
    participation: "在线报名暂未开放。开放后，这里会显示报名条件、名额和提交结果。",
  },
  "/learning/courses/hung-yi-lee-ml": {
    audience: "希望了解具身智能、机器人本体与二次开发入口的学习者",
    prerequisite: "无需硬件基础；涉及实体设备时须遵守设备与场地安全要求",
    format: "公开资料导览 + 主题内容 + 可选共读",
    duration: "8 个主题 · 可按兴趣阅读",
    fee: "公开导览",
    outcomes: ["理解本体、感知、控制和开发资源的基本关系", "能判断一份机器人资料适用的设备和版本", "形成一份继续学习或实践的资料清单"],
    syllabus: [
      { title: "机器人系统概览", detail: "认识本体、传感器、计算单元与执行机构。" },
      { title: "感知与环境", detail: "了解视觉、深度、定位和常见数据形式。" },
      { title: "控制与安全", detail: "区分仿真、实体控制和必须人工确认的安全条件。" },
      { title: "开发资源", detail: "查看 SDK、ROS、示例项目与版本适配信息。" },
    ],
    providerRoute: "/learning/institutions/datawhale",
    providerDescription: "高校机器人联合社 · 连接教师、实验室和学生项目的开放实践社群。",
    coLearningRoute: "/learning/co-learning/robotics",
    coLearningDescription: "跟随公开资料共读机器人本体、感知、控制与开发资源。",
    participation: "本页为课程导览；外部资料和设备可用性以对应提供方说明为准。",
  },
};

const FALLBACK_PROFILE: CourseProfile = {
  audience: "希望围绕该主题系统学习并完成一次真实练习的人",
  prerequisite: "请先查看课程提供方说明和所需工具",
  format: "课程资料与练习说明",
  duration: "课时与周期以课程提供方为准",
  fee: "费用待提供方确认",
  outcomes: ["理解课程核心内容", "完成一次与主题对应的练习", "保留个人可回看的学习记录"],
  syllabus: [
    { title: "基础认识", detail: "理解主题、适用场景和所需准备。" },
    { title: "方法与示例", detail: "结合案例学习课程方法。" },
    { title: "实践与复盘", detail: "完成练习并整理结果和问题。" },
  ],
  providerDescription: "课程资料由页面所示提供方维护。",
  participation: "当前课程尚未绑定真实报名或外部学习入口；查看本页不会产生参与记录。",
};

export default function LearningCourseDetailPage({ config, onNavigate }: Props) {
  const course = config.item!;
  const profile = useMemo(() => COURSE_PROFILES[config.route] ?? { ...FALLBACK_PROFILE, audience: course.facts?.[0] ?? FALLBACK_PROFILE.audience }, [config.route, course.facts]);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <div className="mx-auto max-w-[1380px] pb-20">
      <button type="button" data-skip-product-interaction onClick={() => onNavigate("/learning/courses")} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回课程</button>

      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,.92fr)]">
          <div className="flex min-w-0 flex-col justify-between p-7 md:p-11 lg:min-h-[560px]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#14D1A0]"><span>AI 学习 · 课程</span><span aria-hidden="true" className="text-slate-700">·</span><span className="text-slate-400">{course.statusLabel}</span></div>
              <h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">{course.title}</h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 md:text-lg">{course.summary}</p>
              <div className="mt-8 flex flex-wrap gap-2">{course.tags.map((tag) => <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">{tag}</span>)}</div>
            </div>
            <dl className="mt-10 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">适合</dt><dd className="mt-2 text-sm leading-6 text-slate-200">{profile.audience}</dd></div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">学习方式</dt><dd className="mt-2 text-sm leading-6 text-slate-200">{profile.format}</dd></div>
            </dl>
          </div>
          <div className="relative min-h-[360px] overflow-hidden bg-[#02070C] lg:min-h-[560px]">
            <img src={course.cover} alt={`${course.title}课程封面`} width={1200} height={760} className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#02070C] via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 rounded-[24px] border border-white/12 bg-black/55 p-5 backdrop-blur-md"><p className="text-xs text-slate-400">课程提供方</p><p className="mt-2 text-lg font-semibold text-white">{course.provider}</p><p className="mt-2 text-xs leading-6 text-slate-300">{profile.providerDescription}</p></div>
          </div>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 p-6 md:p-10 lg:p-12">
            <section aria-labelledby="course-outcomes" className="border-b border-white/8 pb-12"><p className="text-xs text-[#14D1A0]">完成后可以带走</p><h2 id="course-outcomes" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">这门课帮助你做到什么</h2><div className="mt-7 grid gap-4 md:grid-cols-3">{profile.outcomes.map((outcome) => <div key={outcome} className="rounded-[22px] border border-white/8 bg-white/[0.035] p-5"><CheckCircle2 size={18} aria-hidden="true" className="text-[#14D1A0]" /><p className="mt-4 text-sm leading-7 text-slate-200">{outcome}</p></div>)}</div></section>

            <section aria-labelledby="course-syllabus" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><BookOpen size={19} aria-hidden="true" /><span className="text-xs">课程内容</span></div><h2 id="course-syllabus" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">按内容顺序了解课程</h2><ol className="mt-7 space-y-3">{profile.syllabus.map((chapter, index) => <li key={chapter.title} className="grid gap-3 rounded-[22px] border border-white/8 bg-white/[0.028] p-5 sm:grid-cols-[44px_minmax(0,1fr)]"><span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/8 text-xs font-medium text-[#14D1A0]">{String(index + 1).padStart(2, "0")}</span><div className="min-w-0"><h3 className="text-base font-semibold text-slate-100">{chapter.title}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{chapter.detail}</p></div></li>)}</ol></section>

            <section aria-labelledby="course-preparation" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Sparkles size={19} aria-hidden="true" /><span className="text-xs">开始前</span></div><h2 id="course-preparation" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">先确认是否适合你</h2><dl className="mt-7 grid gap-4 md:grid-cols-2"><div className="rounded-[22px] border border-white/8 bg-white/[0.028] p-5"><dt className="text-xs text-slate-500">需要准备</dt><dd className="mt-3 text-sm leading-7 text-slate-200">{profile.prerequisite}</dd></div><div className="rounded-[22px] border border-white/8 bg-white/[0.028] p-5"><dt className="text-xs text-slate-500">时间与语言</dt><dd className="mt-3 text-sm leading-7 text-slate-200">{profile.duration} · 中文</dd></div></dl></section>

            <section aria-labelledby="course-provider" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Building2 size={19} aria-hidden="true" /><span className="text-xs">讲师与机构</span></div><h2 id="course-provider" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">谁提供这门课</h2><div className="mt-7 rounded-[24px] border border-white/8 bg-white/[0.028] p-6"><p className="text-xl font-semibold text-slate-100">{course.provider}</p><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">{profile.providerDescription}</p>{profile.providerRoute && <button type="button" data-skip-product-interaction onClick={() => onNavigate(profile.providerRoute!)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200 hover:border-[#14D1A0]/30 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">查看提供方主页 <ArrowRight size={14} aria-hidden="true" /></button>}</div></section>

            {profile.coLearningRoute && <section aria-labelledby="course-co-learning" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Users size={19} aria-hidden="true" /><span className="text-xs">可选参与</span></div><h2 id="course-co-learning" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">课程共学</h2><p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">{profile.coLearningDescription}</p><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">共学、讨论和成果提交按课程安排开放；学习记录默认仅本人可见。</p><button type="button" data-skip-product-interaction onClick={() => onNavigate(profile.coLearningRoute!)} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#14D1A0]/30 px-4 text-sm font-medium text-[#14D1A0] hover:bg-[#14D1A0]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">查看课程共学 <ArrowRight size={14} aria-hidden="true" /></button></section>}

            <section aria-labelledby="course-feedback" className="pt-12"><div className="flex items-center gap-3 text-[#14D1A0]"><MessageCircle size={19} aria-hidden="true" /><span className="text-xs">评价与反馈</span></div><h2 id="course-feedback" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">课程评价</h2><div className="mt-7 rounded-[24px] border border-white/8 bg-white/[0.028] p-6"><p className="text-sm leading-7 text-slate-300">暂无课程评价。</p></div></section>
          </div>

          <aside className="border-t border-white/8 bg-[#040B12] p-6 lg:border-l lg:border-t-0 lg:p-7"><div className="lg:sticky lg:top-24"><p className="text-xs text-slate-500">当前参与方式</p><h2 className="mt-3 text-2xl font-semibold text-slate-100">{course.statusLabel}</h2><dl className="mt-6 space-y-4 text-sm"><div><dt className="text-xs text-slate-500">费用</dt><dd className="mt-1 text-slate-200">{profile.fee}</dd></div><div><dt className="text-xs text-slate-500">学习方式</dt><dd className="mt-1 leading-6 text-slate-200">{profile.format}</dd></div><div><dt className="text-xs text-slate-500">提供方</dt><dd className="mt-1 text-slate-200">{course.provider}</dd></div></dl><button type="button" data-skip-product-interaction onClick={() => setNotice(profile.participation)} className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">查看报名方式 <ExternalLink size={15} aria-hidden="true" /></button><button type="button" data-skip-product-interaction aria-pressed={saved} onClick={() => { setSaved((value) => !value); setNotice(saved ? "已取消收藏。" : "已加入个人收藏，可从个人中心继续查看。"); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />{saved ? "已收藏" : "收藏课程"}</button>{notice && <div role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#7DECCF]">{notice}</div>}<p className="mt-7 border-t border-white/8 pt-6 text-xs leading-6 text-slate-500">课程价格、名额和外部报名结果以课程提供方页面为准。</p><button type="button" data-skip-product-interaction onClick={() => onNavigate("/learning/courses")} className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/8 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回课程</button></div></aside>
        </div>
      </article>
    </div>
  );
}
