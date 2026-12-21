/* ============================================================
   阿吉观察 · 数据层（阿吉的传媒厂牌：现场、访谈、观点）
   v8.11：单篇 DailyArticle 结构，头条也是一篇 entry。
   原则：期号原生形态、点开即读、每条有来源、零说教
   ============================================================ */

/* v8.32：栏目定为四项——AI资讯 / 人物访谈 / 活动现场 / 行业观点；往期只是历史入口，不算栏目 */
export type DailySection = "news" | "interview" | "events" | "opinion";

export interface DailyArticle {
  id: string;
  issueNo: number;
  section: DailySection;
  date: string;
  editor: string;
  title: string;
  lead: string;
  paras: string[];
  closing?: string;
  minutes: number;
  source: "编辑整理" | "官方公开信息" | "创作者投稿（经审核）";
  sourceNote?: string;
}

export interface DailyPastIssue {
  no: number;
  date: string;
  title: string;
  summary: string;
  tag: string;
  minutes: number;
  glyph: string;
}

export const DAILY_PAST: DailyPastIssue[] = [
  {
    no: 217,
    date: "2026-11-01",
    title: "Agent 的护城河不在模型，在工具链的失败处理",
    summary: "我们复盘了 14 个上线项目，稳定运行的都在做同一件事：把“工具调用失败”当成正常路径设计。",
    tag: "工程实践",
    minutes: 6,
    glyph: "A",
  },
  {
    no: 216,
    date: "2026-10-31",
    title: "这周值得装的 5 个本地小工具",
    summary: "一个离线转写、一个屏幕取词翻译、一个给设计师的配色检查器——都不用登录，也不上传文件。",
    tag: "工具",
    minutes: 4,
    glyph: "5",
  },
  {
    no: 215,
    date: "2026-10-30",
    title: "一所职校把 AI 课开进了实训车间",
    summary: "不是教提示词，而是让学生用视觉检测改造自己正在用的机床。三个月的记录。",
    tag: "教育",
    minutes: 8,
    glyph: "3",
  },
];

export const SECTION_LABEL: Record<DailySection, string> = {
  news: "AI资讯",
  interview: "人物访谈",
  events: "活动现场",
  opinion: "行业观点",
};

/* ============================================================
   第 218 期 · 2026-11-02 · 编辑 江昀
   头条（issue.headline）与 5 条 entries 迁移为单篇结构；
   栏目归属修正：离线转写→社区一周，职校实训→教育现场。
   ============================================================ */
