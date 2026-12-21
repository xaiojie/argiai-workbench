import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Newspaper,
  Sparkles,
  Users,
} from "lucide-react";
import { V2_PAGE_CONFIGS, type V2CatalogItem } from "../data/v2PageCatalog";

type CommunitySection = {
  id: string;
  title: string;
  description: string;
  action: string;
  icon: React.ReactNode;
  routes: string[];
};

const catalogItems = (route: string) => V2_PAGE_CONFIGS.find((page) => page.route === route)?.items ?? [];

const takeCards = (routes: string[]) => {
  const source = routes.flatMap(catalogItems);
  return source.slice(0, 5);
};

const SECTIONS: CommunitySection[] = [
  {
    id: "daily",
    title: "Argi 日报",
    description: "按日期查看每日精选、来源和关联内容。",
    action: "查看日报",
    icon: <Newspaper size={18} />,
    routes: ["/community/daily"],
  },
  {
    id: "events",
    title: "活动",
    description: "线上线下活动、专题征集与公开参与信息。",
    action: "查看活动",
    icon: <CalendarDays size={18} />,
    routes: ["/community/events"],
  },
  {
    id: "opc-spaces",
    title: "OPC 空间",
    description: "查看城市、园区与主题空间正在发生的项目和活动。",
    action: "查看空间",
    icon: <Sparkles size={18} />,
    routes: ["/community/opc"],
  },
  {
    id: "circles",
    title: "圈子",
    description: "按组织、城市与兴趣主题进入交流。",
    action: "进入圈子",
    icon: <Users size={18} />,
    routes: ["/community/circles"],
  },
  {
    id: "co-create",
    title: "共创",
    description: "围绕命题、项目和作品查看共创信息。",
    action: "查看共创",
    icon: <Lightbulb size={18} />,
    routes: ["/community/co-creation"],
  },
  {
    id: "knowledge",
    title: "知识库精选",
    description: "站内阅读精华资料，并可前往飞书知识库继续查看完整内容。",
    action: "查看资源",
    icon: <BookOpen size={18} />,
    routes: ["/community/knowledge"],
  },
  {
    id: "opportunities",
    title: "机会与 Argi 点将台",
    description: "岗位、合作和实践机会的公开信息。",
    action: "查看机会",
    icon: <BriefcaseBusiness size={18} />,
    routes: ["/community/opportunities"],
  },
];

const HERO_ROUTES = ["/community/daily", "/creation/works", "/learning/courses", "/community/events", "/capabilities/tools"];

const ContentCard = ({ item, onNavigatePath, index }: { item: V2CatalogItem; onNavigatePath: (path: string) => void; index: number }) => (
  <motion.article
    initial={{ opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.18 }}
    transition={{ delay: Math.min(index * 0.04, 0.16), duration: 0.32 }}
    className="v2-card group flex min-h-[310px] flex-col overflow-hidden rounded-[26px] border border-white/8 bg-white/[0.035]"
  >
    <button
      type="button"
      data-skip-product-interaction
      onClick={() => onNavigatePath(item.route)}
      className="relative h-40 overflow-hidden text-left"
      aria-label={`${item.type}，${item.provider}，打开${item.title}`}
    >
      <img width={1200} height={800} src={item.cover} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#010409] via-[#010409]/20 to-transparent" />
      <span className="absolute left-4 top-4 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] text-white/80 backdrop-blur-sm">{item.type}</span>
      <span className="absolute bottom-3 left-4 text-[10px] tracking-wide text-white/70">{item.provider}</span>
    </button>
    <div className="flex flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] text-[#14D1A0]">{item.statusLabel}</span>
        <span className="text-[10px] text-slate-400">{item.updatedAt}</span>
      </div>
      <h3 className="mt-3 text-lg font-semibold leading-snug text-slate-100 transition-colors group-hover:text-[#14D1A0]">{item.title}</h3>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-400">{item.summary}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {item.tags.slice(0, 3).map((tag) => <span key={tag} className="rounded-full border border-white/8 bg-white/4 px-2.5 py-1 text-[10px] text-slate-400">{tag}</span>)}
      </div>
      <button type="button" data-skip-product-interaction onClick={() => onNavigatePath(item.route)} className="mt-auto inline-flex items-center gap-1.5 pt-5 text-left text-xs font-medium text-[#14D1A0]">
        {item.action}<ArrowRight size={13} />
      </button>
    </div>
  </motion.article>
);

