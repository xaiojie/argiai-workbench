import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, FileText, Heart, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import {
  creationReferenceAssetApi,
  referenceAssetKindLabel,
  type CreationReferenceAssetKind,
  type PublishedCreationReferenceAsset,
} from "../data/creationReferenceAssetApi";

type Props = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
};

const kindAccent: Record<CreationReferenceAssetKind, { text: string; ring: string; bg: string; button: string }> = {
  AUTHOR_PROFILE: { text: "text-[#91B7FF]", ring: "border-[#2B59C3]/35", bg: "bg-[#2B59C3]/12", button: "bg-[#14D1A0] text-[#02100C]" },
  IP_ROLE: { text: "text-[#C4B8FF]", ring: "border-[#9A8CFF]/35", bg: "bg-[#9A8CFF]/12", button: "bg-[#9A8CFF] text-[#080B16]" },
  MATERIAL: { text: "text-[#F6C177]", ring: "border-[#F6C177]/35", bg: "bg-[#F6C177]/12", button: "bg-[#F6C177] text-[#1A1208]" },
};

const listTitle: Record<CreationReferenceAssetKind, string> = {
  AUTHOR_PROFILE: "从作品认识作者，也看见他们真正擅长什么",
  IP_ROLE: "认识角色，也进入他们所在的故事世界",
  MATERIAL: "先看清来源和使用范围，再决定是否使用",
};

const listIntro: Record<CreationReferenceAssetKind, string> = {
  AUTHOR_PROFILE: "这里只展示内容创作域的公开创作资料；用户身份、账号、会员等级和专业认证仍由用户系统负责。",
  IP_ROLE: "角色和世界观是可被作品引用的内容资产，需要保留来源、权利、关联作品和当前公开版本。",
  MATERIAL: "素材页先说明预览、来源、权利和访问边界；展示不等于下载、授权或交易完成。",
};

const listRoute: Record<CreationReferenceAssetKind, string> = {
  AUTHOR_PROFILE: "/creation/authors",
  IP_ROLE: "/creation/ips",
  MATERIAL: "/creation/ips",
};

