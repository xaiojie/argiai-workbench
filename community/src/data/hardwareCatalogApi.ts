import type { V2CatalogItem } from "./v2PageCatalog";

export type HardwareCatalogProduct = {
  id: string;
  slug: string;
  route: string;
  name: string;
  model: string;
  categoryLabel: string;
  productType: string;
  userTypes: string[];
  scenarios: string[];
  vendorName: string;
  sourceName: string;
  sourceUrl: string;
  materialAsOf: string;
  updatedAtLabel: string;
  detailVariant: "STANDARD" | "SIMPLE" | "SOLUTION";
  positioning: string;
  summary: string;
  suitableFor: string[];
  limitations: string[];
  parameters: Array<{ name: string; displayValue: string; missing: boolean }>;
  cooperationLabel: string;
  availabilityLabel: string;
  commercialNote: string;
  dataNature: "LOCAL_SYNTHETIC";
};

export const HARDWARE_CATEGORY_LABELS = [
  "具身智能与机器人",
  "AI算力硬件",
  "智能感知",
  "AI二开资源与生态",
  "AI消费硬件",
  "AI实验室建设",
];

const fallbackProducts: HardwareCatalogProduct[] = [
  {
    id: "hardware-g1",
    slug: "unitree-g1",
    route: "/hardware/products/unitree-g1",
    name: "Unitree G1 产品导览",
    model: "G1 / G1 EDU",
    categoryLabel: "具身智能与机器人",
    productType: "人形机器人",
    userTypes: ["个人", "开发者", "教育"],
    scenarios: ["机器人实训", "具身智能研究"],
    vendorName: "Unitree 公开资料",
    sourceName: "宇树官方产品页与开发文档",
    sourceUrl: "https://www.unitree.com/g1/",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "STANDARD",
    positioning: "用于了解人形机器人本体、运动控制、交互和二次开发边界的公开资料导览。",
    summary: "适合先判断是否值得继续做课程、实验室展示、具身智能研究或二开验证。",
    suitableFor: ["想了解人形机器人能力的学习者", "需要判断接口和安全边界的开发者", "规划机器人实训或展示的教育团队"],
    limitations: ["不代表厂商入驻、合作、在售或报价", "不同版本、选配和地区状态需以厂商当前资料为准"],
    parameters: [
      { name: "本体/形态", displayValue: "人形机器人", missing: false },
      { name: "运动与交互能力", displayValue: "公开资料可见基础运动与交互演示", missing: false },
      { name: "开发接口", displayValue: "待核验", missing: true },
      { name: "安全限制", displayValue: "需按厂商安全说明和现场条件确认", missing: false },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "本页只展示公开资料和咨询入口，不提供站内购买、付款或履约。",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    id: "hardware-jetson",
    slug: "jetson",
    route: "/hardware/products/jetson",
    name: "Jetson 开发平台导览",
    model: "Jetson 系列",
    categoryLabel: "AI算力硬件",
    productType: "边缘AI开发平台",
    userTypes: ["开发者", "企业", "教育"],
    scenarios: ["边缘推理", "机器人视觉"],
    vendorName: "NVIDIA 公开资料",
    sourceName: "NVIDIA Jetson公开资料",
    sourceUrl: "https://developer.nvidia.com/embedded-computing",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "STANDARD",
    positioning: "用于边缘AI、机器人视觉和本地推理原型验证的算力平台导览。",
    summary: "先判断算力、内存、功耗、接口、生态和部署条件是否匹配项目。",
    suitableFor: ["机器人视觉开发者", "需要端侧推理的团队", "AI硬件课程和实训团队"],
    limitations: ["具体型号参数、供货和价格需回到来源确认", "本页不代表平台销售或代理"],
    parameters: [
      { name: "芯片/算力", displayValue: "待核验", missing: true },
      { name: "显存/内存", displayValue: "待核验", missing: true },
      { name: "部署形态", displayValue: "边缘AI开发板/模组", missing: false },
      { name: "兼容环境", displayValue: "待核验", missing: true },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "仅用于选型参考；不显示采购成功或已对接。",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    id: "hardware-realsense",
    slug: "realsense",
    route: "/hardware/products/realsense",
    name: "RealSense 深度相机导览",
    model: "RealSense",
    categoryLabel: "智能感知",
    productType: "深度视觉传感器",
    userTypes: ["开发者", "企业"],
    scenarios: ["机器人感知", "空间测量"],
    vendorName: "Intel RealSense 公开资料",
    sourceName: "公开产品资料",
    sourceUrl: "https://www.intelrealsense.com/",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "SIMPLE",
    positioning: "用于判断深度视觉、空间测量和机器人感知方案是否可行的资料入口。",
    summary: "保留轻量详情：产品图、用途、接口、环境条件和来源状态。",
    suitableFor: ["机器人感知开发者", "需要空间测量能力的项目"],
    limitations: ["具体型号、驱动和生态状态需按来源复核"],
    parameters: [
      { name: "传感器类型", displayValue: "深度视觉", missing: false },
      { name: "精度/范围", displayValue: "待核验", missing: true },
      { name: "接口", displayValue: "待核验", missing: true },
      { name: "环境条件", displayValue: "待核验", missing: true },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "不代表平台可代购、交付或售后。",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    id: "hardware-jetbot",
    slug: "jetbot",
    route: "/hardware/products/jetbot",
    name: "JetBot 机器人学习套件",
    model: "JetBot",
    categoryLabel: "AI二开资源与生态",
    productType: "机器人学习套件",
    userTypes: ["个人", "教育", "开发者"],
    scenarios: ["机器人学习", "边缘推理"],
    vendorName: "开源生态公开资料",
    sourceName: "公开项目资料",
    sourceUrl: "https://jetbot.org/",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "SIMPLE",
    positioning: "用于机器人视觉、移动控制和边缘AI入门实践的开源学习资料。",
    summary: "重点判断教程、SDK、社区资料和版本兼容状态。",
    suitableFor: ["机器人入门学习者", "课程实验设计者"],
    limitations: ["开源资料版本和可获取套件需自行核验"],
    parameters: [
      { name: "开发板/套件", displayValue: "JetBot套件", missing: false },
      { name: "SDK/文档", displayValue: "公开资料", missing: false },
      { name: "许可", displayValue: "待核验", missing: true },
      { name: "版本兼容", displayValue: "待核验", missing: true },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "不显示购买、付款或课程完成结果。",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    id: "hardware-ai-lab",
    slug: "ai-lab-solution",
    route: "/hardware/products/ai-lab-solution",
    name: "高校 AI 实践实验室方案",
    model: "方案型",
    categoryLabel: "AI实验室建设",
    productType: "实验室建设方案",
    userTypes: ["教育", "企业"],
    scenarios: ["实验室建设", "机器人实训"],
    vendorName: "Argi 硬件方案编辑",
    sourceName: "本地合成方案样例",
    sourceUrl: "https://example.org/argi-hardware-lab",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "SOLUTION",
    positioning: "把算力、机器人、感知设备、开发环境、课程和安全运维组织成可比较的建设方案。",
    summary: "适合先判断目标、组件清单、实施条件、成本限制和服务边界。",
    suitableFor: ["计划建设AI实验室的学校", "需要硬件体验空间的园区或企业"],
    limitations: ["方案不是报价单", "实施前需人工确认场地、预算、运维和安全条件"],
    parameters: [
      { name: "方案目标", displayValue: "AI硬件教学与实训", missing: false },
      { name: "组件清单", displayValue: "算力、机器人、感知设备、课程环境", missing: false },
      { name: "实施条件", displayValue: "待核验", missing: true },
      { name: "服务范围", displayValue: "待核验", missing: true },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "只能形成咨询需求，不代表报价、合同或履约。",
    dataNature: "LOCAL_SYNTHETIC",
  },
  {
    id: "hardware-smart-glasses",
    slug: "smart-glasses",
    route: "/hardware/products/smart-glasses",
    name: "AI 智能眼镜资料导览",
    model: "Smart Glasses / AI Wearable",
    categoryLabel: "AI消费硬件",
    productType: "随身AI交互设备",
    userTypes: ["个人", "开发者"],
    scenarios: ["随身交互", "内容记录", "语音助手体验"],
    vendorName: "公开消费硬件资料",
    sourceName: "公开产品页与媒体资料",
    sourceUrl: "https://www.meta.com/smart-glasses/",
    materialAsOf: "2026-08-20",
    updatedAtLabel: "资料整理时间：2026-08-20",
    detailVariant: "SIMPLE",
    positioning: "用于判断智能眼镜、随身拍摄、语音交互和轻量助手体验是否适合个人或创作者场景。",
    summary: "重点查看佩戴体验、交互方式、隐私提示、续航和生态限制。",
    suitableFor: ["关注随身AI体验的个人用户", "想验证消费硬件交互的开发者", "需要轻量拍摄和记录工具的创作者"],
    limitations: ["具体地区、应用生态、隐私规范和可购买状态需回到来源确认", "本页不代表平台代理、合作、销售或售后"],
    parameters: [
      { name: "设备形态", displayValue: "智能眼镜", missing: false },
      { name: "交互方式", displayValue: "语音/触控/拍摄能力待来源复核", missing: false },
      { name: "续航", displayValue: "待核验", missing: true },
      { name: "隐私与合规限制", displayValue: "需按地区和使用场景确认", missing: false },
    ],
    cooperationLabel: "未核验合作",
    availabilityLabel: "不可直接交易",
    commercialNote: "仅用于资料导览和对比，不提供站内购买、付款、履约或售后。",
    dataNature: "LOCAL_SYNTHETIC",
  },
];

export function hardwareCatalogForRoute(route: string): HardwareCatalogProduct | undefined {
  return fallbackProducts.find((item) => item.route === route);
}

export function hardwareCatalogForCatalogItem(item: V2CatalogItem): HardwareCatalogProduct | undefined {
  return fallbackProducts.find((product) => product.route === item.route || product.id === item.id);
}

export function allHardwareCatalogProducts(): HardwareCatalogProduct[] {
  return fallbackProducts;
}

export function hardwareCompareRows(items: V2CatalogItem[]) {
  const products = items.map(hardwareCatalogForCatalogItem).filter((v): v is HardwareCatalogProduct => Boolean(v)).slice(0, 4);
  const fields = Array.from(new Set(products.flatMap((product) => product.parameters.map((parameter) => parameter.name))));
  return {
    products,
    rows: fields.map((field) => ({
      field,
      values: products.map((product) => product.parameters.find((parameter) => parameter.name === field) ?? { name: field, displayValue: "待核验", missing: true }),
    })),
  };
}
