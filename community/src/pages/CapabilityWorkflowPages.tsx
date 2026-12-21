import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Layers3,
  SearchX,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";

type PageProps = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn?: boolean;
  onLogin?: () => void;
};

type WorkflowStep = {
  title: string;
  purpose: string;
  tool: string;
  toolRoute?: string;
  instruction: string;
  expected: string;
};

type WorkflowProfile = {
  route: string;
  version: string;
  scene: string;
  complexity: "简单" | "中等" | "复杂";
  sourceType: "官方推荐" | "社区共创";
  maintainer: string;
  audience: string;
  goal: string;
  duration: string;
  inputs: string[];
  outputs: string[];
  prerequisites: string[];
  steps: WorkflowStep[];
  example: string;
  limitations: string[];
  license: string;
  updatedAt: string;
};

type WorkflowCopy = {
  sourceId: string;
  title: string;
  sourceVersion: string;
  copiedAt: string;
  steps: WorkflowStep[];
};

const COPY_KEY = "argiai-v8-workflow-copies";
const FAVORITE_KEY = "argiai-v8-workflow-favorites";

const WORKFLOW_PROFILES: Record<string, WorkflowProfile> = {
  "/capabilities/workflows/content-distribution": {
    route: "/capabilities/workflows/content-distribution",
    version: "1.2",
    scene: "内容分发",
    complexity: "中等",
    sourceType: "官方推荐",
    maintainer: "Argi能力编辑",
    audience:
      "需要把一份内容整理成多个渠道版本，并在发布前完成权利与格式检查的创作者或运营人员。",
    goal: "把一份已经完成的内容整理为可逐个平台确认的分发准备包。",
    duration: "约 35 分钟",
    inputs: [
      "一份已完成的图文或视频内容",
      "计划发布的渠道",
      "素材来源与授权说明",
    ],
    outputs: ["各渠道标题与摘要草稿", "素材与尺寸清单", "发布前确认清单"],
    prerequisites: [
      "内容本身已经定稿",
      "能够说明图片、音乐和人物素材的来源",
      "已确定需要适配的渠道",
    ],
    steps: [
      {
        title: "整理原始内容与素材权利",
        purpose:
          "先确认哪些内容可以继续使用，避免在适配完成后才发现素材需要替换。",
        tool: "人工检查",
        instruction:
          "列出正文、图片、音频、人物肖像和引用来源，分别标记可用、待确认或需要替换。",
        expected: "一份素材权利清单，待确认项目不会进入发布准备。",
      },
      {
        title: "提取内容核心信息",
        purpose: "保留同一主题和事实，不让不同渠道版本改变原意。",
        tool: "Kimi",
        toolRoute: "/capabilities/tools/kimi",
        instruction:
          "输入定稿内容，请工具提取主题、三条关键信息、不可改动事实和目标受众。",
        expected: "一份可供后续改写使用的内容摘要。",
      },
      {
        title: "生成渠道版本草稿",
        purpose: "根据渠道长度和阅读习惯形成不同表达，但不自动发布。",
        tool: "Kimi",
        toolRoute: "/capabilities/tools/kimi",
        instruction:
          "按已确认的渠道分别生成标题、摘要、正文结构和建议素材位，并保留原始事实。",
        expected: "每个渠道一份可人工修改的文案草稿。",
      },
      {
        title: "核对链接、尺寸与敏感信息",
        purpose: "在交付前检查容易导致返工的格式和风险项。",
        tool: "人工检查",
        instruction:
          "逐项检查链接、素材尺寸、人物与机构名称、联系方式、敏感信息和必要说明。",
        expected: "一份已标出通过项和待处理项的发布前检查表。",
      },
      {
        title: "形成待确认分发包",
        purpose: "把草稿、素材和检查结果放在一起，交给有权限的人逐个平台确认。",
        tool: "当前工作区",
        instruction:
          "按渠道整理文案、素材、检查表和最终确认人，不执行任何对外发布。",
        expected: "一个等待人工确认的渠道分发准备包。",
      },
    ],
    example:
      "示例结果包含公众号长文摘要、小红书标题与正文草稿、视频号发布说明，以及一份素材权利和发布前确认清单。",
    limitations: [
      "不会连接或操作任何外部平台账号",
      "不会代替权利审核或人工发布确认",
      "渠道规则变化后需要重新核对格式",
    ],
    license:
      "可复制并按自己的任务修改；示例内容仅作结构参考，素材权利由使用者自行确认。",
    updatedAt: "2026-08-17",
  },
  "/capabilities/workflows/course-research": {
    route: "/capabilities/workflows/course-research",
    version: "1.0",
    scene: "学习与研究",
    complexity: "中等",
    sourceType: "官方推荐",
    maintainer: "Argi能力编辑",
    audience: "需要比较课程内容、讲师背景和适合对象的学习者或内容编辑。",
    goal: "把分散的公开课程资料整理成一份来源清楚、便于判断的课程研究卡。",
    duration: "约 45 分钟",
    inputs: ["课程官方页面", "讲师或机构公开资料", "自己的学习目标"],
    outputs: ["课程信息卡", "适合与不适合对象说明", "待核验信息列表"],
    prerequisites: [
      "只使用公开可访问资料",
      "先写清自己的学习目标",
      "保留每条信息的原始来源",
    ],
    steps: [
      {
        title: "收集官方资料",
        purpose: "建立可信的资料起点。",
        tool: "NotebookLM",
        toolRoute: "/capabilities/tools/notebooklm",
        instruction: "导入课程、讲师和机构公开页面，保留原始链接与更新时间。",
        expected: "一组可追溯的课程来源。",
      },
      {
        title: "提取课程结构",
        purpose: "看清课程到底教什么。",
        tool: "NotebookLM",
        toolRoute: "/capabilities/tools/notebooklm",
        instruction:
          "提取目标、目录、形式、时长、费用和前置要求，并标出来源中未说明的字段。",
        expected: "课程结构表与资料缺口。",
      },
      {
        title: "对照个人目标",
        purpose: "把课程信息转换成自己的选择依据。",
        tool: "Kimi",
        toolRoute: "/capabilities/tools/kimi",
        instruction:
          "输入学习目标和课程结构，整理适合点、不适合点与需要进一步询问的问题。",
        expected: "一份个人化判断草稿。",
      },
      {
        title: "人工核对并成卡",
        purpose: "避免把生成判断当成官方事实。",
        tool: "人工检查",
        instruction:
          "逐项回到来源页面核对名称、价格、时间和讲师信息，再形成课程研究卡。",
        expected: "一份来源清楚的课程研究卡。",
      },
    ],
    example:
      "示例结果是一张课程研究卡，包含课程目标、目录、适合对象、费用、来源和三项待确认问题。",
    limitations: [
      "不代替课程提供方的最新说明",
      "不保证外部课程质量",
      "不读取需要登录或付费才能访问的资料",
    ],
    license: "可复制并用于个人研究；引用外部资料时仍需遵守原来源的使用规则。",
    updatedAt: "2026-08-17",
  },
  "/capabilities/workflows/event-brief": {
    route: "/capabilities/workflows/event-brief",
    version: "1.1",
    scene: "活动运营",
    complexity: "简单",
    sourceType: "社区共创",
    maintainer: "Argi社区编辑",
    audience: "需要把活动资料整理成清楚发布说明的社区主理人或活动协作者。",
    goal: "把零散的活动信息整理成一份可检查、可交接的活动发布准备稿。",
    duration: "约 25 分钟",
    inputs: ["活动主题与介绍", "时间地点与参与方式", "海报和主办方资料"],
    outputs: ["活动说明草稿", "海报信息核对表", "报名与联系入口清单"],
    prerequisites: [
      "活动基本信息已经确定",
      "主办方同意公开相关资料",
      "报名入口由活动方提供",
    ],
    steps: [
      {
        title: "补齐活动事实",
        purpose: "确保参与者需要的信息没有缺口。",
        tool: "人工检查",
        instruction:
          "核对主题、对象、时间、地点、费用、名额、主办方和联系入口。",
        expected: "一份无空项的活动事实表。",
      },
      {
        title: "整理活动说明",
        purpose: "让参与者快速判断是否适合。",
        tool: "Kimi",
        toolRoute: "/capabilities/tools/kimi",
        instruction:
          "根据事实表整理活动简介、适合对象、议程和参与提醒，不新增未提供的权益。",
        expected: "一份活动说明草稿。",
      },
      {
        title: "检查海报与入口",
        purpose: "避免文案、海报和报名页信息不一致。",
        tool: "人工检查",
        instruction: "对照海报、说明和报名入口中的日期、地点、费用与联系方式。",
        expected: "一份差异与修正清单。",
      },
      {
        title: "形成待发布材料",
        purpose: "把发布所需材料交给有权限的人确认。",
        tool: "当前工作区",
        instruction: "整理说明、海报、入口和最终确认人，不执行对外发布。",
        expected: "一个等待人工确认的活动发布准备包。",
      },
    ],
    example:
      "示例结果包含一份活动详情草稿、一张海报核对表和一个经过检查的报名入口。",
    limitations: [
      "不会创建真实活动或报名记录",
      "不会核验线下场地安全",
      "不会代替主办方发布",
    ],
    license: "可复制并用于自己的活动准备；活动素材和人物信息须获得相应授权。",
    updatedAt: "2026-08-17",
  },
  "/capabilities/workflows/hardware-compare": {
    route: "/capabilities/workflows/hardware-compare",
    version: "1.0",
    scene: "选型对比",
    complexity: "复杂",
    sourceType: "官方推荐",
    maintainer: "Argi硬件编辑",
    audience: "需要围绕明确场景比较多款AI硬件，但尚未准备采购的个人或团队。",
    goal: "在相同场景和相同资料时点下，把多款硬件整理成可解释的选型对比。",
    duration: "约 60 分钟",
    inputs: ["目标使用场景", "候选产品官方资料", "预算与部署条件"],
    outputs: ["同维度参数表", "场景适配说明", "风险与待确认清单"],
    prerequisites: [
      "先确定真实使用场景",
      "只比较同类产品",
      "记录价格与参数的资料时间",
    ],
    steps: [
      {
        title: "确定比较问题",
        purpose: "避免参数很多却无法支持选择。",
        tool: "人工检查",
        instruction: "写清使用环境、任务、预算、部署与维护条件。",
        expected: "一份选型问题定义。",
      },
      {
        title: "收集同源资料",
        purpose: "让候选产品在相同维度下可比较。",
        tool: "NotebookLM",
        toolRoute: "/capabilities/tools/notebooklm",
        instruction: "导入官方规格、说明和公开支持资料，记录资料日期。",
        expected: "一组带来源的候选产品资料。",
      },
      {
        title: "生成同维度表",
        purpose: "把参数与使用场景对应起来。",
        tool: "Kimi",
        toolRoute: "/capabilities/tools/kimi",
        instruction:
          "按性能、接口、部署、维护、价格和风险形成同维度草稿，缺失项保持为空。",
        expected: "一份不补猜缺失数据的对比表。",
      },
      {
        title: "核对风险和结论",
        purpose: "区分事实、推断和最终购买决定。",
        tool: "人工检查",
        instruction:
          "回看每个来源，标注已核实参数、场景推断和仍需厂商确认的问题。",
        expected: "一份带边界的选型建议。",
      },
    ],
    example:
      "示例结果包含三款设备的同维度参数表、两个场景下的适配说明和一份采购前待确认问题。",
    limitations: [
      "不代替现场测试和厂商确认",
      "不承诺价格、交期或兼容性",
      "不会自动提交采购或咨询",
    ],
    license: "可复制并用于内部选型；产品资料的再使用受原厂商条款约束。",
    updatedAt: "2026-08-17",
  },
};

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
};

