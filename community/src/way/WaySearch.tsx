import React from "react";
import { PackSamples, usePackSamples } from "./PackSamples";
import { Search } from "lucide-react";
import {
  V2_PAGE_CONFIGS,
  type V2CatalogItem,
  type V2Module,
} from "../data/v2PageCatalog";
import { ItemCard, type Nav } from "./WayBits";
import { MODULE_LABEL, normalize } from "./wayLang";
import { SECTION_LABEL, articlesOfSection } from "../data/dailyData";
import { cmsItemToCatalogItem, EMPTY_CMS_SNAPSHOT, overlayStaticItem, type CmsSnapshot } from "./cmsCatalog";

/**
 * 全站搜索结果页（v8.18，修复审计 G01）：
 * 顶栏搜索此前把所有查询送到课程列表，站内明明有的硬件/工具/作品查不到。
 * 这里对全部模块条目 + 阿吉观察文章做跨栏目检索，按模块分组展示。
 */

type Bucket = { module: V2Module; items: V2CatalogItem[] };

const allItems = (): V2CatalogItem[] => {
  const seen = new Set<string>();
  const out: V2CatalogItem[] = [];
  for (const page of V2_PAGE_CONFIGS) {
    const items = [...(page.items ?? []), ...(page.item ? [page.item] : [])];
    for (const s of page.sections ?? []) items.push(...(s.items ?? []));
    for (const it of items) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      out.push(it);
    }
  }
  return out;
};

const matches = (it: V2CatalogItem, key: string) => {
  const hay = [
    it.title,
    it.summary,
    it.provider,
    it.type,
    ...(it.tags ?? []),
    ...(it.facts ?? []),
  ]
    .map((x) => normalize(String(x ?? "")).toLowerCase())
    .join(" ");
  return hay.includes(key);
};

