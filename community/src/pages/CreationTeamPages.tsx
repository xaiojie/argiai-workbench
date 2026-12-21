import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Heart,
  Sparkles,
  UsersRound,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Team = {
  slug: string;
  name: string;
  type: "固定工作室" | "临时项目团队" | "作者团队";
  direction: string;
  intro: string;
  relationship: string;
  specialties: string[];
  works: { title: string; role: string; route: string }[];
  members: { name: string; role: string; route?: string }[];
  project?: { title: string; note: string; route: string };
  contest?: { title: string; result: string; route: string };
};

const teams: Team[] = [
  {
    slug: "starlight",
    name: "星光制作组",
    type: "固定工作室",
    direction: "影像制作",
    intro: "从故事策划、视觉到声音完成短片制作，关注人物和城市的叙事关系。",
    relationship:
      "作为持续合作的制作小组出现在已公开作品中，团队主页只汇集这些已建立的作品和分工关系。",
    specialties: ["短片制作", "视觉叙事", "声音设计"],
    works: [
      {
        title: "最后一班通往蓝海的列车",
        role: "影像、声音与后期",
        route: "/creation/works/last-train",
      },
      {
        title: "迷失数字城：第一支预告",
        role: "视觉概念与预告制作",
        route: "/creation/works/v1-2",
      },
    ],
    members: [
      { name: "林言", role: "故事策划", route: "/creation/authors/linyan" },
      { name: "周言", role: "视觉编辑", route: "/creation/authors/zhouyan" },
      { name: "小屿", role: "声音与后期", route: "/creation/authors/xiaoyu" },
    ],
    contest: {
      title: "2026年8月作品月赛",
      result: "参与城市记忆主题作品制作",
      route: "/creation/contests/august-city",
    },
  },
  {
    slug: "bluehour",
    name: "蓝调时刻",
    type: "固定工作室",
    direction: "影像与音乐",
    intro: "以城市采样、音乐短片和后期制作建立持续的视听风格。",
    relationship:
      "团队与城市影像和声音作品建立长期制作关系，不代替每件作品中作者的独立署名。",
    specialties: ["城市影像", "音乐短片", "后期制作"],
    works: [
      {
        title: "城市节奏 Vol.1",
        role: "音乐、采样与后期",
        route: "/creation/works/v1-3",
      },
      {
        title: "迷失数字城：第一支预告",
        role: "声音氛围与调色",
        route: "/creation/works/v1-2",
      },
    ],
    members: [
      { name: "周言", role: "视觉编辑", route: "/creation/authors/zhouyan" },
      { name: "墨然", role: "音乐与声音", route: "/creation/authors/moran" },
    ],
  },
  {
    slug: "campus-film",
    name: "校园AI短片共创组",
    type: "临时项目团队",
    direction: "短片共创",
    intro:
      "围绕校园机器人故事的短片试作，由故事、视觉、声音和制作参与者临时组成。",
    relationship:
      "团队随共创项目建立，分工、成果和可见范围以该项目为准；项目结束后不自动变成固定工作室。",
    specialties: ["校园故事", "项目共创", "短片实践"],
    works: [
      {
        title: "机器人社团的第七次招新",
        role: "项目故事与试片准备",
        route: "/creation/works/seventh-recruit",
      },
    ],
    members: [
      { name: "林言", role: "故事与剧本", route: "/creation/authors/linyan" },
      { name: "周言", role: "视觉与分镜", route: "/creation/authors/zhouyan" },
      { name: "小屿", role: "声音与剪辑", route: "/creation/authors/xiaoyu" },
    ],
    project: {
      title: "《城市里的第一台机器人》故事共创",
      note: "先查看这个校园机器人故事的发起方、当前内容、参与条件与成果归属。",
      route: "/community/co-creation/campus-lab",
    },
  },
  {
    slug: "story-room",
    name: "未来故事室",
    type: "作者团队",
    direction: "故事开发",
    intro: "围绕科幻、机器人与数字人题材共同开发故事和角色。",
    relationship:
      "作者团队记录共同开发和接龙中的实际分工，每位作者的独立作品与专业方向仍回到各自主页。",
    specialties: ["科幻故事", "角色开发", "命题接龙"],
    works: [
      {
        title: "机器人社团的第七次招新",
        role: "故事开发与修订",
        route: "/creation/works/seventh-recruit",
      },
      {
        title: "最后一班通往蓝海的列车",
        role: "世界观与角色开发",
        route: "/creation/works/last-train",
      },
    ],
    members: [
      {
        name: "林言",
        role: "作者与故事策划",
        route: "/creation/authors/linyan",
      },
      {
        name: "墨然",
        role: "作者与声音叙事",
        route: "/creation/authors/moran",
      },
    ],
    project: {
      title: "机器人社团故事接龙",
      note: "查看已完成前文、下一段线索和参与签名。",
      route: "/creation/relay/robot-club",
    },
  },
];

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6A85F]";