export function CreationReferenceAssetListPage({ kind, onNavigate }: Props & { kind: CreationReferenceAssetKind }) {
  const [items, setItems] = useState<PublishedCreationReferenceAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("全部");
  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "auto" });
    creationReferenceAssetApi.list(kind)
      .then((data) => active && setItems(data))
      .catch((reason) => active && setError(reason instanceof Error ? reason.message : "暂时无法读取"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [kind]);
  const tags = useMemo(() => ["全部", ...Array.from(new Set(items.flatMap((item) => [...item.professionalDirections, ...item.capabilityTags])))], [items]);
  const visible = filter === "全部" ? items : items.filter((item) => [...item.professionalDirections, ...item.capabilityTags].includes(filter));
  const accent = kindAccent[kind];
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="border-b border-white/8 pb-10">
        <p className={`text-xs ${accent.text}`}>内容创作 · {referenceAssetKindLabel[kind]}</p>
        <h1 className="mt-4 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">{listTitle[kind]}</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">{listIntro[kind]}</p>
        <div aria-label="内容筛选" className="mt-8 flex flex-wrap gap-2">
          {tags.map((item) => (
            <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`min-h-11 rounded-full border px-4 text-sm ${filter === item ? `${accent.ring} ${accent.bg} ${accent.text}` : "border-white/8 bg-white/3 text-slate-400"}`}>{item}</button>
          ))}
        </div>
      </header>
      {loading && <p className="mt-10 text-sm text-slate-500">正在读取公开资料…</p>}
      {error && <p role="alert" className="mt-10 rounded-2xl border border-amber-300/20 bg-amber-300/8 p-5 text-sm text-amber-100">{error}</p>}
      {!loading && !error && (
        <section aria-label={referenceAssetKindLabel[kind]} className="mt-8 grid gap-5 md:grid-cols-2">
          {visible.map((item) => (
            <button key={item.id} type="button" onClick={() => onNavigate(item.route)} className={`group rounded-[30px] border border-white/8 bg-[#0A111D] p-7 text-left transition hover:-translate-y-1 hover:${accent.ring}`}>
              <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${accent.bg} ${accent.text}`}>
                {kind === "AUTHOR_PROFILE" ? <UserRound size={24} /> : kind === "IP_ROLE" ? <Sparkles size={24} /> : <FileText size={24} />}
              </div>
              <p className={`mt-7 text-xs ${accent.text}`}>版本 {item.versionNumber} · {referenceAssetKindLabel[item.kind]}</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">{item.title}</h2>
              <p className="mt-3 text-sm leading-7 text-slate-500">{item.summary}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[...item.professionalDirections, ...item.capabilityTags].slice(0, 4).map((tag) => <span key={tag} className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500">{tag}</span>)}
              </div>
              <p className={`mt-7 inline-flex items-center gap-2 text-sm ${accent.text}`}>查看详情 <ArrowRight size={14} aria-hidden="true" /></p>
            </button>
          ))}
        </section>
      )}
    </article>
  );
}

export function CreationReferenceAssetDetailPage({ config, onNavigate, kind }: Props & { kind: CreationReferenceAssetKind }) {
  const slug = config.route.split("/").filter(Boolean).at(-1) ?? "";
  const [item, setItem] = useState<PublishedCreationReferenceAsset | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "auto" });
    creationReferenceAssetApi.detail(slug, kind)
      .then((data) => active && setItem(data))
      .catch((reason) => active && setError(reason instanceof Error ? reason.message : "暂时无法读取"))
    return () => { active = false; };
  }, [slug, kind]);
  if (error) return <p role="alert" className="mx-auto max-w-3xl rounded-2xl border border-amber-300/20 bg-amber-300/8 p-6 text-sm text-amber-100">引用资产当前不可查看：{error}</p>;
  if (!item) return <p className="mx-auto max-w-3xl text-sm text-slate-500">正在读取公开资料…</p>;
  const accent = kindAccent[item.kind];
  const actionText = item.kind === "AUTHOR_PROFILE" ? "关注作者" : item.kind === "IP_ROLE" ? "收藏角色" : "收藏素材";
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <button type="button" onClick={() => onNavigate(listRoute[item.kind])} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} aria-hidden="true" />返回{referenceAssetKindLabel[item.kind]}
      </button>
      <header className={`relative mt-5 overflow-hidden rounded-[34px] border ${accent.ring} bg-[#08101C] p-7 md:p-12`}>
        <div className="relative grid gap-8 md:grid-cols-[104px_minmax(0,1fr)]">
          <div className={`flex h-24 w-24 items-center justify-center rounded-[28px] ${accent.bg} text-3xl font-semibold ${accent.text}`}>{item.title.slice(0, 1)}</div>
          <div>
            <p className={`text-xs ${accent.text}`}>{referenceAssetKindLabel[item.kind]} · 版本 {item.versionNumber}</p>
            <h1 className="mt-5 text-5xl font-semibold text-white md:text-7xl">{item.title}</h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{item.summary}</p>
            <div className="mt-7 flex flex-wrap gap-2">
              {[...item.professionalDirections, ...item.capabilityTags].map((tag) => <span key={tag} className={`rounded-full border ${accent.ring} ${accent.bg} px-3 py-1.5 text-xs ${accent.text}`}>{tag}</span>)}
            </div>
            {item.kind === "AUTHOR_PROFILE" && <p className="mt-5 rounded-2xl border border-white/8 bg-white/4 p-4 text-xs leading-6 text-slate-400">这是内容创作域的公开创作资料投影。用户身份、账号、会员等级、专业认证和权限事实不在这里保存或授予。</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" onClick={() => setSaved((value) => !value)} aria-pressed={saved} className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold ${saved ? `border ${accent.ring} ${accent.bg} ${accent.text}` : accent.button}`}>
                {item.kind === "AUTHOR_PROFILE" ? <Heart size={16} fill={saved ? "currentColor" : "none"} /> : <Bookmark size={16} fill={saved ? "currentColor" : "none"} />}
                {saved ? "已保存到此设备" : actionText}
              </button>
            </div>
          </div>
        </div>
      </header>
      <div className="grid gap-12 pt-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="space-y-12">
          <section aria-labelledby="related-works">
            <p className={`text-xs ${accent.text}`}>关联作品</p>
            <h2 id="related-works" className="mt-3 text-3xl font-semibold text-slate-100">从作品回看这项资料</h2>
            <div className="mt-7 grid gap-4 md:grid-cols-2">
              {item.relatedWorks.map((work) => (
                <button key={work} type="button" onClick={() => onNavigate("/creation/works/seventh-recruit")} className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6 text-left hover:border-[#14D1A0]/30">
                  <h3 className="text-xl font-semibold text-slate-100">{work}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-500">作品引用固定到当前资产版本；资产失效或版本变化时需要重新复核。</p>
                </button>
              ))}
            </div>
          </section>
          <section aria-labelledby="rights">
            <p className={`text-xs ${accent.text}`}>来源与展示范围</p>
            <h2 id="rights" className="mt-3 text-3xl font-semibold text-slate-100">公开展示前先看清边界</h2>
            <p className="mt-5 flex gap-3 rounded-[24px] border border-white/8 bg-white/[0.025] p-6 text-sm leading-7 text-slate-300"><ShieldCheck className={`mt-1 shrink-0 ${accent.text}`} size={18} />{item.rightsStatement}；展示范围：{item.displayScope}。来源：{item.sourceName}，核对时间：{item.sourceCheckedAt}。</p>
          </section>
        </main>
        <aside className="rounded-[28px] border border-white/8 bg-white/4 p-6">
          <p className="text-xs text-slate-500">公开版本</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">版本 {item.versionNumber}</p>
          <p className="mt-4 text-sm leading-7 text-slate-500">审核只决定这份公开资料是否展示，不代表身份认证、版权核验完成或合作达成。</p>
          <a href={item.sourceUrl} target="_blank" rel="noreferrer" className={`mt-6 inline-flex min-h-11 items-center gap-2 text-sm ${accent.text}`}>查看来源说明 <ArrowRight size={14} /></a>
        </aside>
      </div>
    </article>
  );
}
