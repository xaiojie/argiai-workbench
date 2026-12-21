import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Flag,
  MapPin,
  MessageCircle,
  Share2,
  ShieldCheck,
  ThumbsUp,
  Users,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type CommunityKind =
  | "daily"
  | "event"
  | "space"
  | "opcProject"
  | "circle"
  | "cocreation"
  | "knowledge"
  | "opportunity"
  | "assignment";

type DetailBlock = {
  title: string;
  description: string;
  items: string[];
  tone?: "plain" | "accent";
};

type CommunityDetailContract = {
  kind: CommunityKind;
  label: string;
  introTitle: string;
  blocks: DetailBlock[];
  primaryLabel: string;
  primaryRoute?: string;
  secondaryLabel: string;
  statusNote: string;
};

const DAILY_STORIES = [
  {
    title: "从想法到首个可用 AI 产品",
    summary: "一门面向初学者的课程，讲清用户问题、原型验证和首个可用版本。",
    source: "林夏 · 独立讲师",
    tags: ["课程", "产品", "入门"],
    relatedRoute: "/learning/courses/d2l",
    relatedLabel: "相关课程",
  },
  {
    title: "AI 校园实践夜开放参与",
    summary: "高校学生、讲师和项目团队围绕作品、课程与真实实践进行线下交流。",
    source: "Argi 社区活动运营",
    tags: ["活动", "高校", "深圳"],
    relatedRoute: "/community/events/campus-night",
    relatedLabel: "相关活动",
  },
  {
    title: "人形机器人进入高校实验室前要看什么",
    summary: "从场地、安全、维护、课程目标和二开资源判断设备是否适合。",
    source: "Argi 硬件编辑",
    tags: ["硬件", "高校", "选型"],
    relatedRoute: "/hardware/reviews/g1-campus",
    relatedLabel: "相关硬件",
  },
];

const contractFor = (config: V2PageConfig): CommunityDetailContract => {
  const route = config.route;
  if (route.startsWith("/community/daily/"))
    return {
      kind: "daily",
      label: "Argi 日报",
      introTitle: "日报导读",
      blocks: [],
      primaryLabel: "分享本期日报",
      secondaryLabel: "收藏本期",
      statusNote: "分享只生成本期链接；外部原文以来源页面为准。",
    };
  if (route.startsWith("/community/events/"))
    return {
      kind: "event",
      label: "社区活动",
      introTitle: "活动介绍",
      blocks: [
        {
          title: "时间与地点",
          description: "先看清活动何时、在哪里以及采用什么形式。",
          items: [
            "2026 年 8 月 · 具体日期以活动通知为准",
            "深圳 · 线下交流",
            "报名后接收活动变更通知",
          ],
          tone: "accent",
        },
        {
          title: "活动议程",
          description: "围绕作品展示、课程交流和项目机会安排现场内容。",
          items: [
            "主题分享与真实案例",
            "学生作品和团队展示",
            "自由交流与合作连接",
          ],
        },
        {
          title: "嘉宾",
          description: "查看嘉宾的公开身份、所属方向和参与环节。",
          items: [
            "林夏｜独立讲师｜主题分享（示例人物）",
            "周远｜高校实践团队主理人｜作品交流（示例人物）",
            "陈默｜AI 产品从业者｜项目点评（示例人物）",
          ],
        },
      ],
      primaryLabel: "查看参与方式",
      primaryRoute:
        route === "/community/events/campus-night"
          ? "/community/events/campus-night/apply"
          : undefined,
      secondaryLabel: "收藏活动",
      statusNote:
        "参与方式可能是站内报名、外部报名或无需报名；最终状态以活动详情和发起方通知为准。",
    };
  const isCocreationRoute =
    route.startsWith("/community/co-creation/") ||
    [
      "/community/co-creation/short-drama",
      "/community/co-creation/campus-lab",
      "/community/co-creation/ip-archive",
      "/community/co-creation/film-review",
    ].includes(route);
  if (route.startsWith("/community/opc/") && config.item?.type === "OPC项目")
    return {
      kind: "opcProject",
      label: "OPC 项目",
      introTitle: "项目介绍",
      blocks: [],
      primaryLabel: "申请参与项目",
      primaryRoute: `${route}/apply`,
      secondaryLabel: "收藏项目",
      statusNote: "申请资料保存在此设备，不会自动发送给项目方。",
    };
  if (route.startsWith("/community/opc/") && !isCocreationRoute)
    return {
      kind: "space",
      label: "OPC 空间",
      introTitle: "空间介绍",
      blocks: [
        {
          title: "空间资源",
          description: "展示空间能实际连接的场地、人物、内容和项目资源。",
          items: [
            "城市或主题实践场景",
            "讲师、团队与合作伙伴",
            "课程、活动、硬件和作品资源",
          ],
          tone: "accent",
        },
        {
          title: "近期项目",
          description: "项目是空间运转的核心，不把空间做成静态介绍页。",
          items: [
            "公开活动与主题交流",
            "内容共建与实践项目",
            "正在招募的协作角色",
          ],
        },
        {
          title: "主理方",
          description: "说明谁负责运营、如何联系和当前审核状态。",
          items: [
            "主理人或管理团队",
            "所在城市或服务主题",
            "空间规则与责任边界",
          ],
        },
        {
          title: "参与方式",
          description: "用户先看清项目和规则，再决定加入或申请合作。",
          items: [
            "关注空间公开动态",
            "报名具体活动或项目",
            "提交加入或合作申请",
          ],
        },
      ],
      primaryLabel: "申请加入空间",
      primaryRoute: `${route}/apply`,
      secondaryLabel: "关注空间",
      statusNote:
        "申请只代表提交资料；是否加入、参与何种项目，以主理方处理结果为准。",
    };
  if (route.startsWith("/community/circles/"))
    return {
      kind: "circle",
      label: "兴趣圈",
      introTitle: "圈子定位",
      blocks: [
        {
          title: "圈子公告",
          description: "主理人发布当前主题、活动安排和重要变化。",
          items: [
            "本周讨论主题",
            "近期线上或线下活动",
            "成员需要关注的规则变化",
          ],
          tone: "accent",
        },
        {
          title: "正在发生",
          description: "用内容和活动体现圈子，不用空信息流替代运营。",
          items: [
            "成员公开内容与讨论",
            "相关课程、作品和工具",
            "近期活动与共创项目",
          ],
        },
        {
          title: "主理人与成员",
          description: "展示主理方、成员构成和公开贡献。",
          items: ["主理人介绍", "成员兴趣与专业方向", "优秀内容和参与者"],
        },
        {
          title: "加入规则",
          description: "不同圈子可配置开放加入、申请加入或受邀加入。",
          items: [
            "同意圈子规则",
            "选择公开的个人资料",
            "随时查看退出和内容归属说明",
          ],
        },
      ],
      primaryLabel: "申请加入",
      primaryRoute: `${route}/apply`,
      secondaryLabel: "关注圈子",
      statusNote:
        "圈子内容、权益和退出方式由具体圈子说明；申请提交不等于已经加入。",
    };
  if (isCocreationRoute)
    return {
      kind: "cocreation",
      label: "共创项目",
      introTitle: "共创目标",
      blocks: [
        {
          title: "最终要做成什么",
          description: "先呈现共同目标和可交付成果，再展示招募信息。",
          items: [
            "一个可公开查看的项目结果",
            "参与者贡献和署名关系",
            "素材、版本与权利说明",
          ],
          tone: "accent",
        },
        {
          title: "协作分工",
          description: "固定工作室或临时团队都按本项目的实际贡献建立关系。",
          items: [
            "作者与内容策划",
            "视觉、声音与技术实现",
            "项目组织、审核与发布确认",
          ],
        },
        {
          title: "当前进度",
          description: "显示项目阶段、已完成内容和仍需要的角色。",
          items: [
            "已公开的前期资料",
            "正在进行的工作",
            "待认领的任务与截止时间",
          ],
        },
        {
          title: "参与规则",
          description: "加入前看清提交方式、署名、素材和退出边界。",
          items: [
            "报名或承接具体任务",
            "提交内容与版本记录",
            "发布前由相关权利人确认",
          ],
        },
      ],
      primaryLabel: "查看参与要求",
      primaryRoute: `${route}/apply`,
      secondaryLabel: "收藏项目",
      statusNote:
        "参与关系以实际项目记录为准；页面不自动代表加入团队或获得发布权。",
    };
  if (route.startsWith("/community/knowledge/"))
    return {
      kind: "knowledge",
      label: "知识库精选",
      introTitle: "平台导读",
      blocks: [
        {
          title: "这份资料讲什么",
          description: "用简短导读帮助判断是否值得打开完整资料。",
          items: [
            config.item?.summary ?? "查看本条精选内容摘要",
            "适合快速查询和独立阅读",
            `分类：${config.item?.tags.join(" · ") ?? "知识精选"}`,
          ],
          tone: "accent",
        },
        {
          title: "来源与更新时间",
          description:
            "飞书持有完整原文，Argi 保存精选卡、摘要、标签和精确跳转。",
          items: [
            config.item?.provider ?? "内容来源",
            `最后更新：${config.item?.updatedAt ?? "以来源为准"}`,
            "发现错误可提交纠错或举报",
          ],
        },
        {
          title: "相关精选",
          description: "按主题连接课程、工具、案例和圈子精华。",
          items: ["同主题知识条目", "相关课程或工具", "本周精选内容"],
        },
      ],
      primaryLabel: "飞书原文入口待接入",
      secondaryLabel: "收藏导读",
      statusNote:
        "Argi 不复制完整知识主库；打开后以飞书原文、作者和更新时间为准。",
    };
  if (route.startsWith("/community/opportunities/"))
    return {
      kind: "opportunity",
      label: "机会与 Argi 点将台",
      introTitle: "机会概览",
      blocks: [
        {
          title: "职责与合作内容",
          description: "说明具体要做什么、与谁协作以及预期结果。",
          items: [
            "参与用户研究和内容对象梳理",
            "协助原型验证与反馈收集",
            "形成可追溯的项目产出",
          ],
          tone: "accent",
        },
        {
          title: "任职与参与要求",
          description: "区分必须条件、加分项和无法核验的信息。",
          items: [
            "对 AI 产品和社区内容有兴趣",
            "具备基本沟通与材料整理能力",
            "作品、经历和学习记录均由用户自主提供",
          ],
        },
        {
          title: "发布方与状态",
          description: "展示主体、认证状态、地区、周期和截止信息。",
          items: [
            config.item?.provider ?? "发布方",
            "深圳 · 具体方式见机会说明",
            config.item?.statusLabel ?? "当前状态",
          ],
        },
        {
          title: "申请方式",
          description: "用户选择简历、作品集及是否附带学习记录。",
          items: [
            "选择或上传简历",
            "按需附带作品集",
            "学习记录默认不附带，逐次获得用户同意",
          ],
        },
      ],
      primaryLabel: "查看申请方式",
      primaryRoute:
        route === "/community/opportunities/ai-product-intern"
          ? "/community/opportunities/ai-product-intern/apply"
          : undefined,
      secondaryLabel: "收藏机会",
      statusNote:
        "申请、送达、处理、成功或失败分别记录；页面推荐不代表录用或合作承诺。",
    };
  return {
    kind: "assignment",
      label: "公开成果",
    introTitle: "作业内容",
    blocks: [
      {
        title: "成果展示",
        description: "只展示学习者主动公开的文字、链接、截图或文件。",
        items: [
          config.item?.summary ?? "学习成果说明",
          "成果证据与完成时间",
          "公开范围由学习者决定",
        ],
        tone: "accent",
      },
      {
        title: "关联课程",
        description: "返回课程详情和对应共学空间，理解作业产生的上下文。",
        items: ["课程名称与章节", "课程提供方", "相关共学空间"],
      },
      {
        title: "讲师点评",
        description: "有点评时明确标注讲师身份和点评时间。",
        items: ["讲师公开点评", "学习者后续修改说明", "精选状态与展示范围"],
      },
      {
        title: "互动与相关作业",
        description: "可点赞、受控留言并查看学习者主动公开的相关成果。",
        items: [
          "点赞与受控留言",
          "同课程作业",
          "达到作品标准时可被邀请进入内容创作",
        ],
      },
    ],
    primaryLabel: "查看关联课程",
    secondaryLabel: "收藏作业",
    statusNote:
      "社区展示不改变个人中心内的学习记录；未公开内容不会出现在这里。",
  };
};

const relatedFor = (kind: CommunityKind) => {
  switch (kind) {
    case "event":
      return {
        title: "你可能也会感兴趣",
        items: [
          { title: "高校 AI 作品开放日", meta: "作品展示 · 线下交流", route: "/community/events/campus-night" },
          { title: "青年创作者共创交流", meta: "内容创作 · 社区活动", route: "/community/co-creation/short-drama" },
        ],
      };
    case "daily":
      return {
        title: "继续阅读",
        items: DAILY_STORIES.slice(0, 2).map(({ title, source, route }) => ({ title, meta: source, route })),
      };
    case "circle":
      return {
        title: "相关圈子与活动",
        items: [
          { title: "具身智能兴趣圈", meta: "技术交流 · 开放申请", route: "/community/circles/embodied-ai" },
          { title: "AI 校园实践夜", meta: "深圳 · 报名中", route: "/community/events/campus-night" },
        ],
      };
    case "space":
    case "opcProject":
    case "cocreation":
      return {
        title: "空间里的项目",
        items: [
          { title: "AI 短片共创计划", meta: "作者与制作协作", route: "/community/co-creation/short-drama" },
          { title: "校园实践实验室", meta: "高校项目 · 开放参与", route: "/community/co-creation/campus-lab" },
        ],
      };
    case "knowledge":
      return {
        title: "相关精选",
        items: [
          { title: "从零理解 Agent", meta: "飞书知识库精选", route: "/community/knowledge/agent-intro" },
          { title: "从想法到首个 AI 产品", meta: "相关课程", route: "/learning/courses/d2l" },
        ],
      };
    case "opportunity":
      return {
        title: "相关机会",
        items: [
          { title: "AI 产品实践生", meta: "深圳 · 项目实践", route: "/community/opportunities/ai-product-intern" },
          { title: "校园内容共创伙伴", meta: "远程 · 作品合作", route: "/community/co-creation/campus-lab" },
        ],
      };
    default:
      return {
        title: "同课程公开成果",
        items: [
          { title: "我的第一个 Agent", meta: "公开成果 · 学习者自愿展示", route: "/community/assignments/first-agent" },
          { title: "返回关联课程", meta: "课程内容与学习安排", route: "/learning/courses/d2l" },
        ],
      };
  }
};

const kindAccent: Record<CommunityKind, string> = {
  daily: "from-[#F6C177]/24",
  event: "from-[#FF7A59]/22",
  space: "from-[#2B59C3]/28",
  opcProject: "from-[#3B82F6]/24",
  circle: "from-[#14D1A0]/22",
  cocreation: "from-[#C084FC]/22",
  knowledge: "from-[#60A5FA]/24",
  opportunity: "from-[#F59E0B]/20",
  assignment: "from-[#34D399]/20",
};

type EventPageDetail = {
  category: string;
  date: string;
  time: string;
  location: string;
  format: string;
  audience: string;
  organizerIntro: string;
  introduction: string[];
  guests: Array<{ name: string; role: string; topic: string }>;
  agenda: Array<{ time: string; title: string; detail: string }>;
  capacity?: string;
  signupRoute?: string;
  livePlatforms?: string[];
  recap?: Array<{ title: string; detail: string }>;
};

