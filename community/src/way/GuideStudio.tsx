import React from "react";
import {
  Check,
  ChevronLeft,
  Image as ImageIcon,
  Pencil,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  SquarePen,
  Star,
  Upload,
  Wand2,
} from "lucide-react";
import type { Nav } from "./WayBits";
import {
  GUIDE_LIB_COVERS,
  GUIDE_TEMPLATES,
  GUIDE_TONES,
  aiCover,
  aiDraft,
  loadGuides,
  sourceItemOf,
  statusText,
  subscribeGuides,
  uid,
  upsertGuide,
  type GuideDoc,
  type GuideStatus,
  type GuideTemplate,
  type GuideTone,
} from "../data/guideStore";

/* ============================================================
   引导页工坊（用户端）
   内容引导页 = 内容在信息流里的门面，决定用户会不会点进来。
   - 三种平台模板：大图卡 / 钩子卡 / 热点卡
   - AI 起草：从来源内容页带入，AI 写标题、一句话、兴趣点
   - 封面：上传 / AI 生成 / 来源页带入 / 图库
   - 用户端只讲"做门面 → 提交 → 上线"，发布与推荐在运营端
   ============================================================ */

type Tab = "feed" | "mine" | "make";

function useGuides(): GuideDoc[] {
  const [docs, setDocs] = React.useState<GuideDoc[]>(() => loadGuides());
  React.useEffect(() => subscribeGuides(() => setDocs(loadGuides())), []);
  return docs;
}

/* ---------------- 引导页卡片（信息流形态，Ops 复用） ---------------- */

export function GuideCard({ doc, width }: { doc: GuideDoc; width?: number }) {
  const tone = GUIDE_TONES.find((t) => t.id === doc.tone) ?? GUIDE_TONES[0];
  const style = { ...tone.vars, ...(width ? { width } : {}) } as React.CSSProperties;
  const Chips = ({ where }: { where: "panel" | "body" }) => (
    <div className={`gc-chips ${where}`}>
      {doc.highlights.filter(Boolean).slice(0, 3).map((h) => (
        <i key={h}>{h}</i>
      ))}
    </div>
  );
  const Official = ({ light = false }: { light?: boolean }) =>
    doc.role === "ops" ? (
      <span className={`gc-official${light ? " light" : ""}`}>Argi</span>
    ) : null;

  return (
    <article
      className={`gcard tpl-${doc.template}`}
      style={style}
      data-gcard={doc.id}
      data-testid="guide-card"
    >
      {doc.template === "photo" ? (
        <>
          <div className="gc-media">
            <img src={doc.cover} alt="" loading="eager" />
            <div className="gc-shade" />
            <Official light />
            <b className="gc-title">{doc.title}</b>
          </div>
          <div className="gc-body">
            <p className="gc-hook">{doc.hook}</p>
            <Chips where="body" />
            <CardFoot doc={doc} />
          </div>
        </>
      ) : doc.template === "hook" ? (
        <>
          <div className="gc-panel">
            <Official />
            <b className="gc-title">{doc.title}</b>
            <p className="gc-hook">{doc.hook}</p>
            <Chips where="panel" />
          </div>
          <div className="gc-body">
            <CardFoot doc={doc} />
          </div>
        </>
      ) : (
        <>
          <div className="gc-panel hot">
            <span className="gc-hotbar">
              <i>热点</i>
              {doc.highlights.filter(Boolean)[0] ? <em>{doc.highlights[0]}</em> : null}
              <Official light />
            </span>
            <b className="gc-title">{doc.title}</b>
            <p className="gc-hook">{doc.hook}</p>
          </div>
          <div className="gc-body">
            <Chips where="body" />
            <CardFoot doc={doc} />
          </div>
        </>
      )}
    </article>
  );
}

function CardFoot({ doc }: { doc: GuideDoc }) {
  const from = sourceItemOf(doc.sourceRoute);
  return (
    <div className="gc-foot">
      <span className="gc-author">{doc.author}</span>
      {from?.type ? <span className="gc-type">{from.type}</span> : null}
      {doc.featured ? (
        <span className="gc-feat">
          <Star size={9} /> 推荐
        </span>
      ) : null}
    </div>
  );
}

/* ---------------- 状态徽标 ---------------- */

