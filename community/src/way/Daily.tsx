import React from "react";
import { ArrowLeft, ChevronRight, Clock3 } from "lucide-react";
import type { Nav } from "./WayBits";
import { Crumb } from "./WayBits";
import {
  DAILY_PAST,
  SECTION_LABEL,
  adjacentOf,
  articleById,
  articlesOfSection,
  type DailyArticle,
  type DailySection,
} from "../data/dailyData";
import { EMPTY_CMS_SNAPSHOT, toRenderableHtml, type CmsSnapshot } from "./cmsCatalog";
import { ArgiTryBanner } from "./CmsRichBlock";
import { fetchCmsContentByRoute, type PublicCmsItem } from "./workbenchBridge";

/* ============================================================
   阿吉观察（v8.19）：单篇文章页 + 往期期次页
   - 主页改为标准列表页（与圈子同形态，见 v2PageCatalog listPage）
   - 栏目降级为标签，栏目聚合页（三级菜单）已撤
   - 文章页：面包屑 → 徽标期号 → 导语 → 正文 → 来源 → 行动位
   ============================================================ */

const fmtDate = (d: string) => {
  const [y, m, day] = d.split("-");
  return `${Number(m)} 月 ${Number(day)} 日`;
};

/** 栏目 → 徽标修饰类（对齐 v8.11 CSS 段；v8.32 四栏目） */
const BADGE_CLS: Record<DailySection, string> = {
  news: "col-tt",
  interview: "col-creator",
  events: "col-week",
  opinion: "col-edu",
};

/** v8.40：栏目配图（与首页观察卡同一口径）——文章页与往期页顶部补图，
    修「内容页没有图」的观感问题；键与 DailySection 严格一致 */
const SECTION_IMG: Record<DailySection, string> = {
  news: "/img/daily.jpg",
  interview: "/img/work.jpg",
  events: "/img/event.jpg",
  opinion: "/img/daily.jpg",
};

const entryRoute = (id: string) => `/community/daily/entry/${id}`;

/* ---------------- 文章行（目次 / 栏目聚合 / 相关推荐共用） ---------------- */
function ArticleRow({
  a,
  onNavigate,
  showDate,
}: {
  a: DailyArticle;
  onNavigate: Nav;
  showDate?: boolean;
}) {
  return (
    <button
      type="button"
      className="daily-row"
      onClick={() => onNavigate(entryRoute(a.id))}
    >
      <span className={`col-badge ${BADGE_CLS[a.section]}`}>{SECTION_LABEL[a.section]}</span>
      <span className="dr-main">
        <span className="dr-title">{a.title}</span>
        <span className="dr-lead">{a.lead}</span>
      </span>
      <span className="dr-meta">
        {showDate ? `${fmtDate(a.date)} · ` : ""}
        <Clock3 size={12} style={{ verticalAlign: "-2px", marginRight: 3 }} />
        {a.minutes} 分钟
      </span>
    </button>
  );
}

