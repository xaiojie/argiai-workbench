import { ArrowLeft, Bookmark, ChevronRight, Clock3, FileDown, Play, Share2 } from "lucide-react";
import { motion } from "motion/react";
import { type ContentDetailSample } from "../data/contentDetailSamples";

const kindCopy = { article: "阅读正文", video: "播放示例回放", event: "观看活动回放", document: "阅读实践文档", project: "查看项目说明", work: "观看作品" };

export default function ContentDetailPage({ item, onBack }: { item: ContentDetailSample; onBack: () => void }) {
  const isWatchable = item.kind === "video" || item.kind === "event" || item.kind === "work";
  return <article className="mx-auto max-w-6xl pb-20">
    <button data-skip-product-interaction onClick={onBack} className="mb-7 inline-flex items-center gap-2 text-xs text-slate-500 transition-colors hover:text-[#14D1A0]"><ArrowLeft size={14} /> 返回社区</button>
    <motion.header initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.025]">
      <div className="grid lg:grid-cols-[1.18fr_.82fr]">
        <div className="relative min-h-[320px] overflow-hidden lg:min-h-[430px]">
          <img width={1200} height={800} src={item.cover} alt={item.title} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#010409] via-[#010409]/25 to-transparent" />
          <span className="absolute left-6 top-6 rounded-full border border-white/20 bg-black/45 px-3 py-1 text-[10px] text-white backdrop-blur">{item.label}</span>
          {isWatchable && <span aria-label="媒体暂不可播放" role="img" className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#14D1A0]/85 text-[#010409] shadow-[0_0_35px_rgba(20,209,160,.35)]"><Play size={24} fill="currentColor" aria-hidden="true" /></span>}
          <p className="absolute bottom-5 left-6 text-[11px] font-mono text-slate-300">{isWatchable ? "示例媒体内容" : "示例阅读内容"}</p>
        </div>
        <div className="flex flex-col justify-between p-7 lg:p-9">
          <div>
            <p className="text-[10px] uppercase tracking-[.18em] text-[#14D1A0]">{item.eyebrow}</p>
            <h1 className="mt-4 text-3xl font-display font-bold leading-tight tracking-tight text-slate-100">{item.title}</h1>
            <p className="mt-5 text-sm leading-7 text-slate-400">{item.summary}</p>
          </div>
          <div className="mt-8 space-y-4 border-t border-white/8 pt-5">
            <p className="text-xs text-slate-500">{item.author} · {item.publishedAt}</p>
            <div className="flex flex-wrap gap-2">{item.tags.map(tag => <span key={tag} className="rounded-full border border-[#2B59C3]/30 bg-[#2B59C3]/15 px-2.5 py-1 text-[10px] text-[#A8C3FF]">{tag}</span>)}</div>
            <div className="flex gap-2"><button data-skip-product-interaction className="flex items-center gap-2 rounded-xl bg-[#14D1A0] px-4 py-2.5 text-xs text-[#010409]"><Bookmark size={14} /> 收藏</button><button data-skip-product-interaction className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-400"><Share2 size={14} /> 分享</button></div>
          </div>
        </div>
      </div>
    </motion.header>
    <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="space-y-7 rounded-[1.7rem] border border-white/8 bg-white/[0.018] p-6 sm:p-8">
        {isWatchable && <section className="rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/[0.035] p-5"><p className="text-[10px] uppercase tracking-widest text-[#14D1A0]">{kindCopy[item.kind]}</p><p className="mt-2 text-sm leading-6 text-slate-400">媒体内容尚未开放。你可以先阅读简介、章节和相关资料。</p></section>}
        {item.body.map((block, index) => <section key={index}>{block.heading && <h2 className="mb-3 text-xl font-display font-bold text-slate-100">{block.heading}</h2>}<p className="text-[15px] leading-8 text-slate-400">{block.text}</p></section>)}
      </div>
      <aside className="space-y-5">
        {item.chapters && <section className="rounded-[1.5rem] border border-white/8 bg-white/[0.018] p-5"><p className="text-[10px] uppercase tracking-widest text-slate-600">章节</p><div className="mt-3 space-y-1">{item.chapters.map(c => <button data-skip-product-interaction key={c.time} className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left ${c.active ? "bg-[#14D1A0]/10 text-[#14D1A0]" : "text-slate-400 hover:bg-white/5"}`}><span className="text-[10px]">{c.time}</span><span className="text-xs">{c.title}</span></button>)}</div></section>}
        <section className="rounded-[1.5rem] border border-white/8 bg-white/[0.018] p-5"><p className="text-[10px] uppercase tracking-widest text-slate-600">内容信息</p><dl className="mt-3 space-y-3">{item.facts.map(f => <div key={f.label}><dt className="text-[10px] text-slate-600">{f.label}</dt><dd className="mt-1 text-xs leading-5 text-slate-300">{f.value}</dd></div>)}</dl></section>
        {item.assets && <section className="rounded-[1.5rem] border border-white/8 bg-white/[0.018] p-5"><p className="text-[10px] uppercase tracking-widest text-slate-600">资料与关联内容</p><div className="mt-3 space-y-2">{item.assets.map(a => <button data-skip-product-interaction key={a.label} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/6 px-3 py-3 text-left hover:border-[#14D1A0]/25"><span><span className="block text-[10px] text-slate-600">{a.label}</span><span className="mt-1 block text-xs text-slate-300">{a.value}</span></span><ChevronRight size={14} className="shrink-0 text-[#14D1A0]" /></button>)}</div></section>}
        <div className="flex items-center gap-2 px-2 text-[10px] text-slate-600"><Clock3 size={12} /> {item.readLabel}</div>
      </aside>
    </div>
  </article>;
}
