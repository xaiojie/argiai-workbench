import React from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Bot, ExternalLink, Pin, Search, Sparkles, Users, X } from "lucide-react";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { CoverCard, ItemCard, type Nav } from "./WayBits";
import { normalize, statusOf } from "./wayLang";
import { providerLabel } from "../data/dataNature";
import { imgByKey, imageOf, tintOf } from "./wayImages";
import { fetchPublicCmsContents, type PublicCmsItem } from "./workbenchBridge";
import {
  SECTION_LABEL,
  articlesOfSection,
  issueArticles,
  type DailyArticle,
} from "../data/dailyData";

/**
 * 社区首页：不再有独立营销首页，/ 即阿吉社区（唯一主页，v8.18 起 /community 也指向这里）。
 * v8.18：知识库 / 共创 / OPC 空间升级为与圈子同级的内容区，
 * 「社区里还有这些板块」入口条随之删除（其余一级模块在顶部导航）。
 */

type ByType = (re: RegExp) => V2CatalogItem[];

function Zone({
  title,
  sum,
  moreRoute,
  moreLabel,
  onNavigate,
  children,
}: {
  title: string;
  sum?: string;
  moreRoute?: string;
  moreLabel?: string;
  onNavigate: Nav;
  children: React.ReactNode;
}) {
  return (
    <section className="way-zone">
      <div className="way-zone-head">
        <h2>
          <i className="dot" />
          {title}
        </h2>
        {sum ? <span className="sum">{sum}</span> : null}
        {moreRoute ? (
          <a
            className="more"
            href={moreRoute}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(moreRoute);
            }}
          >
            {moreLabel ?? "查看全部"}
            <ArrowRight size={13} />
          </a>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/* ---------------- 阿吉观察单篇卡 ---------------- */
/** v8.32 四栏目（AI资讯/人物访谈/活动现场/行业观点）→ 徽标色对。
    ⚠️ 键必须与 dailyData 的 DailySection 一致——v8.32 换栏目时此处没同步，
    导致首页观察卡配图 src=undefined（空白）且头条卡丢失（v8.40 修复的回归）。 */
const BADGE_CLS: Record<DailyArticle["section"], string> = {
  news: "col-tt",
  interview: "col-creator",
  events: "col-week",
  opinion: "col-edu",
};

/** 卡片摘要口径 ≤60 字（PRD summary 口径；数据层 lead 保持 ≤80 不动） */
const clamp60 = (s: string) => (s.length > 60 ? `${s.slice(0, 60)}…` : s);

/** 栏目配图：news=观察/资讯，interview=人物/作品，events=活动现场，opinion=观点/资讯 */
const SECTION_IMG: Record<DailyArticle["section"], string> = {
  news: "/img/daily.jpg",
  interview: "/img/work.jpg",
  events: "/img/event.jpg",
  opinion: "/img/daily.jpg",
};

function DailyCard({
  a,
  onNavigate,
  lead,
}: {
  a: DailyArticle;
  onNavigate: Nav;
  lead?: boolean;
}) {
  return (
    <article className={`daily-card s-${a.section}${lead ? " lead" : ""}`}>
      {lead ? (
        <img className="dc-cover" src={SECTION_IMG[a.section]} alt="" loading="eager" />
      ) : null}
      <div className="dc-body">
        {!lead ? (
          <img className="dc-thumb" src={SECTION_IMG[a.section]} alt="" />
        ) : null}
        <div className="dc-txt">
          <span className={`col-badge ${BADGE_CLS[a.section]}`}>{SECTION_LABEL[a.section]}</span>
          <h3>
            <a
              className="dc-link"
              href={`/community/daily/entry/${a.id}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/community/daily/entry/${a.id}`);
              }}
            >
              {a.title}
            </a>
          </h3>
          <span className="dc-lead">{clamp60(a.lead)}</span>
          <span className="dc-min">{a.minutes} 分钟</span>
        </div>
      </div>
    </article>
  );
}

/* ---------------- 圈子卡 ---------------- */
function circleJoin(it: V2CatalogItem): { cls: string; text: string } | null {
  // 状态词 → 标签映射；数据里不存在的状态不渲染标签（缺数据整块消失）
  if (/开放/.test(it.statusLabel)) return { cls: "join-open", text: "开放加入" };
  if (/审核/.test(it.statusLabel)) return { cls: "join-review", text: "需主理人审核" };
  if (/满员/.test(it.statusLabel)) return { cls: "join-full", text: "已满员" };
  if (/浏览/.test(it.statusLabel)) return { cls: "join-full", text: "可浏览" };
  return null;
}

