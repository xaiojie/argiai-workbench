import React from "react";
import { ArrowLeft, ArrowUpRight, Bell, Bot, CheckCheck, Hash, MessageSquare, Send, Users } from "lucide-react";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { circleJoinOf } from "../data/circleJoin";
import { providerLabel } from "../data/dataNature";
import { circleStateOf, dmMessages, dmRemaining, sendDm } from "../data/circleStore";
import { normalize } from "./wayLang";
import type { Nav } from "./WayBits";
import {
  fetchImBots,
  fetchImChannels,
  fetchImMessages,
  fetchNotifications,
  getAuthToken,
  markNotificationsRead,
  sendImChannelMessage,
  workbenchUrl,
} from "./workbenchBridge";

/* ============================================================
   统一消息中心（社区 ↔ ArgiAI 智能工作台实时互通）
   - 已登录：实时接入后端 Argi IM 多机器人协作频道 + 定时推送与系统通知中心
   - 同时保留已加入圈子群与主理人私信
   ============================================================ */

type Thread =
  | { kind: "notifications"; slug: "inbox" }
  | { kind: "im"; slug: string }
  | { kind: "group"; slug: string }
  | { kind: "dm"; slug: string };

const slugOf = (route: string) => route.split("/").filter(Boolean).pop() ?? "";

