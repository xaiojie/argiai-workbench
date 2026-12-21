import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight, BookOpen, Bot, CalendarDays, CheckCircle2, ChevronRight,
  FileText, FolderOpen, LockKeyhole, PenLine, Settings2, Sparkles, User,
} from "lucide-react";
import { PageNav } from "../components/PageNav";
import {
  EMPTY_STATE_COPY, PROFILE_DESTINATIONS, PROFILE_TABS, type ProfileTabId,
} from "../data/profileData";
import {
  grantPurposeLabel,
  profileAuthorizationApi,
  profileDomainLabel,
  type CrossDomainRecordRef,
  type ProfileAggregateProjection,
  type ProfileGrantPurpose,
  type PurposeGrant,
} from "../data/profileAuthorizationApi";

type BrowserRecord = { title: string; time: string; detail: string; href?: string };
type PriorityTask = { title: string; category: "优先" | "学习" | "协作"; action: string; target: ProfileTabId | "hardware" };

const sourceEntries: Array<[string, string, (value: Record<string, unknown>) => string]> = [
  ["argiai.learning.lastAction", "学习", (value) => String(value.action ?? "学习进度")],
  ["argiai.capability.lastAction", "资料", (value) => String(value.action ?? "资料浏览")],
  ["argiai.community.lastAction", "活动与机会", (value) => String(value.title ?? "社区动态")],
  ["argiai.creation.project", "创作", (value) => `${String(value.title ?? "未命名项目")} · 第 ${String(value.currentStep ?? 1)} / 5 步`],
  ["argiai.creation.draft", "创作", (value) => String(value.title ?? "未命名草稿")],
  ["argiai.interaction.lastAction", "动态", (value) => String(value.label ?? value.context ?? "页面动态")],
];

function readRecords(): BrowserRecord[] {
  const records: BrowserRecord[] = [];
  const destinationFor = (title: string) => {
    if (title === "学习") return PROFILE_DESTINATIONS.learning;
    if (title === "创作" || title.startsWith("创作")) return PROFILE_DESTINATIONS.creation;
    if (title === "资料") return PROFILE_DESTINATIONS.capabilities;
    if (title === "AI硬件") return PROFILE_DESTINATIONS.hardware;
    return PROFILE_DESTINATIONS.community;
  };
  const add = (key: string, title: string, detail: (value: Record<string, unknown>) => string) => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      const value = JSON.parse(raw) as Record<string, unknown>;
      records.push({ title, detail: detail(value), time: String(value.savedAt ?? value.createdAt ?? value.addedAt ?? ""), href: destinationFor(title) });
    } catch { /* Ignore malformed browser data. */ }
  };
  sourceEntries.forEach(([key, title, detail]) => add(key, title, detail));
  try {
    const communityRecords = JSON.parse(window.localStorage.getItem("argiai.community.records") ?? "[]") as Array<{ title?: unknown; savedAt?: unknown; details?: unknown }>;
    if (Array.isArray(communityRecords)) communityRecords.forEach((record) => {
      const details = record.details && typeof record.details === "object" ? Object.values(record.details as Record<string, unknown>).filter((value) => typeof value === "string" && value.trim()).slice(0, 2).join(" · ") : "";
      records.push({ title: "活动与机会", detail: `${String(record.title ?? "社区记录")}：${details || "已保存"}`, time: String(record.savedAt ?? ""), href: PROFILE_DESTINATIONS.community });
    });
  } catch { /* Ignore malformed community records. */ }
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith("argi-hardware-")) add(key, "AI硬件", (value) => String(value.product ?? value.action ?? "硬件清单"));
  }
  [
    ["argiai.creation.savedWorks", "创作收藏", "已收藏作品"],
    ["argiai.creation.likedWorks", "创作动态", "已喜欢作品"],
    ["argiai.creation.followedAuthors", "创作关注", "已关注作者"],
  ].forEach(([key, title, detail]) => {
    try {
      const values = JSON.parse(window.localStorage.getItem(key) ?? "[]") as unknown;
      if (Array.isArray(values) && values.length) records.push({ title, detail: `${detail} ${values.length} 项`, time: "", href: destinationFor(title) });
    } catch { /* Ignore malformed browser data. */ }
  });
  return records.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 12);
}

