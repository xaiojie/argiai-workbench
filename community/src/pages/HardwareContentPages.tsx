import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Code2,
  Cpu,
  ExternalLink,
  Factory,
  Gauge,
  ShieldAlert,
  Star,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
};

type ReviewSpec = {
  product: { name: string; route: string; version: string };
  authorName: string;
  environment: string;
  conclusion: string;
  fit: string[];
  avoid: string[];
  dimensions: Array<{ label: string; value: string; note: string }>;
  method: string[];
  evidence: Array<{ label: string; sourceType: string; materialAsOf: string; status: string }>;
  verificationLabel: string;
};

const reviewSpecs: Record<string, ReviewSpec> = {
  "/hardware/reviews/g1-campus": {
    product: { name: "Unitree G1 产品导览", route: "/hardware/products/unitree-g1", version: "G1 · 产品资料版本 2026-08-20" },
    authorName: "Argi硬件编辑",
    environment: "公开产品资料、校园实验室使用条件和安全制度清单；尚未形成同环境实体测试。",
    conclusion: "适合已有场地、安全制度和持续技术支持的高校实验室；不适合作为无需维护、开箱即用的普通教学设备。",
    fit: ["具身智能研究与机器人控制课程", "能够安排专人维护与安全培训", "需要开放二次开发环境的实验室"],
    avoid: ["缺少安全隔离与操作规范", "只需要低成本基础编程教学", "无法承担持续维护与版本适配"],
    dimensions: [
      { label: "开发空间", value: "较强", note: "需按具体配置核对接口与开放范围" },
      { label: "部署门槛", value: "较高", note: "场地、供电、人员和安全条件缺一不可" },
      { label: "教学适配", value: "需设计", note: "设备能力需要转化为课程和实践任务" },
    ],
    method: ["核对官方公开配置与开发资料", "按高校场地、人员和课程目标拆解使用条件", "将购买成本之外的培训、维护和安全纳入判断"],
    evidence: [
      { label: "官方公开资料", sourceType: "官网/公开说明", materialAsOf: "2026-08-20", status: "待持续复核" },
      { label: "高校场地与安全清单", sourceType: "编辑整理", materialAsOf: "2026-08-21", status: "本地合成复核" },
    ],
    verificationLabel: "公开资料核对，不代表实体同环境实测",
  },
  "/hardware/reviews/edge-ai": {
    product: { name: "Jetson 开发平台导览", route: "/hardware/products/jetson", version: "Jetson 平台资料版本 2026-08-20" },
    authorName: "Argi硬件编辑",
    environment: "公开开发资料、端侧AI项目需求拆解和部署成本清单；未运行真实工作负载。",
    conclusion: "选择边缘 AI 平台应从模型规模、实时性、功耗和软件生态反推配置，不宜只比较峰值算力。",
    fit: ["机器人视觉与边缘推理", "需要 CUDA 生态和端侧部署", "已有明确模型与接口需求"],
    avoid: ["尚未确定模型和任务", "只看算力数字不看功耗与接口", "忽略系统镜像与依赖版本"],
    dimensions: [
      { label: "任务适配", value: "先验证", note: "同一模型在不同功耗和精度下表现不同" },
      { label: "生态成熟度", value: "较高", note: "仍需核对具体版本兼容关系" },
      { label: "总成本", value: "看方案", note: "散热、存储、相机和电源均属于部署成本" },
    ],
    method: ["先固定模型、输入和时延目标", "比较可用内存、功耗模式和接口", "用真实工作负载做小规模验证"],
    evidence: [
      { label: "公开开发资料", sourceType: "官网/开发者文档", materialAsOf: "2026-08-20", status: "待持续复核" },
      { label: "边缘AI选型清单", sourceType: "编辑整理", materialAsOf: "2026-08-21", status: "本地合成复核" },
    ],
    verificationLabel: "资料样例，不代表真实性能测试",
  },
  "/hardware/reviews/depth-camera": {
    product: { name: "RealSense 深度相机导览", route: "/hardware/products/realsense", version: "RealSense 资料版本 2026-08-20" },
    authorName: "Argi硬件编辑",
    environment: "公开SDK资料、典型室内机器人感知场景和环境限制清单；未采集真实传感器数据。",
    conclusion: "深度相机是否合适取决于距离、光照、材质、运动速度和软件栈，不能仅凭标称量程判断。",
    fit: ["室内机器人感知与空间测量", "能够先做场景采样验证", "需要深度和彩色数据协同"],
    avoid: ["强光或反光环境未经验证", "接口带宽和算力预算不明确", "将实验结果直接等同生产稳定性"],
    dimensions: [
      { label: "环境适应", value: "场景相关", note: "光照、材质与距离会改变数据质量" },
      { label: "接入难度", value: "中等", note: "需核对系统、SDK、接口与帧率" },
      { label: "算法衔接", value: "需验证", note: "点云、定位或识别链路要分别测试" },
    ],
    method: ["记录目标距离和环境条件", "对比原始深度、点云与实际任务输出", "检查丢帧、温度和长时间运行表现"],
    evidence: [
      { label: "公开SDK资料", sourceType: "公开文档", materialAsOf: "2026-08-20", status: "待持续复核" },
      { label: "机器人感知限制清单", sourceType: "编辑整理", materialAsOf: "2026-08-21", status: "本地合成复核" },
    ],
    verificationLabel: "资料整理，不代表已完成场景采样",
  },
  "/hardware/reviews/lab-safety": {
    product: { name: "高校 AI 实践实验室方案", route: "/hardware/products/ai-lab-solution", version: "实验室方案资料版本 2026-08-20" },
    authorName: "Argi硬件编辑",
    environment: "公开实验室建设资料、机器人设备使用风险和高校运维制度清单；不代表现场验收。",
    conclusion: "实验室安全不是设备采购后的补充项，而是场地、权限、操作、维护和应急共同组成的使用前提。",
    fit: ["准备新建或升级机器人实验室", "需要形成开放教学制度", "多类设备由多人共用"],
    avoid: ["没有明确设备责任人", "缺少操作分级和停机机制", "维护、耗材与培训预算未纳入"],
    dimensions: [
      { label: "场地条件", value: "必须核对", note: "空间、电源、网络和隔离区域需要同时满足" },
      { label: "人员制度", value: "必须建立", note: "权限、培训、陪同和事故处理要可执行" },
      { label: "持续维护", value: "长期投入", note: "版本、巡检、备件和记录不能缺失" },
    ],
    method: ["按设备类型识别风险源", "把使用角色映射到权限和培训要求", "用检查单覆盖启用、运行、停机和异常"],
    evidence: [
      { label: "公开实验室建设资料", sourceType: "公开资料", materialAsOf: "2026-08-20", status: "待持续复核" },
      { label: "安全与运维检查单", sourceType: "编辑整理", materialAsOf: "2026-08-21", status: "本地合成复核" },
    ],
    verificationLabel: "资料核对，不代表现场安全验收",
  },
};

