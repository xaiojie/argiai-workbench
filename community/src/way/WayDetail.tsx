import React from "react";
import ReactDOM from "react-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Check,
  Clock3,
  ExternalLink,
  ImagePlus,
  Layers,
  MessageSquare,
  PenLine,
  Play,
  Share2,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { resolveV2Page, type V2CatalogItem, type V2PageConfig } from "../data/v2PageCatalog";
import { bodyOf } from "../data/detailBody";
import { circleEssenceOf } from "../data/circleHighlights";
import { readCircleApply } from "./CircleJoin";
import { factsOf } from "../data/detailExtras";
import { providerLabel } from "../data/dataNature";
import { draftOverlay, readKnowledgeDraft } from "../data/knowledgeDraft";
import { hasLiked, toggleLike } from "../data/reactions";
import { Crumb, ItemCard, Related, SpecTable, type Nav } from "./WayBits";
import { ArticleBody } from "./WayBody";
import { EventDetail } from "./EventDetail";
import { MODULE_LABEL, MODULE_MENU, normalize, statusOf } from "./wayLang";
import { bodyImage, heroImage, TINT_BY_TMPL } from "./wayImages";
import { TypeIcon } from "./TypeIcon";
import { ToolBrandBadge } from "./BrandIcons";
import { toRenderableHtml } from "./cmsCatalog";
import { ArgiTryBanner } from "./CmsRichBlock";
import { shareCommunityPage, usePageShareMeta } from "./shareHelper";
import { createCommunitySubmissionApi, fetchCmsContentByRoute, getAuthToken, toggleBackendBookmark, workbenchUrl, type PublicCmsItem } from "./workbenchBridge";

/* ---------- 事实拆分：目录 facts + 补充层（PRD 契约新增字段）合并 ---------- */
function parseFacts(item: V2CatalogItem) {
  const facts = factsOf(item).map(normalize).filter(Boolean);
  const pairs: { k: string; v: string }[] = [];
  const bullets: string[] = [];
  for (const f of facts) {
    /* 「重点：」是后台配置字段，只用于顶部数据行，不进入正文表格；
       回播/动态/权利等由各原生区块专用解析，同样不进通用表格 */
    if (/^(重点|Stats)\s*[:：]/i.test(f)) continue;
    if (/^(回播|动态)\s*[:：]/.test(f)) continue;
    const m = f.match(/^([^·:：]{1,8})[·:：]\s*(.+)$/);
    if (m) pairs.push({ k: m[1].trim(), v: m[2].trim() });
    else bullets.push(f);
  }
  return { pairs, bullets };
}

/** 取某键的原始 fact 值（如 回播/邀约/权利/环境/场景/前提/坐堂/起点） */
function factValue(item: V2CatalogItem, key: string): string | null {
  const f = factsOf(item).map(normalize).find((s) => new RegExp(`^${key}\\s*[:：]`).test(s));
  return f ? f.replace(new RegExp(`^${key}\\s*[:：]\\s*`), "").trim() : null;
}

/* ---------- 按对象类型决定模板 ---------- */
type TemplateId =
  | "course"
  | "bootcamp"
  | "colearn"
  | "institution"
  | "person"
  | "tool"
  | "workflow"
  | "solution"
  | "dataset"
  | "work"
  | "product"
  | "review"
  | "event"
  | "contest"
  | "circle"
  | "space"
  | "article"
  | "knowledge"
  | "opportunity"
  | "generic";

/* ---------- 本机收藏：只写 localStorage，不发请求（v8.33 起共创作者详情复用） ---------- */
const FAV_KEY = "way-fav";
export function readFav(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
export function toggleFav(
  key: string,
  meta?: { title?: string; kind?: string; module?: string },
): boolean {
  const cur = new Set(readFav());
  const next = !cur.has(key);
  if (next) cur.add(key);
  else cur.delete(key);
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify([...cur]));
  } catch {
    /* ignore */
  }
  // 若已登录，实时同步收藏状态到后端，全站与个人中心互通
  if (getAuthToken()) {
    const resolved = resolveV2Page(key);
    toggleBackendBookmark({
      route: key,
      title: meta?.title || resolved?.item?.title || resolved?.title || key,
      kind: meta?.kind || resolved?.item?.type || "社区内容",
      module: meta?.module || resolved?.module || "community",
    }).catch(() => {});
  }
  return next;
}

function templateOf(item: V2CatalogItem, route: string): TemplateId {
  const t = item.type || "";
  /* 圈内帖子与精华是独立内容：按文章渲染，不能继承圈子模板（v8.30） */
  if (/^\/community\/circles\/[^/]+\/(posts|highlights)\//.test(route)) return "article";
  /* v8.31：知识库详情是纯阅读页（标题/来源/正文），不再按类型误入工具/圈子模板 */
  if (route.includes("/community/knowledge/")) return "knowledge";
  if (/共学/.test(t)) return "colearn";
  if (/竞赛|比赛|大赛/.test(t)) return "contest";
  if (/训练营/.test(t)) return "bootcamp";
  if (/课程/.test(t)) return "course";
  if (/机构|团队/.test(t)) return "institution";
  if (/讲师|作者|专家|导师/.test(t)) return "person";
  if (/测评|评测|横评/.test(t)) return "review";
  if (/工具|插件/.test(t)) return "tool";
  if (/工作流/.test(t)) return "workflow";
  if (/方案/.test(t)) return "solution";
  if (/数据/.test(t)) return "dataset";
  if (/作品|影评|剧本|素材|世界观|短剧|作业|IP\/角色|资料/.test(t)) return "work";
  if (/产品|硬件|设备|机器人|开发板|算力|感知|套件|厂商|生态/.test(t)) return "product";
  if (/活动/.test(t)) return "event";
  if (/圈子|主题圈|地域圈|学习圈/.test(t)) return "circle";
  if (/空间|OPC|园区|基地/i.test(t)) return "space";
  if (/阿吉观察|知识|文章|教程|专栏|学习资源|行业案例|研究报告|经验分享/.test(t)) return "article";
  if (/机会|招募|项目|接龙|共创|实习|志愿|需求墙/.test(t)) return "opportunity";
  if (route.includes("/competitions/")) return "contest";
  if (route.includes("/courses/")) return "course";
  if (route.includes("/products/")) return "product";
  if (route.includes("/events/")) return "event";
  if (route.includes("/circles/")) return "circle";
  if (route.includes("/works/") || route.includes("/creations/")) return "work";
  if (route.includes("/tools/")) return "tool";
  if (route.includes("/workflows/")) return "workflow";
  if (route.includes("/datasets/")) return "dataset";
  if (route.includes("/people/") || route.includes("/authors/")) return "person";
  if (route.includes("/opportunities/") || route.includes("/needs/")) return "opportunity";
  return "generic";
}

/** 演示用稳定伪随机数（同一 id 每次渲染一致） */
function seeded(item: V2CatalogItem, salt = 0, min = 0, max = 100) {
  const s = [...(item.id + salt)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return min + (s % (max - min + 1));
}

/* ---------- 公共片段 ---------- */

function MetaRow({ item, st }: { item: V2CatalogItem; st: { text: string } }) {
  return (
    <div className="way-meta-row">
      <span>
        提供方 <b>{providerLabel(normalize(item.provider), item)}</b>
      </span>
      <span>
        状态 <b>{st.text}</b>
      </span>
      <span>
        更新 <b>{item.updatedAt}</b>
      </span>
      {item.tags?.length ? (
        <span>
          标签 <b>{item.tags.slice(0, 3).join(" · ")}</b>
        </span>
      ) : null}
    </div>
  );
}

/** 图文导语段：图片 + 标题文字，替代纯文字框 */
function MediaSplit({ item, img, title }: { item: V2CatalogItem; img: string; title?: string }) {
  return (
    <div className="way-media-split">
      <div className="pic">
        <img src={img} alt="" loading="eager" />
        <span className="cap">
          {normalize(item.type)} · {normalize(item.provider)}
        </span>
      </div>
      <div className="txt">
        {title ? <h3>{title}</h3> : null}
        <p>{normalize(item.summary)}</p>
      </div>
    </div>
  );
}

/** 详情页顶部大图 */
function HeroMedia({ img, kind, tint }: { img: string; kind: string; tint?: string }) {
  return (
    <div className={`way-hero-media${tint ? ` tint-${tint}` : ""}`}>
      <img
        src={img}
        alt=""
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
      <span className="kind">
        <TypeIcon type={kind} />
        {kind}
      </span>
    </div>
  );
}

/** 重点数据行：三个大字重点，一眼看到关键信息 */
function StatsRow({ stats }: { stats: { num: string; label: string }[] }) {
  return (
    <div className="way-stats">
      {stats.map((s, i) => (
        <div key={i} className="way-stat-item">
          <b>{s.num}</b>
          <span>{s.label}</span>
        </div>
      ))}
    </div>
  );
}

/** v8.39 视频双通道：站内播放器 / 外链跳转，由运营在后台选用（不填不渲染） */
function VideoBlock({ video }: { video: NonNullable<V2CatalogItem["video"]> }) {
  return (
    <section className="way-video-block">
      {video.title ? <h3>{video.title}</h3> : null}
      {video.mode === "internal" ? (
        <video className="way-video" src={video.url} controls preload="metadata" playsInline />
      ) : (
        <a className="way-video-ext" href={video.url} target="_blank" rel="noreferrer">
          <Play size={15} />
          在外部站点观看
          <ExternalLink size={13} />
        </a>
      )}
    </section>
  );
}

/* ============================================================
   P0-1 数字单源：指标卡的数字优先从「正文 + facts」里取，
   取不到才退回演示值。判据：同一页不得出现两套互相矛盾的数字。
   ============================================================ */

/** 把正文摊平成一段文本，供取数用 */
function flattenBody(body: ReturnType<typeof bodyOf>): string {
  const parts: string[] = [body.lead || ""];
  for (const s of body.secs) {
    parts.push(s.h || "", s.p || "", ...(s.list || []));
    for (const r of s.table || []) parts.push(`${r.k} ${r.v}`);
  }
  for (const s of body.steps || []) parts.push(s);
  for (const f of body.faq || []) parts.push(`${f.q} ${f.a}`);
  return parts.join("\n");
}

/** 正文里「第 N 节 / 第 N–M 节」的最大编号；取不到返回 0 */
function lessonCountOf(text: string): number {
  let max = 0;
  const re = /第\s*(\d{1,2})\s*(?:[–\-~至]\s*(\d{1,2}))?\s*节/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    max = Math.max(max, Number(m[1]) || 0, m[2] ? Number(m[2]) : 0);
  }
  return max;
}

/** 从文本里取第一个「名额 N / N 人 / N 个名额」，取不到返回 0 */
function seatCountOf(text: string): number {
  const m = text.match(/名额\s*(\d{1,4})/) || text.match(/(\d{1,4})\s*(?:个名额|人)/);
  return m ? Number(m[1]) : 0;
}

/** 从文本里取「N 天 / N 周 / N 条 X / N 名成员 / N 个步骤」这类单值 */
function countBefore(text: string, unit: string): number {
  const m = text.match(new RegExp(`(\\d{1,4})\\s*(?:${unit})`));
  return m ? Number(m[1]) : 0;
}

/** 名额：正文/facts 优先，指标卡与报名进度条共用同一来源 */
function seatsOf(item: V2CatalogItem, body?: ReturnType<typeof bodyOf>): number {
  const txt = `${body ? flattenBody(body) : ""}\n${factsOf(item).map(normalize).join("\n")}`;
  return seatCountOf(txt) || seeded(item, 11, 20, 120);
}

/** 重点数据行（v8.39 全局收紧）：只显示**有真实来源**的数据——
    ①facts 里的「重点：num label|num label|…」（运营/官方录入，后台模板字段）；
    ②正文里能直接提取的计数。
    取不到就返回空数组、整行不渲染；**不再用 seeded 生成演示数字**（合成数据不上页面，
    与 v8.35/v8.36/v8.37 的「合成指标行撤除」口径统一）。 */
function statsOf(tmpl: TemplateId, item: V2CatalogItem, body?: ReturnType<typeof bodyOf>): { num: string; label: string }[] {
  const spec = factsOf(item).map(normalize).find((f) => /^(重点|Stats)\s*[:：]/i.test(f));
  if (spec) {
    const parts = spec.replace(/^(重点|Stats)\s*[:：]\s*/i, "").split("|");
    const parsed = parts
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf(" ");
        return i > 0 ? { num: p.slice(0, i), label: p.slice(i + 1) } : { num: p, label: "" };
      })
      .slice(0, 3);
    if (parsed.length) return parsed;
  }

  const txt = body ? flattenBody(body) : "";
  const out: { num: string; label: string }[] = [];
  const push = (n: number, label: string) => {
    if (n > 0) out.push({ num: `${n}`, label });
  };

  switch (tmpl) {
    case "course":
      push(lessonCountOf(txt), "讲正课");
      break;
    case "contest":
      push(countBefore(txt, "条赛道"), "条赛道");
      break;
    case "workflow":
      push(body?.steps?.length || countBefore(txt, "个步骤"), "个步骤");
      break;
    case "circle":
      push(countBefore(txt, "名成员"), "名成员");
      push(countBefore(txt, "篇精华"), "篇精华");
      break;
    case "colearn":
      push(countBefore(txt, "人在组"), "人在组");
      break;
    case "person":
      push(countBefore(txt, "门内容"), "门内容");
      break;
    case "institution":
      push(countBefore(txt, "门课程"), "门课程");
      push(countBefore(txt, "名学员"), "名学员");
      break;
    case "opportunity":
      push(countBefore(txt, "个在招位置"), "个在招位置");
      break;
    default:
      break;
  }
  /* 不足 2 项不成行：避免残缺指标条 */
  return out.length >= 2 ? out.slice(0, 3) : [];
}

