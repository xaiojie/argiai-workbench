import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";

type Navigate = (path: string) => void;
type PageProps = { config: V2PageConfig; onNavigate: Navigate };

type BootcampProfile = {
  statusLabel: string;
  direction: string;
  difficulty: string;
  format: string;
  timeGroup: string;
  duration: string;
  start: string;
  location: string;
  feeGroup: string;
  fee: string;
  capacity: string;
  audience: string;
  prerequisite: string;
  outcomes: string[];
  stages: { title: string; duration: string; detail: string }[];
  organizer: { name: string; route?: string; description: string };
  mentor: { name: string; route: string; description: string };
  base?: { name: string; route: string; city: string; description: string };
  coLearning?: { name: string; route: string; description: string };
  participation: string;
};

const BOOTCAMP_PROFILES: Record<string, BootcampProfile> = {
  "/learning/bootcamps/paddle-dl": {
    statusLabel: "营期信息待公布",
    direction: "具身智能",
    difficulty: "入门",
    format: "线上与线下结合",
    timeGroup: "7天以内",
    duration: "7天",
    start: "开营时间待主办方公布",
    location: "线上学习 · 深圳南山可选实践",
    feeGroup: "公开资源",
    fee: "公开资料学习；线下安排与费用待公布",
    capacity: "名额以营期通知为准",
    audience:
      "希望通过公开资料和仿真环境认识具身智能的高校学生、开发者与机器人爱好者",
    prerequisite:
      "可使用常见电脑工具；参与实体设备实践时须遵守场地和设备安全要求",
    outcomes: [
      "看懂机器人本体、感知、控制与任务之间的基本关系",
      "完成一次可回看的仿真任务记录",
      "整理一份后续学习或线下实践清单",
    ],
    stages: [
      {
        title: "认识系统",
        duration: "第1—2天",
        detail: "从本体、传感器、计算单元和执行机构建立整体认识。",
      },
      {
        title: "准备仿真",
        duration: "第3—4天",
        detail: "根据公开资料配置仿真环境，确认版本、输入和安全边界。",
      },
      {
        title: "完成小任务",
        duration: "第5—6天",
        detail: "选择一个移动、识别或控制任务，记录过程、问题和结果。",
      },
      {
        title: "展示与复盘",
        duration: "第7天",
        detail: "整理任务说明和演示材料，自愿参与交流并决定是否保留个人记录。",
      },
    ],
    organizer: {
      name: "高校机器人联合社",
      route: "/learning/institutions/datawhale",
      description: "连接高校教师、实验室和学生项目，组织公开学习与实践交流。",
    },
    mentor: {
      name: "孙一",
      route: "/learning/instructors/qiuxipeng",
      description: "关注具身智能、机器人教育和校园项目实践。",
    },
    base: {
      name: "南山机器人实践基地",
      route: "/learning/training-bases/nanshan-robotics",
      city: "深圳南山",
      description: "提供场地、设备说明与线下安全指导；具体开放以营期通知为准。",
    },
    coLearning: {
      name: "具身智能7日实践共学",
      route: "/learning/co-learning/embodied-7d",
      description: "围绕同一营期交流公开资料、仿真实践和阶段问题。",
    },
    participation:
      "当前营期尚未开放报名或咨询。开放后，这里会显示主办方、名额、费用、所需资料和提交结果。",
  },
  "/learning/bootcamps/v1-1": {
    statusLabel: "营期信息待公布",
    direction: "内容创作",
    difficulty: "初级",
    format: "线上",
    timeGroup: "2—4周",
    duration: "4周",
    start: "营期时间待主办方公布",
    location: "线上",
    feeGroup: "费用待确认",
    fee: "费用待主办方公布",
    capacity: "名额待公布",
    audience: "希望围绕一个主题持续完成作品的创作者与自媒体从业者",
    prerequisite: "准备一个创作主题和可使用的素材；公开作品由参与者自行决定",
    outcomes: [
      "建立一条内容创作工作流",
      "完成阶段作品与复盘",
      "整理可继续使用的素材和方法",
    ],
    stages: [
      {
        title: "选题与素材",
        duration: "第1周",
        detail: "确定受众、主题和可使用素材。",
      },
      {
        title: "工作流练习",
        duration: "第2周",
        detail: "完成文字、图像或视频环节的组合练习。",
      },
      {
        title: "作品完善",
        duration: "第3周",
        detail: "根据反馈调整作品结构和表达。",
      },
      {
        title: "展示与复盘",
        duration: "第4周",
        detail: "整理作品说明并自愿选择展示范围。",
      },
    ],
    organizer: {
      name: "AI影像共创学社",
      route: "/learning/institutions/xinpianchang",
      description: "围绕剧本、角色、影像制作和作品复盘组织学习。",
    },
    mentor: {
      name: "周言",
      route: "/learning/instructors/andrew-ng",
      description: "聚焦AI影像叙事、剧本结构与角色创作。",
    },
    participation:
      "该营期报名方式尚未公布；查看本页不会创建报名、支付或学习记录。",
  },
  "/learning/bootcamps/v1-2": {
    statusLabel: "营期信息待公布",
    direction: "具身智能",
    difficulty: "初级",
    format: "线下",
    timeGroup: "7天以内",
    duration: "3天",
    start: "营期时间待主办方公布",
    location: "深圳南山",
    feeGroup: "费用待确认",
    fee: "费用待主办方公布",
    capacity: "受场地与设备数量限制",
    audience: "希望接触机器人组装、模型部署与任务演示的学生、创客和工程师",
    prerequisite: "到场前确认设备、工具和安全要求",
    outcomes: [
      "认识机器人主要部件",
      "完成一次模型或控制练习",
      "形成一份现场实践记录",
    ],
    stages: [
      {
        title: "设备与安全",
        duration: "第1天",
        detail: "认识设备、工具、操作范围和停止条件。",
      },
      {
        title: "模型与控制",
        duration: "第2天",
        detail: "完成一次模型部署或基础控制练习。",
      },
      {
        title: "任务展示",
        duration: "第3天",
        detail: "完成小型任务并记录设备、条件和结果。",
      },
    ],
    organizer: {
      name: "高校机器人联合社",
      route: "/learning/institutions/datawhale",
      description: "组织机器人学习和校园实践交流。",
    },
    mentor: {
      name: "孙一",
      route: "/learning/instructors/qiuxipeng",
      description: "关注具身智能、机器人教育和校园项目实践。",
    },
    base: {
      name: "南山机器人实践基地",
      route: "/learning/training-bases/nanshan-robotics",
      city: "深圳南山",
      description: "提供本营期的场地和设备安全说明。",
    },
    participation:
      "该线下营期尚未开放报名；开放后会显示到场条件、名额、费用和提交结果。",
  },
  "/learning/bootcamps/v1-3": {
    statusLabel: "合作方式待公布",
    direction: "Agent",
    difficulty: "中级",
    format: "企业定制",
    timeGroup: "7天以内",
    duration: "2天",
    start: "按合作安排",
    location: "可定制",
    feeGroup: "合作咨询",
    fee: "按团队规模和交付范围确认",
    capacity: "面向企业团队",
    audience: "希望围绕真实业务问题完成Agent方案与小型原型的企业团队",
    prerequisite: "准备一个业务问题、可使用资料和参与人员",
    outcomes: [
      "完成业务问题和边界说明",
      "形成Agent工作与工具关系图",
      "制作一个可演示的小型原型",
    ],
    stages: [
      {
        title: "问题与资料",
        duration: "第1天上午",
        detail: "明确业务问题、资料、权限和完成标准。",
      },
      {
        title: "Agent设计",
        duration: "第1天下午",
        detail: "拆解理解、工具、人工确认和结果回执。",
      },
      {
        title: "原型与复盘",
        duration: "第2天",
        detail: "完成小型原型并记录结果、限制和下一步。",
      },
    ],
    organizer: {
      name: "企业实训合作团队",
      description: "根据团队目标和可用资料共同确定训练内容。",
    },
    mentor: {
      name: "林夏",
      route: "/learning/instructors/limu",
      description: "关注真实场景、产品验证和团队协作。",
    },
    participation:
      "企业定制咨询尚未开放；查看本页不会创建咨询、合同或付款记录。",
  },
};

