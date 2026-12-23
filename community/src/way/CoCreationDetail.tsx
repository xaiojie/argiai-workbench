import React from "react";
import { ArrowLeft, Heart, MessageSquare, Users } from "lucide-react";
import { Crumb, type Nav } from "./WayBits";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { providerLabel } from "../data/dataNature";
import { normalize } from "./wayLang";
import { ContactPanel, readFav, toggleFav } from "./WayDetail";
import { ArgiTryBanner, CmsRichBody, useCmsByRoute } from "./CmsRichBlock";

/* =============================================================
   共创详情（v8.33）：以发起人上传的图文海报为主体，不套固定内容模板。
   顶部动作 = 申请加入 / 收藏（只出现一次）/ 联系发起人；
   加入后进入对应站内 IM 群；成果以作品形式关联内容创作作品区；
   页面底部用「相关共创」做推荐。多余解释与重复模块不再出现。
   ============================================================= */

/** 原型阶段：海报图按地址映射（正式版由发起人上传，审核后展示） */
const POSTERS: Record<string, { img: string; cap: string }> = {
  "/community/co-creation/short-drama": {
    img: "/img/poster-echo-station.png",
    cap: "发起人海报：《回声站台》第三轮接龙进行中，现在征第 4–8 场戏",
  },
  "/community/co-creation/campus-lab": {
    img: "/img/colearn.jpg",
    cap: "发起人图文：故事共创的三个阶段与参与方式",
  },
  "/community/co-creation/ip-archive": {
    img: "/img/work.jpg",
    cap: "发起人图文：蓝鲸信使现有设定与待补充的经历线",
  },
  "/community/co-creation/film-review": {
    img: "/img/work.jpg",
    cap: "发起人图文：本期共评作品与四个评论角度",
  },
  "/community/co-creation/open-textbook": {
    img: "/img/course.jpg",
    cap: "发起人图文：12 章目录与已认领状态（8/12）",
  },
  "/community/co-creation/campus-map": {
    img: "/img/workflow.jpg",
    cap: "发起人图文：资源地图的字段设计与核验流程",
  },
  "/community/co-creation/agent-cookbook": {
    img: "/img/tool.jpg",
    cap: "发起人图文：案例模板（输入 / 步骤 / 失效场景）与已收录 17 例",
  },
  "/community/co-creation/open-day-wall": {
    img: "/img/event.jpg",
    cap: "发起人海报：11 月开放日 · 内容墙征稿「你与 AI 的一次真实协作」",
  },
  "/community/co-creation/charity-ai-talk": {
    img: "/img/daily.jpg",
    cap: "发起人图文：两场公益讲座的选题与讲者、协助者招募",
  },
};

export function CoCreationDetail({
  config,
  onNavigate,
  allItems,
}: {
  config: { route: string; item?: V2CatalogItem };
  onNavigate: Nav;
  allItems: V2CatalogItem[];
}) {
  const item = config.item;
  const [contactOpen, setContactOpen] = React.useState(false);
  const [fav, setFav] = React.useState(() => readFav().includes(config.route));
  const cmsOverride = useCmsByRoute(config.route, Boolean(item));
  if (!item) return null;

  const fallbackPoster = POSTERS[config.route] ?? { img: "/img/opportunity.jpg", cap: "发起人图文：项目说明" };
  const coverImg =
    cmsOverride?.cover_url ||
    (item.cover && (item.cover.startsWith("/img/") || item.cover.startsWith("/api/cms-media/"))
      ? item.cover
      : fallbackPoster.img);
  const poster = { img: coverImg, cap: fallbackPoster.cap };
  const related = allItems
    .filter((it) => it.id !== item.id && it.route.startsWith("/community/co-creation/"))
    .slice(0, 3);

  return (
    <div className="way-wrap">
      <div className="way-detail">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/co-creation")}>
            <ArrowLeft size={15} /> 返回共创
          </button>
          <span className="way-back-hint">共创</span>
        </div>
        <Crumb trail={[{ label: "社区", route: "/community" }, { label: "共创", route: "/community/co-creation" }, { label: normalize(item.title) }]} onNavigate={onNavigate} />
        <p className="way-brandmark">Argi · 共创</p>

        <div className="way-detail-head">
          <h1>{normalize(item.title)}</h1>
          <div className="acts">
            {/* v8.33：顶部三动作 = 申请加入 / 收藏（只出现一次）/ 联系发起人 */}
            <button className="way-btn way-btn-primary way-btn-lg" onClick={() => onNavigate(`${config.route}/apply`)}>
              申请加入
            </button>
            <button
              className="way-btn way-btn-ghost way-btn-lg"
              aria-pressed={fav}
              aria-label={fav ? "取消收藏" : "收藏"}
              onClick={() => setFav(toggleFav(config.route))}
            >
              <Heart size={15} fill={fav ? "currentColor" : "none"} />
              {fav ? "已收藏" : "收藏"}
            </button>
            <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => setContactOpen(true)}>
              <MessageSquare size={15} />
              联系发起人
            </button>
          </div>
        </div>

        <div className="way-meta-row">
          <span>
            发起人 <b>{providerLabel(normalize(item.provider), item)}</b>
          </span>
          <span>
            状态 <b>{item.status}</b>
          </span>
          {item.tags?.length ? (
            <span>
              分类 <b>{item.tags.join(" · ")}</b>
            </span>
          ) : null}
        </div>

        {/* 海报主体：以发起人上传的图文为准，不再叠加固定内容模板 */}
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

        <ArgiTryBanner module="community" title={normalize(item.title)} />

        {/* 加入与成果：加入进 IM 群；成果以作品形式进内容创作作品区，避免重复上传 */}
        <div className="way-action-card" style={{ marginTop: 22 }}>
          <h3>参与这个共创</h3>
          <div className="sub">
            加入后进入对应的站内 IM 群交流；共创成果会以作品形式进入内容创作的作品区，无需重复上传。
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="way-btn way-btn-purple way-btn-lg" onClick={() => onNavigate(`${config.route}/apply`)}>
              <Users size={16} />
              申请加入
            </button>
            <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/community/messages")}>
              进入 IM 群
            </button>
            <button className="way-btn way-btn-ghost way-btn-lg" onClick={() => onNavigate("/creation/works")}>
              查看作品区
            </button>
          </div>
        </div>

        {/* 相关共创：推荐只出现在页面底部，替代原「看同类」 */}
        {related.length ? (
          <section style={{ marginTop: 34 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12 }}>相关共创</h2>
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

      <ContactPanel open={contactOpen} onClose={() => setContactOpen(false)} who={normalize(item.provider)} roleLabel="发起人" />
    </div>
  );
}
