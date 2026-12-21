import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, ExternalLink, LoaderCircle, Newspaper } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { dailyApi, type DailyEditionView, type PublishedDailyEdition } from "../data/dailyApi";

const typeLabel = (type: PublishedDailyEdition["editionType"]) => ({
  DAILY: "每日日报",
  WEEKLY: "本周精选",
  TOPIC: "专题日报",
})[type];

const formatDate = (date: string) => new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date(`${date}T12:00:00Z`)).replaceAll("/", ".");

export function DailyListPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [published, setPublished] = useState<PublishedDailyEdition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    dailyApi.listPublished()
      .then((items) => active && setPublished(items))
      .catch(() => active && setError("暂时无法读取最新日报，请稍后重试。"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  return (
    <div data-page-id="UI-C002-LIVE" className="mx-auto max-w-7xl pb-16">
      <header className="border-b border-white/8 pb-9">
        <p className="text-xs font-medium text-[#F6C177]">Argi AI日报</p>
        <h1 className="mt-3 max-w-4xl text-4xl font-semibold text-white md:text-6xl">每天几分钟，看清值得继续关注的 AI 变化</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">每一期都由编辑核对来源后发布。按日期倒序阅读，也可以从条目进入公开来源或站内相关内容。</p>
      </header>

      {loading ? <p role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-400"><LoaderCircle className="animate-spin" size={16} />正在读取最新日报…</p> : null}
      {error ? <p role="status" className="mt-8 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-4 text-sm text-[#F6C177]">{error}</p> : null}

      {published.length > 0 ? (
        <section aria-label="已发布日报" className="mt-10 space-y-5">
          {published.map((edition) => (
            <button
              key={edition.slug}
              type="button"
              onClick={() => onNavigate(`/community/daily/published/${edition.slug}`)}
              className="grid min-h-48 w-full gap-6 rounded-[28px] border border-white/8 bg-white/[0.03] p-6 text-left hover:border-[#F6C177]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177] md:grid-cols-[180px_minmax(0,1fr)_180px] md:items-center"
            >
              <div><p className="font-display text-2xl text-[#F6C177]">{formatDate(edition.editionDate)}</p><p className="mt-2 text-xs text-slate-500">{typeLabel(edition.editionType)}</p></div>
              <div><h2 className="text-2xl font-semibold leading-tight text-white">{edition.headline}</h2><p className="mt-3 line-clamp-2 text-sm leading-7 text-slate-400">{edition.editorialNote}</p><div className="mt-4 flex flex-wrap gap-2">{edition.items.slice(0, 3).map((item) => <span key={item.position} className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500">{item.title}</span>)}</div></div>
              <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-[#F6C177]/25 px-4 text-sm text-[#F6C177]">阅读本期<ArrowRight size={14} /></span>
            </button>
          ))}
        </section>
      ) : !loading && !error ? (
        <section className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] px-6 py-12 text-center"><Newspaper className="mx-auto text-slate-600" size={34} /><h2 className="mt-5 text-xl font-semibold text-white">已发布日报会出现在这里</h2><p className="mt-3 text-sm text-slate-500">运营确认发布前，草稿和审核内容不会对外显示。</p></section>
      ) : null}
    </div>
  );
}

export function PublishedDailyDetailPage({ slug, onNavigate }: { slug: string; onNavigate: (path: string) => void }) {
  const [view, setView] = useState<DailyEditionView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    dailyApi.publishedDetail(slug)
      .then((value) => active && setView(value))
      .catch((reason: Error) => active && setError(reason.message || "这期日报暂时无法阅读"));
    return () => { active = false; };
  }, [slug]);

  if (error) return <div className="mx-auto max-w-2xl py-20 text-center"><Newspaper className="mx-auto text-slate-600" size={36} /><h1 className="mt-5 text-3xl font-semibold text-white">这期日报暂时无法阅读</h1><p role="alert" className="mt-3 text-sm leading-7 text-slate-500">{error}</p><button type="button" onClick={() => onNavigate("/community/daily")} className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-sm text-white">返回日报</button></div>;
  if (!view) return <p role="status" className="py-20 text-center text-sm text-slate-400">正在打开本期日报…</p>;

  const edition = view.edition;
  return (
    <div data-page-id="UI-C003-LIVE" className="mx-auto max-w-6xl pb-16">
      <button type="button" onClick={() => onNavigate("/community/daily")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#F6C177]"><ArrowLeft size={15} />返回日报</button>
      <article className="mt-5 overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(246,193,119,0.17),transparent_40%)] px-6 py-10 md:px-12 md:py-14">
          <p className="flex items-center gap-2 text-sm tracking-[0.15em] text-[#F6C177]"><CalendarDays size={15} />{formatDate(edition.editionDate)}</p>
          <p className="mt-4 text-xs text-slate-500">{typeLabel(edition.editionType)}</p>
          <h1 className="mt-3 max-w-4xl text-4xl font-semibold leading-tight text-white md:text-6xl">{edition.headline}</h1>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">{edition.editorialNote}</p>
        </header>
        <ol aria-label="本期资讯" className="divide-y divide-white/8 px-6 md:px-12">
          {edition.items.map((item) => <li key={item.position} className="grid gap-5 py-9 md:grid-cols-[56px_minmax(0,1fr)] md:py-11"><p aria-hidden="true" className="font-display text-2xl text-[#F6C177]">{String(item.position).padStart(2, "0")}</p><article><div className="flex flex-wrap gap-2">{item.tags.map((tag) => <span key={tag} className="rounded-full border border-white/8 px-2.5 py-1 text-[11px] text-slate-400">{tag}</span>)}</div><h2 className="mt-4 text-2xl font-semibold leading-tight text-white md:text-3xl">{item.title}</h2><p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">{item.summary}</p><div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/7 pt-4"><p className="text-xs text-slate-500">来源：{item.sourceName}</p><div className="flex flex-wrap gap-3"><a href={item.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm text-[#F6C177]">打开来源<ExternalLink size={13} /></a>{item.relatedRoute ? <button type="button" onClick={() => onNavigate(item.relatedRoute!)} className="inline-flex min-h-11 items-center gap-2 text-sm text-[#93C5FD]">查看相关内容<ArrowRight size={13} /></button> : null}</div></div></article></li>)}
        </ol>
        <nav aria-label="日报期次" className="grid gap-3 border-t border-white/8 px-6 py-8 sm:grid-cols-2 md:px-12">
          {view.previousSlug ? <button type="button" onClick={() => onNavigate(`/community/daily/published/${view.previousSlug}`)} className="min-h-12 rounded-2xl border border-white/8 px-4 text-left text-sm text-slate-300">← 阅读上一期</button> : <span className="min-h-12 rounded-2xl border border-white/5 px-4 py-3 text-sm text-slate-600">没有更早一期</span>}
          {view.nextSlug ? <button type="button" onClick={() => onNavigate(`/community/daily/published/${view.nextSlug}`)} className="min-h-12 rounded-2xl border border-white/8 px-4 text-right text-sm text-slate-300">阅读下一期 →</button> : <span className="min-h-12 rounded-2xl border border-white/5 px-4 py-3 text-right text-sm text-slate-600">已经是最新一期</span>}
        </nav>
      </article>
    </div>
  );
}
