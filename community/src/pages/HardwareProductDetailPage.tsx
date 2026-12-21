import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  Heart,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { hardwareCatalogForRoute } from "../data/hardwareCatalogApi";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = {
  config: V2PageConfig;
  onBack: () => void;
  onNavigate: (path: string) => void;
};

const brandRouteFor = (route: string) => {
  if (route.includes("unitree")) return "/hardware/vendors/unitree";
  if (route.includes("jetson")) return "/hardware/vendors/nvidia";
  if (route.includes("realsense")) return "/hardware/vendors/realsense";
  return "/hardware/vendors/open-robotics";
};

const productCoverFor = (route: string, fallback: string) => {
  if (route.includes("unitree") || route.includes("jetbot"))
    return "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&h=760&fit=crop";
  if (route.includes("jetson"))
    return "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&h=760&fit=crop";
  if (route.includes("realsense"))
    return "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&h=760&fit=crop";
  if (route.includes("lab-solution"))
    return "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1200&h=760&fit=crop";
  if (route.includes("smart-glasses"))
    return "https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=1200&h=760&fit=crop";
  return fallback;
};

const relatedContentFor = (route: string) => {
  if (route.includes("jetson"))
    return {
      review: "/hardware/reviews/edge-ai",
      reviewLabel: "查看边缘 AI 开发板选型",
      tutorial: "/hardware/tutorials/jetson-start",
      tutorialLabel: "查看 Jetson 环境入门",
    };
  if (route.includes("realsense"))
    return {
      review: "/hardware/reviews/depth-camera",
      reviewLabel: "查看深度相机使用判断",
      tutorial: "/hardware/tutorials/realsense-start",
      tutorialLabel: "查看深度数据入门",
    };
  if (route.includes("jetbot"))
    return {
      review: "/hardware/reviews/edge-ai",
      reviewLabel: "查看边缘 AI 选型判断",
      tutorial: "/hardware/tutorials/robot-simulation",
      tutorialLabel: "查看机器人仿真入门",
    };
  return {
    review: "/hardware/reviews/g1-campus",
    reviewLabel: "查看高校实验室选型判断",
    tutorial: "/hardware/tutorials/ros2-setup",
    tutorialLabel: "查看 ROS 2 环境准备",
  };
};

