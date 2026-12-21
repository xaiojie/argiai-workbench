import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock3, ExternalLink, FileWarning, Library, PackageCheck, PlayCircle, ShieldCheck, VideoOff } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { creationWorkApi, entryModeLabel, type PublishedCreationWork, type WorkReadingView, workKindLabel } from "../data/creationWorkApi";
import { creationCurationApi, type PublishedCreationCuration } from "../data/creationCurationApi";
import { creationMediaApi, type MediaPreparationView } from "../data/creationMediaApi";

type Props = { config: V2PageConfig; onNavigate: (path: string) => void };

const slugFromRoute = (route: string) => route.replace(/^\/creation\/works\//, "").replace(/\/read$/, "").replace(/\/media-preparation$/, "") || "seventh-recruit";

function ErrorState({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-3xl rounded-[28px] border border-amber-300/20 bg-amber-300/8 p-8 text-sm leading-7 text-amber-100">
      <div className="flex items-center gap-3 text-base font-semibold"><FileWarning size={18} aria-hidden="true" />作品数据暂时不可读取</div>
      <p className="mt-3 text-amber-100/75">{message}。这不会显示为已发布或可阅读作品。</p>
    </div>
  );
}

export function CreationWorkListPage({ onNavigate }: Props) {
  const [items, setItems] = useState<PublishedCreationWork[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    creationWorkApi.list().then((data) => active && setItems(data)).catch((e) => active && setError(String(e.message || e))).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);
  const filters = useMemo(() => ["全部", ...Array.from(new Set(items.map((item) => workKindLabel[item.kind])))], [items]);
  const [filter, setFilter] = useState("全部");
  const visible = filter === "全部" ? items : items.filter((item) => workKindLabel[item.kind] === filter);

  return (
    <article className="mx-auto max-w-7xl pb-24">
      <header className="border-b border-white/8 pb-10 pt-2">
        <p className="text-xs font-medium tracking-[0.22em] text-[#14D1A0]">内容创作</p>
        <h1 className="mt-5 max-w-3xl font-serif text-4xl font-semibold leading-tight text-slate-100 md:text-6xl">公开作品</h1>
        <p className="mt-5 max-w-2xl text-base leading-8 text-slate-400">只展示已通过审核并形成不可变发布版本的作品。小说和剧本可进入站内连续阅读；作者、IP、素材和来源保持引用关系。</p>
      </header>
      {loading && <p className="mt-10 text-sm text-slate-500">正在读取公开作品…</p>}
      {error && <div className="mt-10"><ErrorState message={error} /></div>}
      {!loading && !error && (
        <>
          <div className="mt-7 flex gap-2 overflow-x-auto pb-2" aria-label="作品类型">
            {filters.map((type) => (
              <button key={type} type="button" aria-pressed={filter === type} onClick={() => setFilter(type)} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm ${filter === type ? "border-[#14D1A0]/40 bg-[#14D1A0]/12 text-[#14D1A0]" : "border-white/8 bg-white/3 text-slate-400 hover:border-white/20 hover:text-slate-200"}`}>{type}</button>
            ))}
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {visible.map((item) => (
              <button key={item.id} type="button" onClick={() => onNavigate(`/creation/works/${item.slug}`)} className="group rounded-[30px] border border-white/8 bg-white/4 p-6 text-left transition hover:-translate-y-1 hover:border-[#14D1A0]/30">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{workKindLabel[item.kind]}</span><span>·</span><span>版本 {item.versionNumber}</span><span>·</span><span>{entryModeLabel[item.contentEntryMode]}</span>
                </div>
                <h2 className="mt-4 text-2xl font-semibold text-slate-100">{item.title}</h2>
                <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-400">{item.summary}</p>
                <div className="mt-5 flex flex-wrap gap-2">{item.tags.map((tag) => <span key={tag} className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500">{tag}</span>)}</div>
                <p className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">查看作品 <ArrowRight size={15} aria-hidden="true" /></p>
              </button>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

export function CreationWorkDetailPage({ config, onNavigate }: Props) {
  const slug = slugFromRoute(config.route);
  const [item, setItem] = useState<PublishedCreationWork | null>(null);
  const [curations, setCurations] = useState<PublishedCreationCuration[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    creationWorkApi.detail(slug).then((data) => active && setItem(data)).catch((e) => active && setError(String(e.message || e)));
    return () => { active = false; };
  }, [slug]);
  useEffect(() => {
    let active = true;
    Promise.all([creationCurationApi.reviewsByWork(slug), creationCurationApi.topicsForCreation()])
      .then(([reviews, topics]) => {
        if (!active) return;
        setCurations([...reviews, ...topics.filter((topic) => topic.workRefs.some((ref) => ref.route.endsWith(`/${slug}`)))]);
      })
      .catch(() => active && setCurations([]));
    return () => { active = false; };
  }, [slug]);
  if (error) return <ErrorState message={error} />;
  if (!item) return <p className="mx-auto max-w-3xl text-sm text-slate-500">正在读取作品详情…</p>;
  const canRead = item.contentEntryMode === "INTERNAL_READING";

  return (
    <article className="mx-auto max-w-6xl pb-24">
      <button type="button" onClick={() => onNavigate("/creation/works")} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回作品列表</button>
      <header className="rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-10">
        <p className="text-xs tracking-[0.22em] text-[#14D1A0]">{workKindLabel[item.kind]} · {entryModeLabel[item.contentEntryMode]}</p>
        <h1 className="mt-5 font-serif text-4xl font-semibold text-slate-100 md:text-6xl">{item.title}</h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">{item.summary}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {canRead && <button type="button" onClick={() => onNavigate(`/creation/works/${item.slug}/read`)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#02100C]"><BookOpen size={16} aria-hidden="true" />开始阅读</button>}
          <button type="button" onClick={() => onNavigate(`/creation/works/${item.slug}/media-preparation`)} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#F6C177]/30 bg-[#F6C177]/8 px-5 text-sm font-semibold text-[#F6C177]"><PackageCheck size={16} aria-hidden="true" />媒体状态与分发准备</button>
          {item.contentEntryMode === "EXTERNAL_LINK" && item.externalUrl && <a href={item.externalUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/10 px-5 text-sm text-slate-200"><ExternalLink size={16} aria-hidden="true" />打开外部入口</a>}
        </div>
      </header>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="space-y-6">
          <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
            <h2 className="text-2xl font-semibold text-slate-100">作品关系</h2>
            {[...item.authorRefs, ...item.ipRefs, ...item.materialRefs].map((ref) => (
              <button key={`${ref.displayRole}-${ref.sourceObjectId}`} type="button" onClick={() => onNavigate(ref.route)} className="mt-4 flex w-full items-center justify-between rounded-2xl border border-white/8 bg-black/15 p-4 text-left text-sm text-slate-300">
                <span><span className="text-slate-500">{ref.displayRole}</span> · {ref.title}</span><ArrowRight size={14} aria-hidden="true" />
              </button>
            ))}
          </section>
          {curations.length > 0 && (
            <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
              <p className="text-xs text-[#F6C177]">策展与影评</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">从作品继续阅读相关解读</h2>
              <p className="mt-3 text-sm leading-7 text-slate-500">这些内容只引用作品、作者和公开版本，不复制作品正文；内容不足时不作为独立一级栏目展示。</p>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {curations.map((entry) => (
                  <button key={entry.id} type="button" onClick={() => onNavigate(entry.route)} className="rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/8 p-4 text-left hover:border-[#F6C177]/40">
                    <p className="text-xs text-[#F6C177]">{entry.kind === "REVIEW" ? "影评" : "专题"} · 版本 {entry.versionNumber}</p>
                    <h3 className="mt-2 text-base font-semibold text-slate-100">{entry.title}</h3>
                    <p className="mt-2 line-clamp-2 text-xs leading-6 text-slate-500">{entry.summary}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
            <h2 className="text-2xl font-semibold text-slate-100">来源与权利</h2>
            <p className="mt-4 flex gap-3 text-sm leading-7 text-slate-400"><ShieldCheck size={17} className="mt-1 shrink-0 text-[#14D1A0]" aria-hidden="true" />{item.rightsStatement}；展示范围：{item.displayScope}。来源：{item.sourceName}，核对时间：{item.sourceCheckedAt}。</p>
          </section>
        </main>
        <aside className="rounded-[28px] border border-white/8 bg-white/4 p-6">
          <p className="text-xs text-slate-500">当前公开版本</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">版本 {item.versionNumber}</p>
          <p className="mt-4 text-sm leading-7 text-slate-500">外部发布核验：{item.externalPublishedVerified ? "已核验" : "未核验"}。页面不会把站内展示写成外部已发布。</p>
          <div className="mt-5 flex flex-wrap gap-2">{item.tags.map((tag) => <span key={tag} className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500">{tag}</span>)}</div>
        </aside>
      </div>
    </article>
  );
}

export function CreationWorkMediaPreparationPage({ config, onNavigate }: Props) {
  const slug = slugFromRoute(config.route);
  const [view, setView] = useState<MediaPreparationView | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    creationMediaApi.preparationView(slug)
      .then((data) => active && setView(data))
      .catch((e) => active && setError(String(e.message || e)));
    return () => { active = false; };
  }, [slug]);
  if (error) return <ErrorState message={error} />;
  if (!view) return <p className="mx-auto max-w-3xl text-sm text-slate-500">正在读取媒体准备信息…</p>;
  const { media, distributionDraft, approvalReceipt, unavailableExample } = view;
  const availableText = media.mode === "NATIVE_MEDIA" ? "站内原生" : media.mode === "EXTERNAL_TARGET" ? "外部目标" : "当前不可用";
  const mediaFacts = [
    ["呈现方式", availableText],
    ["当前版本", `版本 ${media.workVersionNumber}`],
    ["目标", media.targetPlatform ?? "暂无外部目标"],
    ["格式", media.formatLabel],
    ["字幕与无障碍", media.captionLabel],
    ["可见范围", media.visibility],
    ["来源", media.sourceName],
    ["权利声明", media.rightsStatement],
  ];
  const draftFacts = [
    ["目标平台", distributionDraft.targetPlatform],
    ["账号/主体", distributionDraft.targetAccountLabel],
    ["素材", distributionDraft.materialRefs],
    ["授权说明", distributionDraft.authorizationStatement],
    ["人工确认", `${approvalReceipt.approvedBy} · ${approvalReceipt.note}`],
    ["发送状态", distributionDraft.sendStatus],
    ["平台回执", distributionDraft.platformReceiptStatus === "NOT_SENT" ? "未发送 / 无真实回执" : distributionDraft.platformReceiptStatus],
  ];

  return (
    <article className="mx-auto max-w-6xl pb-24">
      <button type="button" onClick={() => onNavigate(`/creation/works/${slug}`)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回作品详情</button>
      <header className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A]">
        <div className="relative min-h-[360px] p-6 md:p-10">
          <img width={1400} height={788} src={media.posterUrl ?? `${import.meta.env.BASE_URL}media/argi-short-film-poster.svg`} alt={`${media.workTitle}媒体状态封面`} className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06101A] via-[#06101A]/75 to-[#06101A]/30" />
          <div className="relative max-w-3xl">
            <p className="text-xs tracking-[0.22em] text-[#F6C177]">作品媒体入口</p>
            <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight text-slate-100 md:text-6xl">{media.workTitle}</h1>
            <p className="mt-5 max-w-2xl text-base leading-8 text-slate-400">这个页面只说明当前作品版本的观看入口、来源权利和外部分发准备情况。它不会上传、发送、公开发布或生成真实平台回执。</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#14D1A0]/30 bg-[#14D1A0]/10 px-4 text-sm text-[#14D1A0]"><PlayCircle size={16} aria-hidden="true" />{availableText}</span>
              <span className="inline-flex min-h-11 items-center rounded-full border border-white/10 px-4 text-sm text-slate-300">{media.dataNature}</span>
              <span className="inline-flex min-h-11 items-center rounded-full border border-[#F6C177]/30 px-4 text-sm text-[#F6C177]">PREPARATION_ONLY</span>
            </div>
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="space-y-6">
          <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
            <h2 className="text-2xl font-semibold text-slate-100">当前媒体状态</h2>
            <p className="mt-3 text-sm leading-7 text-slate-500">{media.availabilityNote}</p>
            <dl className="mt-6 grid gap-3 md:grid-cols-2">
              {mediaFacts.map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-white/8 bg-black/15 p-4">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-2 text-sm leading-6 text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-[28px] border border-[#F6C177]/20 bg-[#F6C177]/8 p-6">
            <h2 className="text-2xl font-semibold text-slate-100">分发准备包</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">准备包用于人工确认文案、素材、授权和目标平台；确认完成也只代表准备包可用，不代表已经发布。</p>
            <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-5">
              <p className="text-xs text-[#F6C177]">预览文案</p>
              <p className="mt-3 text-lg font-semibold text-white">{distributionDraft.copyText}</p>
              <p className="mt-3 text-sm leading-7 text-slate-400">{distributionDraft.previewText}</p>
            </div>
            <dl className="mt-5 grid gap-3 md:grid-cols-2">
              {draftFacts.map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-white/8 bg-black/15 p-4">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-2 text-sm leading-6 text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={() => setNotice("已生成分发准备包预览：PREPARATION_ONLY / LOCAL_SYNTHETIC。没有发送到外部平台。")} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#F6C177] px-5 text-sm font-semibold text-[#15100A]"><PackageCheck size={16} aria-hidden="true" />预览分发准备包</button>
            {notice && <p role="status" className="mt-4 rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/10 p-4 text-sm leading-7 text-[#F6C177]">{notice}</p>}
          </section>

          <section className="rounded-[28px] border border-amber-300/20 bg-amber-300/8 p-6">
            <h2 className="flex items-center gap-2 text-2xl font-semibold text-amber-100"><VideoOff size={20} aria-hidden="true" />不可用版本如何显示</h2>
            <p className="mt-3 text-sm leading-7 text-amber-100/75">{unavailableExample.unavailableReason}</p>
            <div className="mt-5 rounded-2xl border border-amber-300/15 bg-black/20 p-5">
              <p className="text-xs text-amber-100/70">{unavailableExample.workTitle} · {unavailableExample.dataNature}</p>
              <p className="mt-3 text-xl font-semibold text-amber-50">{unavailableExample.actionLabel}</p>
              <p className="mt-2 text-sm leading-7 text-amber-100/70">页面不会显示播放按钮、不会跳转外部平台，也不会把不可用版本写成可观看。</p>
            </div>
          </section>
        </main>

        <aside className="space-y-4">
          <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
            <p className="text-xs text-slate-500">人工确认回执</p>
            <p className="mt-3 text-lg font-semibold text-slate-100">{approvalReceipt.resultNature}</p>
            <p className="mt-3 text-sm leading-7 text-slate-500">{approvalReceipt.note}</p>
            <p className="mt-3 text-xs text-slate-600">确认时间：{approvalReceipt.approvedAt}</p>
          </section>
          <section className="rounded-[28px] border border-white/8 bg-white/4 p-6">
            <p className="text-xs text-slate-500">继续查看</p>
            <button type="button" onClick={() => onNavigate(`/creation/works/${slug}`)} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#14D1A0]/30 text-sm font-semibold text-[#14D1A0]">查看作品详情<ArrowRight size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => onNavigate("/creation/works")} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300">返回作品列表</button>
          </section>
        </aside>
      </div>
    </article>
  );
}

export function CreationWorkReadingPage({ config, onNavigate }: Props) {
  const slug = slugFromRoute(config.route);
  const [view, setView] = useState<WorkReadingView | null>(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    let active = true;
    creationWorkApi.read(slug).then((data) => active && setView(data)).catch((e) => active && setError(String(e.message || e)));
    return () => { active = false; };
  }, [slug]);
  if (error) return <ErrorState message={error} />;
  if (!view) return <p className="mx-auto max-w-3xl text-sm text-slate-500">正在打开阅读页…</p>;
  const chapter = view.chapters[index];
  return (
    <article className="mx-auto max-w-4xl pb-24">
      <button type="button" onClick={() => onNavigate(`/creation/works/${view.slug}`)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:ring-2 focus-visible:ring-[#14D1A0]"><ArrowLeft size={15} aria-hidden="true" />返回作品详情</button>
      <header className="mx-auto max-w-2xl pb-10 pt-14 text-center">
        <p className="text-xs tracking-[0.2em] text-[#14D1A0]">{view.workTitle} · 版本 {view.versionNumber}</p>
        <h1 className="mt-5 font-serif text-4xl font-semibold text-slate-100 md:text-6xl">{chapter.title}</h1>
        <p className="mt-5 inline-flex items-center gap-2 text-sm text-slate-500"><Clock3 size={15} aria-hidden="true" />站内连续阅读</p>
      </header>
      <section className="mx-auto max-w-2xl rounded-[30px] border border-white/8 bg-[#07111D] px-6 py-10 sm:px-10 md:px-14 md:py-14" aria-label={`${chapter.title}正文`}>
        <h2 className="font-serif text-2xl text-slate-100">{chapter.heading}</h2>
        <p className="mt-8 whitespace-pre-line font-serif text-lg leading-[2.05] text-slate-300 md:text-xl">{chapter.body}</p>
        <p className="mt-12 border-t border-white/8 pt-6 text-center text-xs text-slate-600">来源：{view.sourceName} · {view.rightsStatement}</p>
      </section>
      <nav className="mx-auto mt-8 grid max-w-2xl grid-cols-3 gap-3" aria-label="章节导航">
        <button type="button" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))} className="min-h-12 rounded-2xl border border-white/10 text-sm text-slate-300 disabled:opacity-35">上一章</button>
        <details className="relative">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-2xl border border-white/10 px-5 text-sm text-slate-300"><Library size={16} aria-hidden="true" />目录</summary>
          <div className="mt-2 rounded-2xl border border-white/10 bg-[#07111D] p-2 shadow-2xl sm:absolute sm:z-20 sm:w-64">
            {view.chapters.map((entry, chapterIndex) => <button key={entry.title} type="button" aria-current={chapterIndex === index ? "page" : undefined} onClick={() => setIndex(chapterIndex)} className={`flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm ${chapterIndex === index ? "bg-[#14D1A0]/12 text-[#14D1A0]" : "text-slate-400 hover:bg-white/5"}`}>{entry.title}</button>)}
          </div>
        </details>
        <button type="button" disabled={index === view.chapters.length - 1} onClick={() => setIndex((value) => Math.min(view.chapters.length - 1, value + 1))} className="min-h-12 rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#02100C] disabled:bg-slate-700 disabled:text-slate-500">下一章</button>
      </nav>
      <p className="mx-auto mt-6 flex max-w-2xl gap-2 text-xs leading-6 text-slate-500"><CheckCircle2 size={14} className="mt-1 shrink-0 text-[#14D1A0]" />阅读页只读取当前发布版本；下线后公开阅读入口会关闭。</p>
    </article>
  );
}

export const isCreationWorkRoute = (route: string) => route.startsWith("/creation/works/");
