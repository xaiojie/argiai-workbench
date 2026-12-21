import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Database,
  ExternalLink,
  FileKey2,
  SearchX,
  ShieldCheck,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type PageProps = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn?: boolean;
  onLogin?: () => void;
};
type Category =
  | "数据集"
  | "数据 API/服务"
  | "行业数据资产"
  | "具身智能数据"
  | "数据工具";
type LinkObject = { name: string; route: string; note: string };
type DatasetProfile = {
  route: string;
  category: Category;
  domain: string;
  provider: string;
  sourceName: string;
  sourceUrl?: string;
  sourceCheckedAt: string;
  license: string;
  commercialUse: string;
  region: string;
  dataType: string;
  scale: string;
  format: string;
  update: string;
  access: string;
  availability: "官方入口可访问" | "需逐项核对";
  authorization: "官网条款可查" | "许可需逐项核对";
  position: string;
  suitableFor: string[];
  notFor: string[];
  contents: string[];
  samples: string[];
  compliance: string[];
  tools: LinkObject[];
  workflows: LinkObject[];
  hardware?: LinkObject[];
};

const FAVORITE_KEY = "argi-v8-data-resource-favorites";

const DATASET_PROFILES: Record<string, DatasetProfile> = {
  "/capabilities/datasets/robotics": {
    route: "/capabilities/datasets/robotics",
    category: "具身智能数据",
    domain: "机器人 / 多模态",
    provider: "Google DeepMind 与合作研究机构",
    sourceName: "Open X-Embodiment 官方介绍",
    sourceUrl:
      "https://deepmind.google/blog/scaling-up-learning-across-many-different-robot-types/",
    sourceCheckedAt: "2026-08-17",
    license: "由组成数据集分别约定，使用前需回到各数据集核对",
    commercialUse: "不可从聚合介绍直接推定可商用",
    region: "跨机构、跨地域数据；使用者需自行评估数据跨境与合规要求",
    dataType: "机器人观测、指令、动作与任务轨迹",
    scale: "官方介绍称覆盖 22 种机器人、超过 100 万段轨迹",
    format: "由原始数据集分别提供",
    update: "以官方项目及各组成数据集页面为准",
    access: "从官方介绍进入数据与论文入口，再按组成数据集说明获取",
    availability: "官方入口可访问",
    authorization: "许可需逐项核对",
    position:
      "帮助研究者发现跨机器人形态的公开训练资源，并在获取前看清许可和适配边界。",
    suitableFor: [
      "跨机器人形态学习研究",
      "视觉—语言—动作模型实验",
      "具身智能课程与项目调研",
    ],
    notFor: [
      "直接用于未核对授权的商业产品",
      "包含个人隐私或敏感场景的数据需求",
      "把不同机器人数据不经适配直接混合训练",
    ],
    contents: [
      "机器人形态与传感器差异",
      "任务和技能分布",
      "观测—指令—动作序列",
      "各组成数据集的独立来源",
    ],
    samples: [
      "拾取、移动与放置等操作轨迹",
      "不同机械臂执行相似指令的记录",
      "视觉观察与动作序列的配对样本",
    ],
    compliance: [
      "每个组成数据集的许可可能不同",
      "不能只凭聚合项目名称判断商用权利",
      "涉及真实环境影像时仍需检查隐私与地域规则",
    ],
    tools: [
      {
        name: "Label Studio 数据标注工具",
        route: "/capabilities/datasets/label-studio",
        note: "用于自有机器人数据的检查和标注准备",
      },
    ],
    workflows: [
      {
        name: "硬件选型资料对比",
        route: "/capabilities/workflows/hardware-compare",
        note: "先核对设备、传感器和数据适配条件",
      },
    ],
    hardware: [
      {
        name: "Unitree G1 产品导览",
        route: "/hardware/products/unitree-g1",
        note: "查看机器人形态、传感器和实践环境，再判断数据适配",
      },
    ],
  },
  "/capabilities/datasets/computer-vision": {
    route: "/capabilities/datasets/computer-vision",
    category: "数据集",
    domain: "计算机视觉",
    provider: "COCO Consortium",
    sourceName: "COCO 官方网站",
    sourceUrl: "https://cocodataset.org/",
    sourceCheckedAt: "2026-08-17",
    license: "图像许可与数据使用条件需按 COCO Terms of Use 和原图来源分别核对",
    commercialUse: "不能统一概括为可商用",
    region: "公开互联网图像数据；使用时关注人物、版权与适用地域",
    dataType: "图像、目标框、分割、关键点与图像描述",
    scale: "按官方发布版本和任务拆分提供",
    format: "图像文件与 JSON 标注",
    update: "以 COCO 官方下载页和任务页面为准",
    access: "在 COCO 官方网站查看数据说明、下载入口和使用条款",
    availability: "官方入口可访问",
    authorization: "许可需逐项核对",
    position:
      "用于判断 COCO 是否适合目标检测、分割、关键点或图像描述任务，而不是只给一个下载按钮。",
    suitableFor: [
      "目标检测与实例分割实验",
      "关键点与姿态研究",
      "图像描述和多模态基准",
    ],
    notFor: [
      "需要专属行业标签的业务数据",
      "未检查图像权利的对外商业使用",
      "包含最新现实场景的持续数据流",
    ],
    contents: [
      "图像与对象类别",
      "检测与分割标注",
      "人物关键点",
      "图像描述任务资料",
    ],
    samples: ["单图多对象边界框", "对象实例轮廓", "人物关键点与图像描述"],
    compliance: [
      "先阅读官方使用条款",
      "引用和再分发须遵守原始来源要求",
      "涉及人物图像时需结合使用目的评估风险",
    ],
    tools: [
      {
        name: "Label Studio 数据标注工具",
        route: "/capabilities/datasets/label-studio",
        note: "查看补充标注和质量检查工具",
      },
    ],
    workflows: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "把数据说明和任务资料整理成研究卡",
      },
    ],
  },
  "/capabilities/datasets/chinese-speech": {
    route: "/capabilities/datasets/chinese-speech",
    category: "数据集",
    domain: "中文语音",
    provider: "Mozilla Common Voice 社区",
    sourceName: "Mozilla Common Voice 数据集页面",
    sourceUrl: "https://commonvoice.mozilla.org/en/datasets",
    sourceCheckedAt: "2026-08-17",
    license: "以数据集页面当前许可与版本说明为准",
    commercialUse: "须结合具体版本、语种和使用方式核对",
    region: "社区贡献语音；下载和处理时关注地域、语言与隐私说明",
    dataType: "语音片段、文本句子与验证信息",
    scale: "按语种和版本变化",
    format: "音频与配套元数据",
    update: "社区持续贡献，版本以官方下载页为准",
    access: "从 Common Voice 官方数据集页面选择语种和版本",
    availability: "官方入口可访问",
    authorization: "官网条款可查",
    position:
      "帮助使用者先比较语种覆盖、版本、许可和任务适配，再决定是否获取语音数据。",
    suitableFor: ["语音识别研究", "方言和多语种覆盖调研", "语音数据课程实践"],
    notFor: [
      "需要精确说话人身份的业务",
      "把社区贡献数据当作无偏差总体样本",
      "未核对许可的声音克隆",
    ],
    contents: ["录音片段", "对应文本", "语种与版本信息", "社区验证记录"],
    samples: ["短句朗读音频", "文本与音频配对", "语种和口音相关元数据"],
    compliance: [
      "声音数据可能具有身份与隐私风险",
      "不得把公开获取理解为无限制使用",
      "模型用途和再分发方式需单独核对",
    ],
    tools: [
      {
        name: "Label Studio 数据标注工具",
        route: "/capabilities/datasets/label-studio",
        note: "用于自有语音数据的转写与标注准备",
      },
    ],
    workflows: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "整理版本、许可和适用任务",
      },
    ],
  },
  "/capabilities/datasets/weather-api": {
    route: "/capabilities/datasets/weather-api",
    category: "数据 API/服务",
    domain: "天气 / 地理",
    provider: "Open-Meteo",
    sourceName: "Open-Meteo 官方文档",
    sourceUrl: "https://open-meteo.com/en/docs",
    sourceCheckedAt: "2026-08-17",
    license: "免费开放范围、署名和商业使用条件以官方条款为准",
    commercialUse: "商业规模和高频调用应核对官方服务条款",
    region: "覆盖范围、数据源和地域精度以接口文档为准",
    dataType: "天气预报、历史天气与地理位置相关时序数据",
    scale: "按地点、变量和时间范围请求",
    format: "HTTP API / JSON",
    update: "随官方数据源和接口服务持续更新",
    access: "阅读官方参数说明后，通过 API 请求所需地点与变量",
    availability: "官方入口可访问",
    authorization: "官网条款可查",
    position:
      "把接口参数、结果格式、使用条件和服务边界放在一起，便于判断能否接入原型或教学项目。",
    suitableFor: [
      "天气类产品原型",
      "时间序列分析教学",
      "场景应用中的天气上下文",
    ],
    notFor: [
      "未经评估的生命安全关键决策",
      "把免费访问理解为无限流量承诺",
      "需要平台代为托管或保证可用性",
    ],
    contents: [
      "预报和历史数据接口",
      "经纬度、时区与变量参数",
      "JSON 返回结构",
      "数据源和模型说明",
    ],
    samples: [
      "按经纬度查询逐小时温度",
      "获取某地点历史天气",
      "按时区返回日级指标",
    ],
    compliance: [
      "调用频率和商业条件以官网为准",
      "关键业务需自建容错和来源标注",
      "Argi 不代理调用、不保存密钥",
    ],
    tools: [
      {
        name: "Cursor",
        route: "/capabilities/tools/cursor",
        note: "用于阅读接口示例和编写调用代码",
      },
    ],
    workflows: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "整理接口文档和应用边界",
      },
    ],
  },
  "/capabilities/datasets/legal-text": {
    route: "/capabilities/datasets/legal-text",
    category: "行业数据资产",
    domain: "法律 / 文本",
    provider: "多来源公开资料",
    sourceName: "来源清单尚待逐项核对",
    sourceCheckedAt: "待核对",
    license: "不同来源许可不同，当前不能统一给出授权结论",
    commercialUse: "未核对前不建议进入商业使用",
    region: "法律与司法数据具有明确地域和时效边界",
    dataType: "法规、案例、裁判文书与任务标注文本",
    scale: "随所选来源变化",
    format: "文本、JSON 或来源自定义格式",
    update: "需按法规时效和来源更新时间持续核对",
    access: "当前仅展示选择条件；待来源与许可逐项核验后提供官方入口",
    availability: "需逐项核对",
    authorization: "许可需逐项核对",
    position:
      "先说明法律数据为什么不能只看数量：地域、时效、许可和适用任务共同决定是否可用。",
    suitableFor: [
      "法律文本检索研究",
      "文本分类与信息抽取教学",
      "公开资料的数据治理方案设计",
    ],
    notFor: [
      "直接提供法律意见",
      "把历史文本当作现行规则",
      "来源和许可不明的数据训练",
    ],
    contents: [
      "法律文本与元数据",
      "地域和生效时间",
      "任务标签或检索字段",
      "来源与许可记录",
    ],
    samples: [
      "法规条文与生效日期",
      "公开案例摘要",
      "用于分类研究的脱敏文本片段",
    ],
    compliance: [
      "需要逐项确认来源、许可和时效",
      "不得收录隐私或未授权抓取内容",
      "页面内容不构成法律意见",
    ],
    tools: [
      {
        name: "NotebookLM",
        route: "/capabilities/tools/notebooklm",
        note: "整理已获授权的来源资料",
      },
    ],
    workflows: [
      {
        name: "课程资料研究与整理",
        route: "/capabilities/workflows/course-research",
        note: "保留来源、时效和资料缺口",
      },
    ],
  },
  "/capabilities/datasets/label-studio": {
    route: "/capabilities/datasets/label-studio",
    category: "数据工具",
    domain: "数据标注 / 质量",
    provider: "HumanSignal",
    sourceName: "Label Studio 官方文档",
    sourceUrl: "https://labelstud.io/guide/get_started",
    sourceCheckedAt: "2026-08-17",
    license: "开源版本许可及企业功能边界以官方仓库和文档为准",
    commercialUse: "开源部署和商业服务的边界需按所选版本核对",
    region: "数据存储位置取决于使用者自己的部署和连接配置",
    dataType: "图像、文本、音频、时序及多模态标注任务",
    scale: "取决于部署资源和项目配置",
    format: "支持多种导入、标注与导出格式",
    update: "以官方文档和发布版本为准",
    access: "从官方文档了解安装、项目配置、数据导入和导出",
    availability: "官方入口可访问",
    authorization: "官网条款可查",
    position: "它是数据采集和标注流程中的工具，不是可直接下载的数据集。",
    suitableFor: [
      "自有数据标注项目",
      "多模态标注界面配置",
      "人工复核与质量流程",
    ],
    notFor: [
      "在未授权情况下导入第三方数据",
      "把工具部署等同于数据合规",
      "不配置权限的敏感数据协作",
    ],
    contents: [
      "标注项目与任务",
      "可配置标注界面",
      "数据导入与结果导出",
      "模型辅助与人工复核连接",
    ],
    samples: ["图像目标框标注", "文本实体与关系标注", "音频转写与时序片段标注"],
    compliance: [
      "使用者决定数据存储、成员权限和访问范围",
      "敏感数据需选择合适部署与安全方案",
      "Argi 仅提供发现入口，不代建项目",
    ],
    tools: [
      {
        name: "Cursor",
        route: "/capabilities/tools/cursor",
        note: "用于阅读配置和扩展示例",
      },
    ],
    workflows: [
      {
        name: "硬件选型资料对比",
        route: "/capabilities/workflows/hardware-compare",
        note: "具身数据项目可先核对采集与标注条件",
      },
    ],
  },
};

