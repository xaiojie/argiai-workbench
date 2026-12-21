import type { LucideIcon } from "lucide-react";
import {
  Bot,
  Building2,
  Cpu,
  Eye,
  FlaskConical,
  GraduationCap,
  Home,
  Layers3,
  RadioTower,
  Server,
  Wrench,
} from "lucide-react";

export type HardwareSectionId =
  | "embodied"
  | "lab"
  | "infrastructure"
  | "sensing"
  | "ecosystem"
  | "consumer";

export type HardwareActionType =
  | "platformConsult"
  | "demoBooking"
  | "vendorOnboard"
  | "researchSubmit"
  | "labConsult"
  | "resourceAccess"
  | "vendorChannel"
  | "caseRating";

export type VerificationStatus =
  | "公开资料收录"
  | "厂商提交"
  | "平台已核验"
  | "合作入驻"
  | "平台合作运营";

export interface HardwareCategory {
  id: HardwareSectionId;
  label: string;
  shortLabel: string;
  title: string;
  thesis: string;
  description: string;
  icon: LucideIcon;
  color: string;
  children: string[];
}

export interface HardwareResource {
  id: string;
  section: HardwareSectionId;
  title: string;
  vendor: string;
  sourceType: VerificationStatus;
  productType: string;
  audience: string;
  scenario: string;
  aiCapability: string[];
  openDev: string[];
  deployment: string;
  industries: string[];
  related: string[];
  statusLabel: string;
  image: string;
  color: string;
  actions: string[];
  formType: HardwareActionType;
}

export interface HardwareProduct {
  id: string;
  section: HardwareSectionId;
  tier3: string;
  brand: string;
  model: string;
  displayName: string;
  productType: string;
  vendorLocation: string;
  sourceType: VerificationStatus;
  statusLabel: string;
  image: string;
  imageType?: "官方产品图" | "场景示意图";
  reviewedAt?: string;
  contentNote?: string;
  positioning: string;
  features: string[];
  specs: string[];
  useCases: string[];
  materials: string[];
  industries: string[];
  support: string[];
  formType: HardwareActionType;
  links?: Array<{
    label: string;
    type: "官网" | "说明书" | "视频" | "案例" | "资料";
    url: string;
  }>;
}

export interface HardwareSolution {
  id: string;
  title: string;
  type: string;
  target: string;
  pain: string;
  bundle: string[];
  aiStack: string[];
  cooperation: string;
  formType: HardwareActionType;
  color: string;
}

export interface HardwareCase {
  id: string;
  type: "用户实践成果" | "教学科研成果" | "厂商案例" | "活动成果" | "方案样板";
  title: string;
  owner: string;
  device: string;
  outcome: string;
  tags: string[];
  status: string;
}

export interface HardwareField {
  name: string;
  label: string;
  type: "text" | "textarea" | "select" | "url";
  placeholder?: string;
  options?: string[];
  required?: boolean;
}

export interface HardwareActionDefinition {
  type: HardwareActionType;
  title: string;
  purpose: string;
  submitLabel: string;
  output: string[];
  fields: HardwareField[];
}

export const HARDWARE_CATEGORIES: HardwareCategory[] = [
  {
    id: "embodied",
    label: "具身智能与机器人",
    shortLabel: "机器人",
    title: "具身智能与机器人",
    thesis: "AI从软件大脑进入现实世界的执行身体。",
    description: "覆盖人形机器人、机器狗、机械臂、移动机器人、空中机器人/无人机、服务机器人、巡检机器人和教育竞赛机器人。",
    icon: Bot,
    color: "#14D1A0",
    children: ["人形机器人", "机器狗", "机械臂", "地面移动机器人", "空中机器人/无人机", "服务机器人", "巡检机器人", "教育竞赛机器人"],
  },
  {
    id: "lab",
    label: "AI硬件教育科研实验室",
    shortLabel: "实验室",
    title: "AI硬件教育科研实验室",
    thesis: "把硬件、课程、科研、竞赛和成果转化组织成实验室方案。",
    description: "面向学校、职校、高校、科研机构和园区，承接机器人、边缘AI、AI视觉、低空智能、智能感知和实训实验室。",
    icon: FlaskConical,
    color: "#60A5FA",
    children: ["机器人实验室", "边缘AI实验室", "AI视觉实验室", "低空智能实验室", "智能感知实验室", "AI实训实验室", "科研教学平台", "竞赛与项目设备", "实验室共建方案"],
  },
  {
    id: "infrastructure",
    label: "AI算力硬件",
    shortLabel: "算力",
    title: "AI算力硬件",
    thesis: "模型、机器人和行业应用背后的算力、机房和能源底座。",
    description: "覆盖AI服务器、GPU工作站、数据中心、液冷、能源管理、边缘AI、本地推理和私有化部署一体机。",
    icon: Server,
    color: "#F59E0B",
    children: ["AI服务器与GPU工作站", "数据中心与机房设备", "能源管理与液冷", "边缘AI与本地推理", "私有化部署一体机"],
  },
  {
    id: "sensing",
    label: "智能感知",
    shortLabel: "感知",
    title: "智能感知",
    thesis: "用传感器、视觉和边缘识别把现场变化变成可判断的数据。",
    description: "以传感器、视觉采集、多模态感知、检测识别和边缘采集为主，不把大量非标行业设备放成主线。",
    icon: Eye,
    color: "#A78BFA",
    children: ["AI视觉传感器", "多模态传感器", "工业数据采集", "设备状态感知", "环境与能源感知", "安全风险感知", "边缘采集网关", "感知算法模块"],
  },
  {
    id: "ecosystem",
    label: "二开资源与生态合作",
    shortLabel: "生态",
    title: "二开资源与生态合作",
    thesis: "让设备可学习、可二开、可讨论、可合作。",
    description: "连接SDK、ROS、飞控开发、边缘部署工具、硬件知识库、硬件圈、厂商入驻和学校/实验室合作。",
    icon: Wrench,
    color: "#22D3EE",
    children: ["SDK/API", "ROS/机器人开发", "飞控/无人机开发", "边缘部署工具", "硬件知识库", "硬件圈", "厂商入驻", "学校/实验室合作"],
  },
  {
    id: "consumer",
    label: "AI消费硬件",
    shortLabel: "消费硬件",
    title: "AI消费硬件",
    thesis: "保留体验型和生活型硬件入口，不作为首屏主线。",
    description: "覆盖AI眼镜、AI学习机、AI陪伴设备、AI玩具和智能家居，适合观察消费应用和体验入口。",
    icon: Home,
    color: "#34D399",
    children: ["AI眼镜", "AI学习机", "AI陪伴设备", "AI玩具", "智能家居"],
  },
];

