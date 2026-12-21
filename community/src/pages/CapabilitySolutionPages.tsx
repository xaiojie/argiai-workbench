import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CircleDollarSign,
  Clock3,
  Layers3,
  MessageCircle,
  SearchX,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type PageProps = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn?: boolean;
  onLogin?: () => void;
};

type LinkedObject = {
  name: string;
  route: string;
  note: string;
};

type SolutionStep = {
  title: string;
  purpose: string;
  action: string;
  result: string;
  workflow?: LinkedObject;
};

type SolutionProfile = {
  route: string;
  industry: string;
  scene: string;
  complexity: "原子能力" | "工作流组合" | "完整方案";
  sourceType: "平台方案" | "专业提供方方案";
  maintainer: string;
  updatedAt: string;
  problem: string;
  audience: string[];
  outcome: string[];
  prerequisites: string[];
  duration: string;
  cost: string;
  tools: LinkedObject[];
  workflows: LinkedObject[];
  steps: SolutionStep[];
  industryContext: string[];
  limitations: string[];
  caseStudy: {
    title: string;
    situation: string;
    approach: string;
    result: string;
    source: string;
  };
  related: LinkedObject[];
};

const TOOL_FAVORITE_KEY = "argi-v8-tool-favorites";
const SOLUTION_FAVORITE_KEY = "argi-v8-solution-favorites";