function priorityTaskFor(records: BrowserRecord[]): PriorityTask {
  const latest = records[0];
  if (latest?.title === "创作") return { title: `继续创作：${latest.detail}`, category: "优先", action: "继续创作", target: "creation" };
  if (latest?.title === "学习") return { title: `继续学习：${latest.detail}`, category: "学习", action: "查看学习", target: "learning" };
  if (latest?.title === "AI硬件") return { title: `继续查看：${latest.detail}`, category: "优先", action: "查看硬件", target: "hardware" };
  if (latest?.title === "活动与机会") return { title: `继续处理：${latest.detail}`, category: "协作", action: "查看机会", target: "opportunities" };
  return { title: "从一门课程或一个创作主题开始", category: "优先", action: "选择方向", target: "learning" };
}

const tabFromLocation = (): ProfileTabId => {
  const segment = window.location.pathname.match(/\/profile\/([^/?#]+)/)?.[1];
  if (segment === "argi-settings") return "argi";
  if (segment && PROFILE_TABS.some((item) => item.id === segment)) return segment as ProfileTabId;
  const tab = new URLSearchParams(window.location.search).get("tab");
  return PROFILE_TABS.some((item) => item.id === tab) ? tab as ProfileTabId : "overview";
};

const TONE = {
  teal: "border-[#14D1A0]/25 bg-[#14D1A0]/10 text-[#14D1A0]",
  violet: "border-[#9A8CFF]/25 bg-[#9A8CFF]/10 text-[#C2B9FF]",
  blue: "border-[#7DB4FF]/25 bg-[#7DB4FF]/10 text-[#A5CCFF]",
  amber: "border-[#F5B35A]/25 bg-[#F5B35A]/10 text-[#F5B35A]",
};

const Eyebrow = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#14D1A0]">{children}</p>;

const Cover = ({ label, tone = "teal" }: { label: string; tone?: keyof typeof TONE }) => <div className={`flex h-12 w-24 shrink-0 flex-col justify-center rounded-xl border px-3 ${TONE[tone]}`}><span className="text-[9px] font-display font-bold tracking-[0.14em]">{label}</span><span className="mt-1.5 h-0.5 w-10 rounded-full bg-current opacity-70" /></div>;

const RecordList = ({ records, empty }: { records: BrowserRecord[]; empty: string }) => records.length ? <div className="space-y-2">{records.map((record, index) => { const content = <><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.045] text-[#14D1A0]"><FileText size={14} /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-slate-200">{record.detail}</p><p className="mt-1 text-[10px] text-slate-600">{record.title}{record.time ? ` · ${new Date(record.time).toLocaleString()}` : ""}</p></div><ChevronRight size={14} className="text-slate-700" /></>; return record.href ? <a data-skip-product-interaction key={`${record.title}-${record.time}-${index}`} href={record.href} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#101B2D] px-4 py-3 transition-colors hover:border-[#14D1A0]/25 hover:bg-[#122033]">{content}</a> : <div key={`${record.title}-${record.time}-${index}`} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#101B2D] px-4 py-3">{content}</div>; })}</div> : <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-5 text-sm text-slate-600">{empty}</div>;

function FocusCard({ title, description, action, href, tone = "teal" }: { title: string; description: string; action: string; href?: string; tone?: keyof typeof TONE }) {
  const content = <><Cover label={title.slice(0, 8).toUpperCase()} tone={tone} /><div className="min-w-0 flex-1"><h3 className="text-sm font-display font-bold text-slate-100">{title}</h3><p className="mt-1.5 text-xs leading-relaxed text-slate-500">{description}</p></div><ArrowRight size={15} className="shrink-0 text-slate-600 transition-transform group-hover:translate-x-1" /></>;
  return href ? <a data-skip-product-interaction href={href} className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#0C1422] p-4 transition-colors hover:border-[#14D1A0]/30 hover:bg-[#101B2D]">{content}</a> : <div className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#0C1422] p-4">{content}</div>;
}

function EmptyPanel({ tab }: { tab: Exclude<ProfileTabId, "overview"> }) {
  const item = EMPTY_STATE_COPY[tab];
  return <section className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0C1422]"><div className="h-0.5 bg-[#14D1A0]" /><div className="p-5 sm:p-6"><Eyebrow>下一步</Eyebrow><h2 className="mt-2 text-lg font-display font-bold text-slate-100">{item.title}</h2><p className="mt-2 max-w-xl text-sm leading-7 text-slate-500">{item.body}</p>{item.href ? <a data-skip-product-interaction href={item.href} className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 px-4 py-2.5 text-xs font-semibold text-[#14D1A0] transition-colors hover:bg-[#14D1A0]/15">{item.action}<ArrowRight size={13} /></a> : <span className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 px-4 py-2.5 text-xs font-semibold text-[#14D1A0]"><Bot size={13} />{item.action}</span>}</div></section>;
}

function Overview({ records, openTab }: { records: BrowserRecord[]; openTab: (tab: ProfileTabId) => void }) {
  const task = priorityTaskFor(records);
  return <div className="space-y-6"><section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5 sm:p-6"><div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-[#14D1A0]/[0.07] blur-3xl" /><div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#14D1A0]/30 bg-[#14D1A0]/10 font-display text-xl font-bold text-[#14D1A0]">AI</div><div><Eyebrow>个人空间</Eyebrow><h2 className="mt-1 text-lg font-display font-bold text-slate-100">今天，先完成一件重要的事。</h2><p className="mt-1 text-xs text-slate-500">学习、创作、资料与 Argi 协作都在这里。</p></div></div><span className="w-fit rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[10px] text-slate-500">当前设备</span></div></section>
    <section><div className="mb-3"><Eyebrow>下一步</Eyebrow><h2 className="mt-1 text-lg font-display font-bold text-slate-100">让 Argi 帮你把今天推进一小步。</h2></div><div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0C1422] p-4"><div className="absolute inset-x-0 top-0 h-0.5 bg-[#14D1A0]" /><button data-skip-product-interaction onClick={() => task.target === "hardware" ? window.location.assign(PROFILE_DESTINATIONS.hardware) : openTab(task.target)} className="group flex w-full items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#101B2D] px-3 py-3 text-left transition-colors hover:border-[#14D1A0]/25"><span className={`h-2 w-2 shrink-0 rounded-full ${task.category === "优先" ? "bg-[#F5B35A]" : task.category === "协作" ? "bg-[#9A8CFF]" : "bg-[#14D1A0]"}`} /><span className="min-w-0 flex-1 text-sm text-slate-200">{task.title}</span><span className="hidden rounded-full border border-white/10 bg-black/15 px-2.5 py-1 text-[10px] text-slate-400 sm:block">{task.category}</span><span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#14D1A0]">{task.action}<ArrowRight size={12} /></span></button></div></section>
    <section className="grid gap-4 lg:grid-cols-2"><FocusCard title="继续创作" description="从主题、素材到发布，保持一条可以继续的创作线。" action="去创作" href={PROFILE_DESTINATIONS.creation} tone="violet" /><FocusCard title="继续学习" description="从课程、章节到笔记，按你的选择留下个人学习记录。" action="去学习" href={PROFILE_DESTINATIONS.learning} tone="teal" /><FocusCard title="资料与收藏" description="把关注的资料、产品和笔记放在一个清楚的位置。" action="看资料" href={PROFILE_DESTINATIONS.capabilities} tone="blue" /><FocusCard title="活动与机会" description="查看感兴趣的活动、合作和咨询安排。" action="看机会" href={PROFILE_DESTINATIONS.community} tone="amber" /></section>
    <section className="grid gap-4 lg:grid-cols-[1.18fr_0.82fr]"><div className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><div className="mb-4 flex items-end justify-between"><div><Eyebrow>最近动态</Eyebrow><h3 className="mt-1 text-sm font-display font-bold text-slate-100">你的操作记录</h3></div><span className="text-[10px] text-slate-600">{records.length} 条</span></div><RecordList records={records.slice(0, 4)} empty="还没有动态。从学习、创作或浏览资料开始。" /></div><button data-skip-product-interaction onClick={() => openTab("argi")} className="group rounded-3xl border border-[#14D1A0]/20 bg-[#0C1A1D] p-5 text-left transition-colors hover:border-[#14D1A0]/40"><Eyebrow>我的 Argi</Eyebrow><div className="mt-4 flex items-center gap-3"><div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#14D1A0]/35 bg-[#14D1A0]/20"><div className="h-6 w-6 rounded-full bg-[#14D1A0] shadow-[0_0_22px_rgba(20,209,160,0.55)]" /></div><div><h3 className="text-sm font-display font-bold text-slate-100">第二分身工作台</h3><p className="mt-1 text-[11px] text-slate-500">目标、资料、技能与任务</p></div></div><span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#14D1A0]">进入工作区 <ArrowRight size={13} /></span></button></section></div>;
}

function Learning({ records }: { records: BrowserRecord[] }) { return <div className="space-y-5"><section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]"><div className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-6"><Eyebrow>学习</Eyebrow><h2 className="mt-2 text-xl font-display font-bold text-slate-100">沿着自己的节奏，把知识变成能力。</h2><p className="mt-3 max-w-xl text-sm leading-7 text-slate-500">课程、训练营、竞赛、活动和作品练习留下的记录，默认只属于你。</p><div className="mt-5 flex flex-wrap gap-3"><a data-skip-product-interaction href={PROFILE_DESTINATIONS.learning} className="inline-flex items-center gap-2 rounded-xl bg-[#14D1A0] px-4 py-2.5 text-xs font-semibold text-[#06221E]">浏览课程 <ArrowRight size={13} /></a><a data-skip-product-interaction href="/apps/argiai-v8/profile/learning-records" className="inline-flex items-center gap-2 rounded-xl border border-[#14D1A0]/25 px-4 py-2.5 text-xs font-semibold text-[#8FE8D1]">管理学习记录 <ShieldCheck size={13} /></a></div></div><div className="rounded-3xl border border-[#14D1A0]/20 bg-[#0C1A1D] p-6"><BookOpen size={20} className="text-[#14D1A0]" /><p className="mt-8 text-xs text-slate-500">学习档案</p><p className="mt-2 text-base font-display font-bold text-slate-100">单条可见 · 按次选择 · 随时撤回</p><p className="mt-3 text-xs leading-6 text-slate-500">公开展示、机会申请、推荐使用和 Argi 读取互不影响。</p></div></section><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>最近学习</Eyebrow><h3 className="mt-1 mb-4 text-sm font-display font-bold text-slate-100">继续上次进度</h3><RecordList records={records.filter((record) => record.title === "学习")} empty="还没有学习记录，先选一门感兴趣的课程。" /></section><EmptyPanel tab="learning" /></div>; }

function Creation({ records }: { records: BrowserRecord[] }) { return <div className="space-y-5"><section className="relative overflow-hidden rounded-3xl border border-[#9A8CFF]/25 bg-[#17152A] p-6"><div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#9A8CFF]/10 blur-3xl" /><div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><Eyebrow>创作</Eyebrow><h2 className="mt-2 text-xl font-display font-bold text-slate-100">让一个好想法有地方继续生长。</h2><p className="mt-3 max-w-xl text-sm leading-7 text-slate-400">主题、素材、草稿和作品会沿着同一条创作线向前推进。</p></div><a data-skip-product-interaction href={PROFILE_DESTINATIONS.creation} className="inline-flex w-fit items-center gap-2 rounded-xl bg-[#9A8CFF] px-4 py-2.5 text-xs font-semibold text-[#161125]">新建创作 <PenLine size={13} /></a></div></section><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>草稿</Eyebrow><h3 className="mt-1 mb-4 text-sm font-display font-bold text-slate-100">可以继续的内容</h3><RecordList records={records.filter((record) => record.title === "创作")} empty="还没有草稿。先把一个主题写下来。" /></section><EmptyPanel tab="creation" /></div>; }

function Opportunities({ records }: { records: BrowserRecord[] }) { return <div className="space-y-5"><section className="grid gap-4 md:grid-cols-3">{[[CalendarDays, "活动资料", "活动主题、时间与回放方向"], [Sparkles, "项目与合作", "项目、合作和共创资料"], [CheckCircle2, "展示与联系", "成果展示与联系信息整理"]].map(([Icon, title, body]) => { const Component = Icon as typeof CalendarDays; return <div key={title as string} className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Component size={20} className="text-[#F5B35A]" /><h2 className="mt-5 text-base font-display font-bold text-slate-100">{title as string}</h2><p className="mt-2 text-xs text-slate-500">{body as string}</p></div>; })}</section><a data-skip-product-interaction href="/apps/argiai-v8/profile/resumes" className="group flex items-center gap-4 rounded-3xl border border-[#F6C177]/18 bg-[#1E1720] p-5 transition-colors hover:border-[#F6C177]/35"><div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/10 text-[#F6C177]"><FileText size={20} /></div><div className="min-w-0 flex-1"><Eyebrow>简历与材料</Eyebrow><h2 className="mt-1 text-base font-display font-bold text-slate-100">维护标准简历，申请时按次选择。</h2><p className="mt-2 text-xs leading-6 text-slate-500">未选择的简历、学习记录和材料保持私有。</p></div><ArrowRight size={16} className="text-[#F6C177] transition-transform group-hover:translate-x-1" /></a><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>最近动态</Eyebrow><h3 className="mt-1 mb-4 text-sm font-display font-bold text-slate-100">活动与机会</h3><RecordList records={records.filter((record) => record.title === "活动与机会" || record.title === "动态")} empty="还没有活动或机会动态。去社区看看正在发生的事。" /></section><EmptyPanel tab="opportunities" /></div>; }

function Library({ records }: { records: BrowserRecord[] }) { return <div className="space-y-5"><section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]"><div className="rounded-3xl border border-[#7DB4FF]/20 bg-[#162840] p-6"><Eyebrow>资料与收藏</Eyebrow><h2 className="mt-2 text-xl font-display font-bold text-slate-100">把每一份有价值的资料放在触手可及的位置。</h2><p className="mt-3 text-sm leading-7 text-slate-400">资料、笔记、产品和收藏在这里有清楚的来源和用途。</p></div><div className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-6"><FolderOpen size={20} className="text-[#7DB4FF]" /><p className="mt-8 text-xs text-slate-500">资料管理</p><p className="mt-2 text-base font-display font-bold text-slate-100">文件 · 笔记 · 收藏</p></div></section><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>最近资料</Eyebrow><h3 className="mt-1 mb-4 text-sm font-display font-bold text-slate-100">你关注的内容</h3><RecordList records={records.filter((record) => ["资料", "AI硬件", "动态", "创作收藏", "创作关注"].includes(record.title))} empty="还没有资料动态。浏览能力库、内容创作或 AI 硬件开始收藏。" /></section><EmptyPanel tab="library" /></div>; }

const PURPOSE_OPTIONS: Array<{ purpose: ProfileGrantPurpose; context: string }> = [
  { purpose: "PUBLIC_PROFILE", context: "个人资料公开展示" },
  { purpose: "OPPORTUNITY_APPLICATION", context: "本次机会申请" },
  { purpose: "ASSISTANT_CONTEXT", context: "Argi本次协作" },
];

function grantFor(record: CrossDomainRecordRef, grants: PurposeGrant[], purpose: ProfileGrantPurpose) {
  return grants.find((grant) => grant.refId === record.id && grant.purpose === purpose && grant.status === "ACTIVE");
}

function Authorization() {
  const [projection, setProjection] = useState<ProfileAggregateProjection | null>(null);
  const [message, setMessage] = useState("正在读取授权记录…");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      setProjection(await profileAuthorizationApi.aggregate());
      setMessage("这里只整理记录的标题、来源和用途。原来的课程、活动、机会或作品内容仍留在原处。");
    } catch {
      setMessage("当前无法读取授权记录，请稍后再试。");
    }
  };

  useEffect(() => { void load(); }, []);

  const grant = async (record: CrossDomainRecordRef, purpose: ProfileGrantPurpose, context: string) => {
    setBusyId(`${record.id}-${purpose}`);
    try {
      await profileAuthorizationApi.grant({ refId: record.id, purpose, receiverContext: context, expectedObjectVersion: record.sourceObjectVersion });
      setMessage("已允许这次用途使用这条记录，你可以随时撤回。");
      await load();
    } catch {
      setMessage("授权未完成：来源记录可能已变化或当前用途不可用。");
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (activeGrant: PurposeGrant) => {
    setBusyId(activeGrant.id);
    try {
      await profileAuthorizationApi.revoke(activeGrant, "用户在个人中心撤销授权");
      setMessage("已撤销，本用途后续不能继续使用这条记录。");
      await load();
    } catch {
      setMessage("撤销未完成：授权状态可能已变化，请刷新后再试。");
    } finally {
      setBusyId(null);
    }
  };

  const records = projection?.records ?? [];
  const grants = projection?.grants ?? [];
  return <div className="space-y-5"><section className="relative overflow-hidden rounded-3xl border border-[#14D1A0]/25 bg-[#0C1A1D] p-6"><div className="absolute -right-10 top-0 h-52 w-52 rounded-full bg-[#14D1A0]/10 blur-3xl" /><div className="relative max-w-3xl"><Eyebrow>资料使用</Eyebrow><h2 className="mt-2 text-xl font-display font-bold text-slate-100">哪些资料可以公开、申请或交给 Argi，由你逐项决定。</h2><p className="mt-3 text-sm leading-7 text-slate-400">个人中心只记录你选过哪条资料、准备用在什么地方。课程、活动、机会和工具内容仍留在原来的板块。</p></div></section>
    <div role="status" className="rounded-2xl border border-white/[0.08] bg-[#0C1422] px-4 py-3 text-xs leading-relaxed text-slate-500">{message}</div>
    {records.length ? <section className="space-y-3">{records.map((record) => <article key={record.id} className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0"><span className="rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-2.5 py-1 text-[10px] font-semibold text-[#14D1A0]">{profileDomainLabel[record.domain]}</span><h3 className="mt-3 text-base font-display font-bold text-slate-100">{record.title}</h3><p className="mt-2 max-w-2xl text-xs leading-6 text-slate-500">{record.summary}</p><p className="mt-2 text-[10px] text-slate-600">来自：{record.sourceObjectType} · 当前版本 {record.sourceObjectVersion}</p></div><a data-skip-product-interaction href={record.route} className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:border-[#14D1A0]/30 hover:text-[#14D1A0]">回到来源 <ArrowRight size={12} /></a></div><div className="mt-5 grid gap-2 md:grid-cols-3">{PURPOSE_OPTIONS.map((option) => { const activeGrant = grantFor(record, grants, option.purpose); const busy = busyId === `${record.id}-${option.purpose}` || busyId === activeGrant?.id; return <div key={option.purpose} className="rounded-2xl border border-white/[0.07] bg-[#101B2D] p-3"><p className="text-xs font-semibold text-slate-200">{grantPurposeLabel[option.purpose]}</p><p className="mt-1 text-[10px] leading-5 text-slate-600">{option.context}</p>{activeGrant ? <button data-skip-product-interaction disabled={busy} onClick={() => revoke(activeGrant)} className="mt-3 rounded-xl border border-[#F5B35A]/25 px-3 py-2 text-[11px] font-semibold text-[#F5B35A] disabled:opacity-60">撤回这项允许</button> : <button data-skip-product-interaction disabled={busy} onClick={() => grant(record, option.purpose, option.context)} className="mt-3 rounded-xl border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 py-2 text-[11px] font-semibold text-[#14D1A0] disabled:opacity-60">允许这项用途</button>}</div>; })}</div></article>)}</section> : <div className="rounded-3xl border border-dashed border-white/10 bg-black/10 p-6 text-sm text-slate-600">还没有可以使用的记录。先在课程、活动、机会或工具中留下自己的记录。</div>}
  </div>;
}

type ArgiProfile = { name: string; focus: string; preference: string };
type ArgiTask = { id: string; title: string; done: boolean };
const ARGI_PROFILE_KEY = "argiai.assistant.profile";
const ARGI_TASKS_KEY = "argiai.assistant.tasks";

function Argi() {
  const [profile, setProfile] = useState<ArgiProfile>(() => {
    try { return { name: "Argi", focus: "", preference: "", ...(JSON.parse(localStorage.getItem(ARGI_PROFILE_KEY) ?? "{}") as Partial<ArgiProfile>) }; } catch { return { name: "Argi", focus: "", preference: "" }; }
  });
  const [tasks, setTasks] = useState<ArgiTask[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem(ARGI_TASKS_KEY) ?? "[]"); return Array.isArray(saved) ? saved as ArgiTask[] : []; } catch { return []; }
  });
  const [newTask, setNewTask] = useState("");
  const [saved, setSaved] = useState(false);
  const persistTasks = (next: ArgiTask[]) => { setTasks(next); localStorage.setItem(ARGI_TASKS_KEY, JSON.stringify(next)); };
  const fieldClass = "mt-2 w-full rounded-xl border border-white/8 bg-[#010409]/50 px-3 py-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-700 focus:border-[#14D1A0]/45";
  return <div className="space-y-5"><section className="relative overflow-hidden rounded-3xl border border-[#14D1A0]/25 bg-[#0C1A1D] p-6"><div className="absolute right-10 top-8 h-28 w-28 rounded-full border border-dashed border-[#14D1A0]/35" /><div className="absolute right-[72px] top-[61px] h-12 w-12 rounded-full bg-[#14D1A0] shadow-[0_0_42px_rgba(20,209,160,0.5)]" /><div className="relative max-w-xl"><Eyebrow>我的 Argi</Eyebrow><h2 className="mt-2 text-xl font-display font-bold text-slate-100">设置 Argi 可以怎样帮你。</h2><p className="mt-3 text-sm leading-7 text-slate-400">每次交给 Argi 前，你都可以确认它能看到哪些内容；需要发布、外发或改权限的动作会先停下来等你确认。</p></div></section><section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]"><form className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5" onSubmit={(event) => { event.preventDefault(); localStorage.setItem(ARGI_PROFILE_KEY, JSON.stringify(profile)); setSaved(true); }}><Eyebrow>协作偏好</Eyebrow><h3 className="mt-1 text-base font-display font-bold text-slate-100">让 Argi 先了解你关心什么</h3><label className="mt-5 block text-xs text-slate-400">助理称呼<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} maxLength={32} className={fieldClass} placeholder="例如：Argi" /></label><label className="mt-4 block text-xs text-slate-400">当前重点<textarea value={profile.focus} onChange={(event) => setProfile({ ...profile, focus: event.target.value })} rows={3} maxLength={240} className={`${fieldClass} resize-y`} placeholder="例如：整理活动材料，准备下周的创作计划" /></label><label className="mt-4 block text-xs text-slate-400">协作偏好<input value={profile.preference} onChange={(event) => setProfile({ ...profile, preference: event.target.value })} maxLength={120} className={fieldClass} placeholder="例如：先给结论，再给我可执行的步骤" /></label><div className="mt-5 flex items-center gap-3"><button data-skip-product-interaction type="submit" className="rounded-xl bg-[#14D1A0] px-4 py-2.5 text-xs font-semibold text-[#06221E]">保存偏好</button>{saved && <span role="status" className="text-xs text-[#8FE8D1]">已保存到当前设备</span>}</div></form><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>使用范围</Eyebrow><h3 className="mt-1 text-base font-display font-bold text-slate-100">每次交给 Argi 前都看清范围</h3><div className="mt-5 grid gap-3 text-xs leading-6 text-slate-500"><div className="rounded-2xl border border-[#14D1A0]/15 bg-[#14D1A0]/5 p-3"><p className="font-semibold text-slate-200">可以带入</p><p className="mt-1">你正在看的公开信息、你允许使用的资料、方便返回的页面位置。</p></div><div className="rounded-2xl border border-[#F6C177]/15 bg-[#F6C177]/5 p-3"><p className="font-semibold text-slate-200">需要你确认</p><p className="mt-1">发布、外发、投递、删除、改权限或交易类动作，都会先停下来。</p></div><div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3"><p className="font-semibold text-slate-200">不会放进社区</p><p className="mt-1">助理内部的处理过程、模型记录、记忆和工具运行记录。</p></div></div></section></section><section className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Eyebrow>个人待办</Eyebrow><h3 className="mt-1 text-base font-display font-bold text-slate-100">只保存在当前设备，不代表助理已执行</h3><form className="mt-5 flex gap-2" onSubmit={(event) => { event.preventDefault(); const title = newTask.trim(); if (!title) return; persistTasks([{ id: crypto.randomUUID(), title, done: false }, ...tasks]); setNewTask(""); }}><input value={newTask} onChange={(event) => setNewTask(event.target.value)} maxLength={120} className="min-w-0 flex-1 rounded-xl border border-white/8 bg-[#010409]/50 px-3 py-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-700 focus:border-[#14D1A0]/45" placeholder="写下一件你自己要处理的事" /><button data-skip-product-interaction type="submit" className="shrink-0 rounded-xl border border-[#14D1A0]/30 px-3 py-2.5 text-xs text-[#14D1A0]">添加</button></form><div className="mt-4 space-y-2">{tasks.length ? tasks.map((task) => <label key={task.id} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3 py-3"><input type="checkbox" checked={task.done} onChange={() => persistTasks(tasks.map((item) => item.id === task.id ? { ...item, done: !item.done } : item))} className="h-4 w-4 accent-[#14D1A0]" /><span className={`min-w-0 flex-1 text-xs ${task.done ? "text-slate-600 line-through" : "text-slate-300"}`}>{task.title}</span><button data-skip-product-interaction type="button" onClick={(event) => { event.preventDefault(); persistTasks(tasks.filter((item) => item.id !== task.id)); }} className="text-[10px] text-slate-600 hover:text-slate-300">移除</button></label>) : <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-4 text-xs leading-relaxed text-slate-600">还没有待办。这里仅保存你的个人记录。</div>}</div></section></div>;
}

function Settings({ openTab }: { openTab: (tab: ProfileTabId) => void }) { return <div className="space-y-5"><section className="grid gap-3 md:grid-cols-3">{[[User, "账户资料", "头像、资料与公开范围"], [LockKeyhole, "隐私与安全", "登录设备和数据管理"], [Settings2, "通知与偏好", "消息提醒和协作偏好"]].map(([Icon, title, body]) => { const Component = Icon as typeof User; return <div key={title as string} className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5"><Component size={20} className="text-[#14D1A0]" /><h2 className="mt-5 text-base font-display font-bold text-slate-100">{title as string}</h2><p className="mt-2 text-xs text-slate-500">{body as string}</p></div>; })}</section><EmptyPanel tab="settings" /><button data-skip-product-interaction onClick={() => openTab("overview")} className="inline-flex items-center gap-2 text-xs font-semibold text-[#14D1A0]">返回概览 <ArrowRight size={13} /></button></div>; }

export default function ProfilePage({ isLoggedIn, onLogin }: { isLoggedIn: boolean; onLogin: () => void }) {
  const [activeTab, setActiveTab] = useState<ProfileTabId>(tabFromLocation);
  const records = useMemo(() => readRecords(), [activeTab]);
  useEffect(() => { const sync = () => setActiveTab(tabFromLocation()); window.addEventListener("popstate", sync); return () => window.removeEventListener("popstate", sync); }, []);
  const openTab = (tab: ProfileTabId) => { setActiveTab(tab); window.history.pushState({}, "", `/apps/argiai-v8/profile/${tab}`); };
  if (!isLoggedIn) return <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-6 text-center"><div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/[0.035]"><User size={28} className="text-[#14D1A0]/50" /></div><div><p className="font-display text-lg font-bold text-slate-200">登录后进入个人空间</p><p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">查看学习、创作、资料与 Argi 协作。</p></div><button data-skip-product-interaction onClick={onLogin} className="rounded-xl bg-[#14D1A0] px-7 py-3 text-sm font-semibold text-[#06221E] shadow-[0_0_24px_rgba(20,209,160,0.25)]">进入个人空间</button></div>;
  const views: Record<ProfileTabId, React.ReactNode> = { overview: <Overview records={records} openTab={openTab} />, learning: <Learning records={records} />, creation: <Creation records={records} />, opportunities: <Opportunities records={records} />, library: <Library records={records} />, authorization: <Authorization />, argi: <Argi />, settings: <Settings openTab={openTab} /> };
  return <div className="pb-24"><header className="mb-7"><Eyebrow>个人空间</Eyebrow><h1 className="mt-2 text-3xl font-display font-bold tracking-tight text-slate-100">个人空间</h1><p className="mt-2 text-sm text-slate-500">你的学习、创作与 Argi 协作工作区。</p></header><PageNav tabs={PROFILE_TABS} active={activeTab} onChange={(tab) => openTab(tab as ProfileTabId)} /><AnimatePresence mode="wait"><motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>{views[activeTab]}</motion.div></AnimatePresence></div>;
}