type TutorialSpec = {
  product: { name: string; route: string; version: string };
  level: string;
  duration: string;
  outcome: string;
  prerequisites: string[];
  steps: Array<{ title: string; detail: string; result: string }>;
  risks: string[];
  evidence: Array<{ label: string; sourceType: string; materialAsOf: string; status: string }>;
  verificationLabel: string;
  source: string;
};

const tutorialSpecs: Record<string, TutorialSpec> = {
  "/hardware/tutorials/ros2-setup": {
    product: { name: "Unitree G1 产品导览", route: "/hardware/products/unitree-g1", version: "G1 · 产品资料版本 2026-08-20" },
    level: "入门", duration: "约 60 分钟", outcome: "完成一个可复现的 ROS 2 工作区，并确认基础节点能够通信。",
    prerequisites: ["一台可恢复的 Linux 开发环境", "了解命令行和软件包安装", "先使用仿真或非生产设备验证"],
    steps: [
      { title: "确认系统与 ROS 2 版本", detail: "记录操作系统、架构和目标发行版，避免混装来源。", result: "得到一份明确的版本组合。" },
      { title: "建立独立工作区", detail: "创建工作区并安装最小依赖，不改动生产环境。", result: "工作区能够完成基础构建。" },
      { title: "验证节点通信", detail: "运行示例发布与订阅节点，观察消息是否稳定到达。", result: "终端能看到连续消息。" },
      { title: "再进入设备适配", detail: "阅读设备官方 SDK 与安全要求，再决定是否连接实体硬件。", result: "明确下一步所需接口和风险。" },
    ],
    risks: ["不运行真实硬件或SDK", "产品型号或教程版本变化时需要重新复核", "实体设备连接前必须确认安全要求"],
    evidence: [{ label: "ROS 2公开资料", sourceType: "公开文档", materialAsOf: "2026-08-20", status: "待核验/需复核" }],
    verificationLabel: "待核验/需复核",
    source: "ROS 2 与设备官方公开资料；具体版本链接尚待接入。",
  },
  "/hardware/tutorials/jetson-start": {
    product: { name: "Jetson 开发平台导览", route: "/hardware/products/jetson", version: "Jetson 平台资料版本 2026-08-20" },
    level: "入门", duration: "约 90 分钟", outcome: "完成开发环境检查，并运行一个端侧视觉推理示例。",
    prerequisites: ["已确认具体 Jetson 型号", "具备匹配电源、存储与散热", "准备测试图片或视频"],
    steps: [
      { title: "核对硬件与镜像", detail: "记录型号、存储和系统镜像版本。", result: "版本关系清楚。" },
      { title: "检查运行环境", detail: "确认驱动、CUDA 组件和可用内存。", result: "环境检查通过或得到缺失清单。" },
      { title: "运行视觉示例", detail: "使用小型模型验证输入、推理和输出。", result: "获得可复现的推理结果。" },
      { title: "记录性能边界", detail: "记录分辨率、帧率、功耗模式和温度。", result: "知道当前配置适合什么任务。" },
    ],
    risks: ["不运行真实模型或SDK", "软件版本变化会影响可复现性", "散热、电源和存储不足会改变结果"],
    evidence: [{ label: "公开开发资料", sourceType: "开发者文档", materialAsOf: "2026-08-20", status: "待核验/需复核" }],
    verificationLabel: "待核验/需复核",
    source: "NVIDIA 公开开发资料；型号与软件版本链接尚待接入。",
  },
  "/hardware/tutorials/realsense-start": {
    product: { name: "RealSense 深度相机导览", route: "/hardware/products/realsense", version: "RealSense 资料版本 2026-08-20" },
    level: "入门", duration: "约 45 分钟", outcome: "确认设备数据流，并完成深度图与点云的基础查看。",
    prerequisites: ["已确认相机型号和接口", "准备匹配系统与 SDK", "在安全、稳定的室内环境测试"],
    steps: [
      { title: "连接并识别设备", detail: "确认系统能够识别型号和固件。", result: "设备信息可见。" },
      { title: "打开深度数据流", detail: "使用官方查看工具观察深度与彩色画面。", result: "数据流稳定显示。" },
      { title: "检查环境影响", detail: "改变距离、角度和光照，记录无效区域。", result: "形成场景限制记录。" },
      { title: "导出一段样本", detail: "保存短时数据用于后续算法验证。", result: "得到可复用的测试样本。" },
    ],
    risks: ["不采集真实传感器数据", "型号、固件和SDK版本变化时需复核", "强光、反光和距离会影响结果"],
    evidence: [{ label: "公开SDK资料", sourceType: "公开文档", materialAsOf: "2026-08-20", status: "待核验/需复核" }],
    verificationLabel: "待核验/需复核",
    source: "RealSense 公开 SDK 资料；具体下载入口尚待接入。",
  },
  "/hardware/tutorials/robot-simulation": {
    product: { name: "JetBot 机器人学习套件", route: "/hardware/products/jetbot", version: "JetBot/开源仿真资料版本 2026-08-20" },
    level: "入门", duration: "约 75 分钟", outcome: "在不连接实体设备的情况下跑通模型、场景与基础控制流程。",
    prerequisites: ["可运行仿真的电脑环境", "了解基础坐标和控制概念", "预留环境回退方式"],
    steps: [
      { title: "选择模型与仿真环境", detail: "确认模型格式、版本和运行要求。", result: "模型能正确加载。" },
      { title: "建立测试场景", detail: "加入地面、障碍和目标点。", result: "场景可重复打开。" },
      { title: "运行基础控制", detail: "发送移动命令并观察轨迹。", result: "机器人按预期响应。" },
      { title: "记录实体迁移差异", detail: "列出传感器、延迟、安全和校准差异。", result: "明确上实体前的验证清单。" },
    ],
    risks: ["不连接实体设备", "仿真结果不能直接等同真实机器人表现", "开源许可和版本需要逐项核对"],
    evidence: [{ label: "开源机器人仿真资料", sourceType: "开源项目资料", materialAsOf: "2026-08-20", status: "待核验/需复核" }],
    verificationLabel: "待核验/需复核",
    source: "开源机器人仿真资料；使用前需核对许可和版本。",
  },
};

