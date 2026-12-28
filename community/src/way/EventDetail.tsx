import React from "react";
import ReactDOM from "react-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Heart,
  MapPin,
  Play,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  Users,
  X,
} from "lucide-react";
import type { V2CatalogItem, V2PageConfig } from "../data/v2PageCatalog";
import { eventKitOf, feeText, type EventKit, type EventReplay } from "../data/eventKit";
import { providerLabel } from "../data/dataNature";
import { Crumb, Related, type Nav } from "./WayBits";
import { MODULE_MENU, normalize, statusOf } from "./wayLang";
import { ArgiTryBanner, CmsRichBody, useCmsByRoute } from "./CmsRichBlock";
import { shareCommunityPage, usePageShareMeta } from "./shareHelper";

/* =============================================================
   活动详情（v8.29）
   四段：活动内容 / 参与方式 / 报名 / 回放。
   两种版式：标准模板（standard）与海报式（poster）。
   标题旁与参与方式下方两个「我要报名」进入同一个报名流程。
   ============================================================= */

import {
  cancelEventRegistrationApi,
  fetchMyEventRegistrations,
  fetchPublicEventCounts,
  getAuthToken,
  registerEventApi,
  toggleBackendBookmark,
  type CommunityEventRegistration,
} from "./workbenchBridge";

const FAV_KEY = "way-fav";
function readFav(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function toggleFav(route: string): boolean {
  const cur = new Set(readFav());
  const next = !cur.has(route);
  if (next) cur.add(route);
  else cur.delete(route);
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify([...cur]));
  } catch {
    /* ignore */
  }
  if (getAuthToken()) {
    toggleBackendBookmark({ route, title: document.querySelector("h1")?.textContent?.trim() || route, kind: "活动", module: "community" }).catch(() => {});
  }
  return next;
}

/** 活动状态：由活动自己的数据决定（是否可报名 + 日期是否已过），不走通用推断 */
function evStatus(kit: EventKit): { text: string; tone: "green" | "gray" | "amber" | "purple" } {
  if (kit.signup === "closed") return { text: "已结束", tone: "gray" };
  const m = kit.when.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (m) {
    const d = new Date(new Date().getFullYear(), Number(m[1]) - 1, Number(m[2]), 23, 59, 59);
    if (!isNaN(d.getTime()) && d.getTime() < Date.now()) return { text: "已结束", tone: "gray" };
  }
  return { text: "报名中", tone: "green" };
}

/** 没有单独配置活动数据的条目：用条目自身字段兜底，页面结构保持一致 */
function kitOf(item: V2CatalogItem, route: string): EventKit {
  const cfg = eventKitOf(route);
  if (cfg) return cfg;
  const facts = (item.facts ?? []).map(normalize);
  const when = facts.find((f) => /\d{1,2}\s*月\s*\d{1,2}\s*日/.test(f)) ?? "时间待定";
  const where = facts.find((f) => /^(地点|地址)\s*[:：]/.test(f))?.replace(/^(地点|地址)\s*[:：]\s*/, "") ?? "地点待定";
  return {
    layout: "standard",
    theme: normalize(item.summary),
    host: item.provider,
    audience: "关注这个方向的人",
    when,
    where,
    fee: { kind: "free" },
    signup: statusOf(item).text === "已结束" ? "closed" : "open",
    content: [normalize(item.summary)],
    rows: [
      { k: "时间", v: when },
      { k: "地点", v: where },
      { k: "费用", v: "免费" },
    ],
    replay: { kind: "none" },
  };
}

/* ---------------- 报名流程（两个入口共用） ---------------- */

