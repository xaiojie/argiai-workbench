import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Eye,
  Heart,
  Quote,
  Trophy,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Critic = {
  slug: string;
  name: string;
  type: "个人影评人" | "观影小组";
  intro: string;
  source: string;
  directions: string[];
  recommendations: { title: string; reason: string; route: string }[];
  reviews: {
    title: string;
    work: string;
    summary: string;
    body: string;
    route: string;
  }[];
  contest?: { title: string; role: string; route: string };
  activity?: { title: string; route: string };
};

const critics: Critic[] = [
  {
    slug: "chenxi",
    name: "陈曦",
    type: "个人影评人",
    intro:
      "关注 AI 影像叙事、角色完整度和观看体验，倾向从人物选择而非技术炫技判断作品。",
    source: "社区公开评议",
    directions: ["影像叙事", "角色完整度", "AI短剧"],
    recommendations: [
      {
        title: "机器人社团的第七次招新",
        reason: "失败不是笑点终点，而是人物关系真正开始的地方。",
        route: "/creation/works/seventh-recruit",
      },
      {
        title: "最后一班通往蓝海的列车",
        reason: "角色设定与城市声音形成了可以继续发展的叙事关系。",
        route: "/creation/works/last-train",
      },
    ],
    reviews: [
      {
        title: "技术退到人物身后，故事才真正开始",
        work: "机器人社团的第七次招新",
        summary:
          "这部作品最有效的地方，不是机器人能做什么，而是成员如何重新理解合作。",
        body: "作品把失败演示留在前景，却没有让技术问题盖过人物选择。社员之间的分歧、犹豫和再次尝试，构成了更可信的成长线。",
        route: "/creation/works/seventh-recruit",
      },
      {
        title: "声音让城市拥有了记忆",
        work: "最后一班通往蓝海的列车",
        summary: "列车、录音和角色遗失的记忆共同组成了这套世界观的入口。",
        body: "声音不是装饰，而是推动角色行动的线索。后续如果继续保持声音来源与人物关系的一致性，这个世界会更有辨识度。",
        route: "/creation/works/last-train",
      },
    ],
    contest: {
      title: "2026年8月作品月赛",
      role: "参与叙事方向公开评议",
      route: "/creation/contests/august-city",
    },
  },
  {
    slug: "suyu",
    name: "苏屿",
    type: "个人影评人",
    intro:
      "关注短片节奏、视觉风格和青年表达，习惯从镜头选择与观看情绪分析作品。",
    source: "社区公开专栏",
    directions: ["视觉表达", "短片节奏", "青年故事"],
    recommendations: [
      {
        title: "迷失数字城：第一支预告",
        reason: "视觉情绪明确，但最值得继续的是青年人物的真实处境。",
        route: "/creation/works/v1-2",
      },
    ],
    reviews: [
      {
        title: "城市视觉之外，还需要人物留下来",
        work: "迷失数字城：第一支预告",
        summary: "预告建立了气氛，也提出了人物为什么留在这座城市的问题。",
        body: "色彩和运动镜头构成了明显的城市感，下一步更重要的是让人物选择成为镜头变化的理由。",
        route: "/creation/works/v1-2",
      },
    ],
  },
  {
    slug: "jihe",
    name: "几何",
    type: "个人影评人",
    intro:
      "从技术使用、创作伦理和作品完成度展开评议，尤其关注来源、授权与表达责任。",
    source: "社区公开评议",
    directions: ["技术伦理", "作品完成度", "来源说明"],
    recommendations: [
      {
        title: "晨曦：一个数字角色的表达练习",
        reason: "角色表达与 AI 辅助边界说明得比较清楚。",
        route: "/creation/works/v1-4",
      },
    ],
    reviews: [
      {
        title: "说明工具参与，才能讨论作者选择",
        work: "晨曦：一个数字角色的表达练习",
        summary: "作品公开 AI 辅助方式后，观众才有条件理解哪些选择来自作者。",
        body: "透明说明不是附加负担，而是作品的一部分。它让观众能够区分角色设定、视觉生成和最终编辑之间的责任。",
        route: "/creation/works/v1-4",
      },
    ],
  },
  {
    slug: "nanshan",
    name: "南山观影组",
    type: "观影小组",
    intro:
      "围绕 AI 短剧和互动内容组织公开观影讨论，把作品、作者和现场交流放在同一场活动中。",
    source: "社区公开小组",
    directions: ["观影讨论", "AI短剧", "深圳"],
    recommendations: [
      {
        title: "机器人社团的第七次招新",
        reason: "适合围绕校园、技术与合作展开现场讨论。",
        route: "/creation/works/seventh-recruit",
      },
    ],
    reviews: [
      {
        title: "一次观影之后，大家真正讨论了什么",
        work: "机器人社团的第七次招新",
        summary: "现场讨论集中在失败、协作和校园经验，而不只是生成工具。",
        body: "不同背景的参与者对社团成员的选择有不同判断，这种分歧让作品拥有了继续修改的具体方向。",
        route: "/creation/works/seventh-recruit",
      },
    ],
    activity: {
      title: "高校 AI 创作夜",
      route: "/community/events/campus-night",
    },
  },
];

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]";
export const isCreationCriticRoute = (route: string) =>
  route.startsWith("/creation/critics/");

