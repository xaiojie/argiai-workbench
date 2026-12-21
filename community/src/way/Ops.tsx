import React from "react";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  Gauge,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
} from "lucide-react";
import type { Nav } from "./WayBits";
import { GuideCard } from "./GuideStudio";
import {
  loadGuides,
  reviewGuide,
  setGuideStatus,
  subscribeGuides,
  toggleFeatured,
  type GuideDoc,
} from "../data/guideStore";

/* ============================================================
   Argi 运营中枢
   这一层是「AI 接口接入后要跑起来的东西」的界面落点：
   巡检、待审队列、自动任务、社区指标。
   当前为演示态：数据是示例，动作只做到「生成草稿」，发布仍需人工确认。
   ============================================================ */

export const OPS_METRICS = [
  { label: "本周新增成员", value: "128", delta: "+23%", tone: "up" },
  { label: "活跃圈子", value: "14 / 18", delta: "3 个沉默", tone: "warn" },
  { label: "活动报名", value: "246", delta: "满场 2 场", tone: "up" },
  { label: "内容待审", value: "7", delta: "其中 3 条超 24h", tone: "warn" },
];

export const OPS_QUEUE = [
  {
    title: "《夜班公交》提交放映授权",
    meta: "作品 · 待审 26 小时",
    level: "high",
    action: "去看",
    route: "/creation/works/night-bus",
  },
  {
    title: "「AI 硬件 DIY 圈」圈规更新",
    meta: "圈子 · 待审 4 小时",
    level: "normal",
    action: "去看",
    route: "/community/circles/hardware-diy",
  },
  {
    title: "数据集条目缺许可字段",
    meta: "能力 · 7 条",
    level: "normal",
    action: "去补",
    route: "/capabilities/datasets",
  },
  {
    title: "11 月 14 日活动缺场地确认",
    meta: "活动 · 距今 12 天",
    level: "low",
    action: "去看",
    route: "/community/events/product-night",
  },
];

export const OPS_AUTOMATIONS = [
  {
    name: "阿吉观察草稿",
    cron: "每天 07:00",
    desc: "抓取当日来源，生成三条候选，等人确认",
    on: true,
  },
  {
    name: "活动提醒",
    cron: "开始前 24 小时",
    desc: "给已报名的人发提醒，含时间地点与取消入口",
    on: true,
  },
  {
    name: "内容巡检",
    cron: "每周一 09:00",
    desc: "找出缺字段、过期链接、图片失效的条目",
    on: true,
  },
  {
    name: "圈子沉默提醒",
    cron: "连续 7 天无发言",
    desc: "提示主理人发起一次讨论，不自动代发",
    on: false,
  },
];

/** 右栏用的紧凑面板 */
export function OpsPanel({ onNavigate }: { onNavigate: Nav }) {
  return (
    <div className="ops-panel">
      <div className="ops-metrics">
        {OPS_METRICS.slice(0, 2).map((m) => (
          <div key={m.label} className="ops-metric">
            <b>{m.value}</b>
            <span>{m.label}</span>
          </div>
        ))}
      </div>

      <div className="ops-sec-title">
        <AlertTriangle size={13} />
        待处理 {OPS_QUEUE.length} 项
      </div>
      <div className="ops-queue">
        {OPS_QUEUE.slice(0, 3).map((q) => (
          <button
            key={q.title}
            type="button"
            className={`ops-task lv-${q.level}`}
            onClick={() => onNavigate(q.route)}
          >
            <span className="dot" />
            <span className="t">
              <b>{q.title}</b>
              <i>{q.meta}</i>
            </span>
            <ChevronArrow />
          </button>
        ))}
      </div>

      <div className="ops-sec-title">
        <Wand2 size={13} />
        可以让我先做
      </div>
      <div className="ops-acts">
        <button type="button" onClick={() => onNavigate("/ops")}>
          <FileText size={13} />
          起草今日阿吉观察
        </button>
        <button type="button" onClick={() => onNavigate("/ops")}>
          <RefreshCw size={13} />
          巡检全站内容
        </button>
      </div>

      <button type="button" className="ops-more" onClick={() => onNavigate("/ops")}>
        打开运营看板
        <ChevronArrow />
      </button>
      <p className="ops-bound">
        <ShieldCheck size={12} />演示数据 · 我只生成草稿，发布、审批、扣分都由人确认
      </p>
    </div>
  );
}

function ChevronArrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** 引导页审核队列：创作者提交的门面在这里过审，正文从来源页一起看 */
function GuideReview({ onNavigate }: { onNavigate: Nav }) {
  const [docs, setDocs] = React.useState<GuideDoc[]>(() => loadGuides());
  React.useEffect(() => subscribeGuides(() => setDocs(loadGuides())), []);
  const [noteFor, setNoteFor] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const pending = docs.filter((d) => d.status === "pending");

  const reject = (id: string) => {
    reviewGuide(id, false, note.trim() || "不符合引导页内容要求，请调整后重新提交。");
    setNoteFor(null);
    setNote("");
  };

  if (!pending.length) {
    return (
      <p className="ops-bound" style={{ margin: 0 }}>
        <CheckCircle2 size={12} /> 队列已清空。新提交的会实时出现在这里。
      </p>
    );
  }

  return (
    <div className="ops-poster-review">
      {pending.map((d) => (
        <div key={d.id} className="ops-poster-row">
          <div className="ops-card-sm"><GuideCard doc={d} width={150} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 15, fontWeight: 800 }}>{d.title}</b>
            <div style={{ fontSize: 12.5, color: "var(--w-txt-3)", marginTop: 4 }}>
              创作者 {d.author} · {d.template === "photo" ? "大图卡" : d.template === "hook" ? "钩子卡" : "热点卡"}
              {d.coverKind === "upload" ? " · 封面上传" : d.coverKind === "ai" ? " · 封面 AI 生成" : ""}
              {d.sourceRoute ? (
                <>
                  {" "}
                  ·{" "}
                  <button
                    type="button"
                    className="ops-link"
                    onClick={() => onNavigate(d.sourceRoute)}
                  >
                    正文一起看
                  </button>
                </>
              ) : (
                " · 无来源页"
              )}
            </div>
            <div className="ops-poster-acts">
              <button
                type="button"
                className="way-btn way-btn-purple"
                onClick={() => reviewGuide(d.id, true)}
              >
                <Check size={14} />
                通过并上线
              </button>
              {noteFor === d.id ? (
                <button
                  type="button"
                  className="way-btn way-btn-ghost"
                  onClick={() => reject(d.id)}
                >
                  <X size={14} />
                  确认驳回
                </button>
              ) : (
                <button
                  type="button"
                  className="way-btn way-btn-ghost"
                  onClick={() => setNoteFor(d.id)}
                >
                  <X size={14} />
                  驳回
                </button>
              )}
            </div>
            {noteFor === d.id ? (
              <div className="ops-reject-note">
                <input
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="驳回原因（会展示给创作者，建议写清怎么改）"
                  onKeyDown={(e) => e.key === "Enter" && reject(d.id)}
                />
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 发布台：运营直接制作/管理线上引导页——创作者邀约制，日常内容由运营在这里发布 */
function PublishingDesk({ onNavigate }: { onNavigate: Nav }) {
  const [docs, setDocs] = React.useState<GuideDoc[]>(() => loadGuides());
  React.useEffect(() => subscribeGuides(() => setDocs(loadGuides())), []);
  const rows = docs.filter((d) => d.status === "live" || d.role === "ops");
  const published = rows.filter((d) => d.status === "live");

  return (
    <div className="ops-desk">
      <div className="ops-desk-bar">
        <span>
          线上 {published.length} 张 · 推荐位 {published.filter((d) => d.featured).length} 张
        </span>
        <button
          type="button"
          className="way-btn way-btn-purple"
          onClick={() => onNavigate("/creation/guides")}
        >
          <ImagePlus size={14} />
          新建引导页
        </button>
      </div>
      {rows.map((d) => (
        <div key={d.id} className="ops-desk-row">
          <div className="ops-card-sm"><GuideCard doc={d} width={140} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 14, fontWeight: 800 }}>
              {d.title}
              {d.status !== "live" ? <span className="ops-tag">{d.status === "draft" ? "草稿" : "审核中"}</span> : null}
            </b>
            <div style={{ fontSize: 12.5, color: "var(--w-txt-3)", marginTop: 4 }}>
              {d.role === "ops" ? "运营制作" : `创作者 ${d.author}`} · {d.updatedAt || d.createdAt}
              {d.sourceRoute ? " · 有关联正文" : " · 无来源页"}
            </div>
          </div>
          <div className="ops-desk-acts">
            <button
              type="button"
              className={`switch${d.featured ? " on" : ""}`}
              aria-label={`${d.featured ? "取消" : "设为"}推荐`}
              onClick={() => toggleFeatured(d.id)}
            >
              <i />
            </button>
            <span className="ops-desk-lbl">{d.featured ? "推荐位" : "普通"}</span>
            {d.status === "live" ? (
              <button
                type="button"
                className="way-btn way-btn-ghost"
                onClick={() => setGuideStatus(d.id, "draft")}
              >
                下线
              </button>
            ) : (
              <button
                type="button"
                className="way-btn way-btn-ghost"
                onClick={() => setGuideStatus(d.id, "live")}
              >
                发布
              </button>
            )}
          </div>
        </div>
      ))}
      <p className="ops-bound" style={{ margin: 0 }}>
        <ShieldCheck size={12} />
        创作者为邀约制；开关即推荐位，下线后信息流立刻不可见。
      </p>
    </div>
  );
}

/** 运营门禁页（/ops 未解锁时）：说明权限口径，不做假的登录表单 */
export function OpsGate() {
  return (
    <div style={{ maxWidth: 620, margin: "0 auto", padding: "72px 20px 96px" }}>
      <div
        role="note"
        style={{
          border: "1px solid rgba(124,58,237,.25)",
          borderRadius: 16,
          background: "rgba(124,58,237,.05)",
          padding: "24px 26px",
        }}
      >
        <h1 style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 19, margin: 0 }}>
          <ShieldCheck size={20} /> 运营中枢 · 仅限运营管理者
        </h1>
        <p style={{ margin: "12px 0 0", lineHeight: 1.8 }}>
          这个看板用于发布引导页、管理推荐位和审核内容，只有运营管理者角色可以进入。
        </p>
        <p style={{ margin: "8px 0 0", lineHeight: 1.8 }}>
          当前是演示环境，还没有接入账号体系：在本机浏览器访问任意页面并在地址后加{" "}
          <code>?ops=1</code> 即可解锁查看；解锁只对这台设备生效，不会影响其他访客。
        </p>
        <p style={{ margin: "8px 0 0", lineHeight: 1.8, color: "var(--w-txt-2)" }}>
          接入真实登录后，这里将由账号角色（运营管理者）控制，替换现在的本机解锁位。
        </p>
      </div>
    </div>
  );
}

/** 完整运营看板（/ops） */
export function OpsBoard({ onNavigate }: { onNavigate: Nav }) {
  const [autos, setAutos] = React.useState(OPS_AUTOMATIONS);
  const [draft, setDraft] = React.useState<string | null>(null);
  const [running, setRunning] = React.useState<string | null>(null);

  const run = (name: string, text: string) => {
    setRunning(name);
    window.setTimeout(() => {
      setRunning(null);
      setDraft(text);
    }, 900);
  };

  return (
    <div className="way-wrap">
      <section className="ops-head">
        <div>
          <span className="ops-eyebrow">
            <Sparkles size={12} /> Argi 运营中枢
          </span>
          <h1>今天有 4 件事需要人看一眼</h1>
          <p>
            巡检、起草、提醒可以交给我；审批、发布、扣分必须由人点确认。这条线不会自动跨过去。
          </p>
        </div>
        <span className="ops-badge">演示数据</span>
      </section>

      <section className="ops-stat-row">
        {OPS_METRICS.map((m) => (
          <div key={m.label} className={`ops-stat ${m.tone}`}>
            <span className="lbl">{m.label}</span>
            <b>{m.value}</b>
            <span className="dlt">{m.delta}</span>
          </div>
        ))}
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            待处理队列
          </h2>
          <span className="sum">按超时时间排序，先处理超 24 小时的</span>
        </div>
        <div className="ops-list">
          {OPS_QUEUE.map((q) => (
            <div key={q.title} className={`ops-row lv-${q.level}`}>
              <span className={`lv-tag lv-${q.level}`}>
                {q.level === "high" ? "超时" : q.level === "normal" ? "待审" : "提醒"}
              </span>
              <div className="t">
                <b>{q.title}</b>
                <i>{q.meta}</i>
              </div>
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(q.route)}>
                {q.action}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            内容发布台
          </h2>
          <span className="sum">运营直接发布引导页并管理推荐位；创作者邀约制，提交走下面的审核</span>
        </div>
        <PublishingDesk onNavigate={onNavigate} />
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            引导页审核
          </h2>
          <span className="sum">创作者提交的门面；正文质量与风险从来源页一并看，驳回必须写原因</span>
        </div>
        <GuideReview onNavigate={onNavigate} />
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            自动任务
          </h2>
          <span className="sum">开关在这里；每个任务都写清触发条件和产出物</span>
        </div>
        <div className="ops-list">
          {autos.map((a, i) => (
            <div key={a.name} className="ops-auto">
              <CalendarClock size={15} className="ico" />
              <div className="t">
                <b>
                  {a.name}
                  <span className="cron">{a.cron}</span>
                </b>
                <i>{a.desc}</i>
              </div>
              <button
                type="button"
                className={`switch${a.on ? " on" : ""}`}
                aria-label={`${a.on ? "关闭" : "开启"}${a.name}`}
                onClick={() => setAutos((prev) => prev.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
              >
                <i />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            让 Argi 先做一遍
          </h2>
          <span className="sum">产出的是草稿，不是成品</span>
        </div>
        <div className="ops-run-grid">
          {[
            {
              key: "daily",
              icon: <FileText size={15} />,
              title: "起草今日阿吉观察",
              desc: "从来源里挑 3 条，写成 200 字以内的短评",
              out: "今日阿吉观察草稿 · 3 条候选\n\n1｜开源模型新版本：中文指令跟随提升明显，附对比与试用入口。\n2｜一门 4 小时能刷完的课：讲真正影响分数的特征工程技巧。\n3｜本周还能报的 4 场活动：2 场线下 2 场线上，最早 11 月 13 日截止。\n\n（草稿已生成，等编辑确认后才会发布）",
            },
            {
              key: "audit",
              icon: <RefreshCw size={15} />,
              title: "巡检全站内容",
              desc: "缺字段、过期链接、失效图片，一次列清",
              out: "巡检结果 · 248 个页面\n\n· 缺字段 7 条：数据集条目未填许可\n· 过期链接 2 条：指向已结束活动\n· 图片失效 0 条\n· 今日新增死链 0 条\n\n（报告已生成，修复需要人工确认）",
            },
            {
              key: "remind",
              icon: <Users size={15} />,
              title: "给本周活动发提醒",
              desc: "只发给已报名的人，附取消入口",
              out: "提醒草稿 · 2 场活动\n\n· 11 月 14 日 AI 产品夜：已报名 58 人\n· 11 月 18 日 Agent 拆解夜：已报名 112 人\n\n文案已写好在草稿箱，发送前需要确认收件范围。",
            },
          ].map((b) => (
            <button
              key={b.key}
              type="button"
              className="ops-run"
              onClick={() => run(b.key, b.out)}
            >
              <span className="ico">{b.icon}</span>
              <b>{b.title}</b>
              <i>{b.desc}</i>
              <span className="go">
                {running === b.key ? "生成中…" : "开始"}
              </span>
            </button>
          ))}
        </div>

        {draft ? (
          <div className="ops-draft">
            <div className="od-head">
              <Gauge size={14} />
              产出草稿
              <span className="od-tag">未发布</span>
            </div>
            <pre>{draft}</pre>
            <div className="od-foot">
              <button type="button" className="way-btn way-btn-purple" onClick={() => setDraft(null)}>
                <CheckCircle2 size={14} />
                确认并交给编辑
              </button>
              <button type="button" className="way-btn way-btn-ghost" onClick={() => setDraft(null)}>
                丢弃
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            接入边界
          </h2>
          <span className="sum">哪些能自动化，哪些必须人来做</span>
        </div>
        <div className="ops-bound-grid">
          <div className="ob-col ok">
            <b>
              <Activity size={14} />
              可以自动
            </b>
            <ul>
              <li>抓取来源、去重、生成候选</li>
              <li>按规则巡检字段与链接</li>
              <li>起草文案、写提醒、做摘要</li>
              <li>统计指标、生成周报</li>
            </ul>
          </div>
          <div className="ob-col no">
            <b>
              <ShieldCheck size={14} />
              必须人工
            </b>
            <ul>
              <li>发布、上线、置顶</li>
              <li>审批作者与圈子申请</li>
              <li>吉值扣分与违规处理</li>
              <li>对外承诺、合同、付费</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
