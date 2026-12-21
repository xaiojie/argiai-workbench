import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  Feather,
  FileText,
  GitBranch,
  MessageCircle,
  Save,
  ShieldCheck,
  Undo2,
  Users,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type RelaySegment = {
  order: string;
  title: string;
  author: string;
  status: "已采用" | "待承接";
  version: number;
  excerpt: string;
  fullText?: string;
};

type RelayProject = {
  slug: string;
  title: string;
  kind: string;
  status: string;
  initiator: string;
  prompt: string;
  participationConditions: string;
  contentBoundary: string;
  submissionMethod: string;
  editingMethod: string;
  ownershipRule: string;
  visibilityRule: string;
  exitRule: string;
  currentContinuationPoint: string;
  branchRule: string;
  deadline: string;
  workRef: { title: string; route: string; version: number };
  ipRefs: { title: string; route: string; version: number }[];
  authorRefs: { title: string; route: string; version: number }[];
  teamRelation: { name: string; description: string };
  outcome: {
    title: string;
    summary: string;
    version: number;
    publishedAt: string;
    sections: string[];
  };
  segments: RelaySegment[];
};

const relayProjects: RelayProject[] = [
  {
    slug: "city-memory",
    title: "城市记忆短剧命题接龙",
    kind: "命题接龙",
    status: "规则已冻结 · 开放承接",
    initiator: "Argi 内容编辑部",
    prompt: "围绕《第七次招新》继续写一段校园转折，让机器人七号第一次真正理解“加入一个社团”意味着什么。",
    participationConditions: "已登录创作者可认领下一段；需按接续点提交单段内容，并说明素材与权利来源。",
    contentBoundary: "只提交本段内容，不复制原作品正文；不得改写已公开段落、作者署名或机器人七号的核心设定。",
    submissionMethod: "在写作页阅读前文线索，填写草稿、预览和确认说明后提交。",
    editingMethod: "编辑按命题、接续点、内容边界和权利说明决定采用或退回。",
    ownershipRule: "采用段落保留作者署名；完整成果仅按本项目规则形成公开展示，不处理真实版权、合同或交易分账。",
    visibilityRule: "项目详情公开；待处理草稿仅本人和编辑可见；已采用段落进入不可变成果版本。",
    exitRule: "成果发布前可撤回参与；已采用内容需按项目规则联系编辑处理。",
    currentContinuationPoint: "P3：从社团仓库门口的蓝色雨伞继续",
    branchRule: "主线按顺序接续；编辑可在同一接续点保留候选分支，但公开成果只采用一个固定版本。",
    deadline: "2026-08-31",
    workRef: { title: "第七次招新", route: "/creation/works/seventh-recruit", version: 1 },
    ipRefs: [{ title: "机器人七号", route: "/creation/ips/ip-robot-seven", version: 1 }],
    authorRefs: [{ title: "林言", route: "/creation/authors/author-linyan", version: 1 }],
    teamRelation: {
      name: "城市记忆短剧共创小组",
      description: "临时团队只服务于这个项目，不形成独立团队大厅。",
    },
    outcome: {
      title: "第七次招新·接龙试读版",
      summary: "已采用段落按项目规则合成为本地展示版本，供用户理解命题接龙结果。",
      version: 1,
      publishedAt: "2026-08-21",
      sections: ["仓库里的旧机器人", "蓝色雨伞", "等待下一位作者接续"],
    },
    segments: [
      {
        order: "P1",
        title: "仓库里的旧机器人",
        author: "林言",
        status: "已采用",
        version: 1,
        excerpt: "毕业展前一周，机器人社团在仓库里发现一台只会复述争吵的旧机器人。",
        fullText: "毕业展前一周，机器人社团在仓库里发现一台只会复述争吵的旧机器人。它拒绝执行任何指令，却准确说出了每个成员曾经想退出社团的那一刻。",
      },
      {
        order: "P2",
        title: "蓝色雨伞",
        author: "周野",
        status: "已采用",
        version: 1,
        excerpt: "社团仓库门口多出一把蓝色雨伞，伞柄刻着机器人七号从未公开过的编号。",
        fullText: "社团仓库门口多出一把蓝色雨伞，伞柄刻着机器人七号从未公开过的编号。雨伞打开时，旧机器人第一次没有复述过去，而是问：如果我也想留下来，需要报名吗？",
      },
      {
        order: "P3",
        title: "等待下一位作者",
        author: "",
        status: "待承接",
        version: 1,
        excerpt: "从社团仓库门口的蓝色雨伞继续，写机器人七号如何理解“加入”。",
      },
    ],
  },
  {
    slug: "robot-club",
    title: "机器人社团故事接龙",
    kind: "剧本接龙",
    status: "规则已冻结 · 开放承接",
    initiator: "Argi 内容编辑部",
    prompt: "同一机器人社团在毕业展前收到一台不会执行指令、却会记录争吵的旧机器人。",
    participationConditions: "参与者一次承接一场戏，需保持社团成员关系一致。",
    contentBoundary: "新角色必须说明与既有角色关系；舞台动作需可执行。",
    submissionMethod: "阅读前一场戏后提交场景标题、对白和动作说明。",
    editingMethod: "编辑根据人物关系、舞台可执行性和权利说明采用或退回。",
    ownershipRule: "已采用场次保留作者署名，完整剧本按项目说明共同呈现。",
    visibilityRule: "已采用场次公开展示，未采用内容不公开。",
    exitRule: "成果发布前可撤回未采用内容。",
    currentContinuationPoint: "第二场：机器人第一次提出自己的要求",
    branchRule: "按场次顺序接续。",
    deadline: "2026-09-08",
    workRef: { title: "机器人社团故事", route: "/creation/works/seventh-recruit", version: 1 },
    ipRefs: [{ title: "机器人七号", route: "/creation/ips/ip-robot-seven", version: 1 }],
    authorRefs: [{ title: "林言", route: "/creation/authors/author-linyan", version: 1 }],
    teamRelation: { name: "机器人社团剧本小组", description: "只在剧本接龙项目内显示成员关系。" },
    outcome: {
      title: "机器人社团故事·剧本试读版",
      summary: "本地合成版本展示已采用场次，不代表真实发布。",
      version: 1,
      publishedAt: "2026-08-21",
      sections: ["仓库里的旧机器人", "机器人提出要求"],
    },
    segments: [
      {
        order: "第一场",
        title: "仓库里的旧机器人",
        author: "林言",
        status: "已采用",
        version: 1,
        excerpt: "仓库停电前，机器人第一次复述了社团成员三年前说过的话。",
      },
      {
        order: "第二场",
        title: "等待承接",
        author: "",
        status: "待承接",
        version: 1,
        excerpt: "从社团成员决定是否带它去毕业展开始。",
      },
    ],
  },
  {
    slug: "blue-whale",
    title: "蓝鲸信使角色共创",
    kind: "IP共创认领",
    status: "规则已冻结 · 开放认领",
    initiator: "星光制作组",
    prompt: "围绕数字角色“蓝鲸信使”，共同补充它经过的城市、接受的任务和与人类角色的关系。",
    participationConditions: "认领者需说明希望补充的设定范围，并承诺不覆盖核心设定。",
    contentBoundary: "只提交与认领范围有关的角色关系、任务或城市设定。",
    submissionMethod: "提交设定卡、适用作品范围和来源说明。",
    editingMethod: "权利方和编辑共同确认是否采用。",
    ownershipRule: "提交者保留署名；角色使用仍以权利方公开说明为准。",
    visibilityRule: "已采用设定公开展示，提交内容默认不公开。",
    exitRule: "未采用前可撤回；已采用设定按项目规则处理。",
    currentContinuationPoint: "关系设定：第一位拒绝被保存的人类角色",
    branchRule: "按认领范围分支，公开成果只显示已采用设定。",
    deadline: "2026-09-12",
    workRef: { title: "蓝鲸信使设定集", route: "/creation/works/seventh-recruit", version: 1 },
    ipRefs: [{ title: "蓝鲸信使", route: "/creation/ips/ip-robot-seven", version: 1 }],
    authorRefs: [{ title: "星光制作组", route: "/creation/authors/author-linyan", version: 1 }],
    teamRelation: { name: "蓝鲸信使设定小组", description: "围绕本 IP 共创项目产生的临时关系。" },
    outcome: {
      title: "蓝鲸信使·关系设定公开版",
      summary: "展示已采用的本地合成设定，不代表真实授权或商业合作。",
      version: 1,
      publishedAt: "2026-08-21",
      sections: ["城市任务", "人类角色关系", "可继续认领方向"],
    },
    segments: [
      {
        order: "核心设定",
        title: "替城市保存最后一段声音",
        author: "星光制作组",
        status: "已采用",
        version: 1,
        excerpt: "蓝鲸信使会在一座城市消失前，收集那里最后留下的声音。",
      },
      {
        order: "关系设定",
        title: "等待下一段关系",
        author: "",
        status: "待承接",
        version: 1,
        excerpt: "补充它与第一位拒绝被保存的人类角色之间的关系。",
      },
    ],
  },
];

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]";