/* ---------------- 单篇文章页 ---------------- */
export function DailyEntryPage({
  id,
  onNavigate,
  cms = EMPTY_CMS_SNAPSHOT,
}: {
  id: string;
  onNavigate: Nav;
  cms?: CmsSnapshot;
}) {
  const [faved, setFaved] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [cmsOverride, setCmsOverride] = React.useState<PublicCmsItem | null>(null);
  const route = entryRoute(id);
  const cmsMeta = cms.bySourceRoute.get(route);
  const a = articleById(id);

  React.useEffect(() => {
    let alive = true;
    setCmsOverride(null);
    if (!route) return;
    fetchCmsContentByRoute(route).then((res) => {
      if (alive && res) setCmsOverride(res);
    });
    return () => {
      alive = false;
    };
  }, [route, cmsMeta?.updated_at]);

  React.useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  if (!a || cms.hiddenRoutes.has(route)) return <DailyEntryNotFound onNavigate={onNavigate} />;

  const related = articlesOfSection(a.section)
    .filter((x) => x.id !== a.id)
    .slice(0, 4);
  const { prev, next } = adjacentOf(a.id);

  const share = () => {
    try {
      void navigator.clipboard?.writeText(window.location.href);
    } catch {
      /* ignore */
    }
    setCopied(true);
  };

  return (
    <div className="way-wrap">
      <div className="way-detail daily-page">
        {/* v8.20：返回口对齐圈子内容页（WayDetail）——显眼「返回」胶囊 + 完整面包屑，
            不再只靠一行灰色小字和页底按钮 */}
        <div className="way-back-row">
          <button
            type="button"
            className="way-back"
            onClick={() => {
              const st = window.history.state as { way?: boolean } | null;
              if (st?.way) window.history.back();
              else onNavigate("/community/daily");
            }}
          >
            <ArrowLeft size={15} />
            返回
          </button>
          <span className="way-back-hint">阿吉观察</span>
        </div>
        <Crumb
          trail={[
            { label: "阿吉观察", route: "/community/daily" },
            { label: a.title },
          ]}
          onNavigate={onNavigate}
        />

        <article>
          <div className="article-info">
            <span className={`col-badge ${BADGE_CLS[a.section]}`}>{SECTION_LABEL[a.section]}</span>
            <span>第 {a.issueNo} 期 · {fmtDate(a.date)} 08:00 发布</span>
          </div>
          <h1 className="entry-title">{cmsOverride?.title || cmsMeta?.title || a.title}</h1>
          <div className="article-info">
            <span>{cmsOverride?.author || cmsMeta?.author || "阿吉编辑部"}</span>
            <span className="sep">·</span>
            <span>编辑 {a.editor}</span>
            <span className="sep">·</span>
            <span>{a.minutes} 分钟</span>
          </div>

          {/* v8.40：文章页配图——全站内容页统一有图，优先采用后台 CMS 封面 */}
          <img
            className="entry-cover"
            src={
              cmsOverride?.cover_url ||
              (cmsMeta?.cover_url && !cmsMeta.cover_url.includes("images.unsplash.com")
                ? cmsMeta.cover_url
                : SECTION_IMG[a.section])
            }
            alt=""
            loading="eager"
          />

          <p className="article-lede">{cmsOverride?.summary || cmsMeta?.summary || a.lead}</p>

          {cmsOverride?.body ? (
            <div
              className="article-body argi-richtext"
              dangerouslySetInnerHTML={{ __html: toRenderableHtml(cmsOverride.body, cmsOverride.body_format) }}
            />
          ) : (
            <div className="article-body">
              {a.paras.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {a.closing ? <p>{a.closing}</p> : null}
            </div>
          )}

          <div className="article-src">
            来源：{a.source} · 已保留署名
            {a.sourceNote ? <span className="src-note">（{a.sourceNote}）</span> : null}
          </div>

          <div className="entry-actions">
            <button type="button" className="way-btn way-btn-ghost" onClick={() => setFaved((v) => !v)}>
              {faved ? "已收藏" : "收藏"}
            </button>
            <button type="button" className="way-btn way-btn-ghost" onClick={share}>
              {copied ? "已复制链接" : "分享"}
            </button>
          </div>

          <ArgiTryBanner module="community" title={cmsOverride?.title || cmsMeta?.title || a.title} />
        </article>

        {related.length > 0 ? (
          <section className="entry-related">
            <h2>同栏目还有这些</h2>
            {related.map((r) => (
              <ArticleRow key={r.id} a={r} onNavigate={onNavigate} />
            ))}
          </section>
        ) : null}

        <div className="entry-adj">
          {prev ? (
            <button type="button" onClick={() => onNavigate(entryRoute(prev.id))}>
              <span className="lab">上一篇 · {SECTION_LABEL[prev.section]}</span>
              <span className="t">{prev.title}</span>
            </button>
          ) : (
            <span />
          )}
          {next ? (
            <button type="button" className="next" onClick={() => onNavigate(entryRoute(next.id))}>
              <span className="lab">下一篇 · {SECTION_LABEL[next.section]}</span>
              <span className="t">{next.title}</span>
            </button>
          ) : (
            <span />
          )}
        </div>

        <div className="daily-foot">
          <span>阿吉观察 · 阿吉的传媒厂牌 · 全部内容保留来源与署名</span>
          <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/daily")}>
            回阿吉观察
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** 单篇 404 态：面包屑 + 明确告知 + 回口 + 3 条推荐，禁「敬请期待」 */
function DailyEntryNotFound({ onNavigate }: { onNavigate: Nav }) {
  const recs = [
    articlesOfSection("news")[0],
    articlesOfSection("interview")[0],
    articlesOfSection("opinion")[0],
  ].filter(Boolean) as DailyArticle[];
  return (
    <div className="way-wrap">
      <div className="way-detail daily-page">
        <Crumb trail={[{ label: "阿吉观察", route: "/community/daily" }]} onNavigate={onNavigate} />
        <h1 className="entry-title">这一篇找不到了</h1>
        <p className="article-info">链接可能已过期，或者这一篇已归档。最新一期在这里。</p>
        <div className="entry-actions">
          <button type="button" className="way-btn way-btn-purple" onClick={() => onNavigate("/community/daily")}>
            回阿吉观察
          </button>
        </div>
        {recs.length > 0 ? (
          <section className="entry-related">
            <h2>可以先读这几篇</h2>
            {recs.map((r) => (
              <ArticleRow key={r.id} a={r} onNavigate={onNavigate} />
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------- 往期单期页：每期有自己的地址，不再全部跳回本期 ---------------- */
export function DailyPastIssuePage({ no, onNavigate }: { no: number; onNavigate: Nav }) {
  const idx = DAILY_PAST.findIndex((p) => p.no === no);
  const issue = idx >= 0 ? DAILY_PAST[idx] : null;

  if (!issue) {
    return (
      <div className="way-wrap">
        <div className="way-detail daily-page">
          <Crumb trail={[{ label: "阿吉观察", route: "/community/daily" }]} onNavigate={onNavigate} />
          <h1 className="entry-title">这一期没有归档</h1>
          <p className="article-info">第 {no} 期暂时查不到，回到阿吉观察看现有期次。</p>
          <div className="entry-actions">
            <button type="button" className="way-btn way-btn-purple" onClick={() => onNavigate("/community/daily")}>
              回阿吉观察
            </button>
          </div>
        </div>
      </div>
    );
  }

  const newer = idx > 0 ? DAILY_PAST[idx - 1] : null;
  const older = idx < DAILY_PAST.length - 1 ? DAILY_PAST[idx + 1] : null;

  return (
    <div className="way-wrap">
      <div className="way-detail daily-page">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/daily")}>
            <ArrowLeft size={15} /> 返回
          </button>
          <span className="way-back-hint">阿吉观察</span>
        </div>
        <Crumb trail={[{ label: "阿吉观察", route: "/community/daily" }, { label: `第 ${issue.no} 期` }]} onNavigate={onNavigate} />

        <article>
          {/* v8.40：往期页也补栏目图，保持「内容页有图」的一致口径 */}
          <img className="entry-cover" src="/img/daily.jpg" alt="" loading="eager" />
          <div className="article-info">
            <span className="col-badge col-tt">{issue.tag}</span>
            <span>第 {issue.no} 期 · {fmtDate(issue.date)}</span>
            <span className="sep">·</span>
            <span>{issue.minutes} 分钟</span>
          </div>
          <h1 className="entry-title">{issue.title}</h1>
          <p className="article-lede">{issue.summary}</p>

          <div className="article-src">
            这一期是归档期次，站内保留当时的标题与摘要，完整正文不在本页重复展示。
          </div>
        </article>

        <div className="entry-adj">
          {newer ? (
            <button type="button" onClick={() => onNavigate(`/community/daily/issue/${newer.no}`)}>
              <span className="lab">更新一期 · 第 {newer.no} 期</span>
              <span className="t">{newer.title}</span>
            </button>
          ) : (
            <span />
          )}
          {older ? (
            <button type="button" className="next" onClick={() => onNavigate(`/community/daily/issue/${older.no}`)}>
              <span className="lab">更早一期 · 第 {older.no} 期</span>
              <span className="t">{older.title}</span>
            </button>
          ) : (
            <span />
          )}
        </div>

        <div className="daily-foot">
          <span>阿吉观察 · 阿吉的传媒厂牌</span>
          <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/daily")}>
            回阿吉观察
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 往期归档（v8.32）：查看历史内容的入口，不算内容栏目 ---------------- */
export function DailyPastPage({ onNavigate }: { onNavigate: Nav }) {
  const issues = [...DAILY_PAST];
  return (
    <div className="way-wrap">
      <div className="way-detail daily-page">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/daily")}>
            <ArrowLeft size={15} /> 返回阿吉观察
          </button>
          <span className="way-back-hint">阿吉观察</span>
        </div>
        <Crumb trail={[{ label: "阿吉观察", route: "/community/daily" }, { label: "往期" }]} onNavigate={onNavigate} />
        <p className="way-brandmark">Argi · 阿吉观察</p>
        <h1 className="entry-title" style={{ fontSize: 32 }}>往期</h1>
        <p className="article-lede">历史期次按周归档，点开任意一期查看当时的标题与摘要。</p>

        <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
          {issues.map((p) => (
            <button key={p.no} type="button" className="daily-row" onClick={() => onNavigate(`/community/daily/issue/${p.no}`)}>
              <span className="col-badge col-week">第 {p.no} 期</span>
              <span className="dr-main">
                <span className="dr-title">{p.title}</span>
                <span className="dr-lead">{p.summary}</span>
              </span>
              <span className="dr-meta">
                {fmtDate(p.date)} · {p.minutes} 分钟
              </span>
            </button>
          ))}
        </div>

        <div className="daily-foot">
          <span>归档只保留近半年，更早的内容整理进知识库</span>
          <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/daily")}>
            回阿吉观察
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
