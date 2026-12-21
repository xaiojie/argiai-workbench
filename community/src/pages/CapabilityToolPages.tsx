import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Boxes,
  Check,
  ExternalLink,
  GitCompareArrows,
  Info,
  Plus,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";

type PageProps = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn?: boolean;
  onLogin?: () => void;
};

type ToolProfile = {
  route: string;
  officialUrl: string;
  officialDomain: string;
  productType: string;
  scenes: string[];
  audience: string;
  notFor: string;
  platforms: string[];
  price: string;
  start: string[];
  capabilities: { title: string; body: string }[];
  limitations: string[];
  review: {
    route: string;
    title: string;
    summary: string;
    ease: string;
    effect: string;
    value: string;
    basis: string;
  };
  island?: {
    route: string;
    name: string;
    host: string;
    members: number;
    note: string;
  };
  relatedWorkflows?: {
    route: string;
    title: string;
    summary: string;
    role: string;
  }[];
  relatedTools?: {
    route: string;
    title: string;
    summary: string;
    relation: string;
  }[];
  relatedCourses?: {
    route: string;
    title: string;
    summary: string;
    status: string;
  }[];
};

const FAVORITE_KEY = "argi-v8-tool-favorites";
const COMPARE_KEY = "argi-v8-tool-compare";
const RATING_KEY = "argi-v8-tool-ratings";
const CATEGORY_KEY = "argi-v8-tool-categories";
const CATEGORY_ORDER_KEY = "argi-v8-tool-category-order";