const fallbackProfile = (item: V2CatalogItem): BootcampProfile => ({
  statusLabel: item.statusLabel,
  direction: item.tags[1] ?? item.tags[0] ?? "实践",
  difficulty: "以营期说明为准",
  format: item.tags[0] ?? "待公布",
  timeGroup: "时间待确认",
  duration: item.tags[0] ?? "待公布",
  start: "开营时间待公布",
  location: item.tags[1] ?? "地点待公布",
  feeGroup: "费用待确认",
  fee: "费用待主办方公布",
  capacity: "名额待公布",
  audience: item.facts?.[1] ?? "希望围绕该主题进行持续实践的人",
  prerequisite: "请在参与前查看主办方对工具、资料和场地的要求",
  outcomes: item.facts?.length
    ? item.facts
    : ["完成一次主题实践", "整理过程和结果", "形成可继续学习的下一步"],
  stages: [
    {
      title: "准备",
      duration: "开始前",
      detail: "确认目标、资料、工具和参与要求。",
    },
    {
      title: "实践",
      duration: "营期内",
      detail: "按营期安排完成练习并记录问题。",
    },
    { title: "复盘", duration: "结束前", detail: "整理结果、反馈和后续计划。" },
  ],
  organizer: {
    name: item.provider,
    description: "营期安排由页面所示提供方维护。",
  },
  mentor: {
    name: "导师信息待公布",
    route: "/learning/instructors",
    description: "导师信息公布后将关联准确主页。",
  },
  participation:
    "当前营期尚未绑定真实报名或咨询入口；查看本页不会产生参与记录。",
});