export function WaySearchPage({
  onNavigate,
  cms = EMPTY_CMS_SNAPSHOT,
}: {
  onNavigate: Nav;
  cms?: CmsSnapshot;
}) {
  const params = new URLSearchParams(window.location.search);
  const rawQ = params.get("q") ?? "";
  const rawMod = (params.get("module") ?? "").trim() as V2Module | "";
  const validMods: V2Module[] = ["community", "learning", "capabilities", "hardware", "creation"];
  const activeMod: V2Module | "" = validMods.includes(rawMod as V2Module) ? (rawMod as V2Module) : "";

  const [q, setQ] = React.useState(rawQ);
  React.useEffect(() => {
    setQ(rawQ);
  }, [rawQ]);

  const key = normalize(rawQ.trim()).toLowerCase();
  const showPacks = !activeMod || activeMod === "capabilities";
  const packs = usePackSamples(Boolean(key) && showPacks, rawQ);

  const allBuckets = React.useMemo<Bucket[]>(() => {
    if (!key) return [];
    const mergedBase = allItems()
      .map((it) => overlayStaticItem(it, cms))
      .filter((x): x is V2CatalogItem => Boolean(x));
    const customList = cms.customItems.map(cmsItemToCatalogItem);
    const pool = [...customList, ...mergedBase].filter((it) => matches(it, key));
    const order: V2Module[] = ["community", "learning", "capabilities", "creation", "hardware"];
    return order
      .map((m) => ({ module: m, items: pool.filter((it) => moduleOfItem(it) === m) }))
      .filter((b) => b.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cms]);

  const results = activeMod ? allBuckets.filter((b) => b.module === activeMod) : allBuckets;

  /* 条目 → 模块的可靠判定：优先数据归属，其次路由前缀 */
  function moduleOfItem(it: V2CatalogItem): V2Module {
    const r = it.route ?? "";
    if (r.startsWith("/learning")) return "learning";
    if (r.startsWith("/capabilities")) return "capabilities";
    if (r.startsWith("/creation")) return "creation";
    if (r.startsWith("/hardware")) return "hardware";
    if (r.startsWith("/article/")) {
      const m = cms.byId.get(it.id)?.module as V2Module | undefined;
      if (m) return m;
    }
    return "community";
  }

  /* 阿吉观察文章（不在 catalog 池里）单独检索 */
  const dailyHits =
    key && (!activeMod || activeMod === "community")
      ? (["headline", "learning", "creation", "community"] as const).flatMap((s) =>
          articlesOfSection(s).filter(
            (a) =>
              normalize(a.title).toLowerCase().includes(key) ||
              normalize(a.lead).toLowerCase().includes(key),
          ),
        )
      : [];

  const packCount = showPacks ? packs.items.length : 0;
  const total = results.reduce((n, b) => n + b.items.length, 0) + dailyHits.length + packCount;
  const allTotal = allBuckets.reduce((n, b) => n + b.items.length, 0) + packCount;

  const goSearch = (nextQ: string, nextMod: V2Module | "" = activeMod) => {
    const k = nextQ.trim();
    if (!k) return;
    const qs = new URLSearchParams({ q: k });
    if (nextMod) qs.set("module", nextMod);
    onNavigate(`/search?${qs.toString()}`);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    goSearch(q, activeMod);
  };

  return (
    <div className="way-wrap">
      <div className="way-hero" style={{ paddingBottom: 8 }}>
        <h1 style={{ fontSize: 34 }}>站内搜索</h1>
        <form className="way-search" onSubmit={submit}>
          <span className="ico">
            <Search size={17} />
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜行业包、课程、工具、作品或文章"
            aria-label="站内搜索"
            autoFocus
          />
          <button className="go" type="submit">
            搜索
          </button>
        </form>
        {key ? (
          <div className="way-subnav" style={{ marginTop: 14 }}>
            <div className="way-subnav-in">
              <button
                type="button"
                className={`way-chip${!activeMod ? " on" : ""}`}
                onClick={() => goSearch(rawQ, "")}
              >
                全部板块
              </button>
              {validMods.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`way-chip${activeMod === m ? " on" : ""}`}
                  onClick={() => goSearch(rawQ, m)}
                >
                  {MODULE_LABEL[m]}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {key ? (
        <p style={{ color: "var(--w-txt-2)", margin: "6px 0 18px" }}>
          {activeMod ? `在「${MODULE_LABEL[activeMod]}」检索「${rawQ}」：` : `「${rawQ}」`}
          {!showPacks || packs.phase === "ready" ? `共找到 ${total} 条结果` : `其他内容 ${total} 条`}
          {activeMod && allTotal > total ? (
            <>
              {" · "}
              <button
                type="button"
                onClick={() => goSearch(rawQ, "")}
                style={{ background: "none", border: "none", padding: 0, color: "var(--w-purple)", fontWeight: 600, cursor: "pointer" }}
              >
                查看全站更多结果 →
              </button>
            </>
          ) : null}
          {total === 0 && (!showPacks || packs.phase === "ready") ? "——换个更短的关键词试试，或切换到「全部板块」。" : ""}
        </p>
      ) : (
        <p style={{ color: "var(--w-txt-2)", margin: "6px 0 18px" }}>
          输入关键词，跨全部板块检索行业包、课程、工具、作品、硬件与社区内容。
        </p>
      )}

      {key && showPacks && <PackSamples catalog={packs} />}

      {dailyHits.length > 0 ? (
        <section className="way-zone">
          <div className="way-zone-head">
            <h2>
              <i className="dot" />
              阿吉观察
            </h2>
            <span className="sum">{dailyHits.length} 篇文章</span>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {dailyHits.slice(0, 6).map((a) => (
              <button
                key={a.id}
                type="button"
                className="daily-row"
                onClick={() => onNavigate(`/community/daily/entry/${a.id}`)}
              >
                <span className="col-badge col-tt">{SECTION_LABEL[a.section]}</span>
                <span className="dr-main">
                  <span className="dr-title">{a.title}</span>
                  <span className="dr-lead">{a.lead}</span>
                </span>
                <span className="dr-meta">{a.minutes} 分钟</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {results.map((b) => (
        <section className="way-zone" key={b.module}>
          <div className="way-zone-head">
            <h2>
              <i className="dot" />
              {MODULE_LABEL[b.module]}
            </h2>
            <span className="sum">{b.items.length} 条</span>
          </div>
          <div className="way-grid">
            {b.items.slice(0, 8).map((it, i) => (
              <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