export const HARDWARE_PRODUCTS: HardwareProduct[] = [
  {
    id: "unitree-g1",
    section: "embodied",
    tier3: "人形机器人",
    brand: "Unitree 宇树科技",
    model: "G1",
    displayName: "Unitree G1",
    productType: "人形机器人",
    vendorLocation: "杭州",
    sourceType: "公开资料收录",
    statusLabel: "公开资料",
    image: "https://www.unitree.com/images/fb1eee1cce424ca0893a3d426a55e004_428x404.png",
    imageType: "官方产品图",
    reviewedAt: "2026-07-17",
    contentNote: "G1 与 G1 EDU 的配置、参数与安全提示均以宇树对应官方页面为准。",
    positioning: "宇树科技公开的人形智能体平台；G1 EDU 提供二次开发能力，适合围绕具身智能、运动控制与操作开展教学、研究和验证。",
    features: ["23–43 个关节电机（随版本配置而异）", "模仿学习与强化学习驱动", "可选三指力控灵巧手与触觉传感器阵列", "G1 EDU 支持二次开发"],
    specs: ["站立尺寸 1320 × 450 × 200 mm", "含电池约 35 kg（G1 EDU 为约 35 kg+）", "深度相机 + 3D 激光雷达", "9000 mAh 快拆智能电池，官方标称约 2 小时续航"],
    useCases: ["具身智能算法验证与数据采集", "机器人课程、实验室展示与项目制教学", "灵巧操作、运动控制和多模态交互研究"],
    materials: ["宇树 G1 官方产品页", "G1 开发文档", "宇树官方视频频道"],
    industries: ["教育科研", "机器人", "具身智能"],
    support: ["资料收录", "需求资料", "样机资料方向"],
    formType: "demoBooking",
    links: [
      { label: "G1 官方产品页（参数与演示）", type: "官网", url: "https://www.unitree.com/g1/" },
      { label: "G1 开发文档", type: "说明书", url: "https://support.unitree.com/home/en/G1_developer/about_G1" },
      { label: "宇树官方文档中心", type: "资料", url: "https://support.unitree.com/main/en" },
      { label: "宇树官方视频频道", type: "视频", url: "https://www.youtube.com/@unitreerobotics" },
    ],
  },
  {
    id: "fourier-gr1",
    section: "embodied",
    tier3: "人形机器人",
    brand: "Fourier 傅利叶智能",
    model: "GR-1",
    displayName: "Fourier GR-1",
    productType: "人形机器人",
    vendorLocation: "上海",
    sourceType: "公开资料收录",
    statusLabel: "公开资料",
    image: "https://images.unsplash.com/photo-1516192518150-0d8fee5425e3?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "傅利叶官网当前同时展示更新产品线；本页保留 GR-1 的公开资料，采购和可用配置需以厂商销售确认信息为准。",
    positioning: "傅利叶公开的人形机器人资料页，适合围绕通用人形机器人运动、感知与人机交互开展研究性理解和场景验证。",
    features: ["44 个关节（厂商公开页面）", "环形麦克风与 RealSense 相机", "六枚 RGB 相机的视觉感知方案", "傅利叶 FSA 一体化执行器"],
    specs: ["身高 165 cm", "整机重量 55 kg", "最高速度 5 km/h", "峰值扭矩 230 N·m"],
    useCases: ["人形机器人运动与交互研究的资料参考", "高校实验室与具身智能方向展示", "面向服务与康养场景的概念验证讨论"],
    materials: ["官方产品页", "官方产品单页 PDF", "官方开发者中心（状态以页面为准）"],
    industries: ["教育科研", "服务机器人", "康养科技"],
    support: ["资料收录", "案例关注", "合作资料"],
    formType: "platformConsult",
    links: [
      { label: "傅利叶 GR-1 官方产品页", type: "官网", url: "https://www.fftai.com/products-gr1" },
      { label: "傅利叶 GR-1 官方产品单页 PDF", type: "资料", url: "https://www.fftai.com/uploads/upload/files/20250515/3f8dfafee28ab3d5c6688016d8e36eaf.pdf" },
      { label: "傅利叶官方开发者中心", type: "说明书", url: "https://support.fftai.com/en/" },
      { label: "傅利叶智能官方频道", type: "视频", url: "https://www.youtube.com/@FourierIntelligence" },
    ],
  },
  {
    id: "unitree-go2",
    section: "embodied",
    tier3: "机器狗",
    brand: "Unitree 宇树科技",
    model: "Go2",
    displayName: "Unitree Go2",
    productType: "四足机器人",
    vendorLocation: "杭州",
    sourceType: "公开资料收录",
    statusLabel: "公开资料",
    image: "https://www.unitree.com/images/b5fffd3e4fc04e6f9fcafedb9516b341_3840x2146.jpg",
    imageType: "官方产品图",
    reviewedAt: "2026-07-17",
    contentNote: "Go2 有 AIR、PRO、X、EDU 等不同配置；载荷、速度、续航、传感器与二次开发能力随版本而变，需以宇树当期配置表确认。",
    positioning: "宇树公开的消费与教育级四足机器人；Go2 EDU 提供二次开发能力，适合移动机器人课程、感知算法验证和现场展示。",
    features: ["4D 激光雷达 L2：360° × 96° 识别范围", "支持点云建图与指定路径移动", "EDU 版本提供二次开发配置", "Wi‑Fi 6、蓝牙与 4G 能力依版本而定"],
    specs: ["站立尺寸 70 × 31 × 40 cm", "含电池约 15 kg", "载荷约 7–8 kg，最高约 10–12 kg（按版本）", "速度 0–3.7 m/s，最高约 5 m/s（实验室条件）"],
    useCases: ["移动机器人感知、建图与导航课程", "需要明确 EDU 配置与接口的项目制开发", "园区与现场巡检的原型验证（先做场地和安全评估）"],
    materials: ["Go2 官方配置表", "官方电池与配件资料", "宇树官方文档中心"],
    industries: ["教育实训", "园区展示", "机器人开发"],
    support: ["资料收录", "体验资料", "二开资料"],
    formType: "demoBooking",
    links: [
      { label: "宇树 Go2 官方产品页", type: "官网", url: "https://www.unitree.com/go2/" },
      { label: "Go2 官方购买与教育咨询", type: "资料", url: "https://shop.unitree.com/products/unitree-go2" },
      { label: "Go2 官方电池与配件资料", type: "资料", url: "https://www.unitree.com/mobile/go2/battery/" },
      { label: "宇树官方文档中心", type: "说明书", url: "https://support.unitree.com/main/en" },
    ],
  },
  {
    id: "dobot-cr5a",
    section: "embodied",
    tier3: "机械臂",
    brand: "Dobot 越疆",
    model: "CR5A",
    displayName: "Dobot CR5A",
    productType: "协作机器人",
    vendorLocation: "深圳",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://images.unsplash.com/photo-1516192518150-0d8fee5425e3?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "本页引用 DOBOT CRA 系列公开规格中的 CR5A 列；实际安全配置、末端工具和场地风险评估应以厂商文档为准。",
    positioning: "DOBOT CRA 系列中的 5 kg 负载协作机械臂型号，适合围绕视觉、抓取、装配和自动化课程开展选型与验证。",
    features: ["5 kg 最大负载", "900 mm 工作半径", "最大线速度 4 m/s", "支持视觉与多种工业通信接口"],
    specs: ["整机重量 25 kg", "重复定位精度 ±0.02 mm", "额定功耗 150 W", "IP54 防护等级（以公开规格页为准）"],
    useCases: ["视觉定位、检测与分拣的方案验证", "装配、上下料与螺丝锁付教学", "协作机器人安全与编程课程"],
    materials: ["CRA 系列官方产品页", "Dobot 官方下载中心", "官方文档中心"],
    industries: ["教育实训", "智能制造", "自动化"],
    support: ["产品资料", "方案资料", "实训资料"],
    formType: "labConsult",
    links: [
      { label: "Dobot CR5 官方产品页", type: "官网", url: "https://www.dobot-robots.com/products/cr-series/cr5.html?lang=en" },
      { label: "Dobot 官方下载中心（手册）", type: "说明书", url: "https://www.dobot-robots.com/service/download-center?data_type%5B%5D=2&keyword=" },
      { label: "Dobot 官方文档中心", type: "说明书", url: "https://docs.dobot.cc/" },
    ],
  },
  {
    id: "ur-ur5e",
    section: "embodied",
    tier3: "机械臂",
    brand: "Universal Robots",
    model: "UR5e",
    displayName: "Universal Robots UR5e",
    productType: "协作机器人",
    vendorLocation: "丹麦 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://a.storyblok.com/f/169662/1000x1000/36a6c788d2/ur5e.png/m/fit-in/704x528",
    imageType: "官方产品图",
    reviewedAt: "2026-07-17",
    contentNote: "本页收录 UR5e 的官方技术规格。实际负载曲线、末端工具、安全功能和工作单元风险评估需按对应手册及集成商方案确认。",
    positioning: "UR5e 是面向装配、上下料等任务的 6 轴协作机械臂，可用于工业自动化选型和机器人课程的工程化理解。",
    features: ["5 kg 最大负载", "850 mm 工作半径", "6 个旋转关节", "500 Hz 系统更新频率与力矩传感能力"],
    specs: ["重复定位精度 ±0.03 mm（ISO 9283）", "机械臂重量 20.7 kg", "最大 TCP 速度约 4 m/s", "IP54 防护等级"],
    useCases: ["装配、上下料和机床上下件的单元设计", "末端执行器、视觉与安全逻辑的集成教学", "在完整风险评估后进行的协作自动化验证"],
    materials: ["UR5e 官方技术规格", "UR5e 官方用户手册", "Universal Robots 官方产品资料"],
    industries: ["智能制造", "教育科研", "自动化"],
    support: ["资料收录", "案例收集", "需求资料"],
    formType: "platformConsult",
    links: [
      { label: "UR5e 官方产品页", type: "官网", url: "https://www.universal-robots.com/mx/products/ur5e/" },
      { label: "UR5e 官方技术规格", type: "资料", url: "https://www.universal-robots.com/manuals/EN/HTML/SW5_19/Content/prod-usr-man/complianceUR5e/H_g5_sections/appendix_g5/tech_spec_sheet.htm" },
      { label: "UR5e 官方用户手册", type: "说明书", url: "https://www.universal-robots.com/manuals/latest/en/html/ps5/ur5e/" },
    ],
  },
  {
    id: "keenon-t10",
    section: "embodied",
    tier3: "服务机器人",
    brand: "Keenon 擎朗智能",
    model: "T10",
    displayName: "Keenon T10",
    productType: "服务机器人",
    vendorLocation: "上海",
    sourceType: "公开资料收录",
    statusLabel: "案例关注",
    image: "https://images.unsplash.com/photo-1581090464777-f3220bbe1b8b?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "本页依据 KEENON T10 官方产品页的公开规格整理；场地地图、载物方式和当地销售配置需以厂商确认信息为准。",
    positioning: "KEENON 的室内配送服务机器人，公开页面突出互动头部、取餐托盘、屏幕交互与室内自主移动能力。",
    features: ["23.8 英寸屏幕与互动按钮", "开放式托盘与 AI 托盘检测", "4 个立体视觉传感器、VSLAM 与 1 个 RGB 相机", "支持多机器人调度能力（以厂商方案为准）"],
    specs: ["尺寸 48.6 × 55.5 × 139.9 cm", "整机重量 58 kg", "总载重 40 kg", "续航约 9–12.5 小时；充电约 5.5 小时"],
    useCases: ["餐饮与酒店内的室内配送场景评估", "展厅或门店的交互导览方案讨论", "服务机器人调度与用户体验研究"],
    materials: ["KEENON T10 官方产品页", "KEENON 官方产品中心"],
    industries: ["商业服务", "酒店餐饮", "展厅服务"],
    support: ["案例关注", "需求资料", "产品资料"],
    formType: "platformConsult",
    links: [
      { label: "Keenon T10 官方产品页", type: "官网", url: "https://www.keenon.com/en/product/T10" },
      { label: "擎朗官方产品中心", type: "资料", url: "https://www.keenon.com/en/product" },
    ],
  },
  {
    id: "nvidia-dgx-b200",
    section: "infrastructure",
    tier3: "AI服务器与GPU工作站",
    brand: "NVIDIA",
    model: "DGX B200",
    displayName: "NVIDIA DGX B200",
    productType: "AI服务器",
    vendorLocation: "美国 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://www.nvidia.com/content/dam/en-zz/Solutions/data-center/dgx-b200/dgx-b200-og-1200x630.jpg",
    imageType: "官方产品图",
    reviewedAt: "2026-07-17",
    contentNote: "性能数值来自 NVIDIA DGX B200 官方系统文档；采购配置、机柜设计和服务范围需以当期厂商方案为准。",
    positioning: "面向大模型训练、推理和企业AI基础设施的高端AI系统。",
    features: ["AI训练", "大模型推理", "数据中心", "企业AI"],
    specs: ["8 × B200 GPU", "1,440 GB HBM3", "FP8 训练最高 72 PFLOPS", "FP4 推理最高 144 PFLOPS"],
    useCases: ["大模型训练", "企业AI中心", "科研算力平台"],
    materials: ["官网资料", "产品参数", "部署白皮书"],
    industries: ["数据中心", "教育科研", "企业AI"],
    support: ["方案资料", "资料收录", "厂商资料"],
    formType: "platformConsult",
    links: [
      { label: "NVIDIA DGX B200 官网", type: "官网", url: "https://www.nvidia.com/en-us/data-center/dgx-b200/" },
      { label: "DGX B200 官方用户指南", type: "说明书", url: "https://docs.nvidia.com/dgx/dgxb200-user-guide/index.html" },
      { label: "DGX 系统官方文档", type: "资料", url: "https://docs.nvidia.com/dgx-systems/index.html" },
    ],
  },
  {
    id: "huawei-atlas-800i-a2",
    section: "infrastructure",
    tier3: "AI服务器与GPU工作站",
    brand: "Huawei 华为",
    model: "Atlas 800I A2",
    displayName: "Huawei Atlas 800I A2",
    productType: "AI推理服务器",
    vendorLocation: "深圳",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "页面基于华为官方用户指南整理；具体硬件配置、兼容性与可售版本须在厂商支持页核验。",
    positioning: "面向企业推理、行业AI部署和国产化算力选型的AI服务器产品。",
    features: ["AI推理", "国产算力", "企业部署", "行业应用"],
    specs: ["AI 推理服务器", "支持安装与初始配置指引", "提供兼容性与故障处理资料", "以官方配置清单为准"],
    useCases: ["企业私有化", "行业模型推理", "校园算力平台"],
    materials: ["官网资料", "产品手册", "方案资料"],
    industries: ["企业数字化", "教育科研", "政企行业"],
    support: ["方案资料", "资料收录", "合作资料"],
    formType: "platformConsult",
    links: [
      { label: "Atlas 800I A2 官方用户指南", type: "说明书", url: "https://support.huawei.com/enterprise/en/doc/EDOC1100370558/9aaa5539" },
      { label: "Atlas 800I A2 官方物理规格", type: "资料", url: "https://info.support.huawei.com/enterprise/en/doc/EDOC1100370559/4fd59257/Physical%20Specifications.htm" },
    ],
  },
  {
    id: "supermicro-gpu",
    section: "infrastructure",
    tier3: "数据中心与机房设备",
    brand: "Supermicro",
    model: "SYS-740GP-TNRT",
    displayName: "Supermicro SYS-740GP-TNRT",
    productType: "GPU服务器",
    vendorLocation: "美国 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "本页收录的是 Supermicro SYS-740GP-TNRT 的公开规格，不代表该厂商所有 GPU SuperServer 均具备相同配置。",
    positioning: "Supermicro 的全塔式 / 4U GPU 系统，面向深度学习训练、科学计算、渲染和虚拟化等公开列出的应用方向。",
    features: ["最多 4 张双宽或 6 张单宽 GPU", "双路第三代 Intel Xeon Scalable 平台", "16 个 DIMM 插槽，最高 4 TB ECC DDR4 内存", "PCIe 4.0 CPU 到 GPU 互连"],
    specs: ["全塔式 / 4U 机架形态", "8 个前置热插拔盘位", "双 10GbE 网口", "2 × 2200 W 冗余 Titanium 级电源"],
    useCases: ["AI / 深度学习训练与推理规划", "科研计算、渲染与虚拟化环境", "需要独立 GPU 工作站或机房节点的选型讨论"],
    materials: ["SYS-740GP-TNRT 官方产品页", "Supermicro GPU 产品中心", "官方配置与兼容性资料"],
    industries: ["数据中心", "企业AI", "教育科研"],
    support: ["方案资料", "厂商资料", "资料收录"],
    formType: "platformConsult",
    links: [
      { label: "SYS-740GP-TNRT 官方产品页（参数）", type: "官网", url: "https://www.supermicro.com/en/products/system/gpu/4u/sys-740gp-tnrt" },
      { label: "Supermicro GPU Server 官方产品中心", type: "资料", url: "https://www.supermicro.com/en/products/gpu" },
      { label: "Supermicro GPU Server 官方配置器", type: "资料", url: "https://www.supermicro.com/en/products/system/gpu" },
    ],
  },
  {
    id: "hikrobot-area-scan",
    section: "sensing",
    tier3: "AI视觉传感器",
    brand: "Hikrobot 海康机器人",
    model: "MV-CA 系列",
    displayName: "Hikrobot MV-CA 系列",
    productType: "工业相机",
    vendorLocation: "杭州",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://images.unsplash.com/photo-1565043666747-69f6646db940?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "MV-CA 是多型号系列，公开目录中的型号与供货状态并不一致；本页只作系列能力参考，项目需按具体型号、镜头、光源和当前供货状态选型。",
    positioning: "面向机器视觉、缺陷检测、定位识别和智能感知项目的工业面阵相机系列。",
    features: ["0.3–6 MP 型号覆盖", "GigE 与 USB3.0 接口型号", "最高 814 fps（因型号而异）", "全局快门与近红外增强型号可选"],
    specs: ["分辨率和帧率因型号而异", "支持硬件触发、软件触发与自由运行", "GigE Vision / USB3 Vision 与 GenICam 标准", "公开目录需逐项核验状态"],
    useCases: ["产线检测与质量识别的视觉方案设计", "视觉定位、读码与高速动态成像的选型", "需联动镜头、光源、工控机的集成验证"],
    materials: ["MV-CA 系列官方目录", "具体型号规格书与下载页", "机器视觉选型资料"],
    industries: ["智能制造", "质量检测", "工业视觉"],
    support: ["选型资料", "案例收集", "资料收录"],
    formType: "platformConsult",
    links: [
      { label: "MV-CA 系列官方产品目录", type: "官网", url: "https://www.hikrobotics.com/en/machinevision/visionproduct/?id=43&typeId=78" },
      { label: "海康机器人官方资料中心", type: "资料", url: "https://www.hikrobotics.com/en/machinevision/" },
    ],
  },
  {
    id: "intel-realsense-d455",
    section: "sensing",
    tier3: "多模态传感器",
    brand: "Intel RealSense",
    model: "D455",
    displayName: "Intel RealSense D455",
    productType: "深度相机",
    vendorLocation: "美国 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "产品资料",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "Intel 官方页面将 D455 标示为已发布产品；SDK 与供货状态会因地区和渠道变化，需以原始页面为准。",
    positioning: "Intel RealSense D455 立体深度相机，适合机器人感知、空间定位和原型开发中的深度数据采集。",
    features: ["立体深度技术", "RGB 传感器与追踪模块", "USB 3.1 系统接口", "适用于 0.6–6 m 的公开工作范围"],
    specs: ["尺寸 124 × 29 × 26 mm", "深度分辨率最高 1280 × 720 / 90 FPS", "深度视场角 86 × 57°", "产品状态：已发布（Intel 规格页）"],
    useCases: ["机器人避障与空间感知的原型开发", "深度视觉与定位课程实验", "需要立体深度数据的感知验证"],
    materials: ["Intel D455 官方规格页", "Intel 官方数据手册", "RealSense 开发文档"],
    industries: ["机器人", "教育科研", "空间感知"],
    support: ["二开资料", "案例关注", "资料收录"],
    formType: "resourceAccess",
    links: [
      { label: "Intel RealSense D455 官方规格页", type: "官网", url: "https://www.intel.com/content/www/us/en/products/sku/205847/intel-realsense-depth-camera-d455/specifications.html" },
      { label: "Intel RealSense D455 官方数据手册", type: "资料", url: "https://download.intel.com/newsroom/archive/2025/en-us-2020-06-16-intel-realsense-depth-camera-d455-twice-the-range-better-performance.pdf" },
      { label: "RealSense 官方开发文档", type: "说明书", url: "https://dev.intelrealsense.com/docs" },
    ],
  },
  {
    id: "seeed-jetson-orin",
    section: "ecosystem",
    tier3: "边缘部署工具",
    brand: "Seeed Studio",
    model: "reComputer J3010",
    displayName: "Seeed reComputer J3010",
    productType: "边缘AI开发设备",
    vendorLocation: "深圳 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "开发资料",
    image: "https://media-cdn.seeedstudio.com/media/catalog/product/cache/7f7f32ef807b8c2c2215b49801c56084/1/1/110110146.jpg",
    imageType: "官方产品图",
    reviewedAt: "2026-07-17",
    contentNote: "参数来自 Seeed 的 J3010 官方产品资料；接口占用、供电与套件内容需按当前产品页和手册确认。",
    positioning: "面向边缘AI、机器人原型、本地推理和开发者项目的开发设备。",
    features: ["边缘AI", "本地推理", "开发者生态", "机器人原型"],
    specs: ["Jetson Orin Nano 4 GB", "最高 20 TOPS", "6 核 Arm Cortex-A78AE", "128 GB NVMe"],
    useCases: ["机器人视觉", "边缘推理", "课程项目"],
    materials: ["开发文档", "示例项目", "社区教程"],
    industries: ["开发者生态", "教育实训", "机器人"],
    support: ["二开资料", "知识库", "项目资料"],
    formType: "resourceAccess",
    links: [
      { label: "reComputer Jetson 官方产品页", type: "官网", url: "https://www.seeedstudio.com/reComputer-J3010-p-5589.html" },
      { label: "Seeed 官方 Wiki", type: "说明书", url: "https://wiki.seeedstudio.com/reComputer_J3010/" },
      { label: "J3010 官方规格 PDF", type: "资料", url: "https://files.seeedstudio.com/wiki/reComputer/reComputer-J30.pdf" },
    ],
  },
  {
    id: "xreal-air2",
    section: "consumer",
    tier3: "AI眼镜",
    brand: "XREAL",
    model: "Air 2 Ultra",
    displayName: "XREAL Air 2 Ultra",
    productType: "空间计算眼镜",
    vendorLocation: "中国 / 全球",
    sourceType: "公开资料收录",
    statusLabel: "公开资料",
    image: "https://images.unsplash.com/photo-1592478411213-6153e4ebc07d?w=900&h=620&fit=crop",
    imageType: "场景示意图",
    reviewedAt: "2026-07-17",
    contentNote: "页面依据 XREAL 开发者站的 Air 2 Ultra 资料整理；适配设备、地区销售、SDK 功能和配件以官方当期页面为准。",
    positioning: "XREAL 面向开发者的轻量空间计算眼镜，用于空间显示、三维交互与原型体验。",
    features: ["双 3D 环境传感器", "三档电致变色调光", "Sony Micro-OLED 显示", "开发者 SDK 与文档入口"],
    specs: ["每眼 1920 × 1080", "52° 视场角", "3D 模式最高 90 Hz / 2D 模式最高 120 Hz", "重量 83 g"],
    useCases: ["空间计算交互原型", "三维内容与远程协作体验", "需要确认设备兼容性的开发者验证"],
    materials: ["XREAL 开发者规格与兼容性页", "官方 SDK 与文档", "官方支持中心"],
    industries: ["家庭消费", "内容创作", "空间计算"],
    support: ["资料收录", "体验反馈", "社区测评"],
    formType: "resourceAccess",
    links: [
      { label: "XREAL Air 2 Ultra 官方产品页", type: "官网", url: "https://www.xreal.com/air2ultra/" },
      { label: "XREAL Air 2 Ultra 开发者资料", type: "资料", url: "https://developer.xreal.com/" },
      { label: "XREAL 官方支持中心", type: "说明书", url: "https://www.xreal.com/support/" },
    ],
  },
];

