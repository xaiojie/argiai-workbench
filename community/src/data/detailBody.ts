import type { V2CatalogItem } from "./v2PageCatalog";
import { LEARNING_BODY } from "./body/learning";
import { COMMUNITY_BODY } from "./body/community";
import { CAPABILITY_BODY } from "./body/capabilities";
import { CREATION_BODY } from "./body/creation";
import { HARDWARE_BODY } from "./body/hardware";

/* ============================================================
   详情页正文（后台内容模板）
   - 每个条目 = lead 导语 + 2~4 个正文章节 + 3 步参与路径 + 2~3 条问答
   - 章节标题按对象类型走，不写「适合谁 / 看清楚再决定」这类说教
   - 未单独撰写的条目走 fallbackOf()，用条目自带字段拼出可读正文
   ============================================================ */

export type DetailSec = {
  h: string;
  p?: string;
  list?: string[];
  num?: boolean;
  table?: { k: string; v: string }[];
  /** v8.31：知识文章按内容需要插图/视频（作者或运营在编辑后台上传） */
  img?: string;
  video?: string;
  cap?: string;
};

export type DetailQA = { q: string; a: string };

export type DetailBody = {
  lead: string;
  secs: DetailSec[];
  steps?: string[];
  faq?: DetailQA[];
  /** 正文未就绪：渲染「建设中」占位，不渲染任何正文段落 */
  pending?: string;
  /** v8.31：圈内精华等注明所属圈子，提供进入圈子的链接 */
  sourceCircle?: { label: string; route: string };
};

export const DETAIL_BODY: Record<string, DetailBody> = {
  ...LEARNING_BODY,
  ...COMMUNITY_BODY,
  ...CAPABILITY_BODY,
  ...CREATION_BODY,
  ...HARDWARE_BODY,
};

/* ---------------- 类型兜底 ---------------- */
type Tmpl =
  | "course" | "bootcamp" | "colearn" | "institution" | "person" | "tool" | "workflow"
  | "solution" | "dataset" | "work" | "product" | "review" | "event" | "contest"
  | "circle" | "space" | "article" | "knowledge" | "opportunity" | "generic";

const pick = (item: V2CatalogItem, re: RegExp) =>
  (item.facts ?? []).map((f) => f.trim()).filter((f) => f && !/^(重点|Stats)\s*[:：]/i.test(f) && re.test(f));

/** 把 facts 里的「A：B」取出值，用于正文引用 */
const valOf = (item: V2CatalogItem, key: RegExp): string => {
  for (const f of item.facts ?? []) {
    const m = f.match(/^([^·:：]{1,8})[·:：]\s*(.+)$/);
    if (m && key.test(m[1])) return m[2].trim();
  }
  return "";
};

const tagLine = (item: V2CatalogItem, n = 3) => (item.tags ?? []).slice(0, n).join("、");

