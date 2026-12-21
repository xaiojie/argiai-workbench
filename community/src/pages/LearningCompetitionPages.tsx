import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Flag,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";

type Navigate = (path: string) => void;
type PageProps = { config: V2PageConfig; onNavigate: Navigate };

type CompetitionProfile = {
  type: string;
  organizer: string;
  organizerRoute?: string;
  audience: string;
  status: string;
  deadline: string;
  sourceLabel: string;
  sourceNote: string;
  fee: string;
  tracks: { name: string; brief: string; deliverable: string }[];
  timeline: { label: string; time: string; note: string }[];
  rules: string[];
  awards: string[];
  resources: string[];
  signupNotice: string;
  relatedEvent?: { title: string; relation: string; route: string };
};

const COMPETITION_PROFILES: Record<string, CompetitionProfile> = {
  "/learning/competitions/campus-ai": {
    type: "高校创新赛",
    organizer: "校园AI实践中心",
    organizerRoute: "/learning/institutions/icourse163",
    audience: "希望围绕校园真实问题完成AI应用方案与可演示原型的学生团队",
    status: "报名方式待主办方公布",
    deadline: "报名截止时间待主办方公布",
    sourceLabel: "平台收录",
    sourceNote: "根据公开赛事方向整理；主办方、时间与官方入口公布后同步更新。",
    fee: "参赛费用待主办方公布",
    tracks: [
      { name: "校园学习", brief: "围绕课程、资料与学习协作提出AI应用方案。", deliverable: "问题说明、方案与可演示原型" },
      { name: "校园服务", brief: "改善校园信息、活动或公共服务体验。", deliverable: "用户场景、流程与演示材料" },
      { name: "校园创作", brief: "用AI支持影像、内容或互动表达。", deliverable: "作品、创作说明与权利声明" },
    ],
    timeline: [
      { label: "报名", time: "时间待公布", note: "通过主办方官方入口提交队伍与赛道信息。" },
      { label: "作品提交", time: "时间待公布", note: "按赛道要求提交方案、原型和说明材料。" },
      { label: "评审", time: "时间待公布", note: "评审方式与入围通知以主办方规则为准。" },
      { label: "展示与结果", time: "时间待公布", note: "入围展示和最终结果由主办方发布。" },
    ],
    rules: [
      "参赛对象、组队人数和资格以主办方最终规则为准。",
      "作品须说明使用的资料、模型和工具，并处理好数据与内容权利。",
      "平台只聚合信息和个人参赛记录，不代替主办方受理报名或确认结果。",
    ],
    awards: ["奖项与数量待主办方公布", "展示或合作机会以赛事正式通知为准"],
    resources: ["校园AI应用选题清单", "原型演示准备要点", "公开课程与工具参考"],
    signupNotice: "尚未绑定经核验的官方报名入口。入口公布后将直接指向主办方页面；Argi 不代替主办方受理报名。",
    relatedEvent: {
      title: "AI校园实践夜：作品、课程与机会",
      relation: "相关展示与交流活动；参加活动不等于完成竞赛报名。",
      route: "/community/events/campus-night",
    },
  },
  "/learning/competitions/v1-1": {
    type: "AIGC创作赛",
    organizer: "赛事主办方待确认",
    audience: "希望用AI完成影像、图文或互动作品的学生与作者",
    status: "本期信息待更新",
    deadline: "本期报名时间待主办方更新",
    sourceLabel: "平台收录",
    sourceNote: "主办方、规则和官方入口尚待逐项核对。",
    fee: "费用待主办方公布",
    tracks: [{ name: "AI内容创作", brief: "围绕公开主题完成原创作品。", deliverable: "作品、创作说明与素材权利声明" }],
    timeline: [
      { label: "报名", time: "待更新", note: "以主办方官方页面为准。" },
      { label: "提交", time: "待更新", note: "按正式规则提交作品与说明。" },
      { label: "评审与展示", time: "待更新", note: "结果由主办方发布。" },
    ],
    rules: ["参赛主题与作品格式以正式赛制为准。", "使用第三方素材时须具备相应权利。"],
    awards: ["精选展示与合作资源待正式规则确认"],
    resources: ["创作选题方法", "作品说明模板", "公开工具参考"],
    signupNotice: "本期官方报名入口尚未绑定。请等待主办方信息更新。",
  },
  "/learning/competitions/v1-2": {
    type: "智能体开发赛",
    organizer: "赛事主办方待确认",
    audience: "希望围绕真实任务完成Agent方案与可运行演示的开发者和产品人员",
    status: "本期信息待更新",
    deadline: "本期报名时间待主办方更新",
    sourceLabel: "平台收录",
    sourceNote: "主办方、规则和官方入口尚待逐项核对。",
    fee: "费用待主办方公布",
    tracks: [{ name: "Agent应用", brief: "围绕一个真实任务设计理解、工具和人工确认。", deliverable: "需求说明、演示原型与安全边界" }],
    timeline: [
      { label: "报名", time: "待更新", note: "以主办方官方页面为准。" },
      { label: "开发", time: "待更新", note: "按赛题完成方案和演示。" },
      { label: "路演与结果", time: "待更新", note: "入围与获奖由主办方确认。" },
    ],
    rules: ["演示须说明所用模型、工具和数据。", "高影响动作需保留人工确认。"],
    awards: ["奖金与合作资源待正式规则确认"],
    resources: ["Agent任务拆解清单", "工具调用与回执检查", "演示准备要点"],
    signupNotice: "本期官方报名入口尚未绑定。请等待主办方信息更新。",
  },
  "/learning/competitions/v1-3": {
    type: "智能硬件实践赛",
    organizer: "赛事主办方待确认",
    audience: "希望完成机器人或AI硬件任务演示的学生、创客与工程师",
    status: "本期信息待更新",
    deadline: "本期报名时间待主办方更新",
    sourceLabel: "平台收录",
    sourceNote: "主办方、规则和官方入口尚待逐项核对。",
    fee: "费用待主办方公布",
    tracks: [{ name: "机器人与AI", brief: "围绕感知、控制或任务协作完成实践。", deliverable: "设备说明、任务演示与安全记录" }],
    timeline: [
      { label: "报名", time: "待更新", note: "以主办方官方页面为准。" },
      { label: "准备与测试", time: "待更新", note: "确认设备、场地和安全条件。" },
      { label: "展示与结果", time: "待更新", note: "结果由主办方发布。" },
    ],
    rules: ["参赛设备和软件版本须在作品说明中列明。", "现场操作须遵守场地和设备安全要求。"],
    awards: ["设备资源与展示机会待正式规则确认"],
    resources: ["设备与场地安全清单", "机器人任务演示要点", "公开开发资料"],
    signupNotice: "本期官方报名入口尚未绑定。请等待主办方信息更新。",
  },
};