export function CreationCriticListPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [direction, setDirection] = useState("全部");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  const directions = ["全部", "影像叙事", "视觉表达", "技术伦理", "观影讨论"];
  const visible = useMemo(
    () =>
      direction === "全部"
        ? critics
        : critics.filter((critic) => critic.directions.includes(direction)),
    [direction],
  );
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="border-b border-white/8 pb-10">
        <p className="text-xs text-[#F6C177]">内容创作</p>
        <h1 className="mt-4 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          从有依据的评论里，找到值得看的作品
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
          查看影评人的公开推荐、完整评论和参与过的作品讨论。
        </p>
        <div aria-label="评议方向" className="mt-8 flex flex-wrap gap-2">
          {directions.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={direction === item}
              onClick={() => setDirection(item)}
              className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177] ${direction === item ? "border-[#F6C177]/40 bg-[#F6C177]/12 text-[#F6C177]" : "border-white/8 bg-white/3 text-slate-400"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </header>
      <section
        aria-label="影评人及观影小组"
        className="mt-8 grid gap-5 md:grid-cols-2"
      >
        {visible.map((critic) => (
          <button
            key={critic.slug}
            type="button"
            onClick={() => onNavigate(`/creation/critics/${critic.slug}`)}
            className="group rounded-[30px] border border-white/8 bg-[#0A111D] p-7 text-left hover:border-[#F6C177]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/10 text-xl font-semibold text-[#F6C177]">
              {critic.name.slice(0, 1)}
            </div>
            <p className="mt-7 text-xs text-[#F6C177]">{critic.type}</p>
            <h2 className="mt-3 text-2xl font-semibold text-slate-100">
              {critic.name}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-500">
              {critic.intro}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {critic.directions.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/8 bg-white/3 px-3 py-1 text-xs text-slate-500"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div className="mt-7 flex items-center justify-between border-t border-white/8 pt-5 text-xs">
              <span className="text-slate-500">
                {critic.reviews.length} 篇公开评论
              </span>
              <span className="inline-flex items-center gap-2 text-[#F6C177]">
                查看主页 <ArrowRight size={13} aria-hidden="true" />
              </span>
            </div>
          </button>
        ))}
      </section>
    </article>
  );
}

