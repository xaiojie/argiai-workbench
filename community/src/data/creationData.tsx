import { type PageNavTab } from "../components/PageNav";

export const CREATION_TABS: PageNavTab[] = [
  {
    id: "discover", label: "发现作品",
    children: [
      { id: "works", label: "作品浏览", desc: "按作品类型找灵感", children: [{ id: "novel", label: "小说与故事" }, { id: "short-drama", label: "剧本与短剧" }, { id: "video", label: "视频作品" }, { id: "music", label: "音乐与声音" }, { id: "digital-human", label: "数字人 IP" }, { id: "visual", label: "视觉作品" }] },
      { id: "materials", label: "创作素材", desc: "可引用和授权的素材", children: [{ id: "image", label: "图片与视觉素材" }, { id: "footage", label: "视频片段" }, { id: "audio", label: "声音与配乐" }, { id: "script", label: "文本与脚本" }, { id: "template", label: "模板与提示词" }] },
      { id: "curated", label: "精选作品", desc: "编辑收录" },
      { id: "topics", label: "文化专题", desc: "围绕主题创作" },
      { id: "rising", label: "新锐作者", desc: "从作品认识作者" },
  ],
  },
  {
    id: "start", label: "开始创作",
    children: [
      { id: "choose", label: "选择作品类型", desc: "从一种成品开始", children: [{ id: "story", label: "小说与故事" }, { id: "script", label: "剧本与短剧" }, { id: "video", label: "视频作品" }, { id: "music", label: "音乐与声音" }, { id: "digital-human", label: "数字人 IP" }, { id: "culture", label: "视觉作品" }] },
      { id: "templates", label: "创作模板", desc: "带着准备清单开始", children: [{ id: "story-outline", label: "故事大纲" }, { id: "short-video", label: "短片分镜" }, { id: "music-plan", label: "音乐企划" }, { id: "character-plan", label: "角色设定" }] },
    ],
  },
  {
    id: "projects", label: "我的项目",
    children: [
      { id: "my-projects", label: "进行中的项目", desc: "沿五步继续推进" },
      { id: "drafts", label: "草稿与版本", desc: "随时回来继续" },
      { id: "assets", label: "项目资料", desc: "素材、链接和文件", children: [{ id: "source", label: "来源与参考" }, { id: "asset", label: "创作素材" }, { id: "output", label: "成品与导出" }] },
    ],
  },
  {
    id: "resources", label: "素材与工具",
    children: [
      { id: "my-assets", label: "我的素材", desc: "整理自己的创作资料", children: [{ id: "reference", label: "来源与参考" }, { id: "created", label: "已创作素材" }, { id: "export", label: "成品与导出" }] },
      { id: "writing", label: "写作与剧本", desc: "把想法变成结构", children: [{ id: "outline", label: "大纲与人物" }, { id: "script", label: "分镜与脚本" }] },
      { id: "visual", label: "视觉设计", desc: "概念、海报和素材", children: [{ id: "concept", label: "概念视觉" }, { id: "poster", label: "海报与封面" }] },
      { id: "video", label: "视频与短剧", desc: "从分镜到成片", children: [{ id: "storyboard", label: "镜头规划" }, { id: "edit", label: "剪辑与成片" }] },
      { id: "audio", label: "音乐与配音", desc: "声音、配乐与人声", children: [{ id: "music", label: "音乐创作" }, { id: "voice", label: "配音与旁白" }] },
      { id: "character", label: "数字人与角色", desc: "角色形象与表达", children: [{ id: "profile", label: "角色档案" }, { id: "performance", label: "口播与演绎" }] },
    ],
  },
  {
    id: "publish", label: "发布与合作",
    children: [
      { id: "publish-work", label: "发布作品", desc: "决定如何被看见" },
      { id: "rights", label: "署名与使用范围", desc: "明确作品归属" },
      { id: "share", label: "分享与分发", desc: "带着出处分享" },
      { id: "collaboration", label: "共创与合作", desc: "寻找合适的伙伴" },
    ],
  },
];

export type ContentType =
  | "故事 / 小说"
  | "剧本 / 分集大纲"
  | "AI 短剧 / 视频"
  | "AI 音乐 / 声音"
  | "数字人 IP"
  | "文化视觉"
  | "专题项目";