const Section = ({ section, onNavigatePath }: { section: CommunitySection; onNavigatePath: (path: string) => void }) => {
  const cards = useMemo(() => takeCards(section.routes), [section.routes]);
  const destination = section.routes[0];
  return (
    <section id={section.id} className="scroll-mt-24 border-t border-white/7 pt-10 md:pt-14">
      <div className="mb-6 flex flex-col justify-between gap-4 md:mb-8 md:flex-row md:items-end">
        <div className="flex min-w-0 gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/10 text-[#14D1A0]">{section.icon}</div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">{section.title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{section.description}</p>
          </div>
        </div>
        <button type="button" data-skip-product-interaction onClick={() => onNavigatePath(destination)} className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#14D1A0] hover:gap-2.5">
          {section.action}<ArrowRight size={14} />
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
        {cards.map((item, index) => <ContentCard key={`${section.id}-${item.id}-${index}`} item={item} index={index} onNavigatePath={onNavigatePath} />)}
      </div>
    </section>
  );
};

export default function CommunityPage({ isLoggedIn: _isLoggedIn, onNavigatePath }: { isLoggedIn: boolean; onNavigatePath: (path: string) => void }) {
  const heroItems = useMemo(() => HERO_ROUTES.map((route) => catalogItems(route)[0]).filter((item): item is V2CatalogItem => Boolean(item)), []);
  const [activeHero, setActiveHero] = useState(0);

  useEffect(() => {
    if (heroItems.length < 2) return;
    const timer = window.setInterval(() => setActiveHero((current) => (current + 1) % heroItems.length), 6000);
    return () => window.clearInterval(timer);
  }, [heroItems.length]);

  const hero = heroItems[activeHero] ?? heroItems[0];
  if (!hero) return null;

  return (
    <div className="mx-auto max-w-7xl pb-24">
      <section className="v2-hero gradient-mesh relative overflow-hidden rounded-[34px] border border-white/8 bg-[#07111D]/90">
        <img width={1200} height={800} src={hero.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 transition-opacity duration-700" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#010409] via-[#010409]/78 to-[#010409]/20" />
        <div className="relative flex min-h-[356px] flex-col justify-between p-6 md:min-h-[410px] md:p-10 lg:p-12">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 py-1.5 text-[10px] tracking-[0.16em] text-[#14D1A0]"><Users size={13} />Argi AI 社区</span>
          </div>
          <div className="max-w-2xl">
            <p className="text-xs text-[#14D1A0]">{hero.type} · {hero.statusLabel}</p>
            <h1 className="mt-3 text-[26px] font-semibold leading-[1.15] tracking-tight !text-white sm:text-4xl md:text-5xl">{hero.title}</h1>
            <p className="mt-4 max-w-xl text-sm leading-7 !text-white/75 md:text-base">{hero.summary}</p>
            <button type="button" data-skip-product-interaction onClick={() => onNavigatePath(hero.route)} className="mt-7 inline-flex items-center gap-2 rounded-2xl bg-[#14D1A0] px-5 py-3 text-sm font-semibold text-[#010409] shadow-[0_12px_32px_rgba(20,209,160,0.28)] transition-transform hover:scale-[1.02]">
              {hero.action}<ArrowRight size={15} />
            </button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2" aria-label="精选内容轮播">
              {heroItems.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  data-skip-product-interaction
                  onClick={() => setActiveHero(index)}
                  aria-label={`展示${item.title}`}
                  className="grid h-11 min-w-11 place-items-center rounded-xl"
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 rounded-full argi-transition ${
                      index === activeHero
                        ? "w-8 bg-[#14D1A0]"
                        : "w-2 bg-white/30 group-hover:bg-white/55"
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" data-skip-product-interaction onClick={() => setActiveHero((current) => (current - 1 + heroItems.length) % heroItems.length)} aria-label="上一条精选内容" className="grid h-11 w-11 place-items-center rounded-xl border border-white/15 bg-black/25 text-white/75 backdrop-blur-sm hover:text-[#14D1A0]"><ChevronLeft size={16} /></button>
              <button type="button" data-skip-product-interaction onClick={() => setActiveHero((current) => (current + 1) % heroItems.length)} aria-label="下一条精选内容" className="grid h-11 w-11 place-items-center rounded-xl border border-white/15 bg-black/25 text-white/75 backdrop-blur-sm hover:text-[#14D1A0]"><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-12 space-y-14 md:mt-16 md:space-y-16">
        {SECTIONS.map((section) => <Section key={section.id} section={section} onNavigatePath={onNavigatePath} />)}
      </div>
    </div>
  );
}