export function CreationCriticDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const slug = config.route.split("/").filter(Boolean).at(-1) ?? "chenxi";
  const critic = critics.find((item) => item.slug === slug) ?? critics[0];
  const key = `argi-v8-critic-follow:${critic.slug}`;
  const [followed, setFollowed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setFollowed(window.localStorage.getItem(key) === "1");
    setExpanded(null);
  }, [key]);
  const toggleFollow = () => {
    const next = !followed;
    setFollowed(next);
    window.localStorage.setItem(key, next ? "1" : "0");
  };
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <button
        type="button"
        onClick={() => onNavigate("/creation/critics")}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回影评专栏
      </button>
      <header className="relative mt-5 overflow-hidden rounded-[34px] border border-[#F6C177]/18 bg-[#0A0E17] p-7 md:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_20%,rgba(246,193,119,0.18),transparent_40%)]" />
        <div className="relative grid gap-8 md:grid-cols-[100px_minmax(0,1fr)]">
          <div className="flex h-24 w-24 items-center justify-center rounded-[28px] border border-[#F6C177]/25 bg-[#F6C177]/10 text-3xl font-semibold text-[#F6C177]">
            {critic.name.slice(0, 1)}
          </div>
          <div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#F6C177]/25 bg-[#F6C177]/8 px-3 py-1.5 text-xs text-[#F6C177]">
                {critic.type}
              </span>
              {critic.directions.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400"
                >
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="mt-6 text-5xl font-semibold text-white md:text-7xl">
              {critic.name}
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">
              {critic.intro}
            </p>
            <p className="mt-3 text-sm text-slate-500">来源：{critic.source}</p>
            <button
              type="button"
              onClick={toggleFollow}
              aria-pressed={followed}
              className={`${buttonClass} mt-8 ${followed ? "border border-[#F6C177]/35 bg-[#F6C177]/10 text-[#F6C177]" : "bg-[#F6C177] text-[#1A1208]"}`}
            >
              <Heart
                size={16}
                fill={followed ? "currentColor" : "none"}
                aria-hidden="true"
              />
              {followed
                ? "已关注"
                : `关注${critic.type === "观影小组" ? "小组" : "影评人"}`}
            </button>
          </div>
        </div>
      </header>
      <div className="space-y-16 pt-14">
        <section aria-labelledby="critic-recommends">
          <p className="text-xs text-[#F6C177]">推荐作品</p>
          <h2
            id="critic-recommends"
            className="mt-3 text-3xl font-semibold text-slate-100"
          >
            为什么值得看
          </h2>
          <div className="mt-7 grid gap-4 md:grid-cols-2">
            {critic.recommendations.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group rounded-[26px] border border-white/8 bg-white/[0.025] p-6 text-left hover:border-[#F6C177]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
              >
                <Eye size={18} className="text-[#F6C177]" aria-hidden="true" />
                <h3 className="mt-5 text-xl font-semibold text-slate-100 group-hover:text-[#F6C177]">
                  {item.title}
                </h3>
                <p className="mt-4 font-serif text-sm italic leading-7 text-slate-400">
                  “{item.reason}”
                </p>
                <span className="mt-6 inline-flex items-center gap-2 text-xs text-[#F6C177]">
                  查看作品 <ArrowRight size={13} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
        <section
          aria-labelledby="critic-reviews"
          className="border-t border-white/8 pt-12"
        >
          <p className="text-xs text-[#F6C177]">公开评论</p>
          <h2
            id="critic-reviews"
            className="mt-3 text-3xl font-semibold text-slate-100"
          >
            评论与判断依据
          </h2>
          <div className="mt-7 space-y-4">
            {critic.reviews.map((review) => {
              const open = expanded === review.title;
              return (
                <article
                  key={review.title}
                  className="rounded-[26px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
                >
                  <Quote
                    size={18}
                    className="text-[#F6C177]"
                    aria-hidden="true"
                  />
                  <p className="mt-5 text-xs text-slate-500">
                    评论作品：{review.work}
                  </p>
                  <h3 className="mt-3 text-2xl font-semibold text-slate-100">
                    {review.title}
                  </h3>
                  <p className="mt-4 text-sm leading-7 text-slate-400">
                    {review.summary}
                  </p>
                  {open && (
                    <p className="mt-4 border-t border-white/8 pt-5 text-sm leading-8 text-slate-300">
                      {review.body}
                    </p>
                  )}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setExpanded(open ? null : review.title)}
                      className="min-h-11 text-sm text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
                    >
                      {open ? "收起全文" : "阅读全文"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(review.route)}
                      className="min-h-11 text-sm text-slate-400 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
                    >
                      查看评论作品
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        {critic.contest && (
          <section
            aria-labelledby="critic-contest"
            className="border-t border-white/8 pt-12"
          >
            <Trophy size={19} className="text-[#F6C177]" aria-hidden="true" />
            <p className="mt-4 text-xs text-[#F6C177]">参与月赛</p>
            <h2
              id="critic-contest"
              className="mt-3 text-2xl font-semibold text-slate-100"
            >
              {critic.contest.title}
            </h2>
            <p className="mt-3 text-sm text-slate-500">{critic.contest.role}</p>
            <button
              type="button"
              onClick={() => onNavigate(critic.contest!.route)}
              className="mt-5 min-h-11 text-sm text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
            >
              查看相关月赛
            </button>
          </section>
        )}
        {critic.activity && (
          <section
            aria-labelledby="critic-activity"
            className="border-t border-white/8 pt-12"
          >
            <BookOpen size={19} className="text-[#F6C177]" aria-hidden="true" />
            <p className="mt-4 text-xs text-[#F6C177]">公开活动</p>
            <h2
              id="critic-activity"
              className="mt-3 text-2xl font-semibold text-slate-100"
            >
              {critic.activity.title}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(critic.activity!.route)}
              className="mt-5 min-h-11 text-sm text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6C177]"
            >
              查看活动
            </button>
          </section>
        )}
      </div>
      <p className="mt-14 rounded-[24px] border border-white/8 bg-white/[0.025] p-6 text-xs leading-6 text-slate-500">
        关注只保存在此设备。页面只展示公开评论与来源，不代表平台认证、评委身份或外部账号已经核验。
      </p>
    </article>
  );
}