const routeSlug = (route: string) => route.split("/").filter(Boolean).at(2) ?? "city-memory";
const bySlug = (slug: string) => relayProjects.find((item) => item.slug === slug) ?? relayProjects[0];

export const isCreationRelayRoute = (route: string) => {
  const parts = route.split("/").filter(Boolean);
  return parts.length === 3 && parts[0] === "creation" && parts[1] === "relay";
};

export const isCreationRelayOutcomeRoute = (route: string) => {
  const parts = route.split("/").filter(Boolean);
  return parts.length === 4 && parts[0] === "creation" && parts[1] === "relay" && parts[3] === "outcome";
};

export function CreationRelayListPage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const [kind, setKind] = useState("全部");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  const visible = useMemo(
    () => (kind === "全部" ? relayProjects : relayProjects.filter((project) => project.kind === kind)),
    [kind],
  );
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="border-b border-white/8 pb-10">
        <p className="text-xs text-[#14D1A0]">内容创作 · 接龙与共创</p>
        <h1 className="mt-4 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          从一个命题、一段作品或一个 IP 开始共创
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
          这里展示已冻结规则的命题接龙、剧本接龙和 IP 共创认领。每个项目先说明发起人、接续点、参与条件、提交方式、采用规则和成果归属，再进入写作。
        </p>
        <div aria-label="共创类型筛选" className="mt-8 flex flex-wrap gap-2">
          {["全部", ...new Set(relayProjects.map((project) => project.kind))].map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={kind === item}
              onClick={() => setKind(item)}
              className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0] ${kind === item ? "border-[#14D1A0]/40 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 bg-white/3 text-slate-400"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </header>
      <section aria-label="共创项目列表" className="mt-8 grid gap-5 lg:grid-cols-2">
        {visible.map((project) => (
          <button
            key={project.slug}
            type="button"
            onClick={() => onNavigate(`/creation/relay/${project.slug}`)}
            className="group rounded-[30px] border border-white/8 bg-[#0A111D] p-7 text-left transition hover:-translate-y-1 hover:border-[#9A8CFF]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0] md:p-9"
          >
            <div className="flex items-center justify-between gap-4">
              <span className="rounded-full border border-[#9A8CFF]/25 bg-[#9A8CFF]/10 px-3 py-1.5 text-xs text-[#B7A7FF]">
                {project.kind}
              </span>
              <span className="text-xs text-slate-500">{project.status}</span>
            </div>
            <h2 className="mt-8 text-3xl font-semibold text-slate-100">{project.title}</h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">{project.prompt}</p>
            <dl className="mt-7 grid gap-4 border-t border-white/8 pt-5 text-xs md:grid-cols-3">
              <div>
                <dt className="text-slate-600">发起人</dt>
                <dd className="mt-1 text-slate-300">{project.initiator}</dd>
              </div>
              <div>
                <dt className="text-slate-600">接续点</dt>
                <dd className="mt-1 text-slate-300">{project.currentContinuationPoint}</dd>
              </div>
              <div>
                <dt className="text-slate-600">已采用</dt>
                <dd className="mt-1 text-slate-300">
                  {project.segments.filter((segment) => segment.status === "已采用").length} 段
                </dd>
              </div>
            </dl>
            <span className="mt-7 inline-flex items-center gap-2 text-xs text-[#14D1A0]">
              查看规则和前文 <ArrowRight size={14} aria-hidden="true" />
            </span>
          </button>
        ))}
      </section>
    </article>
  );
}