const SOLUTION_PROFILES: Record<string, SolutionProfile> = {
  "/capabilities/solutions/campus-ai-lab": {
    route: "/capabilities/solutions/campus-ai-lab",
    industry: "教育",
    scene: "实践空间",
    complexity: "完整方案",
    sourceType: "平台方案",
    maintainer: "Argi方案编辑",
    updatedAt: "2026-08-17",
    problem:
      "高校已有课程、活动、硬件和学生作品，但入口分散，参与者很难看清从了解、参与到展示成果的连续关系。",
    audience: [
      "高校创新创业中心或实验室",
      "学生AI社团与实践项目负责人",
      "希望以小规模内容开始运营的教学团队",
    ],
    outcome: [
      "一张实践空间内容与参与关系图",
      "课程、活动、硬件项目和作品的统一入口方案",
      "一套可逐项确认的运营准备清单",
    ],
    prerequisites: [
      "明确空间的主要服务对象",
      "已有至少一种可公开的课程、活动或项目",
      "指定内容维护人与对外行动确认人",
    ],
    duration: "约 2—4 周完成准备",
    cost: "优先复用现有内容与场地；硬件、课程和活动费用按实际资源另行核算",
    tools: [
      {
        name: "NotebookLM",
        route: "/capabilities/tools/notebooklm",
        note: "整理已有课程、制度和项目资料",
      },
      {
        name: "Kimi",
        route: "/capabilities/tools/kimi",
        note: "辅助形成导览、活动说明和资料缺口",
      },
    ],
    workflows: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "把课程资料整理成可判断的信息卡",
      },
      {
        name: "活动信息发布准备",
        route: "/capabilities/workflows/event-brief",
        note: "核对活动事实、海报和参与入口",
      },
    ],
    steps: [
      {
        title: "盘点现有供给",
        purpose: "先确认真正能够展示和参与的内容。",
        action: "列出课程、讲师、活动、硬件项目、学生作品与各自维护人。",
        result: "一份带来源和维护人的供给清单。",
        workflow: {
          name: "课程资料研究与整理",
          route: "/capabilities/workflows/course-research",
          note: "用于课程资料收口",
        },
      },
      {
        title: "设计入口关系",
        purpose: "让参与者知道从哪里开始以及下一步去哪。",
        action: "按了解、报名或参与、过程交流、作品展示四类行动连接现有对象。",
        result: "一张入口到结果的页面关系图。",
      },
      {
        title: "组织首批内容",
        purpose: "用真实内容验证空间是否能被看懂。",
        action:
          "选择一门课程、一个活动、一个硬件项目和一组学生作品形成首批展示。",
        result: "一组内容完整、来源清楚的页面输入。",
      },
      {
        title: "建立运营节奏",
        purpose: "避免空间只在启动时热闹。",
        action: "安排内容更新、活动发布、作品回顾和参与者沟通的维护责任。",
        result: "一份按周执行的运营清单。",
      },
    ],
    industryContext: [
      "学生参与通常跨课程、社团和活动，入口要允许多种进入方式",
      "校内对外发布、人物肖像和作品展示需由对应责任方确认",
      "硬件实践须同时说明场地、安全和设备使用边界",
    ],
    limitations: [
      "本方案不代替校方审批、场地安全或设备管理",
      "不承诺课程、活动或项目的实际招生与参与结果",
      "真实报名、账号和消息能力接入前只提供页面与运营准备",
    ],
    caseStudy: {
      title: "校园AI实践周（方案示例）",
      situation:
        "一个学生社团已有三场分享、两套开发板和零散作品，但新成员不知道从何参与。",
      approach:
        "把活动、硬件项目和作品按同一主题组织，并给每个对象设置准确的参与入口和维护人。",
      result:
        "形成可用于页面评审的内容结构和活动准备清单；示例未代表真实学校采用或运营成效。",
      source: "Argi方案演示内容",
    },
    related: [
      {
        name: "具身智能入门课程",
        route: "/learning/courses/hung-yi-lee-ml",
        note: "可作为课程内容对象",
      },
      {
        name: "AI实验室轻量套装",
        route: "/hardware/products/ai-lab-solution",
        note: "可作为硬件方案参考",
      },
    ],
  },
  "/capabilities/solutions/creator-ip": {
    route: "/capabilities/solutions/creator-ip",
    industry: "内容创作",
    scene: "作品与IP展示",
    complexity: "工作流组合",
    sourceType: "平台方案",
    maintainer: "Argi内容编辑",
    updatedAt: "2026-08-17",
    problem:
      "作品、作者、角色设定和合作信息分散，观看者看完单个作品后难以继续理解创作者及IP关系。",
    audience: [
      "持续创作图文、短片或短剧的作者",
      "需要整理角色与世界观资料的IP团队",
      "负责作品展示和合作接洽的内容运营人员",
    ],
    outcome: [
      "作品—作者—IP—角色的内容关系图",
      "一套作品详情和IP展示页面输入",
      "发布前素材权利与合作信息检查清单",
    ],
    prerequisites: [
      "至少有一项可公开作品",
      "能够说明主创和素材权利",
      "合作入口由有权人员确认",
    ],
    duration: "约 1—3 周完成首组内容",
    cost: "以内容整理和视觉素材制作投入为主；外部生成、存储和制作成本按所用工具计算",
    tools: [
      {
        name: "Kimi",
        route: "/capabilities/tools/kimi",
        note: "整理作品说明、角色资料和合作问题",
      },
      {
        name: "ComfyUI",
        route: "/capabilities/tools/comfyui",
        note: "用于有授权素材的可控视觉流程",
      },
    ],
    workflows: [
      {
        name: "作品多平台分发准备",
        route: "/capabilities/workflows/content-distribution",
        note: "形成渠道版本和发布前检查包",
      },
    ],
    steps: [
      {
        title: "建立内容对象",
        purpose: "先把作品、作者、IP和角色分开。",
        action: "为每个对象记录名称、简介、关系、来源和可见范围。",
        result: "一份不混淆对象身份的内容清单。",
      },
      {
        title: "设计观看路径",
        purpose: "让观看者从作品自然进入人物与IP。",
        action: "确定作品详情中的主创、角色、同系列内容和合作入口。",
        result: "一条作品到相关对象的精准页面链。",
      },
      {
        title: "准备展示素材",
        purpose: "让页面通过内容而不是说明文字表达价值。",
        action: "整理封面、剧照、片段、角色图和创作过程，并逐项核对使用权。",
        result: "一套带权利说明的页面素材。",
      },
      {
        title: "形成发布准备包",
        purpose: "把展示内容交给有权限的人确认。",
        action: "按渠道整理文案、素材、链接和最终确认人，不自动对外发布。",
        result: "一个等待人工确认的内容分发包。",
        workflow: {
          name: "作品多平台分发准备",
          route: "/capabilities/workflows/content-distribution",
          note: "用于渠道适配",
        },
      },
    ],
    industryContext: [
      "作者包括作家、编辑等专业方向，页面按作品关系呈现而非另造身份体系",
      "共同创作需区分作品主创、参与者、素材提供者与对外联系人",
      "人物肖像、音乐、字体和生成素材许可均需在发布前核对",
    ],
    limitations: [
      "不代替著作权、肖像权和商标授权判断",
      "不自动向外部平台发布或发送合作信息",
      "生成工具的使用不等于素材天然可商用",
    ],
    caseStudy: {
      title: "短剧IP展示包（方案示例）",
      situation:
        "团队已有试播片、角色小传和多位主创资料，但内容散落在不同文档。",
      approach:
        "用作品详情承载观看体验，以作者和IP页面补充人物、角色与系列关系，再形成渠道发布准备包。",
      result:
        "得到一组可供页面设计的内容对象和素材清单；示例不代表真实发行或合作结果。",
      source: "Argi方案演示内容",
    },
    related: [
      {
        name: "作品展示",
        route: "/creation/works",
        note: "查看内容创作中的作品入口",
      },
    ],
  },
  "/capabilities/solutions/community-ops": {
    route: "/capabilities/solutions/community-ops",
    industry: "社区运营",
    scene: "持续活跃",
    complexity: "完整方案",
    sourceType: "平台方案",
    maintainer: "Argi社区编辑",
    updatedAt: "2026-08-17",
    problem:
      "社区有内容和成员，却缺少持续出现的公共节奏，日报、活动、圈子和共创彼此不能形成连续参与。",
    audience: [
      "青年AI社区和高校社群主理人",
      "负责内容与活动的社区运营团队",
      "希望从少量真实内容开始建立节奏的组织",
    ],
    outcome: [
      "日报、活动、圈子和共创的运营关系图",
      "一份四周内容与活动安排",
      "每类内容的来源、维护人和参与入口清单",
    ],
    prerequisites: [
      "明确社区服务对象和主题边界",
      "至少有一项稳定内容来源",
      "确定活动、内容和成员沟通的责任人",
    ],
    duration: "约 4 周形成首个运营周期",
    cost: "主要投入为编辑、活动组织和成员沟通时间；场地、嘉宾与工具成本按活动另计",
    tools: [
      {
        name: "Kimi",
        route: "/capabilities/tools/kimi",
        note: "辅助整理日报、活动说明和讨论提纲",
      },
      {
        name: "NotebookLM",
        route: "/capabilities/tools/notebooklm",
        note: "围绕来源资料形成可追溯内容",
      },
    ],
    workflows: [
      {
        name: "活动信息发布准备",
        route: "/capabilities/workflows/event-brief",
        note: "核对活动事实和参与入口",
      },
      {
        name: "作品多平台分发准备",
        route: "/capabilities/workflows/content-distribution",
        note: "准备对外内容但保留人工确认",
      },
    ],
    steps: [
      {
        title: "确定持续内容",
        purpose: "让成员知道为什么要经常回来。",
        action: "选择日报或固定栏目，写清来源、频率和维护人。",
        result: "一项可以持续更新的公共内容。",
      },
      {
        title: "连接参与事件",
        purpose: "把阅读转成可选择的参与。",
        action:
          "围绕内容安排活动、圈子讨论或共创项目，并分别使用准确对象入口。",
        result: "一组不混淆报名、加入和贡献的参与路径。",
      },
      {
        title: "准备每周节奏",
        purpose: "避免所有动作集中在单次活动。",
        action: "排出四周的内容、活动、讨论和回顾，并指定维护责任。",
        result: "一份可执行的四周社区节奏表。",
        workflow: {
          name: "活动信息发布准备",
          route: "/capabilities/workflows/event-brief",
          note: "用于活动准备",
        },
      },
      {
        title: "复盘并调整",
        purpose: "用真实参与情况决定下一轮。",
        action: "记录可证实的阅读、参与和反馈，不用虚构增长数据。",
        result: "一份下一周期的保留、调整和停止项。",
      },
    ],
    industryContext: [
      "社区入口承担持续内容与参与，不做泛信息流",
      "日报是高频运营内容，活动、圈子和共创是不同参与对象",
      "真人社区沟通与Argi助理对话应保持清楚边界",
    ],
    limitations: [
      "不承诺成员增长、活跃度或商业转化",
      "不代替活动安全、内容审核和成员治理",
      "消息、通知和外部发送未接入时只做运营准备",
    ],
    caseStudy: {
      title: "青年AI社区四周节奏（方案示例）",
      situation: "社区每月有活动，但活动之间缺少内容和成员交流。",
      approach:
        "以每日日报保持连接，每周安排一次主题讨论，并用活动回顾和共创进展形成下一次入口。",
      result:
        "形成一份页面对象关系和四周运营安排；示例未经过真实社区运行验证。",
      source: "Argi方案演示内容",
    },
    related: [
      { name: "Argi AI社区", route: "/", note: "查看社区当前内容入口" },
    ],
  },
  "/capabilities/solutions/hardware-learning": {
    route: "/capabilities/solutions/hardware-learning",
    industry: "教育",
    scene: "硬件学习",
    complexity: "工作流组合",
    sourceType: "平台方案",
    maintainer: "Argi硬件编辑",
    updatedAt: "2026-08-17",
    problem:
      "硬件产品、教程和活动各自存在，但学习者难以按真实场景比较设备并找到安全的实践入口。",
    audience: [
      "准备开展AI硬件体验的学校与社群",
      "需要比较设备和教学资料的老师",
      "希望从公开资料理解硬件项目的学习者",
    ],
    outcome: [
      "场景驱动的硬件选择问题",
      "同维度产品与资料对比",
      "教程、活动和实践项目的内容连接方案",
    ],
    prerequisites: [
      "明确学习场景和参与者基础",
      "记录预算、场地和维护条件",
      "由设备负责人确认安全与使用规则",
    ],
    duration: "约 1—3 周完成选型与内容准备",
    cost: "设备、配件、场地和维护成本按实际选型核算；公开资料整理本身不代表采购报价",
    tools: [
      {
        name: "NotebookLM",
        route: "/capabilities/tools/notebooklm",
        note: "整理官方规格、教程和支持资料",
      },
      {
        name: "Kimi",
        route: "/capabilities/tools/kimi",
        note: "辅助形成同维度说明和待确认问题",
      },
    ],
    workflows: [
      {
        name: "硬件选型资料对比",
        route: "/capabilities/workflows/hardware-compare",
        note: "按场景、来源和风险形成对比",
      },
    ],
    steps: [
      {
        title: "定义学习场景",
        purpose: "先确定硬件要支持什么实践。",
        action: "写清参与者、任务、环境、预算、时长和维护条件。",
        result: "一份硬件学习场景定义。",
      },
      {
        title: "整理候选设备",
        purpose: "只比较真正适合当前场景的产品。",
        action: "从官方资料收集规格、接口、设备要求、价格时点和支持方式。",
        result: "一组带来源的候选设备资料。",
        workflow: {
          name: "硬件选型资料对比",
          route: "/capabilities/workflows/hardware-compare",
          note: "用于同维度比较",
        },
      },
      {
        title: "连接教程与项目",
        purpose: "让设备不是孤立商品。",
        action: "为候选设备匹配入门教程、活动和一个可完成的实践项目。",
        result: "一条从了解设备到参与实践的内容路径。",
      },
      {
        title: "核对安全与支持",
        purpose: "在体验前说明真实限制。",
        action: "由设备负责人确认供电、场地、账号、数据、维护和现场安全事项。",
        result: "一份体验前确认清单。",
      },
    ],
    industryContext: [
      "教学设备选择应从学习任务出发，而不是只看参数",
      "涉及机器人、摄像头和传感器时需说明场地、隐私和安全责任",
      "价格、库存、兼容性和支持政策必须以厂商当前信息为准",
    ],
    limitations: [
      "不代替现场测试、采购流程和厂商确认",
      "不承诺设备价格、交期、兼容性或教学效果",
      "不会自动发起咨询、采购或设备连接",
    ],
    caseStudy: {
      title: "机器人入门体验日（方案示例）",
      situation:
        "组织方希望用一场活动帮助初学者理解机器人感知与控制，但尚未确定设备和内容。",
      approach:
        "先定义实践任务，再对比设备与教程，最后核对场地、账号和安全事项。",
      result:
        "形成选型问题、内容路径和体验前检查表；示例不代表真实采购或活动完成。",
      source: "Argi方案演示内容",
    },
    related: [
      {
        name: "具身智能入门课程",
        route: "/learning/courses/hung-yi-lee-ml",
        note: "可作为学习内容参考",
      },
      {
        name: "AI硬件产品",
        route: "/hardware/products",
        note: "查看当前硬件对象",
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

const writeIds = (key: string, ids: string[]) =>
  window.localStorage.setItem(key, JSON.stringify(ids));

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

const profileFor = (route: string) => SOLUTION_PROFILES[route];

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-2 text-xs text-slate-500">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 rounded-2xl border border-white/10 bg-[#07131F] px-3 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

export function CapabilitySolutionListPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const items = config.items ?? [];
  const [industry, setIndustry] = useState("全部");
  const [scene, setScene] = useState("全部");
  const [complexity, setComplexity] = useState("全部");
  const [source, setSource] = useState("全部");
  const [favorites, setFavorites] = useState(() =>
    readIds(SOLUTION_FAVORITE_KEY),
  );
  const [actionNotice, setActionNotice] = useState("");
  const [providerNotice, setProviderNotice] = useState("");
  const visible = useMemo(
    () =>
      items.filter((item) => {
        const profile = profileFor(item.route);
        return (
          profile &&
          (industry === "全部" || profile.industry === industry) &&
          (scene === "全部" || profile.scene === scene) &&
          (complexity === "全部" || profile.complexity === complexity) &&
          (source === "全部" || profile.sourceType === source)
        );
      }),
    [complexity, industry, items, scene, source],
  );

  const toggleFavorite = (id: string) => {
    if (!isLoggedIn) {
      setActionNotice("登录后可收藏方案；当前没有写入个人收藏。");
      onLogin?.();
      return;
    }
    const next = favorites.includes(id)
      ? favorites.filter((entry) => entry !== id)
      : [...favorites, id];
    writeIds(SOLUTION_FAVORITE_KEY, next);
    setFavorites(next);
    setActionNotice(
      next.includes(id)
        ? "已收藏方案到当前设备。"
        : "已从当前设备的收藏中移除。",
    );
  };

  const optionValues = (
    key: keyof Pick<
      SolutionProfile,
      "industry" | "scene" | "complexity" | "sourceType"
    >,
  ) => [
    "全部",
    ...Array.from(
      new Set(
        items
          .map((item) => profileFor(item.route)?.[key])
          .filter(Boolean) as string[],
      ),
    ),
  ];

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
      <header className="grid gap-8 border-b border-white/8 pb-9 md:grid-cols-[minmax(0,1fr)_minmax(270px,.45fr)] md:items-end">
        <div>
          <p className="text-xs text-[#14D1A0]">AI能力</p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            场景解决方案
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">
            从一个具体问题出发，看清适合对象、工具组合、实施步骤和真实限制，再决定是否继续了解。
          </p>
        </div>
        <div className="rounded-[26px] border border-white/8 bg-white/[0.025] p-5">
          <Layers3 className="h-5 w-5 text-[#14D1A0]" aria-hidden="true" />
          <p className="mt-4 text-sm leading-7 text-slate-300">
            方案把工具和工作流放进真实场景，但不会替你完成采购、部署或外部服务。
          </p>
        </div>
      </header>

      <section
        aria-label="筛选场景解决方案"
        className="mt-8 grid gap-3 rounded-[26px] border border-white/8 bg-[#06101A] p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <FilterSelect
          label="行业"
          value={industry}
          options={optionValues("industry")}
          onChange={setIndustry}
        />
        <FilterSelect
          label="场景"
          value={scene}
          options={optionValues("scene")}
          onChange={setScene}
        />
        <FilterSelect
          label="复杂度"
          value={complexity}
          options={optionValues("complexity")}
          onChange={setComplexity}
        />
        <FilterSelect
          label="来源"
          value={source}
          options={optionValues("sourceType")}
          onChange={setSource}
        />
      </section>

      {actionNotice ? (
        <p
          role="status"
          className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/5 px-4 py-3 text-sm text-[#9DF3D7]"
        >
          {actionNotice}
        </p>
      ) : null}

      {visible.length ? (
        <section
          aria-label="方案列表"
          className="mt-8 grid gap-5 lg:grid-cols-2"
        >
          {visible.map((item) => {
            const profile = profileFor(item.route);
            const favorite = favorites.includes(item.id);
            return (
              <article
                key={item.id}
                className="group overflow-hidden rounded-[30px] border border-white/8 bg-[#07131F]"
              >
                <img
                  src={item.cover}
                  alt=""
                  width="1200"
                  height="760"
                  loading="lazy"
                  className="h-52 w-full object-cover opacity-70 transition duration-300 group-hover:opacity-90"
                />
                <div className="p-6">
                  <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                    <span>{profile.sourceType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.industry}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.complexity}</span>
                  </div>
                  <h2 className="mt-4 text-balance text-2xl font-semibold text-slate-100">
                    {item.title}
                  </h2>
                  <p className="mt-3 min-h-14 text-sm leading-7 text-slate-400">
                    {item.summary}
                  </p>
                  <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-white/8 py-4 text-xs">
                    <div>
                      <dt className="text-slate-500">工具</dt>
                      <dd className="mt-1 text-slate-200">
                        {profile.tools.length} 个
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">步骤</dt>
                      <dd className="mt-1 text-slate-200">
                        {profile.steps.length} 步
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">维护者</dt>
                      <dd className="mt-1 truncate text-slate-200">
                        {profile.maintainer}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(item.route)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#041018] hover:bg-[#37E1B5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      查看方案
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={favorite}
                      onClick={() => toggleFavorite(item.id)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                    >
                      {favorite ? (
                        <Check
                          className="h-4 w-4 text-[#14D1A0]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                      {favorite ? "已收藏" : isLoggedIn ? "收藏" : "登录后收藏"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="mt-8 rounded-[30px] border border-dashed border-white/10 px-6 py-16 text-center">
          <SearchX
            className="mx-auto h-8 w-8 text-slate-600"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-xl font-semibold text-slate-200">
            没有同时符合这些条件的方案
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            调整行业、场景、复杂度或来源后再看。
          </p>
          <button
            type="button"
            onClick={() => {
              setIndustry("全部");
              setScene("全部");
              setComplexity("全部");
              setSource("全部");
            }}
            className="mt-5 min-h-10 rounded-full border border-white/10 px-5 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
          >
            清除筛选
          </button>
        </section>
      )}

      <section className="mt-10 rounded-[30px] border border-white/8 bg-white/[0.025] p-6">
        <div className="md:flex md:items-center md:justify-between">
          <div>
            <p className="text-xs text-[#14D1A0]">专业提供方</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-100">
              有成熟行业方案，希望共同展示？
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              当前仅展示入口边界，真实入驻、审核和联合发布尚未接入。
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setProviderNotice(
                "专业提供方入口尚未接入。本次没有提交资料，也没有创建入驻申请。",
              )
            }
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-5 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] md:mt-0"
          >
            了解合作边界
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {providerNotice ? (
          <p
            role="status"
            className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/5 px-4 py-3 text-sm text-[#9DF3D7]"
          >
            {providerNotice}
          </p>
        ) : null}
      </section>
    </div>
  );
}

export function CapabilitySolutionDetailPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const item = config.item;
  const profile = profileFor(config.route);
  const [toolFavorites, setToolFavorites] = useState(() =>
    readIds(TOOL_FAVORITE_KEY),
  );
  const [solutionFavorites, setSolutionFavorites] = useState(() =>
    readIds(SOLUTION_FAVORITE_KEY),
  );
  const [notice, setNotice] = useState("");
  if (!item || !profile)
    return (
      <div className="mx-auto max-w-3xl rounded-[30px] border border-white/8 p-10 text-center">
        <h1 className="text-2xl font-semibold text-white">没有找到这个方案</h1>
        <button
          type="button"
          onClick={() => onNavigate("/capabilities/solutions")}
          className="mt-6 min-h-11 rounded-full bg-[#14D1A0] px-5 font-semibold text-[#041018]"
        >
          返回场景解决方案
        </button>
      </div>
    );

  const isFavorite = solutionFavorites.includes(item.id);
  const saveAllTools = () => {
    if (!isLoggedIn) {
      setNotice("登录后可收藏方案涉及工具；当前没有写入个人工具收藏。");
      onLogin?.();
      return;
    }
    const ids = profile.tools.map(
      (tool) => `tool-${tool.route.split("/").pop()}`,
    );
    const added = ids.filter((id) => !toolFavorites.includes(id));
    const existing = ids.filter((id) => toolFavorites.includes(id));
    const next = Array.from(new Set([...toolFavorites, ...ids]));
    writeIds(TOOL_FAVORITE_KEY, next);
    setToolFavorites(next);
    const addedNames = profile.tools
      .filter((_, index) => added.includes(ids[index]))
      .map((tool) => tool.name);
    const existingNames = profile.tools
      .filter((_, index) => existing.includes(ids[index]))
      .map((tool) => tool.name);
    setNotice(
      `${addedNames.length ? `已收藏：${addedNames.join("、")}。` : ""}${existingNames.length ? `已有收藏未重复添加：${existingNames.join("、")}。` : ""}方案尚未部署。`,
    );
  };

  const toggleSolutionFavorite = () => {
    if (!isLoggedIn) {
      setNotice("登录后可收藏方案；当前没有写入个人收藏。");
      onLogin?.();
      return;
    }
    const next = isFavorite
      ? solutionFavorites.filter((id) => id !== item.id)
      : [...solutionFavorites, item.id];
    writeIds(SOLUTION_FAVORITE_KEY, next);
    setSolutionFavorites(next);
    setNotice(
      next.includes(item.id)
        ? "已收藏方案到当前设备。"
        : "已从当前设备的收藏中移除。",
    );
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/solutions")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回场景解决方案
      </button>

      <header className="overflow-hidden rounded-[34px] border border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,.13),transparent_38%),#07131F] p-6 md:p-10">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div>
            <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-slate-400">
              <span className="text-[#14D1A0]">{profile.sourceType}</span>
              <span>{profile.industry}</span>
              <span>{profile.scene}</span>
              <span>{profile.complexity}</span>
            </div>
            <h1 className="mt-5 max-w-4xl text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
              {item.title}
            </h1>
            <p className="mt-4 text-sm text-slate-500">
              由 {profile.maintainer} 维护 · 更新于 {profile.updatedAt}
            </p>
            <p className="mt-6 max-w-3xl text-lg leading-8 text-slate-300">
              {item.summary}
            </p>
          </div>
          <aside className="rounded-[26px] border border-white/10 bg-black/20 p-5">
            <p className="text-xs text-slate-500">把方案里的工具保存下来</p>
            <button
              type="button"
              onClick={saveAllTools}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#041018] hover:bg-[#37E1B5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              {isLoggedIn ? "收藏方案涉及工具" : "登录后收藏工具"}
            </button>
            <button
              type="button"
              onClick={toggleSolutionFavorite}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              {isFavorite ? (
                <Check className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {isFavorite
                ? "已收藏方案"
                : isLoggedIn
                  ? "收藏方案"
                  : "登录后收藏方案"}
            </button>
            <p className="mt-4 text-xs leading-6 text-slate-500">
              收藏会保存在此设备；不会运行工具，也不表示方案已经部署。
            </p>
          </aside>
        </div>
        {notice ? (
          <p
            role="status"
            className="mt-6 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 px-4 py-3 text-sm leading-6 text-[#9DF3D7]"
          >
            {notice}
          </p>
        ) : null}
        <dl className="mt-8 grid gap-4 border-t border-white/8 pt-6 sm:grid-cols-3">
          <div>
            <dt className="flex items-center gap-2 text-xs text-slate-500">
              <Clock3 className="h-4 w-4" aria-hidden="true" />
              准备周期
            </dt>
            <dd className="mt-2 text-sm text-slate-200">{profile.duration}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-xs text-slate-500">
              <Wrench className="h-4 w-4" aria-hidden="true" />
              涉及工具
            </dt>
            <dd className="mt-2 text-sm text-slate-200">
              {profile.tools.length} 个工具 · {profile.workflows.length}{" "}
              个工作流
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-xs text-slate-500">
              <CircleDollarSign className="h-4 w-4" aria-hidden="true" />
              成本说明
            </dt>
            <dd className="mt-2 text-sm leading-6 text-slate-200">
              {profile.cost}
            </dd>
          </div>
        </dl>
      </header>

      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <article className="rounded-[30px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <p className="text-xs text-[#14D1A0]">要解决的问题</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            为什么需要这套方案
          </h2>
          <p className="mt-4 text-base leading-8 text-slate-300">
            {profile.problem}
          </p>
          <p className="mt-7 text-xs text-slate-500">适合</p>
          <ul className="mt-3 space-y-3">
            {profile.audience.map((entry) => (
              <li
                key={entry}
                className="flex gap-3 text-sm leading-6 text-slate-300"
              >
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-[#14D1A0]"
                  aria-hidden="true"
                />
                {entry}
              </li>
            ))}
          </ul>
        </article>
        <article className="rounded-[30px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <p className="text-xs text-[#14D1A0]">目标结果</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            完成准备后应该得到什么
          </h2>
          <ul className="mt-5 space-y-4">
            {profile.outcome.map((entry) => (
              <li
                key={entry}
                className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 text-sm leading-6 text-slate-200"
              >
                {entry}
              </li>
            ))}
          </ul>
          <p className="mt-7 text-xs text-slate-500">开始前需要</p>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            {profile.prerequisites.join("；")}。
          </p>
        </article>
      </section>

      <section className="mt-8 rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <p className="text-xs text-[#14D1A0]">方案骨架</p>
        <h2 className="mt-3 text-3xl font-semibold text-slate-100">
          工具解决单点，工作流连接步骤，行业上下文决定能不能真正采用
        </h2>
        <div className="mt-7 grid gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch">
          <div className="rounded-[24px] border border-white/8 p-5">
            <p className="text-sm font-medium text-white">原子能力</p>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              {profile.tools.map((tool) => tool.name).join("、")}
            </p>
          </div>
          <ArrowRight
            className="mx-auto h-5 w-5 self-center rotate-90 text-[#14D1A0] md:rotate-0"
            aria-hidden="true"
          />
          <div className="rounded-[24px] border border-white/8 p-5">
            <p className="text-sm font-medium text-white">工作流</p>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              {profile.workflows.map((workflow) => workflow.name).join("、")}
            </p>
          </div>
          <ArrowRight
            className="mx-auto h-5 w-5 self-center rotate-90 text-[#14D1A0] md:rotate-0"
            aria-hidden="true"
          />
          <div className="rounded-[24px] border border-[#14D1A0]/20 bg-[#14D1A0]/5 p-5">
            <p className="text-sm font-medium text-white">行业上下文</p>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              {profile.industryContext[0]}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8">
        <p className="text-xs text-[#14D1A0]">实施步骤</p>
        <h2 className="mt-3 text-3xl font-semibold text-slate-100">
          从当前问题走到可检查的方案输入
        </h2>
        <div className="mt-6 space-y-4">
          {profile.steps.map((step, index) => (
            <article
              key={step.title}
              className="grid gap-5 rounded-[28px] border border-white/8 bg-[#07131F] p-6 md:grid-cols-[64px_minmax(0,1fr)_minmax(220px,.45fr)]"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#14D1A0]/25 text-sm font-semibold text-[#14D1A0]">
                {index + 1}
              </div>
              <div>
                <h3 className="text-xl font-semibold text-slate-100">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-400">
                  {step.purpose}
                </p>
                <p className="mt-4 text-sm leading-7 text-slate-200">
                  {step.action}
                </p>
                {step.workflow ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(step.workflow!.route)}
                    className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm text-[#9DF3D7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    查看工作流：{step.workflow.name}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <p className="text-xs text-slate-500">这一步得到</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  {step.result}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <article className="rounded-[30px] border border-white/8 bg-[#07131F] p-6">
          <p className="text-xs text-[#14D1A0]">涉及工具</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            每个工具承担什么
          </h2>
          <div className="mt-5 space-y-3">
            {profile.tools.map((tool) => (
              <button
                type="button"
                key={tool.route}
                onClick={() => onNavigate(tool.route)}
                className="flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border border-white/8 px-4 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span>
                  <strong className="block text-sm text-slate-100">
                    {tool.name}
                  </strong>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">
                    {tool.note}
                  </span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </article>
        <article className="rounded-[30px] border border-white/8 bg-[#07131F] p-6">
          <p className="text-xs text-[#14D1A0]">可复用工作流</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            需要展开时从这里继续
          </h2>
          <div className="mt-5 space-y-3">
            {profile.workflows.map((workflow) => (
              <button
                type="button"
                key={workflow.route}
                onClick={() => onNavigate(workflow.route)}
                className="flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border border-white/8 px-4 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span>
                  <strong className="block text-sm text-slate-100">
                    {workflow.name}
                  </strong>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">
                    {workflow.note}
                  </span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </article>
      </section>

      <section className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
        <article className="rounded-[30px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <p className="text-xs text-[#14D1A0]">方案案例</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            {profile.caseStudy.title}
          </h2>
          <dl className="mt-6 space-y-5 text-sm leading-7">
            <div>
              <dt className="text-slate-500">当时的问题</dt>
              <dd className="mt-1 text-slate-300">
                {profile.caseStudy.situation}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">采用的组织方式</dt>
              <dd className="mt-1 text-slate-300">
                {profile.caseStudy.approach}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">可以检查的结果</dt>
              <dd className="mt-1 text-slate-300">
                {profile.caseStudy.result}
              </dd>
            </div>
          </dl>
          <p className="mt-6 border-t border-white/8 pt-4 text-xs text-slate-500">
            来源：{profile.caseStudy.source}
          </p>
        </article>
        <article className="rounded-[30px] border border-[#F6C177]/18 bg-[#F6C177]/[0.035] p-6">
          <ShieldCheck className="h-6 w-6 text-[#F6C177]" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-slate-100">
            采用前要知道
          </h2>
          <ul className="mt-5 space-y-4">
            {profile.limitations.map((entry) => (
              <li key={entry} className="text-sm leading-6 text-slate-300">
                {entry}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <article className="rounded-[30px] border border-white/8 p-6">
          <p className="text-xs text-slate-500">相关内容</p>
          <div className="mt-4 space-y-3">
            {profile.related.map((entry) => (
              <button
                type="button"
                key={entry.route}
                onClick={() => onNavigate(entry.route)}
                className="flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl border border-white/8 px-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <span>
                  <strong className="block text-sm text-slate-100">
                    {entry.name}
                  </strong>
                  <span className="mt-1 block text-xs text-slate-500">
                    {entry.note}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </article>
        <article className="rounded-[30px] border border-white/8 p-6">
          <MessageCircle
            className="h-5 w-5 text-[#14D1A0]"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-xl font-semibold text-slate-100">
            需要进一步了解这套方案？
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            咨询入口尚未接入。当前不会发送资料、创建咨询记录或联系方案提供方。
          </p>
          <button
            type="button"
            onClick={() =>
              setNotice(
                "咨询入口尚未接入。本次没有发送信息，也没有创建咨询记录。",
              )
            }
            className="mt-5 min-h-11 rounded-full border border-white/10 px-5 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
          >
            了解咨询状态
          </button>
        </article>
      </section>
    </div>
  );
}
