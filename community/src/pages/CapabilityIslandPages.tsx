import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Crown,
  SearchX,
  Users,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type PageProps = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn?: boolean;
  onLogin?: () => void;
};
type Link = { name: string; route: string; note: string };
type IslandProfile = {
  scene: string;
  tool: Link;
  host: string;
  cohosts: string[];
  members: number;
  founded: string;
  welcome: string;
  guide: {
    title: string;
    source: "岛主精选" | "品牌资料" | "成员经验";
    summary: string;
  }[];
  discussions: {
    title: string;
    author: string;
    kind: string;
    summary: string;
  }[];
  activities: Link[];
  related: Link[];
};

const MEMBER_KEY = "argi-v8-tool-island-memberships";
const PROFILES: Record<string, IslandProfile> = {
  "/capabilities/islands/creator": {
    scene: "内容创作",
    tool: {
      name: "ComfyUI",
      route: "/capabilities/tools/comfyui",
      note: "可控视觉工作流工具",
    },
    host: "林晓",
    cohosts: ["周可", "Argi内容编辑"],
    members: 86,
    founded: "2026年6月",
    welcome:
      "围绕选题、脚本、视觉、剪辑和分发准备，分享能够复用的工具用法与真实问题。",
    guide: [
      {
        title: "从一张参考图建立可控视觉流程",
        source: "岛主精选",
        summary: "把节点、模型、素材权利和输出检查放在同一流程里。",
      },
      {
        title: "ComfyUI 更新资料导读",
        source: "品牌资料",
        summary: "根据公开版本资料整理变化与迁移提醒。",
      },
      {
        title: "短片分镜批量出图的踩坑记录",
        source: "成员经验",
        summary: "成员复盘风格一致性、显存和素材管理问题。",
      },
    ],
    discussions: [
      {
        title: "角色一致性应该先锁哪些变量？",
        author: "阿屿",
        kind: "问题求助",
        summary: "讨论角色特征、种子、参考图和后期筛选的取舍。",
      },
      {
        title: "我的三段式脚本到画面流程",
        author: "小北",
        kind: "工作流分享",
        summary: "从脚本拆镜到生成素材，再到人工筛选。",
      },
    ],
    activities: [
      {
        name: "AI短片创作夜",
        route: "/community/events/campus-night",
        note: "社区活动对象；参与方式以活动页为准",
      },
    ],
    related: [
      {
        name: "AI研究与阅读工具岛",
        route: "/capabilities/islands/research",
        note: "适合先做资料研究和选题",
      },
    ],
  },
  "/capabilities/islands/research": {
    scene: "学习与研究",
    tool: {
      name: "NotebookLM",
      route: "/capabilities/tools/notebooklm",
      note: "基于来源资料的研究工具",
    },
    host: "何远",
    cohosts: ["孟然"],
    members: 142,
    founded: "2026年5月",
    welcome:
      "围绕资料收集、长文阅读、笔记和报告整理，保留来源，分享方法，不把生成摘要当作原文。",
    guide: [
      {
        title: "建立来源清楚的研究笔记",
        source: "岛主精选",
        summary: "从问题、来源到引用和待核对项形成完整记录。",
      },
      {
        title: "NotebookLM 官方使用资料导读",
        source: "品牌资料",
        summary: "整理来源导入、对话和笔记的公开说明。",
      },
      {
        title: "读完20篇资料后如何避免笔记失控",
        source: "成员经验",
        summary: "用主题索引和证据卡重组阅读材料。",
      },
    ],
    discussions: [
      {
        title: "什么情况下不该继续加资料？",
        author: "青禾",
        kind: "经验讨论",
        summary: "围绕研究范围、重复来源和证据质量讨论停止条件。",
      },
      {
        title: "如何把引用定位保留下来",
        author: "陈野",
        kind: "问题求助",
        summary: "比较链接、段落定位和本地笔记的关系。",
      },
    ],
    activities: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "可复制的研究工作流",
      },
    ],
    related: [
      {
        name: "AI教学工具岛",
        route: "/capabilities/islands/education",
        note: "把研究资料用于教学设计",
      },
    ],
  },
  "/capabilities/islands/coding": {
    scene: "编程与开发",
    tool: {
      name: "Cursor",
      route: "/capabilities/tools/cursor",
      note: "代码理解与开发辅助工具",
    },
    host: "陈墨",
    cohosts: ["顾言"],
    members: 118,
    founded: "2026年4月",
    welcome:
      "围绕代码理解、开发、测试和文档任务分享可复现方法；展示工具能做什么，也说明哪些决定必须由开发者负责。",
    guide: [
      {
        title: "让代码助手先读规则再改文件",
        source: "岛主精选",
        summary: "用目标、边界、验收和回滚减少错误修改。",
      },
      {
        title: "Cursor 公开能力资料导读",
        source: "品牌资料",
        summary: "整理编辑、问答和代码库上下文能力。",
      },
      {
        title: "一次错误批量修改的恢复过程",
        source: "成员经验",
        summary: "从差异检查、分支保护到最小回退。",
      },
    ],
    discussions: [
      {
        title: "什么时候应该拆小提交？",
        author: "南星",
        kind: "经验讨论",
        summary: "讨论可审阅性、回滚和协作冲突。",
      },
      {
        title: "复杂仓库怎样限制上下文范围",
        author: "立夏",
        kind: "问题求助",
        summary: "分享文件入口、规则和模块边界。",
      },
    ],
    activities: [
      {
        name: "高校AI应用创新赛",
        route: "/learning/competitions/campus-ai",
        note: "学习侧竞赛对象；报名以赛事页为准",
      },
    ],
    related: [
      {
        name: "AI内容创作工具岛",
        route: "/capabilities/islands/creator",
        note: "面向创作工具和流程",
      },
    ],
  },
  "/capabilities/islands/education": {
    scene: "教育与课程",
    tool: {
      name: "NotebookLM",
      route: "/capabilities/tools/notebooklm",
      note: "课程资料整理与问答准备",
    },
    host: "苏宁",
    cohosts: ["高校AI课程共建组"],
    members: 64,
    founded: "2026年7月",
    welcome:
      "围绕备课、课程内容、互动和学习资料整理工具，分享能进入真实课堂判断的用法。",
    guide: [
      {
        title: "从课程目标反推资料结构",
        source: "岛主精选",
        summary: "先定学习对象和结果，再决定工具怎么进入备课。",
      },
      {
        title: "教学资料的来源与使用说明",
        source: "品牌资料",
        summary: "整理公开资料、引用和可见范围。",
      },
      {
        title: "第一次带学生用AI工具的课堂记录",
        source: "成员经验",
        summary: "记录课堂节奏、学生疑问和课后调整。",
      },
    ],
    discussions: [
      {
        title: "课程里要不要统一指定工具？",
        author: "周老师",
        kind: "经验讨论",
        summary: "比较统一环境与学生自主选择的利弊。",
      },
      {
        title: "如何让共学不是另一个聊天群",
        author: "陶然",
        kind: "问题求助",
        summary: "围绕课程内容、行动和结果组织交流。",
      },
    ],
    activities: [
      {
        name: "具身智能7日入门实践",
        route: "/learning/bootcamps/paddle-dl",
        note: "训练营对象；参与方式以营期页为准",
      },
    ],
    related: [
      {
        name: "AI研究与阅读工具岛",
        route: "/capabilities/islands/research",
        note: "适合课程研究和资料整理",
      },
    ],
  },
};

