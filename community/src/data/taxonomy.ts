/**
 * v8.39 AI 能力固定分类体系（口径基线 V1.2「能力分类固定体系」）
 *
 * 用户原则：先按对标平台定一套**固定体系**，落好之后再由用户调整。
 * 对标依据：
 *   - 模型类别 ← OpenRouter / LMArena / Artificial Analysis 的类别划分
 *   - 工具用途 ← Toolify / There's An AI For That 的目录分类
 *   - Agent 与工作流 ← n8n / Zapier / Dify 模板库的场景分类
 * 约束：
 *   1. 前台 chips 只渲染这里定义的固定集（不按数据聚合漂移）；
 *   2. 每条内容的主分类（tags[0]）必须落在固定集内，其余标签可作补充；
 *   3. 体系调整=改这里 + 后台 taxonomy_dict 同步，**不改渲染代码**。
 */

/** 模型能力类别（10 类） */
export const MODEL_CATEGORIES = [
  "通用对话",
  "推理与数学",
  "代码",
  "长文本与文档",
  "多模态理解",
  "图像生成",
  "视频生成",
  "语音与音频",
  "检索与联网",
  "开源可私有化",
] as const;

/** 工具用途（10 类，含「记忆与知识」） */
export const TOOL_USAGES = [
  "写作与文档",
  "演示与表格",
  "图片与设计",
  "视频与音频",
  "编程与开发",
  "效率与自动化",
  "数据与标注",
  "营销与运营",
  "教育与学习",
  "记忆与知识",
] as const;

/** Agent 与工作流的场景类别（6 类） */
export const WORKFLOW_KINDS = [
  "内容生产",
  "数据处理",
  "办公协同",
  "客户服务",
  "研发流程",
  "多智能体",
] as const;

/** 场景方案行业（10 类，单选或多选标签） */
export const INDUSTRIES = [
  "教育",
  "医疗健康",
  "制造",
  "交通物流",
  "零售电商",
  "金融",
  "文化传媒",
  "农业",
  "政务公共服务",
  "企业服务",
] as const;

/** 数据集类型（6 类） */
export const DATASET_TYPES = [
  "文本",
  "图片",
  "音频",
  "视频",
  "多模态",
  "结构化数据",
] as const;

/** 硬件方向（6 类） */
export const HARDWARE_DIRECTIONS = [
  "机器人",
  "智能穿戴",
  "电脑与边缘算力",
  "开发板与套件",
  "传感器与配件",
  "其他",
] as const;

/** v8.42 作品题材（8 类，阿吉创作·作品库「题材」筛选行）。
 *  讨论稿 V1.4：题材走固定分类体系不新增键；对应电影分类类比中的
 *  「动作片/文艺片」层，与体裁（漫剧/小说/剧本）、形态（4 子类）分层 */
export const WORK_THEMES = [
  "科幻",
  "校园",
  "都市",
  "机器人",
  "悬疑",
  "成长",
  "文化",
  "纪录",
] as const;

/** 按路由返回该列表页的固定分类集（WayList 的 tagPool 数据源） */
export function fixedCategoriesFor(route: string): readonly string[] | null {
  switch (route) {
    case "/capabilities/models":
      return MODEL_CATEGORIES;
    case "/capabilities/tools":
      return TOOL_USAGES;
    case "/capabilities/workflows":
      return WORKFLOW_KINDS;
    case "/capabilities/solutions":
      return INDUSTRIES;
    case "/capabilities/datasets":
      return DATASET_TYPES;
    case "/hardware/products":
    case "/hardware/reviews":
    case "/hardware/tutorials":
    case "/hardware/vendors":
      return HARDWARE_DIRECTIONS;
    case "/creation/works":
      return WORK_THEMES;
    default:
      return null;
  }
}