function SignupSheet({
  open,
  onClose,
  kit,
  route,
  title,
  onRegistered,
}: {
  open: boolean;
  onClose: () => void;
  kit: EventKit;
  route: string;
  title: string;
  onRegistered: (reg: CommunityEventRegistration, joinedCount: number) => void;
}) {
  const [step, setStep] = React.useState<"form" | "pay" | "done">("form");
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [note, setNote] = React.useState("");
  const [pay, setPay] = React.useState<"wechat" | "alipay">("wechat");
  const [busy, setBusy] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState("");
  const [receipt, setReceipt] = React.useState<CommunityEventRegistration | null>(null);
  const sheetRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setStep("form");
    setErrMsg("");
    setReceipt(null);
    const prev = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const paid = kit.fee.kind === "paid";
  const price = paid ? kit.fee.price : "";

  const commitRegistration = async () => {
    setBusy(true);
    setErrMsg("");
    try {
      const res = await registerEventApi({
        event_route: route,
        event_title: normalize(title),
        event_when: kit.when,
        event_where: kit.where,
        fee_kind: paid ? "paid" : "free",
        price_text: paid ? price : "免费",
        pay_channel: paid ? pay : "free",
        attendee_name: name.trim(),
        attendee_phone: phone.trim(),
        note: note.trim(),
      });
      setReceipt(res.item);
      onRegistered(res.item, res.joined_count);
      setStep("done");
    } catch (e: any) {
      setErrMsg(e?.message || "提交报名失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  return ReactDOM.createPortal(
    <div className="ev-sheet-mask" onClick={onClose}>
      <div
        className="ev-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ev-sheet-title"
        tabIndex={-1}
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ev-sheet-head">
          <b id="ev-sheet-title">{step === "done" ? "报名已入库确认" : "我要报名"}</b>
          <button type="button" className="ev-sheet-x" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        {step === "done" && receipt ? (
          <div className="ev-sheet-body">
            <div className="ev-done-ico">
              <Check size={22} />
            </div>
            <p className="ev-done-title">{normalize(title)}</p>
            <dl className="ev-rows tight">
              <div>
                <dt>电子票号</dt>
                <dd><b>{receipt.ticket_code}</b></dd>
              </div>
              <div>
                <dt>时间</dt>
                <dd>{kit.when}</dd>
              </div>
              <div>
                <dt>地点</dt>
                <dd>{kit.where}</dd>
              </div>
              <div>
                <dt>报名人</dt>
                <dd>
                  {receipt.attendee_name || name} · {receipt.attendee_phone_masked || phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2")}
                </dd>
              </div>
              {paid ? (
                <div>
                  <dt>费用状态</dt>
                  <dd>
                    {price} · {receipt.payment_status === "paid_mock" ? "模拟支付沙箱已确认" : "已锁定报名，待主办方确认收款"}
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="ev-done-hint">报名记录与电子票号已持久化至你的账号档案，随时可在个人中心查看或取消。</p>
            <div className="ev-sheet-acts">
              <button type="button" className="way-btn way-btn-primary" onClick={() => (window.location.href = "/profile/favorites")}>
                查看我的报名
              </button>
              <button type="button" className="way-btn way-btn-ghost" onClick={onClose}>
                完成
              </button>
            </div>
          </div>
        ) : step === "pay" ? (
          <div className="ev-sheet-body">
            <p className="ev-sheet-sub">{normalize(title)}</p>
            <div className="ev-pay-line">
              <span>应付</span>
              <b>{price}</b>
            </div>
            {kit.fee.kind === "paid" && kit.fee.note ? <p className="ev-sheet-note">{kit.fee.note}</p> : null}
            <div className="ev-pay-opts">
              {(["wechat", "alipay"] as const).map((p) => (
                <label key={p} className={`ev-pay-opt${pay === p ? " on" : ""}`}>
                  <input type="radio" name="ev-pay" checked={pay === p} onChange={() => setPay(p)} />
                  <span>{p === "wechat" ? "微信支付（沙箱/收款登记）" : "支付宝（沙箱/收款登记）"}</span>
                </label>
              ))}
            </div>
            {errMsg ? <p style={{ color: "var(--w-red)", fontSize: 13 }}>{errMsg}</p> : null}
            <div className="ev-sheet-acts">
              <button type="button" className="way-btn way-btn-primary" disabled={busy} onClick={commitRegistration}>
                {busy ? "正在登记报名…" : `确认 ${price} 并锁定名额`}
              </button>
              <button type="button" className="way-btn way-btn-ghost" disabled={busy} onClick={() => setStep("form")}>
                返回修改
              </button>
            </div>
          </div>
        ) : (
          <form
            className="ev-sheet-body"
            onSubmit={(e) => {
              e.preventDefault();
              if (paid) setStep("pay");
              else commitRegistration();
            }}
          >
            <p className="ev-sheet-sub">{normalize(title)}</p>
            <div className="ev-sheet-meta">
              <span>
                <CalendarDays size={14} /> {kit.when}
              </span>
              <span>
                <MapPin size={14} /> {kit.where}
              </span>
              <span>
                <Ticket size={14} /> {feeText(kit.fee)}
                {kit.fee.kind === "paid" && kit.fee.note ? ` · ${kit.fee.note}` : ""}
              </span>
            </div>
            <label className="ev-field">
              <span>
                姓名 <i>*</i>
              </span>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="真实姓名" />
            </label>
            <label className="ev-field">
              <span>
                手机号 <i>*</i>
              </span>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="用于接收报名凭证与活动提醒"
              />
            </label>
            <label className="ev-field">
              <span>想对组织者说的话</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="选填，例如同行的伙伴、想交流的问题" />
            </label>
            {errMsg ? <p style={{ color: "var(--w-red)", fontSize: 13 }}>{errMsg}</p> : null}
            <div className="ev-sheet-acts">
              <button type="submit" className="way-btn way-btn-primary" disabled={busy}>
                {busy ? "提交中…" : paid ? `下一步 · 支付 ${price}` : "确认报名"}
              </button>
            </div>
            <p className="ev-sheet-fine">报名信息实时写入平台数据库并仅对活动组织方可见，可随时在个人中心取消。</p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- 回放 ---------------- */

function ReplaySection({ replay, host }: { replay: EventReplay; host: string }) {
  return (
    <section className="ev-sec" id="ev-replay">
      <h2>回放</h2>
      {replay.kind === "none" ? (
        <p className="ev-none">本期不设回放</p>
      ) : replay.kind === "inline" ? (
        <div className="ev-player">
          <video className="ev-video" controls preload="metadata" poster={replay.poster} src={replay.src}>
            你的浏览器不支持视频播放。
          </video>
          <div className="ev-player-meta">
            <b>{replay.title}</b>
            <span>{replay.meta}</span>
          </div>
        </div>
      ) : (
        <div className="ev-ext">
          <span className="ev-ext-ico">
            <Play size={16} />
          </span>
          <span className="ev-ext-txt">
            <b>{replay.title}</b>
            <span>{replay.meta}</span>
          </span>
          <a className="way-btn way-btn-ghost ev-ext-btn" href={replay.url} target="_blank" rel="noreferrer">
            在{replay.host}观看
            <ArrowUpRight size={14} />
          </a>
        </div>
      )}
      {replay.kind !== "none" ? <p className="ev-replay-by">回放由 {host} 提供</p> : null}
    </section>
  );
}

/* ---------------- 反馈：两个按钮，不收文字 ---------------- */

function EventFeedback({ route }: { route: string }) {
  const key = `way-event-feedback:${route}`;
  const [pick, setPick] = React.useState<"up" | "down" | null>(() => {
    try {
      const v = window.localStorage.getItem(key);
      return v === "up" || v === "down" ? v : null;
    } catch {
      return null;
    }
  });
  const choose = (v: "up" | "down") => {
    const next = pick === v ? null : v;
    setPick(next);
    try {
      if (next) window.localStorage.setItem(key, next);
      else window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  };
  return (
    <div className="ev-feedback">
      <span className="ev-fb-q">这场活动对你有帮助吗？</span>
      <button type="button" className={pick === "up" ? "on" : ""} aria-pressed={pick === "up"} onClick={() => choose("up")}>
        <ThumbsUp size={14} /> 有帮助
      </button>
      <button type="button" className={pick === "down" ? "on" : ""} aria-pressed={pick === "down"} onClick={() => choose("down")}>
        <ThumbsDown size={14} /> 待改进
      </button>
    </div>
  );
}

/* ---------------- 详情主体 ---------------- */

export function EventDetail({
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
  const [signupOpen, setSignupOpen] = React.useState(false);
  const [fav, setFav] = React.useState(() => readFav().includes(config.route));
  const [myReg, setMyReg] = React.useState<CommunityEventRegistration | null>(null);
  const [liveJoined, setLiveJoined] = React.useState<number>(0);
  const [cancelling, setCancelling] = React.useState(false);
  const cmsOverride = useCmsByRoute(config.route, Boolean(item));

  React.useEffect(() => {
    let alive = true;
    fetchPublicEventCounts().then((counts) => {
      if (alive) setLiveJoined(counts[config.route] || 0);
    });
    if (isLoggedIn || getAuthToken()) {
      fetchMyEventRegistrations(config.route)
        .then((res) => {
          if (!alive) return;
          const active = (res.items || []).find((x) => x.status !== "cancelled") || null;
          setMyReg(active);
          if (typeof res.joined_count === "number") setLiveJoined(res.joined_count);
        })
        .catch(() => {});
    } else {
      setMyReg(null);
    }
    return () => {
      alive = false;
    };
  }, [config.route, isLoggedIn]);

  if (!item) return null;

  const customCover =
    cmsOverride?.cover_url ||
    (item.cover && (item.cover.startsWith("/img/") || item.cover.startsWith("/api/cms-media/")) ? item.cover : "");

  const kit = kitOf(item, config.route);
  const st = evStatus(kit);
  const host = providerLabel(kit.host, item);
  const closed = kit.signup === "closed" || st.text === "已结束";
  const [sharedCopied, setSharedCopied] = React.useState(false);
  usePageShareMeta(normalize(item.title), kit.theme || normalize(item.summary), config.route);
  const handleShare = React.useCallback(() => {
    void shareCommunityPage({
      title: normalize(item.title),
      summary: `${kit.when} · ${kit.where}｜${kit.theme}`,
      kind: normalize(item.type) || "活动",
      url: `${window.location.origin}${config.route}`,
    }).then(() => {
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2200);
    });
  }, [item.title, item.type, kit.when, kit.where, kit.theme, config.route]);
  const listRoute = MODULE_MENU.community.find((m) => config.route.startsWith(m.route))?.route ?? "/community/events";
  const listLabel = MODULE_MENU.community.find((m) => config.route.startsWith(m.route))?.label ?? "活动";
  const related = allItems.filter((it) => it.id !== item.id && it.type === item.type).slice(0, 4);
  const seats = kit.seats ? { total: kit.seats.total, joined: kit.seats.joined + liveJoined } : null;
  const left = seats ? Math.max(seats.total - seats.joined, 0) : null;

  const openSignup = () => {
    if (!isLoggedIn && !getAuthToken()) {
      onLogin?.("登录后即可提交活动报名并领取电子凭证");
      return;
    }
    setSignupOpen(true);
  };

  const handleCancelReg = async () => {
    if (!myReg || cancelling) return;
    setCancelling(true);
    try {
      await cancelEventRegistrationApi(myReg.id);
      setMyReg(null);
      setLiveJoined((n) => Math.max(0, n - 1));
    } catch {
      // ignore
    } finally {
      setCancelling(false);
    }
  };

  const signupBtn = (extraClass?: string) =>
    myReg ? (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span className="way-tag" style={{ padding: "6px 10px" }}>
          <Check size={13} /> 已报名 · 票号 {myReg.ticket_code}
        </span>
        <button
          type="button"
          className="way-btn way-btn-ghost"
          disabled={cancelling}
          onClick={handleCancelReg}
        >
          {cancelling ? "取消中…" : "取消报名"}
        </button>
      </div>
    ) : (
      <button
        type="button"
        className={`way-btn way-btn-primary ${extraClass ?? ""}`}
        disabled={closed}
        onClick={openSignup}
      >
        {closed ? "报名已结束" : "我要报名"}
      </button>
    );

  const factsRow = (
    <div className="ev-facts">
      <span>
        <CalendarDays size={14} /> {kit.when}
      </span>
      <span>
        <MapPin size={14} /> {kit.where}
      </span>
      <span>
        <Ticket size={14} /> {feeText(kit.fee)}
      </span>
      {seats && !closed ? (
        <span>
          <Users size={14} /> 已报名 {seats.joined} / {seats.total}
          {left !== null && left <= 10 ? ` · 剩 ${left} 位` : ""}
        </span>
      ) : null}
    </div>
  );

  const keysRow = (
    <dl className="ev-keys">
      <div>
        <dt>主题</dt>
        <dd>{kit.theme}</dd>
      </div>
      <div>
        <dt>发起方</dt>
        <dd>{host}</dd>
      </div>
      <div>
        <dt>适合对象</dt>
        <dd>{kit.audience}</dd>
      </div>
    </dl>
  );

  const joinSection = (
    <section className="ev-sec">
      <h2>参与方式</h2>
      <dl className="ev-rows">
        {kit.rows.map((r) => (
          <div key={r.k}>
            <dt>{r.k}</dt>
            <dd>{r.v}</dd>
          </div>
        ))}
      </dl>
      {!closed ? (
        <div className="ev-join-cta">
          {signupBtn()}
          <span>
            {feeText(kit.fee)} · 报名后收到活动凭证
          </span>
        </div>
      ) : (
        <div className="ev-join-cta">
          <p className="ev-none" style={{ margin: 0 }}>本场活动已结束，报名通道已关闭</p>
          {kit.replay.kind !== "none" ? (
            <button
              type="button"
              className="way-btn way-btn-ghost"
              onClick={() => document.getElementById("ev-replay")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              <Play size={14} /> 查看活动回放
            </button>
          ) : null}
        </div>
      )}
    </section>
  );

  return (
    <div className="way-wrap">
      <div className="way-detail ev-detail" data-layout={kit.layout}>
        <div className="way-back-row">
          <button
            type="button"
            className="way-back"
            onClick={() => {
              const s = window.history.state as { way?: boolean } | null;
              if (s?.way) window.history.back();
              else onNavigate(listRoute);
            }}
          >
            <ArrowLeft size={15} />
            返回
          </button>
          <span className="way-back-hint">{listLabel}</span>
        </div>
        <Crumb
          trail={[
            { label: "阿吉社区", route: "/" },
            { label: listLabel, route: listRoute },
            { label: normalize(item.title) },
          ]}
          onNavigate={onNavigate}
        />

        <div className="ev-head">
          <div className="ev-head-main">
            <div className="ev-status">
              <span className={`way-tag${st.tone === "gray" ? " way-tag-gray" : st.tone === "amber" ? " way-tag-amber" : ""}`}>
                {st.text}
              </span>
              <span className="ev-status-kind">{normalize(item.type)}</span>
            </div>
            <h1>{normalize(item.title)}</h1>
            {factsRow}
          </div>
          <div className="ev-head-act">
            {!closed ? (
              signupBtn("ev-cta")
            ) : kit.replay.kind !== "none" ? (
              <button
                type="button"
                className="way-btn way-btn-ghost ev-cta"
                onClick={() => document.getElementById("ev-replay")?.scrollIntoView({ behavior: "smooth", block: "center" })}
              >
                <Play size={14} /> 查看活动回放
              </button>
            ) : (
              <span className="ev-none" style={{ alignSelf: "center" }}>活动已结束</span>
            )}
            <button
              type="button"
              className="way-btn way-btn-ghost"
              onClick={handleShare}
              aria-label="分享活动"
            >
              <Share2 size={15} />
              {sharedCopied ? "已复制" : "分享"}
            </button>
            <button
              type="button"
              className="way-btn way-btn-ghost ev-fav"
              aria-pressed={fav}
              aria-label={fav ? "取消收藏" : "收藏"}
              onClick={() => setFav(toggleFav(config.route))}
            >
              <Heart size={15} fill={fav ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        {kit.layout === "poster" && kit.poster ? (
          <>
            {keysRow}
            <figure className="ev-poster">
              <img src={kit.poster} alt={`${normalize(item.title)} 海报`} />
            </figure>
            <div className="ev-poster-bar">
              <div className="ev-poster-bar-txt">
                <b>{feeText(kit.fee)}</b>
                <span>
                  {kit.when}
                  {seats && !closed ? ` · 剩 ${left} 位` : ""}
                </span>
              </div>
              {!closed ? signupBtn() : <span className="ev-none">报名已结束</span>}
              {kit.replay.kind !== "none" ? (
                <button
                  type="button"
                  className="way-btn way-btn-ghost"
                  onClick={() => document.getElementById("ev-replay")?.scrollIntoView({ behavior: "smooth", block: "center" })}
                >
                  <Play size={14} /> 看回放
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <figure className="ev-hero">
              <img src={customCover || "/img/event.jpg"} alt="" />
            </figure>
            {keysRow}
            <section className="ev-sec">
              <h2>活动内容</h2>
              {cmsOverride?.body ? (
                <CmsRichBody html={cmsOverride.body} bodyFormat={cmsOverride.body_format} />
              ) : (
                <>
                  {kit.content.map((p, i) => (
                    <p key={i} className={i === 0 ? "ev-lead" : undefined}>
                      {p}
                    </p>
                  ))}
                  {kit.points?.length ? (
                    <ul className="ev-points">
                      {kit.points.map((p) => (
                        <li key={p}>
                          <Check size={14} />
                          {p}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {kit.afterword ? <p className="ev-after">{kit.afterword}</p> : null}
                </>
              )}
              <ArgiTryBanner module="community" title={normalize(item.title)} />
            </section>
          </>
        )}

        {joinSection}
        <ReplaySection replay={kit.replay} host={normalize(kit.host)} />
        <EventFeedback route={config.route} />

        <Related items={related} onNavigate={onNavigate} title="你可能还想参加" />
      </div>

      <SignupSheet
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        kit={kit}
        route={config.route}
        title={item.title}
        onRegistered={(reg, cnt) => {
          setMyReg(reg);
          setLiveJoined(cnt);
        }}
      />

      <div className="sticky-cta">
        <div className="sc-info">
          <b>{normalize(item.title)}</b>
          <span>
            {feeText(kit.fee)} · {kit.when}
          </span>
        </div>
        {kit.signup === "open" ? signupBtn() : <span className="ev-none">报名已结束</span>}
      </div>
    </div>
  );
}