export const HARDWARE_RESOURCES: HardwareResource[] = [
  {
    id: "humanoid-lab",
    section: "embodied",
    title: "人形机器人科研平台",
    vendor: "公开资料收录 / 待合作",
    sourceType: "公开资料收录",
    productType: "人形机器人",
    audience: "高校实验室、机器人课程、科研团队",
    scenario: "用于运动控制、视觉导航、大模型交互和具身智能研究。",
    aiCapability: ["视觉识别", "运动控制", "语音交互", "多传感器融合"],
    openDev: ["ROS2", "Python SDK", "LLM接口"],
    deployment: "实验室/科研平台",
    industries: ["教育科研", "机器人", "具身智能"],
    related: ["机器人实验室", "硬件圈", "科研成果转化"],
    statusLabel: "样机资料",
    image: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=900&h=640&fit=crop",
    color: "#14D1A0",
    actions: ["查看资料范围", "保存体验偏好", "查看资料"],
    formType: "demoBooking",
  },
  {
    id: "robot-arm-edu",
    section: "embodied",
    title: "AI视觉机械臂实训套件",
    vendor: "合作入驻候选",
    sourceType: "厂商提交",
    productType: "机械臂",
    audience: "职校、高校、创客空间、实训基地",
    scenario: "完成视觉抓取、分拣、标定、路径规划和课程项目训练。",
    aiCapability: ["视觉识别", "运动控制", "路径规划"],
    openDev: ["Python", "ROS", "示例代码"],
    deployment: "教室/实训室",
    industries: ["教育实训", "智能制造"],
    related: ["AI视觉实验室", "机器人实践营"],
    statusLabel: "实训资料",
    image: "https://images.unsplash.com/photo-1516192518150-0d8fee5425e3?w=900&h=640&fit=crop",
    color: "#14D1A0",
    actions: ["保存实训偏好", "查看方案资料", "加入对比"],
    formType: "labConsult",
  },
  {
    id: "hardware-lab",
    section: "lab",
    title: "AI硬件教育科研实验室方案",
    vendor: "Argi AI联合方案",
    sourceType: "平台合作运营",
    productType: "实验室共建方案",
    audience: "学校、职校、高校、园区和培训机构",
    scenario: "把机器人、边缘AI、AI视觉、传感器和课程任务组合成可落地实验室。",
    aiCapability: ["本地推理", "视觉识别", "数据采集", "项目实训"],
    openDev: ["课程任务", "实验指导书", "项目模板"],
    deployment: "学校/实验室/实训基地",
    industries: ["教育科研", "校企合作"],
    related: ["AI学习", "社区活动", "教学科研成果"],
    statusLabel: "方案资料",
    image: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=900&h=640&fit=crop",
    color: "#60A5FA",
    actions: ["查看共建资料", "保存资料偏好", "整理交流要点"],
    formType: "labConsult",
  },
  {
    id: "ai-server-cluster",
    section: "infrastructure",
    title: "AI服务器与数据中心基础设施",
    vendor: "公开资料收录 / 方案商待入驻",
    sourceType: "公开资料收录",
    productType: "AI服务器",
    audience: "企业、园区、学校、数据中心建设方",
    scenario: "围绕训练/推理服务器、机柜、网络、液冷和能源管理做方案咨询。",
    aiCapability: ["大模型部署", "本地推理", "能耗优化"],
    openDev: ["私有化部署", "远程运维", "监控接口"],
    deployment: "数据中心/机房/私有化环境",
    industries: ["数据中心", "教育科研", "企业私有化"],
    related: ["模型与Token", "能源管理", "方案咨询"],
    statusLabel: "方案资料",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=900&h=640&fit=crop",
    color: "#F59E0B",
    actions: ["查看资料范围", "保存需求资料", "查看公开资料"],
    formType: "platformConsult",
  },
  {
    id: "edge-ai-box",
    section: "infrastructure",
    title: "边缘AI本地推理盒子",
    vendor: "合作入驻候选",
    sourceType: "厂商提交",
    productType: "边缘盒子",
    audience: "工厂、学校、园区、机器人项目团队",
    scenario: "现场完成视觉识别、本地大模型推理和设备数据处理。",
    aiCapability: ["本地推理", "视觉识别", "数据采集"],
    openDev: ["Docker", "模型量化", "API"],
    deployment: "边缘/现场/实验室",
    industries: ["工业制造", "教育实训", "园区楼宇"],
    related: ["边缘AI实验室", "AI视觉检测"],
    statusLabel: "体验资料",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=900&h=640&fit=crop",
    color: "#F59E0B",
    actions: ["保存体验偏好", "查看二开资料", "加入对比"],
    formType: "demoBooking",
  },
  {
    id: "vision-maintenance",
    section: "sensing",
    title: "AI视觉传感与现场检测方案",
    vendor: "方案商待入驻",
    sourceType: "公开资料收录",
    productType: "智能感知系统",
    audience: "制造企业、能源运维、园区管理方",
    scenario: "通过工业相机、多模态传感器和边缘推理完成现场采集、检测识别和异常感知。",
    aiCapability: ["视觉识别", "数据采集", "异常感知", "边缘识别"],
    openDev: ["工业网关", "边缘采集", "检测模型", "传感器接口"],
    deployment: "产线/园区/电力现场",
    industries: ["工业制造", "能源电力", "园区楼宇"],
    related: ["传感器选型", "知识库白皮书"],
    statusLabel: "资料待核验",
    image: "https://images.unsplash.com/photo-1565043666747-69f6646db940?w=900&h=640&fit=crop",
    color: "#A78BFA",
    actions: ["查看选型要点", "保存需求资料", "查看资料"],
    formType: "platformConsult",
  },
  {
    id: "hardware-knowledge",
    section: "ecosystem",
    title: "硬件二开资料与开发者生态",
    vendor: "Argi AI知识库/社区",
    sourceType: "平台已核验",
    productType: "知识资料",
    audience: "学生、开发者、OPC、工程师",
    scenario: "汇总机器人SDK、ROS、飞控开发、边缘部署工具和硬件圈实践问题。",
    aiCapability: ["二开实践", "边缘部署", "项目复盘"],
    openDev: ["SDK/API", "ROS", "飞控开发", "边缘部署"],
    deployment: "知识库/社区",
    industries: ["教育实训", "开发者生态"],
    related: ["硬件圈", "知识库", "社区项目"],
    statusLabel: "资料开放",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&h=640&fit=crop",
    color: "#22D3EE",
    actions: ["查看二开资料", "进入硬件圈", "保存项目资料"],
    formType: "resourceAccess",
  },
  {
    id: "ai-glasses",
    section: "consumer",
    title: "AI眼镜与可穿戴设备观察",
    vendor: "公开资料收录",
    sourceType: "公开资料收录",
    productType: "AI消费硬件",
    audience: "创作者、学习者、消费硬件观察者",
    scenario: "观察实时翻译、拍摄记录、语音助手和生活场景AI入口。",
    aiCapability: ["语音交互", "视觉识别", "本地推理"],
    openDev: ["应用SDK", "内容记录", "设备体验"],
    deployment: "个人消费/体验活动",
    industries: ["家庭消费", "内容创作"],
    related: ["内容创作", "社区测评"],
    statusLabel: "公开资料收录",
    image: "https://images.unsplash.com/photo-1592478411213-6153e4ebc07d?w=900&h=640&fit=crop",
    color: "#34D399",
    actions: ["查看资料", "收藏", "保存体验记录"],
    formType: "resourceAccess",
  },
];