type VendorSpec = {
  role: string;
  intro: string;
  evidenceBoundary: string;
  partnership: { status: "已核验合作" | "未核验合作"; validUntil?: string; note: string };
  sourceEvidence: Array<{ label: string; sourceType: string; materialAsOf: string; status: string; note: string }>;
  products: Array<{ name: string; route: string; note: string; version: string }>;
  contentRefs: Array<{ label: string; route: string; note: string; version: string }>;
  externalTargets: Array<{ id: string; label: string; destination: string; url: string; reason: string; verification: "普通站外链接" | "经核验合作链接"; scope: string }>;
};

const vendorSpecs: Record<string, VendorSpec> = {
  "/hardware/vendors/unitree": {
    role: "具身智能与机器人产品提供方", intro: "这里汇总 Unitree 已公开的产品与开发资料，帮助用户先了解产品，再决定是否前往官方来源或提交选型需求。",
    evidenceBoundary: "平台只整理公开资料、来源时点和本地核验记录；不代表真实认证、代理、在售、报价或交易。",
    partnership: { status: "未核验合作", note: "当前按普通公开资料主体展示，未把样例厂商写成已合作或已认证。" },
    sourceEvidence: [
      { label: "官网公开资料", sourceType: "厂商官网", materialAsOf: "2026-08-20", status: "来源有效待持续复核", note: "用于确认厂商主体、产品页和开发资料入口。" },
      { label: "开发文档入口", sourceType: "公开支持资料", materialAsOf: "2026-08-20", status: "版本需复核", note: "用于判断二开资料是否仍适用于当前型号。" },
    ],
    products: [{ name: "Unitree G1 产品导览", route: "/hardware/products/unitree-g1", note: "人形机器人 · 教育、研究与二开", version: "产品资料版本 2026-08-20" }],
    contentRefs: [
      { label: "校园实验室选型测评", route: "/hardware/reviews/g1-campus", note: "公开资料核对，不代表实体同环境实测", version: "测评资料版本 7" },
      { label: "ROS 2 入门资料", route: "/hardware/tutorials/ros2-setup", note: "资料步骤待复核，不运行真实硬件", version: "教程资料版本 3" },
    ],
    externalTargets: [
      { id: "unitree-official", label: "厂商官网", destination: "Unitree 官网", url: "https://www.unitree.com", reason: "查看厂商公开资料", verification: "普通站外链接", scope: "平台只能确认已记录本地打开请求，不能确认外部页面结果。" },
      { id: "unitree-docs", label: "开发文档", destination: "Unitree 支持文档", url: "https://support.unitree.com", reason: "查看开发资料入口", verification: "普通站外链接", scope: "文档版本、可下载内容和适用型号需以外部页面为准。" },
    ],
  },
  "/hardware/vendors/nvidia": {
    role: "边缘 AI 与开发平台生态", intro: "这里整理 NVIDIA 面向机器人和边缘 AI 的公开平台资料，重点呈现型号选择、软件生态与开发入口。",
    evidenceBoundary: "页面只呈现公开开发资料和平台整理结论，不代表平台代理、认证、供货或商务合作。",
    partnership: { status: "未核验合作", note: "当前没有平台可证实的合作核验记录。" },
    sourceEvidence: [{ label: "开发者公开资料", sourceType: "开发者网站", materialAsOf: "2026-08-20", status: "来源有效待持续复核", note: "用于判断 Jetson 平台、软件栈和生态入口。" }],
    products: [{ name: "Jetson 开发平台导览", route: "/hardware/products/jetson", note: "边缘计算 · 机器人视觉与端侧推理", version: "产品资料版本 2026-08-20" }],
    contentRefs: [{ label: "边缘 AI 选型测评", route: "/hardware/reviews/edge-ai", note: "资料样例，不代表真实性能测试", version: "测评资料版本 4" }],
    externalTargets: [{ id: "nvidia-developer", label: "开发者网站", destination: "NVIDIA 开发者网站", url: "https://developer.nvidia.com/embedded-computing", reason: "查看平台与软件生态", verification: "普通站外链接", scope: "平台不确认外部账号、下载、使用或采购结果。" }],
  },
  "/hardware/vendors/realsense": {
    role: "深度视觉与智能感知生态", intro: "这里汇总 RealSense 深度相机与 SDK 的公开资料，帮助用户判断设备、环境和开发条件。",
    evidenceBoundary: "页面只整理公开产品与 SDK 资料，不代表平台代理、认证、供货或售后。",
    partnership: { status: "未核验合作", note: "当前没有平台可证实的合作核验记录。" },
    sourceEvidence: [{ label: "产品与 SDK 公开资料", sourceType: "公开网站", materialAsOf: "2026-08-20", status: "来源有效待持续复核", note: "用于判断型号、SDK 和环境限制。" }],
    products: [{ name: "RealSense 深度相机导览", route: "/hardware/products/realsense", note: "深度视觉 · 机器人感知与空间测量", version: "产品资料版本 2026-08-20" }],
    contentRefs: [{ label: "深度相机环境限制测评", route: "/hardware/reviews/depth-camera", note: "资料整理，不代表已完成场景采样", version: "测评资料版本 2" }],
    externalTargets: [{ id: "realsense-site", label: "公开资料", destination: "RealSense 资料页", url: "https://www.intelrealsense.com", reason: "查看型号与 SDK 资料", verification: "普通站外链接", scope: "平台不确认外部下载、支持或兼容结果。" }],
  },
  "/hardware/vendors/open-robotics": {
    role: "开源机器人开发生态", intro: "这里整理 ROS、仿真和教育套件等公开项目入口。它不是单一厂商，也不代表平台与这些项目存在合作关系。",
    evidenceBoundary: "页面只整理开源项目和公开资料入口，不代表平台维护、认证或承担外部项目服务。",
    partnership: { status: "未核验合作", note: "这是开源生态资料页，不作为单一合作厂商展示。" },
    sourceEvidence: [{ label: "开源项目资料", sourceType: "开源网站/文档", materialAsOf: "2026-08-20", status: "版本需复核", note: "用于判断教程、许可和版本边界。" }],
    products: [{ name: "JetBot 机器人学习套件", route: "/hardware/products/jetbot", note: "开源教育套件 · 视觉与移动控制", version: "产品资料版本 2026-08-20" }],
    contentRefs: [{ label: "机器人仿真入门资料", route: "/hardware/tutorials/robot-simulation", note: "仿真结果不能直接等同真实机器人表现", version: "教程资料版本 2" }],
    externalTargets: [{ id: "open-robotics-projects", label: "开源项目资料", destination: "开源项目页面", url: "https://www.ros.org", reason: "查看开源机器人资料", verification: "普通站外链接", scope: "平台不确认外部项目状态、下载、许可或运行结果。" }],
  },
};

