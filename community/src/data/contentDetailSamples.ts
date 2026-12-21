export type ContentDetailKind = "article" | "video" | "event" | "document" | "project" | "work";

export interface ContentDetailSample {
  kind: ContentDetailKind;
  route: string;
  eyebrow: string;
  label: string;
  title: string;
  summary: string;
  cover: string;
  author: string;
  publishedAt: string;
  readLabel: string;
  tags: string[];
  body: { heading?: string; text: string }[];
  facts: { label: string; value: string }[];
  chapters?: { time: string; title: string; active?: boolean }[];
  assets?: { label: string; value: string }[];
}

export const CONTENT_DETAIL_SAMPLES: ContentDetailSample[] = [
  {
    kind: "article", route: "/community/daily/ai-workplace-2026", eyebrow: "ARGI AI 日报", label: "今日头条",
    title: "2026 AI应用正在从工具尝鲜进入岗位能力",
    summary: "当 AI 开始进入日常工作流程，真正的差异不再是会不会使用工具，而是能否把工具、知识与交付结果组织成稳定的工作方式。",
    cover: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1600&h=900&fit=crop", author: "Argi AI日报编辑部", publishedAt: "2026年7月14日", readLabel: "约 5 分钟", tags: ["AI岗位", "Agent", "企业应用"],
    body: [
      { text: "这是一篇用于展示日报阅读体验的示例内容。它不替代真实新闻报道，但完整呈现了未来日报应有的阅读结构：观点、来源、关联内容与可继续行动的入口。" },
      { heading: "从单点工具到工作流", text: "越来越多团队不再把生成式 AI 当作一次性的灵感工具，而是把它放进信息检索、内容初稿、数据整理与客户沟通的连续环节。衡量价值的标准，也从一次生成的效果转向能否减少重复工作、让交付更可复用。" },
      { heading: "岗位能力正在被重新描述", text: "新的岗位说明往往同时出现业务理解、工具组合和结果判断三类要求。对学习者而言，最有价值的不是堆叠工具清单，而是完成一条可复盘的真实任务链：明确目标、准备资料、调用工具、检查结果并留下过程记录。" },
      { heading: "今天可以带走什么", text: "先挑一个每周都会重复的工作任务，为它写下输入、步骤、输出和检查标准。再用一项 AI 工具替换其中最耗时的一步。形成可重复的方法，才是工具开始产生积累的时刻。" },
    ],
    facts: [{ label: "内容来源", value: "Argi AI日报编辑部 · 示例内容" }, { label: "更新", value: "2026年7月14日" }, { label: "适合阅读", value: "正在建立 AI 工作流的学习者与团队" }],
    assets: [{ label: "相关阅读", value: "Agent 工具使用手册" }, { label: "关联机会", value: "企业知识库 Agent 原型共建" }],
  },
  {
    kind: "video", route: "/community/video/agent-workflow-live", eyebrow: "ARGI AI 传媒", label: "视频内容",
    title: "把一个内容选题变成可复用的 AI 工作流",
    summary: "从选题拆解、资料整理到成片检查，展示一条面向内容团队的工作流示例。",
    cover: "https://images.unsplash.com/photo-1536240478700-b869070f9279?w=1600&h=900&fit=crop", author: "Argi AI 创作组", publishedAt: "2026年7月12日", readLabel: "24 分钟", tags: ["AI视频", "工作流", "内容生产"],
    body: [{ text: "示例回放页应把观看本身放在首位。视频下方只保留必要的要点、章节、资料与来源，不把视频内容挤进通用说明抽屉。" }, { heading: "本期要点", text: "先确定交付标准，再安排工具。每一个环节都要留下可检查的输入与输出，才能在下一次项目中复用。" }],
    facts: [{ label: "形式", value: "直播回放 · 示例视频" }, { label: "适合人群", value: "内容创作者、栏目团队、运营人员" }, { label: "资料", value: "工作流清单与检查表" }],
    chapters: [{ time: "00:00", title: "问题与目标", active: true }, { time: "04:28", title: "选题资料如何整理" }, { time: "10:16", title: "脚本与画面协作" }, { time: "17:42", title: "交付前的检查" }],
    assets: [{ label: "配套资料", value: "内容工作流检查表" }, { label: "关联阅读", value: "AI短片挑战赛作品观察" }],
  },
  {
    kind: "event", route: "/community/activity/ai-short-film-review", eyebrow: "ARGI AI 活动", label: "活动回放",
    title: "AI短片挑战赛：从创作提示到作品复盘",
    summary: "一场围绕创作方法、作品评审和实践问题的活动回放示例。",
    cover: "https://images.unsplash.com/photo-1485846234645-a62644f84728?w=1600&h=900&fit=crop", author: "Argi AI 活动组", publishedAt: "2026年7月13日", readLabel: "活动已结束", tags: ["AI短片", "活动回放", "创作复盘"],
    body: [{ text: "活动详情应先回答四件事：这是什么活动、谁适合参加、能看到什么、现在可以做什么。结束后的页面要自然转为回放和资料，而不是继续显示报名状态。" }, { heading: "活动收获", text: "参与者可以看到选题如何从一句概念发展为镜头表、提示词与成片检查清单，也能看到常见问题的修正方式。" }],
    facts: [{ label: "活动时间", value: "2026年7月13日 19:30" }, { label: "参与形式", value: "线上直播 · 已结束" }, { label: "面向对象", value: "AI视频创作者与内容团队" }],
    chapters: [{ time: "00:00", title: "活动开场" }, { time: "08:15", title: "选题与脚本" }, { time: "26:40", title: "作品点评" }, { time: "48:10", title: "提问与资料说明" }],
    assets: [{ label: "回放资料", value: "活动讲义" }, { label: "活动成果", value: "AI短片挑战赛精选作品" }],
  },
  {
    kind: "document", route: "/community/knowledge/agent-playbook", eyebrow: "ARGI AI 知识", label: "实践文档",
    title: "Agent 工具使用手册：从任务拆分到结果检查",
    summary: "面向初学者的实践文档示例，使用目录、版本和关联资料组织可持续更新的知识内容。",
    cover: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1600&h=900&fit=crop", author: "Argi AI 知识共建组", publishedAt: "2026年7月10日", readLabel: "文档 · V0.1", tags: ["Agent", "实践指南", "工作流"],
    body: [{ text: "知识页不应只是跳转入口。站内页至少给出可执行的核心方法、目录、更新时间和资料范围；当完整资料在外部知识库时，也要让用户清楚会打开什么。" }, { heading: "第一步：描述可交付结果", text: "不要从工具名称开始。先说明希望得到的结果、已有资料、限制条件和检查标准，再让 Agent 协助拆分任务。" }, { heading: "第二步：保留人工检查", text: "Agent 适合处理重复整理和初稿生成，但涉及事实、版权、隐私、客户承诺时，必须设置人工检查点。" }],
    facts: [{ label: "当前版本", value: "V0.1 · 2026年7月10日更新" }, { label: "阅读范围", value: "入门方法与实践检查表" }, { label: "维护方式", value: "内容共建组定期更新" }],
    assets: [{ label: "下载资料", value: "任务拆分检查表" }, { label: "关联课程", value: "Agent 实践路径" }],
  },
  {
    kind: "project", route: "/community/project/knowledge-agent-pilot", eyebrow: "ARGI AI OPC", label: "共创项目",
    title: "企业知识库 Agent 原型共建",
    summary: "为内部文档问答、报告生成和流程自动化搭建可验证的原型，寻找具备案例经验的共创伙伴。",
    cover: "https://images.unsplash.com/photo-1551434678-e076c223a692?w=1600&h=900&fit=crop", author: "项目发起方 · 示例", publishedAt: "2026年7月14日", readLabel: "征集中", tags: ["Agent", "知识库", "企业应用"],
    body: [{ text: "项目页的核心不是介绍平台，而是帮助用户判断自己是否匹配。范围、交付、协作方式和申请条件要在申请之前说清楚。" }, { heading: "项目目标", text: "完成一个可演示的知识问答与报告生成原型，并留下资料边界、提示词结构、验证样本与交接说明。" }, { heading: "希望的合作方式", text: "优先寻找有企业知识库、流程自动化或 Agent 产品经验的个人或小团队。申请时只需说明相关案例和可投入时间。" }],
    facts: [{ label: "项目周期", value: "4–6 周 · 示例" }, { label: "合作方式", value: "项目制共创" }, { label: "适合角色", value: "Agent 开发者 / 自动化顾问 / 产品经理" }],
    assets: [{ label: "项目资料", value: "需求说明与交付清单" }, { label: "申请准备", value: "案例链接、能力标签、可投入时间" }],
  },
  {
    kind: "work", route: "/creation/work/city-breath", eyebrow: "ARGI AI 创作", label: "作品案例",
    title: "城市的呼吸：一支 AI 影像短片的创作过程",
    summary: "从城市观察到分镜、画面生成与剪辑节奏，呈现一件作品应有的媒体、作者署名和创作记录。",
    cover: "https://images.unsplash.com/photo-1519608487953-e999c86e7454?w=1600&h=900&fit=crop", author: "林然 · 创作者示例", publishedAt: "2026年7月9日", readLabel: "影像短片 · 02:18", tags: ["AI影像", "短片", "创作案例"],
    body: [{ text: "作品页要把作品本身放在前面。简介之后，用户能看到作者、使用工具、创作过程、授权信息和下一步的联系入口。" }, { heading: "创作说明", text: "作品以城市夜行时的光线变化为线索，先用文字建立画面情绪，再按镜头节奏生成和筛选素材，最后通过剪辑保留呼吸感。" }, { heading: "版权与署名", text: "本页的作者、素材和授权信息均为示例。正式发布时，每件作品必须明确作者、素材来源、可分享范围和联系方式。" }],
    facts: [{ label: "创作者", value: "林然 · 创作者示例" }, { label: "创作工具", value: "文生图、视频生成、剪辑工具" }, { label: "授权说明", value: "仅用于界面演示，不可转载" }],
    assets: [{ label: "作品素材", value: "主视觉与分镜节选" }, { label: "创作过程", value: "从选题到成片的工作流记录" }],
  },
];

export const getContentDetailSample = (pathname: string) => CONTENT_DETAIL_SAMPLES.find((item) => pathname.endsWith(item.route));
