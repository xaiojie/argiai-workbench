import React from "react";

type PublicPack = { slug: string; name: string; description: string };

/** 公开方案只预览合成样例。具体实例、试用与合同权限由工作台核验。 */
export function PackSamples() {
  const [packs, setPacks] = React.useState<PublicPack[]>([]);
  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/api/community/pack-samples", { signal: controller.signal })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (Array.isArray(data?.items)) setPacks(data.items);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!packs.length) return null;
  return (
    <section aria-label="行业包" style={{ margin: "20px auto 0", maxWidth: 760, textAlign: "left" }}>
      {packs.map((pack) => (
        <details key={pack.slug} style={{ padding: "14px 16px", border: "1px solid #80808040", borderRadius: 14, marginTop: 8 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{pack.name} · <span>行业包预览</span></summary>
          <p style={{ margin: "12px 0", overflowWrap: "anywhere" }}>{pack.description}</p>
          {pack.slug === "ai-hardware" && (
            <div style={{ fontSize: 14, lineHeight: 1.8, marginBottom: 14 }}>
              <strong>只读样例 · 虚构商品</strong>
              <div>DEMO-001　智能割草机　配件为替换刀片</div>
              <div>商品资料整理 → 人工审核 → 交付清单 → 回执核对</div>
            </div>
          )}
          <a className="way-btn way-btn-primary" href={"/workbench/?pack_slug=" + encodeURIComponent(pack.slug)}>
            在工作台查看授权与开通
          </a>
        </details>
      ))}
    </section>
  );
}