function fallbackOf(item: V2CatalogItem, tmpl: Tmpl): DetailBody {
  const p = item.provider && item.provider !== "课程内容提供方" ? item.provider : "";
  const facts = (item.facts ?? [])
    .map((f) => f.trim())
    .filter((f) => f && !/^(重点|Stats)\s*[:：]/i.test(f))
    .slice(0, 6);
  const know = pick(item, /^(形式|周期|时长|地点|时间|费用|名额|门槛|规模|语言|难度)/);
  const lead = item.summary?.trim() || `${item.title}，由${p || "社区"}提供。`;

  const S: Record<Tmpl, DetailBody> = {
    course: {
      lead,
      secs: [
        { h: "课程结构", p: `${p || "提供方"}这门课按主题分块推进，每块有讲解与练习，学完能对上具体任务。`, list: facts.length ? facts : undefined },
        { h: "学完能做什么", p: "课程结束时的验收标准是你能独立完成一次完整产出，而不是听懂概念。", list: ["按自己的节奏回看，重点章节可反复播放", "练习与作业在站内记录，方便回看进度"] },
      ],
      steps: ["看课程结构，确认和你手上的任务对得上", "报名，按提示完成第一节", "在个人中心记录进度，卡住的问题在共学区提问"],
      faq: [
        { q: "需要什么基础？", a: `课程标注方向为${tagLine(item) || "入门"}，按第一节的自测判断即可，不必先补完一整套理论。` },
        { q: "学完有证明吗？", a: "完成作业后会在个人中心留下学习记录，可作为作品或简历里的过程材料。" },
      ],
    },
    bootcamp: {
      lead,
      secs: [
        { h: "营期怎么排", p: "营期按天推进，每天有明确任务和提交口，不设大段理论课。", list: know.length ? know : facts },
        { h: "结营产出", p: "结营时交一个能直接展示的作品或方案，组织方会给一次点评。" },
      ],
      steps: ["确认营期时间能否全程参与", "报名后收到入营方式与资料", "按天提交任务，结营提交最终产出"],
      faq: [
        { q: "错过一天怎么办？", a: "任务可补交，结营前补齐即可；实操环节建议全程在线，便于当场解决问题。" },
        { q: "需要自备设备吗？", a: `按${item.type}的常规安排，软件环境由组织方提供说明；涉及硬件的部分会在开营前告知清单。` },
      ],
    },
    colearn: {
      lead,
      secs: [
        { h: "在学什么", p: lead },
        { h: "每周节奏", p: "每周一次集中讨论，其余时间各自推进，进度写在组内看板上。", list: facts.length ? facts : ["周一发本周任务", "周中各自提交进度", "周末一次线上讨论，解决卡点"] },
      ],
      steps: ["看本周任务与往期记录", "申请进组，说明当前进度", "按周提交，参与周末讨论"],
      faq: [
        { q: "跟不上进度会被清退吗？", a: "不会。组内按自己的节奏走，连续两周无记录会被提醒一次，仍可留在组里。" },
        { q: "要付费吗？", a: "共学组本身免费，涉及的教材或课程按其原有规则购买。" },
      ],
    },
    institution: {
      lead,
      secs: [
        { h: "做什么", p: lead },
        { h: "内容与形式", p: `${p}的内容以${tagLine(item) || "课程"}为主，更新节奏稳定。`, list: facts.length ? facts : undefined },
      ],
      steps: ["看它开设的内容方向", "挑一门从第一节开始", "需要合作或对接时走站内咨询"],
      faq: [
        { q: "内容需要付费吗？", a: "以机构自身的定价为准，免费与付费内容都在页面上标注，Argi 不代收费用。" },
        { q: "能直接联系机构吗？", a: "可以在本页提交咨询。体验版表单不会真实发送；正式版接入机构对接后，回复时限会在表单上明示。" },
      ],
    },
    person: {
      lead,
      secs: [
        { h: "背景", p: lead },
        { h: "内容风格", p: `${item.title}的内容主要集中在${tagLine(item) || "AI"}方向，形式以${valOf(item, /形式/) || "课程与公开分享"}为主。`, list: facts.length ? facts : undefined },
      ],
      steps: ["看代表内容，挑一节试听", "关注后接收更新", "需要深入时进对应的共学组"],
      faq: [
        { q: "内容在哪看？", a: "课程与公开资料在各自平台发布，本页汇总入口；站内可关注更新。" },
        { q: "可以提问吗？", a: "可以在相关内容下留言，也可以进共学组集中讨论。" },
      ],
    },
    tool: {
      lead,
      secs: [
        { h: "能做什么", p: lead, list: facts.length ? facts : undefined },
        { h: "用之前知道这几件事", p: "工具本体在官网运行，账号、数据与付费都在对方站点，本页只做入口与使用记录。" },
      ],
      steps: ["确认它解决的是你当前的问题", "从官网打开，用免费额度试一次", "把结果带回站内，写一条使用记录"],
      faq: [
        { q: "站内能直接用吗？", a: "不能。工具在官网运行，站内提供入口、说明和成员的使用记录。" },
        { q: "免费额度够用吗？", a: "基础功能一般免费，重度使用需要订阅；具体额度以官网当期说明为准。" },
      ],
    },
    workflow: {
      lead,
      secs: [
        { h: "这套流程做什么", p: lead },
        { h: "步骤拆解", p: "按顺序执行，每一步的输入输出都能单独检查。", list: facts.length ? facts : undefined },
      ],
      steps: ["看步骤与运行前提", "复制到「我的工具」", "换掉示例素材，跑一遍完整流程"],
      faq: [
        { q: "需要会写代码吗？", a: "多数流程在可视化界面里配置，涉及 API 的步骤会写明需要填什么。" },
        { q: "跑不通怎么办？", a: "先核对模型与密钥是否配置正确，仍不通可在流程下留言，作者会回。" },
      ],
    },
    solution: {
      lead,
      secs: [
        { h: "解决什么问题", p: lead },
        { h: "方案构成", p: "按场景拆成几块交付，可以只做其中一块。", list: facts.length ? facts : undefined },
      ],
      steps: ["说明你的场景与现状", "顾问给一版拆解与报价", "确认范围后启动交付"],
      faq: [
        { q: "周期多久？", a: "按模块计，单模块通常 2–4 周，跨系统的方案会先做一次评估再定。" },
        { q: "能只做一部分吗？", a: "可以。方案按模块拆开，先做最痛的一块再扩展。" },
      ],
    },
    dataset: {
      lead,
      secs: [
        { h: "数据内容", p: lead },
        { h: "结构与授权", p: "字段、规模与许可在使用说明里写清楚，商用前请确认条款。", list: facts.length ? facts : undefined },
      ],
      steps: ["看字段与规模是否够用", "提交用途说明", "按许可协议使用并标注来源"],
      faq: [
        { q: "能商用吗？", a: "以数据集自身的许可为准，申请页会标明是否允许商用及署名要求。" },
        { q: "需要审核多久？", a: "审核由数据提供方负责；具体时限以正式版本的说明为准，当前不接收申请。" },
      ],
    },
    work: {
      lead,
      secs: [
        { h: "作品信息", p: lead },
        { h: "创作说明", p: `${item.provider}用到的工具与方法写在下面，可对照自己的流程看。`, list: facts.length ? facts : undefined },
      ],
      steps: ["先看完整作品", "读创作说明，对照自己的做法", "在作品下留言或进作者主页"],
      faq: [
        { q: "可以转载吗？", a: "需要作者授权。站内留言或通过作者主页联系，注明用途与范围。" },
        { q: "用了什么工具？", a: "创作说明里列了主要工具与参数，没有列全的部分可以在留言里问。" },
      ],
    },
    product: {
      lead,
      secs: [
        { h: "参数与适配", p: lead, list: facts.length ? facts : undefined },
        { h: "实测结论", p: "参数之外，真正影响体验的是稳定性、噪音、续航和售后，这几项在实测记录里。" },
      ],
      steps: ["按参数筛掉不合适的", "看实测记录里的问题", "需要配置建议时发起咨询"],
      faq: [
        { q: "价格以哪个为准？", a: "以厂商当期售价为准，本页不报价；咨询时会给一版配置与预算参考。" },
        { q: "坏了找谁？", a: "走厂商售后。站内可查其他成员的售后记录，作为参考。" },
      ],
    },
    review: {
      lead,
      secs: [
        { h: "测了什么", p: lead, list: facts.length ? facts : undefined },
        { h: "结论", p: "按同一套任务横向对比，差异大的地方单独说明，不做总分排名。" },
      ],
      steps: ["看测试方法与样本", "对照自己的使用场景", "有疑问在测评下留言"],
      faq: [
        { q: "数据怎么来的？", a: "同一环境下跑同一批任务，原始记录与截图附在文末。" },
        { q: "会更新吗？", a: "产品大版本更新后会复测，页面标注复测日期。" },
      ],
    },
    event: {
      /* v8.17：按讨论记录定稿的五项结构——活动内容 / 参与方式 / 直播 / 回放 / 互动。
         没有真实直播或回放就不出现那两节；「当晚流程」「能看到什么」「到场须知」
         「常见问题」「怎么参与」这类固定空模板不再生成。 */
      lead,
      secs: [
        { h: "活动内容", p: lead, list: facts.length ? facts : undefined },
        {
          h: "参与方式",
          table: [
            { k: "时间", v: valOf(item, /时间|日期/) || "以发布方通知为准" },
            { k: "地点", v: valOf(item, /地点|城市|形式/) || "见活动说明" },
            { k: "费用", v: valOf(item, /费用|票价|价格/) || "见活动说明" },
            { k: "报名", v: "本站报名；名额与截止时间以发布方公布为准" },
          ],
        },
      ],
    },
    contest: {
      lead,
      secs: [
        { h: "赛事背景", p: lead },
        { h: "赛道与赛程", p: "赛道分开评审，报名、提交、评审的时间节点以下方信息为准。", list: facts.length ? facts : (item.tags ?? []) },
      ],
      steps: ["确认赛道与提交要求", "组队并在官方入口报名", "按节点提交，进度记在个人中心"],
      faq: [
        { q: "可以个人参赛吗？", a: "多数赛道允许个人或组队，具体要求以赛事规则为准，页面上标明团队人数上限。" },
        { q: "报名在站内完成吗？", a: "站内记录意向与进度，正式报名入口跳转主办方官方页面。" },
      ],
    },
    circle: {
      /* v8.17：圈子正文只保留主理人维护的说明；「圈内聊什么」「更新节奏」
         「怎么参与」「加入方式」「常见问题」等固定模板不再生成。
         加入条件与费用放到独立的加入页，避免正文与加入区重复。 */
      lead,
      secs: [{ h: "圈子说明", p: lead, list: facts.length ? facts : undefined }],
    },
    space: {
      lead,
      secs: [
        { h: "这里能做什么", p: lead },
        { h: "开放安排", p: "空间按预约开放，设备与场地有使用说明。", list: facts.length ? facts : know },
      ],
      steps: ["看开放时间与设备清单", "提交入驻或到访申请", "按约定时间到场，遵守使用规则"],
      faq: [
        { q: "需要付费吗？", a: "公共开放日免费，长期工位与设备使用按空间规则计费。" },
        { q: "能带团队来吗？", a: "可以，申请时写明人数与用途，空间会安排场地。" },
      ],
    },
    article: {
      lead,
      secs: [
        { h: "这篇讲什么", p: lead },
        { h: "要点", p: "下面是可直接拿走的部分。", list: facts.length ? facts : undefined },
      ],
      steps: ["先看要点", "需要细节时回看原文", "收藏后在个人中心继续读"],
      faq: [
        { q: "原文在哪？", a: "页面标明来源与作者，点击可回到原文；站内保留要点与讨论。" },
      ],
    },
    /* v8.31：知识库 = 纯阅读。兜底正文没有参与步骤，只有正文本身 */
    knowledge: {
      lead,
      secs: [
        { h: "这篇讲什么", p: lead },
        { h: "要点", p: "下面是可直接拿走的部分。", list: facts.length ? facts : undefined },
      ],
    },
    opportunity: {
      lead,
      secs: [
        { h: "他们在做什么", p: lead },
        { h: "需要什么样的人", p: "按项目当前阶段找人，不看学历看能不能上手。", list: (item.tags ?? []).map((t) => `${t}方向，能独立推进一段任务`) },
      ],
      steps: ["看项目与需求", "提交合作意向，写清你能做什么", "需求方直接联系，一周内给反馈"],
      faq: [
        { q: "是正式岗位吗？", a: "按项目制合作为主，长期岗位会在标题里写明；报酬与周期在沟通时确认。" },
        { q: "要发简历吗？", a: "站内提交意向即可，需要简历时对方会单独要。" },
      ],
    },
    generic: {
      lead,
      secs: [
        { h: "说明", p: lead },
        { h: "相关信息", p: "下面是可以直接用的信息。", list: facts.length ? facts : undefined },
      ],
      steps: ["看相关信息", "按页面提示操作", "在个人中心查看记录"],
      faq: [{ q: "信息有误怎么办？", a: "页面底部可以反馈，运营会核对后更新。" }],
    },
  };

  const body = S[tmpl] ?? S.generic;
  /* 去掉空章节，避免出现只有标题没有内容的块 */
  return { ...body, secs: body.secs.filter((s) => (s.p && s.p.length > 8) || (s.list && s.list.length)) };
}

