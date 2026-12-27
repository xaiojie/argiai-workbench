import React from "react";
import { ArrowLeft, Bookmark, Clock3, ExternalLink, Pin, Share2 } from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { Crumb, ItemCard, type Nav } from "./WayBits";
import { MODULE_HREF, MODULE_LABEL, MODULE_MENU } from "./wayLang";
import { readFav, toggleFav } from "./WayDetail";
import { cmsItemToCatalogItem, toRenderableHtml, type CmsSnapshot } from "./cmsCatalog";
import { ArgiTryBanner } from "./CmsRichBlock";
import { fetchCmsContentById, type PublicCmsItem } from "./workbenchBridge";
import { useUiLang } from "./i18n";

export function WayCmsArticle({
  id,
  onNavigate,
  cms,
}: {
  id: string;
  onNavigate: Nav;
  cms: CmsSnapshot;
}) {
  const { lang } = useUiLang();
  const [article, setArticle] = React.useState<PublicCmsItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [showOriginal, setShowOriginal] = React.useState(false);
  const [faved, setFaved] = React.useState(() => readFav().includes(`/article/${id}`));
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    setShowOriginal(false);
    fetchCmsContentById(id, lang).then((res) => {
      if (!alive) return;
      if (!res) {
        setNotFound(true);
        setArticle(null);
      } else {
        setArticle(res);
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [id, lang]);

  React.useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  if (loading) {
    return (
      <div className="way-wrap">
        <div className="argi-article-page" style={{ padding: "80px 0", textAlign: "center", color: "var(--w-txt-2)" }}>
          正在加载文章正文...
        </div>
      </div>
    );
  }

  if (notFound || !article) {
    return (
      <div className="way-wrap">
        <div style={{ padding: "90px 0", textAlign: "center" }}>
          <h1 style={{ fontSize: 32, fontWeight: 900, margin: "0 0 10px" }}>文章不存在或已下线</h1>
          <p style={{ color: "var(--w-txt-2)", marginBottom: 22 }}>
            该内容可能已被设为草稿、归档或移除。
          </p>
          <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate("/")}>
            返回阿吉社区首页
          </button>
        </div>
      </div>
    );
  }

  const mod = (article.module as V2Module) || "community";
  const modLabel = MODULE_LABEL[mod] || "阿吉社区";
  const modHref = MODULE_HREF[mod] || "/";
  const secEntry = (MODULE_MENU[mod] || []).find((s) => s.route === article.section_route);
  const displayTitle = showOriginal && article.orig_title ? article.orig_title : article.title;
  const displaySummary = showOriginal && article.orig_summary !== undefined ? article.orig_summary : article.summary;
  const displayBody = showOriginal && article.orig_body ? article.orig_body : article.body || "";
  const html = toRenderableHtml(displayBody, article.body_format);
  const plainLen = displayBody.replace(/<[^>]+>/g, "").trim().length;
  const readMins = Math.max(1, Math.round(plainLen / 360));
  const routeKey = `/article/${article.id}`;

  const related = cms.items
    .filter((it) => it.id !== article.id && it.module === article.module)
    .slice(0, 4)
    .map(cmsItemToCatalogItem);

  const trail: { label: string; route?: string }[] = [
    { label: modLabel, route: modHref },
  ];
  if (secEntry) trail.push({ label: secEntry.label, route: secEntry.route });
  trail.push({ label: article.title });

  return (
    <div className="way-wrap">
      <div className="argi-article-page">
        <div className="way-back-row">
          <button
            type="button"
            className="way-back"
            onClick={() => {
              const st = window.history.state as { way?: boolean } | null;
              if (st?.way) window.history.back();
              else onNavigate(secEntry?.route || modHref);
            }}
          >
            <ArrowLeft size={15} />
            返回
          </button>
          <span className="way-back-hint">{secEntry ? `${modLabel} · ${secEntry.label}` : modLabel}</span>
        </div>

        <Crumb trail={trail} onNavigate={onNavigate} />

        <article className="argi-article-card">
          <div className="argi-article-badges">
            {article.pinned ? (
              <span className="argi-cms-pin">
                <Pin size={11} /> 置顶
              </span>
            ) : null}
            <span className="argi-cms-kind">{article.kind || "文章"}</span>
            {article.status_label && article.status_label.trim() !== (article.kind || "文章").trim() ? (
              <span className="way-tag way-tag-green">{article.status_label}</span>
            ) : null}
            {article.translated_lang && article.orig_title ? (
              <button
                type="button"
                data-no-i18n="true"
                onClick={() => setShowOriginal((v) => !v)}
                style={{
                  marginLeft: "auto",
                  border: "1px solid var(--w-line, rgba(148,163,184,0.3))",
                  borderRadius: 999,
                  padding: "3px 10px",
                  fontSize: 11.5,
                  background: "var(--w-bg-soft, rgba(124,58,237,0.08))",
                  color: "var(--w-brand, #7c3aed)",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                {article.translated_lang === "ja"
                  ? showOriginal
                    ? "🌐 日本語訳を表示"
                    : "🌐 日本語に翻訳済み · 原文を表示"
                  : showOriginal
                    ? "🌐 Show English Translation"
                    : "🌐 Translated to English · Show Original"}
              </button>
            ) : null}
          </div>

          <h1 className="argi-article-title">{displayTitle}</h1>

          <div className="argi-article-meta">
            <span>作者 <b>{article.author || "阿吉社区"}</b></span>
            <span>·</span>
            <span>发布于 {(article.updated_at || article.created_at || "").slice(0, 10)}</span>
            <span>·</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Clock3 size={13} /> 约 {readMins} 分钟阅读
            </span>
            <div className="argi-article-actions">
              <button
                type="button"
                className="way-btn way-btn-ghost"
                aria-pressed={faved}
                onClick={() =>
                  setFaved(
                    toggleFav(routeKey, {
                      title: displayTitle,
                      kind: article.kind || "文章",
                      module: mod,
                    }),
                  )
                }
              >
                <Bookmark size={14} fill={faved ? "currentColor" : "none"} />
                {faved ? "已收藏" : "收藏"}
              </button>
              <button
                type="button"
                className="way-btn way-btn-ghost"
                onClick={() => {
                  try {
                    void navigator.clipboard?.writeText(window.location.href);
                  } catch {
                    /* ignore */
                  }
                  setCopied(true);
                }}
              >
                <Share2 size={14} />
                {copied ? "已复制链接" : "分享"}
              </button>
            </div>
          </div>

          {displaySummary ? <p className="argi-article-lead">{displaySummary}</p> : null}

          {article.cover_url ? (
            <div className="argi-article-cover">
              <img src={article.cover_url} alt={article.title} loading="eager" />
            </div>
          ) : null}

          {html ? (
            <div className="argi-richtext" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p style={{ color: "var(--w-txt-2)" }}>暂无正文内容。</p>
          )}

          {article.tags?.length ? (
            <div className="argi-article-tags">
              {article.tags.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => onNavigate(`/search?q=${encodeURIComponent(tg)}`)}
                >
                  #{tg}
                </button>
              ))}
            </div>
          ) : null}

          {article.link_url && article.link_url !== article.source_route ? (
            <div className="argi-article-cta">
              <a
                href={article.link_url}
                target={article.link_url.startsWith("http") ? "_blank" : undefined}
                rel={article.link_url.startsWith("http") ? "noreferrer" : undefined}
                className="way-btn way-btn-purple way-btn-lg"
                onClick={(e) => {
                  if (!article.link_url.startsWith("http") && !article.link_url.startsWith("/workbench")) {
                    e.preventDefault();
                    onNavigate(article.link_url);
                  }
                }}
              >
                <span>前往关联资源</span>
                <ExternalLink size={15} />
              </a>
            </div>
          ) : null}

          <ArgiTryBanner module={mod} title={article.title} />
        </article>

        {related.length > 0 ? (
          <section className="way-related" style={{ marginTop: 36 }}>
            <h2>同板块推荐阅读</h2>
            <div className="way-grid">
              {related.map((it, i) => (
                <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