export const isCapabilityDatasetRoute = (route: string) =>
  Boolean(DATASET_PROFILES[route]);

const readFavorites = () => {
  if (typeof window === "undefined") return [] as string[];
  try {
    const value = JSON.parse(window.localStorage.getItem(FAVORITE_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [] as string[];
  }
};

const useMainScrollTop = () =>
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

const Select = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) => (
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

export function CapabilityDatasetListPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const [category, setCategory] = useState("全部");
  const [domain, setDomain] = useState("全部");
  const [authorization, setAuthorization] = useState("全部");
  const [sort, setSort] = useState("默认排序");
  const [favorites, setFavorites] = useState(readFavorites);
  const items = (config.items ?? []).filter(
    (item) => DATASET_PROFILES[item.route],
  );
  const visible = useMemo(
    () =>
      items
        .filter((item) => {
          const profile = DATASET_PROFILES[item.route];
          return (
            (category === "全部" || profile.category === category) &&
            (domain === "全部" || profile.domain === domain) &&
            (authorization === "全部" ||
              profile.authorization === authorization)
          );
        })
        .sort((left, right) => {
          if (sort === "收藏优先")
            return (
              Number(favorites.includes(right.id)) -
              Number(favorites.includes(left.id))
            );
          if (sort === "最近核验")
            return DATASET_PROFILES[right.route].sourceCheckedAt.localeCompare(
              DATASET_PROFILES[left.route].sourceCheckedAt,
            );
          return 0;
        }),
    [authorization, category, domain, favorites, items, sort],
  );
  const toggleFavorite = (id: string) => {
    if (!isLoggedIn) {
      onLogin?.();
      return;
    }
    const next = favorites.includes(id)
      ? favorites.filter((value) => value !== id)
      : [...favorites, id];
    setFavorites(next);
    window.localStorage.setItem(FAVORITE_KEY, JSON.stringify(next));
  };
  const reset = () => {
    setCategory("全部");
    setDomain("全部");
    setAuthorization("全部");
    setSort("默认排序");
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <section className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
          <div>
            <p className="text-xs font-medium tracking-[.18em] text-[#14D1A0]">
              AI能力 · 数据资源
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
              先看清许可和用途，再决定是否获取
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">
              发现公开或经授权的数据、接口和数据工具。Argi
              不下载、不托管资源，也不会把公开入口解释成可以无限制使用。
            </p>
          </div>
          <aside className="rounded-[26px] border border-[#14D1A0]/18 bg-[#14D1A0]/[0.045] p-5">
            <Database className="h-6 w-6 text-[#14D1A0]" aria-hidden="true" />
            <h2 className="mt-5 text-lg font-semibold text-slate-100">
              三个发现方向，一套资源分类
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              首页可从
              AI训练数据、具身智能数据和社区贡献数据发现内容；进入这里后，统一按五类资源筛选和查看。
            </p>
          </aside>
        </div>
        <div className="mt-8 grid gap-4 rounded-[26px] border border-white/8 bg-white/[0.025] p-5 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="资源类型"
            value={category}
            options={[
              "全部",
              "数据集",
              "数据 API/服务",
              "行业数据资产",
              "具身智能数据",
              "数据工具",
            ]}
            onChange={setCategory}
          />
          <Select
            label="应用领域"
            value={domain}
            options={[
              "全部",
              ...Array.from(
                new Set(
                  items.map((item) => DATASET_PROFILES[item.route].domain),
                ),
              ),
            ]}
            onChange={setDomain}
          />
          <Select
            label="许可状态"
            value={authorization}
            options={["全部", "官网条款可查", "许可需逐项核对"]}
            onChange={setAuthorization}
          />
          <Select
            label="排序"
            value={sort}
            options={["默认排序", "最近核验", "收藏优先"]}
            onChange={setSort}
          />
          <div className="flex items-end">
            <button
              type="button"
              onClick={reset}
              className="min-h-11 w-full rounded-2xl border border-white/10 px-4 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              清除筛选
            </button>
          </div>
        </div>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">共 {visible.length} 项资源</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-100">
              按真实用途选择
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/capabilities/datasets/campus-needs")}
            className="min-h-11 rounded-full border border-[#14D1A0]/25 px-5 text-sm font-medium text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            查看数据需求墙
          </button>
        </div>
        {visible.length ? (
          <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => {
              const p = DATASET_PROFILES[item.route];
              const saved = favorites.includes(item.id);
              return (
                <article
                  key={item.id}
                  className="group flex min-h-[340px] flex-col rounded-[28px] border border-white/8 bg-[#06101A] p-6 transition hover:-translate-y-1 hover:border-[#14D1A0]/22"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full border border-[#14D1A0]/22 bg-[#14D1A0]/7 px-3 py-1.5 text-[11px] text-[#14D1A0]">
                      {p.category}
                    </span>
                    <button
                      type="button"
                      aria-label={`${!isLoggedIn ? "登录后收藏" : saved ? "取消收藏" : "收藏"}${item.title}`}
                      onClick={() => toggleFavorite(item.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                    >
                      {saved ? (
                        <Check
                          className="h-4 w-4 text-[#14D1A0]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <h3 className="mt-6 text-xl font-semibold text-slate-100">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-400">
                    {p.position}
                  </p>
                  <dl className="mt-6 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-slate-600">提供方</dt>
                      <dd className="mt-1 text-slate-300">{p.provider}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">访问状态</dt>
                      <dd className="mt-1 text-slate-300">{p.availability}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-600">许可判断</dt>
                      <dd className="mt-1 line-clamp-2 text-slate-400">
                        {p.license}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className="mt-auto inline-flex min-h-11 items-center justify-between border-t border-white/8 pt-5 text-sm font-medium text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
                  >
                    查看是否适合我
                    <ArrowRight
                      className="h-4 w-4 text-[#14D1A0]"
                      aria-hidden="true"
                    />
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 rounded-[28px] border border-dashed border-white/12 p-10 text-center">
            <SearchX
              className="mx-auto h-8 w-8 text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-4 text-sm text-slate-400">
              当前条件下没有匹配资源
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-5 min-h-10 rounded-full border border-white/10 px-5 text-sm text-slate-200"
            >
              清除筛选
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export function CapabilityDatasetDetailPage({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: PageProps) {
  useMainScrollTop();
  const item = config.item;
  const profile = DATASET_PROFILES[config.route];
  const [favorites, setFavorites] = useState(readFavorites);
  const [notice, setNotice] = useState("");
  if (!item || !profile) return null;
  const saved = favorites.includes(item.id);
  const relatedResources = Object.values(DATASET_PROFILES)
    .filter(
      (candidate) =>
        candidate.route !== profile.route &&
        (candidate.category === profile.category ||
          candidate.domain === profile.domain),
    )
    .slice(0, 2);
  const toggleFavorite = () => {
    if (!isLoggedIn) {
      setNotice("收藏属于你的个人记录，请先登录。");
      onLogin?.();
      return;
    }
    const next = saved
      ? favorites.filter((id) => id !== item.id)
      : [...favorites, item.id];
    setFavorites(next);
    window.localStorage.setItem(FAVORITE_KEY, JSON.stringify(next));
    setNotice(saved ? "已取消收藏。" : "已加入你的数据资源收藏。");
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/datasets")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/8 px-4 text-xs text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回数据资源
      </button>
      <section className="grid gap-8 overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:grid-cols-[minmax(0,1.4fr)_minmax(290px,.6fr)] md:p-9">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#14D1A0]/24 bg-[#14D1A0]/7 px-3 py-1.5 text-[11px] text-[#14D1A0]">
              {profile.category}
            </span>
            <span className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-slate-400">
              {profile.domain}
            </span>
            <span className="rounded-full border border-white/8 px-3 py-1.5 text-[11px] text-slate-400">
              {profile.availability}
            </span>
          </div>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
            {item.title}
          </h1>
          <p className="mt-4 text-sm text-slate-500">
            由 {profile.provider} 提供或维护
          </p>
          <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
            {profile.position}
          </p>
        </div>
        <aside className="self-start rounded-[26px] border border-white/10 bg-white/[0.035] p-5 md:sticky md:top-6 md:p-6">
          <p className="text-xs text-slate-500">获取前先看</p>
          <p className="mt-3 text-sm leading-7 text-slate-300">
            {profile.access}
          </p>
          {profile.sourceUrl ? (
            <a
              href={profile.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              打开官方来源
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                setNotice("来源与许可尚未完成逐项核对，当前不提供获取入口。")
              }
              className="mt-5 min-h-12 w-full rounded-full border border-[#F6C177]/30 px-5 text-sm font-medium text-[#F6C177]"
            >
              查看获取条件
            </button>
          )}
          <button
            type="button"
            onClick={toggleFavorite}
            className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            {saved ? (
              <Check className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
            {!isLoggedIn ? "登录后收藏" : saved ? "已收藏" : "收藏资源"}
          </button>
          <p className="mt-4 text-xs leading-6 text-slate-500">
            外部来源拥有自己的条款和账号体系。离开 Argi
            后的下载、调用或使用结果由来源方决定。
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
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 md:col-span-2">
          {[
            ["数据形态", profile.dataType],
            ["规模", profile.scale],
            ["格式", profile.format],
            ["更新", profile.update],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[20px] border border-white/8 bg-white/[0.025] p-4"
            >
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-2 text-sm leading-6 text-slate-200">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.55fr)]">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8">
          <p className="text-xs text-[#14D1A0]">资源内容</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            里面有什么
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {profile.contents.map((entry) => (
              <li
                key={entry}
                className="rounded-[18px] border border-white/8 p-4 text-sm leading-7 text-slate-300"
              >
                {entry}
              </li>
            ))}
          </ul>
          <h3 className="mt-8 text-lg font-semibold text-slate-100">
            内容示例
          </h3>
          <div className="mt-4 grid gap-3">
            {profile.samples.map((sample) => (
              <p
                key={sample}
                className="rounded-[18px] bg-white/[0.025] px-4 py-3 text-sm leading-7 text-slate-400"
              >
                {sample}
              </p>
            ))}
          </div>
        </article>
        <article className="rounded-[28px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <p className="text-xs text-[#F6C177]">适配判断</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            什么时候值得继续看
          </h2>
          <p className="mt-6 text-xs text-slate-500">适合</p>
          <ul className="mt-3 space-y-3">
            {profile.suitableFor.map((entry) => (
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
          <p className="mt-7 text-xs text-slate-500">不适合</p>
          <ul className="mt-3 space-y-3">
            {profile.notFor.map((entry) => (
              <li
                key={entry}
                className="flex gap-3 text-sm leading-7 text-slate-400"
              >
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F6C177]" />
                {entry}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="mt-10 rounded-[28px] border border-[#F6C177]/16 bg-[#F6C177]/[0.035] p-6 md:p-8">
        <div className="flex items-start gap-4">
          <ShieldCheck
            className="mt-1 h-6 w-6 shrink-0 text-[#F6C177]"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs text-[#F6C177]">许可与使用边界</p>
            <h2 className="mt-3 text-2xl font-semibold text-slate-100">
              公开可见，不等于可以任意使用
            </h2>
          </div>
        </div>
        <dl className="mt-7 grid gap-5 md:grid-cols-2">
          {[
            ["许可说明", profile.license],
            ["商业使用", profile.commercialUse],
            ["地域与跨境", profile.region],
            ["来源核对", `${profile.sourceName} · ${profile.sourceCheckedAt}`],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[20px] border border-white/8 bg-[#06101A]/70 p-5"
            >
              <dt className="flex items-center gap-2 text-xs text-slate-500">
                <FileKey2 className="h-4 w-4" aria-hidden="true" />
                {label}
              </dt>
              <dd className="mt-3 text-sm leading-7 text-slate-300">{value}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-6 space-y-2">
          {profile.compliance.map((entry) => (
            <li key={entry} className="text-sm leading-7 text-slate-400">
              • {entry}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <p className="text-xs text-[#14D1A0]">继续准备</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-100">
          相关工具、工作流与硬件
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[
            ...profile.tools,
            ...profile.workflows,
            ...(profile.hardware ?? []),
          ].map((link) => (
            <button
              type="button"
              key={link.route}
              onClick={() => onNavigate(link.route)}
              className="group min-h-[128px] rounded-[24px] border border-white/8 bg-[#06101A] p-5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              <span className="text-sm font-medium text-slate-100">
                {link.name}
              </span>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {link.note}
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs text-[#14D1A0]">
                查看{link.name}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {relatedResources.length > 0 && (
        <section className="mt-10 rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8">
          <p className="text-xs text-slate-500">同类资源</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-100">
            继续比较，不替你作授权判断
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {relatedResources.map((candidate) => (
              <button
                type="button"
                key={candidate.route}
                onClick={() => onNavigate(candidate.route)}
                className="rounded-[22px] border border-white/8 p-5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
              >
                <span className="text-sm font-medium text-slate-100">
                  {candidate.sourceName}
                </span>
                <p className="mt-2 text-xs leading-6 text-slate-500">
                  {candidate.category} · {candidate.domain} ·{" "}
                  {candidate.authorization}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
