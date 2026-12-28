import React from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Heart,
  MessageSquare,
  Share2,
  Users,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";
import { bodyOf } from "../data/detailBody";
import { factsOf } from "../data/detailExtras";
import { circleEssenceOf, ESSENCE_PREVIEW } from "../data/circleHighlights";
import { circleJoinOf } from "../data/circleJoin";
import { providerLabel } from "../data/dataNature";
import {
  circleStateOf,
  DM_FREE_LIMIT,
  dmMessages,
  dmRemaining,
  sendDm,
  type CircleState,
} from "../data/circleStore";
import { previousPath } from "../data/navTrail";
import { Crumb, Related, type Nav } from "./WayBits";
import { normalize } from "./wayLang";
import { ArgiTryBanner, CmsRichBody, useCmsByRoute } from "./CmsRichBlock";
import { shareCommunityPage, usePageShareMeta } from "./shareHelper";

/* ============================================================
   圈子详情（v8.30 独立模板）
   顺序：做什么 / 适合谁 / 主理人 / 加入条件 → 圈子介绍 → 加入 → 圈内精华 → 圈子群
   - 介绍由主理人填写，不套统一话术；
   - 精华指向真实文章 / 活动 / 资源，按内容自己的模板打开，返回回本圈；
   - 不加「常见问题」「回放与试看」这类与本圈无关的模块。
   ============================================================ */

import {
  fetchCircleStatusApi,
  fetchPublicCircleCounts,
  getAuthToken,
  sendCircleDmApi,
  toggleBackendBookmark,
  type CommunityCircleDm,
} from "./workbenchBridge";

const FAV_KEY = "way-fav";
function readFav(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(FAV_KEY) || "[]") as unknown;
    return Array.isArray(raw) ? (raw.filter((x) => typeof x === "string") as string[]) : [];
  } catch {
    return [];
  }
}

function toggleFav(key: string): boolean {
  const cur = new Set(readFav());
  const next = !cur.has(key);
  if (next) cur.add(key);
  else cur.delete(key);
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify([...cur]));
  } catch {
    /* ignore */
  }
  if (getAuthToken()) {
    toggleBackendBookmark({ route: key, title: document.querySelector("h1")?.textContent?.trim() || key, kind: "圈子", module: "community" }).catch(() => {});
  }
  return next;
}

/** 返回来源：首页回首页、列表回列表；圈子内部的页面（加入页/精华）一律回列表，避免打转 */
function backTarget(slug: string): { route: string; label: string } {
  const prev = previousPath(`/community/circles/${slug}`);
  const list = { route: "/community/circles", label: "圈子列表" };
  if (!prev) return list;
  if (prev === "/") return { route: "/", label: "首页" };
  if (prev === "/community/circles") return list;
  if (prev.startsWith("/community/circles")) return list;
  return { route: prev, label: "返回" };
}

function memberCountOf(item: V2CatalogItem): number | null {
  const txt = factsOf(item).map(normalize).join(" ");
  const m = txt.match(/(\d+)\s*名成员/);
  return m ? Number(m[1]) : null;
}

