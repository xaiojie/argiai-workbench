import React from "react";

type PublicPack = { slug: string; name: string; description: string };
type Catalog = { phase: "loading" | "ready" | "error"; items: PublicPack[] };
const loading: Catalog = { phase: "loading", items: [] };

function searchable(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

function matches(pack: PublicPack, query: string) {
  const aliases = pack.slug === "ai-hardware"
    ? "跨境电商行业包 AI 硬件电商 AI 硬件出海 零售电商 Demo 商品 订单 毛利 销量预警 短视频分镜脚本 经营报告"
    : pack.slug === "engineering" ? "工程管理 施工工单 材料采购 催料 质量验收 项目 合同 图纸 Demo" : "";
  const text = searchable([pack.slug, pack.name, pack.description, "行业包", aliases].join(" "));
  return query.trim().split(/\s+/).every((word) => text.includes(searchable(word)));
}

/** One snapshot supplies both the cards and their contribution to the result count. */
export function usePackSamples(enabled: boolean, query: string) {
  const [catalog, setCatalog] = React.useState<Catalog>(loading);
  const [revision, refresh] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      controller.abort();
      setCatalog({ phase: "error", items: [] });
    }, 12000);
    setCatalog(loading);
    fetch("/api/community/pack-samples", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data?.items) || data.items.some((p: PublicPack) =>
          !p || typeof p.slug !== "string" || !p.slug || typeof p.name !== "string" || !p.name
          || typeof p.description !== "string")) throw new Error();
        if (!controller.signal.aborted) setCatalog({ phase: "ready", items: data.items });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog({ phase: "error", items: [] });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, revision]);
  return {
    phase: enabled ? catalog.phase : "ready" as const,
    available: enabled ? catalog.items.length : 0,
    items: enabled ? catalog.items.filter((p) => matches(p, query)) : [],
    refresh,
  };
}

export function PackSamples({ catalog, showEmpty = false }: {
  catalog: ReturnType<typeof usePackSamples>;
  showEmpty?: boolean;
}) {
  if (catalog.phase === "loading") return <p role="status">正在加载行业包…</p>;
  if (catalog.phase === "error") return (
    <div role="alert" className="way-pack-notice">
      行业包暂时无法加载，其他方案仍可查看。
      <button type="button" className="way-btn way-btn-ghost" onClick={catalog.refresh}>重新加载</button>
    </div>
  );
  if (!catalog.items.length) return showEmpty && !catalog.available ? <p role="status">暂无上架行业包</p> : null;
  return (
    <section aria-label="行业包" className="way-pack-samples">
      {catalog.items.map((pack) => {
        const ecommerce = pack.slug === "ai-hardware";
        const hasDemo = ecommerce || pack.slug === "engineering";
        return (
          <article className="way-pack-sample" key={pack.slug}>
            <div className="way-pack-label">{hasDemo ? "行业包 · 示例数据体验" : "行业包"}</div>
            <h2>{ecommerce ? "跨境电商行业包（AI 硬件出海）" : pack.name}</h2>
            <p>{ecommerce
              ? "用预置商品和订单体验销量预警、原因分析、短视频分镜与审批，最后导出经营报告。体验数据与正式业务分开。"
              : hasDemo ? "从项目查看施工工单，核对缺料与验收进度，起草催料单、送审并导出。体验数据与正式业务分开。" : pack.description}</p>
            <div className="way-pack-actions">
              {hasDemo && (
                <a className="way-btn way-btn-primary" href={"/workbench/?pack_demo=" + encodeURIComponent(pack.slug)}>
                  一键进入体验 Demo（免配置）
                </a>
              )}
              <a className="way-btn way-btn-ghost" href={"/workbench/?pack_slug=" + encodeURIComponent(pack.slug)}>
                正式授权与开通
              </a>
            </div>
          </article>
        );
      })}
    </section>
  );
}
