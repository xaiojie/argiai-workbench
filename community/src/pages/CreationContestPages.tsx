import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock3,
  Film,
  FileText,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type ContestStage =
  | "即将开始"
  | "征集中"
  | "Argi初选"
  | "人工复选"
  | "影评人评审"
  | "社区投票"
  | "本地结果预览"
  | "已结束";

type Contest = {
  slug: string;
  title: string;
  theme: string;
  stage: ContestStage;
  period: string;
  entries: string;
  description: string;
  accent: string;
  ruleVersion: string;
  dataNature?: "LOCAL_SYNTHETIC";
};

type ContestEntry = {
  slug: string;
  title: string;
  author: string;
  type: string;
  note: string;
  sourceVersion: string;
  entryStatus: string;
  route: string;
};

const contests: Contest[] = [
  {
    slug: "august-city",
    title: "2026年8月作品月赛",
    theme: "AI 与我的城市",
    stage: "本地结果预览",
    period: "8月1日—8月28日",
    entries: "3件本地合成参赛记录",
    description:
      "围绕城市生活、AI工具和人的协作关系，查看本期规则、参赛作品、评审过程和结果投影。",
    accent: "from-[#2B59C3]/35 via-[#9A8CFF]/16 to-transparent",
    ruleVersion: "2026-08-v1",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    slug: "campus-story",
    title: "校园故事作品月赛",
    theme: "人与AI一起成长",
    stage: "即将开始",
    period: "时间待公布",
    entries: "征集尚未开始",
    description:
      "围绕校园生活、学习和创作，记录人与AI共同完成一件事的过程。",
    accent: "from-[#14D1A0]/25 via-[#2B59C3]/14 to-transparent",
    ruleVersion: "pending",
  },
  {
    slug: "robot-future",
    title: "机器人与未来生活",
    theme: "人与机器人的日常",
    stage: "已结束",
    period: "本期已结束",
    entries: "历史展示",
    description:
      "从真实生活出发，想象机器人进入家庭、学校与公共空间后的新关系。",
    accent: "from-[#F6C177]/22 via-[#9A8CFF]/12 to-transparent",
    ruleVersion: "archive",
  },
  {
    slug: "ai-culture",
    title: "AI文化短片季",
    theme: "技术之外的人与文化",
    stage: "影评人评审",
    period: "9月5日结束评议",
    entries: "评审中",
    description:
      "关注作品的独立表达、叙事完整度与文化观察，而不是工具展示。",
    accent: "from-[#F07178]/20 via-[#2B59C3]/14 to-transparent",
    ruleVersion: "2026-09-draft",
  },
];

const entries: ContestEntry[] = [
  {
    slug: "seventh-recruit",
    title: "机器人社团的第七次招新",
    author: "林言",
    type: "剧本",
    note: "一次失败演示之后，社团成员重新理解人与机器人协作的边界。",
    sourceVersion: "work-v3",
    entryStatus: "已进入结果投影",
    route: "/creation/works/seventh-recruit",
  },
  {
    slug: "last-train",
    title: "最后一班通往蓝海的列车",
    author: "星光制作组",
    type: "AI短剧",
    note: "城市记忆与一次短暂同行，适合评估叙事完整度与角色关系。",
    sourceVersion: "work-v2",
    entryStatus: "影评人评审完成",
    route: "/creation/works/last-train",
  },
  {
    slug: "v1-3",
    title: "城市节奏 Vol.1",
    author: "许音",
    type: "声音作品",
    note: "采集城市声音并重新组织日常节奏，适合评估制作与配音方向。",
    sourceVersion: "work-v1",
    entryStatus: "社区投票完成",
    route: "/creation/works/v1-3",
  },
];

const awards = ["最佳作者", "最佳 IP/角色", "最佳制作", "最佳配音", "最佳人气"];