function ProviderCard({
  item,
  role,
}: {
  item: V2CatalogItem;
  role: string;
}) {
  /* v8.17：没有官方主页就不放「查看主页」——之前它一律回社区首页，等于假按钮。
     v8.25：facts 里常写成「官网：datawhale.cn」这种裸域名，同样认（补 https://），
     避免每条机构都掉到「暂无官方主页」的兜底文案。 */
  const homepageRaw = factsOf(item)
    .map(normalize)
    .map((f) => f.match(/^(?:主页|官网)\s*[:：]\s*(\S+)$/)?.[1] ?? "")
    .find((v) => /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(v) && v.includes("."));
  const homepageUrl = homepageRaw
    ? /^https?:\/\//i.test(homepageRaw)
      ? homepageRaw
      : `https://${homepageRaw}`
    : "";
  return (
    <div className="way-info-box" style={{ display: "flex", gap: 14, alignItems: "center" }}>
      <span
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          flex: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontWeight: 800,
          fontSize: 17,
          background: "linear-gradient(135deg,#7c3aed,#a855f7)",
        }}
      >
        {normalize(item.provider).slice(0, 1)}
      </span>
      <div style={{ flex: 1 }}>
        <b style={{ fontSize: 15 }}>{normalize(item.provider)}</b>
        <div style={{ fontSize: 13, color: "var(--w-txt-2)", marginTop: 2 }}>{role}</div>
      </div>
      {homepageUrl ? (
        <a className="way-btn way-btn-ghost" href={homepageUrl} target="_blank" rel="noreferrer">
          官方主页
          <ArrowUpRight size={14} />
        </a>
      ) : (
        <span style={{ fontSize: 12.5, color: "var(--w-txt-3)", maxWidth: 150, textAlign: "right" }}>
          暂无官方主页，这里是社区资料页
        </span>
      )}
    </div>
  );
}

