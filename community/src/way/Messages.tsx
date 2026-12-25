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
  streamImChannelMessage,
  workbenchUrl,
} from "./workbenchBridge";
import { CommunityMarkdown } from "./CommunityMarkdown";
import { BotRoleAvatar } from "./BrandIcons";
import { SmoothTypewriter } from "./smoothTypewriter";

interface LiveCommunityBot {
  tempId: string;
  handle: string;
  name: string;
  content: string;
}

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
  const [liveBots, setLiveBots] = React.useState<LiveCommunityBot[]>([]);
  const [imSending, setImSending] = React.useState(false);
  const [imError, setImError] = React.useState("");
  const [notifications, setNotifications] = React.useState<any[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  const stopImStreamRef = React.useRef<(() => void) | null>(null);
  const writersRef = React.useRef<Map<string, SmoothTypewriter>>(new Map());
  const pendingBotDoneRef = React.useRef<Map<string, any>>(new Map());
  const imBodyRef = React.useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = React.useRef<boolean>(true);
  const activeSlugRef = React.useRef<string>("");
  activeSlugRef.current = sel?.kind === "im" ? sel.slug : "";

  const scrollImBottom = () => {
    const el = imBodyRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  };

  const cleanupImStream = React.useCallback(() => {
    stopImStreamRef.current?.();
    stopImStreamRef.current = null;
    writersRef.current.forEach((w) => w.cancel());
    writersRef.current.clear();
    pendingBotDoneRef.current.clear();
    setLiveBots([]);
    setImSending(false);
  }, []);

  React.useEffect(() => () => cleanupImStream(), [cleanupImStream]);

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
    cleanupImStream();
    if (sel?.kind !== "im") return;
    setImError("");
    const slug = sel.slug;
    fetchImMessages(slug)
      .then((list) => {
        if (activeSlugRef.current !== slug) return;
        setImMessages(list);
        isNearBottomRef.current = true;
        window.requestAnimationFrame(scrollImBottom);
      })
      .catch((err: any) => setImError(err?.message || "加载群消息失败"));
  }, [sel, cleanupImStream]);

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

  const sendImMsg = () => {
    if (!sel || sel.kind !== "im" || !draft.trim() || imSending) return;
    const text = draft.trim();
    const targetSlug = sel.slug;
    const optimisticKey = `cm-user-${Date.now()}`;
    const optimisticUser = {
      id: optimisticKey,
      _clientKey: optimisticKey,
      sender_type: "user",
      sender_name: "我",
      content: text,
      created_at: new Date().toISOString(),
    };

    setDraft("");
    setImSending(true);
    setImError("");
    isNearBottomRef.current = true;
    setImMessages((prev) => [...prev, optimisticUser]);
    window.requestAnimationFrame(scrollImBottom);

    let pendingCount = 0;
    let streamEnded = false;

    const tryRelease = () => {
      if (streamEnded && pendingCount <= 0) {
        stopImStreamRef.current = null;
        setImSending(false);
        loadLiveData();
      }
    };

    const commitBot = (tempId: string, msg?: any) => {
      writersRef.current.get(tempId)?.cancel();
      writersRef.current.delete(tempId);
      pendingBotDoneRef.current.delete(tempId);
      setLiveBots((prev) => prev.filter((b) => b.tempId !== tempId));
      if (msg) {
        setImMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, { ...msg, _clientKey: tempId }];
        });
      }
      pendingCount = Math.max(0, pendingCount - 1);
      window.requestAnimationFrame(scrollImBottom);
      tryRelease();
    };

    stopImStreamRef.current = streamImChannelMessage(targetSlug, text, {
      onUserMessage: (persisted) => {
        if (activeSlugRef.current !== targetSlug || !persisted) return;
        setImMessages((prev) =>
          prev.map((m) => (m.id === optimisticKey ? { ...persisted, _clientKey: optimisticKey } : m)),
        );
      },
      onBotStart: (info) => {
        if (activeSlugRef.current !== targetSlug) return;
        pendingCount += 1;
        setLiveBots((prev) =>
          prev.some((b) => b.tempId === info.temp_id)
            ? prev
            : [...prev, { tempId: info.temp_id, handle: info.handle, name: info.name, content: "" }],
        );
        const writer = new SmoothTypewriter({
          onUpdate: (visible) => {
            if (activeSlugRef.current !== targetSlug) return;
            setLiveBots((prev) =>
              prev.map((b) => (b.tempId === info.temp_id ? { ...b, content: visible } : b)),
            );
            window.requestAnimationFrame(scrollImBottom);
          },
          onDone: () => {
            commitBot(info.temp_id, pendingBotDoneRef.current.get(info.temp_id));
          },
        });
        writersRef.current.set(info.temp_id, writer);
        window.requestAnimationFrame(scrollImBottom);
      },
      onBotDelta: (info) => {
        if (activeSlugRef.current !== targetSlug) return;
        writersRef.current.get(info.temp_id)?.push(info.text);
      },
      onBotDone: (info) => {
        if (activeSlugRef.current !== targetSlug) return;
        pendingBotDoneRef.current.set(info.temp_id, info.message);
        const w = writersRef.current.get(info.temp_id);
        if (w) {
          if (!w.fullText && info.message?.content) w.push(String(info.message.content));
          w.finish();
        } else {
          commitBot(info.temp_id, info.message);
        }
      },
      onEnd: () => {
        if (activeSlugRef.current !== targetSlug) return;
        streamEnded = true;
        tryRelease();
      },
      onError: (msg) => {
        if (activeSlugRef.current !== targetSlug) return;
        setImError(msg || "发送失败");
        cleanupImStream();
      },
    });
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

        <p className="way-brandmark" style={{ marginTop: 8, marginBottom: 4 }}>Argi · 消息中心</p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 className="msg-title">让对话继续发生</h1>
            <p className="msg-sub">你关心的人和事，有了回应，就从这里继续。</p>
          </div>
          <a
            className="way-btn way-btn-primary"
            href="/im/"
            style={{ color: "#fff", textDecoration: "none" }}
            title="在 Argi IM 独立端与同事、好友和数字员工协作"
          >
            打开 Argi IM 独立端
            <ArrowUpRight size={14} />
          </a>
        </div>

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
                        <CommunityMarkdown content={String(n.body || "")} highlightMentions />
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
                    <span>Argi IM · 支持 @ 唤醒数字员工并「转为工作」</span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <a
                      className="way-btn way-btn-primary"
                      href={`/im/?channel=${encodeURIComponent(sel.slug)}`}
                      style={{ color: "#fff", textDecoration: "none" }}
                    >
                      在 Argi IM 打开
                      <ArrowUpRight size={14} />
                    </a>
                    <a className="way-btn way-btn-ghost" href={workbenchUrl({ tab: "im", channel: sel.slug })} style={{ textDecoration: "none" }}>
                      去工作台
                    </a>
                  </div>
                </header>
                <div
                  className="msg-body"
                  ref={imBodyRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
                  }}
                >
                  {imMessages.length === 0 && liveBots.length === 0 ? (
                    <div className="msg-sys">
                      <b>多机器人协作群已就绪</b>
                      <span>试试发送 `@argi 总结今日工作重点` 或 `@analyst 梳理核心指标`，机器人将直接在此群实时流式回复。</span>
                    </div>
                  ) : (
                    <>
                      {imMessages.filter(Boolean).map((m) => {
                        const st = m.sender_type || "user";
                        const isBot = st === "bot" || st === "cron" || st === "system";
                        return (
                          <div
                            key={m._clientKey || m.id}
                            className={`msg-bubble${isBot ? "" : " mine"}`}
                          >
                            <div style={{ fontSize: 11, opacity: 0.85, marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                              {isBot ? (
                                <BotRoleAvatar
                                  handle={m.meta?.bot_handle || m.sender_id || m.sender_name}
                                  name={m.sender_name}
                                  senderType={st}
                                  size={18}
                                />
                              ) : null}
                              <b>{m.sender_name || "成员"}</b>
                              <span>{String(m.created_at || "").slice(11, 16)}</span>
                            </div>
                            {isBot ? (
                              <CommunityMarkdown content={String(m.content || "")} highlightMentions />
                            ) : (
                              <div>{m.content}</div>
                            )}
                          </div>
                        );
                      })}
                      {liveBots.map((lb) => (
                        <div key={lb.tempId} className="msg-bubble">
                          <div style={{ fontSize: 11, opacity: 0.85, marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                            <BotRoleAvatar handle={lb.handle} name={lb.name} size={18} />
                            <b>{lb.name}</b>
                            <span style={{ color: "var(--w-purple)", fontWeight: 600 }}>实时生成中</span>
                          </div>
                          {lb.content ? (
                            <CommunityMarkdown content={lb.content} streaming highlightMentions />
                          ) : (
                            <span style={{ fontSize: 12.5, opacity: 0.75 }}>
                              正在结合群聊上下文与知识库思考
                              <span className="argi-stream-caret" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                  {imError ? <div className="argi-modal-err">{imError}</div> : null}
                  {imBots.length > 0 ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                      {imBots.slice(0, 6).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="way-btn way-btn-ghost"
                          style={{ padding: "3px 10px 3px 5px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}
                          onClick={() => setDraft((prev) => (prev ? `${prev.trimEnd()} @${b.handle} ` : `@${b.handle} `))}
                        >
                          <BotRoleAvatar handle={b.handle} name={b.name} size={16} />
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
                  <div style={{ display: "flex", gap: 8 }}>
                    {sel.kind === "group" ? (
                      <a
                        className="way-btn way-btn-primary"
                        href={`/im/?source_type=circle&source_id=${encodeURIComponent(sel.slug)}&title=${encodeURIComponent(currentCfg?.imGroup || normalize(currentCircle.title))}`}
                        style={{ color: "#fff", textDecoration: "none" }}
                      >
                        在 Argi IM 打开圈子群
                        <ArrowUpRight size={14} />
                      </a>
                    ) : null}
                    <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(currentCircle.route)}>
                      打开圈子
                    </button>
                  </div>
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