export const CONTENT_TYPE_OPTIONS: Array<{
  id: string;
  label: ContentType;
  shortLabel: string;
  startHint: string;
  primaryTask: string;
  assetHint: string;
  tone: "teal" | "violet" | "blue" | "amber";
}> = [
  { id: "story", label: "故事 / 小说", shortLabel: "故事", startHint: "从选题、世界观或人物开始", primaryTask: "开始故事项目", assetHint: "选题、设定、章节大纲与正文", tone: "violet" },
  { id: "script", label: "剧本 / 分集大纲", shortLabel: "剧本", startHint: "先明确分集、场景和角色", primaryTask: "继续剧本任务", assetHint: "分集、场景、对白与分镜脚本", tone: "teal" },
  { id: "video", label: "AI 短剧 / 视频", shortLabel: "视频", startHint: "从分镜或第一个镜头开始", primaryTask: "生成分镜任务", assetHint: "视频片段、成片链接与封面", tone: "blue" },
  { id: "music", label: "AI 音乐 / 声音", shortLabel: "音乐", startHint: "从歌词、情绪或配乐 brief 开始", primaryTask: "制作音乐任务", assetHint: "音频链接、歌词与封面", tone: "amber" },
  { id: "digital-human", label: "数字人 IP", shortLabel: "数字人", startHint: "先完成角色设定和表达方式", primaryTask: "完善角色档案", assetHint: "角色档案、形象与声音链接", tone: "teal" },
  { id: "culture", label: "文化视觉", shortLabel: "文化视觉", startHint: "从主题研究和视觉概念开始", primaryTask: "生成视觉任务", assetHint: "概念图、海报与图文链接", tone: "violet" },
  { id: "challenge", label: "专题项目", shortLabel: "专题", startHint: "先阅读专题说明与作品资料要求", primaryTask: "进入专题并新建项目", assetHint: "关联项目、作品与资料记录", tone: "blue" },
];

export type CreationTemplate = {
  id: string;
  label: string;
  contentType: ContentType;
  suitedFor: string;
  preparation: string;
  output: string;
  estimate: string;
  firstTask: string;
};

export const CREATION_TEMPLATES: CreationTemplate[] = [
  { id: "story-outline", label: "故事大纲", contentType: "故事 / 小说", suitedFor: "需要先理清世界观、人物与主线的故事创作", preparation: "一句话主题、主角动机、一个冲突或场景", output: "世界观摘要、人物关系和章节大纲", estimate: "约 20–30 分钟完成第一版", firstTask: "写下主角、目标和第一个冲突" },
  { id: "short-video", label: "短片分镜", contentType: "AI 短剧 / 视频", suitedFor: "准备做预告、短片或一支完整视频", preparation: "主题、时长、参考画面与核心台词", output: "镜头顺序、画面说明和声音提示", estimate: "约 30–45 分钟完成第一版", firstTask: "确定第一镜的画面和时长" },
  { id: "music-plan", label: "音乐企划", contentType: "AI 音乐 / 声音", suitedFor: "为影像、角色或独立作品整理声音方向", preparation: "情绪关键词、时长、参考歌曲或使用场景", output: "声音方向、段落结构与歌词或旁白要点", estimate: "约 20 分钟完成第一版", firstTask: "写下想让听众感到的三种情绪" },
  { id: "character-plan", label: "角色设定", contentType: "数字人 IP", suitedFor: "建立可持续表达的数字角色或人物 IP", preparation: "角色身份、受众、外观参考和表达目标", output: "角色档案、语言风格和首条表达内容", estimate: "约 30 分钟完成第一版", firstTask: "确定角色的一句话自我介绍" },
];

export type CreationProject = {
  id: string;
  title: string;
  contentType: ContentType;
  description: string;
  stage: "想法" | "进行中" | "准备发布";
  visibility: "私有" | "仅成员" | "公开";
  currentStep?: number;
  templateId?: string;
  templateName?: string;
  createdAt: string;
  updatedAt: string;
};

export type CreationDraft = {
  entryTitle: string;
  title: string;
  description: string;
  source: string;
  authorName?: string;
  coAuthors?: string;
  sourceNote?: string;
  contentType?: ContentType;
  licenseScope?: "仅展示" | "允许推荐" | "允许外部分发" | "允许共创改编" | "允许商业洽谈";
  visibility?: "私有" | "仅成员" | "公开" | "链接可见";
  aiDisclosure?: "AI 辅助创作" | "AI 生成主导" | "人工主导 + AI 辅助";
  savedAt: string;
};

