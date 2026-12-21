import React from "react";
import { ArrowLeft, MessageSquare, Send, Users } from "lucide-react";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { circleJoinOf } from "../data/circleJoin";
import { providerLabel } from "../data/dataNature";
import { circleStateOf, dmMessages, dmRemaining, sendDm } from "../data/circleStore";
import { normalize } from "./wayLang";
import type { Nav } from "./WayBits";

/* ============================================================
   消息（v8.30 原型）
   - 已加入的圈子：对应的 Argi IM 圈子群出现在这里
   - 主理人私信：来自圈子详情的「联系主理人」
   - 会话内容只存本机；正式版接 Argi IM，界面结构与调用点不变
   ============================================================ */

type Thread =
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
  const initial = params.get("circle");
  const [sel, setSel] = React.useState<Thread | null>(() =>
    initial ? { kind: "group", slug: initial } : null,
  );
  const [tick, setTick] = React.useState(0);
  const [draft, setDraft] = React.useState("");

  const joined = circles.filter((it) => circleStateOf(slugOf(it.route)) === "member");
  const dmThreads = circles.filter((it) => dmMessages(slugOf(it.route)).length > 0);
  const all = React.useMemo(() => {
    const map = new Map<string, V2CatalogItem>();
    [...joined, ...dmThreads, ...circles].forEach((it) => map.set(slugOf(it.route), it));
    return map;
  }, [circles, joined, dmThreads]);

  const current = sel ? all.get(sel.slug) : undefined;
  const currentCfg = sel ? circleJoinOf(sel.slug) : null;
  const dmList = sel ? dmMessages(sel.slug) : [];
  const remaining = sel ? dmRemaining(sel.slug) : 0;
  void tick;

  const send = () => {
    if (!sel) return;
    const r = sendDm(sel.slug, draft);
    if (!r.ok) return;
    setDraft("");
    setTick((n) => n + 1);
  };

  const row = (t: Thread, title: string, sub: string, meta: string) => {
    const active = sel?.kind === t.kind && sel?.slug === t.slug;
    return (
      <button
        key={`${t.kind}-${t.slug}`}
        type="button"
        className={`msg-row${active ? " on" : ""}`}
        onClick={() => setSel(t)}
      >
        <span className={`msg-ico ${t.kind}`}>{t.kind === "group" ? <Users size={15} /> : <MessageSquare size={15} />}</span>
        <span className="msg-row-txt">
          <b>{title}</b>
          <span>{sub}</span>
        </span>
        <span className="msg-row-meta">{meta}</span>
      </button>
    );
  };

  return (
    <div className="way-wrap">
      <div className="way-detail msg-page">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/")}>
            <ArrowLeft size={15} />
            首页
          </button>
        </div>

        <h1 className="msg-title">消息</h1>
        <p className="msg-sub">圈子群与主理人私信都在这里。</p>

        <div className="msg-grid">
          <aside className="msg-list">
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

            {!joined.length && !dmThreads.length ? (
              <div className="msg-empty">
                <b>还没有消息</b>
                <p>加入圈子后，对应的圈子群会出现在这里。</p>
                <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/circles")}>
                  去看圈子
                </button>
              </div>
            ) : null}
          </aside>

          <section className="msg-thread">
            {!current || !sel ? (
              <div className="msg-thread-empty">选一个会话</div>
            ) : (
              <>
                <header className="msg-thread-head">
                  <div>
                    <b>{sel.kind === "group" ? currentCfg?.imGroup : `与 ${providerLabel(normalize(current.provider), current)}`}</b>
                    <span>{sel.kind === "group" ? "Argi IM · 圈子群" : "站内私信"}</span>
                  </div>
                  <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(current.route)}>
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
                              if (e.key === "Enter") send();
                            }}
                            placeholder="输入消息"
                            aria-label="输入消息"
                          />
                          <button type="button" className="way-btn way-btn-primary" onClick={send}>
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
