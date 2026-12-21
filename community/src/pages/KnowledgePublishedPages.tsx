import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, LoaderCircle } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { knowledgeApi, type PublishedKnowledge } from "../data/knowledgeApi";

export const isPublishedKnowledgeRoute = (route: string) =>
  /^\/community\/knowledge\/published\/[^/]+$/.test(route);

export function KnowledgeListPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [published, setPublished] = useState<PublishedKnowledge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const staticItems = useMemo(() => config.items ?? [], [config.items]);

  useEffect(() => {
    let active = true;
    knowledgeApi.listPublished()
      .then((items) => active && setPublished(items))
      .catch(() => active && setError("暂时无法读取最新收录，先为你保留现有精选。"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  return (
    <div data-page-id="UI-C015" className="mx-auto max-w-7xl pb-16">
      <header className="flex flex-col justify-between gap-6 border-b border-white/8 pb-9 md:flex-row md:items-end">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#60A5FA]">知识库精选</p>
          <h1 className="mt-3 text-4xl font-semibold text-white md:text-6xl">从一份导读，找到值得继续阅读的知识</h1>
          <p className="mt-5 text-sm leading-7 text-slate-400 md:text-base">平台展示精选摘要、来源和准确入口；完整原文仍由来源方或飞书知识主库持有。</p>
        </div>
        <button type="button" onClick={() => onNavigate("/community/knowledge/submit")} className="min-h-12 rounded-2xl bg-[#60A5FA] px-6 text-sm font-semibold text-[#06101A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#93C5FD]">提交知识资料</button>
      </header>

      {loading ? <p role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-400"><LoaderCircle className="animate-spin" size={16} />正在读取最新收录…</p> : null}
      {error ? <p role="status" className="mt-8 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-4 text-sm text-[#F6C177]">{error}</p> : null}

      {published.length > 0 ? (
        <section className="mt-10">
          <p className="text-xs text-[#60A5FA]">最近收录</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {published.map((item) => (
              <button key={item.slug} type="button" onClick={() => onNavigate(`/community/knowledge/published/${item.slug}`)} className="group min-h-64 rounded-[26px] border border-[#60A5FA]/18 bg-[#60A5FA]/5 p-6 text-left hover:border-[#60A5FA]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#93C5FD]">
                <span className="text-xs text-[#93C5FD]">{item.category} · {item.contentType}</span>
                <h2 className="mt-4 text-xl font-semibold leading-8 text-white">{item.title}</h2>
                <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-400">{item.summary}</p>
                <span className="mt-6 inline-flex items-center gap-2 text-sm text-[#93C5FD]">阅读导读<ArrowRight size={14} /></span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-12 border-t border-white/8 pt-10">
        <p className="text-xs text-slate-500">编辑精选</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {staticItems.map((item) => (
            <button key={item.id} type="button" onClick={() => onNavigate(item.route)} className="min-h-64 rounded-[26px] border border-white/8 bg-white/[0.035] p-6 text-left hover:border-[#60A5FA]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#93C5FD]">
              <span className="text-xs text-[#60A5FA]">{item.type} · {item.provider}</span>
              <h2 className="mt-4 text-xl font-semibold leading-8 text-white">{item.title}</h2>
              <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-400">{item.summary}</p>
              <span className="mt-6 inline-flex items-center gap-2 text-sm text-[#93C5FD]">{item.action}<ArrowRight size={14} /></span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export function PublishedKnowledgeDetailPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (path: string) => void;
}) {
  const [item, setItem] = useState<PublishedKnowledge | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    knowledgeApi.publishedDetail(slug)
      .then((value) => active && setItem(value))
      .catch((reason: Error) => active && setError(reason.message || "这份知识暂时无法阅读"));
    return () => { active = false; };
  }, [slug]);

  if (error) return (
    <div className="mx-auto max-w-2xl py-20 text-center">
      <BookOpen className="mx-auto text-slate-600" size={36} />
      <h1 className="mt-5 text-3xl font-semibold text-white">这份知识暂时无法阅读</h1>
      <p role="alert" className="mt-3 text-sm leading-7 text-slate-500">{error}</p>
      <button type="button" onClick={() => onNavigate("/community/knowledge")} className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-sm text-white">返回知识精选</button>
    </div>
  );
  if (!item) return <p role="status" className="py-20 text-center text-sm text-slate-400">正在打开导读…</p>;

  return (
    <div data-page-id="UI-C016-LIVE" className="mx-auto max-w-6xl pb-16">
      <button type="button" onClick={() => onNavigate("/community/knowledge")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#93C5FD]"><ArrowLeft size={15} />返回知识精选</button>
      <article className="mt-5 overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(96,165,250,0.2),transparent_40%)] px-6 py-10 md:px-12 md:py-14">
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#60A5FA]/12 px-3 py-1.5 text-xs text-[#93C5FD]">{item.category}</span><span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">{item.contentType}</span></div>
          <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-tight text-white md:text-6xl">{item.title}</h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{item.summary}</p>
          <p className="mt-6 text-sm text-slate-400">署名：{item.byline} · 来源：{item.sourceName}</p>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <main className="px-6 py-10 md:px-12"><p className="whitespace-pre-wrap text-base leading-9 text-slate-200">{item.guideContent}</p></main>
          <aside className="border-t border-white/8 bg-black/15 p-6 xl:border-l xl:border-t-0"><div className="xl:sticky xl:top-24"><p className="text-xs text-slate-500">来源与权利</p><p className="mt-3 text-sm leading-7 text-slate-300">{item.rightsStatement}</p><a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#60A5FA]/35 text-sm font-semibold text-[#93C5FD]">打开原文<ExternalLink size={14} /></a><p className="mt-4 text-xs leading-6 text-slate-500">离开平台后，以来源页面的作者、更新时间与可用状态为准。</p></div></aside>
        </div>
      </article>
    </div>
  );
}