const TOOL_PROFILES: Record<string, ToolProfile> = {
  "/capabilities/tools/cursor": {
    route: "/capabilities/tools/cursor",
    officialUrl: "https://www.cursor.com/",
    officialDomain: "cursor.com",
    productType: "AI代码编辑器",
    scenes: ["编程开发", "代码理解", "工程修改"],
    audience: "已经会管理代码文件，希望缩短阅读、修改和排查时间的开发者",
    notFor: "尚不了解文件、版本和运行结果，也不准备检查AI修改的人",
    platforms: ["macOS", "Windows", "Linux"],
    price: "可免费使用部分能力；订阅和用量价格以官网当前方案为准",
    start: [
      "打开一个可回退的练习工程",
      "先让工具解释代码，不直接接受大范围修改",
      "逐个检查变更并运行测试",
    ],
    capabilities: [
      {
        title: "理解代码库",
        body: "围绕当前工程中的文件和上下文解释代码、定位关联位置。",
      },
      {
        title: "辅助编辑",
        body: "根据明确要求生成或修改代码，并把变更留在工程中供用户检查。",
      },
      {
        title: "支持工程迭代",
        body: "适合配合版本管理、测试和代码审查处理多文件任务。",
      },
    ],
    limitations: [
      "生成结果仍需开发者审查和测试",
      "大范围修改前应先建立可回退版本",
      "真实效果受代码库质量、模型和上下文影响",
    ],
    review: {
      route: "/capabilities/reviews/coding-assistants",
      title: "代码助手怎么选",
      summary:
        "重点比较代码理解、工程编辑和变更可控性，不用单次生成速度代替工程质量。",
      ease: "已有编辑器经验的开发者较容易上手",
      effect: "适合阅读、补全和受控修改，结果依赖检查与测试",
      value: "高频开发使用更容易体现价值，偶尔使用应先核对订阅方案",
      basis:
        "基于公开产品资料与典型开发流程整理，尚未完成同一代码库的统一基准实测。",
    },
    island: {
      route: "/capabilities/islands/coding",
      name: "AI编程工具岛",
      host: "陈墨",
      members: 118,
      note: "交流代码理解、开发、测试和文档任务中的实际用法与问题。",
    },
  },
  "/capabilities/tools/kimi": {
    route: "/capabilities/tools/kimi",
    officialUrl: "https://www.kimi.com/",
    officialDomain: "kimi.com",
    productType: "通用AI助手",
    scenes: ["资料阅读", "写作整理", "日常问答"],
    audience: "需要用中文处理资料、梳理思路或完成日常文字工作的用户",
    notFor: "要求回答天然等同权威结论，或不准备核对重要事实的人",
    platforms: ["网页", "移动端"],
    price: "可直接使用；具体额度和增值服务以官网当前说明为准",
    start: [
      "先说明你要得到的结果",
      "提供必要资料并要求区分原文与判断",
      "对关键事实回到来源复核",
    ],
    capabilities: [
      {
        title: "阅读与梳理",
        body: "围绕用户提供或选择的资料提炼结构、要点和待核问题。",
      },
      { title: "中文表达", body: "支持日常问答、写作辅助和多轮讨论。" },
      {
        title: "任务协助",
        body: "可把模糊问题拆成步骤，但重要决定仍由用户判断。",
      },
    ],
    limitations: [
      "回答可能出现遗漏或错误",
      "重要事实、引用和时效信息需要回看原文",
      "不要直接输入无授权的敏感资料",
    ],
    review: {
      route: "/capabilities/reviews/research-tools",
      title: "研究与资料工具怎么选",
      summary: "比较资料来源、引用可追溯性、中文表达和持续整理能力。",
      ease: "对话式使用门槛较低",
      effect: "适合中文资料梳理与写作辅助，事实准确性仍需复核",
      value: "适合高频阅读和文字工作，具体额度以官网为准",
      basis:
        "基于公开产品资料与资料整理场景归纳，尚未完成同一资料集的统一基准实测。",
    },
    relatedWorkflows: [
      {
        route: "/capabilities/workflows/content-distribution",
        title: "作品多平台分发准备",
        summary:
          "用 Kimi 提取定稿内容的关键信息并生成渠道版本草稿，最终仍由用户逐项检查和确认。",
        role: "内容摘要与渠道文案草稿",
      },
      {
        route: "/capabilities/workflows/event-brief",
        title: "活动信息发布准备",
        summary:
          "用 Kimi 把已经核实的活动事实整理成说明草稿，不替代主办方确认和发布。",
        role: "活动说明草稿",
      },
    ],
    relatedTools: [
      {
        route: "/capabilities/tools/notebooklm",
        title: "NotebookLM",
        summary: "适合围绕指定资料阅读、问答和整理，并从回答回看来源。",
        relation: "同属研究与资料工具评测",
      },
    ],
  },
  "/capabilities/tools/notebooklm": {
    route: "/capabilities/tools/notebooklm",
    officialUrl: "https://notebooklm.google.com/",
    officialDomain: "notebooklm.google.com",
    productType: "资料研究助手",
    scenes: ["来源问答", "资料研究", "内容理解"],
    audience: "希望围绕一组指定来源进行阅读、提问和整理的学习者与研究者",
    notFor: "需要它脱离所选来源直接给出完整行业结论的人",
    platforms: ["网页", "移动端"],
    price: "需要Google账号；可用功能与额度取决于账号、地区和方案",
    start: [
      "建立一个明确主题的笔记本",
      "加入有权使用且来源清楚的资料",
      "通过引用回看原文并补齐缺口",
    ],
    capabilities: [
      {
        title: "围绕来源回答",
        body: "把用户选择的资料作为主要依据，便于从回答回到原文。",
      },
      {
        title: "组织研究资料",
        body: "将多份来源放在同一研究空间中进行提问和整理。",
      },
      {
        title: "生成理解辅助",
        body: "可生成摘要等辅助内容，帮助快速进入资料主题。",
      },
    ],
    limitations: [
      "结果质量取决于所选来源",
      "账号、地区和版本会影响可用功能",
      "来源本身的错误不会被工具自动消除",
    ],
    review: {
      route: "/capabilities/reviews/research-tools",
      title: "研究与资料工具怎么选",
      summary: "重点比较来源约束、引用回看、资料组织和跨来源理解。",
      ease: "建立来源集合后流程清楚",
      effect: "适合围绕指定资料问答和整理，不替代来源质量判断",
      value: "对持续研究项目更有价值，账号与额度条件需先确认",
      basis:
        "基于Google公开帮助资料与来源驱动研究流程整理，尚未完成统一资料集实测。",
    },
    island: {
      route: "/capabilities/islands/research",
      name: "AI研究与阅读工具岛",
      host: "何远",
      members: 142,
      note: "围绕来源资料、阅读、笔记和报告整理交流方法与经验。",
    },
    relatedWorkflows: [
      {
        route: "/capabilities/workflows/course-research",
        title: "课程资料研究与整理",
        summary:
          "把课程、讲师和机构的公开资料放进来源集合，提取结构后再回到原文核对。",
        role: "来源收集与课程结构提取",
      },
      {
        route: "/capabilities/workflows/hardware-compare",
        title: "硬件选型资料对比",
        summary:
          "围绕官方规格与公开支持资料建立来源集合，为同维度对比保留可追溯依据。",
        role: "官方资料归集",
      },
    ],
    relatedTools: [
      {
        route: "/capabilities/tools/kimi",
        title: "Kimi",
        summary: "适合中文长文本阅读、资料整理与日常问答。",
        relation: "同属研究与资料工具评测",
      },
    ],
  },
  "/capabilities/tools/comfyui": {
    route: "/capabilities/tools/comfyui",
    officialUrl: "https://www.comfy.org/",
    officialDomain: "comfy.org",
    productType: "节点式生成工作流工具",
    scenes: ["图像生成", "流程复用", "本地创作"],
    audience: "愿意理解节点、模型和设备条件，希望精细控制生成流程的创作者",
    notFor: "只需要立刻输入一句话得到结果，不准备管理模型和运行环境的人",
    platforms: ["本地安装", "开源生态"],
    price: "开源软件；本地运行成本取决于设备、模型和使用方式",
    start: [
      "先确认设备和安装条件",
      "从官方基础工作流理解输入与输出",
      "保存可复用流程并记录所用模型",
    ],
    capabilities: [
      {
        title: "节点式编排",
        body: "把模型、输入、处理和输出组织成可观察的节点流程。",
      },
      {
        title: "复用创作流程",
        body: "工作流可保存、调整和复用，适合稳定重复的生成任务。",
      },
      {
        title: "本地控制",
        body: "可在本地环境运行并管理模型，但需要相应设备与维护能力。",
      },
    ],
    limitations: [
      "安装、模型和显存要求可能带来学习成本",
      "第三方节点与模型的许可和安全需要单独核对",
      "复杂工作流需要持续维护版本与依赖",
    ],
    review: {
      route: "/capabilities/reviews/image-workflows",
      title: "图像工作流怎么选",
      summary: "比较可控程度、工作流复用、设备要求和生态维护成本。",
      ease: "节点概念和本地环境带来较高上手成本",
      effect: "适合需要可控、可复用流程的创作者",
      value: "软件开源，但设备、模型与维护仍有真实成本",
      basis:
        "基于ComfyUI公开文档与节点工作流特征整理，尚未完成不同设备的统一性能实测。",
    },
    island: {
      route: "/capabilities/islands/creator",
      name: "AI内容创作工具岛",
      host: "林晓",
      members: 86,
      note: "交流节点、模型、素材权利和创作流程中的用法与问题。",
    },
    relatedCourses: [
      {
        route: "/learning/courses/v1-2",
        title: "ComfyUI工作流搭建完全指南",
        summary: "理解节点式图像工作流，并搭建一条可复用的视觉生产流程。",
        status: "资料示例",
      },
    ],
  },
};