const profileFor = (item: V2CatalogItem) =>
  BOOTCAMP_PROFILES[item.route] ?? fallbackProfile(item);

const FilterRow = ({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: string[];
  value: string;
  onChange: (value: string) => void;
}) => (
  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
    <span className="w-14 shrink-0 text-xs text-slate-500">{label}</span>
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

export function LearningBootcampListPage({ config, onNavigate }: PageProps) {
  const [direction, setDirection] = useState("全部");
  const [difficulty, setDifficulty] = useState("全部");
  const [format, setFormat] = useState("全部");
  const [time, setTime] = useState("全部");
  const [fee, setFee] = useState("全部");
  const items = config.items ?? [];
  const visible = useMemo(
    () =>
      items.filter((entry) => {
        const profile = profileFor(entry);
        return (
          (direction === "全部" || profile.direction === direction) &&
          (difficulty === "全部" || profile.difficulty === difficulty) &&
          (format === "全部" || profile.format.includes(format)) &&
          (time === "全部" || profile.timeGroup === time) &&
          (fee === "全部" || profile.feeGroup === fee)
        );
      }),
    [difficulty, direction, fee, format, items, time],
  );

  return (
    <div className="mx-auto max-w-7xl pb-20">
      <header className="mb-8 border-b border-white/8 pb-8">
        <p className="text-xs text-[#14D1A0]">AI 学习</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100 md:text-5xl">
          训练营
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
          按明确营期进入持续学习与实践，先看目标、导师、阶段安排、地点和参与方式，再决定是否加入。
        </p>
      </header>
      <div className="mb-8 space-y-3 rounded-[24px] border border-white/8 bg-white/[0.025] p-4 md:p-5">
        <FilterRow
          label="方向"
          values={["全部", "具身智能", "内容创作", "Agent"]}
          value={direction}
          onChange={setDirection}
        />
        <FilterRow
          label="难度"
          values={["全部", "入门", "初级", "中级"]}
          value={difficulty}
          onChange={setDifficulty}
        />
        <FilterRow
          label="形式"
          values={["全部", "线上", "线下", "企业定制"]}
          value={format}
          onChange={setFormat}
        />
        <FilterRow
          label="时间"
          values={["全部", "7天以内", "2—4周"]}
          value={time}
          onChange={setTime}
        />
        <FilterRow
          label="费用"
          values={["全部", "公开资源", "费用待确认", "合作咨询"]}
          value={fee}
          onChange={setFee}
        />
      </div>
      {visible.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {visible.map((entry) => {
            const profile = profileFor(entry);
            return (
              <article
                key={entry.id}
                className="group overflow-hidden rounded-[28px] border border-white/8 bg-[#06101A]"
              >
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(entry.route)}
                  aria-label={`打开${entry.title}`}
                  className="relative block h-60 w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#14D1A0]"
                >
                  <img
                    src={entry.cover}
                    alt=""
                    width={900}
                    height={540}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-[#02070C] via-black/20 to-transparent" />
                  <span className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center gap-2 text-xs text-white/80">
                    <span>{profile.format}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.duration}</span>
                  </span>
                </button>
                <div className="p-6">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="text-[#14D1A0]">{profile.direction}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">{profile.difficulty}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">
                      {profile.statusLabel}
                    </span>
                  </div>
                  <h2 className="mt-3 text-2xl font-semibold leading-9 text-slate-100">
                    {entry.title}
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-slate-400">
                    {entry.summary}
                  </p>
                  <dl className="mt-5 grid gap-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-600">主办方</dt>
                      <dd className="mt-1 text-slate-300">
                        {profile.organizer.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">参与费用</dt>
                      <dd className="mt-1 text-slate-300">{profile.fee}</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    data-skip-product-interaction
                    onClick={() => onNavigate(entry.route)}
                    className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    查看训练营 <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[24px] border border-white/8 bg-white/[0.03] px-6 py-14 text-center text-sm text-slate-500">
          筛选结果下暂无训练营。
        </div>
      )}
    </div>
  );
}

export function LearningBootcampDetailPage({ config, onNavigate }: PageProps) {
  const camp = config.item!;
  const profile = profileFor(camp);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <div className="mx-auto max-w-[1380px] pb-20">
      <button
        type="button"
        data-skip-product-interaction
        onClick={() => onNavigate("/learning/bootcamps")}
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回训练营
      </button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,.92fr)]">
          <div className="flex min-w-0 flex-col justify-between p-7 md:p-11 lg:min-h-[560px]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#14D1A0]">AI 学习 · 训练营</span>
                <span aria-hidden="true" className="text-slate-700">
                  ·
                </span>
                <span className="text-slate-400">{profile.statusLabel}</span>
              </div>
              <h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">
                {camp.title}
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 md:text-lg">
                {camp.summary}
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                {[profile.direction, profile.difficulty, profile.format].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
            <dl className="mt-10 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                <dt className="text-xs text-slate-500">适合</dt>
                <dd className="mt-2 text-sm leading-6 text-slate-200">
                  {profile.audience}
                </dd>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                <dt className="text-xs text-slate-500">时间与地点</dt>
                <dd className="mt-2 text-sm leading-6 text-slate-200">
                  {profile.duration} · {profile.location}
                </dd>
              </div>
            </dl>
          </div>
          <div className="relative min-h-[360px] overflow-hidden bg-[#02070C] lg:min-h-[560px]">
            <img
              src={camp.cover}
              alt={`${camp.title}训练营封面`}
              width={1200}
              height={760}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#02070C] via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 rounded-[24px] border border-white/12 bg-black/60 p-5 backdrop-blur-md">
              <p className="text-xs text-slate-400">主办方</p>
              <p className="mt-2 text-lg font-semibold text-white">
                {profile.organizer.name}
              </p>
              <p className="mt-2 text-xs leading-6 text-slate-300">
                {profile.organizer.description}
              </p>
            </div>
          </div>
        </header>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 p-6 md:p-10 lg:p-12">
            <section
              aria-labelledby="camp-outcomes"
              className="border-b border-white/8 pb-12"
            >
              <p className="text-xs text-[#14D1A0]">实践结果</p>
              <h2
                id="camp-outcomes"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                完成这个营期可以带走什么
              </h2>
              <div className="mt-7 grid gap-4 md:grid-cols-3">
                {profile.outcomes.map((outcome) => (
                  <div
                    key={outcome}
                    className="rounded-[22px] border border-white/8 bg-white/[0.035] p-5"
                  >
                    <CheckCircle2
                      size={18}
                      aria-hidden="true"
                      className="text-[#14D1A0]"
                    />
                    <p className="mt-4 text-sm leading-7 text-slate-200">
                      {outcome}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section
              aria-labelledby="camp-stages"
              className="border-b border-white/8 py-12"
            >
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <CalendarDays size={19} aria-hidden="true" />
                <span className="text-xs">营期安排</span>
              </div>
              <h2
                id="camp-stages"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                按阶段完成实践
              </h2>
              <ol className="mt-7 space-y-3">
                {profile.stages.map((stage, index) => (
                  <li
                    key={stage.title}
                    className="grid gap-3 rounded-[22px] border border-white/8 bg-white/[0.028] p-5 sm:grid-cols-[44px_minmax(0,1fr)_auto]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/8 text-xs font-medium text-[#14D1A0]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-100">
                        {stage.title}
                      </h3>
                      <p className="mt-2 text-sm leading-7 text-slate-400">
                        {stage.detail}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 sm:pt-1">
                      {stage.duration}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <section
              aria-labelledby="camp-people"
              className="border-b border-white/8 py-12"
            >
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <GraduationCap size={19} aria-hidden="true" />
                <span className="text-xs">导师与主办方</span>
              </div>
              <h2
                id="camp-people"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                谁来组织这个营期
              </h2>
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(profile.mentor.route)}
                  className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                >
                  <span className="text-xs text-[#14D1A0]">导师</span>
                  <span className="mt-3 block text-xl font-semibold text-slate-100">
                    {profile.mentor.name}
                  </span>
                  <span className="mt-3 block text-sm leading-7 text-slate-400">
                    {profile.mentor.description}
                  </span>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">
                    查看导师 <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </button>
                {profile.organizer.route ? (
                  <button
                    type="button"
                    data-skip-product-interaction
                    onClick={() => onNavigate(profile.organizer.route!)}
                    className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                  >
                    <span className="text-xs text-[#14D1A0]">主办方</span>
                    <span className="mt-3 block text-xl font-semibold text-slate-100">
                      {profile.organizer.name}
                    </span>
                    <span className="mt-3 block text-sm leading-7 text-slate-400">
                      {profile.organizer.description}
                    </span>
                    <span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">
                      查看主办方 <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <div className="rounded-[24px] border border-white/8 bg-white/[0.028] p-6">
                    <span className="text-xs text-[#14D1A0]">主办方</span>
                    <h3 className="mt-3 text-xl font-semibold text-slate-100">
                      {profile.organizer.name}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-slate-400">
                      {profile.organizer.description}
                    </p>
                  </div>
                )}
              </div>
            </section>
            {profile.base && (
              <section
                aria-labelledby="camp-base"
                className="border-b border-white/8 py-12"
              >
                <div className="flex items-center gap-3 text-[#14D1A0]">
                  <Building2 size={19} aria-hidden="true" />
                  <span className="text-xs">实训基地</span>
                </div>
                <h2
                  id="camp-base"
                  className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
                >
                  线下实践在哪里进行
                </h2>
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(profile.base!.route)}
                  className="mt-7 block w-full rounded-[24px] border border-white/8 bg-white/[0.028] p-6 text-left hover:border-[#14D1A0]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                >
                  <span className="flex items-center gap-2 text-xs text-[#14D1A0]">
                    <MapPin size={14} aria-hidden="true" />
                    {profile.base.city}
                  </span>
                  <span className="mt-3 block text-xl font-semibold text-slate-100">
                    {profile.base.name}
                  </span>
                  <span className="mt-3 block text-sm leading-7 text-slate-400">
                    {profile.base.description}
                  </span>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm text-[#14D1A0]">
                    查看实训基地 <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </button>
              </section>
            )}
            {profile.coLearning && (
              <section aria-labelledby="camp-colearning" className="pt-12">
                <div className="flex items-center gap-3 text-[#14D1A0]">
                  <Users size={19} aria-hidden="true" />
                  <span className="text-xs">可选参与</span>
                </div>
                <h2
                  id="camp-colearning"
                  className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
                >
                  营期共学
                </h2>
                <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">
                  {profile.coLearning.description}
                </p>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-500">
                  加入、交流、任务和作品分享按该营期安排开放；个人学习记录默认仅本人可见。
                </p>
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(profile.coLearning!.route)}
                  className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#14D1A0]/30 px-4 text-sm font-medium text-[#14D1A0] hover:bg-[#14D1A0]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                >
                  查看营期共学 <ArrowRight size={14} aria-hidden="true" />
                </button>
              </section>
            )}
          </div>
          <aside className="border-t border-white/8 bg-[#040B12] p-6 lg:border-l lg:border-t-0 lg:p-7">
            <div className="lg:sticky lg:top-24">
              <p className="text-xs text-slate-500">当前营期</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">
                {profile.statusLabel}
              </h2>
              <dl className="mt-6 space-y-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">开营与时长</dt>
                  <dd className="mt-1 leading-6 text-slate-200">
                    {profile.start} · {profile.duration}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">地点与形式</dt>
                  <dd className="mt-1 leading-6 text-slate-200">
                    {profile.location} · {profile.format}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">费用</dt>
                  <dd className="mt-1 leading-6 text-slate-200">
                    {profile.fee}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">名额</dt>
                  <dd className="mt-1 leading-6 text-slate-200">
                    {profile.capacity}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => setNotice(profile.participation)}
                className="mt-7 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                查看报名方式
              </button>
              <button
                type="button"
                data-skip-product-interaction
                aria-pressed={saved}
                onClick={() => {
                  setSaved((value) => !value);
                  setNotice(
                    saved
                      ? "已取消收藏。"
                      : "已收藏训练营，可从个人中心继续查看。",
                  );
                }}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                <Bookmark
                  size={15}
                  fill={saved ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {saved ? "已收藏" : "收藏训练营"}
              </button>
              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#7DECCF]"
                >
                  {notice}
                </div>
              )}
              <div className="mt-7 border-t border-white/8 pt-6">
                <p className="text-xs leading-6 text-slate-500">
                  查看页面不会创建报名、咨询、支付或学习记录；实际参与结果以主办方通知为准。
                </p>
              </div>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate("/learning/bootcamps")}
                className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/8 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                返回训练营
              </button>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

export function LearningTrainingBaseDetailPage({
  config,
  onNavigate,
}: PageProps) {
  const base = config.item!;
  return (
    <div className="mx-auto max-w-[1180px] pb-20">
      <button
        type="button"
        data-skip-product-interaction
        onClick={() => onNavigate("/learning/bootcamps/paddle-dl")}
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回训练营
      </button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="p-7 md:p-11 lg:p-14">
            <p className="text-xs text-[#14D1A0]">AI 学习 · 实训基地</p>
            <h1 className="mt-5 text-pretty text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
              {base.title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300">
              {base.summary}
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              {base.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <div className="min-h-[340px] overflow-hidden">
            <img
              src={base.cover}
              alt={`${base.title}场地环境`}
              width={1200}
              height={760}
              className="h-full w-full object-cover"
            />
          </div>
        </header>
        <div className="grid gap-8 p-7 md:p-11 lg:grid-cols-[minmax(0,1fr)_320px] lg:p-14">
          <div>
            <section aria-labelledby="base-support">
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <Building2 size={19} aria-hidden="true" />
                <span className="text-xs">场地与设备</span>
              </div>
              <h2
                id="base-support"
                className="mt-3 text-3xl font-semibold text-slate-100"
              >
                可以提供什么支持
              </h2>
              <div className="mt-7 grid gap-4 sm:grid-cols-3">
                {[
                  "机器人实践场地与基础设备说明",
                  "到场前的工具、版本和安全提醒",
                  "按具体营期安排开放的现场支持",
                ].map((value) => (
                  <div
                    key={value}
                    className="rounded-[22px] border border-white/8 bg-white/[0.03] p-5"
                  >
                    <CheckCircle2
                      size={18}
                      aria-hidden="true"
                      className="text-[#14D1A0]"
                    />
                    <p className="mt-4 text-sm leading-7 text-slate-200">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section
              aria-labelledby="base-boundary"
              className="mt-12 border-t border-white/8 pt-12"
            >
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <ShieldCheck size={19} aria-hidden="true" />
                <span className="text-xs">到场说明</span>
              </div>
              <h2
                id="base-boundary"
                className="mt-3 text-3xl font-semibold text-slate-100"
              >
                先确认营期安排
              </h2>
              <p className="mt-6 max-w-3xl text-sm leading-8 text-slate-300">
                基地不单独接受本页预约。开放时间、设备、人数和到场要求跟随具体训练营通知；涉及实体设备时，应先完成现场安全说明。
              </p>
            </section>
          </div>
          <aside className="rounded-[26px] border border-white/8 bg-[#040B12] p-6">
            <p className="text-xs text-slate-500">关联训练营</p>
            <h2 className="mt-3 text-2xl font-semibold text-slate-100">
              具身智能7日入门实践
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              查看营期目标、阶段安排、导师和当前参与方式。
            </p>
            <button
              type="button"
              data-skip-product-interaction
              onClick={() => onNavigate("/learning/bootcamps/paddle-dl")}
              className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
            >
              查看关联训练营 <ArrowRight size={14} aria-hidden="true" />
            </button>
            <p className="mt-6 text-xs leading-6 text-slate-500">
              场地开放和参与结果以具体营期通知为准。
            </p>
          </aside>
        </div>
      </article>
    </div>
  );
}