function StatusChip({ s }: { s: GuideStatus }) {
  const st = statusText(s);
  return <span className={`p-status ${st.tone}`}>{st.text}</span>;
}

/* ---------------- 制作器 ---------------- */

function Builder({
  initialFrom,
  onDone,
}: {
  initialFrom?: string;
  onDone: (tab: Tab) => void;
}) {
  const from = sourceItemOf(initialFrom ?? "");
  const [doc, setDoc] = React.useState<GuideDoc>(() => ({
    id: uid(),
    title: from?.title ?? "",
    hook: from ? (from.summary || "").split(/[。；\n]/)[0].slice(0, 30) : "",
    highlights: [],
    sourceRoute: initialFrom ?? "",
    cover: from?.cover ?? GUIDE_LIB_COVERS[0],
    coverKind: from ? "source" : "library",
    template: from ? "photo" : "hook",
    tone: "argi",
    author: "",
    role: "creator",
    status: "draft",
    createdAt: new Date().toISOString().slice(0, 10),
    updatedAt: "",
  }));
  const [aiUsed, setAiUsed] = React.useState(false);
  const [aiVariant, setAiVariant] = React.useState(0);
  const [saved, setSaved] = React.useState("");
  const [view, setView] = React.useState<"feed" | "share">("feed");
  const fileRef = React.useRef<HTMLInputElement>(null);

  const set = <K extends keyof GuideDoc>(k: K, v: GuideDoc[K]) =>
    setDoc((d) => ({ ...d, [k]: v }));

  const setHighlight = (i: number, v: string) =>
    setDoc((d) => {
      const hs = [...d.highlights];
      while (hs.length < 3) hs.push("");
      hs[i] = v;
      return { ...d, highlights: hs };
    });

  const runAi = (nextVariant: number) => {
    if (!doc.title.trim() && !from) {
      setSaved("先填标题或带入内容页，AI 才好起草");
      return;
    }
    const draft = aiDraft(
      { title: doc.title || from?.title || "", summary: from?.summary, type: from?.type },
      nextVariant,
    );
    setDoc((d) => ({
      ...d,
      title: draft.title,
      hook: draft.hook,
      highlights: draft.highlights,
      tone: draft.tone,
      cover: aiCover(draft.title + nextVariant, draft.tone),
      coverKind: "ai",
    }));
    setAiVariant(nextVariant);
    setAiUsed(true);
    setSaved("AI 起草了一版，改到满意为准");
  };

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      set("cover", String(reader.result));
      set("coverKind", "upload");
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const save = (status: GuideStatus) => {
    if (!doc.title.trim()) {
      setSaved("先写标题");
      return;
    }
    if (status === "pending" && !doc.author.trim()) {
      setSaved("提交前补一个署名");
      return;
    }
    upsertGuide({ ...doc, status });
    const msg = status === "draft" ? "草稿已保存" : "已提交审核";
    setSaved(msg);
    if (status === "pending") onDone("mine");
  };

  const sharePrint = () => {
    const node = document.querySelector<HTMLElement>(`[data-gcard="${doc.id}"]`);
    if (!node) return;
    const css = Array.from(document.styleSheets)
      .map((s) => {
        try {
          return Array.from(s.cssRules).map((r) => r.cssText).join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");
    const w = window.open("", "_blank", "width=520,height=820");
    if (!w) return;
    w.document.write(
      `<html><head><title>${doc.title} · 分享图</title><style>
        ${css}
        body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f3f2f7}
        .gcard{box-shadow:0 18px 50px rgba(30,20,60,.18) !important}
        @media print{ body{background:#fff} .gcard{box-shadow:none !important} }
      </style></head><body>${node.outerHTML}</body></html>`,
    );
    w.document.close();
    window.setTimeout(() => {
      w.focus();
      w.print();
    }, 700);
  };

  return (
    <div className="p-builder g-builder">
      <div className="p-form way-zone">
        <div className="way-zone-head">
          <h2><i className="dot" />引导页</h2>
          {from ? (
            <span className="sum">已带入：{from.title}</span>
          ) : (
            <span className="sum">三步：写标题 · 挑模板 · 选封面</span>
          )}
        </div>

        <div className="g-ai-row">
          <button type="button" className="way-btn way-btn-purple" onClick={() => runAi(0)}>
            <Wand2 size={14} />
            让 AI 起草
          </button>
          {aiUsed ? (
            <button type="button" className="way-btn way-btn-ghost" onClick={() => runAi(aiVariant + 1)}>
              <RefreshCw size={14} />
              换一版
            </button>
          ) : null}
        </div>

        <label className="p-field">
          <i>标题</i>
          <input
            value={doc.title}
            maxLength={20}
            onChange={(e) => set("title", e.target.value)}
            placeholder="信息流里最先被看到的一行"
          />
        </label>
        <label className="p-field">
          <i>一句话</i>
          <input
            value={doc.hook}
            maxLength={32}
            onChange={(e) => set("hook", e.target.value)}
            placeholder="说清这是什么"
          />
        </label>
        <div className="p-field">
          <i>兴趣点（最多 3 个）</i>
          <div className="g-tags">
            {[0, 1, 2].map((i) => (
              <input
                key={i}
                value={doc.highlights[i] ?? ""}
                maxLength={8}
                onChange={(e) => setHighlight(i, e.target.value)}
                placeholder={["兴趣点", "亮点", "关键词"][i]}
              />
            ))}
          </div>
        </div>

        <div className="p-field-row">
          <label className="p-field">
            <i>模板</i>
            <div className="p-opts">
              {GUIDE_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={doc.template === t.id ? "on" : ""}
                  onClick={() => set("template", t.id as GuideTemplate)}
                >
                  <b>{t.name}</b>
                  <span>{t.desc}</span>
                </button>
              ))}
            </div>
          </label>
        </div>

        <div className="p-field-row">
          <label className="p-field">
            <i>底色</i>
            <div className="p-swatches">
              {GUIDE_TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={doc.tone === t.id ? "on" : ""}
                  onClick={() => set("tone", t.id as GuideTone)}
                  style={{ background: t.vars["--g-bg"], borderColor: t.vars["--g-accent"] }}
                >
                  <i style={{ background: t.vars["--g-accent"] }} />
                  {t.name}
                </button>
              ))}
            </div>
          </label>
        </div>

        <div className="p-field">
          <i>封面</i>
          <div className="g-cover-acts">
            <button type="button" className="way-btn way-btn-ghost" onClick={() => fileRef.current?.click()}>
              <Upload size={14} />
              上传图片
            </button>
            <button
              type="button"
              className="way-btn way-btn-ghost"
              onClick={() => {
                set("cover", aiCover((doc.title || "argi") + Date.now() % 97, doc.tone));
                set("coverKind", "ai");
              }}
            >
              <Sparkles size={14} />
              AI 生成一张
            </button>
            {from?.cover ? (
              <button
                type="button"
                className={`way-btn way-btn-ghost${doc.cover === from.cover ? " g-on" : ""}`}
                onClick={() => {
                  set("cover", from.cover);
                  set("coverKind", "source");
                }}
              >
                用来源页封面
              </button>
            ) : null}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onUpload} />
          </div>
          <div className="p-covers">
            {GUIDE_LIB_COVERS.map((c) => (
              <button
                key={c}
                type="button"
                className={doc.cover === c ? "on" : ""}
                onClick={() => {
                  set("cover", c);
                  set("coverKind", "library");
                }}
              >
                <img src={c} alt="" />
                {doc.cover === c ? <Check size={13} /> : null}
              </button>
            ))}
          </div>
        </div>

        <label className="p-field g-author">
          <i>署名</i>
          <input
            value={doc.author}
            maxLength={12}
            onChange={(e) => set("author", e.target.value)}
            placeholder="显示在卡片底部"
          />
        </label>

        <div className="p-actions">
          <button type="button" className="way-btn way-btn-purple" onClick={() => save("pending")}>
            <Send size={14} />
            提交
          </button>
          <button type="button" className="way-btn way-btn-ghost" onClick={() => save("draft")}>
            <SquarePen size={14} />
            存草稿
          </button>
        </div>
        {saved ? <p className="p-saved">{saved}</p> : null}
      </div>

      <div className="p-preview-col">
        <div className="p-preview-head">
          <ImageIcon size={14} />
          <span className={view === "feed" ? "on" : ""} onClick={() => setView("feed")}>信息流里</span>
          <span className={view === "share" ? "on" : ""} onClick={() => setView("share")}>分享图</span>
        </div>
        <div className={`g-preview ${view}`}>
          {view === "feed" ? (
            <div className="g-feed-sim">
              <GuideCard doc={doc} />
              <div className="g-feed-ghost">
                <div className="ph" />
                <div className="ph" />
                <div className="ph" />
                <div className="ph" />
              </div>
            </div>
          ) : (
            <div className="g-share-sim">
              <GuideCard doc={doc} width={280} />
            </div>
          )}
        </div>
        <button type="button" className="way-btn way-btn-ghost p-print" onClick={sharePrint}>
          <Printer size={14} />
          下载分享图
        </button>
      </div>
    </div>
  );
}