const profileFor = (item: V2CatalogItem) => COMPETITION_PROFILES[item.route];

const FilterRow = ({ label, values, value, onChange }: { label: string; values: string[]; value: string; onChange: (value: string) => void }) => (
  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
    <span className="w-16 shrink-0 text-xs text-slate-500">{label}</span>
    {values.map((option) => (
      <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)} className={`min-h-9 shrink-0 rounded-full border px-3 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${value === option ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 text-slate-400 hover:border-white/15"}`}>
        {option}
      </button>
    ))}
  </div>
);

export function LearningCompetitionListPage({ config, onNavigate }: PageProps) {
  const [type, setType] = useState("全部");
  const [organizer, setOrganizer] = useState("全部");
  const [status, setStatus] = useState("全部");
  const [sort, setSort] = useState("最新");
  const items = config.items ?? [];
  const visible = useMemo(() => items.filter((entry) => {
    const profile = profileFor(entry);
    return profile && (type === "全部" || profile.type === type) && (organizer === "全部" || (organizer === "已明确主办方" ? profile.organizerRoute : !profile.organizerRoute)) && (status === "全部" || (status === "信息待更新" ? profile.status.includes("待更新") : profile.status.includes("待主办方")));
  }), [items, organizer, status, type]);

  return (
    <div className="mx-auto max-w-7xl pb-20">
      <header className="mb-8 border-b border-white/8 pb-8">
        <p className="text-xs text-[#14D1A0]">AI 学习</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100 md:text-5xl">竞赛</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">聚合AI赛事的赛道、规则、日程、奖项和官方报名方式，也可由你主动保存一条私有参赛记录。</p>
      </header>
      <div className="mb-8 space-y-3 rounded-[24px] border border-white/8 bg-white/[0.025] p-4 md:p-5">
        <FilterRow label="赛事类型" values={["全部", "高校创新赛", "AIGC创作赛", "智能体开发赛", "智能硬件实践赛"]} value={type} onChange={setType} />
        <FilterRow label="主办方" values={["全部", "已明确主办方", "主办方待确认"]} value={organizer} onChange={setOrganizer} />
        <FilterRow label="报名状态" values={["全部", "报名方式待公布", "信息待更新"]} value={status} onChange={setStatus} />
        <FilterRow label="排序" values={["最新", "截止时间", "热度"]} value={sort} onChange={setSort} />
      </div>
      <p className="mb-4 text-xs leading-6 text-slate-500" aria-live="polite">
        共 {visible.length} 场竞赛 · 当前排序：{sort}{sort !== "最新" ? "；缺少可比较时间或热度的赛事保持原顺序。" : ""}
      </p>
      {visible.length ? <div className="grid gap-5 md:grid-cols-2">{visible.map((entry) => {
        const profile = profileFor(entry)!;
        return <article key={entry.id} className="group overflow-hidden rounded-[28px] border border-white/8 bg-[#06101A]">
          <button type="button" data-skip-product-interaction onClick={() => onNavigate(entry.route)} aria-label={`打开${entry.title}`} className="relative block h-60 w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#14D1A0]">
            <img src={entry.cover} alt="" width={900} height={540} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
            <span className="absolute inset-0 bg-gradient-to-t from-[#02070C] via-black/20 to-transparent" />
            <span className="absolute bottom-5 left-6 right-6 flex flex-wrap gap-2 text-xs text-white/80"><span>{profile.type}</span><span aria-hidden="true">·</span><span>{profile.status}</span></span>
          </button>
          <div className="p-6">
            <div className="flex items-center gap-2 text-xs"><ShieldCheck size={14} aria-hidden="true" className="text-[#14D1A0]" /><span className="text-slate-400">{profile.sourceLabel}</span></div>
            <h2 className="mt-3 text-2xl font-semibold leading-9 text-slate-100">{entry.title}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{entry.summary}</p>
            <dl className="mt-5 grid gap-3 text-xs sm:grid-cols-2"><div><dt className="text-slate-600">主办方</dt><dd className="mt-1 text-slate-300">{profile.organizer}</dd></div><div><dt className="text-slate-600">报名截止</dt><dd className="mt-1 text-slate-300">{profile.deadline}</dd></div></dl>
            <button type="button" data-skip-product-interaction onClick={() => onNavigate(entry.route)} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">查看竞赛 <ArrowRight size={14} aria-hidden="true" /></button>
          </div>
        </article>;
      })}</div> : <div className="rounded-[24px] border border-white/8 bg-white/[0.03] px-6 py-14 text-center text-sm text-slate-500">筛选结果下暂无竞赛。</div>}
    </div>
  );
}