export default function HardwareProductDetailPage({
  config,
  onBack,
  onNavigate,
}: Props) {
  const product = config.item!;
  const hardware = hardwareCatalogForRoute(config.route);
  const variant = config.route.includes("lab-solution")
    ? "solution"
    : config.route.includes("realsense") || config.route.includes("jetbot") || config.route.includes("smart-glasses")
      ? "compact"
      : "standard";
  const [externalConfirm, setExternalConfirm] = useState(false);
  const [externalNotice, setExternalNotice] = useState("");
  const openConsultation = () => {
    window.sessionStorage.setItem(
      "argiai-v8-hardware-consult-return",
      config.route,
    );
    onNavigate("/hardware/consultation");
  };
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const related = relatedContentFor(config.route);

  const confirmExternal = () => {
    setExternalConfirm(false);
    setExternalNotice(
      `已记录一次公开来源查看请求。本地候选不打开站外页面；正式接入后会先确认再前往 ${hardware?.sourceName ?? product.provider}。`,
    );
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-16">
      <button
        onClick={onBack}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回产品与方案
      </button>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="grid gap-8 border-b border-white/8 bg-[radial-gradient(circle_at_85%_10%,rgba(43,89,195,.25),transparent_34%),linear-gradient(145deg,#07111d,#02060a)] p-6 md:p-10 lg:grid-cols-[minmax(0,1fr)_460px] lg:items-end">
          <div>
            <div className="flex flex-wrap gap-2">
              {[
                hardware?.categoryLabel,
                hardware?.productType,
                ...(hardware?.userTypes ?? []),
                ...(hardware?.scenarios ?? []),
              ].filter((tag): tag is string => Boolean(tag)).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[#14D1A0]/22 bg-[#14D1A0]/8 px-3 py-1.5 text-xs text-[#14D1A0]"
                >
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="mt-5 text-3xl font-semibold leading-tight text-white md:text-5xl">
              {hardware?.name ?? product.title}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
              {hardware?.positioning ?? product.summary}
            </p>
            <p className="mt-5 text-sm text-slate-500">
              厂商/来源：{hardware?.vendorName ?? product.provider} · {hardware?.sourceName ?? product.source} · {hardware?.updatedAtLabel ?? `更新于 ${product.updatedAt}`}
            </p>
            <p className="mt-3 inline-flex rounded-full border border-[#F6C177]/25 bg-[#F6C177]/8 px-3 py-1.5 text-xs text-[#F6C177]">
              {hardware?.dataNature ?? "LOCAL_SYNTHETIC"} · 展示不等于合作、在售、报价或交易
            </p>
          </div>
          <img width={1200} height={800}
            src={productCoverFor(config.route, product.cover)}
            alt={`${product.title}产品展示图`}
            className="aspect-[4/3] w-full rounded-[26px] border border-white/10 object-cover shadow-2xl shadow-black/35"
          />
        </header>

        {variant === "compact" ? (
          <div className="grid gap-7 p-6 md:p-10 lg:grid-cols-[minmax(0,1fr)_330px]">
            <section>
              <p className="text-xs font-medium text-[#14D1A0]">快速了解</p>
              <h2 className="mt-3 text-2xl font-semibold text-white">
                {hardware?.categoryLabel ?? "硬件产品"} · 适合哪些使用场景
              </h2>
              <p className="mt-4 text-sm leading-7 text-slate-400">
                {hardware?.summary ?? "先判断对象、场景、来源和参数，再决定是否继续比较。"}
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  ["产品类型", hardware?.productType ?? "待核验"],
                  ["适合人群", hardware?.userTypes.join(" / ") ?? "待核验"],
                  ["应用场景", hardware?.scenarios.join(" / ") ?? "待核验"],
                  ["来源时点", hardware ? `${hardware.sourceName} · ${hardware.materialAsOf}` : "待核验"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/8 bg-white/3 p-4 text-sm text-slate-300"
                  >
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-2 leading-6">{value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {(hardware?.parameters ?? []).map((parameter) => (
                  <div key={parameter.name} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <p className="text-xs text-slate-500">{parameter.name}</p>
                    <p className={parameter.missing ? "mt-2 text-sm text-[#F6C177]" : "mt-2 text-sm text-slate-200"}>
                      {parameter.displayValue}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <aside className="rounded-3xl border border-white/8 bg-white/3 p-5">
              <h2 className="text-lg font-semibold text-white">来源与边界</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                {hardware?.cooperationLabel ?? "未核验合作"} · {hardware?.availabilityLabel ?? "不可直接交易"}。{hardware?.commercialNote ?? "当前只展示资料，不提供交易。"}
              </p>
              <button
                onClick={openConsultation}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#010409]"
              >
                发起咨询
                <ArrowRight size={15} />
              </button>
              <button
                onClick={() => setExternalConfirm(true)}
                className="mt-3 h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300"
              >
                前往公开来源
              </button>
              <button onClick={() => onNavigate("/hardware/compare")} className="mt-3 h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300">加入对比</button>
              {externalConfirm && (
                <div className="mt-4 rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/8 p-4">
                  <p className="text-xs leading-6 text-[#F6C177]">将查看 {hardware?.sourceName ?? product.provider} 的公开来源。离开 Argi 后，请以来源页面显示的版本和状态为准。</p>
                  <div className="mt-3 flex gap-2"><button onClick={confirmExternal} className="flex-1 rounded-xl bg-[#14D1A0] px-3 py-2 text-xs font-medium text-[#010409]">确认前往</button><button onClick={() => setExternalConfirm(false)} className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300">取消</button></div>
                </div>
              )}
              {externalNotice && <p role="status" className="mt-3 rounded-xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-3 text-xs leading-5 text-[#F6C177]">{externalNotice}</p>}
            </aside>
          </div>
        ) : variant === "solution" ? (
          <div className="grid gap-8 p-6 md:p-10 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-10">
              <section>
                <h2 className="text-2xl font-semibold text-white">
                  方案整体说明
                </h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  {hardware?.positioning ?? "面向高校或企业实验室，把算力、机器人、感知设备、开发环境、课程和安全运维组织成一套可比较的建设方案。"}
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {[
                    ["产品类型", hardware?.productType],
                    ["适合人群", hardware?.userTypes.join(" / ")],
                    ["应用场景", hardware?.scenarios.join(" / ")],
                    ["资料来源", hardware ? `${hardware.sourceName} · ${hardware.materialAsOf}` : undefined],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-200">{value ?? "待核验"}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <h2 className="text-2xl font-semibold text-white">组件清单</h2>
                <div className="mt-5 overflow-x-auto rounded-2xl border border-white/8">
                  <table className="min-w-[620px] w-full text-left text-sm">
                    <thead className="border-b border-white/8 text-slate-500">
                      <tr>
                        <th className="p-4">组成</th>
                        <th className="p-4">数量</th>
                        <th className="p-4">供应方</th>
                        <th className="p-4">用途</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        [
                          "边缘 AI 开发平台",
                          "6套",
                          "NVIDIA 生态",
                          "视觉与推理",
                        ],
                        [
                          "机器人与传感套件",
                          "3组",
                          "公开厂商资料",
                          "控制与感知",
                        ],
                        [
                          "教学与实验环境",
                          "1套",
                          "方案服务方",
                          "课程、权限与安全",
                        ],
                      ].map((row) => (
                        <tr
                          key={row[0]}
                          className="border-b border-white/7 last:border-0"
                        >
                          {row.map((cell) => (
                            <td key={cell} className="p-4 text-slate-300">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section>
                <h2 className="text-2xl font-semibold text-white">方案参数与待核验项</h2>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {(hardware?.parameters ?? []).map((parameter) => (
                    <div key={parameter.name} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                      <p className="text-xs text-slate-500">{parameter.name}</p>
                      <p className={parameter.missing ? "mt-2 text-sm text-[#F6C177]" : "mt-2 text-sm text-slate-200"}>
                        {parameter.displayValue}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  {hardware?.commercialNote ?? "方案只能形成咨询需求，不代表报价、合同或履约。"}
                </p>
              </section>
            </div>
            <aside className="rounded-3xl border border-white/8 bg-white/3 p-5">
              <h2 className="text-lg font-semibold text-white">比较与咨询</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                先比较组件、数量、来源、服务与实施边界，再提交具体需求；当前不生成报价、合同或交付结果。
              </p>
              <button
                onClick={() => onNavigate("/hardware/consultation")}
                className="mt-5 h-12 w-full rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#010409]"
              >
                发起方案咨询
              </button>
              <button
                onClick={() => onNavigate("/hardware/compare")}
                className="mt-3 h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300"
              >
                加入方案对比
              </button>
            </aside>
          </div>
        ) : (
          <div className="grid gap-8 p-6 md:p-10 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-10">
              <section>
                <h2 className="text-2xl font-semibold text-white">产品亮点</h2>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {[
                    ...(hardware?.suitableFor ?? product.facts ?? []),
                    hardware?.commercialNote ?? "资料、评测与二开资源在同一页连续查看",
                    "参数变化以公开来源当前资料为准",
                  ]
                    .slice(0, 4)
                    .map((item) => (
                      <div
                        key={item}
                        className="flex gap-3 rounded-2xl border border-white/8 bg-white/3 p-4 text-sm leading-6 text-slate-300"
                      >
                        <CheckCircle2
                          size={16}
                          className="mt-1 shrink-0 text-[#14D1A0]"
                        />
                        {item}
                      </div>
                    ))}
                </div>
              </section>
              <section>
                <h2 className="text-2xl font-semibold text-white">适合谁与应用场景</h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  先按当前收录的产品类型、适用对象和场景标签判断是否值得继续比较；具体部署仍需结合型号、环境和使用要求确认。
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {[
                    hardware?.categoryLabel,
                    hardware?.productType,
                    ...(hardware?.userTypes ?? []),
                    ...(hardware?.scenarios ?? []),
                  ].filter((tag): tag is string => Boolean(tag)).map((tag) => (
                    <span key={tag} className="rounded-full border border-[#14D1A0]/20 bg-[#14D1A0]/7 px-3 py-2 text-xs text-[#7BE8C7]">
                      {tag}
                    </span>
                  ))}
                </div>
              </section>
              <section id="details">
                <h2 className="text-2xl font-semibold text-white">
                  详细介绍与关键参数
                </h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  从定位、型号、参数模板和使用边界开始，缺失参数按“待核验”显示，不补造数据。
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {[
                    { name: "型号与产品类别", displayValue: `${hardware?.model ?? product.title} · ${hardware?.categoryLabel ?? "待核验"}`, missing: false },
                    ...(hardware?.parameters ?? []),
                    { name: "版本、来源与更新时间", displayValue: hardware ? `${hardware.sourceName} · ${hardware.materialAsOf}` : "待核验", missing: !hardware },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="rounded-2xl border border-white/8 bg-white/[0.035] p-4 text-sm text-slate-300"
                    >
                      <p className="text-xs text-slate-500">{item.name}</p>
                      <p className={item.missing ? "mt-2 text-[#F6C177]" : "mt-2 text-slate-200"}>{item.displayValue}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section id="reviews">
                <h2 className="text-2xl font-semibold text-white">
                  测评与使用判断
                </h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  区分厂商资料、公开测评和平台实测；结论同时说明环境、版本和限制。
                </p>
                <button
                  onClick={() => onNavigate(related.review)}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm text-[#14D1A0]"
                >
                  {related.reviewLabel}
                  <ArrowRight size={14} />
                </button>
              </section>
              <section id="development">
                <h2 className="text-2xl font-semibold text-white">
                  二开指南与开发资源
                </h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  先看平台、SDK 版本、难度与前置条件，再进入对应教程。
                </p>
                <button
                  onClick={() => onNavigate(related.tutorial)}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm text-[#14D1A0]"
                >
                  {related.tutorialLabel}
                  <ArrowRight size={14} />
                </button>
              </section>
              <section id="downloads">
                <h2 className="text-2xl font-semibold text-white">
                  参数与资料下载
                </h2>
                <p className="mt-4 text-sm leading-7 text-slate-400">
                  参数资料必须显示版本、来源和更新时间；当前只提供来源说明，不提供真实资料下载。
                </p>
                <button
                  disabled
                  className="mt-5 inline-flex items-center gap-2 rounded-xl border border-white/8 px-4 py-2.5 text-sm text-slate-500"
                >
                  <Download size={14} />
                  参数文件待接入
                </button>
                <button
                  onClick={() => setExternalConfirm(true)}
                  className="ml-3 mt-5 inline-flex items-center gap-2 rounded-xl border border-[#14D1A0]/20 px-4 py-2.5 text-sm text-[#14D1A0]"
                >
                  <ExternalLink size={14} />
                  查看公开来源说明
                </button>
              </section>
              <section id="vendor-source">
                <h2 className="text-2xl font-semibold text-white">厂商与资料来源</h2>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <dt className="text-xs text-slate-500">厂商/资料主体</dt>
                    <dd className="mt-2 text-sm text-slate-200">{hardware?.vendorName ?? product.provider}</dd>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <dt className="text-xs text-slate-500">资料来源与更新时间</dt>
                    <dd className="mt-2 text-sm leading-6 text-slate-200">{hardware?.sourceName ?? product.source} · {hardware?.materialAsOf ?? product.updatedAt}</dd>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <dt className="text-xs text-slate-500">合作核验</dt>
                    <dd className="mt-2 text-sm leading-6 text-slate-200">{hardware?.cooperationLabel ?? "未核验合作"}</dd>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <dt className="text-xs text-slate-500">交易状态</dt>
                    <dd className="mt-2 text-sm leading-6 text-slate-200">{hardware?.availabilityLabel ?? "不可直接交易"}</dd>
                  </div>
                </dl>
                <button
                  onClick={() => onNavigate(brandRouteFor(config.route))}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm text-[#91B7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#91B7FF]"
                >
                  查看厂商资料页
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </section>
            </div>
            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
                <h2 className="text-lg font-semibold text-white">下一步</h2>
                <button
                  onClick={openConsultation}
                  className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#010409]"
                >
                  发起咨询
                  <ArrowRight size={15} />
                </button>
                <button onClick={() => setExternalConfirm(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300">前往公开来源<ExternalLink size={14}/></button>
                <button
                  onClick={() => onNavigate(brandRouteFor(config.route))}
                  className="mt-3 h-11 w-full rounded-2xl border border-[#2B59C3]/35 bg-[#2B59C3]/12 text-sm text-[#91B7FF]"
                >
                  查看品牌资料页
                </button>
                <button
                  onClick={() => onNavigate(related.tutorial)}
                  className="mt-3 h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300"
                >
                  {related.tutorialLabel}
                </button>
                {externalConfirm && (
                  <div className="mt-4 rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/8 p-4">
                    <p className="text-xs leading-6 text-[#F6C177]">
                      将前往 {product.provider} 官网查看当前产品资料。离开 Argi
                      后，请以厂商页面显示的版本与状态为准。
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={confirmExternal}
                        className="flex-1 rounded-xl bg-[#14D1A0] px-3 py-2 text-xs font-medium text-[#010409]"
                      >
                        确认前往
                      </button>
                      <button
                        onClick={() => setExternalConfirm(false)}
                        className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
                {externalNotice && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-3 text-xs leading-5 text-[#F6C177]"
                  >
                    {externalNotice}
                  </p>
                )}
              </section>
              <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    aria-pressed={saved}
                    onClick={() => setSaved((v) => !v)}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/9 text-xs text-slate-300"
                  >
                    <Bookmark size={14} />
                    {saved ? "已收藏" : "收藏"}
                  </button>
                  <button
                    aria-pressed={liked}
                    onClick={() => setLiked((v) => !v)}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/9 text-xs text-slate-300"
                  >
                    <Heart size={14} />
                    {liked ? "已点赞" : "点赞"}
                  </button>
                </div>
                <button
                  onClick={() => onNavigate("/hardware/compare")}
                  className="mt-3 h-10 w-full rounded-xl border border-white/9 text-xs text-slate-300"
                >
                  加入对比清单
                </button>
              </section>
              <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
                <div className="flex items-center gap-2">
                  <MessageSquareText size={15} className="text-[#14D1A0]" />
                  <h2 className="text-sm font-semibold text-white">
                    给产品与品牌负责人留言
                  </h2>
                </div>
                <p className="mt-3 text-xs leading-6 text-slate-400">
                  留言不公开，只向对应负责人提交；当前发送入口尚未接入。
                </p>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  aria-label="给产品与品牌负责人留言"
                  className="mt-4 min-h-24 w-full resize-none rounded-xl border border-white/9 bg-white/4 p-3 text-sm text-slate-200 outline-none"
                  placeholder="写下你的问题或使用场景"
                />
                <button
                  disabled={!message.trim()}
                  className="mt-3 h-10 w-full rounded-xl border border-white/9 text-xs text-slate-400 disabled:opacity-40"
                >
                  留言入口待接入
                </button>
              </section>
              <p className="flex gap-2 text-[10px] leading-5 text-slate-500">
                <ShieldCheck size={13} className="mt-0.5 shrink-0" />
                受控与非受控外链使用不同视觉，所有外链均先说明目标与原因。
              </p>
            </aside>
          </div>
        )}
      </article>
    </div>
  );
}