export const DAILY_ARTICLES: DailyArticle[] = [
  {
    id: "20261102-hd-two-dollar",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "开源模型“两美元时代”：被改变的是谁能做产品",
    lead: "推理成本一年降了 18 倍，旗舰开源模型的百万 token 价格从 36 美元降到 2 美元。但真正被改变的是谁能把成本优势做成产品。",
    paras: [
      "一条 3 分钟的视频配音脚本，用 2 美元档的模型跑，成本不到一分钱。但把成本优势变成产品的人并不多。",
      "我们翻了一批上线工具的账单：省下来的钱大多被更长的上下文和更频繁的重试吃掉了，真正锁住成本的，是把单次调用拆成可缓存的小段。",
      "本期围绕这件事拆了三块：小团队怎么用 2 美元档的模型做出收费工具；为什么“便宜”反而让评测更难做；以及本周值得跟进的 5 个开源项目。",
    ],
    closing: "下一期跟踪这两版模型在中文长上下文任务上的表现。",
    minutes: 4,
    source: "编辑整理",
    sourceNote: "编辑部选题会 · 第 45 周",
  },
  {
    id: "20261102-hd-agent-toolchain",
    issueNo: 218,
    section: "opinion",
    date: "2026-11-02",
    editor: "江昀",
    title: "Agent 的护城河不在模型，在工具链的失败处理",
    lead: "复盘 14 个上线项目后我们发现：稳定运行的那几个，都把“工具调用失败”当成正常路径来设计，而不是异常。",
    paras: [
      "文中给了三层失败处理的具体写法：参数校验前置、失败重试带退避、以及把最后一次失败原样写进上下文让模型自己换路。附一张 37 次真实失败的分型统计。",
    ],
    minutes: 6,
    source: "创作者投稿（经审核）",
    sourceNote: "社区复盘《工具调用失败之后》",
  },
  {
    id: "20261102-edu-feature-course",
    issueNo: 218,
    section: "opinion",
    date: "2026-11-02",
    editor: "江昀",
    title: "4 小时刷完的特征工程课，讲的是“怎么砍特征”",
    lead: "这门课不堆方法，重心放在怎么删：高缺失、零方差、与标签假相关的特征，怎么被系统性地找出来并砍掉。",
    paras: [
      "配套练习用的不是鸢尾花，是一份 4 万行的真实订单表。结课作业是把你手上的数据集砍掉 30% 而指标不掉。",
    ],
    minutes: 4,
    source: "官方公开信息",
    sourceNote: "课程《特征工程实战》第 2 节",
  },
  {
    id: "20261102-wk-events-week",
    issueNo: 218,
    section: "events",
    date: "2026-11-02",
    editor: "江昀",
    title: "本周还能报的 4 场活动：2 场线下、2 场线上",
    lead: "线下两场分别在深圳和杭州，线上两场有回放。最早截止 11 月 13 日。",
    paras: [
      "线下两场都按“只讲卡住的地方”的格式来：每个项目 20 分钟，必须回答三个问题。",
      "线上两场有回放，报名后回放链接会进你的站内通知，不用蹲直播。",
    ],
    minutes: 3,
    source: "编辑整理",
    sourceNote: "站内活动日历",
  },
  {
    id: "20261102-wk-local-tools",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "一个离线转写、一个屏幕取词、一个配色检查器",
    lead: "本周三件本地小工具都不用登录、不上传文件：离线转写 1 小时音频 6 分钟出稿，取词翻译延迟 200ms 内。",
    paras: [
      "配色检查器直接读剪贴板。三件工具都给了仓库地址和社区里的使用记录，装之前可以先看别人踩过的坑。",
    ],
    minutes: 4,
    source: "编辑整理",
    sourceNote: "工具岛 · 每周五更新",
  },
  {
    id: "20261102-mk-night-bus",
    issueNo: 218,
    section: "interview",
    date: "2026-11-02",
    editor: "江昀",
    title: "《夜班公交》62 个镜头怎么省下 40%",
    lead: "作者把 62 个镜头按“实拍 / 图生视频 / 补帧”分类贴出，静态镜头全部走实拍，总成本降了四成。",
    paras: [
      "图生视频只用在运动镜头上。评论区在讨论第 41 号镜头为什么放弃生成改用手绘，作者本人在线回复。",
    ],
    minutes: 5,
    source: "创作者投稿（经审核）",
    sourceNote: "作品《夜班公交》幕后",
  },
  {
    id: "20261102-edu-workshop-v1",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "一所职校把 AI 课开进了实训车间",
    lead: "学生用视觉检测改造自己正在用的机床，废品率从 5.2% 降到 1.8%，数据由车间老师傅一起核过。",
    paras: [
      "不是教提示词。三个月的记录里最有价值的是第 7 周：模型在换了一批毛坯后集体失灵，全班重新标注了两千张图。",
    ],
    minutes: 8,
    source: "编辑整理",
    sourceNote: "田野观察 · 编者实地走访",
  },

  /* ---------------- 本期新增 · 11 月 2 日 ---------------- */
  {
    id: "20261102-hd-model-release",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "两家开源模型同日发版，指令完成率差 14%",
    lead: "同一批 120 条中文多步指令，两个新版本的完成率差了 14 个百分点，差距集中在“该拒答时是否拒答”。",
    paras: [
      "两个版本在同一时间点发布，评测用同一批 120 条中文多步指令，跑在同一台机器上。完成率高的那个拿到 83%，低的 69%。",
      "差距不落在长文本也不落在代码上。逐条对看，14 个百分点的差额里有 9 个来自同一类：该拒答时是否拒答。一个版本会在无法完成的任务上继续生成，把错误带进下一步。",
      "两个模型都公开了权重和评测脚本。社区已经把这份对照复跑了两轮，结果稳定，本周内会有第三轮，加入多轮对话的用例。",
    ],
    closing: "第三轮评测的结果会公开在社区评测区，用例清单已先贴出。",
    minutes: 6,
    source: "编辑整理",
    sourceNote: "社区评测区《120 条中文多步指令对照》",
  },
  {
    id: "20261102-hd-retry-table",
    issueNo: 218,
    section: "opinion",
    date: "2026-11-02",
    editor: "江昀",
    title: "37 次失败的分型表，改掉三个团队的重试策略",
    lead: "有人把三个月的调用失败逐条分型：六成来自参数格式而非模型能力。三个团队照这张表改了重试。",
    paras: [
      "发这张表的人统计了自己三个月的调用记录：37 次失败里，22 次是参数格式问题——字段名拼错、日期格式不一致、超长上下文没截断。真正属于模型能力的只有 6 次。",
      "三个看过这张表的团队改了重试策略：参数校验前置到调用前，失败后按分型走不同处理，而不是统一重试三次。其中一个团队的平均重试次数从 2.8 次降到 0.4 次。",
      "表格原文贴在社区复盘帖里，附每次失败的原始报错。有人在跟帖里补了自己遇到的第 38 种：文件编码问题。",
    ],
    closing: "分型表还在更新，第 38 种分型已有人认领补充。",
    minutes: 5,
    source: "编辑整理",
    sourceNote: "社区复盘《工具调用失败之后》跟帖",
  },
  {
    id: "20261102-edu-run-env",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "AI 选修课第三周：先让 21 个人把环境跑通",
    lead: "48 人的班里第 3 周还有 21 人装不上环境。老师把第一节课换成“在一台旧笔记本上跑通一次推理”。",
    paras: [
      "这门选修课开到第三周。前两周按大纲讲原理，第三周点名时发现，48 人里还有 21 人的电脑没装上运行环境。",
      "老师把第四周的课换成实操：目标只有一个，在一台五年前的旧笔记本上跑通一次小模型推理。助教提前把安装包和离线文档拷了 30 份 U 盘。",
      "那节课结束后，21 个人里 19 个跑通了。剩下两个人的机器内存不足 4G，改约到实训机房上机。",
    ],
    closing: "之后的课主题不变，但前 20 分钟固定留给环境答疑。",
    minutes: 5,
    source: "编辑整理",
    sourceNote: "选修课《AI 应用基础》教学周记",
  },
  {
    id: "20261102-edu-workshop-v2",
    issueNo: 218,
    section: "news",
    date: "2026-11-02",
    editor: "江昀",
    title: "实训车间的第二版模型：从机床搬到废料分拣",
    lead: "同一批学生做第二轮，标注量减半，节拍要求从 3 秒压到 1.2 秒，两版参数都公开了。",
    paras: [
      "上一学期用视觉检测改造机床的那批学生，这学期开了第二轮。场景从机床换成车间的废料分拣线，传送带不等人。",
      "两版要求差得不少：标注量从 4000 张减到 2000 张，第一轮积累的增强方法直接复用；单次判定节拍从 3 秒压到 1.2 秒，模型换了两次才达标。",
      "两版的训练参数、标注规范和失败记录都贴在车间公告栏对应的在线文档里，标注规范已被隔壁班拿去做第三轮的起点。",
    ],
    closing: "第三轮已排上，场景是成品外观抽检，标注规范由第二轮学生交接。",
    minutes: 7,
    source: "编辑整理",
    sourceNote: "实训车间公开记录 · 第二轮",
  },
  {
    id: "20261102-mk-short-film",
    issueNo: 218,
    section: "interview",
    date: "2026-11-02",
    editor: "江昀",
    title: "三个人两天一支 4 分钟短片：分工和删的都写了",
    lead: "一台 4090、两个周末。作者把分工、素材来源和最终删掉的镜头都列了出来。",
    paras: [
      "短片成片 4 分 11 秒。三个人的分工写在帖子开头：一人负责剧本和分镜，一人负责图生视频和剪辑，一人包了配乐和混音。设备只有一台 4090 的主机。",
      "素材来源逐条列了：实拍素材 14 段，图生视频 9 段，图库音乐 2 首。生成段的提示词原样贴出，包括失败的那些。",
      "最有参考价值的是最后一段：成片里删掉的 5 个镜头也在，每个附一句删除原因——三段是运动瑕疵，两段是节奏问题。",
    ],
    closing: "作者说下一支片子会把生成参数的完整清单一起放出。",
    minutes: 6,
    source: "创作者投稿（经审核）",
    sourceNote: "创作区复盘帖《4 分钟短片的全部过程》",
  },
  {
    id: "20261102-mk-prompt-templates",
    issueNo: 218,
    section: "interview",
    date: "2026-11-02",
    editor: "江昀",
    title: "做了 40 个提示词模板，两个月后删掉 90%",
    lead: "作者统计了 40 个模板两个月的调用次数：用得最多的只有 4 个，其余的没人打开。",
    paras: [
      "这位作者给自己建了一个模板库，两个月攒了 40 个提示词模板，按场景分了 6 类。上周末他导出了调用记录。",
      "数字很直接：调用次数前 4 的模板占了总调用的 91%，另外 36 个模板里，有 21 个两个月内一次都没被打开过。",
      "他删掉了 21 个，又把剩下 15 个里结构重复的合并，现在库里留着 12 个。删之前的备份打包放在帖子附件里。",
    ],
    closing: "作者打算每个月做一次同样的统计，模板库链接在原帖持续更新。",
    minutes: 4,
    source: "创作者投稿（经审核）",
    sourceNote: "创作区帖子《我的模板库两个月账单》",
  },
  {
    id: "20261102-wk-open-week",
    issueNo: 218,
    section: "events",
    date: "2026-11-02",
    editor: "江昀",
    title: "11 月第一周：2 个圈子开放、2 份公开数据",
    lead: "杨浦开放夜来了 34 人，两份实训记录公开了原始标注，两个圈子开放加入。",
    paras: [
      "周四晚的杨浦开放夜到了 34 人，3 个项目的作者现场演示，问答环节记了 17 个问题，整理后贴在活动页。",
      "两份实训记录在试验区公开：一份是语义检索的原始标注 800 条，一份是缺陷分类的标注规范全文，都附了整理说明。",
      "独立开发者出海圈和 AI 学习与讲师圈这周开放加入，前者的入圈问题是“你在做什么产品”，后者要求写一句正在学的方向。",
    ],
    closing: "下一场开放夜定在 11 月 21 日，主题帖已开。",
    minutes: 4,
    source: "编辑整理",
    sourceNote: "社区周记 · 11 月第一周",
  },
  {
    id: "20261102-wk-faq",
    issueNo: 218,
    section: "opinion",
    date: "2026-11-02",
    editor: "江昀",
    title: "这一周被问得最多的两件事：能不能离线、会不会上传",
    lead: "社区里关于工具的提问集中在两处：能不能离线跑，上传的文件会不会被拿去训练。",
    paras: [
      "整理了本周问答区的 132 条提问，被问得最多的是两件事：工具能不能离线跑（41 条），上传的文件会不会被拿去训练（35 条）。",
      "第一个问题有了汇总帖：12 个常被问到的工具逐个标了能否离线、离线时缺什么功能，维护成一个表格，每周五更新。",
      "第二个问题按工具分了三类回答：完全不上传、上传后可手动删除、上传后用于改进服务。每类列了对应工具的官方说明链接。",
    ],
    closing: "汇总表已置顶在问答区，下期补充语音类工具。",
    minutes: 4,
    source: "编辑整理",
    sourceNote: "问答区周汇总 · 第 45 周",
  },
];