export type PublishedWork = {
  id: string;
  title: string;
  contentType: ContentType;
  cultureTheme: string;
  summary: string;
  authorName: string;
  coverAssetId?: string;
  coverSource?: string;
  workUrl: string;
  aiDisclosure: string;
  licenseScope: string;
  visibility: "公开" | "链接可见";
  curationLabel?: "精选" | "专题收录" | "新锐推荐" | "荣誉入选";
};

/**
 * Visual preview cards. The invited authors' real materials replace these rows
 * one by one without changing the page or interaction structure.
 */
export const CURATED_WORKS: PublishedWork[] = [
  { id: "preview-culture-city", title: "赛博都市：文生图工作流实录", contentType: "文化视觉", cultureTheme: "未来社会", summary: "从城市夜景的色彩、字体与叙事氛围开始，整理一组可持续扩展的视觉实验。", authorName: "陈望", coverSource: "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?w=1200&h=720&fit=crop", workUrl: "#preview-culture-city", aiDisclosure: "AI 辅助创作", licenseScope: "仅展示", visibility: "公开", curationLabel: "精选" },
  { id: "preview-short-drama", title: "迷失数字城：第一支预告", contentType: "AI 短剧 / 视频", cultureTheme: "城市青年", summary: "一段关于记忆、城市与数字分身的短剧预告，从分镜脚本开始推进。", authorName: "陆青", coverSource: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&h=720&fit=crop", workUrl: "#preview-short-drama", aiDisclosure: "AI 生成主导", licenseScope: "允许推荐", visibility: "公开", curationLabel: "专题收录" },
  { id: "preview-music", title: "城市节奏 Vol.1", contentType: "AI 音乐 / 声音", cultureTheme: "人文科技", summary: "以城市通勤、夜雨和电子脉冲为线索，尝试一组可用于影像的声音草图。", authorName: "许音", coverSource: "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=1200&h=720&fit=crop", workUrl: "#preview-music", aiDisclosure: "人工主导 + AI 辅助", licenseScope: "仅展示", visibility: "公开" },
  { id: "preview-character", title: "晨曦：一个数字角色的表达练习", contentType: "数字人 IP", cultureTheme: "未来社会", summary: "从角色语言、视觉形象到第一段口播，探索数字角色如何形成稳定表达。", authorName: "林叙", coverSource: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&h=720&fit=crop", workUrl: "#preview-character", aiDisclosure: "AI 辅助创作", licenseScope: "允许推荐", visibility: "公开", curationLabel: "新锐推荐" },
  { id: "preview-story", title: "山海夜航：世界观与人物设定", contentType: "故事 / 小说", cultureTheme: "中国神话", summary: "将传统神话里的山海意象放进一座夜行城市，先建立人物关系与第一章大纲。", authorName: "周然", coverSource: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=1200&h=720&fit=crop", workUrl: "#preview-story", aiDisclosure: "AI 辅助创作", licenseScope: "仅展示", visibility: "公开" },
  { id: "preview-script", title: "一万次日落：分集剧本练习", contentType: "剧本 / 分集大纲", cultureTheme: "地方记忆", summary: "围绕一座小城的旧照片展开分集叙事，整理人物、场景和镜头节奏。", authorName: "苏禾", coverSource: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=1200&h=720&fit=crop", workUrl: "#preview-script", aiDisclosure: "人工主导 + AI 辅助", licenseScope: "仅展示", visibility: "公开" },
];

export const CREATION_STORAGE = {
  project: "argiai.creation.project",
  draft: "argiai.creation.draft",
  likedWorks: "argiai.creation.likedWorks",
  savedWorks: "argiai.creation.savedWorks",
  followedAuthors: "argiai.creation.followedAuthors",
} as const;

export const LICENSE_OPTIONS = ["仅展示", "允许推荐", "允许外部分发", "允许共创改编", "允许商业洽谈"] as const;
export const VISIBILITY_OPTIONS = ["私有", "仅成员", "公开", "链接可见"] as const;
export const AI_DISCLOSURE_OPTIONS = ["AI 辅助创作", "AI 生成主导", "人工主导 + AI 辅助"] as const;