function circleMembers(it: V2CatalogItem): { num: string; unit: string } | null {
  const facts = it.facts ?? [];
  // 优先「重点：」行；老数据没有重点行时回退到任意含成员数的 fact
  const line =
    facts.find((f) => /^重点[:：]/.test(f)) ??
    facts.find((f) => /\d+\s*(名成员|所高校|人)/.test(f));
  if (!line) return null;
  const seg = line.replace(/^重点[:：]\s*/, "").split("|")[0] || "";
  const m = seg.match(/(\d+)\s*(名成员|所高校|人)/);
  return m ? { num: m[1], unit: m[2] } : null;
}

function CircleCard({ it, onNavigate }: { it: V2CatalogItem; onNavigate: Nav }) {
  const join = circleJoin(it);
  const members = circleMembers(it);
  return (
    <a
      className="way-card way-card-media circle-card"
      href={it.route}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(it.route);
      }}
    >
      <div className={`way-card-img tint-${tintOf(it)}`}>
        <img src={imageOf(it)} alt="" />
        <span className="kind">{normalize(it.type)}</span>
      </div>
      <div className="way-card-body">
        <div className="way-card-top">
          <h3>{normalize(it.title)}</h3>
        </div>
        <div className="circle-meta">
          {join ? <span className={`join-tag ${join.cls}`}>{join.text}</span> : null}
          {members ? (
            <span className="circle-stat">
              <b className="cm-num">{members.num}</b> {members.unit} · 主理人 {providerLabel(normalize(it.provider), it)}
            </span>
          ) : (
            <span className="circle-stat">主理人 {providerLabel(normalize(it.provider), it)}</span>
          )}
        </div>
        <p>{normalize(it.summary)}</p>
        <div className="way-card-foot">
          <span className="way-arrow">
            <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </a>
  );
}

/* ---------------- 点将台卡：重点三键 ---------------- */
type OppKey = { k: string; v: string; budget?: boolean; remote?: boolean };

function oppKeysOf(it: V2CatalogItem): OppKey[] {
  const line = (it.facts ?? []).find((f) => /^重点[:：]/.test(f));
  if (!line) return [];
  const segs = line.replace(/^重点[:：]\s*/, "").split("|");
  let period: string | undefined;
  let budget: string | undefined;
  let place: string | undefined;
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i].trim();
    if (!place && /(线下|线上|远程|深圳|杭州|北京|上海|广州|全国)/.test(s)) place = s;
    else if (!budget && /(结算|预算|元\/|按篇|千|万)/.test(s)) budget = s;
    else if (!period && /(个月|学期|天\/周|篇\/周|周更|周$|起$)/.test(s)) period = s;
  }
  const out: OppKey[] = [];
  if (period) out.push({ k: "周期", v: period });
  if (budget) out.push({ k: "预算", v: budget, budget: true });
  if (place) out.push({ k: "地点", v: place, remote: /远程/.test(place) });
  return out;
}

function OppKeySeg({ key_: OppKey_, withSep }: { key_: OppKey; withSep?: boolean }) {
  return (
    <span className={`seg${OppKey_.remote ? " opp-key-remote" : ""}`}>
      {withSep ? <span className="opp-sep">·</span> : null}
      <span className="k">{OppKey_.k}</span>
      <span className={`v${OppKey_.budget ? " budget" : ""}`}>{OppKey_.v}</span>
    </span>
  );
}