/** 按 id 取单篇 */
export function articleById(id: string): DailyArticle | undefined {
  return DAILY_ARTICLES.find((a) => a.id === id);
}

/** 按栏目取文章（数组顺序），limit 可截断 */
export function articlesOfSection(section: DailySection, limit?: number): DailyArticle[] {
  const out = DAILY_ARTICLES.filter((a) => a.section === section);
  return limit != null ? out.slice(0, limit) : out;
}

/** 上一篇 / 下一篇：仅同栏目内按数组顺序相邻，边界侧不返回 */
export function adjacentOf(id: string): { prev?: DailyArticle; next?: DailyArticle } {
  const idx = DAILY_ARTICLES.findIndex((a) => a.id === id);
  if (idx < 0) return {};
  const cur = DAILY_ARTICLES[idx];
  let prev: DailyArticle | undefined;
  let next: DailyArticle | undefined;
  for (let i = idx - 1; i >= 0; i--) {
    if (DAILY_ARTICLES[i].section === cur.section) {
      prev = DAILY_ARTICLES[i];
      break;
    }
  }
  for (let i = idx + 1; i < DAILY_ARTICLES.length; i++) {
    if (DAILY_ARTICLES[i].section === cur.section) {
      next = DAILY_ARTICLES[i];
      break;
    }
  }
  return { prev, next };
}

/** 按期号取全部文章（数组顺序） */
export function issueArticles(no: number): DailyArticle[] {
  return DAILY_ARTICLES.filter((a) => a.issueNo === no);
}

/**
 * v8.19：往期归档只展示近半年（以最新一期日期为基准往前推）。
 * 更早的期次按规划整理进知识库，不再堆在阿吉观察页面里。
 */
export function recentPastIssues(months = 6): DailyPastIssue[] {
  const latest =
    DAILY_ARTICLES[0]?.date ?? DAILY_PAST[0]?.date ?? null;
  if (!latest) return DAILY_PAST;
  const cutoff = new Date(`${latest}T00:00:00`);
  cutoff.setMonth(cutoff.getMonth() - months);
  return DAILY_PAST.filter((p) => new Date(`${p.date}T00:00:00`) >= cutoff);
}