export function CircleDetail({
  config,
  onNavigate,
  allItems,
  isLoggedIn = false,
  onLogin,
}: {
  config: V2PageConfig;
  onNavigate: Nav;
  allItems: V2CatalogItem[];
  isLoggedIn?: boolean;
  onLogin?: (hint?: string) => void;
}) {
  const item = config.item;
  const slug = config.route.split("/").filter(Boolean).pop() ?? "";
  const [state, setState] = React.useState<CircleState>(() => circleStateOf(slug));
  const [fav, setFav] = React.useState(() => readFav().includes(config.route));
  const [dmOpen, setDmOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [dmTick, setDmTick] = React.useState(0);
  const [serverDms, setServerDms] = React.useState<CommunityCircleDm[] | null>(null);
  const [serverDmRem, setServerDmRem] = React.useState<number | null>(null);
  const [liveMembers, setLiveMembers] = React.useState<number>(0);
  const [imChannelId, setImChannelId] = React.useState<string>("");
  const [dmError, setDmError] = React.useState("");
  const [dmSending, setDmSending] = React.useState(false);
  const [sharedCopied, setSharedCopied] = React.useState(false);
  const cmsOverride = useCmsByRoute(config.route, Boolean(item));

  usePageShareMeta(
    item ? normalize(item.title) : config.title,
    item ? normalize(item.summary) : config.summary,
    config.route,
  );

  const handleShare = React.useCallback(() => {
    if (!item) return;
    void shareCommunityPage({
      title: normalize(item.title),
      summary: normalize(item.summary),
      kind: normalize(item.type) || "圈子",
      url: `${window.location.origin}${config.route}`,
    }).then(() => {
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2200);
    });
  }, [item, config.route]);

  React.useEffect(() => {
    let alive = true;
    fetchPublicCircleCounts().then((counts) => {
      if (alive) setLiveMembers(counts[slug] || 0);
    });
    if (isLoggedIn || getAuthToken()) {
      fetchCircleStatusApi(slug)
        .then((res) => {
          if (!alive) return;
          setState(res.state);
          setLiveMembers(res.member_count || 0);
          setImChannelId(res.im_channel_id || "");
          setServerDms(res.dms || []);
          setServerDmRem(res.dm_remaining);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [slug, isLoggedIn]);

  if (!item) return null;

  const cfg = circleJoinOf(slug);
  const body = bodyOf(item, "circle", config.route);
  const host = normalize(item.provider);
  const hostLabel = providerLabel(host, item);
  const baseMembers = memberCountOf(item);
  const members = baseMembers !== null ? baseMembers + liveMembers : liveMembers || null;
  const essence = circleEssenceOf(config.route);
  const shown = state === "member" ? essence : essence.slice(0, ESSENCE_PREVIEW);
  const back = backTarget(slug);
  const related = allItems
    .filter((it) => it.id !== item.id && /圈子|主题圈|地域圈|学习圈|工具岛/.test(it.type))
    .slice(0, 3);

  const remaining = serverDms !== null ? (serverDmRem === null ? Infinity : serverDmRem) : dmRemaining(slug);
  const dmList =
    serverDms !== null
      ? serverDms.map((m) => ({ id: m.id, text: m.content, at: Date.parse(m.created_at) || 0 }))
      : dmMessages(slug);
  void dmTick;

  const openJoin = () => onNavigate(`/community/circles/${slug}/join`);
  const imCircleHref = imChannelId
    ? `/im/?channel=${encodeURIComponent(imChannelId)}`
    : `/im/?source_type=circle&source_id=${encodeURIComponent(slug)}&title=${encodeURIComponent(cfg.imGroup)}`;
  const openGroup = () => {
    window.location.href = imCircleHref;
  };

  const submitDm = async () => {
    const text = draft.trim();
    if (!text || dmSending) return;
    if (!isLoggedIn && !getAuthToken()) {
      onLogin?.("登录后即可向主理人发送站内私信");
      return;
    }
    setDmSending(true);
    setDmError("");
    try {
      const res = await sendCircleDmApi(slug, text);
      setServerDms(res.items || []);
      setServerDmRem(res.remaining);
      setDraft("");
    } catch (e: any) {
      setDmError(e?.message || "发送失败，请重试");
    } finally {
      setDmSending(false);
    }
  };

  return (
    <div className="way-wrap">
      <div className="way-detail cir-detail">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate(back.route)}>
            <ArrowLeft size={15} />
            {back.label}
          </button>
        </div>

        <Crumb
          trail={[
            { label: "圈子", route: "/community/circles" },
            { label: normalize(item.title) },
          ]}
          onNavigate={onNavigate}
        />

        <header className="cir-head">
          <div className="cir-head-main">
            <p className="cir-kicker">
              {normalize(item.type)}
              {state === "member" ? <span className="cir-chip on">已加入</span> : null}
              {state === "pending" ? <span className="cir-chip">待审核</span> : null}
            </p>
            <h1>{normalize(item.title)}</h1>
            <p className="cir-lead">{normalize(item.summary)}</p>
            <div className="cir-meta">
              <span>
                主理人 <b>{hostLabel}</b>
              </span>
              {members ? (
                <span>
                  <b>{members}</b> 名成员
                </span>
              ) : null}
              <span>{cfg.paid ? cfg.fee : "免费加入"}</span>
              <span>{cfg.reviewMode === "review" ? "需主理人审核" : "开放加入"}</span>
            </div>
          </div>
          <div className="cir-acts">
            {state === "member" ? (
              <a className="way-btn way-btn-primary way-btn-lg" href={imCircleHref} style={{ color: "#fff", textDecoration: "none" }}>
                <MessageSquare size={15} />
                在 Argi IM 打开圈子群
                <ArrowUpRight size={14} />
              </a>
            ) : state === "pending" ? (
              <button type="button" className="way-btn way-btn-ghost way-btn-lg" disabled>
                审核中
              </button>
            ) : (
              <button type="button" className="way-btn way-btn-primary way-btn-lg" onClick={openJoin}>
                <Users size={15} />
                加入圈子
              </button>
            )}
            <button
              type="button"
              className="way-btn way-btn-ghost way-btn-lg"
              aria-pressed={fav}
              onClick={() => setFav(toggleFav(config.route))}
            >
              <Heart size={15} fill={fav ? "currentColor" : "none"} />
              {fav ? "已收藏" : "收藏"}
            </button>
            <button type="button" className="way-btn way-btn-ghost way-btn-lg" onClick={handleShare}>
              <Share2 size={15} />
              {sharedCopied ? "已复制分享" : "分享"}
            </button>
            <button type="button" className="way-btn way-btn-ghost way-btn-lg" onClick={() => setDmOpen(true)}>
              <MessageSquare size={15} />
              联系主理人
            </button>
          </div>
        </header>

        <dl className="cir-keys">
          <div>
            <dt>做什么</dt>
            <dd>{cfg.what || normalize(item.summary)}</dd>
          </div>
          {cfg.who ? (
            <div>
              <dt>适合谁</dt>
              <dd>{cfg.who}</dd>
            </div>
          ) : null}
          <div>
            <dt>加入</dt>
            <dd>
              {cfg.paid ? cfg.fee : "免费"} · {cfg.review}
            </dd>
          </div>
        </dl>

        <section className="cir-sec">
          <h2>圈子介绍</h2>
          {cfg.hostNote ? (
            <p className="cir-hostnote">
              <b>{hostLabel}</b> · {cfg.hostNote}
            </p>
          ) : null}
          {cmsOverride?.body ? (
            <CmsRichBody html={cmsOverride.body} bodyFormat={cmsOverride.body_format} />
          ) : (
            body.secs.map((s, i) => (
              <div key={i} className="cir-para">
                <h3>{s.h}</h3>
                {s.p ? <p>{s.p}</p> : null}
                {s.list?.length ? (
                  <ul>
                    {s.list.map((li, j) => (
                      <li key={j}>{li}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))
          )}
          <ArgiTryBanner module="community" title={normalize(item.title)} />
        </section>

        <section className="cir-sec">
          <h2>加入这个圈子</h2>
          <div className="cir-join">
            <div className="cir-join-fee">
              <span>费用</span>
              <b className={cfg.paid ? "paid" : ""}>{cfg.paid ? cfg.fee : "免费"}</b>
            </div>
            <dl className="cir-rows">
              <div>
                <dt>条件</dt>
                <dd>{cfg.review}</dd>
              </div>
              <div>
                <dt>审核</dt>
                <dd>{cfg.reviewMode === "review" ? "提交后由主理人审核，结果在消息里通知" : "开放加入，提交即加入"}</dd>
              </div>
              <div>
                <dt>加入后</dt>
                <dd>{cfg.benefits.join("；")}</dd>
              </div>
              <div>
                <dt>退出</dt>
                <dd>{cfg.exit}</dd>
              </div>
            </dl>
          </div>
          <div className="cir-join-cta">
            {state === "member" ? (
              <>
                <span className="cir-joined">
                  <Check size={15} /> 你已是本圈成员
                </span>
                <button type="button" className="way-btn way-btn-ghost" onClick={openGroup}>
                  在消息里打开圈子群
                </button>
              </>
            ) : state === "pending" ? (
              <span className="cir-joined pending">已提交，等待主理人审核</span>
            ) : (
              /* v8.40：加入入口只在页头一处（去重）——这里只给引导说明，不再重复按钮 */
              <span className="cir-joined">
                点页头「加入圈子」提交申请{cfg.reviewMode === "review" ? "，主理人审核后进群" : "，开放加入提交即进群"}
              </span>
            )}
          </div>
        </section>

        {essence.length ? (
          <section className="cir-sec">
            <h2>
              圈内精华
              {state === "member" ? (
                <span className="cir-count">共 {essence.length} 条</span>
              ) : (
                <span className="cir-count">加入前可读 {Math.min(ESSENCE_PREVIEW, essence.length)} 条</span>
              )}
            </h2>
            <div className="cir-ess">
              {shown.map((e, i) => {
                const href = e.route ? `${e.route}?from=${encodeURIComponent(config.route)}` : undefined;
                const inner = (
                  <>
                    <span className="cir-ess-kind">{e.kind}</span>
                    <b>{e.title}</b>
                    <p>{e.excerpt}</p>
                    <span className="cir-ess-meta">{e.meta}</span>
                  </>
                );
                return href ? (
                  <a
                    key={i}
                    className="cir-ess-item"
                    href={href}
                    onClick={(ev) => {
                      ev.preventDefault();
                      onNavigate(href);
                    }}
                  >
                    {inner}
                    <ArrowUpRight size={15} className="cir-ess-go" />
                  </a>
                ) : (
                  <div key={i} className="cir-ess-item">
                    {inner}
                  </div>
                );
              })}
            </div>
            {state !== "member" && essence.length > ESSENCE_PREVIEW ? (
              <p className="cir-more">
                加入后可读全部 {essence.length} 条精华
              </p>
            ) : null}
          </section>
        ) : null}

        {state === "member" ? (
          <section className="cir-sec">
            <h2>圈子群</h2>
            <div className="cir-group">
              <a className="cir-group-row" href={imCircleHref} style={{ textDecoration: "none", color: "inherit" }}>
                <span className="cir-group-ico">
                  <MessageSquare size={16} />
                </span>
                <span className="cir-group-txt">
                  <b>{cfg.imGroup}</b>
                  <span>Argi IM · 已加入，点击在 Argi IM 独立端打开</span>
                </span>
                <ChevronRight size={16} />
              </a>
              {cfg.external ? (
                <div className="cir-group-row static">
                  <span className="cir-group-ico">{cfg.external.channel.slice(0, 1)}</span>
                  <span className="cir-group-txt">
                    <b>
                      {cfg.external.channel} · {cfg.external.name}
                    </b>
                    <span>{cfg.external.how}</span>
                  </span>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        <Related items={related} onNavigate={onNavigate} title="你可能感兴趣的圈子" />
      </div>

      {dmOpen ? (
        <div className="ev-sheet-mask" onClick={() => setDmOpen(false)}>
          <div className="ev-sheet" role="dialog" aria-modal="true" aria-label="联系主理人" onClick={(e) => e.stopPropagation()}>
            <div className="ev-sheet-head">
              <b>联系主理人</b>
              <button type="button" className="ev-sheet-x" onClick={() => setDmOpen(false)} aria-label="关闭">
                ×
              </button>
            </div>
            <div className="ev-sheet-body">
              <p className="ev-sheet-sub">
                发给 {hostLabel} · 站内私信，双方可见
              </p>
              {dmList.length ? (
                <div className="cir-dm-list">
                  {dmList.map((m) => (
                    <div key={m.id} className="cir-dm-item">
                      {m.text}
                    </div>
                  ))}
                </div>
              ) : null}
              {remaining > 0 ? (
                <>
                  <label className="ev-field">
                    <span>想说的话</span>
                    <textarea
                      rows={3}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="说明来意，主理人回复会出现在消息里"
                    />
                  </label>
                  {dmError ? <p style={{ color: "var(--w-red)", fontSize: 12.5 }}>{dmError}</p> : null}
                  <div className="ev-sheet-acts">
                    <button type="button" className="way-btn way-btn-primary" disabled={dmSending} onClick={submitDm}>
                      {dmSending ? "发送中…" : "发送"}
                    </button>
                  </div>
                  <p className="ev-sheet-fine">
                    {state === "member"
                      ? "你是本圈成员，可以随时联系主理人。"
                      : `未加入圈子时最多发送 ${DM_FREE_LIMIT} 条，还可发送 ${remaining} 条；加入后不受限制。`}
                  </p>
                </>
              ) : (
                <p className="ev-sheet-fine">
                  未加入圈子最多发送 {DM_FREE_LIMIT} 条，你已用完。加入圈子后可继续联系主理人。
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