const readIds = (key: string) => {
  if (typeof window === "undefined") return [] as string[];
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [] as string[];
  }
};

const writeIds = (key: string, value: string[]) =>
  window.localStorage.setItem(key, JSON.stringify(value));

const readRatings = () => {
  if (typeof window === "undefined") return {} as Record<string, number>;
  try {
    const value = JSON.parse(window.localStorage.getItem(RATING_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && entry[1] >= 1 && entry[1] <= 5,
      ),
    );
  } catch {
    return {} as Record<string, number>;
  }
};

const writeRatings = (value: Record<string, number>) =>
  window.localStorage.setItem(RATING_KEY, JSON.stringify(value));

const readCategories = () => {
  if (typeof window === "undefined") return {} as Record<string, string>;
  try {
    const value = JSON.parse(window.localStorage.getItem(CATEGORY_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] =>
          typeof entry[0] === "string" && typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
};

const writeCategories = (value: Record<string, string>) =>
  window.localStorage.setItem(CATEGORY_KEY, JSON.stringify(value));

const toolFor = (route: string) => TOOL_PROFILES[route];
const toolNameFor = (route: string) =>
  ({
    cursor: "Cursor",
    kimi: "Kimi",
    notebooklm: "NotebookLM",
    comfyui: "ComfyUI",
  })[route.split("/").pop() ?? ""] ?? "AI工具";

const useMainScrollTop = () => {
  useEffect(() => {
    const reset = () => {
      window.scrollTo({ top: 0, left: 0 });
      document.scrollingElement?.scrollTo({ top: 0, left: 0 });
      document.querySelector("main")?.scrollTo({ top: 0, left: 0 });
    };
    reset();
    const frame = window.requestAnimationFrame(reset);
    return () => window.cancelAnimationFrame(frame);
  }, []);
};

function FilterRow({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
      <span className="w-16 shrink-0 text-xs text-slate-500">{label}</span>
      {values.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`min-h-9 shrink-0 rounded-full border px-3 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${value === option ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#14D1A0]" : "border-white/8 text-slate-400 hover:border-white/15"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function CapabilityToolListPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const [scene, setScene] = useState("全部");
  const [type, setType] = useState("全部");
  const [cost, setCost] = useState("全部");
  const [favorites, setFavorites] = useState(() => readIds(FAVORITE_KEY));
  const [compare, setCompare] = useState(() => readIds(COMPARE_KEY));
  const items = config.items ?? [];
  const visible = useMemo(
    () =>
      items.filter((entry) => {
        const profile = toolFor(entry.route);
        if (!profile) return false;
        const costMatch =
          cost === "全部" ||
          (cost === "可免费开始"
            ? !profile.price.includes("本地运行成本")
            : profile.price.includes("成本"));
        return (
          (scene === "全部" || profile.scenes.includes(scene)) &&
          (type === "全部" || profile.productType === type) &&
          costMatch
        );
      }),
    [cost, items, scene, type],
  );

  const toggle = (
    key: string,
    values: string[],
    setValues: (value: string[]) => void,
    id: string,
  ) => {
    if (!isLoggedIn) {
      onLogin?.();
      return;
    }
    const next = values.includes(id)
      ? values.filter((entry) => entry !== id)
      : [...values, id];
    writeIds(key, next);
    setValues(next);
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="mb-8 border-b border-white/8 pb-8">
        <p className="text-xs text-[#14D1A0]">AI 能力</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100 md:text-5xl">
          AI 工具岛
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
          从实际任务出发了解工具能做什么、适合谁、有哪些限制，再决定是否前往官网使用。
        </p>
      </header>
      <div className="mb-8 space-y-3 rounded-[24px] border border-white/8 bg-white/[0.025] p-4 md:p-5">
        <FilterRow
          label="使用场景"
          values={["全部", "编程开发", "资料阅读", "来源问答", "图像生成"]}
          value={scene}
          onChange={setScene}
        />
        <FilterRow
          label="工具类型"
          values={[
            "全部",
            "AI代码编辑器",
            "通用AI助手",
            "资料研究助手",
            "节点式生成工作流工具",
          ]}
          value={type}
          onChange={setType}
        />
        <FilterRow
          label="费用方式"
          values={["全部", "可免费开始", "需要设备成本"]}
          value={cost}
          onChange={setCost}
        />
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-6 text-slate-500" aria-live="polite">
          找到 {visible.length} 个工具
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/capabilities/compare")}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 hover:border-[#14D1A0]/35 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          查看对比（{compare.length}）
        </button>
      </div>
      {visible.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {visible.map((entry) => {
            const profile = toolFor(entry.route)!;
            const isFavorite = favorites.includes(entry.id);
            const inCompare = compare.includes(entry.id);
            return (
              <article
                key={entry.id}
                className="overflow-hidden rounded-[28px] border border-white/8 bg-[#06101A]"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(entry.route)}
                  aria-label={`打开${entry.title}详情`}
                  className="group block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#14D1A0]"
                >
                  <div className="relative h-48 overflow-hidden">
                    <img
                      src={entry.cover}
                      alt=""
                      width="1200"
                      height="760"
                      className="h-full w-full object-cover opacity-65 transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#06101A] via-[#06101A]/30 to-transparent" />
                    <span className="absolute left-5 top-5 rounded-full border border-white/12 bg-[#06101A]/75 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur">
                      {profile.productType}
                    </span>
                  </div>
                  <div className="p-5 md:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-2xl font-semibold text-slate-100">
                          {entry.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                          {entry.provider}
                        </p>
                      </div>
                      <ArrowRight
                        className="mt-1 h-5 w-5 text-slate-600 transition group-hover:translate-x-1 group-hover:text-[#14D1A0]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-4 text-sm leading-7 text-slate-400">
                      {entry.summary}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {profile.scenes.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/8 px-2.5 py-1 text-[11px] text-slate-500"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
                <div className="flex flex-wrap gap-2 border-t border-white/8 px-5 py-4 md:px-6">
                  <button
                    type="button"
                    onClick={() =>
                      toggle(FAVORITE_KEY, favorites, setFavorites, entry.id)
                    }
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    {isFavorite ? (
                      <Check
                        className="h-4 w-4 text-[#14D1A0]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                    )}
                    {!isLoggedIn
                      ? "登录后收藏"
                      : isFavorite
                        ? "已收藏"
                        : "收藏"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggle(COMPARE_KEY, compare, setCompare, entry.id)
                    }
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    {inCompare ? (
                      <Check
                        className="h-4 w-4 text-[#14D1A0]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                    {!isLoggedIn
                      ? "登录后比较"
                      : inCompare
                        ? "已加入对比"
                        : "加入对比"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[28px] border border-dashed border-white/10 px-6 py-16 text-center">
          <p className="text-sm text-slate-400">没有同时符合这些条件的工具。</p>
          <button
            type="button"
            onClick={() => {
              setScene("全部");
              setType("全部");
              setCost("全部");
            }}
            className="mt-4 rounded-full border border-white/10 px-4 py-2 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
          >
            清除筛选
          </button>
        </div>
      )}
    </div>
  );
}

function ExternalUseDialog({
  open,
  item,
  profile,
  onClose,
}: {
  open: boolean;
  item: V2CatalogItem;
  profile: ToolProfile;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setAttempted(false);
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      className="fixed left-1/2 top-1/2 m-0 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[28px] border border-white/10 bg-[#07131F] p-0 text-slate-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-6 md:p-7">
        <div className="flex items-start justify-between gap-5">
          <div>
            <p className="text-xs text-[#14D1A0]">
              {attempted ? "官网打开请求已发出" : "即将离开 Argi"}
            </p>
            <h2 className="mt-2 text-2xl font-semibold">
              {attempted
                ? `查看 ${item.title} 官网`
                : `前往 ${item.title} 官网`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭离站提示"
            className="grid min-h-11 min-w-11 place-items-center rounded-full border border-white/10 text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {attempted ? (
          <div
            className="mt-5 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4"
            role="status"
            aria-live="polite"
          >
            <p className="text-sm leading-7 text-slate-200">
              已请求在新标签页打开 {profile.officialDomain}
              。如果没有看到新页面，请允许浏览器打开新窗口后重试。
            </p>
            <p className="mt-2 text-xs leading-6 text-slate-400">
              这一步只表示你点击了官网入口，不代表你已登录、订阅或使用该工具。
            </p>
          </div>
        ) : (
          <p className="mt-5 text-sm leading-7 text-slate-400">
            你将打开{" "}
            <span className="text-slate-200">{profile.officialDomain}</span>
            。账号、订阅、上传内容和使用结果由该网站处理，Argi
            不会替你完成授权或付费。
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-full border border-white/10 px-5 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            {attempted ? "返回工具详情" : "留在本页"}
          </button>
          <button
            type="button"
            onClick={() => {
              window.open(profile.officialUrl, "_blank", "noopener,noreferrer");
              setAttempted(true);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {attempted ? "再次打开官网" : "继续前往官网"}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}

function FavoriteCategoryDialog({
  open,
  item,
  currentCategory,
  categories,
  onCreate,
  onSave,
  onRemove,
  onClose,
}: {
  open: boolean;
  item: V2CatalogItem;
  currentCategory: string;
  categories: string[];
  onCreate: (name: string) => void;
  onSave: (category: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setSelected(currentCategory);
      setNewCategory("");
      setMessage("");
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [currentCategory, open]);

  const createCategory = () => {
    const name = newCategory.trim();
    if (!name) {
      setMessage("请先输入分类名称。");
      return;
    }
    if (categories.includes(name)) {
      setSelected(name);
      setMessage(`已选择现有分类“${name}”。`);
      return;
    }
    onCreate(name);
    setSelected(name);
    setNewCategory("");
    setMessage(`已创建并选择“${name}”。`);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed left-1/2 top-1/2 m-0 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[28px] border border-white/10 bg-[#07131F] p-0 text-slate-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-6 md:p-7">
        <div className="flex items-start justify-between gap-5">
          <div>
            <p className="text-xs text-[#14D1A0]">已收藏到我的工具</p>
            <h2 className="mt-2 text-2xl font-semibold">
              给 {item.title} 选一个分类
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭收藏分类"
            className="grid min-h-11 min-w-11 place-items-center rounded-full border border-white/10 text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-slate-200">
            收藏分类
          </legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {["未分类", ...categories].map((category) => {
              const value = category === "未分类" ? "" : category;
              return (
                <label
                  key={category}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 text-sm ${selected === value ? "border-[#14D1A0]/40 bg-[#14D1A0]/8 text-slate-100" : "border-white/10 text-slate-400"}`}
                >
                  <input
                    type="radio"
                    name="tool-favorite-category"
                    value={value}
                    checked={selected === value}
                    onChange={() => setSelected(value)}
                    className="h-4 w-4 accent-[#14D1A0]"
                  />
                  {category}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-5 rounded-2xl border border-white/8 bg-white/[0.025] p-4">
          <label htmlFor="new-tool-category" className="text-sm text-slate-200">
            新建分类
          </label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              id="new-tool-category"
              value={newCategory}
              maxLength={24}
              onChange={(event) => {
                setNewCategory(event.target.value);
                setMessage("");
              }}
              placeholder="例如：编程工具"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#040B12] px-4 text-sm text-slate-200 placeholder:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            />
            <button
              type="button"
              onClick={createCategory}
              className="min-h-11 rounded-xl border border-[#14D1A0]/25 px-4 text-sm text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              创建并选中
            </button>
          </div>
          {message && (
            <p role="status" className="mt-3 text-xs leading-6 text-slate-400">
              {message}
            </p>
          )}
        </div>

        <p className="mt-4 text-xs leading-6 text-slate-500">
          收藏和分类目前只保存在这个浏览器中。
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onRemove}
            className="min-h-11 rounded-full border border-red-300/20 px-5 text-sm text-red-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-200"
          >
            移除收藏
          </button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-full border border-white/10 px-5 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              稍后分类
            </button>
            <button
              type="button"
              onClick={() => onSave(selected)}
              className="min-h-11 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              保存分类
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function CapabilityToolDetailPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const item = config.item!;
  const profile = toolFor(config.route);
  const [favorites, setFavorites] = useState(() => readIds(FAVORITE_KEY));
  const [compare, setCompare] = useState(() => readIds(COMPARE_KEY));
  const [ratings, setRatings] = useState(readRatings);
  const [categories, setCategories] = useState(readCategories);
  const [categoryOrder, setCategoryOrder] = useState(() => [
    ...new Set([
      ...readIds(CATEGORY_ORDER_KEY),
      ...Object.values(readCategories()).filter(Boolean),
    ]),
  ]);
  const [notice, setNotice] = useState("");
  const [showExternal, setShowExternal] = useState(false);
  const [showFavoriteCategory, setShowFavoriteCategory] = useState(false);
  const externalTriggerRef = useRef<HTMLButtonElement>(null);
  const favoriteTriggerRef = useRef<HTMLButtonElement>(null);
  if (!profile) return null;
  const isFavorite = favorites.includes(item.id);
  const inCompare = compare.includes(item.id);
  const currentRating = isLoggedIn ? (ratings[item.id] ?? 0) : 0;
  const toggle = (
    key: string,
    values: string[],
    setValues: (value: string[]) => void,
    message: string,
    removed: string,
  ) => {
    if (!isLoggedIn) {
      onLogin?.();
      setNotice("登录后才能保存收藏或对比清单。");
      return;
    }
    const exists = values.includes(item.id);
    const next = exists
      ? values.filter((entry) => entry !== item.id)
      : [...values, item.id];
    writeIds(key, next);
    setValues(next);
    setNotice(exists ? removed : message);
  };
  const rateTool = (rating: number) => {
    if (!isLoggedIn) {
      onLogin?.();
      setNotice("登录后可提交匿名星级评分；当前没有记录评分。");
      return;
    }
    const next = { ...ratings, [item.id]: rating };
    writeRatings(next);
    setRatings(next);
    setNotice(
      `你的评分已在本设备保存为 ${rating} 星；尚未同步到账号或公开统计。`,
    );
  };
  const closeExternal = () => {
    setShowExternal(false);
    window.requestAnimationFrame(() => externalTriggerRef.current?.focus());
  };
  const closeFavoriteCategory = () => {
    setShowFavoriteCategory(false);
    window.requestAnimationFrame(() => favoriteTriggerRef.current?.focus());
  };
  const openFavoriteCategory = () => {
    if (!isLoggedIn) {
      onLogin?.();
      setNotice("登录后才能保存收藏和分类。");
      return;
    }
    if (!isFavorite) {
      const next = [...favorites, item.id];
      writeIds(FAVORITE_KEY, next);
      setFavorites(next);
    }
    setShowFavoriteCategory(true);
  };
  const saveFavoriteCategory = (category: string) => {
    const next = { ...categories };
    if (category) next[item.id] = category;
    else delete next[item.id];
    writeCategories(next);
    setCategories(next);
    setNotice(category ? `已收藏到“${category}”。` : "已收藏到未分类。");
    closeFavoriteCategory();
  };
  const createFavoriteCategory = (name: string) => {
    if (categoryOrder.includes(name)) return;
    const next = [...categoryOrder, name];
    writeIds(CATEGORY_ORDER_KEY, next);
    setCategoryOrder(next);
  };
  const removeFavorite = () => {
    const nextFavorites = favorites.filter((entry) => entry !== item.id);
    writeIds(FAVORITE_KEY, nextFavorites);
    setFavorites(nextFavorites);
    const nextCategories = { ...categories };
    delete nextCategories[item.id];
    writeCategories(nextCategories);
    setCategories(nextCategories);
    setNotice("已从我的工具中移除。");
    closeFavoriteCategory();
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/tools")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回工具岛
      </button>
      <section className="grid gap-8 overflow-hidden rounded-[32px] border border-white/8 bg-[#06101A] p-6 md:grid-cols-[minmax(0,1.55fr)_minmax(280px,.75fr)] md:p-9">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#14D1A0]/28 bg-[#14D1A0]/8 px-3 py-1.5 text-[11px] text-[#14D1A0]">
              {profile.productType}
            </span>
            {profile.scenes.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-slate-500"
              >
                {tag}
              </span>
            ))}
          </div>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            {item.title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">由 {item.provider} 提供</p>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
            {item.summary}
          </p>
        </div>
        <aside className="self-start rounded-[26px] border border-white/10 bg-white/[0.035] p-5 md:sticky md:top-6 md:p-6">
          <p className="text-xs text-slate-500">开始使用</p>
          <p className="mt-3 text-sm leading-7 text-slate-300">
            先了解限制和费用，再前往官方网站。
          </p>
          <button
            ref={externalTriggerRef}
            type="button"
            onClick={() => setShowExternal(true)}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            打开官网使用
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              ref={favoriteTriggerRef}
              type="button"
              onClick={openFavoriteCategory}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/10 px-3 text-xs text-slate-300 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              {isFavorite ? (
                <Check className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {!isLoggedIn
                ? "登录后收藏"
                : isFavorite
                  ? "已收藏 · 编辑分类"
                  : "收藏"}
            </button>
            <button
              type="button"
              onClick={() =>
                toggle(
                  COMPARE_KEY,
                  compare,
                  setCompare,
                  "已加入工具对比。",
                  "已从工具对比中移除。",
                )
              }
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/10 px-3 text-xs text-slate-300 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              {inCompare ? (
                <Check className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {!isLoggedIn ? "登录后比较" : inCompare ? "已加入" : "加入对比"}
            </button>
          </div>
          {compare.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("/capabilities/compare")}
              className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              查看对比（{compare.length}）
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          {notice && (
            <p
              role="status"
              className="mt-4 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-3 text-xs leading-6 text-slate-300"
            >
              {notice}
            </p>
          )}
        </aside>
        <div className="grid gap-3 sm:grid-cols-2 md:col-span-2">
          <div className="rounded-[20px] border border-white/8 bg-white/[0.025] p-4">
            <p className="text-xs text-slate-500">适合</p>
            <p className="mt-2 text-sm leading-7 text-slate-300">
              {profile.audience}
            </p>
          </div>
          <div className="rounded-[20px] border border-white/8 bg-white/[0.025] p-4">
            <p className="text-xs text-slate-500">不太适合</p>
            <p className="mt-2 text-sm leading-7 text-slate-300">
              {profile.notFor}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-10 rounded-[30px] border border-[#14D1A0]/20 bg-[#14D1A0]/[0.045] p-6 md:p-8">
        <div className="flex items-center gap-2 text-[#14D1A0]">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <p className="text-xs font-medium">Argi 适配观察</p>
        </div>
        <h2 className="mt-4 text-2xl font-semibold text-slate-100">
          {profile.review.summary}
        </h2>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            ["上手", profile.review.ease],
            ["效果", profile.review.effect],
            ["成本", profile.review.value],
          ].map(([label, body]) => (
            <div
              key={label}
              className="rounded-[20px] border border-white/8 bg-[#06101A]/55 p-4"
            >
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-2 text-sm leading-7 text-slate-300">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 flex items-start gap-2 text-xs leading-6 text-slate-500">
          <Info className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {profile.review.basis}
        </p>
        <button
          type="button"
          onClick={() => onNavigate(profile.review.route)}
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#14D1A0]/25 px-4 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
        >
          查看《{profile.review.title}》
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>

      <section
        aria-labelledby="tool-personal-rating"
        className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
      >
        <p className="text-xs text-[#14D1A0]">匿名星级评分</p>
        <h2
          id="tool-personal-rating"
          className="mt-3 text-2xl font-semibold text-slate-100"
        >
          这款工具对你有多合适？
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">
          只选择 1—5
          星，不开放文字评论。你可以重新选择并修改评分；公开展示时不显示你的身份。
        </p>
        <div
          role="group"
          aria-label={`为${item.title}选择匿名星级评分`}
          className="mt-6 flex flex-wrap gap-2"
        >
          {[1, 2, 3, 4, 5].map((rating) => {
            const selected = currentRating === rating;
            return (
              <button
                key={rating}
                type="button"
                aria-pressed={selected}
                aria-label={`${rating} 星${selected ? "，当前选择" : ""}`}
                onClick={() => rateTool(rating)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${selected ? "border-[#F6C177]/45 bg-[#F6C177]/10 text-[#F6C177]" : "border-white/10 text-slate-500 hover:border-[#F6C177]/30 hover:text-[#F6C177]"}`}
              >
                <Star
                  className={`h-4 w-4 ${selected ? "fill-current" : ""}`}
                  aria-hidden="true"
                />
                {rating}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-xs leading-6 text-slate-600">
          {currentRating
            ? `你的当前评分：${currentRating} 星。`
            : !isLoggedIn
              ? "登录后可以评分；当前不会记录。"
              : "你还没有为这款工具评分。"}
        </p>
      </section>

      {profile.island && (
        <section
          aria-labelledby="tool-island-heading"
          className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
        >
          <p className="text-xs text-[#14D1A0]">使用者社区</p>
          <div className="mt-3 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <h2
                id="tool-island-heading"
                className="text-2xl font-semibold text-slate-100"
              >
                {profile.island.name}
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-400">
                {profile.island.note}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                岛主 {profile.island.host} · {profile.island.members} 位成员
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(profile.island!.route)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#14D1A0]/25 px-5 text-sm text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              进入工具岛
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {profile.relatedWorkflows?.length ? (
        <section
          aria-labelledby="tool-related-workflows"
          className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
        >
          <div className="flex items-center gap-2 text-[#14D1A0]">
            <Boxes className="h-5 w-5" aria-hidden="true" />
            <p className="text-xs font-medium">相关工作流</p>
          </div>
          <h2
            id="tool-related-workflows"
            className="mt-3 text-2xl font-semibold text-slate-100"
          >
            用这款工具完成具体任务
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">
            这里展示已经在工作流步骤中明确使用这款工具的内容。进入后可查看完整输入、步骤、结果和限制。
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {profile.relatedWorkflows.map((workflow) => (
              <button
                key={workflow.route}
                type="button"
                onClick={() => onNavigate(workflow.route)}
                className="group rounded-[22px] border border-white/8 bg-[#06101A]/60 p-5 text-left hover:border-[#14D1A0]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span className="text-xs text-[#14D1A0]">{workflow.role}</span>
                <span className="mt-3 flex items-start justify-between gap-4">
                  <span className="text-lg font-medium text-slate-100">
                    {workflow.title}
                  </span>
                  <ArrowRight
                    className="mt-1 h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-1 group-hover:text-[#14D1A0]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-3 block text-sm leading-7 text-slate-400">
                  {workflow.summary}
                </span>
                <span className="mt-5 block text-xs text-slate-500">
                  查看工作流与复制方式
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {profile.relatedTools?.length ? (
        <section
          aria-labelledby="tool-related-tools"
          className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
        >
          <div className="flex items-center gap-2 text-[#14D1A0]">
            <GitCompareArrows className="h-5 w-5" aria-hidden="true" />
            <p className="text-xs font-medium">相关工具</p>
          </div>
          <h2
            id="tool-related-tools"
            className="mt-3 text-2xl font-semibold text-slate-100"
          >
            继续比较同类选择
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">
            这里只展示已经进入同一份评测或比较关系的工具，方便继续查看它们各自适合的任务和限制。
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {profile.relatedTools.map((tool) => (
              <button
                key={tool.route}
                type="button"
                onClick={() => onNavigate(tool.route)}
                className="group rounded-[22px] border border-white/8 bg-[#06101A]/60 p-5 text-left hover:border-[#14D1A0]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span className="text-xs text-[#14D1A0]">{tool.relation}</span>
                <span className="mt-3 flex items-start justify-between gap-4">
                  <span className="text-lg font-medium text-slate-100">
                    {tool.title}
                  </span>
                  <ArrowRight
                    className="mt-1 h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-1 group-hover:text-[#14D1A0]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-3 block text-sm leading-7 text-slate-400">
                  {tool.summary}
                </span>
                <span className="mt-5 block text-xs text-slate-500">
                  查看工具详情
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {profile.relatedCourses?.length ? (
        <section
          aria-labelledby="tool-related-courses"
          className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8"
        >
          <div className="flex items-center gap-2 text-[#14D1A0]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            <p className="text-xs font-medium">相关课程</p>
          </div>
          <h2
            id="tool-related-courses"
            className="mt-3 text-2xl font-semibold text-slate-100"
          >
            从工具使用进入系统学习
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">
            这里展示课程内容已经明确围绕这款工具展开的课程，进入后可查看适合对象、课程内容和参与方式。
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {profile.relatedCourses.map((course) => (
              <button
                key={course.route}
                type="button"
                onClick={() => onNavigate(course.route)}
                className="group rounded-[22px] border border-white/8 bg-[#06101A]/60 p-5 text-left hover:border-[#14D1A0]/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span className="text-xs text-[#14D1A0]">{course.status}</span>
                <span className="mt-3 flex items-start justify-between gap-4">
                  <span className="text-lg font-medium text-slate-100">
                    {course.title}
                  </span>
                  <ArrowRight
                    className="mt-1 h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-1 group-hover:text-[#14D1A0]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-3 block text-sm leading-7 text-slate-400">
                  {course.summary}
                </span>
                <span className="mt-5 block text-xs text-slate-500">
                  查看课程详情
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-10">
        <p className="text-xs text-[#14D1A0]">核心能力</p>
        <h2 className="mt-3 text-3xl font-semibold text-slate-100">
          它适合怎样使用
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {profile.capabilities.map((capability) => (
            <article
              key={capability.title}
              className="rounded-[24px] border border-white/8 bg-white/[0.025] p-5"
            >
              <h3 className="text-lg font-medium text-slate-100">
                {capability.title}
              </h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">
                {capability.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-7">
          <p className="text-xs text-[#14D1A0]">开始方式</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            先从一个可检查的任务开始
          </h2>
          <ol className="mt-5 space-y-4">
            {profile.start.map((step, index) => (
              <li
                key={step}
                className="flex gap-3 text-sm leading-7 text-slate-300"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 text-xs text-[#14D1A0]">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </article>
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-7">
          <p className="text-xs text-[#F6C177]">使用前要知道</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            限制不会因为工具好用而消失
          </h2>
          <ul className="mt-5 space-y-4">
            {profile.limitations.map((limit) => (
              <li
                key={limit}
                className="flex gap-3 text-sm leading-7 text-slate-300"
              >
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F6C177]" />
                <span>{limit}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="mt-10 rounded-[28px] border border-white/8 p-6 md:p-8">
        <p className="text-xs text-slate-500">价格与平台</p>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">使用成本</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              {profile.price}
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold text-slate-100">支持方式</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {profile.platforms.map((platform) => (
                <span
                  key={platform}
                  className="rounded-full border border-white/8 px-3 py-1.5 text-xs text-slate-400"
                >
                  {platform}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 border-t border-white/8 pt-5 text-xs leading-6 text-slate-600">
          <p>
            参考来源：{item.source} · 整理时间：{item.updatedAt}
          </p>
          <p className="mt-1">
            产品功能、价格和可用地区会变化，请在使用前查看{" "}
            {profile.officialDomain} 的最新说明。
          </p>
        </div>
      </section>
      <ExternalUseDialog
        open={showExternal}
        item={item}
        profile={profile}
        onClose={closeExternal}
      />
      <FavoriteCategoryDialog
        open={showFavoriteCategory}
        item={item}
        currentCategory={categories[item.id] ?? ""}
        categories={categoryOrder}
        onCreate={createFavoriteCategory}
        onSave={saveFavoriteCategory}
        onRemove={removeFavorite}
        onClose={closeFavoriteCategory}
      />
    </div>
  );
}

export function CapabilityToolComparePage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  useMainScrollTop();
  const [ids, setIds] = useState(() => readIds(COMPARE_KEY));
  const allItems = useMemo(() => Object.values(TOOL_PROFILES), []);
  const selected = allItems.filter((profile) =>
    ids.some((id) => profile.route.endsWith(`/${id.replace("tool-", "")}`)),
  );
  const remove = (profile: ToolProfile) => {
    const slug = profile.route.split("/").pop();
    const next = ids.filter((id) => !id.endsWith(slug ?? ""));
    writeIds(COMPARE_KEY, next);
    setIds(next);
  };
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/tools")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回工具岛
      </button>
      <header className="border-b border-white/8 pb-8">
        <p className="text-xs text-[#14D1A0]">AI 能力</p>
        <h1 className="mt-3 text-4xl font-semibold text-slate-100 md:text-5xl">
          工具对比
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">
          把用途相近的工具放在相同维度下比较，再回到具体工具了解完整限制。
        </p>
      </header>
      {selected.length < 2 ? (
        <section className="mt-8 rounded-[28px] border border-dashed border-white/10 px-6 py-16 text-center">
          <GitCompareArrows
            className="mx-auto h-8 w-8 text-slate-600"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-xl font-semibold text-slate-200">
            还需要选择 {2 - selected.length} 个工具
          </h2>
          <p className="mt-3 text-sm text-slate-500">
            至少选择两个工具，才方便按相同维度比较。
          </p>
          <button
            type="button"
            onClick={() => onNavigate("/capabilities/tools")}
            className="mt-6 rounded-full bg-[#14D1A0] px-5 py-3 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            继续选择工具
          </button>
        </section>
      ) : (
        <>
          <p className="mt-8 text-xs leading-6 text-slate-500">
            当前对比保存在此浏览器，尚未同步到账号。公开产品信息会变化，使用前请查看官网。
          </p>
          <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {selected.map((profile) => (
              <article
                key={profile.route}
                className="rounded-[28px] border border-white/8 bg-white/[0.025] p-5 md:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#14D1A0]">
                      {profile.productType}
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold text-slate-100">
                      {toolNameFor(profile.route)}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(profile)}
                    aria-label={`将${toolNameFor(profile.route)}移出对比`}
                    className="rounded-full border border-white/8 p-2 text-slate-500 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <dl className="mt-6 space-y-5">
                  {[
                    ["主要用途", profile.scenes.join("、")],
                    ["适合", profile.audience],
                    ["不太适合", profile.notFor],
                    ["价格", profile.price],
                    ["平台", profile.platforms.join("、")],
                    ["主要限制", profile.limitations[0]],
                  ].map(([label, value]) => (
                    <div key={label} className="border-t border-white/8 pt-4">
                      <dt className="text-xs text-slate-600">{label}</dt>
                      <dd className="mt-2 text-sm leading-7 text-slate-300">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <button
                  type="button"
                  onClick={() => onNavigate(profile.route)}
                  className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                >
                  查看工具详情
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
