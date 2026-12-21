import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, FileWarning, Layers3, ShieldCheck } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { creationCurationApi, curationKindLabel, type PublishedCreationCuration } from "../data/creationCurationApi";

type Props = { config: V2PageConfig; onNavigate: (path: string) => void };

const slugFromRoute = (route: string) => route.split("/").filter(Boolean).at(-1) ?? "";

function ErrorState({ message }: { message: string }) {
  return (
    <div role="alert" className="mx-auto max-w-3xl rounded-[28px] border border-amber-300/20 bg-amber-300/8 p-7 text-sm leading-7 text-amber-100">
      <div className="flex items-center gap-3 font-semibold"><FileWarning size={18} aria-hidden="true" />影评或专题当前不可查看</div>
      <p className="mt-3 text-amber-100/75">{message}。页面不会回落到无关内容，也不会显示为已发布栏目。</p>
    </div>
  );
}

function CurationCard({ item, onNavigate }: { item: PublishedCreationCuration; onNavigate: (path: string) => void }) {
  return (
    <button type="button" onClick={() => onNavigate(item.route)} className="group rounded-[26px] border border-white/8 bg-white/[0.035] p-5 text-left transition hover:-translate-y-1 hover:border-[#F6C177]/35">
      <p className="text-xs text-[#F6C177]">{curationKindLabel[item.kind]} · 版本 {item.versionNumber}</p>
      <h3 className="mt-3 text-xl font-semibold text-slate-100">{item.title}</h3>
      <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-500">{item.summary}</p>
      <p className="mt-5 inline-flex items-center gap-2 text-sm text-[#F6C177]">继续阅读 <ArrowRight size={14} aria-hidden="true" /></p>
    </button>
  );
}

export function CreationCurationTopicListPage({ onNavigate }: Props) {
  const [items, setItems] = useState<PublishedCreationCuration[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "auto" });
    creationCurationApi.topicsForCreation()
      .then((data) => active && setItems(data))
      .catch((reason) => active && setError(reason instanceof Error ? reason.message : "暂时无法读取"));
    return () => { active = false; };
  }, []);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="border-b border-white/8 pb-10">
        <p className="text-xs text-[#F6C177]">内容创作 · 专题</p>
        <h1 className="mt-4 max-w-4xl text-4xl font-semibold text-slate-100 md:text-6xl">围绕明确主题阅读作品、作者与影评</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">专题是内容策展入口，不复制作品或作者事实；内容不足时不成为新的一级栏目。</p>
      </header>
      {error ? <div className="mt-10"><ErrorState message={error} /></div> : (
        <section className="mt-8 grid gap-5 md:grid-cols-2" aria-label="内容专题">
          {items.map((item) => <CurationCard key={item.id} item={item} onNavigate={onNavigate} />)}
        </section>
      )}
    </article>
  );
}

export function CreationCurationDetailPage({ config, onNavigate, kind }: Props & { kind: "review" | "topic" }) {
  const slug = slugFromRoute(config.route);
  const [item, setItem] = useState<PublishedCreationCuration | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "auto" });
    const loader = kind === "review" ? creationCurationApi.reviewDetail(slug) : creationCurationApi.topicDetail(slug);
    loader.then((data) => active && setItem(data)).catch((reason) => active && setError(reason instanceof Error ? reason.message : "暂时无法读取"));
    return () => { active = false; };
  }, [slug, kind]);
  if (error) return <ErrorState message={error} />;
  if (!item) return <p className="mx-auto max-w-3xl text-sm text-slate-500">正在读取影评或专题…</p>;
  const backRoute = item.kind === "REVIEW" ? item.workRefs[0]?.route ?? "/creation/works" : "/creation/columns";
  const backLabel = item.kind === "REVIEW" ? "返回关联作品" : "返回专题";
  return (
    <article data-skip-product-interaction className="mx-auto max-w-6xl pb-20">
      <button type="button" onClick={() => onNavigate(backRoute)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]">
        <ArrowLeft size={15} aria-hidden="true" />{backLabel}
      </button>
      <header className="mt-5 rounded-[34px] border border-[#F6C177]/25 bg-[#0A111D] p-7 md:p-12">
        <p className="text-xs tracking-[0.2em] text-[#F6C177]">{curationKindLabel[item.kind]} · 版本 {item.versionNumber}</p>
        <h1 className="mt-5 max-w-4xl text-4xl font-semibold leading-tight text-slate-100 md:text-6xl">{item.title}</h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">{item.summary}</p>
        <div className="mt-7 flex flex-wrap gap-2">
          {item.tags.map((tag) => <span key={tag} className="rounded-full border border-[#F6C177]/25 bg-[#F6C177]/10 px-3 py-1.5 text-xs text-[#F6C177]">{tag}</span>)}
        </div>
        {!item.standaloneColumnAllowed && <p className="mt-6 rounded-2xl border border-white/8 bg-white/4 p-4 text-xs leading-6 text-slate-400">当前影评与专题从关联作品、作者或内容创作入口进入；不作为独立一级栏目展示。</p>}
      </header>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="space-y-6">
          <section className="rounded-[28px] border border-white/8 bg-white/[0.035] p-6">
            <p className="text-xs text-[#F6C177]">正文</p>
            <p className="mt-4 whitespace-pre-line text-base leading-8 text-slate-300">{item.body}</p>
          </section>
          <section className="rounded-[28px] border border-white/8 bg-white/[0.035] p-6">
            <h2 className="text-2xl font-semibold text-slate-100">关联内容</h2>
            {[...item.workRefs, ...item.authorRefs].map((ref) => (
              <button key={`${ref.displayRole}-${ref.sourceObjectId}`} type="button" onClick={() => onNavigate(ref.route)} className="mt-4 flex w-full items-center justify-between rounded-2xl border border-white/8 bg-black/15 p-4 text-left text-sm text-slate-300">
                <span><span className="text-slate-500">{ref.displayRole}</span> · {ref.title} · 版本 {ref.sourceVersion}</span><ArrowRight size={14} aria-hidden="true" />
              </button>
            ))}
          </section>
          {item.relatedReviewRoutes.length > 0 && (
            <section className="rounded-[28px] border border-white/8 bg-white/[0.035] p-6">
              <h2 className="text-2xl font-semibold text-slate-100">专题中的影评</h2>
              {item.relatedReviewRoutes.map((route) => (
                <button key={route} type="button" onClick={() => onNavigate(route)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#F6C177]/25 px-4 text-sm text-[#F6C177]">
                  <BookOpen size={15} aria-hidden="true" />阅读影评
                </button>
              ))}
            </section>
          )}
        </main>
        <aside className="rounded-[28px] border border-white/8 bg-white/[0.035] p-6">
          <p className="text-xs text-slate-500">来源与权利</p>
          <p className="mt-4 flex gap-3 text-sm leading-7 text-slate-400"><ShieldCheck size={17} className="mt-1 shrink-0 text-[#F6C177]" aria-hidden="true" />{item.rightsStatement}；展示范围：{item.displayScope}。来源：{item.sourceName}，核对时间：{item.sourceCheckedAt}。</p>
          <div className="mt-6 rounded-2xl border border-white/8 bg-black/15 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-200"><Layers3 size={16} aria-hidden="true" />不可变发布版本</p>
            <p className="mt-2 text-xs leading-6 text-slate-500">后续修订会形成新版本，不静默覆盖已发布投影。</p>
          </div>
        </aside>
      </div>
    </article>
  );
}

export const isCreationReviewRoute = (route: string) => route.startsWith("/creation/reviews/");
export const isCreationTopicRoute = (route: string) => route.startsWith("/creation/columns/");