function OppCard({ it, onNavigate }: { it: V2CatalogItem; onNavigate: Nav }) {
  const keys = oppKeysOf(it);
  const remoteKey = keys.find((k) => k.remote);
  const mainKeys = keys.filter((k) => !k.remote);
  const st = statusOf(it);
  // 需求方名 + 回复时限移到卡 foot 状态行（摘要压缩时硬条件保留在摘要内）
  const deadline =
    (it.facts ?? []).map((f) => f.match(/(\d+\s*个工作日内回复)/)?.[1]).find(Boolean) ?? "";
  return (
    <a
      className="way-card way-card-media opp-card"
      href={it.route}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(it.route);
      }}
    >
      <div className={`way-card-img tint-${tintOf(it)}`}>
        <img src={imageOf(it)} alt="" />
        <span className="kind">{normalize(it.type)}</span>
      </div>
      <div className="way-card-body">
        <div className="way-card-top">
          <h3>{normalize(it.title)}</h3>
        </div>
        {keys.length > 0 ? (
          <div className="opp-keys">
            {mainKeys.map((key, i) => (
              <OppKeySeg key={key.k} key_={key} withSep={i > 0} />
            ))}
            {remoteKey ? <OppKeySeg key_={remoteKey} withSep={mainKeys.length > 0} /> : null}
          </div>
        ) : null}
        <p className="opp-sum">{normalize(it.summary)}</p>
        <div className="way-card-foot">
          <span
            className={`way-tag${st.tone === "gray" ? " way-tag-gray" : st.tone === "green" ? " way-tag-green" : st.tone === "amber" ? " way-tag-amber" : ""}`}
          >
            {st.text}
          </span>
          {remoteKey ? (
            <span className="opp-foot-remote">
              <span className="k">{remoteKey.k}</span>
              <span className="v">{remoteKey.v}</span>
            </span>
          ) : null}
          <span className="opp-foot-meta">
            {providerLabel(normalize(it.provider), it)}
            {deadline ? ` · ${deadline}` : ""}
          </span>
          <span className="way-arrow">
            <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </a>
  );
}

/* ---------------- 第 4 格入口卡 ----------------
   v8.14.5 已撤：圈子/点将台数据充足后铺满 4 张内容卡，
   SlotCard（+ 号占位卡）随之删除；发布入口只留在列表页。 */