export const isCreationTeamRoute = (route: string) =>
  route.startsWith("/creation/authors/");

export function CreationTeamDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const slug = config.route.split("/").filter(Boolean).at(-1) ?? "starlight";
  const team = teams.find((item) => item.slug === slug) ?? teams[0];
  const key = `argi-v8-team-follow:${team.slug}`;
  const [followed, setFollowed] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setFollowed(window.localStorage.getItem(key) === "1");
    setNotice("");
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
        onClick={() => window.history.back()}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#F6A85F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6A85F]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回上一页
      </button>

      <header className="relative mt-5 overflow-hidden rounded-[36px] border border-[#F6A85F]/20 bg-[#120D0A] p-7 md:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_18%,rgba(246,168,95,0.22),transparent_43%),radial-gradient(circle_at_8%_90%,rgba(185,101,47,0.13),transparent_36%)]" />
        <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end">
          <div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-[#F6A85F]/30 bg-[#F6A85F]/10 px-3 py-1.5 text-[#F6A85F]">
                {team.type}
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-slate-300">
                {team.direction}
              </span>
            </div>
            <h1 className="mt-7 text-balance text-5xl font-semibold text-white md:text-7xl">
              {team.name}
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
              {team.intro}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                aria-pressed={followed}
                onClick={toggleFollow}
                className={`${buttonClass} ${followed ? "border border-[#F6A85F]/40 bg-[#F6A85F]/10 text-[#F6A85F]" : "bg-[#F6A85F] text-[#1B0C03]"}`}
              >
                <Heart
                  size={16}
                  fill={followed ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {followed ? "已关注团队" : "关注团队"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setNotice("合作联系尚未开放，当前没有发送信息或创建申请。")
                }
                className={`${buttonClass} border border-white/12 bg-white/5 text-white hover:bg-white/10`}
              >
                了解合作方式
              </button>
            </div>
            {notice && (
              <p
                role="status"
                className="mt-4 text-sm leading-7 text-[#F6C177]"
              >
                {notice}
              </p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-[26px] border border-white/8 bg-black/20 p-5">
            <div className="rounded-2xl bg-white/[0.035] p-4">
              <dt className="text-xs text-slate-500">公开作品</dt>
              <dd className="mt-2 text-2xl font-semibold text-white">
                {team.works.length}
              </dd>
            </div>
            <div className="rounded-2xl bg-white/[0.035] p-4">
              <dt className="text-xs text-slate-500">公开成员</dt>
              <dd className="mt-2 text-2xl font-semibold text-white">
                {team.members.length}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <section
        aria-labelledby="team-relation"
        className="mt-14 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]"
      >
        <div>
          <p className="text-xs text-[#F6A85F]">团队关系</p>
          <h2
            id="team-relation"
            className="mt-3 text-3xl font-semibold text-slate-100"
          >
            {team.type === "临时项目团队"
              ? "团队从项目中形成"
              : "用作品说明合作方式"}
          </h2>
        </div>
        <div className="rounded-[28px] border border-white/8 bg-white/[0.025] p-7">
          <BriefcaseBusiness
            size={20}
            className="text-[#F6A85F]"
            aria-hidden="true"
          />
          <p className="mt-5 text-sm leading-8 text-slate-400">
            {team.relationship}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {team.specialties.map((item) => (
              <span
                key={item}
                className="rounded-full border border-white/8 bg-white/4 px-3 py-1.5 text-xs text-slate-300"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {team.project && (
        <section
          aria-labelledby="team-project"
          className="mt-16 rounded-[32px] border border-[#F6A85F]/18 bg-[#F6A85F]/[0.055] p-7 md:p-9"
        >
          <p className="text-xs text-[#F6A85F]">关联项目</p>
          <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <h2
                id="team-project"
                className="text-3xl font-semibold text-slate-100"
              >
                {team.project.title}
              </h2>
              <p className="mt-4 text-sm leading-7 text-slate-400">
                {team.project.note}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(team.project!.route)}
              className={`${buttonClass} bg-[#F6A85F] text-[#1B0C03]`}
            >
              查看关联项目 <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="team-works" className="mt-16">
        <p className="text-xs text-[#F6A85F]">团队作品</p>
        <h2
          id="team-works"
          className="mt-3 text-3xl font-semibold text-slate-100"
        >
          从公开作品看具体分工
        </h2>
        <div className="mt-7 grid gap-4 md:grid-cols-2">
          {team.works.map((work, index) => (
            <button
              key={work.route}
              type="button"
              aria-label={`查看作品：${work.title}`}
              onClick={() => onNavigate(work.route)}
              className="group rounded-[28px] border border-white/8 bg-white/[0.025] p-7 text-left hover:border-[#F6A85F]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6A85F]"
            >
              <span className="text-4xl font-semibold text-white/10">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-8 text-2xl font-semibold text-slate-100 group-hover:text-[#F6A85F]">
                {work.title}
              </h3>
              <p className="mt-3 text-sm leading-7 text-slate-500">
                {work.role}
              </p>
              <span className="mt-6 inline-flex items-center gap-2 text-xs text-[#F6A85F]">
                查看作品 <ArrowRight size={13} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="team-members"
        className="mt-16 border-t border-white/8 pt-14"
      >
        <p className="text-xs text-[#F6A85F]">成员与分工</p>
        <h2
          id="team-members"
          className="mt-3 text-3xl font-semibold text-slate-100"
        >
          每个名字都对应明确贡献
        </h2>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {team.members.map((member) => {
            const content = (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F6A85F]/10 text-[#F6A85F]">
                  <UsersRound size={19} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-xl font-semibold text-slate-100">
                  {member.name}
                </h3>
                <p className="mt-2 text-sm text-slate-500">{member.role}</p>
              </>
            );
            return member.route ? (
              <button
                key={`${member.name}-${member.role}`}
                type="button"
                aria-label={`查看${member.name}的作者主页`}
                onClick={() => onNavigate(member.route!)}
                className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6 text-left hover:border-[#F6A85F]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F6A85F]"
              >
                {content}
              </button>
            ) : (
              <div
                key={`${member.name}-${member.role}`}
                className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6"
              >
                {content}
              </div>
            );
          })}
        </div>
      </section>

      {team.contest && (
        <section
          aria-labelledby="team-contest"
          className="mt-16 border-t border-white/8 pt-14"
        >
          <div className="rounded-[28px] border border-white/8 bg-white/[0.025] p-7 md:flex md:items-center md:justify-between md:gap-8">
            <div>
              <Sparkles
                size={20}
                className="text-[#F6A85F]"
                aria-hidden="true"
              />
              <p className="mt-5 text-xs text-slate-500">参与的月赛</p>
              <h2
                id="team-contest"
                className="mt-2 text-2xl font-semibold text-slate-100"
              >
                {team.contest.title}
              </h2>
              <p className="mt-3 text-sm text-slate-500">
                {team.contest.result}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(team.contest!.route)}
              className={`${buttonClass} mt-6 border border-white/12 bg-white/5 text-white md:mt-0`}
            >
              查看月赛 <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      <p className="mt-12 max-w-3xl text-xs leading-6 text-slate-600">
        关注只保存在此设备。页面展示公开作品与项目中的团队关系，不代表已经建立真实合作。
      </p>
    </article>
  );
}