const readMemberships = () => {
  try {
    const value = JSON.parse(window.localStorage.getItem(MEMBER_KEY) ?? "[]");
    return Array.isArray(value) ? (value as string[]) : [];
  } catch {
    return [] as string[];
  }
};
const useTop = () =>
  useEffect(() => {
    const reset = () =>
      document.querySelector("main")?.scrollTo({ top: 0, left: 0 });
    reset();
    const frame = requestAnimationFrame(reset);
    return () => cancelAnimationFrame(frame);
  }, []);

export function CapabilityIslandListPage({ config, onNavigate }: PageProps) {
  useTop();
  const [scene, setScene] = useState("全部");
  const items = config.items ?? [];
  const visible = useMemo(
    () =>
      items.filter(
        (item) => scene === "全部" || PROFILES[item.route]?.scene === scene,
      ),
    [items, scene],
  );
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <section className="rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <p className="text-xs tracking-[.18em] text-[#14D1A0]">
          AI能力 · 工具岛
        </p>
        <h1 className="mt-5 max-w-4xl text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
          围绕一个工具，把用法、经验和活动聚在一起
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">
          工具岛围绕具体工具和能力组织内容；社区圈子围绕主题或地域组织人。两者可以关联，但不是同一个空间。
        </p>
        <label className="mt-8 grid max-w-xs gap-2 text-xs text-slate-500">
          应用方向
          <select
            value={scene}
            onChange={(event) => setScene(event.target.value)}
            className="min-h-11 rounded-2xl border border-white/10 bg-[#07131F] px-3 text-sm text-slate-200"
          >
            {[
              "全部",
              ...Array.from(
                new Set(
                  items
                    .map((item) => PROFILES[item.route]?.scene)
                    .filter(Boolean),
                ),
              ),
            ].map((entry) => (
              <option key={entry}>{entry}</option>
            ))}
          </select>
        </label>
      </section>
      {visible.length ? (
        <section className="mt-8 grid gap-5 md:grid-cols-2">
          {visible.map((item) => {
            const p = PROFILES[item.route];
            return (
              <article
                key={item.id}
                className="rounded-[28px] border border-white/8 bg-[#06101A] p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full border border-[#14D1A0]/20 px-3 py-1 text-xs text-[#14D1A0]">
                    {p.scene}
                  </span>
                  <span className="text-xs text-slate-500">
                    {p.members} 位成员
                  </span>
                </div>
                <h2 className="mt-6 text-2xl font-semibold text-slate-100">
                  {item.title}
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-400">
                  {p.welcome}
                </p>
                <div className="mt-6 rounded-[20px] border border-white/8 p-4">
                  <p className="text-xs text-slate-500">关联工具</p>
                  <p className="mt-2 text-sm font-medium text-slate-200">
                    {p.tool.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="mt-6 inline-flex min-h-11 w-full items-center justify-between rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D]"
                >
                  进入工具岛
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="mt-8 rounded-[28px] border border-dashed border-white/10 p-10 text-center">
          <SearchX
            className="mx-auto h-7 w-7 text-slate-600"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-slate-400">当前方向还没有工具岛</p>
        </div>
      )}
    </div>
  );
}

export function CapabilityIslandDetailPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useTop();
  const item = config.item;
  const profile = PROFILES[config.route];
  const [memberships, setMemberships] = useState(readMemberships);
  const [notice, setNotice] = useState("");
  if (!item || !profile) return null;
  const intentSaved = memberships.includes(item.id);
  const toggle = () => {
    if (!isLoggedIn) {
      setNotice("登录后可保存加入意向；当前没有提交成员申请。");
      onLogin?.();
      return;
    }
    const next = intentSaved
      ? memberships.filter((id) => id !== item.id)
      : [...memberships, item.id];
    setMemberships(next);
    window.localStorage.setItem(MEMBER_KEY, JSON.stringify(next));
    setNotice(
      intentSaved
        ? "已取消保存在此设备的加入意向。"
        : "加入意向已保存在此设备；成员申请尚未提交。",
    );
  };
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/islands")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回工具岛
      </button>
      <section className="grid gap-8 rounded-[34px] border border-white/8 bg-[#06101A] p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(290px,.65fr)] md:p-9">
        <div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#14D1A0]/22 bg-[#14D1A0]/7 px-3 py-1.5 text-xs text-[#14D1A0]">
              {profile.scene}
            </span>
            <span className="rounded-full border border-white/8 px-3 py-1.5 text-xs text-slate-400">
              成立于 {profile.founded}
            </span>
          </div>
          <h1 className="mt-6 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
            {item.title}
          </h1>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">
            {profile.welcome}
          </p>
        </div>
        <aside className="rounded-[26px] border border-white/10 bg-white/[0.035] p-5">
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-[#14D1A0]" aria-hidden="true" />
            <span className="text-sm text-slate-300">
              {profile.members} 位成员
            </span>
          </div>
          <button
            type="button"
            onClick={toggle}
            className="mt-5 min-h-12 w-full rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D]"
          >
            {!isLoggedIn
              ? "登录后保存加入意向"
              : intentSaved
                ? "取消加入意向"
                : "保存加入意向"}
          </button>
          <p className="mt-4 text-xs leading-6 text-slate-500">
            公开内容可以直接查看；成员申请通过后才可参与讨论。当前不会提交申请或创建成员资格。
          </p>
          {notice && (
            <p
              role="status"
              className="mt-4 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-3 text-xs leading-6 text-slate-300"
            >
              {notice}
            </p>
          )}
        </aside>
      </section>
      <section className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <p className="text-xs text-[#14D1A0]">岛主精选</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            先从这些用法开始
          </h2>
          <div className="mt-5 space-y-4">
            {profile.guide.map((guide) => (
              <article
                key={guide.title}
                className="rounded-[24px] border border-white/8 bg-white/[0.025] p-5"
              >
                <span className="text-xs text-[#14D1A0]">{guide.source}</span>
                <h3 className="mt-3 text-lg font-semibold text-slate-100">
                  {guide.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-400">
                  {guide.summary}
                </p>
              </article>
            ))}
          </div>
        </div>
        <aside className="self-start rounded-[26px] border border-white/8 bg-[#07131F] p-6 lg:sticky lg:top-6">
          <p className="text-xs text-slate-500">关联工具</p>
          <h2 className="mt-3 text-xl font-semibold text-slate-100">
            {profile.tool.name}
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            {profile.tool.note}
          </p>
          <button
            type="button"
            onClick={() => onNavigate(profile.tool.route)}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#14D1A0]/24 text-sm text-[#14D1A0]"
          >
            查看工具详情
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="mt-7 border-t border-white/8 pt-5">
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Crown className="h-4 w-4" aria-hidden="true" />
              岛主与协作者
            </p>
            <p className="mt-3 text-sm font-medium text-slate-200">
              {profile.host}
            </p>
            <p className="mt-2 text-xs leading-6 text-slate-500">
              副岛主 / 协作者：{profile.cohosts.join("、")}
            </p>
          </div>
        </aside>
      </section>
      <section className="mt-12">
        <p className="text-xs text-[#14D1A0]">成员交流</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-100">
          问题、经验与工作流
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {profile.discussions.map((post) => (
            <article
              key={post.title}
              className="rounded-[24px] border border-white/8 bg-[#06101A] p-5"
            >
              <span className="text-xs text-[#F6C177]">{post.kind}</span>
              <h3 className="mt-3 text-lg font-semibold text-slate-100">
                {post.title}
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-400">
                {post.summary}
              </p>
              <p className="mt-4 text-xs text-slate-600">{post.author}</p>
            </article>
          ))}
        </div>
        <div className="mt-5 rounded-[24px] border border-dashed border-white/12 p-5">
          <p className="text-sm text-slate-300">
            {intentSaved
              ? "加入意向已保存；成员资格确认和发帖尚未开放。"
              : "成员资格确认后可参与讨论。"}
          </p>
          <button
            type="button"
            disabled
            className="mt-4 min-h-10 rounded-full border border-white/10 px-5 text-sm text-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            发布内容
          </button>
        </div>
      </section>
      <section className="mt-12">
        <div className="flex items-center gap-3">
          <Compass className="h-5 w-5 text-[#14D1A0]" aria-hidden="true" />
          <h2 className="text-2xl font-semibold text-slate-100">
            活动与相关工具岛
          </h2>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {[...profile.activities, ...profile.related].map((link) => (
            <button
              type="button"
              key={link.route}
              onClick={() => onNavigate(link.route)}
              className="rounded-[24px] border border-white/8 bg-white/[0.025] p-5 text-left"
            >
              <span className="text-sm font-medium text-slate-100">
                {link.name}
              </span>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {link.note}
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs text-[#14D1A0]">
                查看详情
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