export const FEATURED_SOLUTIONS: HardwareSolution[] = [
  {
    id: "embodied-practice",
    title: "机器人实践与课程共建",
    type: "具身智能",
    target: "学校、实训基地、创客活动",
    pain: "设备看起来先进，但课程、任务、案例和二开资料没有组织起来。",
    bundle: ["机器人/机械臂", "视觉套件", "课程任务", "硬件圈答疑"],
    aiStack: ["视觉识别", "运动控制", "大模型交互"],
    cooperation: "实训合作 / 活动共建 / 实验室方案",
    formType: "labConsult",
    color: "#14D1A0",
  },
  {
    id: "ai-lab",
    title: "AI硬件教育科研实验室",
    type: "教育科研",
    target: "高校、职校、科研机构、园区",
    pain: "学校需要能展示、能教学、能科研、能转化的硬件实验室方案。",
    bundle: ["边缘AI", "机器人", "AI视觉", "传感器", "科研成果展示"],
    aiStack: ["本地推理", "数据采集", "项目实训"],
    cooperation: "实验室共建 / 课程共建 / 成果转化",
    formType: "labConsult",
    color: "#60A5FA",
  },
  {
    id: "ai-infra",
    title: "AI算力与能源基础设施",
    type: "基础设施",
    target: "企业、学校、园区、数据中心",
    pain: "AI服务器、机房、液冷和能源管理需要一起评估，不只是买机器。",
    bundle: ["AI服务器", "GPU工作站", "液冷", "能源管理", "本地部署"],
    aiStack: ["大模型部署", "本地推理", "能耗优化"],
    cooperation: "方案咨询 / 厂商对接 / 私有化部署",
    formType: "platformConsult",
    color: "#F59E0B",
  },
  {
    id: "sensing-ops",
    title: "智能感知",
    type: "现场运维",
    target: "制造、电力、园区、楼宇",
    pain: "现场数据难采集，传感器选型和边缘识别能力难判断。",
    bundle: ["工业相机", "多模态传感器", "边缘采集网关", "检测模型", "数据接口"],
    aiStack: ["视觉检测", "传感器采集", "边缘识别"],
    cooperation: "需求初筛 / 方案建议 / 服务商匹配",
    formType: "platformConsult",
    color: "#A78BFA",
  },
];

