import React from "react";
import { CheckCircle2, Info, Lock, Send } from "lucide-react";
import { resolveV2Page, type V2PageConfig } from "../data/v2PageCatalog";
import {
  createCommunitySubmissionApi,
  submitSolution,
  type CommunitySubmissionItem,
  type SolutionTicket,
} from "./workbenchBridge";
import { Crumb, type Nav } from "./WayBits";
import { MODULE_LABEL, normalize } from "./wayLang";

/**
 * 四级表单页：报名 / 申请 / 投稿 / 咨询
 * 原则：字段最少、每个字段说明用途与可见范围、提交后给明确回执与下一步
 * 已登录用户自动带入站内档案（称呼/手机号），不再重复收集
 */
export function WayForm({
  config,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: {
  config: V2PageConfig;
  onNavigate: Nav;
  isLoggedIn?: boolean;
  onLogin: (hint?: string) => void;
}) {
  const profile = React.useMemo(() => {
    if (!isLoggedIn) return null;
    try {
      return JSON.parse(window.localStorage.getItem("way-user") || "null") as {
        name?: string;
        phone?: string;
      } | null;
    } catch {
      return null;
    }
  }, [isLoggedIn]);
  const [values, setValues] = React.useState<Record<string, string>>(() => {
    /* 已登录：身份字段直接带入，用户只填与本次相关的部分 */
    const pre: Record<string, string> = {};
    if (profile?.name) {
      pre.name = profile.name;
      pre.credit = profile.name;
    }
    if (profile?.phone) pre.contact = profile.phone;
    return pre;
  });
  const [agree, setAgree] = React.useState(false);
  const [submission, setSubmission] = React.useState<CommunitySubmissionItem>();
  const [ticket, setTicket] = React.useState<SolutionTicket>();
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState("");
  const kind = config.route === "/capabilities/solutions/consult" ? "consult"
    : config.route === "/capabilities/solutions/publish" ? "publish" : null;
  const sourceRoute = new URLSearchParams(window.location.search).get("source");
  const source = kind === "consult" && sourceRoute ? resolveV2Page(sourceRoute)?.item : undefined;
  const sourceItem = source && /方案/.test(source.type) ? source : undefined;

  const fields = buildFields(config.route);
  const valid = fields.every((f) => !f.required || (values[f.key] ?? "").trim().length > 0) && agree;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    if (!isLoggedIn) {
      onLogin("登录后提交并追踪受理与审核进度");
      return;
    }
    setFailure("");
    setBusy(true);
    try {
      if (kind) {
        const item = await submitSolution(kind, values, sourceItem?.route ?? "", agree);
        setTicket(item);
      } else {
        const res = await createCommunitySubmissionApi({
          form_route: config.route,
          title: values.title || values.topic || values.theme || values.project || normalize(config.title),
          details: values,
          consent: agree,
        });
        setSubmission(res.item);
      }
      window.scrollTo({ top: 0 });
    } catch (err: any) {
      setFailure(err.message || "提交失败，请检查网络并重试");
      if (err.status === 401) onLogin("登录已过期，请重新登录后提交");
    } finally {
      setBusy(false);
    }
  }

  if (submission || ticket)
    return (
      <div className="way-wrap">
        <div className="way-detail" style={{ maxWidth: 680 }}>
          <div
            style={{
              border: "1px solid #bbf7d0",
              background: "var(--w-green-bg)",
              borderRadius: "var(--w-r-lg)",
              padding: "34px 30px",
              textAlign: "center",
            }}
          >
            <CheckCircle2 size={20} color="var(--w-txt-3)" style={{ margin: "0 auto 10px" }} />
            <h1 style={{ fontSize: 22, fontWeight: 900, margin: "0 0 8px" }}>提交成功</h1>
            <p style={{ color: "var(--w-txt)", fontSize: 14.5, margin: 0, overflowWrap: "anywhere" }}>
              {ticket ? `受理单号 ${ticket.id}` : `提交单号 ${submission?.id} · ${receiptOf(config.route)}`}
            </p>
            <p style={{ color: "var(--w-txt-2)", fontSize: 14, margin: "10px 0 0" }}>
              {ticket ? "可到个人中心的「方案受理」查看进度，处理完成前可撤回。" : "已入库等待审核，可在个人中心「收藏与报名」查看进度或撤回。"}
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate(ticket ? "/profile/solutions" : "/profile/favorites")}>
              {ticket ? "查看受理进度" : "查看我的提交"}
            </button>
            <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate("/")}>
              返回首页
            </button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="way-wrap">
      <div className="way-detail" style={{ maxWidth: 720 }}>
        <Crumb
          trail={[
            { label: MODULE_LABEL[config.module], route: `/${config.module}` },
            { label: normalize(config.title) },
          ]}
          onNavigate={onNavigate}
        />
        <h1 style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-0.8px", margin: "0 0 8px" }}>
          {normalize(config.title)}
        </h1>
        <p style={{ color: "var(--w-txt-2)", marginBottom: 6 }}>{normalize(config.summary)}</p>
        {sourceItem && <p>预约沟通 · {sourceItem.title}</p>}

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            fontSize: 12.5,
            color: "var(--w-txt-3)",
            marginBottom: 24,
          }}
        >
          <Lock size={13} />
          {kind ? "资料仅供平台运营受理本次请求，不会公开。"
            : profile ? "称呼与手机号已带入你的资料，可以修改"
            : "信息只提供给本次受理方，不会展示给其他人"}
        </div>

        {config.note ? (
          <div className="way-note-amber" style={{ marginBottom: 18 }}>
            <Info size={14} style={{ marginTop: 3, flex: "none" }} />
            {normalize(config.note)}
          </div>
        ) : null}

        {kind && !isLoggedIn ? (
          <div>
            <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onLogin("登录后即可提交并追踪方案受理进度。")}>
              登录后继续
            </button>
          </div>
        ) : (
        <form
          onSubmit={submit}
          style={{
            border: "1px solid var(--w-line)",
            borderRadius: "var(--w-r-lg)",
            padding: 24,
            background: "var(--w-surface)",
          }}
        >
          <div className="way-steps" style={{ marginBottom: 20 }}>
            <span className="way-step on">
              <i>1</i>填写
            </span>
            <span className="way-step">
              <i>2</i>核对
            </span>
            <span className="way-step">
              <i>3</i>收到回执
            </span>
          </div>

          {fields.map((f) => {
            const prefilled = Boolean(values[f.key]) && (
              (f.key === "name" && values.name === profile?.name) ||
              (f.key === "contact" && values.contact === profile?.phone)
            );
            const id = "way-form-" + f.key;
            return (
            <div className="way-form-row" key={f.key}>
              <label htmlFor={id}>
                {f.label}
                {f.required ? <span className="req">*</span> : null}
                {prefilled ? <span className="way-prefilled">已带入</span> : null}
              </label>
              {f.type === "textarea" ? (
                <textarea
                  id={id}
                  disabled={busy}
                  maxLength={kind ? 4000 : undefined}
                  rows={f.rows ?? 4}
                  value={values[f.key] ?? ""}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              ) : f.type === "select" ? (
                <select
                  id={id}
                  disabled={busy}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                >
                  <option value="">请选择</option>
                  {(f.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  disabled={busy}
                  maxLength={kind ? ({ name: 120, provider: 120, contact: 160, title: 160, material: 1024, models: 500 } as Record<string, number>)[f.key] : undefined}
                  required={f.required}
                  value={values[f.key] ?? ""}
                  placeholder={kind && f.key === "contact" ? "手机号、微信号或邮箱" : f.placeholder}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              )}
              {kind && f.key === "contact" ? <span className="hint">请填写大陆手机号、微信号（字母开头，6–20 位）或邮箱</span>
                : f.hint ? <span className="hint">{f.hint}</span> : null}
            </div>
            );
          })}

          <label className="way-check">
            <input type="checkbox" disabled={busy} checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{kind
              ? "我同意平台运营使用以上资料和联系方式处理本次请求。处理完成前可撤回，撤回后系统将清除本次提交的资料。"
              : "我同意将以上信息提供给受理方，用于本次沟通，并已阅读隐私说明。"}</span>
          </label>

          {failure && <p role="alert" style={{ color: "var(--w-red)" }}>{failure}</p>}
          <button
            className="way-btn way-btn-purple way-btn-lg"
            type="submit"
            disabled={!valid || busy}
            style={{ opacity: valid ? 1 : 0.45, width: "100%" }}
          >
            <Send size={15} />
            {busy ? "正在提交…" : "提交"}
          </button>

          <p
            style={{
              display: "flex",
              gap: 6,
              alignItems: "flex-start",
              fontSize: 12,
              color: "var(--w-txt-3)",
              margin: "12px 0 0",
              lineHeight: 1.6,
            }}
          >
            <Info size={13} style={{ flex: "none", marginTop: 2 }} />
            提交后会生成受理记录；需要补充材料时，受理方会通过你填写的联系方式联系你。
          </p>
        </form>
        )}
      </div>
    </div>
  );
}

