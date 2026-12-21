import React, { useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Scale,
  ShieldCheck,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type PageProps = { config: V2PageConfig; onNavigate: (path: string) => void };
type RelatedObject = { name: string; route: string; note: string };
type ReviewProfile = {
  question: string;
  answer: string;
  audience: string[];
  notFor: string[];
  dimensions: { name: string; decide: string; caution: string }[];
  checklist: string[];
  sources: string[];
  related: RelatedObject[];
};

const REVIEWS: Record<string, ReviewProfile> = {
  "/capabilities/reviews/coding-assistants": {
    question: "AI代码助手该按什么选，而不是只看生成速度？",
    answer:
      "先看工程理解、修改可控性、隐私边界和团队协作，再比较上手成本。能快速补全代码，不等于能安全接管现有项目。",
    audience: [
      "已有代码与版本管理基础的个人开发者",
      "需要在现有仓库中阅读、修改和验证代码的团队",
      "愿意保留人工评审和回退习惯的使用者",
    ],
    notFor: [
      "希望工具在无人检查时直接改生产系统",
      "没有项目文件、依赖和版本概念的首次学习者",
      "无法确认代码与上下文处理边界的敏感项目",
    ],
    dimensions: [
      {
        name: "工程理解",
        decide: "能否围绕仓库、依赖和多文件关系回答与修改",
        caution: "上下文越大，越要检查遗漏和错误关联",
      },
      {
        name: "修改可控",
        decide: "是否能清楚显示差异、撤回和按文件审查",
        caution: "自动应用不等于修改正确",
      },
      {
        name: "隐私与权限",
        decide: "代码、提示和日志如何被处理，团队权限如何配置",
        caution: "敏感仓库应先核对服务条款与组织策略",
      },
      {
        name: "协作方式",
        decide: "能否融入现有评审、测试和分支流程",
        caution: "不能用聊天结果代替构建、测试与代码评审",
      },
    ],
    checklist: [
      "拿一个真实但非敏感的小模块试用",
      "检查跨文件理解和错误修改",
      "确认差异、回退、测试和权限路径",
      "再决定个人使用还是团队推广",
    ],
    sources: [
      "各工具官方产品页、隐私与安全说明",
      "公开版本说明与帮助文档",
      "Argi能力编辑按统一维度整理，未做真实企业采购结论",
    ],
    related: [
      {
        name: "Cursor",
        route: "/capabilities/tools/cursor",
        note: "查看适合对象、限制、价格与官方使用入口",
      },
    ],
  },
  "/capabilities/reviews/research-tools": {
    question: "长文阅读、来源问答和日常搜索，为什么不是同一种工具？",
    answer:
      "选择关键不在能否回答，而在资料由谁提供、回答能否回到来源、知识如何组织，以及内容是否适合继续使用。",
    audience: [
      "需要围绕指定资料持续阅读的人",
      "要保留来源和引用线索的研究者",
      "希望把零散资料整理为主题内容的团队",
    ],
    notFor: [
      "把生成回答直接当成原始证据",
      "未经授权上传敏感资料",
      "要求工具替代专业审查或最终判断",
    ],
    dimensions: [
      {
        name: "资料边界",
        decide: "回答基于用户指定资料还是开放检索",
        caution: "两种模式不能混为同一证据范围",
      },
      {
        name: "来源回溯",
        decide: "结论能否定位到原文、页码或链接",
        caution: "有引用样式不代表来源已经核实",
      },
      {
        name: "组织能力",
        decide: "是否支持主题、笔记、问答和多资料关系",
        caution: "自动归纳可能压缩限定条件",
      },
      {
        name: "资料安全",
        decide: "上传、保留、共享和删除规则是否清楚",
        caution: "内部资料先核对账号与组织设置",
      },
    ],
    checklist: [
      "准备同一组公开资料",
      "比较答案与来源定位",
      "检查遗漏、误引和过度归纳",
      "确认保存、分享和删除方式",
    ],
    sources: [
      "Kimi 与 NotebookLM 官方产品资料",
      "公开帮助中心和隐私说明",
      "Argi能力编辑整理，未替用户核实每份资料内容",
    ],
    related: [
      {
        name: "NotebookLM",
        route: "/capabilities/tools/notebooklm",
        note: "适合围绕指定资料阅读和整理",
      },
      {
        name: "Kimi",
        route: "/capabilities/tools/kimi",
        note: "适合中文长文本阅读与日常问答",
      },
    ],
  },
  "/capabilities/reviews/image-workflows": {
    question: "图像生成该优先简单上手，还是优先节点控制？",
    answer:
      "一次性出图看上手速度，持续创作看控制、复现、素材权利和运行成本。工作流越自由，学习与维护负担通常也越高。",
    audience: [
      "需要重复复现创作步骤的人",
      "愿意学习节点和模型关系的创作者",
      "重视素材、模型和输出权利边界的团队",
    ],
    notFor: [
      "只想偶尔快速生成一张图",
      "没有环境维护能力却选择本地复杂部署",
      "不核对模型、素材和人物肖像权利",
    ],
    dimensions: [
      {
        name: "易用性",
        decide: "从提示到结果需要多少配置与学习",
        caution: "简单界面可能隐藏关键控制",
      },
      {
        name: "控制与复现",
        decide: "参数、模型和节点能否保存并重复运行",
        caution: "同一工作流仍可能因模型和版本变化而不同",
      },
      {
        name: "部署成本",
        decide: "本地算力、云服务、存储和维护由谁承担",
        caution: "开源不等于没有使用成本",
      },
      {
        name: "素材边界",
        decide: "模型、输入素材、人物与输出可用于什么",
        caution: "生成成功不代表获得版权或商用许可",
      },
    ],
    checklist: [
      "选定一组相同目标和素材",
      "记录模型、参数、节点和版本",
      "比较可复现性与维护成本",
      "逐项核对素材和模型许可",
    ],
    sources: [
      "ComfyUI 官方网站与文档",
      "公开模型和服务条款",
      "Argi能力编辑按创作流程整理，未替代权利审查",
    ],
    related: [
      {
        name: "ComfyUI",
        route: "/capabilities/tools/comfyui",
        note: "查看节点工作流的适用边界与开始方式",
      },
    ],
  },
  "/capabilities/reviews/agent-builders": {
    question: "搭建Agent时，模型能力之外还要看什么？",
    answer:
      "真正的差异通常在工具连接、权限、状态、人工确认和退出方式。能演示一次，不等于能长期、可控地执行工作。",
    audience: [
      "准备连接多个工具和业务步骤的团队",
      "需要明确人工确认与操作回执的负责人",
      "愿意先定义失败、撤回和替代路径的建设者",
    ],
    notFor: [
      "希望一次配置后完全无人管理",
      "没有权限和数据Owner却接入业务系统",
      "把演示成功当成稳定自动化能力",
    ],
    dimensions: [
      {
        name: "工具连接",
        decide: "支持哪些真实动作，失败如何返回",
        caution: "接口存在不等于账号、权限和结果可用",
      },
      {
        name: "权限确认",
        decide: "谁授权、哪些动作逐次确认、如何撤回",
        caution: "重大外部动作不应只靠一条提示词",
      },
      {
        name: "状态与记忆",
        decide: "任务状态、正式事实和候选记忆如何区分",
        caution: "会话上下文不能直接当正式业务记录",
      },
      {
        name: "退出与替代",
        decide: "模型、渠道或平台变化后能否迁移和停止",
        caution: "封闭格式可能放大长期替换成本",
      },
    ],
    checklist: [
      "先写清一个真实任务和所有外部动作",
      "标记Owner、权限和逐次确认点",
      "验证失败、重试、回执和撤回",
      "再比较平台的可替换性与成本",
    ],
    sources: [
      "公开Agent平台产品与开发文档",
      "Argi数字人既有权限和执行边界",
      "当前为选择维度整理，不代表具体平台已经实测",
    ],
    related: [
      {
        name: "场景解决方案",
        route: "/capabilities/solutions",
        note: "先从具体业务问题理解工具组合",
      },
      {
        name: "工作流广场",
        route: "/capabilities/workflows",
        note: "查看步骤、输入输出和工具关系",
      },
    ],
  },
};

export const isCapabilityReviewRoute = (route: string) =>
  Boolean(REVIEWS[route]);

export function CapabilityReviewDetailPage({ config, onNavigate }: PageProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
    document.querySelector("main")?.scrollTo({ top: 0, left: 0 });
  }, [config.route]);
  const item = config.item;
  const profile = REVIEWS[config.route];
  if (!item || !profile) return null;
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/reviews")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回工具评测
      </button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
          <div>
            <p className="text-xs font-medium tracking-[.18em] text-[#14D1A0]">
              Argi 工具评测
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
              {item.title}
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">
              {profile.question}
            </p>
          </div>
          <aside className="rounded-[26px] border border-[#14D1A0]/18 bg-[#14D1A0]/[0.045] p-6">
            <Scale className="h-6 w-6 text-[#14D1A0]" aria-hidden="true" />
            <p className="mt-5 text-xs text-slate-500">结论</p>
            <p className="mt-3 text-sm leading-7 text-slate-200">
              {profile.answer}
            </p>
            <button
              type="button"
              onClick={() => onNavigate(profile.related[0].route)}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              查看{profile.related[0].name}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </aside>
        </div>
      </article>
      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8">
          <h2 className="text-2xl font-semibold text-slate-100">
            更适合这些情况
          </h2>
          <ul className="mt-6 space-y-3">
            {profile.audience.map((entry) => (
              <li
                key={entry}
                className="flex gap-3 text-sm leading-7 text-slate-300"
              >
                <Check
                  className="mt-1.5 h-4 w-4 shrink-0 text-[#14D1A0]"
                  aria-hidden="true"
                />
                {entry}
              </li>
            ))}
          </ul>
        </article>
        <article className="rounded-[28px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <h2 className="text-2xl font-semibold text-slate-100">
            不应这样使用
          </h2>
          <ul className="mt-6 space-y-3">
            {profile.notFor.map((entry) => (
              <li
                key={entry}
                className="flex gap-3 text-sm leading-7 text-slate-400"
              >
                <CircleAlert
                  className="mt-1.5 h-4 w-4 shrink-0 text-[#F6C177]"
                  aria-hidden="true"
                />
                {entry}
              </li>
            ))}
          </ul>
        </article>
      </section>
      <section className="mt-10">
        <p className="text-xs text-[#14D1A0]">比较维度</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-100">
          把选择拆成可以判断的问题
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {profile.dimensions.map((dimension) => (
            <article
              key={dimension.name}
              className="rounded-[24px] border border-white/8 bg-[#06101A] p-6"
            >
              <h3 className="text-lg font-semibold text-slate-100">
                {dimension.name}
              </h3>
              <p className="mt-4 text-sm leading-7 text-slate-300">
                {dimension.decide}
              </p>
              <p className="mt-4 border-t border-white/8 pt-4 text-xs leading-6 text-[#F6C177]">
                注意：{dimension.caution}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.55fr)]">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8">
          <h2 className="text-2xl font-semibold text-slate-100">
            实际比较时怎么做
          </h2>
          <ol className="mt-6 space-y-4">
            {profile.checklist.map((entry, index) => (
              <li
                key={entry}
                className="flex gap-4 text-sm leading-7 text-slate-300"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#14D1A0]/25 text-xs text-[#14D1A0]">
                  {index + 1}
                </span>
                {entry}
              </li>
            ))}
          </ol>
        </article>
        <article className="rounded-[28px] border border-[#F6C177]/16 bg-[#F6C177]/[0.035] p-6 md:p-8">
          <ShieldCheck className="h-6 w-6 text-[#F6C177]" aria-hidden="true" />
          <h2 className="mt-5 text-xl font-semibold text-slate-100">
            依据与限制
          </h2>
          <dl className="mt-5 grid gap-3 border-b border-[#F6C177]/12 pb-5 text-sm leading-7">
            <div>
              <dt className="text-xs text-slate-600">资料来源</dt>
              <dd className="text-slate-300">{item.source}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">资料整理时间</dt>
              <dd className="text-slate-300">{item.updatedAt}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">整理方式</dt>
              <dd className="text-slate-300">Argi 能力编辑按统一维度整理</dd>
            </div>
          </dl>
          <ul className="mt-5 space-y-3">
            {profile.sources.map((entry) => (
              <li key={entry} className="text-sm leading-7 text-slate-400">
                • {entry}
              </li>
            ))}
          </ul>
        </article>
      </section>
      <section className="mt-10">
        <p className="text-xs text-slate-500">继续查看</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-100">
          对应工具与方案
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {profile.related.map((entry) => (
            <button
              type="button"
              key={entry.route}
              onClick={() => onNavigate(entry.route)}
              className="rounded-[24px] border border-white/8 bg-[#06101A] p-5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              <span className="text-sm font-medium text-slate-100">
                {entry.name}
              </span>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {entry.note}
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs text-[#14D1A0]">
                查看{entry.name}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