/* ---------------- 我的列表 ---------------- */

function GuideRow({ doc, onNavigate, onMake }: { doc: GuideDoc; onNavigate: Nav; onMake: () => void }) {
  return (
    <div className="p-row">
      <div className="p-row-poster g-thumb">
        <GuideCard doc={doc} width={150} />
      </div>
      <div className="p-row-info">
        <div className="p-row-title">
          <b>{doc.title}</b>
          <StatusChip s={doc.status} />
        </div>
        <span className="p-row-meta">
          {GUIDE_TEMPLATES.find((t) => t.id === doc.template)?.name} · {doc.updatedAt || doc.createdAt}
        </span>
        {doc.status === "rejected" && doc.reviewNote ? (
          <p className="p-note"><b>原因：</b>{doc.reviewNote}</p>
        ) : null}
        <div className="p-row-acts">
          {doc.sourceRoute ? (
            <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(doc.sourceRoute)}>
              看来源内容
            </button>
          ) : null}
          {doc.status === "draft" || doc.status === "rejected" ? (
            <button
              type="button"
              className="way-btn way-btn-ghost"
              onClick={() => {
                if (!doc.author.trim()) {
                  window.alert("补个署名就能提交了。");
                  return;
                }
                upsertGuide({ ...doc, status: "pending", reviewNote: undefined });
              }}
            >
              <Pencil size={13} />
              重新提交
            </button>
          ) : null}
          <button type="button" className="way-btn way-btn-ghost" onClick={onMake}>
            再做一张
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 主页面 ---------------- */

export function GuideStudio({
  onNavigate,
  initialFrom,
}: {
  onNavigate: Nav;
  initialFrom?: string;
}) {
  const docs = useGuides();
  const [tab, setTab] = React.useState<Tab>(initialFrom ? "make" : "feed");

  const live = docs
    .filter((d) => d.status === "live")
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  const mine = docs.filter((d) => d.status !== "live");

  return (
    <div className="way-wrap poster-studio guide-studio">
      <section className="p-head">
        <button type="button" className="p-back" onClick={() => onNavigate("/creation")}>
          <ChevronLeft size={15} /> 内容创作
        </button>
        <span className="ops-eyebrow">
          <Sparkles size={12} /> 引导页工坊
        </span>
        <h1>让人想点开的样子</h1>
        <p>选个模板，AI 帮你起草，改到满意再提交。上线后就长在信息流里。</p>
      </section>

      <div className="p-tabs">
        {(
          [
            ["feed", `信息流（${live.length}）`],
            ["mine", `我的审核（${mine.length}）`],
            ["make", "做一张"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "feed" ? (
        <div className="g-feed">
          {live.map((d) => {
            const node = (
              <div
                key={d.id}
                className="g-cell"
                onClick={() => (d.sourceRoute ? onNavigate(d.sourceRoute) : undefined)}
              >
                <GuideCard doc={d} />
              </div>
            );
            return node;
          })}
        </div>
      ) : null}

      {tab === "mine" ? (
        mine.length ? (
          <div className="p-mine">
            {mine.map((d) => (
              <GuideRow key={d.id} doc={d} onNavigate={onNavigate} onMake={() => setTab("make")} />
            ))}
          </div>
        ) : (
          <p className="p-empty">还没有提交过引导页。在内容页点「做引导页」，做完提交后会出现在这里。</p>
        )
      ) : null}

      {tab === "make" ? <Builder initialFrom={initialFrom} onDone={setTab} /> : null}
    </div>
  );
}