export const HARDWARE_CASES: HardwareCase[] = [
  {
    id: "case-vendor",
    type: "厂商案例",
    title: "工业视觉传感检测项目案例",
    owner: "第三方视觉方案商",
    device: "工业相机 + 边缘AI盒子",
    outcome: "用于产线缺陷识别和现场数据采集，适合沉淀为可复用的智能感知样板。",
    tags: ["智能感知", "工业制造", "案例待核验"],
    status: "案例待核验",
  },
  {
    id: "case-research",
    type: "教学科研成果",
    title: "高校边缘AI巡检样机",
    owner: "高校实验室 / 学生团队",
    device: "移动机器人 + 视觉模型 + 边缘推理",
    outcome: "可用于校企课题、成果路演、实验室共建和学生项目展示。",
    tags: ["成果转化", "边缘AI", "机器人"],
    status: "可提交合作",
  },
  {
    id: "case-user",
    type: "用户实践成果",
    title: "机器人视觉抓取 Demo",
    owner: "创客/学生团队",
    device: "机械臂 + 摄像头 + Python",
    outcome: "完成目标识别、坐标转换和抓取动作，可进入社区风采和硬件圈复盘。",
    tags: ["实践成果", "二开", "课程任务"],
    status: "可展示",
  },
  {
    id: "case-lab",
    type: "方案样板",
    title: "中职AI硬件实训室样板",
    owner: "Argi AI联合方案",
    device: "机器人套件 + AI视觉实验箱 + 边缘AI设备",
    outcome: "把设备、课程、竞赛、成果展示和厂商资源组合成学校可理解的方案。",
    tags: ["实验室共建", "教育科研", "方案样板"],
    status: "方案对接",
  },
];