export function MessagesPage({
  onNavigate,
  circles,
}: {
  onNavigate: Nav;
  circles: V2CatalogItem[];
}) {
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const initialCircle = params.get("circle");
  const isAuthed = Boolean(getAuthToken());

  const [sel, setSel] = React.useState<Thread | null>(() =>
    initialCircle ? { kind: "group", slug: initialCircle } : isAuthed ? { kind: "notifications", slug: "inbox" } : null,
  );
  const [tick, setTick] = React.useState(0);
  const [draft, setDraft] = React.useState("");

  // Live backend IM & Notifications
  const [imChannels, setImChannels] = React.useState<any[]>([]);
  const [imBots, setImBots] = React.useState<any[]>([]);
  const [imMessages, setImMessages] = React.useState<any[]>([]);
  const [imSending, setImSending] = React.useState(false);
  const [imError, setImError] = React.useState("");
  const [notifications, setNotifications] = React.useState<any[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  const loadLiveData = React.useCallback(async () => {
    if (!getAuthToken()) return;
    const [chs, bots, notif] = await Promise.all([fetchImChannels(), fetchImBots(), fetchNotifications()]);
    setImChannels(chs);
    setImBots(bots);
    setNotifications(notif.items);
    setUnreadCount(notif.unread);
  }, []);

  React.useEffect(() => {
    loadLiveData();
  }, [loadLiveData]);

  React.useEffect(() => {
    if (sel?.kind !== "im") return;
    setImError("");
    fetchImMessages(sel.slug)
      .then(setImMessages)
      .catch((err: any) => setImError(err?.message || "加载群消息失败"));
  }, [sel]);

  const joined = circles.filter((it) => circleStateOf(slugOf(it.route)) === "member");
  const dmThreads = circles.filter((it) => dmMessages(slugOf(it.route)).length > 0);
  const all = React.useMemo(() => {
    const map = new Map<string, V2CatalogItem>();
    [...joined, ...dmThreads, ...circles].forEach((it) => map.set(slugOf(it.route), it));
    return map;
  }, [circles, joined, dmThreads]);

  const currentCircle = sel && (sel.kind === "group" || sel.kind === "dm") ? all.get(sel.slug) : undefined;
  const currentCfg = sel && (sel.kind === "group" || sel.kind === "dm") ? circleJoinOf(sel.slug) : null;
  const currentImChannel = sel?.kind === "im" ? imChannels.find((c) => c.id === sel.slug) : undefined;
  const dmList = sel?.kind === "dm" ? dmMessages(sel.slug) : [];
  const remaining = sel?.kind === "dm" ? dmRemaining(sel.slug) : 0;
  void tick;

  const sendLegacyDm = () => {
    if (!sel || sel.kind !== "dm") return;
    const r = sendDm(sel.slug, draft);
    if (!r.ok) return;
    setDraft("");
    setTick((n) => n + 1);
  };

  const sendImMsg = async () => {
    if (!sel || sel.kind !== "im" || !draft.trim() || imSending) return;
    const text = draft.trim();
    setDraft("");
    setImSending(true);
    setImError("");
    try {
      const res = await sendImChannelMessage(sel.slug, text);
      const sent = res.message || res.user_message;
      const appended = [sent, ...(Array.isArray(res.bot_replies) ? res.bot_replies : [])].filter(Boolean);
      if (appended.length > 0) {
        setImMessages((prev) => [...prev, ...appended]);
      } else {
        const refreshed = await fetchImMessages(sel.slug);
        setImMessages(refreshed);
      }
    } catch (err: any) {
      setDraft(text);
      setImError(err?.message || "发送失败");
    } finally {
      setImSending(false);
    }
  };

  const row = (t: Thread, title: string, sub: string, meta: string) => {
    const active = sel?.kind === t.kind && sel?.slug === t.slug;
    const icon =
      t.kind === "notifications" ? (
        <Bell size={15} />
      ) : t.kind === "im" ? (
        <Hash size={15} />
      ) : t.kind === "group" ? (
        <Users size={15} />
      ) : (
        <MessageSquare size={15} />
      );
    return (
      <button
        key={`${t.kind}-${t.slug}`}
        type="button"
        className={`msg-row${active ? " on" : ""}`}
        onClick={() => setSel(t)}
      >
        <span className={`msg-ico ${t.kind === "im" || t.kind === "notifications" ? "group" : t.kind}`}>{icon}</span>
        <span className="msg-row-txt">
          <b>{title}</b>
          <span>{sub}</span>
        </span>
        <span className="msg-row-meta">{meta}</span>
      </button>
    );
  };

  const hasAny = isAuthed || joined.length > 0 || dmThreads.length > 0;

  return (
    <div className="way-wrap">
      <div className="way-detail msg-page">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/")}>
            <ArrowLeft size={15} />
            首页
          </button>
        </div>

        <h1 className="msg-title">消息中心</h1>
        <p className="msg-sub">Argi 多机器人协作群、定时推送通知、圈子群与主理人私信全栈互通。</p>

        <div className="msg-grid">
          <aside className="msg-list">
            {isAuthed ? (
              <>
                <p className="msg-group-label">工作台互通</p>
                {row(
                  { kind: "notifications", slug: "inbox" },
                  "系统通知与定时推送",
                  notifications[0]?.title || "实时接收定时推送与审批提醒",
                  unreadCount > 0 ? `${unreadCount} 未读` : "",
                )}
                {imChannels.map((ch) =>
                  row(
                    { kind: "im", slug: ch.id },
                    `#${ch.name}`,
                    ch.description || "支持 @argi / @analyst / @coder / @writer",
                    "协作群",
                  ),
                )}
              </>
            ) : null}

            {joined.length ? (
              <>
                <p className="msg-group-label">圈子群</p>
                {joined.map((it) => {
                  const cfg = circleJoinOf(slugOf(it.route));
                  const last = dmMessages(slugOf(it.route)).slice(-1)[0];
                  return row(
                    { kind: "group", slug: slugOf(it.route) },
                    cfg.imGroup,
                    last ? last.text : "你已加入本圈子群",
                    "",
                  );
                })}
              </>
            ) : null}

            {dmThreads.length ? (
              <>
                <p className="msg-group-label">主理人私信</p>
                {dmThreads.map((it) => {
                  const list = dmMessages(slugOf(it.route));
                  return row(
                    { kind: "dm", slug: slugOf(it.route) },
                    `与 ${providerLabel(normalize(it.provider), it)}`,
                    list[list.length - 1]?.text ?? "",
                    `${list.length} 条`,
                  );
                })}
              </>
            ) : null}

            {!hasAny ? (
              <div className="msg-empty">
                <b>还没有消息</b>
                <p>登录 Argi 账号即可同步多机器人协作群与通知，或加入社区圈子。</p>
                <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/circles")}>
                  去看圈子
                </button>
              </div>
            ) : null}
          </aside>

          <section className="msg-thread">
            {!sel ? (
              <div className="msg-thread-empty">选一个会话查看消息</div>
            ) : sel.kind === "notifications" ? (
              <>
                <header className="msg-thread-head">
                  <div>
                    <b>系统通知与定时推送</b>
                    <span>与智能工作台实时同步 · 未读 {unreadCount} 条</span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        className="way-btn way-btn-ghost"
                        onClick={async () => {
                          await markNotificationsRead();
                          await loadLiveData();
                        }}
                      >
                        <CheckCheck size={14} />
                        全部已读
                      </button>
                    ) : null}
                    <a className="way-btn way-btn-primary" href={workbenchUrl({ tab: "im" })} style={{ color: "#fff", textDecoration: "none" }}>
                      前往工作台
                      <ArrowUpRight size={14} />
                    </a>
                  </div>
                </header>
                <div className="msg-body">
                  {notifications.length === 0 ? (
                    <div className="msg-sys quiet">
                      <b>暂无新通知</b>
                      <span>工作台定时推送结果、高危审批提醒及平台广播会实时同步至此处。</span>
                    </div>
                  ) : (
                    notifications.filter(Boolean).map((n) => {
                      const isRead = Boolean(n.read ?? n.is_read);
                      return (
                      <div key={n.id} className={`msg-sys${isRead ? " quiet" : ""}`}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                          <b>{n.title}</b>
                          <span style={{ fontSize: 11 }}>{String(n.created_at || "").slice(5, 16).replace("T", " ")}</span>
                        </div>
                        <span>{n.body}</span>
                        {n.link ? (
                          <div style={{ marginTop: 6 }}>
                            <a href={n.link} style={{ fontSize: 12, color: "var(--w-purple)", fontWeight: 600 }}>
                              打开对应页面 →
                            </a>
                          </div>
                        ) : null}
                      </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : sel.kind === "im" ? (
              <>
                <header className="msg-thread-head">
                  <div>
                    <b>#{currentImChannel?.name || "协作频道"}</b>
                    <span>Argi 多机器人协作群 · 支持 @ 唤醒专家机器人</span>
                  </div>
                  <a className="way-btn way-btn-primary" href={workbenchUrl({ tab: "im", channel: sel.slug })} style={{ color: "#fff", textDecoration: "none" }}>
                    在工作台打开
                    <ArrowUpRight size={14} />
                  </a>
                </header>
                <div className="msg-body">
                  {imMessages.length === 0 ? (
                    <div className="msg-sys">
                      <b>多机器人协作群已就绪</b>
                      <span>试试发送 `@argi 总结今日工作重点` 或 `@analyst 梳理核心指标`，机器人将直接在此群回复。</span>
                    </div>
                  ) : (
                    imMessages.filter(Boolean).map((m) => {
                      const st = m.sender_type || "user";
                      const isBot = st === "bot" || st === "cron" || st === "system";
                      return (
                        <div
                          key={m.id || Math.random().toString(36)}
                          className={`msg-bubble${isBot ? "" : " mine"}`}
                          style={{ whiteSpace: "pre-wrap" }}
                        >
                          <div style={{ fontSize: 11, opacity: 0.78, marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                            {isBot ? <Bot size={12} /> : null}
                            <b>{m.sender_name || "成员"}</b>
                            <span>{String(m.created_at || "").slice(11, 16)}</span>
                          </div>
                          <div>{m.content}</div>
                        </div>
                      );
                    })
                  )}
                  {imError ? <div className="argi-modal-err">{imError}</div> : null}
                  {imBots.length > 0 ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                      {imBots.slice(0, 6).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="way-btn way-btn-ghost"
                          style={{ padding: "3px 10px", fontSize: 12 }}
                          onClick={() => setDraft((prev) => (prev ? `${prev.trimEnd()} @${b.handle} ` : `@${b.handle} `))}
                        >
                          <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: b.avatar_color || "#7C3AED", marginRight: 4 }} />
                          @{b.handle}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="msg-compose">
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") sendImMsg();
                      }}
                      placeholder="输入消息，键入 @argi / @analyst / @coder / @writer 唤醒机器人..."
                      aria-label="输入群聊消息"
                      disabled={imSending}
                    />
                    <button type="button" className="way-btn way-btn-primary" onClick={sendImMsg} disabled={imSending}>
                      <Send size={14} />
                      {imSending ? "回复中" : "发送"}
                    </button>
                  </div>
                </div>
              </>
            ) : !currentCircle ? (
              <div className="msg-thread-empty">选一个会话</div>
            ) : (
              <>
                <header className="msg-thread-head">
                  <div>
                    <b>{sel.kind === "group" ? currentCfg?.imGroup : `与 ${providerLabel(normalize(currentCircle.provider), currentCircle)}`}</b>
                    <span>{sel.kind === "group" ? "Argi IM · 圈子群" : "站内私信"}</span>
                  </div>
                  <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(currentCircle.route)}>
                    打开圈子
                  </button>
                </header>

                {sel.kind === "group" ? (
                  <div className="msg-body">
                    <div className="msg-sys">
                      <b>你已加入「{currentCfg?.imGroup}」</b>
                      <span>
                        群消息由 Argi IM 承载；圈子页的更新与活动通知也会同步到这里。圈规由主理人维护。
                      </span>
                    </div>
                    <div className="msg-sys quiet">
                      <b>圈规</b>
                      <span>{currentCfg?.hostNote || "由主理人维护。"}</span>
                    </div>
                    {currentCfg?.external ? (
                      <div className="msg-sys quiet">
                        <b>
                          {currentCfg.external.channel} · {currentCfg.external.name}
                        </b>
                        <span>{currentCfg.external.how}</span>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="msg-body">
                    {dmList.map((m) => (
                      <div key={m.id} className="msg-bubble mine">
                        {m.text}
                      </div>
                    ))}
                    <div className="msg-compose">
                      {remaining > 0 ? (
                        <>
                          <input
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") sendLegacyDm();
                            }}
                            placeholder="输入消息"
                            aria-label="输入消息"
                          />
                          <button type="button" className="way-btn way-btn-primary" onClick={sendLegacyDm}>
                            <Send size={14} />
                            发送
                          </button>
                        </>
                      ) : (
                        <p className="msg-limit">未加入圈子最多发送 3 条，你已用完；加入后可继续联系主理人。</p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