const stageCards = [
  {
    label: "规则冻结",
    note: "赛期开始前固定主题、奖项、阶段、投票资格和结果发布方式。",
    done: true,
  },
  {
    label: "作品报名",
    note: "作品只保存 受控引用和固定版本；撤回后不再进入后续评审。",
    done: true,
  },
  {
    label: "Argi初选",
    note: "按主题、完整度和基础权利说明形成候选，不代表最终结果。",
    done: true,
  },
  {
    label: "人工复选",
    note: "运营复核参赛资格、作品状态、作者和来源说明。",
    done: true,
  },
  {
    label: "影评人评审",
    note: "评审席位只给出本期公开评议维度，不在页面伪造真实评委身份。",
    done: true,
  },
  {
    label: "社区投票",
    note: "每名用户每期按规则投票；重复投票和阶段越权失败关闭。",
    done: true,
  },
  {
    label: "结果发布",
    note: "结果为不可变投影；当前仅展示本地合成预览。",
    done: true,
  },
];

const syntheticResult = {
  dataNature: "LOCAL_SYNTHETIC",
  version: "result-v1",
  publishedAt: "本地合成发布预览",
  winners: [
    {
      award: "最佳作者",
      work: entries[0],
      reason: "作品主题、角色动机和协作关系表达完整。",
      voteReceipt: "synthetic-vote-001",
    },
    {
      award: "最佳 IP/角色",
      work: entries[1],
      reason: "角色关系和城市记忆线索具备继续延展空间。",
      voteReceipt: "synthetic-vote-002",
    },
    {
      award: "最佳制作",
      work: entries[2],
      reason: "声音采样与节奏组织形成清晰的作品完成度。",
      voteReceipt: "synthetic-vote-003",
    },
  ],
};

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]";

export const isCreationContestRoute = (route: string) =>
  route.startsWith("/creation/contests/");

const ContestBack = ({
  onNavigate,
  label = "返回作品月赛",
  target = "/creation/contests",
}: {
  onNavigate: (path: string) => void;
  label?: string;
  target?: string;
}) => (
  <button
    type="button"
    data-skip-product-interaction
    onClick={() => onNavigate(target)}
    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
  >
    <ArrowLeft size={15} aria-hidden="true" />
    {label}
  </button>
);

function ContestNotice() {
  return (
    <div className="rounded-[24px] border border-[#F6C177]/18 bg-[#F6C177]/8 p-5">
      <p className="text-xs font-semibold text-[#F6C177]">
        本地合成预览（LOCAL_SYNTHETIC）
      </p>
      <p className="mt-2 text-sm leading-7 text-slate-400">
        这里用于验证赛期、参赛、评审、投票规则和结果发布链路；不代表真实票数、真实评审人、真实获奖或公开发布。
      </p>
    </div>
  );
}

export function CreationContestListPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [stage, setStage] = useState("全部");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  const visible = useMemo(
    () =>
      stage === "全部"
        ? contests
        : contests.filter((contest) => contest.stage === stage),
    [stage],
  );
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-16">
      <header className="border-b border-white/8 pb-10">
        <p className="text-xs font-medium text-[#14D1A0]">内容创作</p>
        <h1 className="mt-4 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          作品月赛
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
          按赛期查看命题、参赛作品、评审阶段、社区投票规则和结果公布页。作品、作者和素材始终回到各自原详情。
        </p>
        <div aria-label="月赛阶段筛选" className="mt-8 flex flex-wrap gap-2">
          {[
            "全部",
            "即将开始",
            "征集中",
            "影评人评审",
            "社区投票",
            "本地结果预览",
          ].map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={stage === item}
              onClick={() => setStage(item)}
              className={`min-h-11 rounded-full border px-4 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0] ${
                stage === item
                  ? "border-[#14D1A0]/40 bg-[#14D1A0]/12 text-[#14D1A0]"
                  : "border-white/8 bg-white/3 text-slate-400 hover:border-white/20 hover:text-slate-200"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </header>
      <section aria-label="作品月赛" className="mt-8 grid gap-5 lg:grid-cols-2">
        {visible.map((contest) => (
          <button
            key={contest.slug}
            type="button"
            data-skip-product-interaction
            onClick={() => onNavigate(`/creation/contests/${contest.slug}`)}
            className="group relative min-h-[310px] overflow-hidden rounded-[30px] border border-white/8 bg-[#0A111D] p-7 text-left transition hover:-translate-y-1 hover:border-white/18 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0] md:p-9"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${contest.accent}`} />
            <div className="relative flex h-full flex-col">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-slate-200">
                  {contest.stage}
                </span>
                {contest.dataNature && (
                  <span className="rounded-full border border-[#F6C177]/20 bg-[#F6C177]/8 px-3 py-1.5 text-[#F6C177]">
                    {contest.dataNature}
                  </span>
                )}
                <span className="text-slate-500">{contest.period}</span>
              </div>
              <p className="mt-10 text-xs text-[#F6C177]">{contest.title}</p>
              <h2 className="mt-3 text-balance text-3xl font-semibold text-white">
                {contest.theme}
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-slate-300">
                {contest.description}
              </p>
              <div className="mt-auto flex items-center justify-between gap-4 pt-8 text-xs text-slate-400">
                <span>
                  {contest.entries} · 规则 {contest.ruleVersion}
                </span>
                <span className="inline-flex items-center gap-2 text-[#14D1A0]">
                  查看本期月赛
                  <ArrowRight size={14} aria-hidden="true" />
                </span>
              </div>
            </div>
          </button>
        ))}
      </section>
      {visible.length === 0 && (
        <div
          role="status"
          className="mt-8 rounded-[28px] border border-dashed border-white/10 p-10 text-center text-sm text-slate-500"
        >
          这个阶段暂时没有可查看的月赛。
        </div>
      )}
    </article>
  );
}