const EVENT_PAGE_DETAILS: Record<string, EventPageDetail> = {
  "/community/events/campus-night": {
    category: "校园交流",
    date: "2026 年 8 月 23 日",
    time: "19:00—21:30",
    location: "深圳市南山区 · 具体场地见报名通知",
    format: "线下活动",
    audience: "高校学生、讲师、青年创作者与 AI 项目团队",
    organizerIntro: "由 Argi 社区发起并负责报名通知、现场组织与活动变更。",
    introduction: [
      "把课程、作品和真实项目带到同一个晚上，让正在学习或寻找实践机会的人直接认识讲师、团队和同行。",
      "现场内容包含主题分享、学生作品展示和自由交流。报名后可查看具体场地与活动通知。",
    ],
    guests: [
      { name: "林夏", role: "独立讲师", topic: "从课程学习走向首个 AI 作品" },
      { name: "周远", role: "高校实践团队主理人", topic: "校园项目如何找到真实协作伙伴" },
      { name: "陈默", role: "AI 产品从业者", topic: "作品展示与现场交流" },
    ],
    agenda: [
      { time: "18:30", title: "签到入场", detail: "核对报名信息，自由参观学生作品。" },
      { time: "19:00", title: "主题分享", detail: "三位嘉宾从学习、作品和项目实践展开分享。" },
      { time: "20:10", title: "作品开放展示", detail: "学生和团队用短讲介绍作品与正在寻找的合作。" },
      { time: "20:50", title: "自由交流", detail: "围绕课程、活动与项目机会继续连接。" },
    ],
    capacity: "限 80 人",
    signupRoute: "/community/events/campus-night/apply",
  },
  "/community/events/creator-relay": {
    category: "线上共创",
    date: "2026 年 8 月 26 日",
    time: "20:00—21:30",
    location: "线上共创空间",
    format: "线上活动",
    audience: "作者、视觉创作者、声音创作者与 AI 影像爱好者",
    organizerIntro: "由 Argi 内容创作发起，负责共创规则、素材整理与活动通知。",
    introduction: [
      "参与者围绕同一个角色设定接力补充故事、视觉和声音表达，在一次活动里体验多人共创的完整过程。",
      "报名时可选择自己希望参与的方向；活动开始前会收到角色设定、素材边界与参与方式。",
    ],
    guests: [
      { name: "周言", role: "作者与内容策划", topic: "角色目标与冲突设定" },
      { name: "顾遥", role: "视觉创作者", topic: "角色视觉的一致性" },
      { name: "孟夏", role: "声音设计", topic: "用声音补充人物性格" },
    ],
    agenda: [
      { time: "20:00", title: "规则与角色设定", detail: "介绍共创目标、素材边界和提交方式。" },
      { time: "20:20", title: "分组接力", detail: "按作者、视觉和声音方向完成一轮接力。" },
      { time: "21:05", title: "作品合看", detail: "查看不同组合形成的角色表达。" },
      { time: "21:20", title: "后续说明", detail: "说明素材整理、署名和后续展示方式。" },
    ],
    capacity: "限 60 人",
    signupRoute: "/community/events/creator-relay/apply",
  },
  "/community/events/daily-live": {
    category: "线上分享",
    date: "今天",
    time: "20:00—21:00",
    location: "线上直播",
    format: "多平台直播",
    audience: "希望快速了解本周 AI 工具、课程与实践案例的用户",
    organizerIntro: "由 Argi 社区编辑发起，负责选题、直播通知和内容整理。",
    introduction: [
      "从本周日报中选出最值得展开的工具、课程和实践案例，由编辑与嘉宾进一步说明背景和使用判断。",
      "直播入口由发起方配置；如果入口尚未接入，页面会保留当前活动信息，不会跳转到无关页面。",
    ],
    guests: [
      { name: "Argi 编辑部", role: "本期主持", topic: "本周值得关注的三件事" },
      { name: "林夏", role: "课程讲师", topic: "AI 产品实践课程观察" },
    ],
    agenda: [
      { time: "20:00", title: "本周速览", detail: "快速介绍本期日报的重点变化。" },
      { time: "20:15", title: "案例展开", detail: "围绕课程、工具和实践案例继续讨论。" },
      { time: "20:45", title: "现场问答", detail: "回答直播间用户提交的问题。" },
    ],
    livePlatforms: ["视频号", "Bilibili"],
  },
  "/community/events/hardware-open-day": {
    category: "硬件体验",
    date: "2026 年 8 月 10 日",
    time: "14:00—17:00",
    location: "深圳市南山区",
    format: "线下活动",
    audience: "高校学生、教师、硬件爱好者与项目团队",
    organizerIntro: "由 Argi 社区编辑联合硬件体验方发起，活动现已结束。",
    introduction: [
      "参与者现场体验具身智能设备，并从课程目标、使用环境、维护和二次开发资源判断设备是否适合自己的实践场景。",
      "活动已结束，页面保留公开回顾与后续可参与的相关活动。",
    ],
    guests: [
      { name: "顾工", role: "硬件应用顾问", topic: "高校场景的设备选择" },
      { name: "高校机器人联合社", role: "学生团队", topic: "学生二开作品展示" },
    ],
    agenda: [
      { time: "14:00", title: "设备导览", detail: "认识设备能力、场地要求和安全边界。" },
      { time: "15:00", title: "分组体验", detail: "按教学、创作和二开方向体验设备。" },
      { time: "16:20", title: "项目交流", detail: "学生团队展示作品并交流后续实践。" },
    ],
    recap: [
      { title: "现场照片", detail: "活动公开照片正在整理，完成后将在这里展示。" },
      { title: "体验要点", detail: "选型前先确认课程目标、场地、安全、维护和二开资源。" },
      { title: "后续活动", detail: "可返回活动列表查看新的硬件体验与社区交流。" },
    ],
  },
};

const navigateWithinV8 = (
  event: React.MouseEvent<HTMLAnchorElement>,
  route: string,
  onNavigate: (path: string) => void,
) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  onNavigate(route);
};

function EventDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const detail = EVENT_PAGE_DETAILS[config.route] ?? EVENT_PAGE_DETAILS["/community/events/campus-night"];
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const isLive = entry.statusLabel === "进行中";
  const isEnded = entry.statusLabel === "已结束";
  const actionLabel = isLive ? "进入直播" : isEnded ? "查看活动回顾" : "立即报名";

  const handlePrimaryAction = () => {
    if (detail.signupRoute) {
      onNavigate(detail.signupRoute);
      return;
    }
    if (isEnded) {
      document.getElementById("event-review")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setNotice("已为你定位到活动回顾。");
      return;
    }
    if (isLive) {
      setNotice("直播入口尚未接入。接入后会在这里显示由发起方配置的平台入口。");
    }
  };

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a
        href="/apps/argiai-v8/community/events"
        onClick={(event) => navigateWithinV8(event, "/community/events", onNavigate)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#FF8B6E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8B6E]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回活动
      </a>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="relative min-h-[430px] overflow-hidden border-b border-white/8">
          <img width={1200} height={800} src={entry.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06101A] via-[#06101A]/78 to-[#06101A]/20" />
          <div className="relative grid min-h-[430px] items-end gap-8 px-6 py-9 md:px-10 md:py-12 xl:grid-cols-[minmax(0,1fr)_310px]">
            <div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-[#FF7A59]/14 px-3 py-1.5 font-medium text-[#FF9B82]">{detail.category}</span>
                <span className="rounded-full border border-white/14 bg-black/20 px-3 py-1.5 text-white">{entry.statusLabel}</span>
                <span className="rounded-full border border-white/14 bg-black/20 px-3 py-1.5 text-slate-300">{detail.format}</span>
              </div>
              <h1 className="mt-5 max-w-4xl text-pretty text-4xl font-semibold leading-tight tracking-tight text-white md:text-6xl">{entry.title}</h1>
              <p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{entry.summary}</p>
              <dl className="mt-7 grid gap-3 text-sm text-slate-200 sm:grid-cols-2 xl:grid-cols-3">
                <div className="flex gap-3"><CalendarDays size={17} className="mt-0.5 shrink-0 text-[#FF9B82]" aria-hidden="true" /><span>{detail.date}<br /><span className="text-slate-400">{detail.time}</span></span></div>
                <div className="flex gap-3"><MapPin size={17} className="mt-0.5 shrink-0 text-[#FF9B82]" aria-hidden="true" /><span>{detail.location}</span></div>
                <div className="flex gap-3"><Users size={17} className="mt-0.5 shrink-0 text-[#FF9B82]" aria-hidden="true" /><span>{detail.audience}</span></div>
              </dl>
            </div>

            <section aria-label="活动参与" className="rounded-[24px] border border-white/14 bg-[#07131E]/94 p-5 shadow-2xl shadow-black/35 backdrop-blur-xl">
              <p className="text-xs text-slate-400">{isLive ? "活动正在进行" : isEnded ? "活动已经结束" : detail.capacity ?? "开放报名"}</p>
              <h2 className="mt-2 text-lg font-semibold text-white">{isLive ? "选择直播平台观看" : isEnded ? "查看活动留下的内容" : "确认信息后报名参与"}</h2>
              {isLive && detail.livePlatforms && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {detail.livePlatforms.map((platform) => <span key={platform} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">{platform}</span>)}
                </div>
              )}
              <button type="button" onClick={handlePrimaryAction} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF7A59] px-5 text-sm font-semibold text-white hover:bg-[#FF9178] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9B82]">
                {actionLabel}<ArrowRight size={15} aria-hidden="true" />
              </button>
              {entry.route === "/community/events/campus-night" && (
                <button type="button" data-skip-product-interaction onClick={() => onNavigate("/community/messages/bind-event-campus")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#FF9B82]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9B82]">
                  <MessageCircle size={15} aria-hidden="true" />进入活动群
                </button>
              )}
              <button type="button" aria-pressed={saved} onClick={() => setSaved((value) => !value)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#FF9B82]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9B82]">
                <Bookmark size={14} aria-hidden="true" />{saved ? "已收藏活动" : "收藏活动"}
              </button>
              <p aria-live="polite" className="mt-3 min-h-5 text-xs leading-5 text-[#FFB09C]">{notice}</p>
            </section>
          </div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-10">
              <p className="text-xs font-medium text-[#FF9B82]">活动介绍</p>
              <h2 className="mt-3 text-2xl font-semibold text-white">这次活动会发生什么</h2>
              <div className="mt-5 max-w-3xl space-y-4 text-sm leading-8 text-slate-300">{detail.introduction.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
            </section>

            <section className="border-b border-white/8 py-10">
              <p className="text-xs text-slate-500">嘉宾与分享</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">认识现场的人</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-3">{detail.guests.map((guest) => <article key={guest.name} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF7A59]/12 font-semibold text-[#FF9B82]">{guest.name[0]}</div><h3 className="mt-4 text-base font-semibold text-white">{guest.name}</h3><p className="mt-1 text-xs text-slate-500">{guest.role}</p><p className="mt-4 text-sm leading-7 text-slate-300">{guest.topic}</p></article>)}</div>
            </section>

            <section className="border-b border-white/8 py-10">
              <p className="text-xs text-slate-500">活动安排</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">当天流程</h2>
              <ol className="mt-6 space-y-3">{detail.agenda.map((agenda) => <li key={`${agenda.time}-${agenda.title}`} className="grid gap-3 rounded-2xl border border-white/8 bg-white/[0.02] p-4 sm:grid-cols-[72px_minmax(0,1fr)]"><span className="font-mono text-sm text-[#FF9B82]">{agenda.time}</span><div><h3 className="text-sm font-semibold text-white">{agenda.title}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{agenda.detail}</p></div></li>)}</ol>
            </section>

            {isLive && (
              <section className="border-b border-white/8 py-10">
                <p className="text-xs text-[#FF9B82]">直播观看</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">直播平台</h2>
                <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">直播入口由活动发起方配置。当前入口尚未接入，接入后可从本页直接选择平台。</p>
              </section>
            )}

            {isEnded && detail.recap && (
              <section id="event-review" className="scroll-mt-24 py-10">
                <p className="text-xs text-[#F6C177]">活动回顾</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">这次活动留下了什么</h2>
                <div className="mt-6 grid gap-4 md:grid-cols-3">{detail.recap.map((item) => <article key={item.title} className="rounded-2xl border border-[#F6C177]/14 bg-[#F6C177]/5 p-5"><h3 className="text-base font-semibold text-white">{item.title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{item.detail}</p></article>)}</div>
              </section>
            )}
          </div>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0">
            <div className="space-y-8 xl:sticky xl:top-24">
              <section>
                <p className="text-xs text-slate-500">活动发起方</p>
                <h2 className="mt-3 text-lg font-semibold text-white">{entry.provider}</h2>
                <p className="mt-3 text-sm leading-7 text-slate-400">{detail.organizerIntro}</p>
              </section>
              <section className="border-t border-white/8 pt-7">
                <p className="text-xs text-slate-500">参与提示</p>
                <p className="mt-3 text-sm leading-7 text-slate-300">{isEnded ? "活动已经结束，可查看回顾或返回活动列表。" : isLive ? "请从本页确认直播时间与平台入口。" : "提交报名后可返回本活动查看报名信息。"}</p>
              </section>
              <section className="border-t border-white/8 pt-7">
                <a href="/apps/argiai-v8/community/events" onClick={(event) => navigateWithinV8(event, "/community/events", onNavigate)} className="inline-flex min-h-11 items-center gap-2 text-sm text-[#FF9B82] hover:text-[#FFC0B0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9B82]">浏览其他活动<ArrowRight size={14} aria-hidden="true" /></a>
              </section>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

function DailyEditionPage({
  config,
  onBack,
  onNavigate,
}: {
  config: V2PageConfig;
  onBack: () => void;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [subscribed, setSubscribed] = useState(false);
  const [shared, setShared] = useState(false);
  const editionDate = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date("2026-08-14T12:00:00Z"))
    .replaceAll("/", ".");

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a
        href="/apps/argiai-v8/community/daily"
        data-skip-product-interaction
        onClick={(event) => navigateWithinV8(event, "/community/daily", onNavigate)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回日报
      </a>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(246,193,119,0.16),transparent_34%)] px-6 py-9 md:px-10 md:py-12">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end">
            <div>
              <p className="text-sm font-medium tracking-[0.18em] text-[#F6C177]">{editionDate}</p>
              <p className="mt-4 text-xs text-slate-500">ARGI 日报</p>
              <h1 className="mt-3 max-w-4xl text-pretty text-4xl font-semibold leading-tight tracking-tight text-white md:text-6xl">
                {entry.title}
              </h1>
              <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
                今天从产品实践、社区活动和硬件应用中选出 3 条值得继续阅读的内容，帮助你快速找到与自己有关的变化。
              </p>
              <p className="mt-3 text-xs text-slate-500">编辑：Argi 社区编辑部</p>
            </div>
            <div className="space-y-3">
              <button
                type="button"
                aria-pressed={subscribed}
                onClick={() => setSubscribed((value) => !value)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F6C177] px-5 text-sm font-semibold text-[#15100A] hover:bg-[#FFD79A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
              >
                <Bell size={15} aria-hidden="true" />
                {subscribed ? "已订阅日报" : "订阅日报"}
              </button>
              <button
                type="button"
                onClick={() => setShared(true)}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] px-5 text-sm text-slate-300 hover:border-[#F6C177]/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
              >
                <Share2 size={14} aria-hidden="true" />
                分享今日日报
              </button>
              <div aria-live="polite" className="min-h-5 text-center text-xs text-[#F6C177]">
                {shared ? "此内容的分享链接已准备。" : subscribed ? "你将收到后续日报提醒。" : ""}
              </div>
            </div>
          </div>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
          <section aria-label="今日日报正文" className="px-6 py-4 md:px-10">
            <ol aria-label="今日日报资讯" className="divide-y divide-white/8">
              {DAILY_STORIES.map((story, index) => (
                <li key={story.title} className="py-9 md:py-11">
                  <article className="grid gap-5 md:grid-cols-[64px_minmax(0,1fr)]">
                    <p className="font-display text-2xl text-[#F6C177]" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-2">
                        {story.tags.map((tag) => (
                          <span key={tag} className="rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <h2 className="mt-4 text-pretty text-2xl font-semibold leading-tight text-white md:text-3xl">
                        {story.title}
                      </h2>
                      <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">
                        {story.summary}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/7 pt-4 text-xs">
                        <div className="space-y-2 text-slate-500">
                          <p>来源：{story.source}</p>
                          <p className="inline-flex items-center gap-1.5" aria-label="原文入口待接入">
                            <ExternalLink size={12} aria-hidden="true" />
                            原文入口待接入
                          </p>
                        </div>
                        <a
                          href={`/apps/argiai-v8${story.relatedRoute}`}
                          data-skip-product-interaction
                          onClick={(event) => navigateWithinV8(event, story.relatedRoute, onNavigate)}
                          className="inline-flex min-h-11 items-center gap-2 px-1 font-medium text-[#F6C177] hover:text-[#FFD79A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
                        >
                          {story.relatedLabel}
                          <ArrowRight size={14} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ol>

            <nav aria-label="日报期数" className="grid gap-3 border-t border-white/8 py-8 sm:grid-cols-2">
              <a
                href="/apps/argiai-v8/community/daily/community"
                onClick={(event) => navigateWithinV8(event, "/community/daily/community", onNavigate)}
                className="min-h-12 rounded-2xl border border-white/8 bg-white/[0.025] px-4 text-left text-sm text-slate-300 hover:border-[#F6C177]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
              >
                ← 上一期：社区活动与机会
              </a>
              <a
                href="/apps/argiai-v8/community/daily/learning"
                onClick={(event) => navigateWithinV8(event, "/community/daily/learning", onNavigate)}
                className="min-h-12 rounded-2xl border border-white/8 bg-white/[0.025] px-4 text-right text-sm text-slate-300 hover:border-[#F6C177]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
              >
                下一期：AI 学习精选 →
              </a>
            </nav>
          </section>

          <aside className="border-t border-white/8 bg-black/15 p-6 lg:border-l lg:border-t-0 md:p-8">
            <div className="space-y-8 lg:sticky lg:top-24">
              <section>
                <h2 className="text-base font-semibold text-white">本周精选</h2>
                <a
                  href="/apps/argiai-v8/community/daily/community"
                  onClick={(event) => navigateWithinV8(event, "/community/daily/community", onNavigate)}
                  className="mt-4 block min-h-11 w-full rounded-2xl border border-white/8 p-4 text-left text-sm leading-6 text-slate-300 hover:border-[#F6C177]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
                >
                  本周课程、活动与实践机会回顾
                </a>
              </section>
              <section className="border-t border-white/8 pt-7">
                <h2 className="text-base font-semibold text-white">专题日报</h2>
                <div className="mt-4 space-y-3">
                  {[
                    ["大模型周报", "model-weekly"],
                    ["AI 工具月报", "tools-monthly"],
                  ].map(([title, topic]) => (
                    <a
                      key={title}
                      href={`/apps/argiai-v8/community/daily?topic=${topic}`}
                      className="flex min-h-11 w-full items-center justify-between rounded-2xl border border-white/8 px-4 text-left text-sm text-slate-300 hover:border-[#F6C177]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"
                    >
                      {title}
                      <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

type OpcSpaceDetail = {
  memberCount: string;
  monthlyActivityCount: string;
  introduction: string;
  locationOrTheme: string;
  activities: Array<{ date: string; title: string; meta: string; route: string }>;
  projects: Array<{ title: string; detail: string; route: string }>;
  relatedSpace: { title: string; route: string };
};

const OPC_SPACE_DETAILS: Record<string, OpcSpaceDetail> = {
  "/community/opc/shenzhen-youth": {
    memberCount: "286 位成员",
    monthlyActivityCount: "本月 4 场活动",
    introduction:
      "面向深圳本地学生、讲师、独立开发者和小团队，持续发布开放活动、实践项目和可连接的园区资源。",
    locationOrTheme: "深圳市南山区 · 具体场地随活动通知公布",
    activities: [
      { date: "08.23", title: "AI 校园实践夜", meta: "深圳 · 线下 · 报名中", route: "/community/events/campus-night" },
      { date: "08.10", title: "具身智能体验开放日", meta: "深圳 · 线下 · 已结束", route: "/community/events/hardware-open-day" },
    ],
    projects: [
      { title: "高校 AI 实践资源导览", detail: "内容整理、校园联络、活动协作", route: "/community/opc/campus-guide" },
      { title: "高校 AI 实践空间内容共建", detail: "课程、活动、硬件体验与学生作品", route: "/community/co-creation/campus-lab" },
    ],
    relatedSpace: { title: "具身智能开放实践空间", route: "/community/opc/robotics-lab" },
  },
  "/community/opc/robotics-lab": {
    memberCount: "164 位成员",
    monthlyActivityCount: "本月 3 场活动",
    introduction:
      "围绕具身智能与机器人实践，汇集课程、设备、经验和项目伙伴，让成员从公开体验继续走向二次开发。",
    locationOrTheme: "机器人课程 · 硬件体验 · 二次开发 · 公开项目",
    activities: [
      { date: "08.10", title: "具身智能体验开放日", meta: "深圳 · 线下 · 已结束", route: "/community/events/hardware-open-day" },
      { date: "今日", title: "本周 AI 日报线上分享", meta: "线上 · 进行中", route: "/community/events/daily-live" },
    ],
    projects: [
      { title: "高校 AI 实践资源导览", detail: "机器人课程、设备与场地资源索引", route: "/community/opc/campus-guide" },
      { title: "高校 AI 实践空间内容共建", detail: "将硬件体验与学生作品整理为可用内容", route: "/community/co-creation/campus-lab" },
    ],
    relatedSpace: { title: "深圳 AI 青年实践空间", route: "/community/opc/shenzhen-youth" },
  },
  "/community/opc/creator-studio": {
    memberCount: "138 位成员",
    monthlyActivityCount: "本月 2 场活动",
    introduction:
      "围绕剧本、角色、影像和声音协作，连接作者、作品、IP 素材与可参与的内容项目。",
    locationOrTheme: "AI 影像 · 作者 · 角色 IP · 作品共创",
    activities: [
      { date: "08.26", title: "AI 短剧角色共创接龙", meta: "线上 · 报名中", route: "/community/events/creator-relay" },
      { date: "今日", title: "本周 AI 日报线上分享", meta: "线上 · 进行中", route: "/community/events/daily-live" },
    ],
    projects: [
      { title: "AI 短剧从剧本到试片", detail: "作者、角色、视觉和声音协作", route: "/community/co-creation/short-drama" },
      { title: "角色 IP 与素材资料整理", detail: "作品、设定、素材、署名与合作说明", route: "/community/co-creation/ip-archive" },
    ],
    relatedSpace: { title: "深圳 AI 青年实践空间", route: "/community/opc/shenzhen-youth" },
  },
};

function OpcProjectDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [saved, setSaved] = useState(false);
  return (
    <div className="mx-auto max-w-6xl pb-16">
      <a href="/apps/argiai-v8/community/opc" onClick={(event) => navigateWithinV8(event, "/community/opc", onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回 OPC 空间</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="relative overflow-hidden border-b border-white/8 px-6 py-10 md:px-10 md:py-14">
          <img src={entry.cover} alt="" width={1600} height={900} className="absolute inset-0 h-full w-full object-cover opacity-20" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06101A] via-[#06101A]/92 to-[#06101A]/55" />
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_290px] lg:items-end">
            <div><span className="inline-flex rounded-full bg-[#3B82F6]/14 px-3 py-1.5 text-xs font-medium text-[#78A9FF]">OPC 项目 · {entry.statusLabel}</span><h1 className="mt-5 max-w-4xl text-pretty text-4xl font-semibold leading-tight text-white md:text-6xl">{entry.title}</h1><p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{entry.summary}</p><div className="mt-6 flex flex-wrap gap-2">{entry.tags.map((tag) => <span key={tag} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">{tag}</span>)}</div></div>
            <div className="rounded-[24px] border border-white/12 bg-[#07131E]/92 p-5"><p className="text-sm font-semibold text-white">参与这个项目</p><p className="mt-2 text-xs leading-6 text-slate-400">先看清交付内容和协作边界，再选择自己能承接的工作。</p><button type="button" data-skip-product-interaction onClick={() => onNavigate(`${entry.route}/apply`)} className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">申请参与项目</button><button type="button" data-skip-product-interaction aria-pressed={saved} onClick={() => setSaved((value) => !value)} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">{saved ? "已收藏项目" : "收藏项目"}</button></div>
          </div>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-10"><p className="text-xs text-[#78A9FF]">项目目标</p><h2 className="mt-2 text-2xl font-semibold text-white">把分散的高校 AI 实践资源整理成可直接使用的导览</h2><p className="mt-5 max-w-3xl text-sm leading-8 text-slate-300">以公开可核的课程、活动、硬件实践和学生作品为基础，补齐学校、城市、适合人群和参与方式。</p></section>
            <section className="border-b border-white/8 py-10"><p className="text-xs text-slate-500">交付内容</p><div className="mt-5 grid gap-4 md:grid-cols-3">{[["资源清单", "条目名称、提供方、适合人群与公开入口。"], ["城市导览", "按城市和高校整理场地、组织与近期活动。"], ["参与说明", "说明如何报名、访问、提交作品或联系提供方。"]].map(([title, text]) => <div key={title} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><h3 className="text-base font-semibold text-white">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{text}</p></div>)}</div></section>
            <section className="py-10"><p className="text-xs text-slate-500">正在寻找</p><h2 className="mt-2 text-2xl font-semibold text-white">你可以参与的工作</h2><div className="mt-6 space-y-3">{["整理高校与城市的公开资源", "核对来源、联系方式与可用状态", "为课程、活动和作品补充准确导语"].map((item) => <div key={item} className="flex items-start gap-3 rounded-2xl border border-white/8 p-4 text-sm leading-7 text-slate-300"><CheckCircle2 size={17} className="mt-1 shrink-0 text-[#14D1A0]" aria-hidden="true" />{item}</div>)}</div></section>
          </div>
          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0"><div className="space-y-7 xl:sticky xl:top-24"><section><p className="text-xs text-slate-500">发起方</p><h2 className="mt-3 text-lg font-semibold text-white">{entry.provider}</h2><p className="mt-3 text-sm leading-7 text-slate-400">负责整理项目范围、确认参与方式和收取可交付内容。</p></section><section className="border-t border-white/8 pt-7"><p className="text-xs text-slate-500">申请说明</p><p className="mt-3 text-sm leading-7 text-slate-300">申请资料会先保存在此设备，不会自动发送、签约或产生收费。</p></section></div></aside>
        </div>
      </article>
    </div>
  );
}

function OpcSpaceDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const isCitySpace = entry.type === "城市空间";
  const [followed, setFollowed] = useState(false);
  const detail = OPC_SPACE_DETAILS[entry.route] ?? OPC_SPACE_DETAILS["/community/opc/shenzhen-youth"];
  const activities = detail.activities;
  const projects = detail.projects;

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a
        href="/apps/argiai-v8/community/opc"
        onClick={(event) => navigateWithinV8(event, "/community/opc", onNavigate)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回 OPC 空间
      </a>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="relative min-h-[380px] overflow-hidden border-b border-white/8">
          <img src={entry.cover} alt="" width={1600} height={900} className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06101A] via-[#06101A]/75 to-[#06101A]/25" />
          <div className="relative grid min-h-[380px] items-end gap-8 px-6 py-9 md:px-10 md:py-12 xl:grid-cols-[minmax(0,1fr)_290px]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-[#14D1A0]/12 px-3 py-1.5 font-medium text-[#14D1A0]">{entry.type}</span>
                <span className="rounded-full border border-white/12 px-3 py-1.5 text-slate-300">{entry.statusLabel}</span>
              </div>
              <h1 className="mt-5 max-w-4xl text-pretty text-4xl font-semibold leading-tight tracking-tight text-white md:text-6xl">{entry.title}</h1>
              <p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{entry.summary}</p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-300">
                <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#14D1A0]" aria-hidden="true" />主理方：{entry.provider}</span>
                <span className="inline-flex items-center gap-2"><Users size={15} className="text-[#14D1A0]" aria-hidden="true" />{detail.memberCount}</span>
                <span className="inline-flex items-center gap-2"><CalendarDays size={15} className="text-[#14D1A0]" aria-hidden="true" />{detail.monthlyActivityCount}</span>
              </div>
            </div>
            <div className="rounded-[24px] border border-white/12 bg-[#07131E]/92 p-5 shadow-2xl shadow-black/30 backdrop-blur-xl">
              <p className="text-sm font-semibold text-white">加入这个空间</p>
              <p className="mt-2 text-xs leading-6 text-slate-400">提交申请后，由主理方与你确认适合的活动、项目或成员连接。</p>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate(`${entry.route}/apply`)}
                className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                申请加入空间
              </button>
              <button
                type="button"
                data-skip-product-interaction
                aria-pressed={followed}
                onClick={() => setFollowed((value) => !value)}
                className="mt-3 flex min-h-11 w-full items-center justify-center rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                {followed ? "已关注空间" : "关注空间"}
              </button>
            </div>
          </div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-9">
              <p className="text-xs font-medium text-[#14D1A0]">空间介绍</p>
              <h2 className="mt-3 text-2xl font-semibold text-white">把线下资源与线上协作放在同一个入口</h2>
              <p className="mt-4 max-w-3xl text-sm leading-8 text-slate-400">
                {detail.introduction}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {entry.tags.map((tag) => <span key={tag} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300">{tag}</span>)}
              </div>
            </section>

            <section className="border-b border-white/8 py-9">
              <div className="flex items-end justify-between gap-4">
                <div><p className="text-xs text-slate-500">近期活动</p><h2 className="mt-2 text-2xl font-semibold text-white">从一次见面开始参与</h2></div>
                <a href="/apps/argiai-v8/community/events" onClick={(event) => navigateWithinV8(event, "/community/events", onNavigate)} className="text-xs text-[#14D1A0] hover:text-[#62F0C8]">查看全部活动</a>
              </div>
              <div className="mt-6 space-y-3">
                {activities.map((activity) => (
                  <a key={activity.title} href={`/apps/argiai-v8${activity.route}`} onClick={(event) => navigateWithinV8(event, activity.route, onNavigate)} className="grid min-h-24 gap-4 rounded-2xl border border-white/8 bg-white/[0.025] p-4 hover:border-[#14D1A0]/30 sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:items-center">
                    <span className="font-display text-lg text-[#14D1A0]">{activity.date}</span>
                    <span><strong className="block text-sm font-medium text-white">{activity.title}</strong><span className="mt-1 block text-xs text-slate-500">{activity.meta}</span></span>
                    <ArrowRight size={15} className="text-slate-500" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </section>

            <section className="py-9">
              <p className="text-xs text-slate-500">当前项目</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">这里正在发生的协作</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {projects.map((project) => (
                  <a key={project.title} href={`/apps/argiai-v8${project.route}`} onClick={(event) => navigateWithinV8(event, project.route, onNavigate)} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 hover:border-[#14D1A0]/30">
                    <h3 className="text-base font-semibold text-white">{project.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-slate-400">{project.detail}</p>
                    <span className="mt-5 inline-flex items-center gap-2 text-xs text-[#14D1A0]">查看项目<ArrowRight size={13} aria-hidden="true" /></span>
                  </a>
                ))}
              </div>
            </section>
          </div>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0">
            <div className="space-y-8 xl:sticky xl:top-24">
              <section>
                <p className="text-xs text-slate-500">主理方</p>
                <h2 className="mt-3 text-lg font-semibold text-white">{entry.provider}</h2>
                <p className="mt-3 text-sm leading-7 text-slate-400">负责空间内容、活动组织与成员连接；加入申请和具体项目由主理方分别确认。</p>
              </section>
              <section className="border-t border-white/8 pt-7">
                <p className="text-xs text-slate-500">{isCitySpace ? "线下地点" : "主题方向"}</p>
                <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                  {isCitySpace ? <p className="inline-flex gap-2 text-sm leading-7 text-slate-300"><MapPin size={16} className="mt-1 shrink-0 text-[#14D1A0]" aria-hidden="true" />{detail.locationOrTheme}</p> : <p className="text-sm leading-7 text-slate-300">{detail.locationOrTheme}</p>}
                </div>
              </section>
              <section className="border-t border-white/8 pt-7">
                <h2 className="text-sm font-medium text-white">相关空间</h2>
                <a href={`/apps/argiai-v8${detail.relatedSpace.route}`} onClick={(event) => navigateWithinV8(event, detail.relatedSpace.route, onNavigate)} className="mt-4 block rounded-2xl border border-white/8 p-4 text-sm text-slate-300 hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">{detail.relatedSpace.title}</a>
              </section>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

const CIRCLE_DETAILS = {
  "/community/circles/shenzhen-ai": {
    type: "地域圈", members: "192 位成员", weekly: "本周 31 条讨论", monthly: "本月 5 场本地活动",
    introTitle: "在同一座城市，更容易找到可参与的人和事", intro: "连接深圳本地的 AI 活动、高校组织、作者、学习者与实践项目，方便成员从公开内容进入线下连接。",
    announcement: "本周整理：周末可参加的本地活动、地点与报名方式。",
    owner: "陈洋", ownerInitial: "陈", ownerRole: "认证主理人 · 深圳社区运营", ownerBio: "负责本地活动线索、组织连接与公开资料维护。",
    conditions: ["关注深圳本地 AI 活动或项目", "发布活动时说明来源与参与方式", "尊重线下活动的主办方规则"],
    activeMembers: [["杨晨", "校园社团组织者"], ["程一", "独立开发者"], ["林霖", "本地活动志愿者"]],
    discussions: [{ mark: "持续更新", title: "这周末在深圳有哪些值得参加的 AI 活动", author: "圈子编辑", replies: 16, route: "/community/circles/shenzhen-ai/posts/weekend-events" }],
    highlights: [{ title: "深圳 AI 实践场地与组织公开索引", meta: "城市资料 · 持续更新", route: "/community/circles/shenzhen-ai/highlights/venues" }],
    activity: { date: "08.23", title: "AI 校园实践夜", detail: "深圳 · 线下 · 报名中", route: "/community/events/campus-night" },
    related: { title: "具身智能探索圈", route: "/community/circles/embodied-ai" },
  },
  "/community/circles/embodied-ai": {
    type: "主题圈", members: "286 位成员", weekly: "本周 46 条讨论", monthly: "本月 2 场活动",
    introTitle: "围绕真实实践持续交流", intro: "这里关注机器人产品、二次开发资源、实训活动和学生作品。可以先浏览公开内容，再决定是否加入更持续的讨论。",
    announcement: "本周主题：怎样把一次硬件体验变成可复用的实践记录。周六晚有线上交流。",
    owner: "陈野", ownerInitial: "陈", ownerRole: "认证主理人 · 机器人教育", ownerBio: "负责主题维护、成员连接与活动组织，公开回复会显示主理人标记。",
    conditions: ["愿意围绕圈子主题交流", "同意公开圈规与内容边界", "申请时选择可公开的个人资料"],
    activeMembers: [["周屿", "机器人课程讲师"], ["安然", "学生项目主理人"], ["何木", "硬件产品工程师"]],
    discussions: [
      { mark: "主理人回复", title: "第一次参加硬件开放日，应该先准备什么？", author: "小周", replies: 18, route: "/community/circles/embodied-ai/posts/open-day-prep" },
      { mark: "热门", title: "把一次机器人体验整理成可复用的学习记录", author: "沈安", replies: 32, route: "/community/circles/embodied-ai/posts/practice-record" },
      { mark: "新人报到", title: "在校生，正在寻找适合入门的二开项目", author: "林同学", replies: 11, route: "/community/circles/embodied-ai/posts/student-intro" },
    ],
    highlights: [
      { title: "高校实验室引入人形机器人前的七项检查", meta: "实践清单 · 6 分钟阅读", route: "/community/circles/embodied-ai/highlights/lab-checklist" },
      { title: "从开源底盘到首个动作：一份二开资料索引", meta: "资源整理 · 持续更新", route: "/community/circles/embodied-ai/highlights/open-source-index" },
    ],
    activity: { date: "08.28", title: "具身智能体验开放日", detail: "线下体验 · 公开报名", route: "/community/events/hardware-open-day" },
    related: { title: "AI 影像与漫剧圈", route: "/community/circles/ai-film" },
  },
  "/community/circles/ai-film": {
    type: "主题圈", members: "164 位成员", weekly: "本周 28 条讨论", monthly: "本月 3 次共创",
    introTitle: "从好作品出发，交流故事、角色与制作", intro: "聚集作者、编辑和 AI 影像爱好者，通过作品阅读、影评、IP 资料和共创项目建立长期交流。",
    announcement: "本周主题：如何让 AI 影像先有好故事，再选择合适的工具。",
    owner: "许澄", ownerInitial: "许", ownerRole: "认证主理人 · 作者与编辑", ownerBio: "负责作品选题、公开讨论和共创内容整理。",
    conditions: ["尊重作者、作品和素材权利", "讨论聚焦内容而非工具堆砌", "公开作品前确认署名与展示范围"],
    activeMembers: [["陈简", "短剧作者"], ["罗秋", "影评编辑"], ["宋意", "角色设计师"]],
    discussions: [{ mark: "主理人回复", title: "先把故事讲明白，再谈 AI 影像工具", author: "许澄", replies: 24, route: "/community/circles/ai-film/posts/story-first" }],
    highlights: [{ title: "从角色设定到作品：IP 资料如何保持可追溯", meta: "资料清单 · 8 分钟阅读", route: "/community/circles/ai-film/highlights/ip-trace" }],
    activity: { date: "08.30", title: "AI 短剧角色共创接龙", detail: "线上共创 · 开放参与", route: "/community/events/creator-relay" },
    related: { title: "AI 产品实践圈", route: "/community/circles/product-practice" },
  },
  "/community/circles/product-practice": {
    type: "主题圈", members: "138 位成员", weekly: "本周 21 条讨论", monthly: "本月 2 次案例拆解",
    introTitle: "用真问题和真案例训练产品判断", intro: "围绕用户问题、产品决策和实际使用结果交流，不把功能清单当作产品价值。",
    announcement: "本周主题：怎样从用户已有的解决方式中找到真正需要改进的部分。",
    owner: "周远", ownerInitial: "周", ownerRole: "认证主理人 · AI 产品", ownerBio: "负责案例选择、问题梳理和公开点评。",
    conditions: ["用真实场景和可观察结果讨论", "区分事实、推断和建议", "不公开未获授权的用户资料"],
    activeMembers: [["孙立", "AI 产品经理"], ["唐言", "用户研究者"], ["李原", "独立开发者"]],
    discussions: [{ mark: "热门", title: "做 AI 产品时，如何判断是真问题还是伪需求", author: "周远", replies: 19, route: "/community/circles/product-practice/posts/real-problem" }],
    highlights: [{ title: "一份可复用的 AI 产品案例拆解清单", meta: "产品方法 · 7 分钟阅读", route: "/community/circles/product-practice/highlights/case-review" }],
    activity: { date: "09.02", title: "AI 产品真问题案例拆解", detail: "线上交流 · 预约中", route: "/community/events/daily-live" },
    related: { title: "AI 学习与讲师圈", route: "/community/circles/learning" },
  },
  "/community/circles/learning": {
    type: "学习圈", members: "203 位成员", weekly: "本周 35 条讨论", monthly: "本月 4 次共学",
    introTitle: "让课程、讲师与共学经验互相连接", intro: "学习者、讲师和编辑围绕课程选择、共学组织和真实学习记录交流。",
    announcement: "本周主题：选课前怎样看懂课程对象、讲师、目录与学习方式。",
    owner: "林夏", ownerInitial: "林", ownerRole: "认证主理人 · 独立讲师", ownerBio: "负责学习主题、讲师交流和共学内容整理。",
    conditions: ["以自愿参与和兴趣驱动为主", "不把公开交流当作强制作业路径", "分享学习记录前由用户决定范围"],
    activeMembers: [["林同学", "AI 课程学习者"], ["陈溪", "独立讲师"], ["余声", "共学组织者"]],
    discussions: [{ mark: "新人问题", title: "选课前应该先看讲师、目录还是学习方式", author: "林同学", replies: 27, route: "/community/circles/learning/posts/course-choice" }],
    highlights: [{ title: "共学怎样嵌入课程，而不是再建一个空群", meta: "共学经验 · 6 分钟阅读", route: "/community/circles/learning/highlights/co-learning-guide" }],
    activity: { date: "09.05", title: "第一次 AI 课程选择交流", detail: "线上共学 · 开放报名", route: "/community/events/daily-live" },
    related: { title: "具身智能探索圈", route: "/community/circles/embodied-ai" },
  },
} as const;

function CircleDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [followed, setFollowed] = useState(false);
  const detail = CIRCLE_DETAILS[entry.route as keyof typeof CIRCLE_DETAILS] ?? CIRCLE_DETAILS["/community/circles/embodied-ai"];
  const discussions = detail.discussions;
  const highlights = detail.highlights;

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a
        href="/apps/argiai-v8/community/circles"
        onClick={(event) => navigateWithinV8(event, "/community/circles", onNavigate)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回圈子
      </a>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="relative overflow-hidden border-b border-white/8">
          <img width={1200} height={800} src={entry.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06101A] via-[#06101A]/92 to-[#06101A]/55" />
          <div className="relative grid min-h-[360px] items-end gap-8 px-6 py-9 md:px-10 md:py-12 xl:grid-cols-[minmax(0,1fr)_290px]">
            <div>
              <span className="inline-flex rounded-full bg-[#14D1A0]/12 px-3 py-1.5 text-xs font-medium text-[#14D1A0]">{detail.type}</span>
              <h1 className="mt-5 max-w-4xl text-pretty text-4xl font-semibold leading-tight tracking-tight text-white md:text-6xl">{entry.title}</h1>
              <p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{entry.summary}</p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-300">
                <span className="inline-flex items-center gap-2"><Users size={15} className="text-[#14D1A0]" aria-hidden="true" />{detail.members}</span>
                <span className="inline-flex items-center gap-2"><MessageCircle size={15} className="text-[#14D1A0]" aria-hidden="true" />{detail.weekly}</span>
                <span className="inline-flex items-center gap-2"><CalendarDays size={15} className="text-[#14D1A0]" aria-hidden="true" />{detail.monthly}</span>
              </div>
            </div>
            <div className="rounded-[24px] border border-white/12 bg-[#07131E]/92 p-5 shadow-2xl shadow-black/30 backdrop-blur-xl">
              <p className="text-sm font-semibold text-white">加入圈子</p>
              <p className="mt-2 text-xs leading-6 text-slate-400">申请前先了解圈子主题和公开规则；加入结果由主理人确认。</p>
              <button type="button" data-skip-product-interaction onClick={() => onNavigate(`${entry.route}/apply`)} className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">申请加入圈子</button>
              {entry.route === "/community/circles/embodied-ai" && (
                <button type="button" data-skip-product-interaction onClick={() => onNavigate("/community/messages/bind-circle-embodied")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">
                  <MessageCircle size={15} aria-hidden="true" />进入圈子群
                </button>
              )}
              <button type="button" data-skip-product-interaction aria-pressed={followed} onClick={() => setFollowed((value) => !value)} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">{followed ? "已关注圈子" : "关注圈子"}</button>
            </div>
          </div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-9">
              <p className="text-xs font-medium text-[#14D1A0]">圈子介绍</p>
              <h2 className="mt-3 text-2xl font-semibold text-white">{detail.introTitle}</h2>
              <p className="mt-4 max-w-3xl text-sm leading-8 text-slate-400">{detail.intro}</p>
              <div className="mt-6 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/6 p-5">
                <p className="text-xs text-[#F6C177]">圈子公告</p>
                <p className="mt-2 text-sm leading-7 text-slate-300">{detail.announcement}</p>
              </div>
            </section>

            <section className="border-b border-white/8 py-9">
              <div className="flex items-end justify-between gap-4"><div><p className="text-xs text-slate-500">最新讨论</p><h2 className="mt-2 text-2xl font-semibold text-white">成员正在聊什么</h2></div><span className="text-xs text-slate-500">{discussions.length} 条公开讨论</span></div>
              <div className="mt-6 divide-y divide-white/8 rounded-2xl border border-white/8 bg-white/[0.02]">
                {discussions.map((item) => (
                  <a key={item.title} href={`/apps/argiai-v8${item.route}`} onClick={(event) => navigateWithinV8(event, item.route, onNavigate)} className="grid min-h-24 gap-3 p-5 hover:bg-white/[0.025] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <span><span className="text-[11px] text-[#14D1A0]">{item.mark}</span><strong className="mt-2 block text-sm font-medium text-white">{item.title}</strong><span className="mt-2 block text-xs text-slate-500">{item.author}</span></span>
                    <span className="inline-flex items-center gap-2 text-xs text-slate-500"><MessageCircle size={13} aria-hidden="true" />{item.replies}</span>
                  </a>
                ))}
              </div>
            </section>

            <section className="border-b border-white/8 py-9">
              <p className="text-xs text-slate-500">圈子精华</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">值得留下来的经验</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {highlights.map((item) => <a key={item.title} href={`/apps/argiai-v8${item.route}`} onClick={(event) => navigateWithinV8(event, item.route, onNavigate)} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 hover:border-[#14D1A0]/30"><h3 className="text-base font-semibold leading-7 text-white">{item.title}</h3><p className="mt-3 text-xs text-slate-500">{item.meta}</p><span className="mt-5 inline-flex items-center gap-2 text-xs text-[#14D1A0]">阅读精华<ArrowRight size={13} aria-hidden="true" /></span></a>)}
              </div>
            </section>

            <section className="border-b border-white/8 py-9">
              <p className="text-xs text-slate-500">活跃成员</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">不同角色一起把问题做实</h2>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {detail.activeMembers.map(([name,role]) => <div key={name} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14D1A0]/12 text-sm font-semibold text-[#14D1A0]">{name[0]}</div><p className="mt-3 text-sm font-medium text-white">{name}</p><p className="mt-1 text-xs text-slate-500">{role}</p></div>)}
              </div>
            </section>

            <section className="py-9">
              <p className="text-xs text-slate-500">近期活动</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">从讨论走向一起参与</h2>
              <a href={`/apps/argiai-v8${detail.activity.route}`} onClick={(event) => navigateWithinV8(event, detail.activity.route, onNavigate)} className="mt-6 grid gap-4 rounded-2xl border border-white/8 bg-white/[0.025] p-5 hover:border-[#14D1A0]/30 sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:items-center"><span className="font-display text-lg text-[#14D1A0]">{detail.activity.date}</span><span><strong className="block text-sm font-medium text-white">{detail.activity.title}</strong><span className="mt-1 block text-xs text-slate-500">{detail.activity.detail}</span></span><ArrowRight size={15} className="text-slate-500" aria-hidden="true" /></a>
            </section>
          </div>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0">
            <div className="space-y-8 xl:sticky xl:top-24">
              <section><p className="text-xs text-slate-500">主理人</p><div className="mt-4 flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#14D1A0]/12 text-lg font-semibold text-[#14D1A0]">{detail.ownerInitial}</div><div><h2 className="text-base font-semibold text-white">{detail.owner}</h2><p className="mt-1 text-xs text-slate-500">{detail.ownerRole}</p></div></div><p className="mt-4 text-sm leading-7 text-slate-400">{detail.ownerBio}</p></section>
              <section className="border-t border-white/8 pt-7"><p className="text-xs text-slate-500">加入条件</p><ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">{detail.conditions.map((condition) => <li key={condition}>{condition}</li>)}</ul></section>
              <section className="border-t border-white/8 pt-7"><h2 className="text-sm font-medium text-white">相关圈子</h2><a href={`/apps/argiai-v8${detail.related.route}`} onClick={(event) => navigateWithinV8(event, detail.related.route, onNavigate)} className="mt-4 block rounded-2xl border border-white/8 p-4 text-sm text-slate-300 hover:border-[#14D1A0]/30">{detail.related.title}</a></section>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

function CircleContentDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const isHighlight = entry.route.includes("/highlights/");
  const isResourceIndex = entry.route.endsWith("/open-source-index");
  const isPracticeRecord = entry.route.endsWith("/practice-record");
  const isStudentIntro = entry.route.endsWith("/student-intro");
  const parentRoute = entry.route.split(/\/(?:posts|highlights)\//)[0];
  const parentLabels: Record<string, string> = {
    "/community/circles/shenzhen-ai": "深圳 AI 青年圈",
    "/community/circles/embodied-ai": "具身智能探索圈",
    "/community/circles/ai-film": "AI 影像与漫剧圈",
    "/community/circles/product-practice": "AI 产品实践圈",
    "/community/circles/learning": "AI 学习与讲师圈",
  };
  const parentLabel = parentLabels[parentRoute] ?? "圈子";
  const [liked, setLiked] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <a href={`/apps/argiai-v8${parentRoute}`} onClick={(event) => navigateWithinV8(event, parentRoute, onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回{parentLabel}</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,0.14),transparent_34%)] px-6 py-9 md:px-10 md:py-12">
          <div className="flex flex-wrap gap-2">{entry.tags.map((tag) => <span key={tag} className="rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-[11px] text-[#14D1A0]">{tag}</span>)}</div>
          <h1 className="mt-6 max-w-4xl text-pretty text-3xl font-semibold leading-tight text-white md:text-5xl">{entry.title}</h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{entry.summary}</p>
          <div className="mt-6 flex flex-wrap items-center gap-5 text-xs text-slate-500"><span>{entry.provider}</span><span>发布于{parentLabel}</span><span>{isHighlight ? "6 分钟阅读" : "18 条回复"}</span></div>
        </header>
        <div className="px-6 py-9 md:px-10 md:py-12">
          {isHighlight && isResourceIndex ? (
            <div className="space-y-10">
              <section><h2 className="text-2xl font-semibold text-white">从运行一个示例开始</h2><p className="mt-4 text-sm leading-8 text-slate-400">先选择与你现有设备匹配的官方或开源示例，确认依赖、控制方式和安全限制，再进入自己的动作设计。</p></section>
              <section><h2 className="text-2xl font-semibold text-white">资料索引</h2><div className="mt-5 grid gap-3 md:grid-cols-2">{[["底盘与控制","设备接口、控制模式与安全边界"],["传感器","相机、雷达和姿态数据入口"],["仿真环境","先在仿真中验证动作与路径"],["示例项目","从官方示例和社区公开项目开始"]].map(([title,detail])=><div key={title} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><h3 className="text-base font-semibold text-white">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{detail}</p><p className="mt-4 text-xs text-slate-500">公开来源入口待整理</p></div>)}</div></section>
              <section><h2 className="text-2xl font-semibold text-white">使用提醒</h2><p className="mt-4 text-sm leading-8 text-slate-400">资料是否适用取决于具体设备、固件和开发环境；涉及真实设备动作时，应先按设备安全说明完成检查。</p></section>
            </div>
          ) : isHighlight ? (
            <div className="space-y-10">
              <section><h2 className="text-2xl font-semibold text-white">先明确为什么要引入</h2><p className="mt-4 text-sm leading-8 text-slate-400">设备选择应从课程目标或项目任务出发，而不是先看参数。先写清使用人、使用频率、预期成果和日常责任人。</p></section>
              <section><h2 className="text-2xl font-semibold text-white">需要逐项确认的内容</h2><ol className="mt-5 grid gap-3 md:grid-cols-2">{["课程或项目目标","场地与安全条件","设备维护责任人","预算与持续成本","开发资料完整度","师生操作门槛","成果记录方式"].map((item,index)=><li key={item} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 text-sm text-slate-300"><span className="mr-3 font-mono text-[#14D1A0]">{String(index+1).padStart(2,'0')}</span>{item}</li>)}</ol></section>
              <section><h2 className="text-2xl font-semibold text-white">继续交流</h2><p className="mt-4 text-sm leading-8 text-slate-400">如果你所在的学校或团队正在做类似准备，可以回到圈子分享场地、课程和设备情况。</p></section>
            </div>
          ) : isPracticeRecord ? (
            <div className="space-y-9">
              <section><h2 className="text-2xl font-semibold text-white">我的记录方法</h2><p className="mt-4 text-sm leading-8 text-slate-400">体验结束后，我会分别写下目标、实际操作、遇到的问题和下一步。这样比单纯保存照片更容易继续学习，也方便向别人说明自己真正做过什么。</p></section>
              <section><h2 className="text-2xl font-semibold text-white">四段式记录</h2><div className="mt-5 grid gap-3 md:grid-cols-2">{[["目标","这次想理解或完成什么"],["操作","实际接触了哪些设备与步骤"],["问题","哪里不懂、哪里失败、原因是什么"],["下一步","准备继续查什么或再做什么"]].map(([title,detail])=><div key={title} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><h3 className="text-base font-semibold text-white">{title}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{detail}</p></div>)}</div></section>
              <section className="rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/5 p-5"><p className="text-xs text-[#14D1A0]">主理人回复</p><p className="mt-3 text-sm leading-8 text-slate-300">这个结构适合新人。建议再补一项“证据”，用链接、截图或文件说明记录对应的真实操作。</p></section>
            </div>
          ) : isStudentIntro ? (
            <div className="space-y-9">
              <section><h2 className="text-2xl font-semibold text-white">我的情况</h2><p className="mt-4 text-sm leading-8 text-slate-400">大二，学过 Python 基础，每周可以投入 6—8 小时。希望从能看懂、能运行的开源示例开始，不急着直接做复杂硬件控制。</p></section>
              <section><h2 className="text-2xl font-semibold text-white">正在寻找</h2><ul className="mt-5 space-y-3 text-sm leading-7 text-slate-300"><li className="rounded-2xl border border-white/8 p-4">有清楚文档和示例的入门项目</li><li className="rounded-2xl border border-white/8 p-4">可以线上参与，必要时在深圳线下交流</li><li className="rounded-2xl border border-white/8 p-4">能留下代码、记录或演示成果</li></ul></section>
              <section className="rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/5 p-5"><p className="text-xs text-[#14D1A0]">圈友建议</p><p className="mt-3 text-sm leading-8 text-slate-300">可以先从仿真环境和传感器数据读取开始，完成一份运行记录后，再申请参加线下设备开放日。</p></section>
            </div>
          ) : entry.route.endsWith("/open-day-prep") ? (
            <div className="space-y-9">
              <section><h2 className="text-2xl font-semibold text-white">问题补充</h2><p className="mt-4 text-sm leading-8 text-slate-400">我希望第一次参加时不只是看热闹，想提前知道应该了解哪些基础概念、现场可以记录什么，以及哪些操作需要听从工作人员安排。</p></section>
              <section className="rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/5 p-5"><p className="text-xs text-[#14D1A0]">主理人回复</p><p className="mt-3 text-sm leading-8 text-slate-300">先选一个想解决的问题，再准备一页记录表：看到什么、亲手做了什么、遇到什么问题、下一步想继续学什么。涉及设备操作时以现场指导为准。</p></section>
              <section><h2 className="text-2xl font-semibold text-white">圈友补充</h2><div className="mt-5 space-y-3">{["先确认活动是否需要自带电脑或安装软件。","如果有目标设备，可以提前看官方安全说明。","现场记录尽量用自己的语言，不要只拍照。"].map((reply,index)=><div key={reply} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 text-sm leading-7 text-slate-300"><span className="mr-2 text-xs text-slate-500">圈友 {index+1}</span>{reply}</div>)}</div></section>
            </div>
          ) : (
            <div className="space-y-9">
              <section>
                <h2 className="text-2xl font-semibold text-white">{isHighlight ? "这份精华解决什么" : "讨论缘起"}</h2>
                <p className="mt-4 text-sm leading-8 text-slate-400">{entry.summary}</p>
              </section>
              <section>
                <h2 className="text-2xl font-semibold text-white">{isHighlight ? "核心内容" : "已经形成的观点"}</h2>
                <div className="mt-5 grid gap-3 md:grid-cols-2">
                  {entry.tags.slice(0, 3).map((tag, index) => (
                    <div key={tag} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5">
                      <p className="text-xs text-[#14D1A0]">{tag}</p>
                      <p className="mt-3 text-sm leading-7 text-slate-300">{index === 0 ? "先把当前问题和对象说清楚。" : index === 1 ? "用可看的作品、案例或记录支撑观点。" : "保留不同角色的补充与后续行动。"}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section className="rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/5 p-5">
                <p className="text-xs text-[#14D1A0]">{isHighlight ? "编辑说明" : "主理人回复"}</p>
                <p className="mt-3 text-sm leading-8 text-slate-300">{isHighlight ? "本页沉淀圈子的公开经验，具体适用情况还需结合自己的目标判断。" : "欢迎继续补充真实场景和可观察结果，让讨论能回到具体问题。"}</p>
              </section>
            </div>
          )}
          <footer className="mt-10 flex flex-wrap gap-3 border-t border-white/8 pt-7">
            <button type="button" aria-pressed={liked} onClick={()=>setLiked(v=>!v)} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/10 px-5 text-sm text-slate-300 hover:border-[#14D1A0]/35"><ThumbsUp size={14} aria-hidden="true" />{liked ? "已点赞" : "点赞"}</button>
            {!isHighlight && <button type="button" aria-expanded={replyOpen} onClick={()=>setReplyOpen(v=>!v)} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/10 px-5 text-sm text-slate-300 hover:border-[#14D1A0]/35"><MessageCircle size={14} aria-hidden="true" />回复讨论</button>}
            {replyOpen && <p role="status" className="w-full text-xs text-[#14D1A0]">当前为页面预览，登录后可参与讨论。</p>}
          </footer>
        </div>
      </article>
    </div>
  );
}

function CocreationDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [saved, setSaved] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const isShortDrama = entry.route.endsWith("/short-drama");
  const isCampusLab = entry.route.endsWith("/campus-lab");
  const isIpArchive = entry.route.endsWith("/ip-archive");
  const copy = isShortDrama
    ? {
        form: "剧本接龙",
        purpose: "接住上一场戏，继续写出人物必须面对的选择",
        premise: "一座只在末班车后出现的站台，能让人听见自己错过的那句话。林澈第一次来到这里，是为了找回失踪三年的姐姐。",
        currentTitle: "第二场 · 没有终点的车票",
        currentDetail: "林澈在售票机里发现一张写着姐姐名字的旧票，检票员却说这张票今天才刚刚售出。",
        progress: [["序章", "顾言", "已完成"], ["第一场", "林简", "已完成"], ["第二场", "沈秋", "已完成"], ["第三场", "等待续写", "可接龙"]],
        contributionTitle: "现在需要续写第三场",
        contributionDetail: "延续站台与车票的设定，让林澈做出第一次无法撤回的选择；建议 800—1500 字。",
        primary: "我来接下一段",
        people: [["顾言", "世界观与序章"], ["林简", "第一场人物冲突"], ["沈秋", "第二场线索推进"]],
        rules: ["保持林澈的目标与人物关系一致", "新增设定要能从前文找到依据", "提交时确认作者署名和引用素材"],
      }
    : isCampusLab
      ? {
          form: "故事共创",
          purpose: "把多个人的情节提案编成一个完整故事",
          premise: "一台被学校淘汰的服务机器人，在毕业季开始替学生保存不愿忘记的声音。故事将从三位学生与机器人的不同关系展开。",
          currentTitle: "故事骨架 · 三个人与一段共同记忆",
          currentDetail: "开端和人物关系已经确定，当前正在收集转折、结尾和能够贯穿全文的关键物件。",
          progress: [["人物", "三位学生与机器人", "已确定"], ["开端", "机器人收到第一段声音", "已确定"], ["转折", "为什么必须删除记忆", "征集中"], ["结尾", "留下什么、放下什么", "征集中"]],
          contributionTitle: "选择一个尚未完成的故事位置",
          contributionDetail: "可提交一个转折提案、一个结尾版本，或补充能推动人物选择的关键细节。",
          primary: "参与故事共创",
          people: [["孟遥", "人物关系"], ["周叙", "开端草稿"], ["叶青", "机器人行为设定"]],
          rules: ["贡献要对应一个明确故事位置", "编辑会保留采用内容和作者署名", "合并前可讨论，公开前再次确认署名"],
        }
      : isIpArchive
        ? {
            form: "角色接龙",
            purpose: "沿着同一个角色继续补全经历、关系和表达",
            premise: "蓝鲸信使会替陌生人送出未能说出口的话，但每完成一次投递，它都会忘记一段自己的经历。",
            currentTitle: "角色资料 · 蓝鲸信使",
            currentDetail: "外形、核心能力和第一段经历已经建立；当前缺少与收信人之间的长期关系，以及能反复出现的动作和语言。",
            progress: [["基础设定", "身份、能力与代价", "已确定"], ["第一次投递", "海边小城", "已完成"], ["重要关系", "固定收信人", "征集中"], ["视觉线索", "动作与随身物件", "征集中"]],
            contributionTitle: "补充一段能改变角色的经历",
            contributionDetail: "可补充人物关系、一次投递经历、固定动作或视觉线索，并说明它与已有设定如何衔接。",
            primary: "补充角色资料",
            people: [["许澄", "核心设定"], ["闻舟", "第一次投递"], ["阿九", "首批视觉线索"]],
            rules: ["不改变已经确定的核心能力与代价", "新增关系要说明与现有经历的时间顺序", "视觉与参考素材需标明来源"],
          }
        : {
            form: "影评共创",
            purpose: "从不同角度读懂同一部作品，再共同形成一篇影评",
            premise: "《机械花园》讲述一名园艺师在废弃城市里照料机械植物，并逐渐发现这些植物保存着居民离开前的记忆。",
            currentTitle: "联合影评 · 三个已经展开的观察角度",
            currentDetail: "叙事、视觉与技术表达已有短评，编辑正在寻找能连接三者的核心判断。",
            progress: [["叙事", "记忆如何推动人物选择", "已有短评"], ["视觉", "机械植物的生命感", "已有短评"], ["技术表达", "生成影像与人工取舍", "已有短评"], ["综合观点", "作品最终成立在哪里", "征集中"]],
            contributionTitle: "提交一个清楚的影评角度",
            contributionDetail: "围绕作品中的具体段落提出观点，并说明为什么这一处影响了你对整部作品的判断。",
            primary: "提交一个影评角度",
            people: [["江屿", "叙事观察"], ["苏禾", "视觉观察"], ["唐宁", "技术表达观察"]],
            rules: ["观点需对应作品中的具体内容", "引用公开资料时附来源", "联合成稿前确认采用内容与作者署名"],
          };

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a href="/apps/argiai-v8/community/co-creation" onClick={(event)=>navigateWithinV8(event,"/community/co-creation",onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#C084FC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C084FC]"><ArrowLeft size={14} aria-hidden="true" />返回共创</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header data-interaction-scope className="relative overflow-hidden border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(192,132,252,0.2),transparent_38%)] px-6 py-9 md:px-10 md:py-12">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_290px] xl:items-end">
            <div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#C084FC]/12 px-3 py-1.5 text-xs font-medium text-[#D8B4FE]">{copy.form}</span><span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">{entry.statusLabel}</span></div><h1 className="mt-5 max-w-4xl text-pretty text-4xl font-semibold leading-tight text-white md:text-6xl">{entry.title}</h1><p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{copy.purpose}</p><div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-300"><span>发起：{entry.provider}</span><span>{copy.people.length} 位当前贡献者</span><span>{copy.progress.filter((item)=>item[2].includes("征集")||item[2].includes("可接")).length} 个开放位置</span></div></div>
            <div className="rounded-[24px] border border-white/12 bg-[#07131E]/92 p-5"><p className="text-sm font-semibold text-white">{copy.contributionTitle}</p><p className="mt-2 text-xs leading-6 text-slate-400">{copy.contributionDetail}</p><button data-skip-product-interaction type="button" onClick={()=>onNavigate(`${entry.route}/apply`)} className="mt-5 min-h-12 w-full rounded-2xl bg-[#C084FC] px-5 text-sm font-semibold text-[#170824] hover:bg-[#D8B4FE]">{copy.primary}</button>{isShortDrama&&<button data-skip-product-interaction type="button" onClick={()=>onNavigate("/community/messages/bind-collab-short-drama")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#C084FC]/35"><MessageCircle size={15} aria-hidden="true" />进入共创群</button>}<button data-skip-product-interaction type="button" aria-pressed={saved} onClick={()=>setSaved(v=>!v)} className="mt-3 min-h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300">{saved?"已收藏":"收藏"}</button></div>
          </div>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-9"><p className="text-xs text-[#C084FC]">{copy.form}主题</p><h2 className="mt-3 text-2xl font-semibold text-white">{copy.purpose}</h2><p className="mt-4 text-sm leading-8 text-slate-300">{copy.premise}</p></section>
            <section className="border-b border-white/8 py-9"><p className="text-xs text-slate-500">当前内容</p><div className="mt-4 rounded-[24px] border border-[#C084FC]/20 bg-[#C084FC]/6 p-6"><span className="text-[11px] text-[#D8B4FE]">可阅读</span><h2 className="mt-3 text-2xl font-semibold text-white">{copy.currentTitle}</h2><p className="mt-4 text-sm leading-8 text-slate-300">{copy.currentDetail}</p><button data-skip-product-interaction type="button" aria-expanded={sampleOpen} onClick={()=>setSampleOpen(v=>!v)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/10 px-5 text-sm text-white">{sampleOpen?"收起内容":"展开当前内容"}<ArrowRight size={14} aria-hidden="true" /></button>{sampleOpen&&<div className="mt-5 border-t border-white/8 pt-5 text-sm leading-8 text-slate-300"><p>{copy.premise}</p><p className="mt-3">{copy.currentDetail}</p></div>}</div></section>
            <section className="border-b border-white/8 py-9"><p className="text-xs text-slate-500">{isShortDrama || isIpArchive ? "接龙进度" : "内容进展"}</p><h2 className="mt-2 text-2xl font-semibold text-white">哪些已经完成，哪里还等你加入</h2><div className="mt-6 space-y-3">{copy.progress.map(([part,content,status])=><div key={part} className="grid gap-3 rounded-2xl border border-white/8 p-4 sm:grid-cols-[90px_minmax(0,1fr)_80px] sm:items-center"><span className="font-mono text-sm text-[#C084FC]">{part}</span><span className="text-sm text-slate-300">{content}</span><span className={`text-xs ${status.includes("征集")||status.includes("可接") ? "text-[#D8B4FE]" : "text-slate-500"}`}>{status}</span></div>)}</div></section>
            <section className="py-9"><p className="text-xs text-slate-500">当前贡献者</p><h2 className="mt-2 text-2xl font-semibold text-white">每个人实际贡献了什么</h2><div className="mt-6 grid gap-4 md:grid-cols-3">{copy.people.map(([name,contribution])=><div key={name} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C084FC]/12 text-sm font-semibold text-[#D8B4FE]">{name.slice(0,1)}</div><h3 className="mt-4 text-base font-semibold text-white">{name}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{contribution}</p></div>)}</div></section>
          </div>
          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0"><div className="space-y-8 xl:sticky xl:top-24"><section><p className="text-xs text-slate-500">参与前请确认</p><ul className="mt-4 space-y-3 text-sm leading-7 text-slate-300">{copy.rules.map((rule)=><li key={rule}>{rule}</li>)}</ul></section><section className="border-t border-white/8 pt-7"><p className="text-xs text-slate-500">本次参与</p><p className="mt-3 text-sm leading-7 text-slate-400">保存后只会留在此设备，不会自动发送给发起方，也不代表内容已经被采用。</p><button data-skip-product-interaction type="button" onClick={()=>onNavigate(`${entry.route}/apply`)} className="mt-4 min-h-12 w-full rounded-2xl bg-[#C084FC] px-5 text-sm font-semibold text-[#170824]">{copy.primary}</button></section><section className="border-t border-white/8 pt-7"><h2 className="text-sm font-medium text-white">相关作品</h2><a href="/apps/argiai-v8/creation/works" onClick={(event)=>navigateWithinV8(event,"/creation/works",onNavigate)} className="mt-4 block rounded-2xl border border-white/8 p-4 text-sm text-slate-300 hover:border-[#C084FC]/30">查看内容创作作品</a></section></div></aside>
        </div>
      </article>
    </div>
  );
}

function KnowledgeDetailPage({
  config,
  onNavigate,
  isLoggedIn,
  onLogin,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  const entry = config.item!;
  const [saved, setSaved] = useState(false);
  const [liked, setLiked] = useState(false);
  const [sourceNotice, setSourceNotice] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(false);
  const [interactionNotice, setInteractionNotice] = useState("");

  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [entry.route]);

  const isAgent = entry.route.endsWith("/agent-intro");
  const isCourse = entry.route.endsWith("/course-selection");
  const isFilm = entry.route.endsWith("/video-story");
  const isWorkNotes = entry.route.endsWith("/work-notes");
  const isCircleHighlight = entry.route.endsWith("/circle-highlight");
  const article = isAgent
    ? {
        kicker: "入门速查",
        lead: "Agent 不是一串固定提示词。判断一个 Agent 是否适合自己，先看它理解什么任务、能调用什么工具，以及每一步由谁确认。",
        sections: [
          ["先从任务开始", "先写清要解决的问题、输入资料和期待结果，再选择模型、工具或工作流。工具很多，不等于任务已经被理解。"],
          ["一次完整执行包含什么", "一个可用 Agent 至少需要目标、上下文、工具、权限、执行过程和结果回执。涉及外部发送、删除或付款时，还需要明确确认。"],
          ["怎么判断是否值得使用", "用同一组真实任务观察结果是否稳定、错误是否可见、失败后能否恢复，以及用户能否知道它实际做了什么。"],
        ],
        quick: [["目标", "要完成的具体结果"], ["工具", "完成任务需要调用的能力"], ["权限", "哪些动作可直接做，哪些要确认"], ["回执", "结果、失败和下一步是否说清楚"]],
      }
    : isCourse
      ? {
          kicker: "选择速查",
          lead: "课程是否值得投入，不只看标题和宣传。先判断讲师、内容结构、学习动作、交付方式和来源是否适合自己的目标。",
          sections: [
            ["先看适合谁", "一门课应该说明起点、适用人群和需要投入的时间。只写“零基础到精通”，不能帮助用户做决定。"],
            ["再看怎么学", "目录要能对应实际内容，学习动作要明确是观看、练习、共学还是提交可选作业，完成条件不能靠猜。"],
            ["最后看能留下什么", "学习记录由用户自愿保存；课程可以提供练习、作品或交流机会，但不把强制认证包装成结果。"],
          ],
          quick: [["讲师", "公开身份与专业方向"], ["结构", "目录与内容是否对应"], ["行动", "用户实际要做什么"], ["来源", "课程由谁提供、在哪里学习"]],
        }
      : isFilm
        ? {
            kicker: "创作方法",
            lead: "AI 影像从剧本走到作品，需要把作者、角色、素材、制作和发布前确认连成一条内容链，而不是只堆生成工具。",
            sections: [
              ["先把故事写清楚", "人物目标、关系和冲突决定作品能否成立。画面生成应服务叙事，而不是反过来用素材拼故事。"],
              ["让素材可追溯", "角色设定、画面、声音和参考资料都应记录来源、版本和实际贡献者，便于协作与后续授权。"],
              ["发布前完成确认", "公开作品前，主创需要核对署名、素材使用条件和展示范围。平台可以协助整理，但不能代替权利人确认。"],
            ],
            quick: [["作者", "故事、人物和内容判断"], ["素材", "画面、声音及来源"], ["制作", "分镜、生成、剪辑与合成"], ["发布", "署名、权利和展示范围确认"]],
          }
        : isWorkNotes
          ? {
              kicker: "经验分享",
              lead: "一份有用的 AI 使用经验，不是罗列工具和步骤，而是让别人看见你遇到了什么问题、试过什么、得到什么，以及哪些情况仍不适用。",
              sections: [
                ["先写问题和原始条件", "说明任务、已有资料、时间与限制。只有输入条件清楚，后续结果才有可比较的意义。"],
                ["记录关键尝试", "保留真正改变结果的操作和判断，不必把每一次点击写成流水账，也不要隐藏失败。"],
                ["把结果和限制一起留下", "展示实际产物、仍存在的问题和适用边界，让下一次使用可以从已知位置继续。"],
              ],
              quick: [["问题", "要解决什么、原始条件是什么"], ["尝试", "哪些改变真正影响了结果"], ["结果", "产物与可观察变化"], ["限制", "哪些情况仍不能复用"]],
            }
          : isCircleHighlight
            ? {
                kicker: "圈子精华",
                lead: "共学的价值不在于再建一个群，而在于围绕同一课程形成公告、讨论、陪伴和自愿提交，让参与者能回到正在学习的具体内容。",
                sections: [
                  ["从课程内容进入", "每次讨论都应指向课程、章节或具体问题，避免群聊与学习内容脱节。"],
                  ["把节奏和讨论放在一起", "公告说明本周内容和活动安排，讨论区保留问题、经验与讲师回复。"],
                  ["提交保持自愿", "课程可提供作业和分享入口，但是否提交、是否公开由学习者决定，不把互动做成固定强制路径。"],
                ],
                quick: [["课程", "所有互动回到具体内容"], ["公告", "说明当前节奏和变化"], ["讨论", "保留问题、经验与回复"], ["提交", "按课程配置并由用户自愿选择"]],
              }
        : {
            kicker: "硬件入门",
            lead: "第一次了解具身智能，先从真实使用场景、设备能力、开发资料和安全要求建立资料链，再决定看哪一类产品。",
            sections: [
              ["从场景而不是参数开始", "教学、展示、研究和生产需要的设备能力不同。先写清使用人、场地和任务，再看参数。"],
              ["核对开发与维护条件", "开放接口、示例项目、维修支持和持续成本，往往比单个性能数字更影响能否长期使用。"],
              ["真实设备先守住安全", "涉及动作、负载、移动和现场操作时，以设备说明和专业人员指导为准，公开资料不能替代安全培训。"],
            ],
            quick: [["场景", "谁在什么环境中使用"], ["能力", "设备能完成哪些动作"], ["开发", "接口、文档和示例是否完整"], ["服务", "维护、安全与持续成本"]],
          };

  const related = [
    { title: "选一门 AI 课程前，先看清这五件事", route: "/community/knowledge/course-selection" },
    { title: "AI 影像项目如何从剧本走到作品", route: "/community/knowledge/video-story" },
    { title: "第一次了解具身智能，从哪些公开资料开始", route: "/community/knowledge/hardware-start" },
    { title: "我怎样把一次 AI 尝试整理成可复用经验", route: "/community/knowledge/work-notes" },
    { title: "共学怎样嵌入课程，而不是再建一个空群", route: "/community/knowledge/circle-highlight" },
  ].filter((item) => item.route !== entry.route).slice(0, 2);

  return (
    <div data-page-id="UI-C016" className="mx-auto max-w-7xl pb-16">
      <a href="/apps/argiai-v8/community/knowledge" onClick={(event) => navigateWithinV8(event, "/community/knowledge", onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#60A5FA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60A5FA]"><ArrowLeft size={14} aria-hidden="true" />返回知识精选</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(96,165,250,0.18),transparent_38%)] px-6 py-9 md:px-10 md:py-12">
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#60A5FA]/12 px-3 py-1.5 text-xs font-medium text-[#93C5FD]">{article.kicker}</span>{entry.tags.map((tag) => <span key={tag} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">{tag}</span>)}</div>
          <h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-tight text-white md:text-6xl">{entry.title}</h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{article.lead}</p>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500"><span>{entry.provider}</span><span>站内精选导读</span><span>更新于 {entry.updatedAt}</span></div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_320px]">
          <main className="px-6 py-4 md:px-10">
            {article.sections.map(([title, text], index) => (
              <section id={`knowledge-section-${index + 1}`} key={title} className="scroll-mt-24 border-b border-white/8 py-10">
                <h2 className="text-2xl font-semibold text-white">{title}</h2>
                <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{text}</p>
              </section>
            ))}
            <section id="knowledge-quick-card" className="scroll-mt-24 border-b border-white/8 py-10">
              <p className="text-xs text-[#60A5FA]">快速查看</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">四项速查卡</h2>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">{article.quick.map(([title, text]) => <div key={title} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5"><h3 className="text-base font-semibold text-white">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{text}</p></div>)}</div>
            </section>
            <section className="py-10">
              <p className="text-xs text-slate-500">继续阅读</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">相关知识精选</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-2">{related.map((item) => <a key={item.route} href={`/apps/argiai-v8${item.route}`} onClick={(event) => navigateWithinV8(event, item.route, onNavigate)} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 hover:border-[#60A5FA]/35"><h3 className="text-base font-semibold leading-7 text-white">{item.title}</h3><span className="mt-5 inline-flex items-center gap-2 text-xs text-[#93C5FD]">阅读资料<ArrowRight size={13} aria-hidden="true" /></span></a>)}</div>
            </section>
          </main>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0">
            <div className="space-y-7 xl:sticky xl:top-24">
              <section><p className="text-xs text-slate-500">阅读目录</p><nav aria-label="文章目录" className="mt-4 space-y-2">{article.sections.map(([title], index) => <a key={title} href={`#knowledge-section-${index + 1}`} className="block min-h-11 rounded-xl border border-white/8 px-4 py-3 text-sm text-slate-300 hover:border-[#60A5FA]/35">{title}</a>)}<a href="#knowledge-quick-card" className="block min-h-11 rounded-xl border border-white/8 px-4 py-3 text-sm text-slate-300 hover:border-[#60A5FA]/35">四项速查卡</a></nav></section>
              <section className="border-t border-white/8 pt-7"><p className="text-xs text-slate-500">来源</p><p className="mt-3 text-sm font-medium text-white">{entry.provider}</p><p className="mt-2 text-xs leading-6 text-slate-500">{entry.source}</p>{entry.facts?.length ? <ul className="mt-3 space-y-1.5 text-xs leading-6 text-slate-500">{entry.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul> : null}<p className="mt-2 text-xs leading-6 text-slate-500">完整资料由飞书知识库持有；这里提供精选导读。</p><button data-skip-product-interaction type="button" onClick={() => setSourceNotice(true)} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#60A5FA]/35 px-5 text-sm font-semibold text-[#93C5FD] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD]">原文暂不可用<ExternalLink size={14} aria-hidden="true" /></button>{sourceNotice && <p role="status" className="mt-3 text-xs leading-6 text-[#93C5FD]">这份导读的原文入口暂时不可用。你可以先阅读导读，稍后再试。</p>}</section>
              <section className="border-t border-white/8 pt-7"><button data-skip-product-interaction type="button" aria-pressed={saved} onClick={() => { if (!isLoggedIn) { setInteractionNotice("登录后可以收藏资料；当前没有保存收藏。"); onLogin(); return; } setSaved((value) => !value); setInteractionNotice(saved ? "已从收藏中移除。" : "已收藏在此设备。"); }} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"><Bookmark size={14} aria-hidden="true" />{!isLoggedIn ? "登录后收藏" : saved ? "已收藏" : "收藏资料"}</button><button data-skip-product-interaction type="button" aria-pressed={liked} onClick={() => { if (!isLoggedIn) { setInteractionNotice("登录后可以点赞；当前没有记录点赞。"); onLogin(); return; } setLiked((value) => !value); setInteractionNotice(liked ? "已取消点赞。" : "已点赞。"); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"><ThumbsUp size={14} aria-hidden="true" />{!isLoggedIn ? "登录后点赞" : liked ? "已点赞" : "点赞"}</button>{interactionNotice ? <p role="status" aria-live="polite" className="mt-3 text-xs leading-6 text-[#93C5FD]">{interactionNotice}</p> : null}</section>
              <section className="border-t border-white/8 pt-7"><button data-skip-product-interaction type="button" aria-expanded={feedbackNotice} onClick={() => setFeedbackNotice((value) => !value)} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"><Flag size={14} aria-hidden="true" />反馈内容问题</button>{feedbackNotice && <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.025] p-4"><p role="status" className="text-xs leading-6 text-slate-300">请记录具体段落、问题和可参考来源。反馈入口暂时不可用，当前不会发送任何内容。</p></div>}</section>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

function OpportunityDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [saved, setSaved] = useState(false);
  const isIntern = entry.route.endsWith("/ai-product-intern");
  const isShowcase = entry.route.endsWith("/campus-showcase");
  const isCreator = entry.route.endsWith("/creator-call");
  const detail = isIntern
    ? { type: "实习", compensation: "实习补贴面议", location: "深圳 · 可协商部分远程", duration: "3 个月起", deadline: "2026.09.15", duties: ["参与用户访谈与需求整理", "协助梳理社区内容对象和页面关系", "记录原型验证结果并跟进改进"], requirements: ["对 AI 产品和社区内容有持续兴趣", "能清楚表达问题、过程和结论", "每周可稳定投入 3 天以上"], materials: ["一份简历", "可选作品集", "可选附带学习记录"] }
    : isShowcase
      ? { type: "作品征集", compensation: "公开展示与交流机会", location: "线上提交 · 入选后线下展示", duration: "单次征集", deadline: "2026.09.05", duties: ["提交一件可公开展示的 AI 实践作品", "说明作品目标、过程和实际完成情况", "入选后配合确认展示资料"], requirements: ["课程作品、短剧、应用原型或硬件实践均可", "作品须由提交者拥有展示权", "虚拟素材和外部素材需说明来源"], materials: ["作品链接或文件", "300 字以内作品说明", "主创与展示授权信息"] }
      : isCreator
        ? { type: "创作者征集", compensation: "专题展示与合作洽谈", location: "线上协作", duration: "专题期 4 周", deadline: "2026.09.10", duties: ["围绕同一主题提交公开作品", "补充创作说明和主创资料", "参与一次专题交流或联合点评"], requirements: ["作者、编辑等专业方向均以作者身份参与", "作品有明确主题和可阅读的创作说明", "确认公开范围和联系偏好"], materials: ["作品或作品集", "作者简介", "公开展示范围"] }
        : { type: "志愿者", compensation: "活动参与与志愿服务记录", location: "深圳 · 线下", duration: "活动当日 6 小时", deadline: "2026.08.24", duties: ["协助现场签到和参与者引导", "记录公开活动内容与作品展示", "活动后整理可公开的图文素材"], requirements: ["能按活动时间到场", "沟通清楚并尊重参与者隐私", "对机器人或硬件实践有兴趣"], materials: ["基础个人资料", "可参与时间", "相关活动或内容经验（可选）"] };

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <a href="/apps/argiai-v8/community/opportunities" onClick={(event) => navigateWithinV8(event, "/community/opportunities", onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]"><ArrowLeft size={14} aria-hidden="true" />返回机会</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header data-interaction-scope className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(246,193,119,0.18),transparent_38%)] px-6 py-9 md:px-10 md:py-12">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-end">
            <div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#F6C177]/12 px-3 py-1.5 text-xs font-medium text-[#F6C177]">{detail.type}</span><span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">{entry.statusLabel}</span></div><h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-tight text-white md:text-6xl">{entry.title}</h1><p className="mt-5 max-w-3xl text-base leading-8 text-slate-200 md:text-lg">{entry.summary}</p><div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300"><span>{entry.provider}</span><span>{detail.location}</span><span>{detail.compensation}</span></div></div>
            <div className="rounded-[24px] border border-white/12 bg-[#07131E]/92 p-5"><p className="text-xs text-slate-500">申请截止</p><p className="mt-2 text-lg font-semibold text-white">{detail.deadline}</p><p className="mt-4 text-xs leading-6 text-slate-400">申请前选择要提交的简历、作品和学习记录。学习记录只有在你主动选择后才会附带。</p><button data-skip-product-interaction type="button" onClick={() => onNavigate(`${entry.route}/apply`)} className="mt-5 min-h-12 w-full rounded-2xl bg-[#F6C177] px-5 text-sm font-semibold text-[#1A1004] hover:bg-[#FFD8A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]">申请这个机会</button>{isIntern&&<button data-skip-product-interaction type="button" onClick={() => onNavigate("/community/messages/bind-opportunity-ai-product")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#F6C177]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]"><MessageCircle size={15} aria-hidden="true" />进入机会沟通</button>}<button data-skip-product-interaction type="button" aria-pressed={saved} onClick={() => setSaved((value) => !value)} className="mt-3 min-h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]">{saved ? "已收藏" : "收藏机会"}</button></div>
          </div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_320px]">
          <main className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-10"><p className="text-xs text-[#F6C177]">你会参与什么</p><h2 className="mt-2 text-2xl font-semibold text-white">职责与参与内容</h2><div className="mt-6 space-y-3">{detail.duties.map((item, index) => <div key={item} className="grid gap-3 rounded-2xl border border-white/8 bg-white/[0.025] p-5 sm:grid-cols-[32px_minmax(0,1fr)]"><span className="font-mono text-sm text-[#F6C177]">{String(index + 1).padStart(2, "0")}</span><p className="text-sm leading-7 text-slate-300">{item}</p></div>)}</div></section>
            <section className="border-b border-white/8 py-10"><p className="text-xs text-slate-500">适合谁</p><h2 className="mt-2 text-2xl font-semibold text-white">参与要求</h2><ul className="mt-6 grid gap-3 md:grid-cols-2">{detail.requirements.map((item) => <li key={item} className="flex gap-3 rounded-2xl border border-white/8 p-5 text-sm leading-7 text-slate-300"><CheckCircle2 size={16} className="mt-1 shrink-0 text-[#F6C177]" aria-hidden="true" />{item}</li>)}</ul></section>
            <section className="border-b border-white/8 py-10"><p className="text-xs text-slate-500">准备申请</p><h2 className="mt-2 text-2xl font-semibold text-white">需要哪些资料</h2><div className="mt-6 grid gap-3 sm:grid-cols-3">{detail.materials.map((item) => <div key={item} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 text-sm leading-7 text-slate-300">{item}</div>)}</div><p className="mt-5 text-xs leading-6 text-slate-500">简历、作品和学习记录分别选择；未选择的资料不会随本次申请发送。</p></section>
            <section className="py-10"><p className="text-xs text-slate-500">发布方</p><h2 className="mt-2 text-2xl font-semibold text-white">{entry.provider}</h2><p className="mt-4 max-w-3xl text-sm leading-8 text-slate-400">负责本机会的信息、申请处理和后续联系。联系资料只在双方需要继续沟通时按用户选择展示。</p></section>
          </main>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0"><div className="space-y-7 xl:sticky xl:top-24"><section><p className="text-xs text-slate-500">机会信息</p><dl className="mt-4 space-y-4 text-sm"><div><dt className="text-slate-500">类型</dt><dd className="mt-1 text-white">{detail.type}</dd></div><div><dt className="text-slate-500">地点</dt><dd className="mt-1 text-white">{detail.location}</dd></div><div><dt className="text-slate-500">时长</dt><dd className="mt-1 text-white">{detail.duration}</dd></div><div><dt className="text-slate-500">报酬或回馈</dt><dd className="mt-1 text-white">{detail.compensation}</dd></div></dl></section><section className="border-t border-white/8 pt-7"><p className="text-xs text-slate-500">申请后</p><p className="mt-3 text-sm leading-7 text-slate-400">提交后可在“我的机会”查看处理结果。提交不代表录用、入选或合作成立。</p></section><section className="border-t border-white/8 pt-7"><button data-skip-product-interaction type="button" onClick={() => onNavigate("/profile/opportunities")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]">查看我的机会<ArrowRight size={14} aria-hidden="true" /></button></section></div></aside>
        </div>
      </article>
    </div>
  );
}

function AssignmentDetailPage({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
}) {
  const entry = config.item!;
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [openEvidence, setOpenEvidence] = useState<number | null>(null);
  const isAgent = entry.route.endsWith("/first-agent");
  const isPoster = entry.route.endsWith("/course-poster");
  const isRobot = entry.route.endsWith("/robot-observation");
  const detail = isAgent
    ? { course: "从零做出第一个 AI Agent", courseRoute: "/learning/courses/prompt-engineering", chapter: "实践 03 · 完成一次有结果的工具调用", author: "许言", direction: "AI 产品入门", result: "我做了一个把会议记录整理成待办清单的 Agent。它会先识别决定、责任人和时间，再输出可以逐项检查的结果。", evidence: [["输入与输出记录", "一次完整的任务演示", "输入是一份 18 分钟会议记录；输出分为三个决定、四位责任人和六项带时间的待办。"], ["任务说明", "目标、输入、工具和预期结果", "目标：把会议记录变成可跟进的清单。输入：会议文字。工具：内容解析与结构化输出。"], ["复盘记录", "两次失败及修改方法", "第一次漏掉模糊时间，第二次把讨论误写成决定；修改后增加时间不确定提示和决定判定条件。"]], teacher: "目标和结果已经能对应。下一步建议补一次异常输入，说明工具不可用时用户会看到什么。" }
    : isPoster
      ? { course: "如何选择适合自己的 AI 课程", courseRoute: "/learning/courses/d2l", chapter: "练习 02 · 比较课程信息", author: "林悦", direction: "学习方法", result: "我选了三门公开课程，从讲师、目录、学习动作、时间和来源五个维度进行比较，并把自己的选择理由整理成海报。", evidence: [["海报文字版", "课程比较海报的可读内容", "海报按适合人群、讲师、目录、学习动作和时间排列三门课程，并把最终选择用高亮结论说明。"], ["资料来源", "三门课程的公开介绍", "三项来源分别对应课程提供方公开介绍；正式外部链接尚未接入本页。"], ["选择说明", "为什么最后选择其中一门", "我优先选择目录清楚、有一次真实练习、每周投入不超过 5 小时的课程。"]], teacher: "比较维度清楚，建议把“适合谁”放到海报更醒目的位置，方便读者先判断是否与自己有关。" }
      : isRobot
        ? { course: "具身智能体验入门", courseRoute: "/learning/courses/hung-yi-lee-ml", chapter: "现场练习 · 观察与记录", author: "陈昊", direction: "硬件实践", result: "我记录了第一次接触教育机器人的目标、实际操作、遇到的问题和下一步，没有把参观照片直接当成学习结果。", evidence: [["现场记录", "设备与操作步骤的文字说明", "设备为教育机器人演示机；我完成了启动前检查、观察预设动作和记录停止方式，没有独立修改控制参数。"], ["问题清单", "三个没有理解清楚的问题", "问题包括传感器数据在哪里查看、动作失败如何恢复、不同场地是否需要重新标定。"], ["下一步", "准备继续查阅的公开资料", "先阅读设备安全说明和公开示例，再尝试在仿真环境记录一次动作执行。"]], teacher: "记录真实，不回避没做成的部分。下一次可以补充设备型号和安全要求，便于别人理解场景。" }
        : { course: "AI 短视频脚本创作系统", courseRoute: "/learning/courses/v1-4", chapter: "练习 04 · 三幕结构与分镜", author: "周可", direction: "作者与影像", result: "我先写人物目标和冲突，再做九格分镜。第二版删掉了三个只展示画面、没有推动故事的镜头。", evidence: [["分镜文字版", "九个镜头及画面说明", "镜头从主人公发现异常开始，经过两次选择推动冲突，最后用一个未完成的动作留下下一场的悬念。"], ["人物设定", "目标、阻碍和关系", "主人公想保住一段被删除的记忆；阻碍来自时间限制，以及与搭档对风险的不同判断。"], ["修改记录", "第一版到第二版的取舍", "第二版删除三个只展示世界观的镜头，把信息放进人物行动和对话。"]], teacher: "故事推进比第一版清楚。建议继续检查结尾是否由人物选择推动，而不是依赖旁白解释。" };
  const related = [
    ["用一张海报讲清我的 AI 课程选择", "/community/assignments/course-poster"],
    ["第一次机器人体验观察记录", "/community/assignments/robot-observation"],
    ["三幕短剧分镜练习", "/community/assignments/storyboard-practice"],
    ["我的第一个AI Agent作品", "/community/assignments/first-agent"],
  ].filter(([, route]) => route !== entry.route).slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl pb-16">
      <a href={`/apps/argiai-v8${detail.courseRoute}`} onClick={(event) => navigateWithinV8(event, detail.courseRoute, onNavigate)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"><ArrowLeft size={14} aria-hidden="true" />返回关联课程</a>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,0.16),transparent_38%)] px-6 py-9 md:px-10 md:py-12">
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#14D1A0]/10 px-3 py-1.5 text-xs font-medium text-[#14D1A0]">学习者自主公开</span>{entry.tags.map((tag) => <span key={tag} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">{tag}</span>)}</div>
          <h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-tight text-white md:text-6xl">{entry.title}</h1>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-slate-300"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/5 font-semibold text-[#14D1A0]">{detail.author[0]}</div><span>{detail.author}</span><span>{detail.direction}</span><span>公开于 2026.08.12</span></div>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_300px]">
          <main className="px-6 py-4 md:px-10">
            <section className="border-b border-white/8 py-10"><p className="text-xs text-[#14D1A0]">作业内容</p><h2 className="mt-2 text-2xl font-semibold text-white">我完成了什么</h2><p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{detail.result}</p></section>
            <section className="border-b border-white/8 py-10"><p className="text-xs text-slate-500">成果证据</p><h2 className="mt-2 text-2xl font-semibold text-white">可以查看的内容</h2><div className="mt-6 grid gap-4 md:grid-cols-3">{detail.evidence.map(([title, text], index) => <button data-skip-product-interaction type="button" key={title} aria-expanded={openEvidence === index} onClick={() => setOpenEvidence((value) => value === index ? null : index)} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 text-left hover:border-[#14D1A0]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"><h3 className="text-base font-semibold text-white">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{text}</p><span className="mt-5 inline-flex items-center gap-2 text-xs text-[#14D1A0]">{openEvidence === index ? "收起内容" : "打开内容"}<ArrowRight size={13} aria-hidden="true" /></span></button>)}</div>{openEvidence !== null && <div className="mt-5 rounded-[24px] border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-6"><p className="text-xs text-[#14D1A0]">{detail.evidence[openEvidence][0]}</p><p className="mt-4 text-sm leading-8 text-slate-300">{detail.evidence[openEvidence][2]}</p></div>}</section>
            <section className="border-b border-white/8 py-10"><p className="text-xs text-slate-500">讲师点评</p><div className="mt-4 rounded-[24px] border border-[#F6C177]/18 bg-[#F6C177]/6 p-6"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6C177]/12 text-sm font-semibold text-[#F6C177]">林</div><div><h2 className="text-base font-semibold text-white">林夏</h2><p className="mt-1 text-xs text-slate-500">课程讲师 · 点评于 2026.08.13</p></div></div><p className="mt-5 text-sm leading-8 text-slate-300">{detail.teacher}</p></div></section>
            <section className="py-10"><p className="text-xs text-slate-500">其他公开成果</p><h2 className="mt-2 text-2xl font-semibold text-white">看看学习者自愿公开的内容</h2><div className="mt-6 grid gap-4 md:grid-cols-3">{related.map(([title, route]) => <a key={route} href={`/apps/argiai-v8${route}`} onClick={(event) => navigateWithinV8(event, route, onNavigate)} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 hover:border-[#14D1A0]/30"><h3 className="text-sm font-semibold leading-7 text-white">{title}</h3><span className="mt-5 inline-flex items-center gap-2 text-xs text-[#14D1A0]">查看公开成果<ArrowRight size={13} aria-hidden="true" /></span></a>)}</div></section>
          </main>

          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0"><div className="space-y-7 xl:sticky xl:top-24"><section><p className="text-xs text-slate-500">关联课程</p><h2 className="mt-3 text-base font-semibold leading-7 text-white">{detail.course}</h2><p className="mt-2 text-xs leading-6 text-slate-500">{detail.chapter}</p><button data-skip-product-interaction type="button" onClick={() => onNavigate(detail.courseRoute)} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#06101A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">查看课程<ArrowRight size={14} aria-hidden="true" /></button></section><section className="border-t border-white/8 pt-7"><div className="grid grid-cols-2 gap-3"><button data-skip-product-interaction type="button" aria-pressed={liked} onClick={() => setLiked((value) => !value)} className="min-h-11 rounded-2xl border border-white/10 text-sm text-slate-300">{liked ? "已点赞" : "点赞"}</button><button data-skip-product-interaction type="button" aria-pressed={saved} onClick={() => setSaved((value) => !value)} className="min-h-11 rounded-2xl border border-white/10 text-sm text-slate-300">{saved ? "已收藏" : "收藏"}</button></div><button data-skip-product-interaction type="button" aria-expanded={commentOpen} onClick={() => setCommentOpen((value) => !value)} className="mt-3 min-h-11 w-full rounded-2xl border border-white/10 text-sm text-slate-300">参与讨论</button>{commentOpen && <p role="status" className="mt-3 text-xs leading-6 text-[#14D1A0]">当前为页面预览，登录并接入互动服务后可围绕这份公开成果留言。</p>}</section><section className="border-t border-white/8 pt-7"><p className="text-xs leading-6 text-slate-500">这份成果由学习者主动公开。公开展示不会改变个人中心里的原始学习记录；作者可在自己的成果管理中调整公开范围。</p></section></div></aside>
        </div>
      </article>
    </div>
  );
}

export default function CommunityDetailPage({
  config,
  onBack,
  onNavigate,
  isLoggedIn,
  onLogin,
}: {
  config: V2PageConfig;
  onBack: () => void;
  onNavigate: (path: string) => void;
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  const entry = config.item!;
  const contract = contractFor(config);
  const related = relatedFor(contract.kind);
  const [saved, setSaved] = useState(false);
  const [shared, setShared] = useState(false);
  const [liked, setLiked] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [messageSent, setMessageSent] = useState(false);
  const [primaryNotice, setPrimaryNotice] = useState("");

  if (contract.kind === "daily") {
    return <DailyEditionPage config={config} onBack={onBack} onNavigate={onNavigate} />;
  }
  if (contract.kind === "event") {
    return <EventDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "space") {
    return <OpcSpaceDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "opcProject") {
    return <OpcProjectDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "circle") {
    if (config.route.includes("/posts/") || config.route.includes("/highlights/")) {
      return <CircleContentDetailPage config={config} onNavigate={onNavigate} />;
    }
    return <CircleDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "cocreation") {
    return <CocreationDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "knowledge") {
    return <KnowledgeDetailPage config={config} onNavigate={onNavigate} isLoggedIn={isLoggedIn} onLogin={onLogin} />;
  }
  if (contract.kind === "opportunity") {
    return <OpportunityDetailPage config={config} onNavigate={onNavigate} />;
  }
  if (contract.kind === "assignment") {
    return <AssignmentDetailPage config={config} onNavigate={onNavigate} />;
  }

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <button
        data-skip-product-interaction
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]"
      >
        <ArrowLeft size={14} />
        返回
      </button>

      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header
          className={`relative overflow-hidden bg-gradient-to-br ${kindAccent[contract.kind]} via-[#06101A] to-[#02060A] px-6 py-8 md:px-10 md:py-12`}
        >
          <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-[#14D1A0]">
                  {contract.label}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-300">
                  {entry.statusLabel}
                </span>
              </div>
              <h1 className="mt-5 max-w-4xl text-3xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
                {entry.title}
              </h1>
              <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
                {entry.summary}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {entry.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-white/9 bg-black/15 px-3 py-1.5 text-xs text-slate-400"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <img width={1200} height={800}
              src={entry.cover}
              alt=""
              className="aspect-[4/3] w-full rounded-[24px] border border-white/10 object-cover shadow-2xl shadow-black/35"
            />
          </div>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
          <main className="px-6 py-8 md:px-10 md:py-12">
            <section className="border-b border-white/8 pb-10">
              <p className="text-xs font-medium text-[#14D1A0]">
                {contract.introTitle}
              </p>
              <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-200">
                {entry.summary}
              </p>
              {!!entry.facts?.length && (
                <div className="mt-6 grid gap-3 md:grid-cols-2">
                  {entry.facts.map((fact) => (
                    <div
                      key={fact}
                      className="flex gap-3 rounded-2xl border border-white/8 bg-white/[0.035] p-4 text-sm leading-6 text-slate-400"
                    >
                      <CheckCircle2
                        size={16}
                        className="mt-1 shrink-0 text-[#14D1A0]"
                      />
                      {fact}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {contract.blocks.map((block) => (
                <section
                  key={block.title}
                  className="border-b border-white/8 py-10 last:border-0"
                >
                  <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
                    <div>
                      <h2 className="text-xl font-semibold text-white">
                        {block.title}
                      </h2>
                      <p className="mt-3 text-sm leading-6 text-slate-500">
                        {block.description}
                      </p>
                    </div>
                    <div
                      className={`grid gap-3 ${block.tone === "accent" ? "sm:grid-cols-1" : "sm:grid-cols-2"}`}
                    >
                      {block.items.map((item, index) => (
                        <div
                          key={item}
                          className={`rounded-2xl border p-4 text-sm leading-6 ${block.tone === "accent" && index === 0 ? "border-[#14D1A0]/25 bg-[#14D1A0]/8 text-slate-200" : "border-white/8 bg-white/[0.03] text-slate-400"}`}
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ))}

            {contract.kind === "event" && entry.statusLabel === "进行中" && (
              <section className="border-b border-white/8 py-10">
                <p className="text-xs font-medium text-[#14D1A0]">活动进行中</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">进入现场直播</h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">
                  直播入口和现场通知由发起方提供，进入前请确认当前场次与时间。
                </p>
              </section>
            )}

            {contract.kind === "event" && entry.statusLabel === "已结束" && (
              <section className="border-b border-white/8 py-10">
                <p className="text-xs font-medium text-[#F6C177]">活动已结束</p>
                <h2 className="mt-2 text-2xl font-semibold text-white">回顾这次活动</h2>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {["活动照片", "公开回放", "重点观点与后续活动"].map((item) => (
                    <div key={item} className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-sm text-slate-300">
                      {item}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>

          <aside className="border-t border-white/8 bg-black/15 p-6 lg:border-l lg:border-t-0 md:p-8">
            <div className="sticky top-24 space-y-6">
              <div>
                <p className="text-xs text-slate-500">
                  {contract.kind === "event" ? "活动发起方" : "内容提供"}
                </p>
                <p className="mt-2 text-base font-medium text-white">
                  {entry.provider}
                </p>
                {contract.kind === "event" && (
                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    负责活动信息、报名通知和现场组织；正式身份以发起方提交的信息为准。
                  </p>
                )}
                <div className="mt-4 space-y-3 text-xs leading-5 text-slate-500">
                  <p className="flex items-start gap-2">
                    <ShieldCheck size={14} className="mt-0.5 shrink-0" />
                    {entry.source}
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock3 size={14} className="mt-0.5 shrink-0" />
                    {contract.kind === "daily"
                      ? `日报日期 2026-08-14 · 来源最后核验 ${entry.updatedAt}`
                      : `更新于 ${entry.updatedAt}`}
                  </p>
                </div>
              </div>

              {contract.kind === "event" && (
                <div className="border-t border-white/8 pt-6">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <p className="text-[10px] text-slate-500">已报名</p>
                      <p className="mt-2 text-lg font-semibold text-white">126 人</p>
                    </div>
                    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <p className="text-[10px] text-slate-500">名额</p>
                      <p className="mt-2 text-lg font-semibold text-white">200 人</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    报名截止时间以发起方最新通知为准。
                  </p>
                </div>
              )}

              <div className="border-t border-white/8 pt-6">
                <button
                  data-skip-product-interaction
                  onClick={() => {
                    if (contract.primaryRoute)
                      onNavigate(contract.primaryRoute);
                    else if (contract.kind === "knowledge")
                      setPrimaryNotice(
                        "飞书原文链接尚未接入；当前可先收藏导读，接入后将从这里打开准确原文。",
                      );
                    else setShared(true);
                  }}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] text-sm font-semibold text-[#010409]"
                >
                  {contract.primaryLabel}
                  {contract.kind === "knowledge" ? (
                    <ExternalLink size={15} />
                  ) : (
                    <ArrowRight size={15} />
                  )}
                </button>
                <button
                  data-skip-product-interaction
                  aria-pressed={saved}
                  onClick={() => setSaved((value) => !value)}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/4 text-sm text-slate-300"
                >
                  <Bookmark size={14} />
                  {saved ? "已收藏" : contract.secondaryLabel}
                </button>
                <button
                  data-skip-product-interaction
                  onClick={() => setShared(true)}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-400"
                >
                  <Share2 size={14} />
                  分享
                </button>
                {contract.kind === "event" && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      aria-pressed={liked}
                      onClick={() => setLiked((value) => !value)}
                      className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300"
                    >
                      <ThumbsUp size={14} />
                      {liked ? "已点赞" : "点赞"}
                    </button>
                    <button
                      type="button"
                      aria-expanded={messageOpen}
                      onClick={() => setMessageOpen((value) => !value)}
                      className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300"
                    >
                      <MessageCircle size={14} />
                      留言
                    </button>
                  </div>
                )}
                {contract.kind === "event" && messageOpen && (
                  <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                    <label htmlFor="event-organizer-message" className="text-xs font-medium text-slate-300">
                      给发起方留言
                    </label>
                    <textarea
                      id="event-organizer-message"
                      value={messageText}
                      onChange={(event) => {
                        setMessageText(event.target.value);
                        setMessageSent(false);
                      }}
                      rows={3}
                      placeholder="写下想咨询的活动问题"
                      className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs leading-5 text-white outline-none focus:border-[#14D1A0]/45"
                    />
                    <p className="mt-2 text-[11px] leading-5 text-slate-500">
                      留言仅发起方和平台运营可见，不会发布到公开讨论区。
                    </p>
                    <button
                      type="button"
                      disabled={!messageText.trim()}
                      onClick={() => setMessageSent(true)}
                      className="mt-3 h-9 w-full rounded-xl bg-white/8 text-xs font-medium text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      发送留言
                    </button>
                    {messageSent && (
                      <p role="status" className="mt-2 text-xs text-[#14D1A0]">
                        当前为页面预览，留言尚未真实发送。
                      </p>
                    )}
                  </div>
                )}
                {shared && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-[#14D1A0]/20 bg-[#14D1A0]/7 p-3 text-xs leading-5 text-[#14D1A0]"
                  >
                    已准备此内容的分享链接。
                  </p>
                )}
                {primaryNotice && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-3 text-xs leading-5 text-[#F6C177]"
                  >
                    {primaryNotice}
                  </p>
                )}
              </div>

              <div className="border-t border-white/8 pt-6 text-xs leading-6 text-slate-500">
                <p>{contract.statusNote}</p>
                <button className="mt-3 inline-flex items-center gap-2 text-slate-500 hover:text-slate-300">
                  <Flag size={13} />
                  纠错或举报
                </button>
              </div>

              <div className="border-t border-white/8 pt-6">
                <h2 className="text-sm font-medium text-white">{related.title}</h2>
                <div className="mt-3 space-y-3">
                  {related.items.map((item) => (
                    <button
                      key={`${item.route}-${item.title}`}
                      type="button"
                      data-skip-product-interaction
                      onClick={() => onNavigate(item.route)}
                      className="group block w-full rounded-2xl border border-white/8 bg-white/[0.025] p-4 text-left transition hover:border-[#14D1A0]/30 hover:bg-white/[0.045]"
                    >
                      <p className="text-sm font-medium text-slate-200 group-hover:text-white">{item.title}</p>
                      <p className="mt-1.5 text-xs leading-5 text-slate-500">{item.meta}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