type Field = {
  key: string;
  label: string;
  required?: boolean;
  type?: "text" | "textarea" | "select";
  placeholder?: string;
  hint?: string;
  options?: string[];
  rows?: number;
};

function buildFields(route: string): Field[] {
  if (route.includes("/knowledge/submit"))
    return [
      { key: "title", label: "标题", required: true, placeholder: "一句话说清这篇讲什么" },
      { key: "body", label: "正文", required: true, type: "textarea", rows: 8, placeholder: "可以直接粘贴 Markdown；引用他人内容请注明出处" },
      { key: "source", label: "参考资料 / 出处", type: "textarea", rows: 3, placeholder: "原文链接、论文或访谈记录，便于我们核对" },
      { key: "credit", label: "署名", required: true, placeholder: "发布时显示的作者名" },
      { key: "contact", label: "联系方式", hint: "仅编辑可见，用于核对内容，不公开" },
    ];
  /* v8.17：活动申请（不是报名）——先于 /events/ 的报名分支判断 */
  if (route.includes("/events/apply"))
    return [
      { key: "title", label: "活动名称", required: true, placeholder: "一句话说清这场活动是什么" },
      { key: "host", label: "主办方 / 发起人", required: true, placeholder: "个人、社团或机构名称" },
      { key: "format", label: "活动形式", required: true, type: "select", options: ["线下", "线上直播", "线上+线下", "接龙共创"] },
      { key: "when", label: "时间与地点", required: true, placeholder: "如：11 月 14 日 19:30，深圳南山（线上请写会议方式）" },
      { key: "plan", label: "活动内容", required: true, type: "textarea", rows: 5, placeholder: "主题、流程、适合人群；有直播或回放请写明" },
      { key: "fee", label: "费用与名额", placeholder: "免费或票价、人数上限" },
      { key: "contact", label: "联系电话", required: true, hint: "仅运营可见，用于核实活动信息" },
      { key: "material", label: "现有资料链接", placeholder: "海报、报名表或往期回顾，选填" },
    ];
  if (route.includes("/events/") || route.includes("register"))
    return [
      { key: "name", label: "怎么称呼你", required: true, placeholder: "真实姓名或常用称呼" },
      { key: "contact", label: "手机号", required: true, placeholder: "用于接收活动提醒", hint: "仅主办方可见，活动结束后 7 天删除" },
      { key: "expect", label: "想从这次活动带走什么", type: "textarea", rows: 3, placeholder: "选填，帮助嘉宾提前准备" },
      { key: "diet", label: "饮食或其他特殊需求", type: "select", options: ["无", "素食", "清真", "需要无障碍通道"] },
    ];
  if (route.includes("/instructors/apply"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅审核方可见" },
      { key: "identity", label: "你的身份", required: true, type: "select", options: ["个人讲师", "机构 / 团队", "高校教师", "其他"] },
      { key: "direction", label: "授课或分享方向", required: true, placeholder: "比如：大模型应用开发、AI 影像创作" },
      { key: "plan", label: "课程或分享计划", required: true, type: "textarea", rows: 4, placeholder: "打算讲什么、形式是什么、大概多长周期" },
      { key: "link", label: "过往内容链接", placeholder: "课程、视频或文章，选填" },
    ];
  if (route.includes("/circles/apply"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅审核方可见" },
      {
        key: "circleType",
        label: "圈子类型",
        required: true,
        type: "select",
        options: ["方向", "工具岛", "模型", "Agent 与工作流", "高校", "硬件", "地域"],
        hint: "类型决定圈子里聚的是什么人；前期用标签筛选，不设分类菜单",
      },
      { key: "topic", label: "圈子主题", required: true, placeholder: "一句话说清这个圈子里聊什么" },
      { key: "rule", label: "成员规则设想", required: true, type: "textarea", rows: 4, placeholder: "什么样的人适合进、发什么内容、不发什么" },
      { key: "plan", label: "近期的活动计划", type: "textarea", rows: 3, placeholder: "比如每月一次线上讨论，选填" },
    ];
  if (route.includes("/co-creation/") && route.includes("/apply"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅发起人可见" },
      {
        key: "role",
        label: "参与方式",
        required: true,
        type: "select",
        options: ["参与创作", "协助组织", "提供资源或场地", "先看看再说"],
      },
      { key: "plan", label: "你能参与的部分", required: true, type: "textarea", rows: 4, placeholder: "写具体：能做哪一段、有什么作品或经验" },
      { key: "time", label: "可投入时间", type: "select", options: ["每周 2 小时内", "每周 2–5 小时", "每周 5 小时以上", "看节奏"] },
    ];
  /* v8.35：场景方案——提供方提交方案／申请合作（内容以提供方图文资料为主，平台协助整理） */
  if (route.includes("/solutions/publish"))
    return [
      { key: "provider", label: "提供方名称", required: true, placeholder: "个人、企业或机构名称" },
      { key: "contact", label: "联系方式", required: true, hint: "仅运营核验用，不在页面展示" },
      { key: "title", label: "方案名称", required: true, placeholder: "一句话说清方案解决什么问题" },
      { key: "industry", label: "应用行业", type: "select", options: ["教育", "医疗健康", "制造", "交通物流", "零售电商", "金融", "文化传媒", "农业", "政务公共服务", "企业服务"], hint: "可选标签，不要求每项都填" },
      { key: "intro", label: "方案介绍", required: true, type: "textarea", rows: 5, placeholder: "适用对象、解决什么问题、怎么实施；有案例或效果图一并说明" },
      { key: "material", label: "图文资料链接", placeholder: "方案介绍页、海报或案例资料，选填" },
      { key: "models", label: "用到的模型 / 工具", placeholder: "站内有资源可写名称，便于关联展示，选填" },
      {
        key: "how",
        label: "提交方式",
        required: true,
        type: "select",
        options: ["提交资料，平台审核后发布", "联系运营协助整理发布"],
      },
    ];
  /* v8.35：数据集——提交数据集／申请合作（权限、使用范围及合作方式核实后标注） */
  if (route.includes("/datasets/publish"))
    return [
      { key: "provider", label: "提供方名称", required: true, placeholder: "个人、企业或机构名称" },
      { key: "contact", label: "联系方式", required: true, hint: "仅运营核验用，不在页面展示" },
      { key: "title", label: "数据集名称", required: true },
      {
        key: "kind",
        label: "数据类型",
        required: true,
        type: "select",
        options: ["文本", "图片", "音频", "视频", "多模态", "结构化数据"],
      },
      { key: "industry", label: "应用行业", type: "select", options: ["教育", "医疗健康", "制造", "交通物流", "零售电商", "金融", "文化传媒", "农业", "政务公共服务", "企业服务"], hint: "可选标签，不要求每项都填" },
      { key: "intro", label: "数据集介绍", required: true, type: "textarea", rows: 4, placeholder: "规模、覆盖范围、适合的用途" },
      { key: "material", label: "图文资料链接", placeholder: "介绍页、样例数据或文档，选填" },
      { key: "fee", label: "费用与授权", required: true, type: "select", options: ["免费开放", "有条件开放（申请后使用）", "商业授权，另行沟通"] },
    ];
  /* v8.34：讲师与机构合作——身份、简介、课程和合作意向；学员信息按用户同意范围提供 */
  if (route.includes("/learning/partner"))
    return [
      { key: "identity", label: "身份", required: true, type: "select", options: ["个人讲师", "高校", "企业", "培训机构", "其他"] },
      { key: "name", label: "名称或姓名", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅运营核验用，不在页面展示" },
      { key: "intro", label: "简介", required: true, type: "textarea", rows: 3, placeholder: "讲师背景或机构介绍" },
      { key: "course", label: "课程或资源", required: true, type: "textarea", rows: 3, placeholder: "想开的课程、已有的课程或学习资源" },
      { key: "intent", label: "合作意向", required: true, type: "textarea", rows: 2, placeholder: "希望怎么合作：开课、直播、共学、比赛等" },
    ];
  /* v8.34：申请办赛——主题、规则、时间、报名、奖励；平台审核后发布 */
  if (route.includes("/learning/competitions/publish"))
    return [
      { key: "host", label: "主办方", required: true, placeholder: "个人 / 企业 / 机构名称" },
      { key: "theme", label: "比赛主题", required: true },
      { key: "rules", label: "规则", required: true, type: "textarea", rows: 3, placeholder: "参赛对象、评审方式、计分规则" },
      { key: "time", label: "时间", required: true, placeholder: "如：11月23日–29日" },
      { key: "signup", label: "报名方式", required: true, type: "select", options: ["站内报名", "官方链接报名"] },
      { key: "link", label: "官方链接", placeholder: "选官方链接报名时填写" },
      { key: "prize", label: "奖励", required: true, placeholder: "奖金、展示位、资源等" },
    ];
  if (route.includes("/opportunities/publish"))
    return [
      { key: "kind", label: "类型", required: true, type: "select", options: ["招聘", "组队", "项目接单"] },
      { key: "title", label: "标题", required: true, placeholder: "招聘写岗位与地点，组队写要做的事，接单写项目名" },
      { key: "city", label: "城市或协作方式", required: true, placeholder: "如：杭州 · 到岗 / 远程协作" },
      {
        key: "body",
        label: "具体内容",
        required: true,
        type: "textarea",
        rows: 6,
        placeholder:
          "招聘写：岗位、地点、时间、报酬、工作内容与要求；组队写：目标、需要的人和条件；项目接单写：项目内容、技术要求和商务条件",
      },
      { key: "material", label: "自备图文资料", placeholder: "介绍页、JD 或需求文档链接，选填" },
      {
        key: "how",
        label: "发布方式",
        required: true,
        type: "select",
        options: ["提交资料，运营审核后发布", "联系运营协助整理发布"],
      },
      { key: "contact", label: "联系方式", required: true, hint: "仅运营核验用；求职者通过站内私信联系你" },
      { key: "fee", label: "费用确认", required: true, type: "select", options: ["已知悉：前期招聘与需求发布免费"] },
    ];
  if (route.includes("/opc/join"))
    return [
      { key: "kind", label: "申请类型", required: true, type: "select", options: ["个人 OPC", "园区或组织"] },
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅运营可见" },
      { key: "title", label: "空间或个人名称", required: true, placeholder: "如：林川的机器人工坊 / 某某开放园区" },
      { key: "city", label: "城市", required: true, placeholder: "如：深圳" },
      { key: "direction", label: "方向", required: true, placeholder: "如：具身智能 / AI 软件 / 内容创作" },
      {
        key: "intro",
        label: "介绍与产品服务或资源",
        required: true,
        type: "textarea",
        rows: 5,
        placeholder: "介绍、可提供的产品服务或资源、开放时间等，将按提交内容展示",
      },
      { key: "material", label: "图文资料链接", placeholder: "介绍页、海报或照片，选填" },
      { key: "review", label: "提交前确认", required: true, type: "select", options: ["资料真实，同意平台审核后发布"] },
    ];
  if (route.includes("/co-learning/") && route.includes("/submit"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅发起人可见" },
      { key: "progress", label: "当前进度", required: true, type: "textarea", rows: 4, placeholder: "学到哪了、用什么材料、每周能投入多少时间" },
      { key: "goal", label: "你的目标", placeholder: "想通过这次共学完成什么，选填" },
    ];
  if (route.includes("/opportunities/") && route.includes("/apply"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅需求方可见" },
      { key: "skill", label: "你能做什么", required: true, type: "textarea", rows: 4, placeholder: "方向、经验、能独立推进的部分，写具体" },
      { key: "time", label: "可投入时间", type: "select", options: ["每周 4 小时内", "每周 4–10 小时", "每周 10 小时以上", "全职"] },
      { key: "link", label: "作品或履历链接", placeholder: "选填" },
    ];
  if (route.includes("/apply") || route.includes("/applications"))
    return [
      { key: "name", label: "你的名字", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "仅审核方可见" },
      { key: "project", label: "你在做的项目", required: true, type: "textarea", rows: 4, placeholder: "做什么、做到哪一步、需要什么支持" },
      { key: "link", label: "项目链接", placeholder: "作品集、仓库或主页，选填" },
      { key: "need", label: "希望获得的支持", type: "select", options: ["场地与设备", "导师与共学", "资金与资源", "推广与招募"] },
    ];
  if (route.includes("/consultation") || route.includes("/consult"))
    return [
      { key: "name", label: "称呼", required: true },
      { key: "contact", label: "联系方式", required: true, hint: "对接团队会通过它联系你" },
      { key: "scene", label: "你想解决的场景", required: true, type: "textarea", rows: 4, placeholder: "比如：给客服团队搭一个知识问答，预算 2 万内" },
      { key: "budget", label: "预算范围", type: "select", options: ["1 万以内", "1–5 万", "5–20 万", "20 万以上", "还没定"] },
    ];
  if (route.includes("/competitions/") && route.includes("/record"))
    return [
      { key: "team", label: "参赛队名", required: true },
      { key: "members", label: "队员", type: "textarea", rows: 3, placeholder: "每行一位：姓名 + 分工" },
      { key: "repo", label: "作品链接", required: true, placeholder: "仓库或可访问的演示地址" },
      { key: "intro", label: "作品说明", type: "textarea", rows: 5, placeholder: "解决什么问题、怎么做的、演示步骤" },
    ];
  return [
    { key: "name", label: "称呼", required: true },
    { key: "contact", label: "联系方式", required: true, hint: "仅用于本次沟通" },
    { key: "content", label: "内容", type: "textarea", rows: 6, placeholder: "写清楚背景与诉求，方便对方准备" },
  ];
}

function receiptOf(route: string): string {
  if (route.includes("/knowledge")) return "投稿已提交给编辑。编辑核对出处后会给出结果，通过后显示署名，也可以申请下架。";
  if (route.includes("/consult")) return "已收到你的需求，对接团队会在一个工作日内联系你，确认场景与预算。";
  if (route.includes("/publish")) return "资料已提交给运营。核验提供方信息与资料来源后会与你确认发布方式。";
  if (route.includes("/apply") || route.includes("/applications")) return "申请已提交。审核方受理后会通知结果，期间可以补充材料。";
  return "提交成功。名额与提醒已记录，可以在个人中心修改或取消。";
}