/** 数字要点：编号式的干内容，不解释不劝退 */
function NumberList({ items, mark }: { items: string[]; mark?: string }) {
  return (
    <ul className="way-list-plain">
      {items.slice(0, 6).map((b, i) => (
        <li key={i}>
          <span className="idx">{mark ?? i + 1}</span>
          <span>{b}</span>
        </li>
      ))}
    </ul>
  );
}

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="way-list-plain">
      {items.slice(0, 6).map((b, i) => (
        <li key={i}>
          <span className="idx">
            <Check size={12} />
          </span>
          <span>{b}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- 行动区（报名 / 咨询 / 申请 / 外链 / 收藏） ---------- */
type ActionConfig = {
  title: string;
  desc: string;
  label: string;
  form: "signup" | "consult" | "apply" | "external" | "collect";
  receipt: string;
  /** v8.17：主行动不在这里填写，而是去站内另一个真实页面完成（如接龙 → 共创） */
  link?: { label: string; route: string };
};

/** v8.36：从 facts 取官网地址（与 ActionPanel 外链同口径），无则返回空串 */
function officialSiteOf(item: V2CatalogItem): string {
  const raw = factsOf(item)
    .map(normalize)
    .map((f) => f.match(/^(?:主页|官网|地址)\s*[:：]\s*(\S+)/)?.[1] ?? "")
    .find((v) => /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(v));
  return raw ? (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`) : "";
}

/** v8.36：产品页的「相关方案」——厂家或合作方提供的方案文档，点击直接查看；
 *  暂无文档时显示「欢迎提供方案」。按 crossIds 实际关联计算，不编造。 */
function HwSolutions({
  item,
  allItems,
  onNavigate,
}: {
  item: V2CatalogItem;
  allItems: V2CatalogItem[];
  onNavigate: Nav;
}) {
  const sols = allItems.filter(
    (it) =>
      /方案/.test(it.type) &&
      it.route.startsWith("/hardware/") &&
      ((it.crossIds ?? []).includes(item.id) || (item.crossIds ?? []).includes(it.id)),
  );
  return (
    <section className="way-sec">
      <h2>相关方案</h2>
      {sols.length ? (
        <div className="way-grid">
          {sols.map((s, i) => (
            <ItemCard key={s.id} item={s} onNavigate={onNavigate} siblingIndex={i} />
          ))}
        </div>
      ) : (
        <p className="way-sol-empty">暂无方案文档，欢迎提供方案。</p>
      )}
    </section>
  );
}

function ActionPanel({
  cfg,
  route,
  item,
  isLoggedIn,
  onLogin,
  onNavigate,
  closed,
}: {
  cfg: ActionConfig;
  route: string;
  item?: V2CatalogItem;
  isLoggedIn: boolean;
  onLogin: () => void;
  onNavigate: Nav;
  /** 已结束 / 已关闭：保留位置，但不给可点的报名动作 */
  closed?: string;
}) {
  const [name, setName] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [intent, setIntent] = React.useState("");
  const [agree, setAgree] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState("");
  const [confirmExternal, setConfirmExternal] = React.useState(false);
  const [fav, setFav] = React.useState(() => readFav().includes(route));
  /* v8.39：点赞与收藏分开 */
  const [liked, setLiked] = React.useState(() => hasLiked(route));

  const isExternal = cfg.form === "external" || route.startsWith("http");
  const needContact = cfg.form !== "collect";
  /* v8.35：外链用 facts 里的官网地址，不再拿站内详情路由当外链 */
  const officialUrl = item ? officialSiteOf(item) : "";

  if (closed)
    return (
      <div className="way-action-card way-action-closed">
        <b>{closed}</b>
        <div style={{ marginTop: 6, color: "var(--w-txt-2)", fontSize: 13.5 }}>
          这一场已经结束，页面上保留的是当时公开的信息与流程说明。
        </div>
      </div>
    );

  if (cfg.link)
    return (
      <div className="way-action-card">
        <h3>{cfg.title}</h3>
        <div className="sub">{cfg.desc}</div>
        <button
          type="button"
          className="way-btn way-btn-purple"
          style={{ marginTop: 14 }}
          onClick={() => onNavigate(cfg.link!.route)}
        >
          {cfg.link.label}
        </button>
      </div>
    );

  if (sent)
    return (
      <div className="way-action-card">
        <div className="way-receipt">
          <b>{cfg.receipt}</b>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button className="way-btn way-btn-ghost" onClick={() => setSent(false)}>
            再提交一次
          </button>
          <button className="way-btn way-btn-purple" onClick={() => (window.location.href = "/profile/overview")}>
            去个人中心
          </button>
        </div>
      </div>
    );

  return (
    <div className="way-action-card">
      <h3>{cfg.title}</h3>
      <div className="sub">{cfg.desc}</div>

      {isExternal ? (
        confirmExternal ? (
          <div style={{ marginTop: 14 }}>
            <div className="way-note-amber" style={{ marginBottom: 12 }}>
              <ExternalLink size={14} style={{ marginTop: 3, flex: "none" }} />
              你将前往外部站点，账号与数据由对方管理。
            </div>
            <a className="way-btn way-btn-purple way-btn-lg" href={officialUrl || route} target="_blank" rel="noreferrer">
              {cfg.label}
              <ArrowUpRight size={16} />
            </a>
          </div>
        ) : (
          <button className="way-btn way-btn-purple way-btn-lg" style={{ marginTop: 14 }} onClick={() => setConfirmExternal(true)}>
            {cfg.label}
            <ArrowUpRight size={16} />
          </button>
        )
      ) : !isLoggedIn && needContact ? (
        <div style={{ marginTop: 14 }}>
          <p style={{ fontSize: 13.5, color: "var(--w-txt-2)", marginBottom: 12 }}>
            登录后会带上你的称呼与联系方式，不用每次重填。
          </p>
          <button className="way-btn way-btn-purple way-btn-lg" onClick={onLogin}>
            登录后继续
          </button>
        </div>
      ) : needContact ? (
        <form
          style={{ marginTop: 14 }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setErrMsg("");
            try {
              await createCommunitySubmissionApi({
                form_route: route,
                title: item ? `${cfg.label}：${normalize(item.title)}` : cfg.label,
                details: {
                  称呼: name.trim(),
                  联系方式: contact.trim(),
                  说明: intent.trim(),
                  来源页面: route,
                },
                consent: agree,
              });
              setSent(true);
            } catch (err: any) {
              setErrMsg(err?.message || "提交失败，请稍后重试");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="way-steps">
            <span className="way-step on">
              <i>1</i>填写信息
            </span>
            <span className="way-step">
              <i>2</i>{cfg.form === "consult" ? "对方回复" : "组织者确认"}
            </span>
            <span className="way-step">
              <i>3</i>收到凭证
            </span>
          </div>

          <div className="way-form-row">
            <label>
              怎么称呼你 <span className="req">*</span>
            </label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="真实姓名或常用称呼" />
          </div>
          <div className="way-form-row">
            <label>
              {cfg.form === "consult" ? "联系方式" : "手机号"} <span className="req">*</span>
            </label>
            <input
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={cfg.form === "consult" ? "手机号或微信" : "用于接收凭证与提醒"}
            />
            <span className="hint">只用于本次沟通与活动通知，不会展示给其他人。</span>
          </div>
          <div className="way-form-row">
            <label>{cfg.form === "consult" ? "你的场景或问题" : "想对提供方说的话"}</label>
            <textarea
              rows={3}
              value={intent}
              onChange={(e) => setIntent(e.target.value)}
              placeholder="选填，写给对方看，帮助对方提前准备"
            />
          </div>

          <label className="way-check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>我同意将以上信息提供给提供方，用于本次沟通，并已阅读内容与隐私说明。</span>
          </label>

          {errMsg ? <p style={{ color: "var(--w-red)", fontSize: 13, marginBottom: 10 }}>{errMsg}</p> : null}

          <button
            className="way-btn way-btn-purple way-btn-lg"
            type="submit"
            disabled={!agree || busy}
            style={{ opacity: agree && !busy ? 1 : 0.5 }}
          >
            {busy ? "正在提交…" : cfg.label}
          </button>
        </form>
      ) : (
        <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
          {officialUrl ? (
            <a className="way-btn way-btn-purple way-btn-lg" href={officialUrl} target="_blank" rel="noreferrer">
              前往官方资源
              <ArrowUpRight size={15} />
            </a>
          ) : (
            <button
              className="way-btn way-btn-purple way-btn-lg"
              onClick={() => {
                setFav(toggleFav(route));
                setSent(true);
              }}
            >
              {fav ? "已收藏" : cfg.label}
            </button>
          )}
          {cfg.label !== "收藏" ? (
            <button
              className="way-btn way-btn-ghost way-btn-lg"
              aria-pressed={fav}
              onClick={() => setFav(toggleFav(route))}
            >
              <Bookmark size={15} fill={fav ? "currentColor" : "none"} />
              {fav ? "已收藏" : "收藏"}
            </button>
          ) : null}
          {/* v8.39：点赞与收藏分开 */}
          <button
            className="way-btn way-btn-ghost way-btn-lg"
            aria-pressed={liked}
            onClick={() => setLiked(toggleLike(route))}
          >
            <ThumbsUp size={15} fill={liked ? "currentColor" : "none"} />
            {liked ? "已点赞" : "点赞"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- 各模板正文（逐一对标行业产品） ---------- */

/** 课程（对标：得到 / 极客时间） */
/** 竞赛（对标：天池 / Kaggle）——奖金算力前置、赛程时间轴、当前节点高亮 */
/** 训练营（对标：开课吧/三节课营期页）——有营期、有产出 */
/** 共学空间（对标：知识星球小组 / 打卡社群）——讲节奏和组内约定 */
/** 机构（对标：机构官网 / 院系主页） */
/** 圈子（对标：知识星球） */
/** 产品/硬件（对标：什么值得买） */
/** 作品（对标：站酷） */
/** 活动（对标：活动行 / waytoagi 活动卡）——议程时间轴 + 名额热度前置 */
/** 工具（对标：少数派工具箱） */
/** 工作流（对标：n8n 模板页）——讲步骤和运行前提 */
/** 场景方案（对标：解决方案页） */
/** 数据集（对标：HuggingFace Datasets） */
/** 讲师/作者（对标：讲者主页） */
/* ---------- 混合渲染：文章骨架为正文，按模板插入原生区块 ---------- */

/** 规格/信息表：product 参数、dataset 规模、tool 信息、solution 交付通用 */
function SpecBlock({
  item,
  title,
  extraRows,
  body,
  max = 6,
}: {
  item: V2CatalogItem;
  title: string;
  extraRows?: { k: string; v: string }[];
  body: ReturnType<typeof bodyOf>;
  max?: number;
}) {
  const { pairs } = parseFacts(item);
  if (!pairs.length && !extraRows?.length) return null;
  /* 手写正文里已有表格的不再重复 */
  if (body.secs.some((s) => s.table?.length)) return null;
  return (
    <section className="way-sec">
      <h2>{title}</h2>
      <SpecTable rows={[...pairs.slice(0, max), ...(extraRows ?? [])]} />
    </section>
  );
}

/** 工作流：步骤拆解（n8n 模板页式） */
function WorkflowSteps({ steps }: { steps: string[] }) {
  if (!steps.length) return null;
  return (
    <section className="way-sec">
      <h2>步骤拆解</h2>
      <ol className="way-path-list">
        {steps.map((s, i) => (
          <li key={i}>
            <i>{i + 1}</i>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 共学：组内节奏（知识星球小组式 meta 行） */
/** v8.34 共学：主题下的关键信息一行带出（组织者/时间/人数/开始方式/配置），无固定文案 */
function CoLearnMeta({ item }: { item: V2CatalogItem }) {
  const { pairs } = parseFacts(item);
  const keys = ["组织者", "时间", "人数", "开始方式", "关联课程", "学习计划", "配置"];
  const rows = keys
    .map((k) => pairs.find((p) => p.k === k))
    .filter(Boolean) as { k: string; v: string }[];
  const show = (rows.length ? rows : pairs).slice(0, 5);
  if (!show.length) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {show.map((r) => (
        <span key={r.k}>
          {r.k} <b>{r.v}</b>
        </span>
      ))}
    </div>
  );
}

/** 空间：开放信息 chips（活动行场地式） */
function SpaceMeta({ item }: { item: V2CatalogItem }) {
  const { pairs } = parseFacts(item);
  const rows = pairs.slice(0, 3);
  if (!rows.length) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {rows.map((r) => (
        <span key={r.k}>
          {r.k} <b>{r.v}</b>
        </span>
      ))}
    </div>
  );
}

/** 机会/需求：要点前置（v8.32：按招聘 / 组队 / 项目接单取各自关键字段） */
function OpportunityMeta({ item }: { item: V2CatalogItem }) {
  const { pairs } = parseFacts(item);
  const keysByType: Record<string, string[]> = {
    招聘: ["岗位", "地点", "报酬", "时间"],
    组队: ["目标", "需要", "条件"],
    项目接单: ["内容", "技术", "商务"],
  };
  const keys = keysByType[item.type || ""] || ["预算", "周期", "远程", "方式", "结算", "状态"];
  const rows = keys.map((k) => pairs.find((p) => p.k.includes(k))).filter(Boolean) as { k: string; v: string }[];
  const show = (rows.length ? rows : pairs).slice(0, 4);
  if (!show.length) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {show.map((r) => (
        <span key={r.k}>
          {r.k} <b>{r.v}</b>
        </span>
      ))}
    </div>
  );
}

/** 测评：结论卡（少数派评测式：一句话结论 + 适合谁；环境可追溯） */
function VerdictCard({ item }: { item: V2CatalogItem }) {
  const score = (3.9 + seeded(item, 31, 4, 10) / 10).toFixed(1);
  const env = factValue(item, "环境");
  const notFor = factValue(item, "不适合");
  return (
    <section className="way-sec">
      <h2>结论</h2>
      <div className="way-info-box" style={{ margin: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 8 }}>
          <b style={{ fontSize: 24, color: "#6d28d9" }}>{score}</b>
          <span style={{ fontSize: 12.5, color: "var(--w-txt-3)" }}>/ 5 · 编辑整理参考分（非实测，无评分标准前仅供参考）</span>
        </div>
        {env ? (
          <div style={{ fontSize: 12.5, color: "var(--w-txt-3)", marginBottom: 8 }}>实测环境：{env}</div>
        ) : null}
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.8 }}>{normalize(item.summary)}</p>
        {item.tags?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {item.tags.slice(0, 3).map((t: string) => (
              <span key={t} style={{ fontSize: 12.5, fontWeight: 700, color: "#6d28d9", background: "#f1ebff", borderRadius: "999px", padding: "4px 12px" }}>
                适合：{normalize(t)}场景
              </span>
            ))}
          </div>
        ) : null}
        {notFor ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {notFor.split("|").slice(0, 3).map((t) => (
              <span key={t} style={{ fontSize: 12.5, fontWeight: 700, color: "#b45309", background: "#fffbec", borderRadius: "999px", padding: "4px 12px" }}>
                不适合：{t}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** 圈子：精华试读 —— 只列真能在圈内打开的帖子，没有就不展示这一块 */
function CircleEssentials({ item, onNavigate }: { item: V2CatalogItem; onNavigate: Nav }) {
  const list = circleEssenceOf(item.route);
  if (!list.length) return null;
  return (
    <section className="way-sec">
      <h2>
        圈内精华
        <span className="ess-free">加入前就能读</span>
      </h2>
      <div className="ess-list">
        {list.map((e, i) =>
          e.route ? (
            <a
              key={i}
              className="ess-item ess-item-link"
              href={e.route}
              onClick={(ev) => {
                ev.preventDefault();
                onNavigate(e.route!);
              }}
            >
              <b>{e.title}</b>
              <p>{e.excerpt}</p>
              <span>{e.meta}</span>
            </a>
          ) : (
            <article key={i} className="ess-item">
              <b>{e.title}</b>
              <p>{e.excerpt}</p>
              <span>{e.meta}</span>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

/** 课程：目录；免费开源课程直出「免费开放学习」与官方入口，不套付费试看锁 */
function CourseOutline({ body, item }: { body: ReturnType<typeof bodyOf>; item: V2CatalogItem }) {
  const idx = body.secs.findIndex((s) => s.list && s.list.length >= 3);
  if (idx < 0) return { outline: null, secs: body.secs };
  const items = body.secs[idx].list!;
  const isFree = /免费|开源|公开/.test(`${item.statusLabel || ""} ${(item.facts ?? []).join(" ")}`);
  const site = officialSiteOf(item);
  return {
    outline: (
      <section className="way-sec">
        <h2>
          课程目录
          <span className="ess-free">{isFree ? "免费开放学习" : "前两节免费试看"}</span>
        </h2>
        <ol className="course-outline">
          {items.slice(0, 6).map((b, i) => (
            <li key={i}>
              <i>{String(i + 1).padStart(2, "0")}</i>
              <span>{b}</span>
              {isFree ? (
                <em className="trial">免费</em>
              ) : i < 2 ? (
                <em className="trial">免费试看</em>
              ) : null}
            </li>
          ))}
        </ol>
        {isFree && site ? (
          <div style={{ marginTop: 12 }}>
            <a className="way-btn way-btn-ghost" href={site} target="_blank" rel="noreferrer">
              前往官方免费资源
              <ArrowUpRight size={14} />
            </a>
          </div>
        ) : null}
      </section>
    ),
    secs: body.secs.filter((_, i) => i !== idx),
  };
}

/** v8.34 课程：资料 / 关联能力 / 学习群 / 助理陪学 —— 有才显示，一行一条不框起来 */
function CourseKit({ item, onNavigate }: { item: V2CatalogItem; onNavigate: Nav }) {
  const kits = factsOf(item)
    .map(normalize)
    .filter((f) => /^(资料|关联能力|学习群)\s*[:：]/.test(f))
    .map((f) => f.split(/\s*[:：]\s*/))
    .slice(0, 3);
  if (!kits.length) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {kits.map(([k, v]) => (
        <span key={k}>
          {k}{" "}
          <b>
            {k === "关联能力" ? (
              <a
                href="/capabilities/tools"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/capabilities/tools");
                }}
                style={{ color: "inherit", textDecoration: "underline" }}
              >
                {v}
              </a>
            ) : (
              v
            )}
          </b>
        </span>
      ))}
      <span>
        学习路径 <b>阿吉助理可协助规划与陪学</b>
      </span>
      <span>
        笔记 <b>可整理到你的知识库</b>
      </span>
    </div>
  );
}

/** v8.34 讲师/机构：开放学习群（不买课可加入）+ 外部直播（只按填写内容展示状态与链接） */
function ProviderCommunity({ item }: { item: V2CatalogItem }) {
  const group = factValue(item, "群入口");
  const live = factsOf(item)
    .map(normalize)
    .find((f) => /^直播\s*[:：]/.test(f))
    ?.replace(/^直播\s*[:：]\s*/, "");
  if (!group && !live) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {group ? (
        <span>
          开放学习群 <b>{group}（不买课也可加入）</b>
        </span>
      ) : null}
      {live ? (
        <span>
          直播 <b>{live}</b>
        </span>
      ) : null}
    </div>
  );
}

/** 课程 / 训练营 / 产品：编辑判断（演示态没有真实学员，不伪造评价） */
function ReviewsBlock({ item }: { item: V2CatalogItem }) {
  const who = normalize(item.provider);
  return (
    <section className="way-sec">
      <h2>值不值得看</h2>
      <span className="way-disclaim">以下为编辑判断，不是用户评价</span>
      <div style={{ display: "grid", gap: 10 }}>
        <div className="way-info-box" style={{ margin: 0, fontSize: 14 }}>
          <b>适合谁：</b>已经知道要解决什么问题、愿意按周固定投入几个小时的人。内容密度高，
          边看边动手才有收获。
        </div>
        <div className="way-info-box" style={{ margin: 0, fontSize: 14 }}>
          <b>不适合谁：</b>想先看到完整成品再决定的人。这类内容的价值在过程，速览得不到判断依据。
        </div>
        <div className="way-info-box" style={{ margin: 0, fontSize: 14 }}>
          <b>怎么自己判断：</b>先看正文里的「能不能」和「限制」，再看 {who} 是否公开了更新记录与
          适用范围；两样都有，再看价格。
        </div>
      </div>
    </section>
  );
}

/** 学员声音组件已于 v8.37 撤除（2026-11-15 用户复核：与 v8.34 精简口径冲突） */

/** 竞赛：赛程时间轴（天池/Kaggle 式，当前节点高亮） */
function ContestTimeline({ item, steps }: { item: V2CatalogItem; steps: string[] }) {
  const nodes = steps.map((b, i) => {
    const m = b.match(/([01]?\d)月([01]?\d)日/);
    return { text: b, date: m ? `${m[1]}月${m[2]}日` : `第 ${i + 1} 阶段` };
  });
  if (!nodes.length) return null;
  const cur = Math.min(nodes.length - 1, Math.max(0, Math.floor(nodes.length / 2) - seeded(item, 2, 0, 1)));
  return (
    <section className="way-sec">
      <h2>赛程</h2>
      <ol className="contest-timeline">
        {nodes.map((n, i) => (
          <li key={i} className={i < cur ? "done" : i === cur ? "now" : ""}>
            <i>{i < cur ? "✓" : i + 1}</i>
            <div>
              <b>{n.text}</b>
              <span>{n.date}{i === cur ? " · 当前阶段" : ""}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 回播/试看：唯一深色块（站内 ≤3 条，官方账号内容；超出收口为第三方主页链接） */
function ReplayBlock({ item }: { item: V2CatalogItem }) {
  const rows = factsOf(item)
    .map(normalize)
    .filter((f) => /^回播\s*[:：]/.test(f))
    .map((f) => f.replace(/^回播\s*[:：]\s*/, "").split("|"))
    .slice(0, 3);
  if (!rows.length) return null;
  return (
    <section className="way-sec replay-sec">
      <h2>回放与试看</h2>
      <div className="replay-list">
        {rows.map((r, i) => (
          <div key={i} className="replay-item">
            <span className="rp-play">
              <Play size={17} />
            </span>
            <span className="rp-txt">
              <b>{r[0]}</b>
              <span>
                {r[1] ?? "官方账号"}
                {r[2] ? ` · ${r[2]}` : ""}
              </span>
            </span>
          </div>
        ))}
      </div>
      {rows.length >= 3 ? (
        <p className="replay-more">完整合集在官方账号主页，按标题搜同名的即可找到。</p>
      ) : null}
    </section>
  );
}

/** 联系面板（PRD 第七节）：站内消息默认开通；微信为作者自选，未开启置灰。
 *  用 Portal 挂到 body：页面骨架祖先带 transform，fixed 会相对祖先而非视口定位
 *  对话框语义：Esc 关闭、打开时焦点进面板、关闭后焦点回到触发处 */
export function ContactPanel({
  open,
  onClose,
  who,
  roleLabel,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  who: string;
  roleLabel: string;
  /** v8.36：自动附上的内容（产品名称与链接），显示在会话入口处 */
  prefill?: string;
}) {
  const sheetRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return ReactDOM.createPortal(
    <div className="ct-drawer" onClick={onClose}>
      <div
        className="ct-sheet"
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ct-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ct-head">
          <b id="ct-title">联系{roleLabel}</b>
          <button type="button" className="ct-close" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        <div className="ct-sub">{who} · 会话双方可见，平台留存记录</div>
        {prefill ? <div className="ct-prefill">将自动带上：{prefill}</div> : null}
        <a
          className="ct-channel on"
          href={`/im/?prefill=${encodeURIComponent(prefill || `咨询 ${who}`)}`}
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <MessageSquare size={16} />
          <span>
            <b>在 Argi IM 发起站内沟通</b>
            <span>自动携带当前条目上下文进入 Argi IM，支持同事与数字员工协同跟进</span>
          </span>
          <ArrowUpRight size={15} style={{ marginLeft: "auto", flex: "none" }} />
        </a>
        {prefill && prefill.includes("/hardware/") ? (
          <a
            className="ct-channel on"
            href={`/hardware/consultation?source=${encodeURIComponent(prefill)}`}
            style={{ textDecoration: "none", color: "inherit", marginTop: 8 }}
          >
            <PenLine size={16} />
            <span>
              <b>提交硬件 / 实训 / 算力咨询单</b>
              <span>填写场景与预算需求，进入后台运营受理队列并可随时在个人中心查看进度</span>
            </span>
            <ArrowUpRight size={15} style={{ marginLeft: "auto", flex: "none" }} />
          </a>
        ) : null}
        <div className="ct-channel off">
          <MessageSquare size={16} />
          <span>
            <b>微信</b>
            <span>该{roleLabel}未开启外部联系方式</span>
          </span>
        </div>
        <p className="ct-note">通过 Argi IM 发送时会自动带上当前页面来源，非好友默认最多发送 3 条招呼消息。</p>
      </div>
    </div>,
    document.body,
  );
}

/** 讲师：邀约状态胶囊 + 代表作品 + 近期动态（PRD 3.5 三新字段） */
function PersonExtras({
  item,
  allItems,
  onNavigate,
}: {
  item: V2CatalogItem;
  allItems: V2CatalogItem[];
  onNavigate: Nav;
}) {
  const invite = factValue(item, "邀约");
  const moves = factsOf(item)
    .map(normalize)
    .filter((f) => /^动态\s*[:：]/.test(f))
    .map((f) => f.replace(/^动态\s*[:：]\s*/, ""))
    .slice(0, 3);
  /* 代表作品只认「同一个人的课程/作品」，不把别的讲师当成作品摆出来 */
  const works = allItems
    .filter(
      (it) =>
        it.id !== item.id &&
        normalize(it.provider) === normalize(item.provider) &&
        !/^(讲师|机构|团队|作者)$/.test(normalize(it.type)),
    )
    .slice(0, 6);
  if (!invite && !moves.length && !works.length) return null;
  return (
    <>
      {invite ? (
        <div className="way-meta-row" style={{ marginBottom: 14 }}>
          <span
            className={`invite-pill ${invite === "开放邀约" ? "on" : "off"}`}
          >
            {invite}
          </span>
        </div>
      ) : null}
      {works.length ? (
        <section className="way-sec">
          <h2>代表作品</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {works.map((w, wi) => (
              <ItemCard key={w.id} item={w} onNavigate={onNavigate} siblingIndex={wi} />
            ))}
          </div>
        </section>
      ) : null}
      {moves.length ? (
        <section className="way-sec">
          <h2>近期动态</h2>
          <ul className="way-list-plain">
            {moves.map((m, i) => (
              <li key={i}>
                <span className="idx">
                  <Clock3 size={12} />
                </span>
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** 作品：参数包 + 权利说明（PRD 3.10：未注明显示灰字，不默认可商用；正文已有同名章节时不重复插） */
function WorkMeta({ item, body }: { item: V2CatalogItem; body: ReturnType<typeof bodyOf> }) {
  const packRaw = factValue(item, "参数包");
  const rightsRaw = factValue(item, "权利");
  const hasInfoSec = body.secs.some((s) => /作品信息|参数/.test(s.h));
  const hasRightsSec = body.secs.some((s) => /权利/.test(s.h));
  const pack = packRaw && !hasInfoSec ? packRaw.split("|").slice(0, 6) : [];
  const rights = rightsRaw && !hasRightsSec ? rightsRaw.split("|").slice(0, 3) : [];
  /* 正文两章都有 → 区块整体不渲染（去重守卫）；权利未注明且正文也没有 → 灰字提示 */
  if (!pack.length && !rights.length && (hasInfoSec || hasRightsSec || !rightsRaw)) return null;
  return (
    <section className="way-sec">
      {pack.length ? (
        <>
          <h2>作品信息</h2>
          <SpecTable rows={pack.map((p) => {
            const i = p.indexOf(" ");
            return i > 0 ? { k: p.slice(0, i), v: p.slice(i + 1) } : { k: p, v: "" };
          })} />
        </>
      ) : null}
      {rights.length ? (
        <>
          <h2>权利说明</h2>
          <ul className="way-list-plain">
            {rights.map((r, i) => (
              <li key={i}>
                <span className="idx">
                  <BadgeCheck size={12} />
                </span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {!rights.length && !hasRightsSec && rightsRaw === null ? (
        <>
          <h2>权利说明</h2>
          <p className="rights-unknown">权利未注明，使用前联系作者。</p>
        </>
      ) : null}
    </section>
  );
}

/** 圈子：嘉宾坐堂行（主理人/坐堂/节奏） */
function CircleHostRow({ item }: { item: V2CatalogItem }) {
  const { pairs } = parseFacts(item);
  const keys = ["坐堂", "节奏", "主理人"];
  const rows = keys.map((k) => pairs.find((p) => p.k === k)).filter(Boolean) as { k: string; v: string }[];
  if (!rows.length) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {rows.map((r) => (
        <span key={r.k}>
          {r.k} <b>{r.v}</b>
        </span>
      ))}
    </div>
  );
}

/** 工具：场景标签（独立于 tags） */
function ToolScenes({ item }: { item: V2CatalogItem }) {
  const raw = factValue(item, "场景");
  if (!raw) return null;
  return (
    <div className="way-meta-row" style={{ marginBottom: 16 }}>
      {raw.split("|").slice(0, 4).map((s) => (
        <span key={s} className="scene-chip">
          {s}
        </span>
      ))}
    </div>
  );
}

/** 工作流：适用前提 */
function WorkflowPre({ item }: { item: V2CatalogItem }) {
  const raw = factValue(item, "前提");
  if (!raw) return null;
  return (
    <div className="way-info-box" style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 4 }}>
      <ShieldCheck size={15} style={{ flex: "none", marginTop: 2, color: "#b45309" }} />
      <span style={{ fontSize: 13.5, color: "var(--w-txt-2)" }}>
        使用前提：{raw.split("|").slice(0, 3).join("；")}
      </span>
    </div>
  );
}

/** 竞赛：Baseline 起点资料入口 */
function ContestBaseline({ item }: { item: V2CatalogItem }) {
  const raw = factValue(item, "起点");
  if (!raw) return null;
  return (
    <div className="way-info-box" style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 4 }}>
      <Trophy size={15} style={{ flex: "none", color: "#d97706" }} />
      <span style={{ fontSize: 13.5, color: "var(--w-txt-2)", flex: 1 }}>起点资料：{raw}</span>
    </div>
  );
}

/* ---------- 行动配置（对标产品的主行动口径） ---------- */
function actionOf(tmpl: TemplateId, item: V2CatalogItem): ActionConfig {
  /* v8.17：活动的主行动由状态与形式决定，不能一律「立即报名」——
     接龙走「参与共创」、已结束给回顾、日期待定给意向登记。 */
  if (tmpl === "event") {
    const ended = statusOf(item).text === "已结束";
    if (/creator-relay/.test(item.route))
      return {
        title: "参与共创",
        desc: "接龙的实际推进在共创页完成：读当前设定、认领一轮、提交后可被下一棒接上。活动页只说明这场活动本身。",
        label: "去参与共创",
        form: "collect",
        receipt: "",
        link: { label: "打开共创页", route: "/community/co-creation/short-drama" },
      };
    if (ended)
      return {
        title: "活动已结束",
        desc: "报名通道已关闭。页面上保留的是当时公开的信息；有回顾的会显示在标题下方。",
        label: "查看活动回顾",
        form: "collect",
        receipt: "",
        link: { label: "看同类活动", route: "/community/events" },
      };
    if (statusOf(item).text === "日期待定")
      return {
        title: "登记参与意向",
        desc: "这场活动的时间还没定。留下联系方式，确定后运营会先联系已登记的人。",
        label: "登记意向",
        form: "apply",
        receipt: "意向已记录，时间确定后运营会联系你；不想要随时可以撤回。",
      };
  }
  /* v8.17：圈子加入改为独立页面——先看清费用与审核条件，再提交，避免「任选免费加入」 */
  if (tmpl === "circle")
    return {
      title: "加入圈子",
      desc: "这个圈子的费用、审核条件与加入后能得到什么，都写在加入页里；确认后再提交申请。",
      label: "加入圈子",
      form: "collect",
      receipt: "",
      link: { label: "查看加入说明", route: `${item.route}/join` },
    };

  /* v8.18（L01/L09）调整（v8.34）：课程恢复选课/报名主行动（站内报名或跳转），
     训练营保留介绍页口径；「编辑收录」说明不再作为课程行动卡标题 */
  const selfRun = /社区自办/.test(normalize(item.provider));
  if (!selfRun && tmpl === "bootcamp") {
    return {
      title: "营期介绍",
      desc: "营期内容、适合谁、先修与投入都在正文里；报名方式见正文列出的官方入口。",
      label: "查看营期信息",
      form: "collect",
      receipt: "",
    };
  }
  /* v8.18（L05）：已结束的竞赛不再给「报名参赛」，只保留往期信息 */
  if (tmpl === "contest" && statusOf(item).text === "已结束") {
    return {
      title: "本期已结束",
      desc: "这一期的报名与赛程已经结束，页面保留当时的规则与阶段信息；新赛期以主办方官网为准。",
      label: "查看往期信息",
      form: "collect",
      receipt: "",
      link: { label: "看进行中的比赛", route: "/learning/competitions" },
    };
  }
  /* v8.18（P1-3）：开放数据集不再套站内申请模板——首页写清获取方式，正文给官网与许可 */
  if (tmpl === "dataset" && /不用注册|不用密钥|无需注册|开放数据/.test((item.facts ?? []).join(" ") + item.summary)) {
    return {
      title: "获取这份数据",
      desc: "这是开放数据集：按正文里的官网地址与许可说明直接获取，不需要站内审批；使用边界以数据方的许可协议为准。",
      label: "查看获取方式",
      form: "collect",
      receipt: "",
    };
  }

  /* v8.35：模型详情主行动=前往官网（资源库口径：名称/提供方/介绍/图片/费用标签/官网入口） */
  if (item.route.startsWith("/capabilities/models/")) {
    return {
      title: "前往官网使用",
      desc: "将离开 Argi 前往模型官网，账号与数据由该站点管理；费用已按核实结果标注，详细价格以官网为准。",
      label: "前往官网",
      form: "external",
      receipt: "",
    };
  }

  /* 数据需求墙不是招聘：禁止套用「发送简历」模板 */
  if (item.route === "/capabilities/datasets/campus-needs" || /需求墙/.test(item.type || "")) {
    return {
      title: "对接或提交数据需求",
      desc: "通过 Argi IM 站内私信与需求方确认数据字段、许可范围与合规边界，或直接发布新的数据资源需求。",
      label: "联系需求方",
      form: "contact",
      receipt: "",
    };
  }
  /* 免费公开课（如 D2L）有官网直链时直接跳转官方免费资源，避免套选课假表单 */
  if (tmpl === "course" && /免费/.test(`${item.statusLabel || ""} ${(item.facts ?? []).join(" ")}`) && officialSiteOf(item)) {
    return {
      title: "免费开放课程",
      desc: "本课程为公开免费资源，可直接前往官方站点在线学习，也可收藏到个人中心或用阿吉助理制定学习计划。",
      label: "前往官方免费学习",
      form: "external",
      receipt: "",
    };
  }
  /* 实验室与实训 / 共享算力：真实咨询或配额申请 */
  if (item.route.startsWith("/hardware/labs/")) {
    return {
      title: "预约实验室与实训方案咨询",
      desc: "填写院校/团队规模、实训目标与预算区间，平台协助整理设备清单与实施对接。",
      label: "预约实训咨询",
      form: "collect",
      receipt: "",
      link: { label: "填写实训方案咨询单", route: `/hardware/consultation?source=${encodeURIComponent(item.route)}` },
    };
  }
  if (item.route.startsWith("/hardware/compute/")) {
    return {
      title: "申请算力配额 / 合作对接",
      desc: "本板块提供第三方算力目录与教育/项目配额对接，资源所有权与实际计费归供给方所有。",
      label: "申请配额或合作",
      form: "collect",
      receipt: "",
      link: { label: "提交算力需求与配额申请", route: `/hardware/consultation?source=${encodeURIComponent(item.route)}` },
    };
  }

  /* v8.18（P1-4）：接龙不是招聘——不再套「投递合作意向/联系需求方」 */
  if (tmpl === "opportunity" && item.route.includes("/relay/")) {
    return {
      title: "参与接龙",
      desc: "已有章节、当前空位与署名规则见正文；认领一轮后按规则推进，产出归档并保留你的署名。",
      label: "查看接龙进展",
      form: "collect",
      receipt: "",
      link: { label: "打开接龙列表", route: "/creation/relay" },
    };
  }

  const M: Record<TemplateId, ActionConfig> = {
    course: {
      title: "加入学习",
      desc: "视频点开即可听看；电子书、讲义、代码在课程资料里。学习路径可由阿吉助理协助规划，笔记可整理到你的知识库。",
      label: "选课 / 报名",
      form: "signup",
      receipt: "已记录你的选课意向，可在「个人中心 → 我的报名」修改或取消。",
    },
    bootcamp: {
      title: "报名本期",
      desc: "正式版本里：提交后由组织方确认营位，开营前会收到入营方式与资料。",
      label: "报名本期",
      form: "signup",
      receipt: "正式版本里：营位确认后可在「个人中心 → 我的报名」修改或取消。",
    },
    colearn: {
      title: "加入共学组",
      desc: "发起人确认后进组；退组后你的已提交记录会保留。",
      label: "加入小组",
      form: "apply",
      receipt: "正式版本里：申请发给发起人，通过后会收到站内通知。",
    },
    institution: {
      title: "机构专栏",
      desc: "课程与资源在专栏内查看；选课、报名和加入学习群在这里完成。",
      label: "提交合作咨询",
      form: "consult",
      receipt: "已记录你的咨询，机构对接后会在站内回复。",
    },
    person: {
      title: "讲师专栏",
      desc: "选课、报名和加入学习群都在这里；关注与收藏是辅助，随时可取消。",
      label: "关注",
      form: "collect",
      receipt: "已关注，新课与活动动态会出现在你的个人中心。",
    },
    tool: {
      title: "前往官网使用",
      desc: "将离开 Argi 前往工具官网，账号与数据由该站点管理；费用已按核实结果标注，详细价格以官网为准。",
      label: "前往官网",
      form: "external",
      receipt: "",
    },
    /* v8.35：复制/下载/订阅等能力为后续规划，视提供方开放方式与授权再定，不在原型里承诺 */
    workflow: {
      title: "查看这套工作流",
      desc: "在工作台向阿吉助理了解所需输入、操作步骤与检查方法。",
      label: "查看使用方式",
      form: "collect",
      receipt: "",
      link: {
        label: "在工作台查看使用方式",
        route: workbenchUrl({
          ask: `请根据「${item.title}」的说明（${item.summary}）列出所需输入、操作步骤和验收方法，标明还需确认的信息。`,
          refRoute: item.route,
        }),
      },
    },
    solution: {
      title: "方案资料与沟通",
      desc: "填写场景和联系方式，提交后可在个人中心查看受理进度。",
      label: "预约方案沟通",
      form: "consult",
      receipt: "",
      link: { label: "预约方案沟通", route: "/capabilities/solutions/consult?source=" + encodeURIComponent(item.route) },
    },
    dataset: {
      title: "申请使用该数据集",
      desc: "这是受限授权的数据集：需要说明用途与使用范围，通过后按许可协议使用；权限、使用范围及合作方式以提供方确认结果为准（体验版演示，不会真实提交）。",
      label: "申请使用",
      form: "apply",
      receipt: "已在你的浏览器本地记录（体验版，不会发送）。",
    },
    work: {
      title: "收藏作品",
      desc: "收藏后可在个人中心找到；转载需获得作者授权。",
      label: "收藏",
      form: "collect",
      receipt: "已加入你的书架，可在个人中心继续阅读。",
    },
    product:
      /* v8.36：硬件产品/厂商详情——咨询走平台站内消息，自动带上产品名称与链接 */
      item.route.startsWith("/hardware/vendors/") ?
      {
        title: "站内咨询",
        desc: "通过平台站内消息咨询，消息会自动带上厂商名称与页面链接。",
        label: "站内咨询",
        form: "collect",
        receipt: "",
      } :
      item.route.startsWith("/hardware/") ?
      {
        title: "咨询产品与方案",
        desc: "通过平台站内消息咨询，消息会自动带上产品名称与页面链接。",
        label: "咨询产品与方案",
        form: "collect",
        receipt: "",
      } :
      {
        title: "咨询这款产品",
        desc: "留下你的使用场景（体验版演示表单：不会真实发送，正式版接入厂商对接后再开放）。",
        label: "咨询配置",
        form: "consult",
        receipt: "已在你的浏览器本地记录（体验版，不会发送）。",
      },
    review:
      /* v8.36：测评详情——咨询产品走站内消息，关联了产品就自动带上产品名与链接 */
      item.route.startsWith("/hardware/") ?
      {
        title: "咨询产品",
        desc: "测评提到的产品可在对应产品页了解详情；咨询通过平台站内消息发送，自动带上产品信息。",
        label: "咨询产品",
        form: "collect",
        receipt: "",
      } :
      {
        title: "被测产品在哪看",
        desc: "本页是编辑整理的评测文章；被测与相关产品在硬件「产品与方案」，按品类浏览并核对规格。",
        label: "查看相关产品",
        form: "collect",
        receipt: "",
        link: { label: "打开产品与方案", route: "/hardware/products" },
      },
    event: {
      title: "报名参加",
      desc: "正式版本里：提交后确认名额，活动前一天会收到提醒。",
      label: "立即报名",
      form: "signup",
      receipt: "正式版本里：报名成功后活动前一天会通过短信提醒，可在个人中心取消。",
    },
    contest: {
      title: "报名参赛",
      desc: "报名入口与赛程以主办方官方信息为准，参赛进度可在站内记录。",
      label: "报名参赛",
      form: "signup",
      receipt: "已记录你的参赛意向。官方报名入口见上方赛事信息，可在「个人中心 → 我的报名」跟进进度。",
    },
    circle: {
      title: "加入圈子",
      desc: "正式版本里：由主理人审核；审核时限会在正式版本明示。",
      label: "加入圈子",
      form: "apply",
      receipt: "正式版本里：申请提交给主理人，结果通过站内通知。",
    },
    space: {
      title: "咨询这个空间",
      desc: "开放时间、资源与使用方式，通过站内私信向空间主理人咨询。",
      label: "私信咨询",
      form: "contact",
      receipt: "",
    },
    article: {
      title: "收藏到我的知识库",
      desc: "收藏后可在个人中心的收藏里随时找到。",
      label: "收藏",
      form: "collect",
      receipt: "已收藏，可在「个人中心 → 我的收藏」查看。",
    },
    /* v8.31：知识库无行动面板，本配置仅作类型补齐与「收藏」口径 */
    knowledge: {
      title: "收藏到我的知识库",
      desc: "收藏后可在个人中心的收藏里随时找到。",
      label: "收藏",
      form: "collect",
      receipt: "已收藏，可在「个人中心 → 我的收藏」查看。",
    },
    opportunity: {
      title: "联系发布方",
      desc: "通过站内私信与发布方沟通；简历只在发送时附给对方，不公开显示。",
      /* v8.40：与页头主按钮、页尾联系卡统一叫「联系发布方」（原「私信联系」两套叫法并存，用户反馈重复） */
      label: "联系发布方",
      form: "contact",
      receipt: "",
    },
    generic: {
      title: "收藏到我的清单",
      desc: "收藏后可在个人中心继续看，内容更新时会提醒你。",
      label: "收藏",
      form: "collect",
      receipt: "已保存到「个人中心 → 我的收藏」。",
    },
  };
  /* 讲师邀约三态（PRD 3.5）：开放邀约→发起邀约；暂不接约/仅机构合作→只可关注动态 */
  if (tmpl === "person") {
    const invite = factValue(item, "邀约");
    if (invite === "开放邀约")
      return {
        title: "发起邀约",
        desc: "邀请信息会转到讲师的站内消息；已自动带入你的站内资料，只需补充邀约说明。",
        label: "发起邀约",
        form: "consult",
        receipt: "邀约已发出，讲师确认后会在站内消息里回复你。",
      };
    if (invite)
      return {
        title: "关注动态",
        desc: "正式版本里：关注后会收到新课与活动动态，可随时取消关注。",
        label: "关注动态",
        form: "collect",
        receipt: "正式版本里：动态会出现在你的个人中心。",
      };
  }
  return M[tmpl];
}

/* ---------- 详情主体 ---------- */
export function WayDetail({
  config,
  onNavigate,
  isLoggedIn,
  onLogin,
  allItems,
  cmsEdited = false,
}: {
  config: V2PageConfig;
  onNavigate: Nav;
  isLoggedIn: boolean;
  onLogin: () => void;
  allItems: V2CatalogItem[];
  cmsEdited?: boolean;
}) {
  const item = config.item;
  const [contactOpen, setContactOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [fav, setFav] = React.useState(() => readFav().includes(config.route));
  /* v8.39：点赞与收藏分开——点赞只记本机状态，不显示计数 */
  const [liked, setLiked] = React.useState(() => hasLiked(config.route));
  const [sharedCopied, setSharedCopied] = React.useState(false);
  const [cmsOverride, setCmsOverride] = React.useState<PublicCmsItem | null>(null);

  const handleShareLink = React.useCallback(() => {
    void shareCommunityPage({
      title: item ? normalize(item.title) : config.title,
      summary: item ? normalize(item.summary) : config.summary,
      kind: item ? normalize(item.type) : "",
      url: `${window.location.origin}${config.route}`,
    }).then(() => {
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2200);
    });
  }, [item, config.title, config.summary, config.route]);

  usePageShareMeta(
    item ? normalize(item.title) : config.title,
    item ? normalize(item.summary) : config.summary,
    config.route,
  );

  React.useEffect(() => {
    let alive = true;
    setCmsOverride(null);
    if (!config.route) return;
    fetchCmsContentByRoute(config.route).then((res) => {
      if (alive && res) setCmsOverride(res);
    });
    return () => {
      alive = false;
    };
  }, [cmsEdited, config.route]);

  if (!item) return null;

  const tmpl = templateOf(item, config.route);
  /* 活动走独立模板：活动内容 / 参与方式 / 报名 / 回放四段，标准与海报两种版式 */
  if (tmpl === "event") {
    return (
      <EventDetail
        config={config}
        onNavigate={onNavigate}
        allItems={allItems}
        isLoggedIn={isLoggedIn}
        onLogin={onLogin}
      />
    );
  }
  /* v8.31：知识库 = 纯阅读页（标题/来源/正文 + 目录 + 按需插图视频） */
  const isKnowledge = tmpl === "knowledge";
  const cfg = actionOf(tmpl, item);
  /* 圈子：加入状态在详情页与加入页之间同步，已申请就不再重复出现加入栏 */
  const circleSlug = tmpl === "circle" ? item.route.split("/").filter(Boolean).pop() ?? "" : "";
  const circleApplied = Boolean(circleSlug) && readCircleApply(circleSlug);
  const ctaLabel = circleApplied ? "已申请 · 查看状态" : cfg.label;
  const st = statusOf(item);
  /* 联系面板（PRD 第七节）：仅这几类模板显示联系入口；讲师须「开放邀约」才可发起 */
  const contactOf: Partial<Record<TemplateId, string>> = {
    person: "讲师",
    work: "作者",
    institution: "机构",
    circle: "主理人",
    opportunity: "发布方",
  };
  const contactRole =
    tmpl === "person" ? (factValue(item, "邀约") === "开放邀约" ? "讲师" : undefined) : contactOf[tmpl];
  const menu = MODULE_MENU[config.module] ?? [];
  /* v8.21：工具岛并入社区圈子（类型=工具岛），岛详情的面包屑与「返回」都指回圈子列表 */
  const islandParent = config.route.startsWith("/capabilities/islands/")
    ? { route: "/community/circles", label: "圈子" }
    : null;
  /* 列表返回口：优先二级导航匹配；匹配不到时回到模块首页，
     绝不把「全部XX」指回当前详情页自己 */
  const listRoute =
    islandParent?.route ??
    menu.find((m) => config.route.startsWith(m.route))?.route ??
    `/${config.module}`;
  const listLabel =
    islandParent?.label ?? menu.find((m) => config.route.startsWith(m.route))?.label ?? MODULE_LABEL[config.module];

  /* v8.30：从圈子精华打开的文章/活动，带 ?from=<圈子地址>，返回时先回圈子 */
  const fromRoute = (() => {
    try {
      return new URLSearchParams(window.location.search).get("from") || "";
    } catch {
      return "";
    }
  })();
  const fromPage = fromRoute ? resolveV2Page(fromRoute) : null;

  const related = allItems.filter((it) => it.id !== item.id && it.type === item.type).slice(0, 4);

  /* 工具 ↔ 工具岛的两向关系：由 relatedIds 决定，没数据就整块不渲染 */
  const isIsland = config.route.startsWith("/capabilities/islands/");
  const linked = (item.relatedIds ?? [])
    .map((id) => allItems.find((x) => x.id === id))
    .filter((x): x is V2CatalogItem => Boolean(x));
  const linkedBack = allItems.filter((it) => (it.relatedIds ?? []).includes(item.id));

  /* v8.35：能力资源的跨模块关联（课程/教程/圈子），只按 crossIds 取真实条目
     v8.36：硬件条目同机制关联测评/二开指南/课程/产品圈子，关联区标题按页面类型给 */
  const capCross = (item.crossIds ?? [])
    .map((id) => allItems.find((x) => x.id === id))
    .filter((x): x is V2CatalogItem => Boolean(x));
  const crossTitle = config.route.startsWith("/hardware/")
    ? config.route.includes("/reviews/")
      ? "关联产品与圈子"
      : config.route.includes("/tutorials/")
        ? "关联产品与交流圈子"
        : config.route.includes("/vendors/")
          ? "这个厂商的产品、方案与测评"
          : "相关测评、二开指南与圈子"
    : "相关课程、教程与圈子";

  /* v8.36：硬件详情——产品/厂商/测评的「咨询」走平台站内消息，
     自动带上产品名称与链接（测评有实际关联产品时带上产品，否则带测评本身） */
  const isHwProduct = tmpl === "product" && config.route.startsWith("/hardware/products/");
  const isHwVendor = tmpl === "product" && config.route.startsWith("/hardware/vendors/");
  const isHwReview = tmpl === "review" && config.route.startsWith("/hardware/reviews/");
  const isHwLab = config.route.startsWith("/hardware/labs/");
  const isHwCompute = config.route.startsWith("/hardware/compute/");
  const isDataDemand = item.route === "/capabilities/datasets/campus-needs" || /需求墙/.test(item.type || "");
  const hwIm = isHwProduct || isHwVendor || isHwReview || isHwLab || isHwCompute;
  const hwSite = isHwProduct || isHwVendor || isHwCompute ? officialSiteOf(item) : "";
  const imPrefill = (() => {
    if (isHwProduct) return `咨询「${normalize(item.title)}」 · ${item.route}`;
    if (isHwLab) return `咨询实验室与实训方案「${normalize(item.title)}」 · ${item.route}`;
    if (isHwCompute) return `咨询共享算力资源「${normalize(item.title)}」 · ${item.route}`;
    if (isHwVendor) return `咨询厂商「${normalize(item.title)}」 · ${item.route}`;
    if (isHwReview) {
      const rp = capCross.find((x) => x.route.startsWith("/hardware/products/"));
      return rp
        ? `咨询测评提到的产品「${normalize(rp.title)}」 · ${rp.route}`
        : `咨询测评「${normalize(item.title)}」提到的产品`;
    }
    return "";
  })();

  /* v8.35：模型/工具/工作流/数据集详情的指标行 = 费用 + 使用方式（来自核实过的 facts） */
  const capStats = (() => {
    if (!config.route.startsWith("/capabilities/")) return null;
    if (config.route.startsWith("/capabilities/islands") || config.route.startsWith("/capabilities/reviews"))
      return null;
    if (tmpl !== "generic" && tmpl !== "tool" && tmpl !== "workflow" && tmpl !== "dataset")
      return null;
    const out: { num: string; label: string }[] = [];
    const fee = factValue(item, "费用");
    if (fee) out.push({ num: fee, label: "费用（详细价格以官网为准）" });
    const use = factValue(item, "使用");
    if (use) out.push({ num: use, label: "使用方式" });
    return out.length ? out : null;
  })();

  /* 正文：优先用为该条目撰写的正文，未撰写的按类型兜底；待补页按页面路由判定。
     知识库条目有编辑后台草稿时，正文以草稿为准（v8.31）。 */
  const fullBody = isKnowledge
    ? draftOverlay(config.route, bodyOf(item, tmpl, config.route))
    : bodyOf(item, tmpl, config.route);
  const kbDraft = isKnowledge ? readKnowledgeDraft(config.route) : null;
  const kbTitle = (isKnowledge && kbDraft?.title.trim()) || normalize(item.title);
  const kbAuthor =
    (isKnowledge && kbDraft?.author.trim()) || providerLabel(normalize(item.provider), item);
  /* 课程：抽出目录章节做原生目录块，正文里不再重复 */
  const { outline, secs } = tmpl === "course" ? CourseOutline({ body: fullBody, item }) : { outline: null, secs: fullBody.secs };
  const body: typeof fullBody = { ...fullBody, secs };
  /* v8.31：知识长文目录——3 章以上自动出现，点击滚动到对应章节 */
  const kbToc =
    isKnowledge && !body.pending && body.secs.length >= 3 ? (
      <nav className="way-toc" aria-label="目录">
        <b>目录</b>
        <ol>
          {body.secs.map((s, i) => (
            <li key={i}>
              <a
                href={`#way-sec-${i}`}
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById(`way-sec-${i}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                {s.h || `第 ${i + 1} 节`}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    ) : null;
  /* 正文底部的下一步：全部来自本模块二级导航，不会出现死链。
     知识库阅读页不放导航跳转（v8.31，撤工具模板遗留的「下一步」引导）。 */
  const jump = isKnowledge
    ? []
    : [
        /* v8.18（P3）：列表名已带「全部」时不再叠加出「全部全部课程」 */
        { label: listLabel.startsWith("全部") ? listLabel : `全部${listLabel}`, route: listRoute },
        ...menu
          .filter((m) => m.route !== listRoute && m.route !== config.route)
          .slice(0, 2)
          .map((m) => ({ label: m.label, route: m.route })),
      ];

  /* 步骤只渲染一次：workflow / contest 有专属版式；其余交给 ArticleBody。
     workflow 的专属版式还带一个"正文已有步骤章节就不重复"的条件，这里同步判断。 */
  const stepsRenderedElsewhere =
    tmpl === "contest" ||
    (tmpl === "workflow" &&
      Boolean(body.steps?.length) &&
      !fullBody.secs.some((sc) => /步骤|流程/.test(sc.h)));

  return (
    <div className="way-wrap">
      <div className="way-detail" data-tmpl={tmpl}>
        <div className="way-back-row">
          <button
            type="button"
            className="way-back"
            onClick={() => {
              /* 从圈子精华点进来的：返回所属圈子，不回到上一页历史 */
              if (fromPage) {
                onNavigate(fromRoute);
                return;
              }
              const st = window.history.state as { way?: boolean } | null;
              if (st?.way) window.history.back();
              else onNavigate(listRoute);
            }}
          >
            <ArrowLeft size={15} />
            {fromPage ? `返回${normalize(fromPage.item.title)}` : "返回"}
          </button>
          <span className="way-back-hint">{fromPage ? "所属圈子" : listLabel}</span>
        </div>
        <Crumb
          trail={
            fromPage
              ? [
                  { label: "圈子", route: "/community/circles" },
                  { label: normalize(fromPage.item.title), route: fromRoute },
                  { label: normalize(item.title) },
                ]
              : [
                  { label: MODULE_LABEL[config.module], route: `/${config.module}` },
                  /* v8.18（P3）：面包屑末项显示当前标题，类别名只出现一次 */
                  { label: listLabel, route: listRoute },
                  { label: normalize(item.title) },
                ]
          }
          onNavigate={onNavigate}
        />

        <div className="way-detail-head">
          <h1 style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {config.route.startsWith("/capabilities/") && (
              <ToolBrandBadge route={config.route} title={item.title} size={24} />
            )}
            <span>{isKnowledge ? kbTitle : normalize(item.title)}</span>
          </h1>
          {isKnowledge ? (
            <div className="acts">
              <button
                className="way-btn way-btn-ghost way-btn-lg"
                aria-pressed={fav}
                aria-label={fav ? "取消收藏" : "收藏"}
                onClick={() => setFav(toggleFav(config.route))}
              >
                <Bookmark size={15} fill={fav ? "currentColor" : "none"} />
                {fav ? "已收藏" : "收藏"}
              </button>
              <button
                className="way-btn way-btn-ghost way-btn-lg"
                aria-pressed={liked}
                aria-label={liked ? "取消点赞" : "点赞"}
                onClick={() => setLiked(toggleLike(config.route))}
              >
                <ThumbsUp size={15} fill={liked ? "currentColor" : "none"} />
                {liked ? "已点赞" : "点赞"}
              </button>
              <button
                className="way-btn way-btn-ghost way-btn-lg"
                onClick={handleShareLink}
              >
                <Share2 size={15} />
                {sharedCopied ? "已复制链接" : "分享"}
              </button>
              <button
                className="way-btn way-btn-ghost way-btn-lg"
                onClick={() =>
                  onNavigate(`/community/knowledge/studio?edit=${encodeURIComponent(config.route)}`)
                }
              >
                <PenLine size={15} />
                编辑
              </button>
            </div>
          ) : (
          <div className="acts">
              <button
                className="way-btn way-btn-primary way-btn-lg"
                onClick={() => {
                  if (cfg.link) {
                    onNavigate(cfg.link.route);
                    return;
                  }
                  /* v8.36：硬件产品/厂商/测评的咨询直接打开站内消息，自动带上产品名与链接 */
                  if (hwIm) {
                    setContactOpen(true);
                    return;
                  }
                  /* v8.40：点将台主按钮直接打开「联系发布方」面板（原来只滚动到页尾卡片，
                     且旁边还有一个重复的「联系发布方」灰按钮——已收敛为一个入口） */
                  if (tmpl === "opportunity") {
                    setContactOpen(true);
                    return;
                  }
                  const el = document.getElementById("way-action");
                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              >
                {ctaLabel}
              </button>
            {/收藏|保存/.test(cfg.label) ? (
              <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate(listRoute)}>
                <Layers size={15} />
                看同类
              </button>
            ) : (
              <button
                className="way-btn way-btn-ghost way-btn-lg"
                aria-pressed={fav}
                aria-label={fav ? "取消收藏" : "收藏"}
                onClick={() => setFav(toggleFav(config.route))}
              >
                <Bookmark size={15} fill={fav ? "currentColor" : "none"} />
                {fav ? "已收藏" : "收藏"}
              </button>
            )}
            {/* v8.39：点赞与收藏分开——点赞是轻互动，只记本机状态、不显示计数 */}
            <button
              className="way-btn way-btn-ghost way-btn-lg"
              aria-pressed={liked}
              aria-label={liked ? "取消点赞" : "点赞"}
              onClick={() => setLiked(toggleLike(config.route))}
            >
              <ThumbsUp size={15} fill={liked ? "currentColor" : "none"} />
              {liked ? "已点赞" : "点赞"}
            </button>
            <button
              className="way-btn way-btn-ghost way-btn-lg"
              onClick={handleShareLink}
            >
              <Share2 size={15} />
              {sharedCopied ? "已复制链接" : "分享"}
            </button>
            {/* 讲师的邀约已是主行动（邀约表单），不重复放联系入口；
                v8.40：点将台的「联系发布方」已升为主按钮直接打开面板，不再重复放灰按钮 */}
            {contactRole && tmpl !== "person" && tmpl !== "opportunity" ? (
              <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => setContactOpen(true)}>
                <MessageSquare size={15} />
                {`联系${contactRole}`}
              </button>
            ) : null}
          </div>
          )}
        </div>

        {isKnowledge ? (
          /* v8.31：知识阅读页元信息 = 作者或来源 + 更新 + 标签 */
          <div className="way-meta-row">
            <span>
              来源 <b>{kbAuthor}</b>
            </span>
            <span>
              更新 <b>{item.updatedAt}</b>
            </span>
            {item.tags?.length ? (
              <span>
                标签 <b>{item.tags.slice(0, 3).join(" · ")}</b>
              </span>
            ) : null}
          </div>
        ) : (
          <MetaRow item={item} st={st} />
        )}

        {/* v8.31：圈内精华整理稿注明所属圈子，提供进入圈子的链接 */}
        {isKnowledge && fullBody.sourceCircle ? (
          <div className="way-src-circle">
            <span>所属圈子</span>
            <a
              href={fullBody.sourceCircle.route}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(fullBody.sourceCircle!.route);
              }}
            >
              {normalize(fullBody.sourceCircle.label)}
              <ArrowUpRight size={13} />
            </a>
          </div>
        ) : null}

        {tmpl !== "work" && !isKnowledge ? (
          <HeroMedia
            img={
              cmsOverride?.cover_url ||
              (item.cover && (item.cover.startsWith("/api/cms-media/") || item.cover.startsWith("/img/"))
                ? item.cover
                : heroImage(tmpl))
            }
            kind={normalize(item.type)}
            tint={TINT_BY_TMPL[tmpl]}
          />
        ) : null}
        {!isKnowledge && !config.route.startsWith("/hardware/") &&
          /* v8.37（2026-11-15 用户复核）：课程/训练营撤合成指标行（在学/人学过/评分），
             与 v8.35 能力、v8.36 硬件口径一致——数据无来源的不上页面 */
          !(tmpl === "course" || tmpl === "bootcamp") ? (
          <StatsRow
            stats={
              /* v8.35：能力资源详情的指标行直接给费用与使用方式（费用以官网为准），
                 不再用合成数字；工具岛与评测保持原样
                 v8.36：硬件详情撤合成指标行——参数在表格、官网在行动区 */
              capStats ?? statsOf(tmpl, item, fullBody)
            }
          />
        ) : null}
        {tmpl === "circle" ? <CircleEssentials item={item} onNavigate={onNavigate} /> : null}
        {tmpl === "circle" ? <CircleHostRow item={item} /> : null}
        {tmpl === "colearn" ? <CoLearnMeta item={item} /> : null}
        {tmpl === "course" ? <CourseKit item={item} onNavigate={onNavigate} /> : null}
        {tmpl === "person" || tmpl === "institution" ? <ProviderCommunity item={item} /> : null}
        {tmpl === "space" ? <SpaceMeta item={item} /> : null}
        {tmpl === "opportunity" ? <OpportunityMeta item={item} /> : null}
        {tmpl === "tool" ? <ToolScenes item={item} /> : null}
        {tmpl === "tool" ? (
          <SpecBlock item={item} title="基本信息" body={fullBody} max={5} />
        ) : null}
        {tmpl === "dataset" ? (
          <SpecBlock item={item} title="规模与结构" body={fullBody} />
        ) : null}
        {/* v8.39：视频双通道（内部播放 / 外链），有才显示 */}
        {item.video ? <VideoBlock video={item.video} /> : null}
        {tmpl === "product" ? (
          <SpecBlock
            item={item}
            title={config.route.startsWith("/hardware/vendors/") ? "厂商信息" : "参数与配置"}
            body={fullBody}
            extraRows={[{ k: "提供方", v: normalize(item.provider) }]}
          />
        ) : null}
        {/* v8.36：二开指南的资料与代码入口（来自 facts 的 资料/代码 行） */}
        {tmpl === "generic" && config.route.startsWith("/hardware/tutorials/") ? (
          <SpecBlock item={item} title="资料与代码" body={fullBody} max={4} />
        ) : null}
        {tmpl === "person" || tmpl === "institution" ? (
          <div style={{ marginBottom: 18 }}>
            <ProviderCard
              item={item}
              role={
                tmpl === "person"
                  ? "编辑收录 · 信息来自公开资料，未经本人认证"
                  : "编辑收录 · 信息来自公开资料，未经机构确认"
              }
            />
          </div>
        ) : null}
        {tmpl === "person" ? <PersonExtras item={item} allItems={allItems} onNavigate={onNavigate} /> : null}

        {/* 作品类保留自己的封面版式（v8.14.6：原纯渐变色块被指「没图」，垫官方图库照片打底） */}
        {tmpl === "work" ? (
          <>
            <div
              className="way-work-cover"
              style={{
                backgroundImage: `url(${
                  cmsOverride?.cover_url ||
                  (item.cover && (item.cover.startsWith("/img/") || item.cover.startsWith("/api/cms-media/"))
                    ? item.cover
                    : heroImage("work"))
                })`,
              }}
            >
              <div className="way-work-cover-in">
                <div className="way-work-cover-kind">{normalize(item.type)}</div>
                <div className="way-work-cover-title">{normalize(item.title)}</div>
                <div className="way-work-cover-meta">作者：{normalize(item.provider)}</div>
              </div>
            </div>
            {!item.video ? (
              <div className="way-info-box" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
                <span style={{ fontSize: 13.5, color: "var(--w-txt-2)" }}>
                  本页当前提供作品图文设定与创作复盘，暂未上传站内成片视频；完整成片按社区放映排期观看或通过 Argi IM 联系作者获取授权观看方式。
                </span>
                <button type="button" className="way-btn way-btn-ghost" onClick={() => setContactOpen(true)}>
                  <MessageSquare size={14} />
                  联系作者咨询观看
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {isKnowledge ? kbToc : outline}
        {cmsOverride && cmsOverride.body ? (
          <div className="way-article">
            <div
              className="argi-richtext"
              dangerouslySetInnerHTML={{ __html: toRenderableHtml(cmsOverride.body, cmsOverride.body_format) }}
            />
          </div>
        ) : (
        <ArticleBody
          body={body}
          onNavigate={onNavigate}
          jump={jump}
          hideSteps={
            isKnowledge ||
            stepsRenderedElsewhere ||
            /* v8.34：课程/共学/讲师/机构撤「怎么参与」固定步骤说明
               （v8.37 复核：该条件曾在后续编辑中丢失，现恢复）
               v8.35：模型/工具等能力资源详情撤步骤与无关 FAQ——资源库页面只要介绍与官网入口
               v8.36：硬件产品/厂商撤「二开入手/购买维护」类固定步骤；硬件测评撤「怎么参与」 */
            (tmpl === "generic" && config.route.startsWith("/capabilities/")) ||
            tmpl === "tool" ||
            tmpl === "workflow" ||
            tmpl === "product" ||
            tmpl === "course" ||
            tmpl === "colearn" ||
            tmpl === "person" ||
            tmpl === "institution" ||
            isHwReview
          }
          hideFaq={
            (tmpl === "generic" && config.route.startsWith("/capabilities/")) ||
            tmpl === "tool" ||
            tmpl === "dataset" ||
            tmpl === "solution" ||
            tmpl === "product" ||
            /* v8.37：课程/训练营详情撤常见问题——免费/收费与试看信息已在内容与信息行中 */
            tmpl === "course" ||
            tmpl === "bootcamp" ||
            isHwReview
          }
        />
        )}

        <ArgiTryBanner module={config.module} title={cmsOverride?.title || normalize(item.title)} />

        {/* 模板原生区块：文章之后、行动卡之前。
            v8.37（2026-11-15 用户复核）：课程/训练营详情撤「学过的人怎么说」（合成学员引言与
            v8.34 精简口径冲突，此前 v8.12.8 的保留裁定被本次口径取代）；训练营保留编辑判断块 */}
        {tmpl === "bootcamp" ? <ReviewsBlock item={item} /> : null}
        {tmpl === "review" && !isHwReview ? <VerdictCard item={item} /> : null}
        {tmpl === "workflow" && body.steps?.length && !fullBody.secs.some((sc) => /步骤|流程/.test(sc.h)) ? (
          <WorkflowSteps steps={body.steps} />
        ) : null}
        {tmpl === "workflow" ? <WorkflowPre item={item} /> : null}
        {tmpl === "solution" ? (
          <SpecBlock item={item} title="交付与周期" body={fullBody} />
        ) : null}
        {tmpl === "work" ? <WorkMeta item={item} body={fullBody} /> : null}
        {tmpl === "contest" && body.steps?.length ? (
          <ContestTimeline item={item} steps={body.steps} />
        ) : null}
        {tmpl === "contest" ? <ContestBaseline item={item} /> : null}
        {/* 回播/试看：正文之后、行动位之前；无视频 → 整块隐藏；知识阅读页不设行动区；
            v8.34：课程不单列「回放与试看」——试看章节已在课程目录、视频点开即看 */}
        {tmpl !== "article" && tmpl !== "course" && !isKnowledge ? <ReplayBlock item={item} /> : null}

        {!isKnowledge ? (
          <div id="way-action">
            {circleApplied ? null : tmpl === "space" ? (
              /* v8.32 OPC：空间详情只保留站内私信咨询；活动统一关联活动板块，不再放预约参观与登录占位 */
              <div className="way-action-card">
                <h3>咨询这个空间</h3>
                <div className="sub">开放时间、资源与使用方式，通过站内私信向空间主理人咨询。</div>
                <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="way-btn way-btn-purple way-btn-lg" onClick={() => setContactOpen(true)}>
                    <MessageSquare size={16} />
                    站内私信
                  </button>
                  <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/community/events")}>
                    相关活动
                  </button>
                </div>
                <div className="sub" style={{ marginTop: 12 }}>
                  空间的活动信息在「活动」板块统一查看。
                </div>
              </div>
            ) : tmpl === "opportunity" ? (
              isDataDemand ? (
                <div className="way-action-card">
                  <h3>对接或提交数据需求</h3>
                  <div className="sub">
                    通过 Argi IM 站内私信与需求方核对数据字段、脱敏要求与开源/授权协议；如需发布新数据集或发起合作，可直接提交需求单。
                  </div>
                  <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button className="way-btn way-btn-purple way-btn-lg" onClick={() => setContactOpen(true)}>
                      <MessageSquare size={16} />
                      站内私信对接
                    </button>
                    <button
                      className="way-btn way-btn-ghost way-btn-lg"
                      onClick={() => onNavigate("/capabilities/datasets/publish")}
                    >
                      提交数据集 / 发布需求
                    </button>
                    <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => setReportOpen(true)}>
                      举报
                    </button>
                  </div>
                  {reportOpen ? (
                    <div className="sub" style={{ marginTop: 12 }}>
                      已记录你的举报，运营将核验该需求方的合规授权与内容后处理。
                    </div>
                  ) : null}
                </div>
              ) : (
              /* v8.32 点将台：站内 IM 联系发布方，可附简历；隐私与举报口径只说规则不编造结论 */
              <div className="way-action-card">
                <h3>联系发布方</h3>
                <div className="sub">
                  通过站内私信沟通；对方回应前最多发送 3 条，回应后正常沟通。简历只在发送时附给所选对象，不在页面公开。
                </div>
                <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="way-btn way-btn-purple way-btn-lg" onClick={() => setContactOpen(true)}>
                    <MessageSquare size={16} />
                    站内私信联系
                  </button>
                  <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => setContactOpen(true)}>
                    发送简历
                  </button>
                  <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => setReportOpen(true)}>
                    举报
                  </button>
                </div>
                {reportOpen ? (
                  <div className="sub" style={{ marginTop: 12 }}>
                    已记录你的举报，运营将核验该发布方的身份与内容后处理。
                  </div>
                ) : null}
              </div>
              )
            ) : hwIm ? (
              /* v8.36：硬件产品/厂商——咨询走站内消息（自动带上名称与链接），
                 有官网就给官网入口；不再放咨询表单 */
              <div className="way-action-card">
                <h3>{cfg.title}</h3>
                <div className="sub">{cfg.desc}</div>
                <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {hwSite ? (
                    <a className="way-btn way-btn-ghost way-btn-lg" href={hwSite} target="_blank" rel="noreferrer">
                      前往官网
                      <ArrowUpRight size={16} />
                    </a>
                  ) : null}
                  <button className="way-btn way-btn-purple way-btn-lg" onClick={() => setContactOpen(true)}>
                    <MessageSquare size={16} />
                    站内消息
                  </button>
                </div>
              </div>
            ) : (
              <ActionPanel
                cfg={cfg}
                route={item.route}
                item={item}
                isLoggedIn={isLoggedIn}
                onLogin={onLogin}
                onNavigate={onNavigate}
              />
            )}
          </div>
        ) : null}

        {/* 做引导页（L10）：只属于创作模块的任务，其他模块详情不再挂 */}
        {config.module === "creation" ? (
          <div className="way-poster-entry">
            <button
              type="button"
              className="way-btn way-btn-ghost"
              onClick={() => onNavigate(`/creation/guides?from=${encodeURIComponent(item.route)}`)}
            >
              <ImagePlus size={15} />
              做引导页
            </button>
            <span>用 AI 起草标题与封面，再进内容页发布</span>
          </div>
        ) : null}

        {/* 工具 ↔ 工具岛：两向关系，没有数据时整块不出现 */}
        {linked.length ? (
          <Related
            items={linked}
            onNavigate={onNavigate}
            title={isIsland ? "这个岛用到的工具" : "出现在这些工具岛"}
          />
        ) : null}
        {linkedBack.length ? (
          <Related items={linkedBack} onNavigate={onNavigate} title="出现在这些工具岛" />
        ) : null}

        {/* v8.35/v8.36：crossIds 跨模块关联（能力→课程教程圈子；硬件→测评/二开/课程/产品圈子） */}
        {capCross.length ? <Related items={capCross} onNavigate={onNavigate} title={crossTitle} /> : null}

        {/* v8.36：产品页的相关方案——厂家或合作方的方案文档；暂无则欢迎提供 */}
        {isHwProduct ? <HwSolutions item={item} allItems={allItems} onNavigate={onNavigate} /> : null}

        <Related items={related} onNavigate={onNavigate} title={tmpl === "circle" ? "你可能感兴趣的圈子" : undefined} />

        {/* 移动端吸底操作条：交易型模板必有；资讯类不放转化（PRD 3.17） */}
        {tmpl !== "article" && !isKnowledge ? (
          <div className="sticky-cta">
            <div className="sc-info">
              <b>{normalize(item.title)}</b>
              <span>{st.text}</span>
            </div>
            <button
              className="way-btn way-btn-purple"
              onClick={() => {
                if (cfg.link) {
                  onNavigate(cfg.link.route);
                  return;
                }
                if (hwIm) {
                  setContactOpen(true);
                  return;
                }
                /* v8.40：点将台吸底按钮同样直接打开联系面板 */
                if (tmpl === "opportunity") {
                  setContactOpen(true);
                  return;
                }
                const el = document.getElementById("way-action");
                el?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
            >
              {ctaLabel}
            </button>
          </div>
        ) : null}
      </div>

      <ContactPanel
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        who={normalize(item.provider)}
        roleLabel={hwIm ? "平台" : contactRole ?? ""}
        prefill={imPrefill || undefined}
      />
    </div>
  );
}