export function CreationRelayDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const project = bySlug(routeSlug(config.route));
  const next = project.segments.find((segment) => segment.status === "待承接");
  const [expandedSegment, setExpandedSegment] = useState<number | null>(null);
  const conversationBindingId =
    project.slug === "short-drama" ? "bind-collab-short-drama" : "";
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [project.slug]);
  const start = () => {
    sessionStorage.setItem("argi-v8-active-relay", project.slug);
    onNavigate("/creation/relay/write");
  };
  return (
    <article data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <button type="button" onClick={() => onNavigate("/creation/relay")} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} aria-hidden="true" /> 返回接龙与共创
      </button>
      <header className="mt-5 grid gap-8 border-b border-white/8 pb-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#9A8CFF]/25 bg-[#9A8CFF]/10 px-3 py-1.5 text-xs text-[#B7A7FF]">{project.kind}</span>
            <span className="rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 py-1.5 text-xs text-[#14D1A0]">{project.status}</span>
          </div>
          <h1 className="mt-7 text-balance text-4xl font-semibold text-slate-100 md:text-7xl">{project.title}</h1>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">{project.prompt}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {next && (
              <button type="button" onClick={start} className={`${buttonClass} bg-[#14D1A0] text-[#03120E] hover:bg-[#42E7BA]`}>
                <Feather size={16} aria-hidden="true" /> 我来接{next.order}
              </button>
            )}
            <button type="button" onClick={() => onNavigate(`/creation/relay/${project.slug}/outcome`)} className={`${buttonClass} border border-white/10 bg-white/5 text-slate-200`}>
              <BookOpen size={16} aria-hidden="true" /> 查看公开成果
            </button>
            {conversationBindingId && (
              <button type="button" onClick={() => onNavigate(`/community/messages/${conversationBindingId}`)} className={`${buttonClass} border border-white/10 bg-white/5 text-slate-200`}>
                <MessageCircle size={16} aria-hidden="true" /> 进入共创群
              </button>
            )}
          </div>
        </div>
        <aside className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
          <p className="text-xs text-slate-500">项目合同</p>
          <dl className="mt-5 space-y-4 text-sm">
            <Info label="发起人" value={project.initiator} />
            <Info label="当前接续点" value={project.currentContinuationPoint} />
            <Info label="截止时间" value={project.deadline} />
            <Info label="关联作品" value={`${project.workRef.title} · v${project.workRef.version}`} />
          </dl>
        </aside>
      </header>

      <div className="grid gap-12 pt-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="space-y-14">
          <section aria-labelledby="relay-contract">
            <p className="text-xs text-[#14D1A0]">参与前先看清楚</p>
            <h2 id="relay-contract" className="mt-3 text-3xl font-semibold text-slate-100">这个项目如何参与</h2>
            <div className="mt-7 grid gap-4 md:grid-cols-2">
              {[
                ["参与条件", project.participationConditions, Users],
                ["内容边界", project.contentBoundary, ShieldCheck],
                ["提交方式", project.submissionMethod, FileText],
                ["编辑方式", project.editingMethod, Check],
                ["分支规则", project.branchRule, GitBranch],
                ["成果归属", project.ownershipRule, BookOpen],
              ].map(([label, value, Icon]) => (
                <div key={String(label)} className="rounded-[24px] border border-white/8 bg-white/[0.025] p-6">
                  {typeof Icon !== "string" && <Icon size={18} className="text-[#14D1A0]" aria-hidden="true" />}
                  <h3 className="mt-4 font-semibold text-slate-100">{label}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-400">{value as string}</p>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="relay-progress">
            <p className="text-xs text-[#14D1A0]">已采用段落与下一接续点</p>
            <h2 id="relay-progress" className="mt-3 text-3xl font-semibold text-slate-100">读完公开前文，再接下一段</h2>
            <div className="mt-7 space-y-4">
              {project.segments.map((segment, index) => (
                <div key={segment.order} className={`rounded-[24px] border p-6 ${segment.status === "已采用" ? "border-white/8 bg-white/[0.025]" : "border-dashed border-[#14D1A0]/28 bg-[#14D1A0]/5"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-slate-500">{segment.order} · v{segment.version}</span>
                      <h3 className="mt-2 text-xl font-semibold text-slate-100">{segment.title}</h3>
                    </div>
                    <span className={`rounded-full px-3 py-1.5 text-xs ${segment.status === "已采用" ? "bg-white/6 text-slate-400" : "bg-[#14D1A0]/12 text-[#14D1A0]"}`}>{segment.status}</span>
                  </div>
                  <p className="mt-4 text-sm leading-7 text-slate-400">{segment.excerpt}</p>
                  {segment.author && <p className="mt-4 text-xs text-slate-500">作者：{segment.author}</p>}
                  {segment.status === "已采用" && (
                    <button type="button" aria-expanded={expandedSegment === index} aria-controls={`relay-reading-${index}`} onClick={() => setExpandedSegment((current) => (current === index ? null : index))} className="mt-5 min-h-11 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
                      {expandedSegment === index ? "收起这一段" : "阅读这一段"}
                    </button>
                  )}
                  {expandedSegment === index && (
                    <div id={`relay-reading-${index}`} className="mt-3 scroll-mt-6 rounded-2xl border border-white/8 bg-black/15 p-5 text-[15px] leading-8 text-slate-300">
                      {segment.fullText ?? segment.excerpt}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </main>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <h2 className="font-semibold text-slate-100">关联对象</h2>
            <div className="mt-5 space-y-3">
              <RefButton label="作品" title={project.workRef.title} onClick={() => onNavigate(project.workRef.route)} />
              {project.ipRefs.map((ref) => <RefButton key={ref.route} label="IP/角色" title={ref.title} onClick={() => onNavigate(ref.route)} />)}
              {project.authorRefs.map((ref) => <RefButton key={ref.route} label="作者" title={ref.title} onClick={() => onNavigate(ref.route)} />)}
            </div>
          </div>
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <h2 className="font-semibold text-slate-100">临时团队关系</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{project.teamRelation.name}</p>
            <p className="mt-2 text-xs leading-6 text-slate-500">{project.teamRelation.description}</p>
          </div>
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <h2 className="font-semibold text-slate-100">退出与公开</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{project.visibilityRule}</p>
            <p className="mt-3 text-sm leading-7 text-slate-500">{project.exitRule}</p>
          </div>
        </aside>
      </div>
    </article>
  );
}

export function CreationRelayWritePage({
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const activeSlug = sessionStorage.getItem("argi-v8-active-relay") ?? "city-memory";
  const project = bySlug(activeSlug);
  const next = project.segments.find((segment) => segment.status === "待承接") ?? project.segments.at(-1)!;
  const key = `argi-v8-relay-draft:${project.slug}`;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState(() => localStorage.getItem(key) ?? "");
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");
  const minimum = 120;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  const save = () => {
    localStorage.setItem(key, body);
    setMessage("草稿已保存在此设备，尚未提交。");
  };
  const submit = () => {
    if (!title.trim() || body.trim().length < minimum || !preview.trim()) {
      setMessage(`请填写标题、提交预览，并至少完成 ${minimum} 个字后再确认。`);
      return;
    }
    const receipt = {
      project: project.title,
      continuationPoint: project.currentContinuationPoint,
      title,
      at: new Date().toISOString(),
    };
    sessionStorage.setItem(`argi-v8-relay-receipt:${project.slug}`, JSON.stringify(receipt));
    setMessage("已生成本地合成提交回执，真实审核服务尚未接入。");
    onNavigate(`/creation/relay/${project.slug}/outcome`);
  };
  return (
    <article data-skip-product-interaction className="mx-auto max-w-4xl pb-20">
      <button type="button" onClick={() => onNavigate(`/creation/relay/${project.slug}`)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} aria-hidden="true" /> 返回{project.title}
      </button>
      <header className="mt-5 border-b border-white/8 pb-9">
        <p className="text-xs text-[#14D1A0]">{project.kind} · {next.order} · 规则已冻结</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">从“{next.title}”继续</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
          只提交这一段内容。请先确认接续点、前文线索、内容边界和权利说明；本页面提交只生成本地合成回执。
        </p>
      </header>
      <section aria-labelledby="previous-segment" className="mt-8 rounded-[26px] border border-white/8 bg-white/[0.025] p-6">
        <p className="text-xs text-[#9A8CFF]">当前接续点</p>
        <h2 id="previous-segment" className="mt-3 text-xl font-semibold text-slate-100">{project.currentContinuationPoint}</h2>
        <p className="mt-4 text-sm leading-7 text-slate-400">{next.excerpt}</p>
        <p className="mt-4 text-xs leading-6 text-slate-500">提交要求：{project.contentBoundary}</p>
      </section>
      <form className="mt-8 space-y-6" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <label className="block text-sm text-slate-300" htmlFor="relay-title">
          这一段的标题
          <input id="relay-title" name="relay-title" value={title} onChange={(event) => { setTitle(event.target.value); setMessage(""); }} className="mt-2 h-12 w-full rounded-2xl border border-white/10 bg-white/4 px-4 text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]" placeholder="写一个能接住前文的标题" />
        </label>
        <label className="block text-sm text-slate-300" htmlFor="relay-body">
          接龙内容
          <textarea id="relay-body" name="relay-body" value={body} onChange={(event) => { setBody(event.target.value); setMessage(""); }} className="mt-2 min-h-[320px] w-full resize-y rounded-[24px] border border-white/10 bg-white/4 p-5 text-base leading-8 text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]" placeholder="从前一段留下的人物、物品、动作或声音继续……" />
        </label>
        <label className="block text-sm text-slate-300" htmlFor="relay-preview">
          提交预览与权利说明
          <textarea id="relay-preview" name="relay-preview" value={preview} onChange={(event) => { setPreview(event.target.value); setMessage(""); }} className="mt-2 min-h-28 w-full resize-y rounded-[20px] border border-white/10 bg-white/4 p-4 text-sm leading-7 text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]" placeholder="说明这一段如何承接前文，以及素材、引用或参考来源。" />
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={save} className={`${buttonClass} border border-white/12 bg-white/5 text-slate-200`}>
            <Save size={15} aria-hidden="true" /> 保存草稿
          </button>
          <button type="submit" className={`${buttonClass} bg-[#14D1A0] text-[#03120E]`}>
            <Feather size={15} aria-hidden="true" /> 生成提交回执
          </button>
        </div>
        {message && <p role="status" aria-live="polite" className="rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-4 text-sm leading-6 text-[#F6C177]">{message}</p>}
      </form>
    </article>
  );
}

export function CreationRelayOutcomePage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const project = bySlug(routeSlug(config.route));
  const receiptRaw = sessionStorage.getItem(`argi-v8-relay-receipt:${project.slug}`);
  const receipt = receiptRaw ? JSON.parse(receiptRaw) as { title: string; continuationPoint: string } : null;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [project.slug]);
  return (
    <article data-skip-product-interaction className="mx-auto max-w-6xl pb-20">
      <button type="button" onClick={() => onNavigate(`/creation/relay/${project.slug}`)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} aria-hidden="true" /> 返回项目详情
      </button>
      <header className="mt-5 rounded-[34px] border border-white/8 bg-gradient-to-br from-[#0A111D] to-[#030A11] p-8 md:p-12">
        <p className="text-xs text-[#14D1A0]">公开成果 · LOCAL_SYNTHETIC</p>
        <h1 className="mt-4 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">{project.outcome.title}</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">{project.outcome.summary}</p>
        <dl className="mt-8 grid gap-4 text-sm md:grid-cols-3">
          <Info label="成果版本" value={`v${project.outcome.version}`} />
          <Info label="发布时间" value={project.outcome.publishedAt} />
          <Info label="项目内团队" value={project.teamRelation.name} />
        </dl>
      </header>
      {receipt && (
        <section className="mt-8 rounded-[24px] border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-6" aria-labelledby="local-receipt">
          <h2 id="local-receipt" className="flex items-center gap-2 font-semibold text-[#14D1A0]">
            <Check size={18} aria-hidden="true" /> 本地合成提交回执
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-300">“{receipt.title}”已形成本地回执，接续点为 {receipt.continuationPoint}。这不是正式审核、采用或发布。</p>
        </section>
      )}
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="space-y-6">
          {project.outcome.sections.map((section, index) => (
            <section key={section} className="rounded-[26px] border border-white/8 bg-white/[0.025] p-6">
              <p className="text-xs text-slate-500">成果片段 {index + 1}</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">{section}</h2>
              <p className="mt-4 text-sm leading-7 text-slate-400">
                这是本地合成成果投影，用于展示已采用段落如何组成公开版本；真实版权、合同、收益或外部发布均未接入。
              </p>
            </section>
          ))}
        </main>
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-[26px] border border-white/8 bg-white/[0.03] p-6">
            <h2 className="font-semibold text-slate-100">归属说明</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{project.ownershipRule}</p>
            <p className="mt-3 text-xs leading-6 text-slate-500">公开成果不可变；如需调整，应新开受控版本，不覆盖已发布结果。</p>
          </div>
          <button type="button" onClick={() => onNavigate(project.workRef.route)} className={`${buttonClass} w-full border border-white/10 bg-white/5 text-slate-200`}>
            <BookOpen size={15} aria-hidden="true" /> 查看关联作品
          </button>
          <button type="button" onClick={() => onNavigate(`/creation/relay/${project.slug}`)} className={`${buttonClass} w-full border border-[#14D1A0]/30 bg-[#14D1A0]/8 text-[#14D1A0]`}>
            <Undo2 size={15} aria-hidden="true" /> 返回继续了解项目
          </button>
        </aside>
      </div>
    </article>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className="mt-1 leading-6 text-slate-200">{value}</dd>
    </div>
  );
}

function RefButton({ label, title, onClick }: { label: string; title: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between rounded-2xl border border-white/8 bg-white/[0.025] p-4 text-left hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
      <span>
        <span className="block text-xs text-slate-500">{label}</span>
        <span className="mt-1 block text-sm text-slate-200">{title}</span>
      </span>
      <ArrowRight size={15} className="text-slate-500" aria-hidden="true" />
    </button>
  );
}