export function CreationContestDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const slug = config.route.split("/").filter(Boolean).at(-1) ?? "august-city";
  const contest = contests.find((item) => item.slug === slug) ?? contests[0];
  const isCurrent = slug === "august-city";
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [slug]);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <ContestBack onNavigate={onNavigate} />
      <header className="relative mt-4 overflow-hidden rounded-[34px] border border-white/10 bg-[#080F1A] p-7 md:p-12">
        <div className={`absolute inset-0 bg-gradient-to-br ${contest.accent}`} />
        <div className="relative max-w-4xl">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-[#F6C177]/25 bg-[#F6C177]/10 px-3 py-1.5 text-[#F6C177]">
              {contest.stage}
            </span>
            {contest.dataNature && (
              <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-slate-300">
                {contest.dataNature}
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-slate-300">
              {contest.period}
            </span>
          </div>
          <p className="mt-9 text-xs text-[#14D1A0]">{contest.title}</p>
          <h1 className="mt-3 text-balance text-4xl font-semibold text-white md:text-7xl">
            {contest.theme}
          </h1>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">
            {contest.description}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            {isCurrent ? (
              <>
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate("/creation/contests/august-city/submit")}
                  className={`${buttonClass} bg-[#14D1A0] text-[#03120E] hover:bg-[#42E7BA]`}
                >
                  报名作品
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate("/creation/contests/august-city/vote")}
                  className={`${buttonClass} border border-white/12 bg-white/5 text-white hover:bg-white/10`}
                >
                  查看投票规则
                </button>
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate("/creation/contests/august-city/winners")}
                  className={`${buttonClass} border border-[#F6C177]/20 bg-[#F6C177]/8 text-[#F6C177] hover:bg-[#F6C177]/12`}
                >
                  查看结果投影
                </button>
              </>
            ) : (
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate("/creation/contests")}
                className={`${buttonClass} border border-white/12 bg-white/5 text-white hover:bg-white/10`}
              >
                浏览其他月赛
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="grid gap-10 pt-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-14">
          <section aria-labelledby="contest-stage-title">
            <p className="text-xs text-[#14D1A0]">赛期链路</p>
            <h2
              id="contest-stage-title"
              className="mt-3 text-3xl font-semibold text-slate-100"
            >
              从规则冻结到结果发布
            </h2>
            <div className="mt-7 grid gap-3">
              {stageCards.map((item, index) => (
                <div
                  key={item.label}
                  className="grid grid-cols-[38px_minmax(0,1fr)] gap-4 rounded-[22px] border border-white/8 bg-white/[0.025] p-5"
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${
                      item.done
                        ? "bg-[#14D1A0] text-[#03120E]"
                        : "border border-white/10 text-slate-500"
                    }`}
                  >
                    {item.done ? <Check size={15} aria-hidden="true" /> : index + 1}
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-100">{item.label}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-500">
                      {item.note}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="contest-work-title">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs text-[#F6C177]">参赛作品</p>
                <h2
                  id="contest-work-title"
                  className="mt-3 text-3xl font-semibold text-slate-100"
                >
                  固定作品版本
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                只引用作品与作者，不复制作品正文或作者身份
              </span>
            </div>
            <div className="mt-7 grid gap-4 md:grid-cols-3">
              {entries.map((entry) => (
                <button
                  key={entry.slug}
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(entry.route)}
                  className="group rounded-[24px] border border-white/8 bg-white/[0.028] p-5 text-left transition hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                >
                  <Film size={20} className="text-[#9A8CFF]" aria-hidden="true" />
                  <p className="mt-7 text-xs text-slate-500">
                    {entry.type} · {entry.author} · {entry.sourceVersion}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-100 group-hover:text-[#14D1A0]">
                    {entry.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    {entry.note}
                  </p>
                  <span className="mt-6 inline-flex items-center gap-2 text-xs text-[#14D1A0]">
                    查看作品
                    <ArrowRight size={13} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="contest-award-title">
            <p className="text-xs text-[#9A8CFF]">本期奖项</p>
            <h2
              id="contest-award-title"
              className="mt-3 text-3xl font-semibold text-slate-100"
            >
              赛前固定的认可方向
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
              作者包含作家、编辑等专业方向；编剧能力作为作者能力进入评审。奖项、标准和投票规则在征集开始前冻结。
            </p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {awards.map((award, index) => (
                <div
                  key={award}
                  className="rounded-[22px] border border-white/8 bg-white/[0.025] p-5"
                >
                  <Award
                    size={18}
                    className={
                      index === 0
                        ? "text-[#91B7FF]"
                        : index === 1
                          ? "text-[#B7A7FF]"
                          : "text-[#F6C177]"
                    }
                    aria-hidden="true"
                  />
                  <h3 className="mt-5 font-semibold text-slate-100">{award}</h3>
                  <p className="mt-2 text-xs leading-6 text-slate-500">
                    结果发布时回到获选作品，并说明本期评审理由和数据性质。
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <p className="text-xs text-slate-500">本期信息</p>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-600">主办</dt>
                <dd className="mt-1 text-slate-200">Argi 内容编辑部</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">时间</dt>
                <dd className="mt-1 text-slate-200">{contest.period}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">当前</dt>
                <dd className="mt-1 text-slate-200">{contest.stage}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">规则版本</dt>
                <dd className="mt-1 text-slate-200">{contest.ruleVersion}</dd>
              </div>
            </dl>
          </div>
          <ContestNotice />
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <ShieldCheck size={19} className="text-[#14D1A0]" aria-hidden="true" />
            <h2 className="mt-4 font-semibold text-slate-100">参与边界</h2>
            <p className="mt-2 text-sm leading-7 text-slate-400">
              报名、投票和结果都保留状态与版本；未发布作品、重复投票、阶段越权和版本漂移会被拒绝。
            </p>
          </div>
        </aside>
      </div>
    </article>
  );
}

export function CreationContestSubmitPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [work, setWork] = useState(entries[0].slug);
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState("");
  const selected = entries.find((entry) => entry.slug === work) ?? entries[0];
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-5xl pb-20">
      <ContestBack
        onNavigate={onNavigate}
        label="返回本期月赛"
        target="/creation/contests/august-city"
      />
      <header className="mt-5 border-b border-white/8 pb-9">
        <p className="text-xs text-[#14D1A0]">作品报名</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          选择一个已发布作品报名
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
          月赛只记录本次报名需要的作品 受控引用、作者公开引用和固定版本，不复制作品正文、媒体文件或作者身份事实。
        </p>
      </header>
      <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="contest-submit-work-title">
          <h2 id="contest-submit-work-title" className="text-xl font-semibold text-slate-100">
            可选作品
          </h2>
          <div className="mt-4 grid gap-3">
            {entries.map((entry) => (
              <label
                key={entry.slug}
                className={`flex cursor-pointer items-start gap-4 rounded-[22px] border p-5 ${
                  work === entry.slug
                    ? "border-[#14D1A0]/40 bg-[#14D1A0]/8"
                    : "border-white/8 bg-white/[0.025]"
                }`}
              >
                <input
                  type="radio"
                  name="contest-submit-work"
                  value={entry.slug}
                  checked={work === entry.slug}
                  onChange={() => setWork(entry.slug)}
                  className="mt-1 accent-[#14D1A0]"
                />
                <span>
                  <strong className="block text-slate-100">{entry.title}</strong>
                  <span className="mt-1 block text-sm text-slate-500">
                    {entry.author} · {entry.type} · {entry.sourceVersion}
                  </span>
                  <span className="mt-2 block text-xs text-slate-500">
                    {entry.note}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-[22px] border border-white/8 bg-white/[0.025] p-5 text-sm leading-6 text-slate-400">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-1 accent-[#14D1A0]"
            />
            我确认该作品、素材与合作成员说明可用于本期月赛展示和评审。
          </label>
          <button
            type="button"
            onClick={() =>
              setMessage(
                agreed
                  ? `已生成《${selected.title}》的 LOCAL_SYNTHETIC 报名回执；真实报名服务未接入。`
                  : "提交前需要确认作品、素材和合作成员说明。",
              )
            }
            className={`${buttonClass} mt-5 bg-[#14D1A0] text-[#03120E]`}
          >
            生成本地报名回执
          </button>
          {message && (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/8 p-4 text-sm leading-6 text-[#F6C177]"
            >
              {message}
            </p>
          )}
        </section>
        <aside className="space-y-4">
          <ContestNotice />
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <FileText size={19} className="text-[#9A8CFF]" aria-hidden="true" />
            <h2 className="mt-4 font-semibold text-slate-100">报名记录包含</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-500">
              <li>作品 受控引用 ID 与固定版本</li>
              <li>作者公开创作资料引用</li>
              <li>赛期、奖项规则版本和提交时间</li>
              <li>撤回、重复报名和版本漂移检查</li>
            </ul>
          </div>
          <button
            type="button"
            data-skip-product-interaction
            onClick={() => onNavigate(selected.route)}
            className={`${buttonClass} w-full border border-white/10 bg-white/4 text-slate-200`}
          >
            查看所选作品
          </button>
        </aside>
      </div>
    </article>
  );
}

export function CreationContestVotePage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [work, setWork] = useState(entries[0].slug);
  const [award, setAward] = useState(awards[0]);
  const [message, setMessage] = useState("");
  const selected = entries.find((entry) => entry.slug === work) ?? entries[0];
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-4xl pb-20">
      <ContestBack
        onNavigate={onNavigate}
        label="返回本期月赛"
        target="/creation/contests/august-city"
      />
      <header className="mt-5 border-b border-white/8 pb-9">
        <p className="text-xs text-[#14D1A0]">社区投票</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          按当期规则确认一次选择
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400">
          每名用户每期只能提交一次投票，可选择1—2个奖项。当前只生成本地合成投票回执，不计入真实票数。
        </p>
      </header>
      <div className="mt-9 grid gap-8">
        <fieldset>
          <legend className="text-lg font-semibold text-slate-100">选择一件作品</legend>
          <div className="mt-4 grid gap-3">
            {entries.map((entry) => (
              <label
                key={entry.slug}
                className={`flex cursor-pointer items-start gap-4 rounded-[22px] border p-5 ${
                  work === entry.slug
                    ? "border-[#14D1A0]/40 bg-[#14D1A0]/8"
                    : "border-white/8 bg-white/[0.025]"
                }`}
              >
                <input
                  type="radio"
                  name="contest-work"
                  value={entry.slug}
                  checked={work === entry.slug}
                  onChange={() => setWork(entry.slug)}
                  className="mt-1 accent-[#14D1A0]"
                />
                <span>
                  <strong className="block text-slate-100">{entry.title}</strong>
                  <span className="mt-1 block text-sm text-slate-500">
                    {entry.author} · {entry.type} · {entry.entryStatus}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold text-slate-100">选择一个奖项</legend>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {awards.map((item) => (
              <label
                key={item}
                className={`flex cursor-pointer items-center gap-3 rounded-[20px] border p-4 text-sm ${
                  award === item
                    ? "border-[#9A8CFF]/45 bg-[#9A8CFF]/10 text-slate-100"
                    : "border-white/8 bg-white/[0.025] text-slate-400"
                }`}
              >
                <input
                  type="radio"
                  name="contest-award"
                  value={item}
                  checked={award === item}
                  onChange={() => setAward(item)}
                  className="accent-[#9A8CFF]"
                />
                {item}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6">
          <p className="text-sm leading-7 text-slate-400">
            你选择了《{selected.title}》的“{award}”。提交前仍会进行赛期、作品版本、重复投票和资格检查。
          </p>
          <button
            type="button"
            onClick={() =>
              setMessage(
                `LOCAL_SYNTHETIC 投票回执已生成：${award} · 《${selected.title}》。这不是公开真实票数。`,
              )
            }
            className={`${buttonClass} mt-5 bg-[#14D1A0] text-[#03120E]`}
          >
            生成本地投票回执
          </button>
          {message && (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/8 p-4 text-sm leading-6 text-[#F6C177]"
            >
              {message}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export function CreationContestWinnersPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-5xl pb-20">
      <ContestBack
        onNavigate={onNavigate}
        label="返回本期月赛"
        target="/creation/contests/august-city"
      />
      <header className="mt-5 rounded-[32px] border border-white/9 bg-gradient-to-br from-[#F6C177]/12 via-[#9A8CFF]/8 to-transparent p-8 md:p-12">
        <Trophy size={26} className="text-[#F6C177]" aria-hidden="true" />
        <p className="mt-8 text-xs text-[#F6C177]">2026年8月作品月赛</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          本地合成结果投影
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
          这里验证不可变结果发布、作品返回、下线和恢复链路。当前结果标记为 LOCAL_SYNTHETIC，不代表真实获奖、真实票数或公开发布。
        </p>
        <div className="mt-7 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-[#F6C177]/25 bg-[#F6C177]/10 px-3 py-1.5 text-[#F6C177]">
            {syntheticResult.dataNature}
          </span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-slate-300">
            不可变版本 {syntheticResult.version}
          </span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-slate-300">
            {syntheticResult.publishedAt}
          </span>
        </div>
      </header>
      <section aria-labelledby="award-status-title" className="mt-10">
        <h2 id="award-status-title" className="text-2xl font-semibold text-slate-100">
          奖项结果
        </h2>
        <div className="mt-6 grid gap-4">
          {syntheticResult.winners.map((item) => (
            <div
              key={item.award}
              className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <Award size={19} className="mt-1 text-[#F6C177]" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold text-slate-100">{item.award}</h3>
                    <p className="mt-2 text-lg font-semibold text-white">
                      {item.work.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {item.work.author} · {item.work.type} · {item.work.sourceVersion}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-[#F6C177]/20 bg-[#F6C177]/8 px-3 py-1.5 text-xs text-[#F6C177]">
                  {syntheticResult.dataNature}
                </span>
              </div>
              <p className="mt-5 text-sm leading-7 text-slate-400">{item.reason}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(item.work.route)}
                  className={`${buttonClass} border border-white/10 bg-white/4 text-slate-200`}
                >
                  查看作品
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
                <span className="inline-flex min-h-11 items-center rounded-full border border-white/8 px-4 text-xs text-slate-500">
                  回执 {item.voteReceipt}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <ContestNotice />
        <div className="rounded-[24px] border border-white/8 bg-white/[0.025] p-5">
          <Clock3 size={18} className="text-[#9A8CFF]" aria-hidden="true" />
          <h2 className="mt-4 font-semibold text-slate-100">下线与恢复</h2>
          <p className="mt-2 text-sm leading-7 text-slate-500">
            结果下线后公开页不再展示；恢复时仍回到同一不可变结果版本，不改写原结果。
          </p>
        </div>
      </div>
    </article>
  );
}