export function LearningCompetitionDetailPage({ config, onNavigate }: PageProps) {
  const competition = config.item!;
  const profile = profileFor(competition);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  if (!profile) return null;
  return (
    <div className="mx-auto max-w-[1380px] pb-20">
      <button type="button" data-skip-product-interaction onClick={() => onNavigate("/learning/competitions")} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回竞赛</button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,.92fr)]">
          <div className="flex min-w-0 flex-col justify-between p-7 md:p-11 lg:min-h-[560px]">
            <div><div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-[#14D1A0]">AI 学习 · 竞赛</span><span aria-hidden="true" className="text-slate-700">·</span><span className="text-slate-400">{profile.status}</span></div><h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">{competition.title}</h1><p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 md:text-lg">{competition.summary}</p><div className="mt-8 flex flex-wrap gap-2">{[profile.type, ...profile.tracks.map((track) => track.name)].map((tag) => <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">{tag}</span>)}</div></div>
            <dl className="mt-10 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">适合</dt><dd className="mt-2 text-sm leading-6 text-slate-200">{profile.audience}</dd></div><div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4"><dt className="text-xs text-slate-500">报名截止</dt><dd className="mt-2 text-sm leading-6 text-slate-200">{profile.deadline}</dd></div></dl>
          </div>
          <div className="relative min-h-[360px] overflow-hidden bg-[#02070C] lg:min-h-[560px]"><img src={competition.cover} alt={`${competition.title}赛事封面`} width={1200} height={760} className="h-full w-full object-cover" /><div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#02070C] via-transparent to-transparent" /><div className="absolute bottom-6 left-6 right-6 rounded-[24px] border border-white/12 bg-black/60 p-5 backdrop-blur-md"><p className="text-xs text-slate-400">主办方</p><p className="mt-2 text-lg font-semibold text-white">{profile.organizer}</p><p className="mt-2 text-xs leading-6 text-slate-300">{profile.sourceNote}</p></div></div>
        </header>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 p-6 md:p-10 lg:p-12">
            <section aria-labelledby="competition-tracks" className="border-b border-white/8 pb-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Flag size={19} aria-hidden="true" /><span className="text-xs">赛题与赛道</span></div><h2 id="competition-tracks" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">选择要解决的问题</h2><div className="mt-7 grid gap-4 md:grid-cols-2">{profile.tracks.map((track) => <div key={track.name} className="rounded-[22px] border border-white/8 bg-white/[0.035] p-5"><h3 className="text-lg font-semibold text-slate-100">{track.name}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{track.brief}</p><p className="mt-4 border-t border-white/8 pt-4 text-xs leading-6 text-slate-500">提交内容：{track.deliverable}</p></div>)}</div></section>
            <section aria-labelledby="competition-timeline" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><CalendarDays size={19} aria-hidden="true" /><span className="text-xs">赛程</span></div><h2 id="competition-timeline" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">从报名到结果</h2><ol className="mt-7 space-y-3">{profile.timeline.map((stage, index) => <li key={stage.label} className="grid gap-3 rounded-[22px] border border-white/8 bg-white/[0.028] p-5 sm:grid-cols-[44px_minmax(0,1fr)_auto]"><span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/8 text-xs font-medium text-[#14D1A0]">{String(index + 1).padStart(2, "0")}</span><div><h3 className="text-base font-semibold text-slate-100">{stage.label}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{stage.note}</p></div><span className="text-xs text-slate-500 sm:pt-1">{stage.time}</span></li>)}</ol></section>
            <section aria-labelledby="competition-rules" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><ShieldCheck size={19} aria-hidden="true" /><span className="text-xs">参赛规则</span></div><h2 id="competition-rules" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">参与前需要确认</h2><ul className="mt-7 space-y-3">{profile.rules.map((rule) => <li key={rule} className="flex gap-3 rounded-[20px] border border-white/8 bg-white/[0.028] p-5 text-sm leading-7 text-slate-300"><CheckCircle2 size={17} aria-hidden="true" className="mt-1 shrink-0 text-[#14D1A0]" />{rule}</li>)}</ul></section>
            <section aria-labelledby="competition-awards" className="border-b border-white/8 py-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Award size={19} aria-hidden="true" /><span className="text-xs">奖项</span></div><h2 id="competition-awards" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">奖项与展示机会</h2><div className="mt-7 grid gap-4 md:grid-cols-2">{profile.awards.map((award) => <div key={award} className="rounded-[22px] border border-white/8 bg-white/[0.028] p-5 text-sm leading-7 text-slate-300"><Trophy size={18} aria-hidden="true" className="mb-4 text-[#F6C177]" />{award}</div>)}</div></section>
            <section aria-labelledby="competition-resources" className="border-b border-white/8 py-12"><h2 id="competition-resources" className="text-pretty text-3xl font-semibold text-slate-100">备赛资源</h2><p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">围绕当前赛题准备的公开参考；不替代主办方规则。</p><div className="mt-7 grid gap-3 md:grid-cols-3">{profile.resources.map((resource) => <div key={resource} className="rounded-[20px] border border-white/8 bg-white/[0.028] p-5 text-sm text-slate-300">{resource}</div>)}</div></section>
            <section aria-labelledby="competition-organizer" className="pt-12"><div className="flex items-center gap-3 text-[#14D1A0]"><Building2 size={19} aria-hidden="true" /><span className="text-xs">主办方与相关活动</span></div><h2 id="competition-organizer" className="mt-3 text-pretty text-3xl font-semibold text-slate-100">从准确对象继续了解</h2><div className="mt-7 grid gap-4 md:grid-cols-2">{profile.organizerRoute ? <button type="button" data-skip-product-interaction onClick={() => onNavigate(profile.organizerRoute!)} className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><span className="text-xs text-[#14D1A0]">主办方</span><span className="mt-3 block text-xl font-semibold text-slate-100">{profile.organizer}</span><span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">查看主办方 <ArrowRight size={14} aria-hidden="true" /></span></button> : <div className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6"><span className="text-xs text-[#14D1A0]">主办方</span><h3 className="mt-3 text-xl font-semibold text-slate-100">{profile.organizer}</h3><p className="mt-3 text-sm leading-7 text-slate-400">主办方主页尚未建立准确站内关系。</p></div>}{profile.relatedEvent && <button type="button" data-skip-product-interaction onClick={() => onNavigate(profile.relatedEvent!.route)} className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><span className="text-xs text-[#14D1A0]">相关社区活动</span><span className="mt-3 block text-xl font-semibold text-slate-100">{profile.relatedEvent.title}</span><span className="mt-3 block text-sm leading-7 text-slate-400">{profile.relatedEvent.relation}</span><span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">查看相关活动 <ArrowRight size={14} aria-hidden="true" /></span></button>}</div></section>
          </div>
          <aside className="border-t border-white/8 bg-[#040B12] p-6 lg:border-l lg:border-t-0 lg:p-7"><div className="lg:sticky lg:top-24"><p className="text-xs text-slate-500">当前赛事</p><h2 className="mt-3 text-2xl font-semibold text-slate-100">{profile.status}</h2><dl className="mt-6 space-y-4 text-sm"><div><dt className="text-xs text-slate-500">报名截止</dt><dd className="mt-1 leading-6 text-slate-200">{profile.deadline}</dd></div><div><dt className="text-xs text-slate-500">参赛费用</dt><dd className="mt-1 leading-6 text-slate-200">{profile.fee}</dd></div><div><dt className="text-xs text-slate-500">信息来源</dt><dd className="mt-1 leading-6 text-slate-200">{profile.sourceLabel}</dd></div></dl><button type="button" data-skip-product-interaction onClick={() => setNotice(profile.signupNotice)} className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">查看官方报名方式 <ExternalLink size={15} aria-hidden="true" /></button><button type="button" data-skip-product-interaction onClick={() => onNavigate(`${competition.route}/record`)} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-2xl border border-[#14D1A0]/30 text-sm text-[#14D1A0] hover:bg-[#14D1A0]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">记录我的参赛</button><button type="button" data-skip-product-interaction aria-pressed={saved} onClick={() => { setSaved((value) => !value); setNotice(saved ? "已取消收藏。" : "已收藏竞赛，可从个人中心继续查看。") }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />{saved ? "已收藏" : "收藏竞赛"}</button>{notice && <div role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#7DECCF]">{notice}</div>}<p className="mt-7 border-t border-white/8 pt-6 text-xs leading-6 text-slate-500">Argi 聚合赛事信息，不代替主办方受理报名或确认结果。参赛记录由你主动保存，默认仅本人可见。</p><button type="button" data-skip-product-interaction onClick={() => onNavigate("/learning/competitions")} className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/8 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回竞赛</button></div></aside>
        </div>
      </article>
    </div>
  );
}

export function LearningCompetitionRecordPage({ config, onNavigate }: PageProps) {
  const competitionRoute = config.route.replace(/\/record$/, "");
  const competition = COMPETITION_PROFILES[competitionRoute];
  const [track, setTrack] = useState(competition?.tracks[0]?.name ?? "");
  const [participationStatus, setParticipationStatus] = useState("准备报名");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const submit = () => {
    if (!consent) { setError("请确认本次仅将这条参赛信息保存为你的私有学习记录。"); return; }
    const payload = { competition: config.title, track, participationStatus, note, visibility: "private", savedAt: new Date().toISOString() };
    window.localStorage.setItem(`argi-v8-competition-record:${competitionRoute}`, JSON.stringify(payload));
    setError(""); setSaved(true);
  };
  if (!competition) return null;
  return <div className="mx-auto max-w-3xl pb-20"><button type="button" data-skip-product-interaction onClick={() => onNavigate(competitionRoute)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回竞赛</button><div className="rounded-[32px] border border-white/8 bg-[#06101A] p-6 shadow-[0_30px_90px_rgba(0,0,0,.25)] md:p-10"><p className="text-xs text-[#14D1A0]">我的参赛记录</p><h1 className="mt-3 text-3xl font-semibold text-slate-100 md:text-4xl">记录：{config.title}</h1><p className="mt-4 text-sm leading-7 text-slate-400">这条记录默认仅你本人可见。它不会替你向主办方报名，也不会自动公开、用于推荐或附带到其他申请。</p>{saved ? <div className="mt-8 rounded-[24px] border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-6" role="status"><CheckCircle2 size={22} aria-hidden="true" className="text-[#14D1A0]" /><h2 className="mt-4 text-xl font-semibold text-slate-100">私有参赛记录已保存在此设备</h2><p className="mt-3 text-sm leading-7 text-slate-300">尚未写入真实账号或个人中心；更换设备不会自动同步。</p><button type="button" data-skip-product-interaction onClick={() => onNavigate(competitionRoute)} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">返回竞赛 <ArrowRight size={14} aria-hidden="true" /></button></div> : <form className="mt-8 space-y-6" onSubmit={(event) => { event.preventDefault(); submit(); }}><div><label htmlFor="competition-track" className="text-sm font-medium text-slate-200">参赛赛道</label><select id="competition-track" name="competition-track" autoComplete="off" value={track} onChange={(event) => setTrack(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/10 bg-[#040B12] px-4 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">{competition.tracks.map((entry) => <option key={entry.name}>{entry.name}</option>)}</select></div><div><label htmlFor="competition-status" className="text-sm font-medium text-slate-200">我的参赛状态</label><select id="competition-status" name="competition-status" autoComplete="off" value={participationStatus} onChange={(event) => setParticipationStatus(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/10 bg-[#040B12] px-4 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><option>准备报名</option><option>已在官方渠道报名</option><option>正在准备作品</option><option>已提交作品</option><option>已结束参赛</option></select></div><div><label htmlFor="competition-note" className="text-sm font-medium text-slate-200">备注（可选）</label><textarea id="competition-note" name="competition-note" autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} rows={5} placeholder="例如队伍分工、待办事项或官方报名编号……" className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-[#040B12] p-4 text-sm leading-7 text-slate-200 placeholder:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]" /></div><label className="flex cursor-pointer items-start gap-3 rounded-[20px] border border-white/10 bg-white/[0.025] p-4 text-sm leading-7 text-slate-300"><input type="checkbox" name="competition-private-consent" checked={consent} onChange={(event) => { setConsent(event.target.checked); if (event.target.checked) setError(""); }} aria-invalid={Boolean(error)} aria-describedby={error ? "competition-consent-help competition-consent-error" : "competition-consent-help"} className="mt-1 h-5 w-5 shrink-0 accent-[#14D1A0]" /><span><strong className="font-medium text-slate-100">我同意本次保存为私有学习记录</strong><span id="competition-consent-help" className="mt-1 block text-xs leading-6 text-slate-500">仅用于我本人回看这次参赛；公开、推荐、助理读取或投递附带都需要另行同意。</span></span></label>{error && <p id="competition-consent-error" role="alert" className="rounded-xl border border-red-400/25 bg-red-400/8 p-4 text-sm text-red-200">{error}</p>}<button type="submit" data-skip-product-interaction className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">保存我的参赛记录</button></form>}</div></div>;
}
