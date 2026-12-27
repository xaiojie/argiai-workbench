import React from "react";

type PublicPack = { slug: string; name: string; description: string };

/** 公开场景方案页的行业包样板间入口：一键进入工作台体验 Demo（免配置）或查看正式授权开通。 */
export function PackSamples() {
  const [packs, setPacks] = React.useState<PublicPack[]>([]);
  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/api/community/pack-samples", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.items)) setPacks(data.items);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!packs.length) return null;
  return (
    <section aria-label="行业包体验样板" style={{ margin: "20px auto 0", maxWidth: 820, textAlign: "left" }}>
      {packs.map((pack) => (
        <div
          key={pack.slug}
          style={{
            padding: "18px 20px",
            border: "1px solid rgba(124, 58, 237, 0.28)",
            borderRadius: 16,
            marginTop: 12,
            background: "linear-gradient(135deg, rgba(124, 58, 237, 0.06), rgba(99, 102, 241, 0.02))",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#7C3AED", marginBottom: 4 }}>
                标杆行业包 · 开箱即看懂
              </div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                {pack.slug === "ai-hardware" ? "跨境电商行业包（AI 硬件出海 · 一键体验 Demo）" : pack.name}
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <a
                className="way-btn way-btn-primary"
                href={"/workbench/?pack_demo=" + encodeURIComponent(pack.slug)}
              >
                🚀 一键进入体验 Demo（免配置）
              </a>
              <a
                className="way-btn way-btn-ghost"
                href={"/workbench/?pack_slug=" + encodeURIComponent(pack.slug)}
              >
                正式授权与开通
              </a>
            </div>
          </div>
          <p style={{ margin: "10px 0 12px", fontSize: 14, opacity: 0.85, lineHeight: 1.6 }}>
            {pack.slug === "ai-hardware"
              ? "预置 AI 硬件跨境电商体验样例（商品、近 7 日订单、毛利与销量预警）：一键体验「发现销量骤降 → AI 诊断原因与生成 3 版短视频分镜脚本 → Argi IM 哈希锁审批 → 导出经营报告」全链路。"
              : pack.description}
          </p>
          {pack.slug === "ai-hardware" && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, opacity: 0.85 }}>
              <span style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #80808033" }}>4 位行业数字员工</span>
              <span style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #80808033" }}>3 条一键业务流</span>
              <span style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #80808033" }}>SKU 事实卡合规红线</span>
              <span style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #80808033" }}>Argi IM 审批回执联动</span>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