const hardwareCoverFor = (route: string, fallback?: string) => {
  if (route.includes("unitree") || route.includes("g1-") || route.includes("robot-simulation") || route.includes("open-robotics"))
    return "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&h=760&fit=crop";
  if (route.includes("jetson") || route.includes("edge-ai") || route.includes("nvidia"))
    return "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&h=760&fit=crop";
  if (route.includes("realsense") || route.includes("depth-camera"))
    return "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&h=760&fit=crop";
  if (route.includes("lab-"))
    return "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1200&h=760&fit=crop";
  return fallback;
};

const Header = ({ config, onNavigate, back }: Props & { back: string }) => (
  <>
    <button onClick={() => onNavigate(back)} className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]">
      <ArrowLeft size={14} />返回
    </button>
    <header className="overflow-hidden rounded-[30px] border border-white/8 bg-[radial-gradient(circle_at_82%_8%,rgba(43,89,195,.28),transparent_35%),linear-gradient(145deg,#07111d,#02060a)]">
      <div className="grid gap-7 p-6 md:p-9 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-end">
        <div><p className="text-xs font-medium tracking-[.16em] text-[#14D1A0]">{config.item?.category}</p><h1 className="mt-4 text-3xl font-semibold leading-tight text-white md:text-5xl">{config.item?.title}</h1><p className="mt-5 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">{config.item?.summary}</p><p className="mt-5 text-xs text-slate-500">内容提供：{config.item?.provider} · 更新于 {config.item?.updatedAt}</p></div>
        <img width={1200} height={800} src={hardwareCoverFor(config.route, config.item?.cover)} alt="" className="aspect-[16/10] w-full rounded-[24px] border border-white/10 object-cover" />
      </div>
    </header>
  </>
);

