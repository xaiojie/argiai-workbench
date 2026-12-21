import React from "react";
import { Check, FileText, ImagePlus, PenLine, Play, Plus, Save, Trash2 } from "lucide-react";
import { Crumb, type Nav } from "./WayBits";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { bodyOf } from "../data/detailBody";
import {
  clearKnowledgeDraft,
  hasKnowledgeDraft,
  readKnowledgeDraft,
  writeKnowledgeDraft,
  type KnowledgeDraftSec,
} from "../data/knowledgeDraft";
import { normalize } from "./wayLang";

/* =============================================================
   知识内容编辑（原型）：作者 / 运营人员在后台撰写与修改知识文章，
   支持插图、视频与章节调整；草稿保存在本机，详情页同地址生效。
   ============================================================= */

const MEDIA_CHOICES = [
  { value: "", label: "不配图 / 视频" },
  { value: "/img/daily.jpg", label: "配图：社区现场" },
  { value: "/img/work.jpg", label: "配图：创作现场" },
  { value: "/img/course.jpg", label: "配图：课程" },
  { value: "/img/colearn.jpg", label: "配图：共学" },
  { value: "/img/hardware.jpg", label: "配图：硬件" },
  { value: "/media/argi-short-film-demo.mp4", label: "视频：短片示例" },
];

export function KnowledgeStudio({
  onNavigate,
  items,
}: {
  onNavigate: Nav;
  items: V2CatalogItem[];
}) {
  const articles = items.filter((it) => it.route.startsWith("/community/knowledge/"));

  const initialRoute = (() => {
    try {
      const r = new URLSearchParams(window.location.search).get("edit") || "";
      return articles.some((a) => a.route === r) ? r : "";
    } catch {
      return "";
    }
  })();

  const [route, setRoute] = React.useState(initialRoute);
  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [lead, setLead] = React.useState("");
  const [secs, setSecs] = React.useState<KnowledgeDraftSec[]>([]);
  const [saved, setSaved] = React.useState(false);

  const loadArticle = React.useCallback(
    (r: string) => {
      setRoute(r);
      setSaved(false);
      if (!r) return;
      const item = items.find((it) => it.route === r);
      if (!item) return;
      const base = bodyOf(item, "knowledge", r);
      const d = readKnowledgeDraft(r);
      setTitle(d?.title?.trim() || normalize(item.title));
      setAuthor(d?.author?.trim() || normalize(item.provider));
      setLead(d?.lead?.trim() || base.lead);
      setSecs(
        (d?.secs?.length
          ? d.secs
          : base.secs.map((s) => ({ h: s.h, p: s.p || "", img: s.img, video: s.video, cap: s.cap }))
        ).map((s) => ({ h: s.h || "", p: s.p || "", img: s.img || "", video: s.video || "", cap: s.cap || "" })),
      );
    },
    [items],
  );

  React.useEffect(() => {
    loadArticle(initialRoute);
    /* 初次挂载只按地址栏预选一次 */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSave = Boolean(route) && title.trim().length > 0;

  const patchSec = (i: number, patch: Partial<KnowledgeDraftSec>) => {
    setSecs((cur) => cur.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  };

  const save = () => {
    if (!route || !canSave) return;
    const ok = writeKnowledgeDraft(route, {
      title: title.trim(),
      author: author.trim(),
      lead: lead.trim(),
      secs: secs
        .map((s) => ({ h: s.h.trim(), p: s.p.trim(), img: s.img || undefined, video: s.video || undefined, cap: s.cap?.trim() || undefined }))
        .filter((s) => s.h || s.p),
    });
    if (ok) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2400);
    }
  };

  return (
    <div className="way-wrap">
      <div className="way-detail ev-st">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/knowledge")}>
            ← 返回知识库
          </button>
          <span className="way-back-hint">知识库</span>
        </div>
        <Crumb
          trail={[
            { label: "阿吉社区", route: "/" },
            { label: "知识库", route: "/community/knowledge" },
            { label: "内容编辑" },
          ]}
          onNavigate={onNavigate}
        />

        <div className="ev-st-head">
          <div>
            <h1>编辑知识内容</h1>
            <p>选一篇文章，改标题、作者与正文，可按内容需要插图或视频。</p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {route ? (
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(route)}>
                查看页面
              </button>
            ) : null}
            <button
              type="button"
              className="way-btn way-btn-primary"
              disabled={!canSave}
              style={{ opacity: canSave ? 1 : 0.45 }}
              onClick={save}
            >
              <Save size={15} />
              保存草稿
            </button>
          </div>
        </div>
        {saved ? <div className="ev-st-saved">草稿已保存，详情页已按新内容显示。</div> : null}

        <section className="ev-st-sec">
          <h2>
            <FileText size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />
            选择文章
          </h2>
          <div className="kb-st-pick">
            {articles.map((a) => {
              const drafted = hasKnowledgeDraft(a.route);
              return (
                <button
                  key={a.route}
                  type="button"
                  className={`kb-st-pick-item${route === a.route ? " on" : ""}`}
                  onClick={() => loadArticle(a.route)}
                >
                  <b>{normalize(a.title)}</b>
                  <span>
                    {normalize(a.provider)}
                    {drafted ? " · 有草稿" : ""}
                  </span>
                  {route === a.route ? (
                    <span className="ev-st-choice-check">
                      <Check size={13} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        {route ? (
          <>
            <section className="ev-st-sec">
              <h2>
                <PenLine size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />
                标题与来源
              </h2>
              <div className="ev-st-grid">
                <label className="ev-field">
                  <span>
                    标题 <i>*</i>
                  </span>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="ev-field">
                  <span>作者 / 来源</span>
                  <input value={author} onChange={(e) => setAuthor(e.target.value)} />
                </label>
              </div>
              <label className="ev-field" style={{ marginTop: 12 }}>
                <span>导语</span>
                <textarea rows={2} value={lead} onChange={(e) => setLead(e.target.value)} />
              </label>
            </section>

            <section className="ev-st-sec">
              <h2>正文</h2>
              {secs.map((s, i) => (
                <div className="kb-st-sec" key={i}>
                  <div className="kb-st-sec-bar">
                    <b>第 {i + 1} 节</b>
                    {secs.length > 1 ? (
                      <button
                        type="button"
                        className="kb-st-del"
                        aria-label="删除本节"
                        onClick={() => setSecs((cur) => cur.filter((_, j) => j !== i))}
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : null}
                  </div>
                  <label className="ev-field">
                    <span>小标题</span>
                    <input value={s.h} onChange={(e) => patchSec(i, { h: e.target.value })} />
                  </label>
                  <label className="ev-field">
                    <span>正文</span>
                    <textarea rows={3} value={s.p} onChange={(e) => patchSec(i, { p: e.target.value })} />
                  </label>
                  <div className="ev-st-grid">
                    <label className="ev-field">
                      <span>
                        <ImagePlus size={13} style={{ verticalAlign: "-1.5px" }} /> 插图 / 视频
                      </span>
                      <select
                        value={s.video || s.img || ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          patchSec(i, { img: v.endsWith(".mp4") ? "" : v, video: v.endsWith(".mp4") ? v : "" });
                        }}
                      >
                        {MEDIA_CHOICES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="ev-field">
                      <span>图注 / 视频说明</span>
                      <input value={s.cap || ""} onChange={(e) => patchSec(i, { cap: e.target.value })} />
                    </label>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="way-btn way-btn-ghost"
                onClick={() => setSecs((cur) => [...cur, { h: "", p: "" }])}
              >
                <Plus size={15} />
                添加一节
              </button>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