const useMainScrollTop = () => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "auto" });
  }, []);
};

const profileFor = (route: string) => WORKFLOW_PROFILES[route];

const copyWorkflow = (item: V2CatalogItem, profile: WorkflowProfile) => {
  const existing = readJson<WorkflowCopy[]>(COPY_KEY, []);
  const found = existing.find((copy) => copy.sourceId === item.id);
  if (found) return { saved: false, copy: found };
  const copy: WorkflowCopy = {
    sourceId: item.id,
    title: item.title,
    sourceVersion: profile.version,
    copiedAt: new Date().toISOString(),
    steps: profile.steps,
  };
  window.localStorage.setItem(COPY_KEY, JSON.stringify([...existing, copy]));
  return { saved: true, copy };
};

export function CapabilityWorkflowListPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const items = config.items ?? [];
  const [scene, setScene] = useState("全部");
  const [source, setSource] = useState("全部");
  const [complexity, setComplexity] = useState("全部");
  const [sort, setSort] = useState("推荐");
  const [notice, setNotice] = useState("");
  const [favorites, setFavorites] = useState(() =>
    readJson<string[]>(FAVORITE_KEY, []),
  );
  const visible = useMemo(() => {
    const filtered = items.filter((entry) => {
      const profile = profileFor(entry.route);
      return (
        profile &&
        (scene === "全部" || profile.scene === scene) &&
        (source === "全部" || profile.sourceType === source) &&
        (complexity === "全部" || profile.complexity === complexity)
      );
    });
    if (sort === "步骤较少")
      return [...filtered].sort(
        (a, b) =>
          profileFor(a.route).steps.length - profileFor(b.route).steps.length,
      );
    if (sort === "最近更新")
      return [...filtered].sort((a, b) =>
        profileFor(b.route).updatedAt.localeCompare(
          profileFor(a.route).updatedAt,
        ),
      );
    return filtered;
  }, [complexity, items, scene, sort, source]);

  const toggleFavorite = (id: string) => {
    if (!isLoggedIn) {
      setNotice("登录后可收藏工作流；当前没有写入个人收藏。");
      onLogin?.();
      return;
    }
    const next = favorites.includes(id)
      ? favorites.filter((entry) => entry !== id)
      : [...favorites, id];
    window.localStorage.setItem(FAVORITE_KEY, JSON.stringify(next));
    setFavorites(next);
  };

  const handleCopy = (entry: V2CatalogItem, profile: WorkflowProfile) => {
    if (!isLoggedIn) {
      setNotice("登录后可复制到我的工作流；当前没有创建个人副本。");
      onLogin?.();
      return;
    }
    const result = copyWorkflow(entry, profile);
    setNotice(
      result.saved
        ? `已把《${entry.title}》复制到此设备，你可以保留这份步骤快照继续整理。`
        : `此设备已有《${entry.title}》的 ${result.copy.sourceVersion} 版副本，本次没有覆盖。`,
    );
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回AI能力
      </button>
      <header className="grid gap-8 border-b border-white/8 pb-9 md:grid-cols-[minmax(0,1fr)_minmax(260px,.45fr)] md:items-end">
        <div>
          <p className="text-xs text-[#14D1A0]">AI能力</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            工作流广场
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">
            查看一套任务需要准备什么、经过哪些步骤、会得到什么，再复制一份按自己的情况修改。
          </p>
        </div>
        <div className="rounded-[26px] border border-white/8 bg-white/[0.025] p-5">
          <Sparkles className="h-5 w-5 text-[#14D1A0]" aria-hidden="true" />
          <p className="mt-4 text-sm leading-7 text-slate-300">
            这里展示的是可修改的步骤模板。复制不会连接账号，也不会替你运行工具。
          </p>
        </div>
      </header>

      <section
        aria-label="筛选工作流"
        className="mt-8 grid gap-3 rounded-[26px] border border-white/8 bg-[#06101A] p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {[
          [
            "场景",
            scene,
            setScene,
            [
              "全部",
              ...Array.from(
                new Set(
                  items
                    .map((entry) => profileFor(entry.route)?.scene)
                    .filter(Boolean) as string[],
                ),
              ),
            ],
          ],
          ["来源", source, setSource, ["全部", "官方推荐", "社区共创"]],
          [
            "复杂度",
            complexity,
            setComplexity,
            ["全部", "简单", "中等", "复杂"],
          ],
          ["排序", sort, setSort, ["推荐", "步骤较少", "最近更新"]],
        ].map(([label, value, setter, options]) => (
          <label key={label as string} className="relative">
            <span className="mb-2 block text-[11px] text-slate-500">
              {label as string}
            </span>
            <select
              value={value as string}
              onChange={(event) =>
                (setter as React.Dispatch<React.SetStateAction<string>>)(
                  event.target.value,
                )
              }
              className="min-h-11 w-full appearance-none rounded-2xl border border-white/10 bg-[#091623] px-4 pr-10 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              {(options as string[]).map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute bottom-3.5 right-3 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
          </label>
        ))}
      </section>
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/6 px-4 py-3 text-sm text-slate-300"
        >
          {notice}
        </p>
      )}

      {visible.length ? (
        <div className="mt-7 grid gap-5 lg:grid-cols-2">
          {visible.map((entry) => {
            const profile = profileFor(entry.route);
            const isFavorite = favorites.includes(entry.id);
            return (
              <article
                key={entry.id}
                className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(entry.route)}
                  aria-label={`查看${entry.title}`}
                  className="group block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#14D1A0]"
                >
                  <div className="relative h-52 overflow-hidden">
                    <img
                      src={entry.cover}
                      alt=""
                      width="1200"
                      height="760"
                      loading="lazy"
                      className="h-full w-full object-cover opacity-55 transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#06101A] via-[#06101A]/40 to-transparent" />
                    <div className="absolute bottom-5 left-5 right-5 flex flex-wrap gap-2">
                      <span className="rounded-full border border-[#14D1A0]/25 bg-[#06101A]/80 px-3 py-1 text-[11px] text-[#14D1A0]">
                        {profile.sourceType}
                      </span>
                      <span className="rounded-full border border-white/10 bg-[#06101A]/80 px-3 py-1 text-[11px] text-slate-300">
                        {profile.complexity}
                      </span>
                    </div>
                  </div>
                  <div className="p-5 md:p-6">
                    <div className="flex items-start justify-between gap-5">
                      <div>
                        <p className="text-xs text-slate-500">
                          {profile.scene}
                        </p>
                        <h2 className="mt-2 text-2xl font-semibold text-slate-100">
                          {entry.title}
                        </h2>
                      </div>
                      <ArrowRight
                        className="mt-3 h-5 w-5 shrink-0 text-slate-600 transition group-hover:translate-x-1 group-hover:text-[#14D1A0]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-4 text-sm leading-7 text-slate-400">
                      {entry.summary}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers3 className="h-4 w-4" aria-hidden="true" />
                        {profile.steps.length} 个步骤
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Wrench className="h-4 w-4" aria-hidden="true" />
                        {
                          new Set(profile.steps.map((step) => step.tool)).size
                        }{" "}
                        种工具
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="h-4 w-4" aria-hidden="true" />
                        {profile.duration}
                      </span>
                    </div>
                  </div>
                </button>
                <div className="flex flex-wrap gap-2 border-t border-white/8 px-5 py-4 md:px-6">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(entry.id)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                  >
                    {isFavorite ? (
                      <Check
                        className="h-4 w-4 text-[#14D1A0]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                    )}
                    {isFavorite ? "已收藏" : isLoggedIn ? "收藏" : "登录后收藏"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(entry, profile)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#14D1A0]/25 px-4 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    {isLoggedIn ? "复制到我的工作流" : "登录后复制"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="mt-7 rounded-[28px] border border-dashed border-white/10 px-6 py-16 text-center">
          <SearchX
            className="mx-auto h-8 w-8 text-slate-600"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-xl font-semibold text-slate-200">
            没有同时符合这些条件的工作流
          </h2>
          <button
            type="button"
            onClick={() => {
              setScene("全部");
              setSource("全部");
              setComplexity("全部");
            }}
            className="mt-5 rounded-full border border-white/10 px-5 py-2.5 text-sm text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            清除筛选
          </button>
        </section>
      )}
    </div>
  );
}

export function CapabilityWorkflowDetailPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const item = config.item!;
  const profile = profileFor(config.route);
  const [notice, setNotice] = useState("");
  const [favorites, setFavorites] = useState(() =>
    readJson<string[]>(FAVORITE_KEY, []),
  );
  if (!profile) return null;
  const isFavorite = favorites.includes(item.id);
  const toolCount = new Set(profile.steps.map((step) => step.tool)).size;
  const handleCopy = () => {
    if (!isLoggedIn) {
      setNotice("登录后可复制到我的工作流；当前没有创建个人副本。");
      onLogin?.();
      return;
    }
    const result = copyWorkflow(item, profile);
    setNotice(
      result.saved
        ? `已复制 ${profile.version} 版到此设备。它是一份独立步骤快照，原模板更新不会覆盖它。`
        : `此设备已有 ${result.copy.sourceVersion} 版副本，本次没有覆盖。`,
    );
  };
  const toggleFavorite = () => {
    if (!isLoggedIn) {
      setNotice("登录后可收藏工作流；当前没有写入个人收藏。");
      onLogin?.();
      return;
    }
    const next = isFavorite
      ? favorites.filter((entry) => entry !== item.id)
      : [...favorites, item.id];
    window.localStorage.setItem(FAVORITE_KEY, JSON.stringify(next));
    setFavorites(next);
    setNotice(isFavorite ? "已从收藏中移除。" : "已收藏在此设备。");
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/workflows")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回工作流广场
      </button>
      <section className="grid gap-8 overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:grid-cols-[minmax(0,1.45fr)_minmax(290px,.65fr)] md:p-9">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#14D1A0]/28 bg-[#14D1A0]/8 px-3 py-1.5 text-[11px] text-[#14D1A0]">
              {profile.sourceType}
            </span>
            <span className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-slate-400">
              {profile.scene}
            </span>
            <span className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-slate-400">
              {profile.complexity}
            </span>
          </div>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            {item.title}
          </h1>
          <p className="mt-3 text-sm text-slate-500">
            由 {profile.maintainer} 维护 · 版本 {profile.version}
          </p>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
            {profile.goal}
          </p>
          <p className="mt-5 text-sm leading-7 text-slate-500">
            适合：{profile.audience}
          </p>
        </div>
        <aside className="self-start rounded-[26px] border border-white/10 bg-white/[0.035] p-5 md:sticky md:top-6 md:p-6">
          <p className="text-xs text-slate-500">把这套步骤变成自己的副本</p>
          <button
            type="button"
            onClick={handleCopy}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            {isLoggedIn ? "复制到我的工作流" : "登录后复制"}
          </button>
          <button
            type="button"
            onClick={toggleFavorite}
            className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            {isFavorite ? (
              <Check className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
            {isFavorite ? "已收藏" : isLoggedIn ? "收藏" : "登录后收藏"}
          </button>
          <p className="mt-4 text-xs leading-6 text-slate-500">
            复制会在此设备保存独立步骤快照，不会运行工具或覆盖已有副本。
          </p>
          {notice && (
            <p
              role="status"
              className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/6 p-3 text-xs leading-6 text-slate-300"
            >
              {notice}
            </p>
          )}
        </aside>
        <dl className="grid gap-3 sm:grid-cols-3 md:col-span-2">
          {[
            ["预计用时", profile.duration],
            ["步骤", `${profile.steps.length} 个`],
            ["涉及工具", `${toolCount} 种`],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[20px] border border-white/8 bg-white/[0.025] p-4"
            >
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-2 text-lg font-medium text-slate-200">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-7">
          <p className="text-xs text-[#14D1A0]">开始前准备</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            需要带进来的内容
          </h2>
          <ul className="mt-5 space-y-3">
            {profile.inputs.map((input) => (
              <li
                key={input}
                className="flex gap-3 text-sm leading-7 text-slate-300"
              >
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#14D1A0]" />
                {input}
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-white/8 pt-5">
            <p className="text-xs text-slate-500">前置条件</p>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              {profile.prerequisites.join("；")}。
            </p>
          </div>
        </article>
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-7">
          <p className="text-xs text-[#F6C177]">完成后得到</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            可以继续检查和使用的结果
          </h2>
          <ul className="mt-5 space-y-3">
            {profile.outputs.map((output) => (
              <li
                key={output}
                className="flex gap-3 text-sm leading-7 text-slate-300"
              >
                <Check
                  className="mt-1.5 h-4 w-4 shrink-0 text-[#F6C177]"
                  aria-hidden="true"
                />
                {output}
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-white/8 pt-5">
            <p className="text-xs text-slate-500">示例结果</p>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              {profile.example}
            </p>
          </div>
        </article>
      </section>

      <section className="mt-12">
        <p className="text-xs text-[#14D1A0]">完整步骤</p>
        <h2 className="mt-3 text-3xl font-semibold text-slate-100">
          从准备到可检查的结果
        </h2>
        <div className="relative mt-8 space-y-5 before:absolute before:bottom-8 before:left-[22px] before:top-8 before:w-px before:bg-white/10">
          {profile.steps.map((step, index) => (
            <article
              key={step.title}
              className="relative grid gap-5 rounded-[28px] border border-white/8 bg-[#06101A] p-5 pl-[72px] md:grid-cols-[minmax(0,1fr)_minmax(220px,.45fr)] md:p-7 md:pl-[86px]"
            >
              <span className="absolute left-5 top-6 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-[#07131F] text-sm font-semibold text-[#14D1A0] md:left-7">
                {index + 1}
              </span>
              <div>
                <h3 className="text-xl font-semibold text-slate-100">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-slate-400">
                  {step.purpose}
                </p>
                <div className="mt-5 rounded-[18px] border border-white/8 bg-white/[0.025] p-4">
                  <p className="text-[11px] text-slate-500">怎么做</p>
                  <p className="mt-2 text-sm leading-7 text-slate-300">
                    {step.instruction}
                  </p>
                </div>
              </div>
              <aside className="self-start rounded-[20px] border border-white/8 p-4">
                <p className="text-[11px] text-slate-500">使用</p>
                {step.toolRoute ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(step.toolRoute!)}
                    className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#14D1A0]/25 px-4 text-sm text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                  >
                    {step.tool}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <p className="mt-2 text-sm font-medium text-slate-200">
                    {step.tool}
                  </p>
                )}
                <p className="mt-5 text-[11px] text-slate-500">这一步的结果</p>
                <p className="mt-2 text-sm leading-7 text-slate-300">
                  {step.expected}
                </p>
              </aside>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-10 rounded-[28px] border border-white/8 p-6 md:p-8">
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <p className="text-xs text-[#F6C177]">使用边界</p>
            <h2 className="mt-3 text-2xl font-semibold text-slate-100">
              复制模板不等于任务已经完成
            </h2>
            <ul className="mt-5 space-y-3">
              {profile.limitations.map((limit) => (
                <li
                  key={limit}
                  className="flex gap-3 text-sm leading-7 text-slate-400"
                >
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F6C177]" />
                  {limit}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs text-slate-500">复用说明</p>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              {profile.license}
            </p>
            <p className="mt-6 text-xs leading-6 text-slate-600">
              来源：{item.source} · 模板更新：{profile.updatedAt} · 当前版本：
              {profile.version}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