/* ============================================================
   P0-4 待补正文：这四条没有专属正文，且所有者标注为
   「作品资料待主创核验」，编 300 字只会造出假内容。
   统一降级为「建设中」，不再用 fallbackOf() 的通用句冒充正文。
   ============================================================ */
export const PENDING_BODY: Record<string, string> = {
  "/creation/ips/ip-robot-seven": "角色设定与出场章节由内容编辑整理中",
  "/creation/ips/material-campus-sound": "素材的来源、权利范围与可见范围说明撰写中",
  "/creation/works/seventh-recruit/read": "剧本正文待主创核验后上线",
  "/creation/works/seventh-recruit/media-preparation": "分发准备包的逐项说明待人工确认",
};

export function isPendingBody(route: string): boolean {
  return Boolean(PENDING_BODY[route]);
}

/** 「建设中」占位体：结构完整但不冒充正文 */
function pendingOf(route: string): DetailBody {
  return {
    lead: "",
    pending: PENDING_BODY[route],
    secs: [],
  };
}

export function bodyOf(item: V2CatalogItem, tmpl: Tmpl, pageRoute?: string): DetailBody {
  /* 先按「页面路由」判待补：同一作品可能有详情页 / 阅读页 / 媒体页三个入口，
     只有作品详情页有正文，其余入口不能拿父条目正文冒充自己的正文。 */
  if (pageRoute && PENDING_BODY[pageRoute]) return pendingOf(pageRoute);
  const hit = DETAIL_BODY[item.route];
  if (hit) return hit;
  if (PENDING_BODY[item.route]) return pendingOf(item.route);
  return fallbackOf(item, tmpl);
}