export function WayHome({
  onNavigate,
  community,
}: {
  onNavigate: Nav;
  community: V2CatalogItem[];
}) {
  const [q, setQ] = React.useState("");
  const [cmsItems, setCmsItems] = React.useState<PublicCmsItem[]>([]);
  const [activeCms, setActiveCms] = React.useState<PublicCmsItem | null>(null);
  const byType: ByType = (re) => community.filter((i) => re.test(i.type));

  React.useEffect(() => {
    fetchPublicCmsContents(8).then(setCmsItems);
  }, []);

  React.useEffect(() => {
    if (!activeCms) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveCms(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCms]);

  // 阿吉观察：本期头条 1 篇 + 其他栏目 2 篇
  // 头条=AI资讯（news）栏目首篇；v8.40 前误用已废弃的 "headline" 栏目导致头条丢失
  const todayArticles = issueArticles(218);
  const headlineArticle = articlesOfSection("news")[0];
  const otherArticles = todayArticles
    .filter((a) => a.section !== "headline")
    .slice(0, 2);
  const dailyCards: DailyArticle[] = headlineArticle
    ? [headlineArticle, ...otherArticles]
    : otherArticles;

  /* 活动：未结束的排前面——已结束的放在后面，首页不再拿过期活动当主打 */
  const allEvents = byType(/活动/);
  const events = [
    ...allEvents.filter((it) => statusOf(it).text !== "已结束"),
    ...allEvents.filter((it) => statusOf(it).text === "已结束"),
  ].slice(0, 4);

  // 圈子：只取圈子本体（排除 posts/highlights 深层内容），铺满 4 张
  const circles = community
    .filter(
      (i) =>
        i.route?.startsWith("/community/circles") &&
        /^\/community\/circles\/[^/]+$/.test(i.route) &&
        !/申请创建/.test(i.title),
    )
    .slice(0, 4);

  // 点将台：招募中优先，铺满 4 张（发布入口在列表页，不在首页占位）
  const opps = community.filter(
    (i) => i.route?.startsWith("/community/opportunities") && !/发布机会/.test(i.title),
  );
  const oppCards = [
    ...opps.filter((i) => /招募中/.test(i.statusLabel)),
    ...opps.filter((i) => !/招募中/.test(i.statusLabel)),
  ].slice(0, 4);

  /* v8.18：知识库 / 共创 / OPC 与前面的板块同级展示（只取板块本体，排除深层内容与表单页） */
  const zoneOf = (prefix: string, re?: RegExp) =>
    community
      .filter(
        (i) =>
          i.route?.startsWith(prefix) &&
          new RegExp(`^${prefix}/[^/]+$`).test(i.route) &&
          (re ? !re.test(i.title) : true),
      )
      .slice(0, 4);
  const knowledgeCards = zoneOf("/community/knowledge");
  const coCreationCards = zoneOf("/community/co-creation");
  const opcCards = zoneOf("/community/opc");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const key = q.trim();
    if (!key) return;
    onNavigate(`/search?q=${encodeURIComponent(key)}`);
  };

  return (
    <div className="way-wrap">
      {/* 问候区：高质感门户 Hero，唯一搜索框 + 快捷热词 + 工作台直达 */}
      <section className="way-home-hero-compact argi-hero-panel">
        <div className="way-hero-grid">
          <div className="way-hero-txt">
            <p className="way-brandmark">ARGI · 开源 AI 社区与智能工作台</p>
            <h1>阿吉社区</h1>
            <p className="lead">让热爱找到方向 — 发现前沿课程、AI 工具、开源硬件，并一键唤起你的专属智能工作台。</p>
            <form className="way-search" onSubmit={submit}>
              <span className="ico">
                <Search size={17} />
              </span>
              <input
                id="way-global-search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜课程、工具、活动、硬件或圈子"
                aria-label="搜索"
              />
              <button className="go" type="submit">
                搜索
              </button>
            </form>
            <div className="argi-hero-foot">
              <div className="argi-hot-tags">
                <span>热门：</span>
                {["DeepSeek", "Agent", "MCP", "AI 硬件", "共学"].map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => onNavigate(`/search?q=${encodeURIComponent(kw)}`)}
                  >
                    {kw}
                  </button>
                ))}
              </div>
              <a href="/workbench/" className="argi-hero-wb-link">
                <Sparkles size={14} />
                <span>进入 AI 工作台</span>
                <ArrowRight size={13} />
              </a>
            </div>
          </div>
          <div className="way-hero-pic">
            <img src={imgByKey("colearn")} alt="社区成员在一起学习" />
            <span className="cap">本周共学 · 第一个 AI Agent 共学组</span>
          </div>
        </div>
      </section>

      {/* 动态 CMS 内容区（由 /admin 后台实时发布，有已发布内容时自动展示） */}
      {cmsItems.length > 0 ? (
        <Zone title="社区最新动态" sum="官方实时发布 · 公告、活动与精选内容" onNavigate={onNavigate}>
          <div className="argi-cms-grid">
            {cmsItems.map((it) => (
              <article
                key={it.id}
                className="argi-cms-card"
                onClick={() => {
                  if (it.link_url && !it.body) {
                    if (it.link_url.startsWith("/workbench") || it.link_url.startsWith("/admin") || it.link_url.startsWith("http")) {
                      window.open(it.link_url, it.link_url.startsWith("http") ? "_blank" : "_self");
                    } else {
                      onNavigate(it.link_url);
                    }
                    return;
                  }
                  setActiveCms(it);
                }}
              >
                {it.cover_url ? (
                  <div className="argi-cms-cover">
                    <img src={it.cover_url} alt={it.title} />
                  </div>
                ) : null}
                <div className="argi-cms-body">
                  <div className="argi-cms-badges">
                    {it.pinned ? (
                      <span className="argi-cms-pin">
                        <Pin size={11} /> 置顶
                      </span>
                    ) : null}
                    <span className="argi-cms-kind">{it.kind || "动态"}</span>
                    <span className="argi-cms-date">{(it.created_at || "").slice(0, 10)}</span>
                  </div>
                  <h3>{it.title}</h3>
                  {it.summary ? <p>{it.summary}</p> : null}
                  {it.tags?.length ? (
                    <div className="argi-cms-tags">
                      {it.tags.slice(0, 3).map((tg) => (
                        <span key={tg}>#{tg}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </Zone>
      ) : null}

      {/* 阿吉观察 */}
      <Zone
        title="阿吉观察"
        sum="观察AI，启发未来"
        moreRoute="/community/daily"
        onNavigate={onNavigate}
      >
        <div className="daily-grid">
          {dailyCards.map((a, i) => (
            <DailyCard key={a.id} a={a} onNavigate={onNavigate} lead={i === 0} />
          ))}
        </div>
      </Zone>

      {/* 活动（暂称「活动」，不用「本周活动」） */}
      <Zone
        title="活动"
        sum="每一次聚在一起，都可能是一次新的开始"
        moreRoute="/community/events"
        onNavigate={onNavigate}
      >
        <div className="way-grid">
          {events.map((it, i) => (
            <CoverCard key={it.id} item={it} onNavigate={onNavigate} toneIndex={i} />
          ))}
        </div>
      </Zone>

      {/* 圈子 */}
      <Zone title="圈子" sum="因为共同的兴趣相遇，在持续交流中共同成长。" moreRoute="/community/circles" onNavigate={onNavigate}>
        <div className="way-grid">
          {circles.map((it) => (
            <CircleCard key={it.id} it={it} onNavigate={onNavigate} />
          ))}
        </div>
      </Zone>

      {/* 点将台 */}
      <Zone title="点将台" sum="预算和周期写在第一行，投递用站内档案" moreRoute="/community/opportunities" onNavigate={onNavigate}>
        <div className="way-grid">
          {oppCards.map((it) => (
            <OppCard key={it.id} it={it} onNavigate={onNavigate} />
          ))}
        </div>
      </Zone>

      {/* 知识库（v8.18：升级为与圈子同级的内容区） */}
      <Zone title="知识库" sum="社区里被反复引用的经验与结论" moreRoute="/community/knowledge" onNavigate={onNavigate}>
        <div className="way-grid">
          {knowledgeCards.map((it, i) => (
            <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
          ))}
        </div>
      </Zone>

      {/* 共创 */}
      <Zone title="共创" sum="教材、剧本、案例手册，认领一块就能开始" moreRoute="/community/co-creation" onNavigate={onNavigate}>
        <div className="way-grid">
          {coCreationCards.map((it, i) => (
            <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
          ))}
        </div>
      </Zone>

      {/* OPC 空间 */}
      <Zone title="OPC 空间" sum="线下工位与线上房间，按真实档期开放" moreRoute="/community/opc" onNavigate={onNavigate}>
        <div className="way-grid">
          {opcCards.map((it, i) => (
            <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
          ))}
        </div>
      </Zone>

      {/* v8.18：「社区里还有这些板块」入口条已删——
         社区板块全部成为上方内容区，其余一级模块在顶部导航，长页面不再放第二遍 */}

      {/* 助理提示条 */}
      <section className="way-assist-strip">
        <Bot size={17} />
        <span>
          拿不准选哪个？右下角问 <b>Argi 助理</b>：比参数、筛内容、整理资料都行。
        </span>
        <Users size={15} style={{ opacity: 0.5 }} />
      </section>

      {/* 动态 CMS 详情阅读弹窗（通过 Portal 挂载到 body，避免父级 transform/animation 影响 fixed 居中） */}
      {activeCms && typeof document !== "undefined"
        ? createPortal(
            <div className="argi-modal-backdrop" onClick={() => setActiveCms(null)} role="dialog" aria-modal="true">
              <div className="argi-modal-card argi-cms-modal" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="argi-modal-close" onClick={() => setActiveCms(null)} aria-label="关闭">
                  <X size={16} />
                </button>
                <div className="argi-cms-badges argi-cms-modal-badges" style={{ marginBottom: 10 }}>
                  {activeCms.pinned ? (
                    <span className="argi-cms-pin">
                      <Pin size={11} /> 置顶
                    </span>
                  ) : null}
                  <span className="argi-cms-kind">{activeCms.kind}</span>
                  <span className="argi-cms-date">{activeCms.author} · {(activeCms.created_at || "").slice(0, 10)}</span>
                </div>
                <h3 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 800, color: "var(--w-txt, #111827)", paddingRight: 16 }}>
                  {activeCms.title}
                </h3>
                {activeCms.summary ? (
                  <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--w-txt-2, #4b5563)", lineHeight: 1.65 }}>
                    {activeCms.summary}
                  </p>
                ) : null}
                {activeCms.cover_url ? (
                  <img
                    src={activeCms.cover_url}
                    alt={activeCms.title}
                    style={{ width: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 14, marginBottom: 14 }}
                  />
                ) : null}
                <div className="argi-cms-article">{activeCms.body || "暂无更多正文内容。"}</div>
                {activeCms.link_url ? (
                  <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
                    <a
                      href={activeCms.link_url}
                      target={activeCms.link_url.startsWith("http") ? "_blank" : undefined}
                      rel={activeCms.link_url.startsWith("http") ? "noreferrer" : undefined}
                      className="argi-btn-primary"
                    >
                      <span>前往查看</span>
                      <ExternalLink size={14} />
                    </a>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export { normalize };
