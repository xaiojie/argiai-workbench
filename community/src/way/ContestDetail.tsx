import React from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import { Crumb, type Nav } from "./WayBits";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { providerLabel } from "../data/dataNature";
import { normalize } from "./wayLang";
import { ArgiTryBanner, CmsRichBody, useCmsByRoute } from "./CmsRichBlock";

/* =============================================================
   比赛详情（v8.34）：以主办方海报为主体，标题、标签、时间和报名入口
   紧凑呈现；一场比赛建立一份资料；报名支持站内或官方链接；
   赛事作品关联内容创作作品区，不重复上传。不套固定内容模板。
   ============================================================= */

/** 原型阶段：平台自办比赛配自制海报；其他比赛待主办方上传，先用类型底图占位 */
const POSTERS: Record<string, { img: string; cap: string }> = {
  "/learning/competitions/argi-devweek": {
    img: "/img/poster-argi-devweek.png",
    cap: "主办方海报：AI 开发挑战周 · 11月23日–29日 · 站内报名",
  },
  "/learning/competitions/creator-month": {
    img: "/img/poster-film-screening.png",
    cap: "主办方海报：AI 短片月赛 · 本月主题「站台」",
  },
};

const FALLBACK_CAP: Record<string, string> = {
  AI开发: "主办方海报待上传 · 类型：AI开发",
  内容创作: "主办方海报待上传 · 类型：内容创作",
  "机器人与硬件": "主办方海报待上传 · 类型：机器人与硬件",
  综合挑战: "主办方海报待上传 · 类型：综合挑战",
};

function factOf(item: V2CatalogItem, key: string) {
  const f = (item.facts ?? []).find((x) => x.startsWith(`${key}：`) || x.startsWith(`${key}:`));
  return f ? f.split(/\s*[:：]\s*/).slice(1).join("：") : "";
}

export function ContestDetail({
  config,
  onNavigate,
  allItems,
}: {
  config: { route: string; item?: V2CatalogItem };
  onNavigate: Nav;
  allItems: V2CatalogItem[];
}) {
  const item = config.item;
  const cmsOverride = useCmsByRoute(config.route, Boolean(item));
  if (!item) return null;

  const cat = item.tags?.[0] ?? "综合挑战";
  const fallbackPoster = POSTERS[config.route] ?? {
    img: "/img/event.jpg",
    cap: FALLBACK_CAP[cat] ?? "赛事主视觉海报",
  };
  const coverImg =
    cmsOverride?.cover_url ||
    (item.cover && (item.cover.startsWith("/img/") || item.cover.startsWith("/api/cms-media/"))
      ? item.cover
      : fallbackPoster.img);
  const poster = { img: coverImg, cap: fallbackPoster.cap };
  const time = factOf(item, "时间");
  const signup = factOf(item, "报名");
  const official = factOf(item, "官网");
  const isInsite = /站内/.test(signup);
  const related = allItems
    .filter((it) => it.id !== item.id && it.route.startsWith("/learning/competitions/"))
    .slice(0, 3);

  return (
    <div className="way-wrap">
      <div className="way-detail">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/learning/competitions")}>
            <ArrowLeft size={15} /> 返回比赛
          </button>
          <span className="way-back-hint">比赛</span>
        </div>
        <Crumb trail={[{ label: "AI 学习", route: "/learning/courses" }, { label: "比赛", route: "/learning/competitions" }, { label: normalize(item.title) }]} onNavigate={onNavigate} />
        <p className="way-brandmark">Argi · 比赛</p>

        {/* 标题 / 标签 / 时间 / 报名入口：紧凑呈现 */}
        <div className="way-detail-head">
          <h1>{normalize(item.title)}</h1>
          <div className="acts">
            {isInsite ? (
              <button className="way-btn way-btn-primary way-btn-lg" onClick={() => onNavigate("/learning/competitions")}>
                站内报名
              </button>
            ) : (
              <button className="way-btn way-btn-primary way-btn-lg" onClick={() => onNavigate("/learning/competitions")}>
                查看报名
              </button>
            )}
            {item.status === "已结束" ? (
              <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/community/daily")}>
                看赛况报道
              </button>
            ) : null}
          </div>
        </div>

        <div className="way-meta-row">
          <span>
            主办方 <b>{providerLabel(normalize(item.provider), item)}</b>
          </span>
          <span>
            状态 <b>{item.status}</b>
          </span>
          {time ? (
            <span>
              时间 <b>{time}</b>
            </span>
          ) : null}
          {item.tags?.length ? (
            <span>
              类型 <b>{item.tags.join(" · ")}</b>
            </span>
          ) : null}
        </div>

        {/* 海报主体：以主办方上传为准 */}
        <figure className="way-fig cc-poster">
          <img src={poster.img} alt={poster.cap} />
          <figcaption>{poster.cap}</figcaption>
        </figure>

        <p className="article-lede" style={{ marginTop: 14 }}>
          {cmsOverride?.summary || item.summary}
        </p>

        {cmsOverride?.body ? (
          <div style={{ marginTop: 18 }}>
            <CmsRichBody html={cmsOverride.body} bodyFormat={cmsOverride.body_format} />
          </div>
        ) : null}

        <ArgiTryBanner module="learning" title={normalize(item.title)} />

        {/* 报名与资料：一场比赛建立一份资料；作品关联内容创作，不重复上传 */}
        <div className="way-action-card" style={{ marginTop: 22 }}>
          <h3>参赛与资料</h3>
          <div className="sub">
            {signup ? `报名：${signup}。` : ""}
            一场比赛建立一份资料，随比赛更新；赛事作品关联内容创作作品区，无需重复上传。
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate("/learning/competitions")}>
              <Trophy size={16} />
              {isInsite ? "站内报名" : "前往报名"}
            </button>
            {official ? (
              <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/learning/competitions")}>
                官方链接
              </button>
            ) : null}
            <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/creation/works")}>
              作品区
            </button>
          </div>
        </div>

        {/* 相关比赛 */}
        {related.length ? (
          <section style={{ marginTop: 34 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12 }}>相关比赛</h2>
            <div style={{ display: "grid", gap: 10 }}>
              {related.map((r) => (
                <button key={r.id} type="button" className="daily-row" onClick={() => onNavigate(r.route)}>
                  <span className="dr-main">
                    <span className="dr-title">{normalize(r.title)}</span>
                    <span className="dr-lead">{r.summary}</span>
                  </span>
                  <span className="dr-meta">
                    {providerLabel(normalize(r.provider), r)} · {r.status}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