export const CROSS_BOARD_LINKS = [
  { title: "硬件课程与实训", target: "AI学习", desc: "课程、实训营、认证路径归 AI学习。", icon: GraduationCap, color: "#60A5FA" },
  { title: "硬件圈与测评", target: "Argi AI社区", desc: "讨论、测评、活动、项目招募归社区。", icon: RadioTower, color: "#14D1A0" },
  { title: "模型与软件能力", target: "AI能力", desc: "模型、Agent、Workflow、API、Token 归 AI能力。", icon: Cpu, color: "#F59E0B" },
  { title: "二开指南与白皮书", target: "知识库", desc: "SDK、二开指南、白皮书、实验室方案资料进入知识库。", icon: Layers3, color: "#22D3EE" },
];

export const HARDWARE_ACTIONS: Record<HardwareActionType, HardwareActionDefinition> = {
  platformConsult: {
    type: "platformConsult",
    title: "硬件方案咨询",
    purpose: "记录你的使用场景和目标，便于稍后继续比较产品与方案。",
    submitLabel: "保存需求",
    output: ["需求摘要", "使用方向", "保存时间", "本地记录"],
    fields: [
      { name: "identity", label: "用户身份", type: "select", required: true, options: ["学校/机构", "企业", "园区", "厂商", "学生/创客", "个人用户"] },
      { name: "scenario", label: "需求方向", type: "select", required: true, options: ["机器人实践", "实验室建设", "AI算力部署", "智能感知", "消费硬件体验", "其他"] },
      { name: "budget", label: "预算阶段", type: "select", options: ["仅了解", "已有预算", "需要方案报价", "准备立项"] },
      { name: "city", label: "所在城市", type: "text", placeholder: "例如：深圳 / 上海 / 成都" },
      { name: "need", label: "需求描述", type: "textarea", required: true, placeholder: "填写想解决的问题、使用场景或合作方向" },
      { name: "contact", label: "联系方式（选填）", type: "text", placeholder: "仅在将来需要人工对接时填写" },
    ],
  },
  demoBooking: {
    type: "demoBooking",
    title: "体验资料 / 样机",
    purpose: "保存设备、体验目的、城市和时间，方便你后续比较；当前不会发起正式预约。",
    submitLabel: "保存体验偏好",
    output: ["产品名称", "体验目的", "城市", "期望时间"],
    fields: [
      { name: "product", label: "产品名称", type: "text", required: true, placeholder: "例如：人形机器人科研平台" },
      { name: "purpose", label: "体验目的", type: "select", required: true, options: ["课程实训", "实验室建设", "项目验证", "厂商合作", "个人体验"] },
      { name: "city", label: "所在城市", type: "text", placeholder: "用于整理你的使用场景" },
      { name: "time", label: "期望时间", type: "select", options: ["本周", "两周内", "一个月内", "时间可协商"] },
      { name: "contact", label: "联系方式（选填）", type: "text", placeholder: "仅在将来需要人工对接时填写" },
    ],
  },
  vendorOnboard: {
    type: "vendorOnboard",
    title: "厂商入驻",
    purpose: "先保存品牌、产品和公开资料，待平台正式开放入驻后可作为整理底稿。",
    submitLabel: "保存入驻资料",
    output: ["公司信息", "产品类型", "案例资料", "合作方式"],
    fields: [
      { name: "company", label: "公司名称", type: "text", required: true },
      { name: "product_type", label: "产品类型", type: "select", required: true, options: ["机器人", "实验室设备", "AI服务器/算力", "传感器/运维", "消费硬件", "服务/方案"] },
      { name: "material", label: "产品资料", type: "url", placeholder: "官网、资料页或产品手册链接" },
      { name: "case", label: "案例链接", type: "url", placeholder: "公开案例或客户项目链接" },
      { name: "cooperation", label: "合作方式", type: "select", options: ["公开收录", "合作入驻", "平台合作运营", "区域合作", "联合课程/活动"] },
      { name: "contact", label: "联系方式（选填）", type: "text" },
    ],
  },
  researchSubmit: {
    type: "researchSubmit",
    title: "高校成果提交",
    purpose: "保存高校、实验室和学生团队的成果信息，作为后续整理与提交的底稿。",
    submitLabel: "保存成果资料",
    output: ["学校/实验室", "成果名称", "技术方向", "样机状态", "合作方式"],
    fields: [
      { name: "lab", label: "学校/实验室", type: "text", required: true },
      { name: "achievement", label: "成果名称", type: "text", required: true },
      { name: "direction", label: "技术方向", type: "select", options: ["机器人", "边缘AI", "AI视觉", "传感器", "能源管理", "低空智能", "其他"] },
      { name: "prototype", label: "样机状态", type: "select", options: ["概念验证", "样机", "可演示", "可试点", "已产业化"] },
      { name: "ip", label: "知识产权状态", type: "select", options: ["论文", "专利", "软著", "未申请", "不确定"] },
      { name: "cooperation", label: "合作方式", type: "select", options: ["技术转让", "联合开发", "样机测试", "企业合作", "课题共建", "孵化展示"] },
      { name: "contact", label: "联系方式（选填）", type: "text" },
    ],
  },
  labConsult: {
    type: "labConsult",
    title: "实验室共建咨询",
    purpose: "记录实验室方向、学生规模、课程需求和设备需求，便于后续比较与整理。",
    submitLabel: "保存共建需求",
    output: ["机构信息", "实验室方向", "学生规模", "课程需求", "设备需求"],
    fields: [
      { name: "org", label: "学校/机构", type: "text", required: true },
      { name: "direction", label: "实验室方向", type: "select", required: true, options: ["机器人实验室", "边缘AI实验室", "AI视觉实验室", "低空智能实验室", "智能感知实验室", "综合AI硬件实验室"] },
      { name: "scale", label: "学生规模", type: "select", options: ["30人以内", "30-100人", "100-300人", "300人以上"] },
      { name: "course", label: "课程需求", type: "textarea", placeholder: "填写希望配套的课程、实训或竞赛方向" },
      { name: "equipment", label: "设备需求", type: "textarea", placeholder: "填写已有设备或希望补充的设备方向" },
      { name: "contact", label: "联系方式（选填）", type: "text" },
    ],
  },
  resourceAccess: {
    type: "resourceAccess",
    title: "获取资料",
    purpose: "选择你想看的资料类型；官方产品资料可直接打开，偏好会保存在此设备。",
    submitLabel: "保存资料偏好",
    output: ["资料类型", "收藏状态", "保存时间"],
    fields: [
      { name: "resource_type", label: "想获取的资料", type: "select", options: ["产品参数", "官方说明书", "开发资料", "官方视频", "应用案例", "实验室方案"] },
      { name: "goal", label: "使用目的", type: "select", options: ["了解产品", "项目选型", "课程设计", "研究验证", "采购准备", "合作咨询"] },
      { name: "contact", label: "邮箱或微信（选填）", type: "text", placeholder: "需要我们整理资料包时填写" },
    ],
  },
  vendorChannel: {
    type: "vendorChannel",
    title: "厂家频道 / 产品页",
    purpose: "保存你关注的厂家资料、产品方向与合作备注；目前不会向厂家发送信息。",
    submitLabel: "保存关注记录",
    output: ["厂家资料", "产品清单", "案例方向", "关注记录"],
    fields: [
      { name: "interest", label: "关注方向", type: "select", options: ["产品资料", "案例精选", "样机体验", "方案咨询", "采购合作", "代理合作"] },
      { name: "role", label: "用户身份", type: "select", options: ["学校/机构", "企业", "园区", "厂商", "学生/创客", "个人用户"] },
      { name: "note", label: "关注备注", type: "textarea", placeholder: "填写你想了解的产品、案例或合作方式" },
      { name: "contact", label: "联系方式（选填）", type: "text", placeholder: "仅在将来需要人工对接时填写" },
    ],
  },
  caseRating: {
    type: "caseRating",
    title: "提交实践案例",
    purpose: "补充你已完成的部署、教学或研发实践，便于其他用户判断适用场景。",
    submitLabel: "保存案例信息",
    output: ["案例信息", "适用场景", "联系偏好"],
    fields: [
      { name: "scenario", label: "应用场景", type: "text", required: true, placeholder: "例如：实验室搬运、视觉检测课程" },
      { name: "outcome", label: "实践结果", type: "textarea", placeholder: "简要说明设备、部署方式和实际收获" },
      { name: "identity", label: "提交身份", type: "select", options: ["学校/机构", "企业用户", "厂商", "学生/创客", "个人用户"] },
    ],
  },
};