export function HardwareReviewDetailPage({ config, onNavigate }: Props) {
  const spec = reviewSpecs[config.route] ?? reviewSpecs["/hardware/reviews/g1-campus"];
  return <div data-skip-product-interaction className="mx-auto max-w-7xl pb-16"><Header config={config} onNavigate={onNavigate} back="/hardware/reviews" />
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <main className="space-y-6">
        <section className="rounded-3xl border border-[#14D1A0]/18 bg-[#14D1A0]/[.055] p-6"><p className="text-xs text-[#14D1A0]">先看结论</p><h2 className="mt-3 text-2xl font-semibold text-white">这款产品适不适合你的场景</h2><p className="mt-4 text-sm leading-7 text-slate-300">{spec.conclusion}</p></section>
        <section className="rounded-3xl border border-white/8 bg-white/3 p-6"><h2 className="text-2xl font-semibold text-white">测评对象与复核状态</h2><div className="mt-5 grid gap-3 md:grid-cols-3">{[["作者/机构", spec.authorName], ["对象版本", spec.product.version], ["复核状态", spec.verificationLabel]].map(([label,value])=><div key={label} className="rounded-2xl border border-white/8 bg-black/15 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-sm leading-6 text-slate-200">{value}</p></div>)}</div><p className="mt-5 text-sm leading-7 text-slate-400">{spec.environment}</p></section>
        <section className="grid gap-4 md:grid-cols-2"><div className="rounded-3xl border border-white/8 bg-white/3 p-6"><h2 className="text-lg font-semibold text-white">更适合</h2><ul className="mt-4 space-y-3">{spec.fit.map(x=><li key={x} className="flex gap-3 text-sm leading-6 text-slate-300"><CheckCircle2 size={16} className="mt-1 shrink-0 text-[#14D1A0]" />{x}</li>)}</ul></div><div className="rounded-3xl border border-[#F6C177]/15 bg-[#F6C177]/[.035] p-6"><h2 className="text-lg font-semibold text-white">先不要急着选</h2><ul className="mt-4 space-y-3">{spec.avoid.map(x=><li key={x} className="flex gap-3 text-sm leading-6 text-slate-300"><ShieldAlert size={16} className="mt-1 shrink-0 text-[#F6C177]" />{x}</li>)}</ul></div></section>
        <section className="rounded-3xl border border-white/8 bg-white/3 p-6"><h2 className="text-2xl font-semibold text-white">判断维度</h2><div className="mt-5 grid gap-3 md:grid-cols-3">{spec.dimensions.map(d=><div key={d.label} className="rounded-2xl border border-white/8 bg-black/15 p-4"><Gauge size={18} className="text-[#91B7FF]"/><p className="mt-4 text-xs text-slate-500">{d.label}</p><p className="mt-1 font-semibold text-white">{d.value}</p><p className="mt-3 text-xs leading-5 text-slate-400">{d.note}</p></div>)}</div></section>
        <section className="rounded-3xl border border-white/8 bg-white/3 p-6"><h2 className="text-2xl font-semibold text-white">判断依据</h2><ol className="mt-5 space-y-3">{spec.method.map((x,i)=><li key={x} className="flex gap-4 text-sm leading-6 text-slate-300"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2B59C3]/20 text-xs text-[#91B7FF]">{i+1}</span>{x}</li>)}</ol><div className="mt-5 grid gap-3 md:grid-cols-2">{spec.evidence.map(item=><div key={item.label} className="rounded-2xl border border-white/8 bg-black/15 p-4"><p className="text-sm font-semibold text-white">{item.label}</p><p className="mt-2 text-xs leading-5 text-slate-400">{item.sourceType} · {item.materialAsOf} · {item.status}</p></div>)}</div><p className="mt-5 text-xs leading-6 text-slate-500">目前依据公开资料整理，尚未完成同环境实体测试。涉及采购或部署时，请再核对具体型号、版本、环境与来源。</p></section>
      </main>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start"><section className="rounded-3xl border border-white/8 bg-white/3 p-5"><p className="text-xs text-slate-500">被测对象</p><h2 className="mt-2 text-lg font-semibold text-white">{spec.product.name}</h2><p className="mt-2 text-xs leading-5 text-slate-500">{spec.product.version}</p><button onClick={()=>onNavigate(spec.product.route)} className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#14D1A0] text-sm font-semibold text-[#010409]">查看产品详情<ArrowRight size={14}/></button></section><section className="rounded-3xl border border-white/8 bg-white/3 p-5"><div className="flex items-center gap-2 text-sm font-semibold text-white"><Star size={15} className="text-[#F6C177]"/>关于评分</div><p className="mt-3 text-xs leading-6 text-slate-400">没有可核验的同环境测试数据前，不显示虚构星级或总分，也不把资料样例写成实测结果。</p></section></aside>
    </div></div>;
}

export function HardwareTutorialDetailPage({ config, onNavigate }: Props) {
  const spec = tutorialSpecs[config.route] ?? tutorialSpecs["/hardware/tutorials/ros2-setup"];
  const [done, setDone] = useState<number[]>([]);
  const toggle = (i:number) => setDone(v=>v.includes(i)?v.filter(x=>x!==i):[...v,i]);
  return <div data-skip-product-interaction className="mx-auto max-w-7xl pb-16"><Header config={config} onNavigate={onNavigate} back="/hardware/tutorials" />
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <main className="space-y-6"><section className="rounded-3xl border border-white/8 bg-white/3 p-6"><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#14D1A0]/10 px-3 py-1 text-xs text-[#14D1A0]">{spec.level}</span><span className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-400">{spec.duration}</span><span className="rounded-full bg-[#F6C177]/10 px-3 py-1 text-xs text-[#F6C177]">{spec.verificationLabel}</span></div><h2 className="mt-5 text-2xl font-semibold text-white">这份教程能帮你判断什么</h2><p className="mt-3 text-sm leading-7 text-slate-300">{spec.outcome}</p><p className="mt-4 text-xs leading-6 text-slate-500">当前为资料阅读与步骤理解，不运行真实硬件、SDK或教程命令。</p></section><section className="rounded-3xl border border-white/8 bg-white/3 p-6"><h2 className="text-2xl font-semibold text-white">开始前请确认</h2><div className="mt-5 grid gap-3 md:grid-cols-3">{spec.prerequisites.map(x=><div key={x} className="rounded-2xl border border-white/8 bg-black/15 p-4 text-sm leading-6 text-slate-300">{x}</div>)}</div></section><section><h2 className="text-2xl font-semibold text-white">资料步骤</h2><div className="mt-5 space-y-4">{spec.steps.map((s,i)=><article key={s.title} className="rounded-3xl border border-white/8 bg-white/3 p-5"><div className="flex gap-4"><button aria-label={`${done.includes(i)?"取消阅读":"标记已读"}：${s.title}`} aria-pressed={done.includes(i)} onClick={()=>toggle(i)} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${done.includes(i)?"border-[#14D1A0] bg-[#14D1A0] text-[#010409]":"border-white/10 text-slate-500"}`}>{done.includes(i)?<CheckCircle2 size={18}/>:<span className="text-sm">{i+1}</span>}</button><div><h3 className="font-semibold text-white">{s.title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{s.detail}</p><p className="mt-3 text-xs text-[#91B7FF]">应得到的确认：{s.result}</p></div></div></article>)}</div></section><section className="rounded-3xl border border-[#F6C177]/15 bg-[#F6C177]/[.035] p-6"><h2 className="text-2xl font-semibold text-white">风险和复核点</h2><ul className="mt-4 space-y-3">{spec.risks.map(x=><li key={x} className="flex gap-3 text-sm leading-6 text-slate-300"><ShieldAlert size={16} className="mt-1 shrink-0 text-[#F6C177]"/>{x}</li>)}</ul></section></main>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start"><section className="rounded-3xl border border-white/8 bg-white/3 p-5"><div className="flex items-center gap-2 text-sm font-semibold text-white"><Cpu size={16} className="text-[#14D1A0]"/>适用设备</div><p className="mt-3 text-xs leading-5 text-slate-500">{spec.product.version}</p><button onClick={()=>onNavigate(spec.product.route)} className="mt-4 flex w-full items-center justify-between rounded-xl border border-white/8 p-3 text-left text-sm text-slate-300 hover:border-[#14D1A0]/30">{spec.product.name}<ArrowRight size={14}/></button></section><section className="rounded-3xl border border-white/8 bg-white/3 p-5"><div className="flex items-center gap-2 text-sm font-semibold text-white"><Code2 size={16} className="text-[#91B7FF]"/>资料来源</div><p className="mt-3 text-xs leading-6 text-slate-400">{spec.source}</p><div className="mt-4 space-y-2">{spec.evidence.map(item=><div key={item.label} className="rounded-xl border border-white/8 bg-black/15 p-3"><p className="text-xs text-slate-300">{item.label}</p><p className="mt-1 text-[11px] leading-5 text-slate-500">{item.sourceType} · {item.materialAsOf} · {item.status}</p></div>)}</div><button disabled className="mt-4 h-10 w-full rounded-xl border border-white/8 text-xs text-slate-500">资源下载待接入</button></section><p className="flex gap-2 text-xs leading-6 text-slate-500"><BookOpen size={14} className="mt-1 shrink-0"/>步骤勾选只保存在此设备，不会写入学习记录，也不表示教程已经实际跑通。</p></aside>
    </div></div>;
}

export function HardwareVendorDetailPage({ config, onNavigate }: Props) {
  const spec = vendorSpecs[config.route] ?? vendorSpecs["/hardware/vendors/unitree"];
  const [pendingTarget, setPendingTarget] = useState<VendorSpec["externalTargets"][number] | null>(null);
  const [receipt, setReceipt] = useState<{ destination: string; status: string; scope: string } | null>(null);
  const openTarget = (target: VendorSpec["externalTargets"][number]) => {
    const value = {
      destination: target.destination,
      status: "OPEN_REQUESTED / NOT_VERIFIED",
      scope: target.scope,
      createdAt: new Date().toISOString(),
      dataNature: "LOCAL_SYNTHETIC",
    };
    localStorage.setItem(`argiai-v8-hardware-link-${target.id}`, JSON.stringify(value));
    setReceipt({ destination: target.destination, status: value.status, scope: target.scope });
    setPendingTarget(null);
  };
  return <div data-skip-product-interaction className="mx-auto max-w-7xl pb-16"><Header config={config} onNavigate={onNavigate} back="/hardware/vendors" />
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <main className="space-y-6">
        <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
          <div className="flex items-center gap-2 text-xs text-[#14D1A0]"><Factory size={15}/>{spec.role}</div>
          <h2 className="mt-4 text-2xl font-semibold text-white">厂商公开资料</h2>
          <p className="mt-4 text-sm leading-7 text-slate-300">{spec.intro}</p>
          <p className="mt-5 rounded-2xl border border-[#F6C177]/18 bg-[#F6C177]/[.04] p-4 text-xs leading-6 text-[#F6C177]">{spec.evidenceBoundary}</p>
        </section>

        <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
          <h2 className="text-2xl font-semibold text-white">来源与合作核验</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
            <div className={`rounded-2xl border p-4 ${spec.partnership.status === "已核验合作" ? "border-[#14D1A0]/25 bg-[#14D1A0]/8" : "border-white/8 bg-black/15"}`}>
              <p className="text-xs text-slate-500">合作状态</p>
              <p className="mt-2 font-semibold text-white">{spec.partnership.status}</p>
              {spec.partnership.validUntil && <p className="mt-2 text-xs text-slate-500">有效期至 {spec.partnership.validUntil}</p>}
              <p className="mt-3 text-xs leading-5 text-slate-400">{spec.partnership.note}</p>
            </div>
            <div className="grid gap-3">
              {spec.sourceEvidence.map((item) => (
                <article key={item.label} className="rounded-2xl border border-white/8 bg-black/15 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{item.label}</h3>
                    <span className="rounded-full bg-white/6 px-3 py-1 text-[11px] text-slate-400">{item.status}</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{item.sourceType} · 资料时点 {item.materialAsOf}</p>
                  <p className="mt-3 text-xs leading-6 text-slate-400">{item.note}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold text-white">已收录产品与方案</h2>
          <div className="mt-5 space-y-3">
            {spec.products.map((product) => (
              <button key={product.route} onClick={() => onNavigate(product.route)} className="flex w-full items-center justify-between rounded-3xl border border-white/8 bg-white/3 p-5 text-left hover:border-[#14D1A0]/30">
                <div>
                  <p className="font-semibold text-white">{product.name}</p>
                  <p className="mt-2 text-sm text-slate-400">{product.note}</p>
                  <p className="mt-2 text-xs text-slate-500">{product.version}</p>
                </div>
                <ArrowRight size={17} className="shrink-0 text-[#14D1A0]"/>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
          <h2 className="text-2xl font-semibold text-white">关联测评与教程</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {spec.contentRefs.map((item) => (
              <button key={item.route} onClick={() => onNavigate(item.route)} className="rounded-2xl border border-white/8 bg-black/15 p-4 text-left hover:border-[#14D1A0]/30">
                <p className="text-sm font-semibold text-white">{item.label}</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">{item.note}</p>
                <p className="mt-3 text-[11px] text-slate-500">{item.version}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
          <h2 className="text-2xl font-semibold text-white">站外目的地</h2>
          <p className="mt-3 text-sm leading-7 text-slate-400">离开平台前先看清楚目的地、原因和平台能证实的范围。点击后只记录本地打开请求，不代表外部页面已完成任何动作。</p>
          <div className="mt-5 space-y-3">
            {spec.externalTargets.map((target) => (
              <article key={target.id} className="rounded-2xl border border-white/8 bg-black/15 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{target.label}</p>
                    <p className="mt-2 text-xs leading-5 text-slate-400">{target.destination} · {target.reason}</p>
                    <p className="mt-2 break-all text-[11px] text-slate-500">{target.url}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[11px] ${target.verification === "经核验合作链接" ? "bg-[#14D1A0]/10 text-[#14D1A0]" : "bg-white/6 text-slate-400"}`}>{target.verification}</span>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-500">{target.scope}</p>
                <button onClick={() => setPendingTarget(target)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200 hover:border-[#14D1A0]/30">查看前确认<ExternalLink size={14}/></button>
              </article>
            ))}
          </div>
        </section>
      </main>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
          <h2 className="text-lg font-semibold text-white">下一步</h2>
          <button onClick={() => onNavigate(spec.products[0]?.route ?? "/hardware/products")} className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#14D1A0] text-sm font-semibold text-[#010409]">查看相关产品<ArrowRight size={14}/></button>
          <button onClick={() => onNavigate("/hardware/consultation")} className="mt-3 h-11 w-full rounded-xl border border-white/10 text-sm text-slate-300">提交选型需求</button>
        </section>
        {pendingTarget && <section role="dialog" aria-label="站外链接确认" className="rounded-3xl border border-[#F6C177]/25 bg-[#F6C177]/[.06] p-5">
          <h2 className="text-lg font-semibold text-white">确认查看站外页面</h2>
          <p className="mt-3 text-xs leading-6 text-[#F6C177]">你将查看 {pendingTarget.destination}。平台只记录打开请求，不确认外部页面结果。</p>
          <div className="mt-4 flex gap-2">
            <button autoFocus onClick={() => openTarget(pendingTarget)} className="min-h-10 flex-1 rounded-xl bg-[#14D1A0] px-3 text-sm font-semibold text-[#010409]">确认查看</button>
            <button onClick={() => setPendingTarget(null)} className="min-h-10 flex-1 rounded-xl border border-white/10 px-3 text-sm text-slate-300">取消</button>
          </div>
        </section>}
        {receipt && <section role="status" className="rounded-3xl border border-[#14D1A0]/20 bg-[#14D1A0]/[.06] p-5">
          <h2 className="text-lg font-semibold text-white">已记录请求</h2>
          <p className="mt-3 text-xs leading-6 text-[#7DECCF]">{receipt.destination} · {receipt.status}</p>
          <p className="mt-2 text-xs leading-6 text-slate-400">{receipt.scope}</p>
        </section>}
        <p className="text-xs leading-6 text-slate-500">厂商、产品、测评、教程和外链各自保留来源与版本关系；平台不会把打开站外页面写成合作、下载、采购或认证完成。</p>
      </aside>
    </div>
  </div>;
}
