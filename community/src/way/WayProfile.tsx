import React from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Flame,
  Heart,
  ShieldCheck,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { ItemCard, type Nav } from "./WayBits";
import { normalize } from "./wayLang";
import {
  LEDGER,
  ME,
  POINT_RULES,
  RANKS,
  TODAY_TASKS,
  nextRankOf,
  rankProgress,
} from "./growth";

const LEARNING = [
  {
    title: "动手学深度学习",
    progress: 62,
    next: "第 5 章 · 卷积神经网络",
    route: "/learning/courses/d2l",
  },
  {
    title: "ChatGPT 提示工程短课",
    progress: 28,
    next: "第 3 节 · 迭代式提示",
    route: "/learning/courses/prompt-engineering",
  },
];

const REGISTRATIONS = [
  {
    title: "AI 产品夜 · 第 12 期",
    when: "11 月 14 日 19:30",
    state: "已确认",
    route: "/community/events/product-night",
  },
  {
    title: "Agent 工作流拆解夜",
    when: "11 月 18 日 20:00",
    state: "待确认",
    route: "/community/events/agent-night",
  },
];

const GRANTS = [
  { name: "学习记录 · 用于推荐课程", scope: "站内", on: true },
  { name: "作品署名与公开展示", scope: "公开", on: true },
  { name: "报名信息 · 提供主办方", scope: "单次", on: true },
  { name: "把学习数据用于产品改进", scope: "内部", on: false },
];

type TabId = "overview" | "learning" | "saved" | "creation" | "growth" | "settings";

const TABS: { id: TabId; label: string; root: string; paths: string[] }[] = [
  {
    id: "overview",
    label: "总览",
    root: "/profile/overview",
    paths: ["/profile", "/profile/overview", "/profile/notifications"],
  },
  {
    id: "learning",
    label: "我的学习",
    root: "/profile/learning",
    paths: ["/profile/learning", "/profile/learning-records"],
  },
  {
    id: "saved",
    label: "收藏",
    root: "/profile/favorites",
    paths: ["/profile/favorites", "/profile/tools", "/profile/hardware"],
  },
  {
    id: "creation",
    label: "我的创作",
    root: "/profile/creations",
    paths: ["/profile/creations", "/profile/opportunities", "/profile/resumes"],
  },
  { id: "growth", label: "成长", root: "/profile/growth", paths: ["/profile/growth"] },
  {
    id: "settings",
    label: "设置与授权",
    root: "/profile/settings",
    paths: ["/profile/settings", "/profile/argi-settings", "/profile/authorizations"],
  },
];

const tabOf = (path: string): TabId =>
  TABS.find((t) => t.paths.includes(path))?.id ?? "overview";

/* ---------------- 成长卡（总览顶部） ---------------- */
function GrowthCard({ onNavigate }: { onNavigate: Nav }) {
  const { pct, cur, next, need } = rankProgress(ME.points);
  return (
    <section className="growth-card">
      <div className="gc-left">
        <span className="gc-rank" style={{ background: cur.color }}>
          {cur.name}
        </span>
        <div className="gc-nums">
          <b>{ME.points}</b>
          <span>吉值</span>
        </div>
      </div>
      <div className="gc-mid">
        <div className="gc-bar">
          <i style={{ width: `${pct}%`, background: cur.color }} />
        </div>
        <div className="gc-hint">
          {next ? (
            <>
              再 <b>{need}</b> 吉值升到 <b>{next.name}</b> · 本周已得 {ME.thisWeek}
            </>
          ) : (
            <>已经到最高一阶 · 保持输出就能守住位置</>
          )}
        </div>
      </div>
      <button className="way-btn way-btn-ghost" onClick={() => onNavigate("/profile/growth")}>
        看成长
        <ChevronRight size={14} />
      </button>
    </section>
  );
}

/* ---------------- 成长页 ---------------- */
function GrowthPage({ onNavigate }: { onNavigate: Nav }) {
  const { pct, cur, next, need } = rankProgress(ME.points);
  const curIdx = RANKS.findIndex((r) => r.key === cur.key);
  const doneCount = TODAY_TASKS.filter((t) => t.done).length;

  return (
    <>
      {/* 当前段位 */}
      <section className="growth-hero">
        <div className="gh-rank">
          <span className="gh-badge" style={{ background: cur.color }}>
            {cur.name}
          </span>
          <div>
            <h2>
              {ME.points} <small>吉值</small>
            </h2>
            <p>
              {next ? (
                <>
                  距 <b>{next.name}</b> 还差 <b>{need}</b> 吉值，条件：{next.extra}
                </>
              ) : (
                "已在最高一阶"
              )}
            </p>
          </div>
        </div>
        <div className="gh-bar">
          <i style={{ width: `${pct}%`, background: cur.color }} />
        </div>
        <div className="gh-stats">
          <div>
            <b>{ME.thisWeek}</b>
            <span>本周获得</span>
          </div>
          <div>
            <b>{ME.days}</b>
            <span>加入天数</span>
          </div>
          <div>
            <b>{doneCount}/3</b>
            <span>今日三件事</span>
          </div>
          <div>
            <b>{cur.name}</b>
            <span>当前阶</span>
          </div>
        </div>
      </section>

      {/* 今日三件事 */}
      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            今日三件事
          </h2>
          <span className="sum">做完这三件，今天就不用再刷了</span>
        </div>
        <div className="task-list">
          {TODAY_TASKS.map((t) => (
            <a
              key={t.title}
              className={`task-item${t.done ? " done" : ""}`}
              href={t.route}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(t.route);
              }}
            >
              <span className="tick">{t.done ? <Check size={13} /> : null}</span>
              <div className="ti-main">
                <b>{t.title}</b>
                <span>{t.hint}</span>
              </div>
              <span className="ti-val">+{t.value}</span>
            </a>
          ))}
        </div>
      </section>

      {/* 六阶 */}
      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            吉序六阶
          </h2>
          <span className="sum">吉值够 + 条件成立才晋升；除违规外只涨不跌</span>
        </div>
        <div className="rank-track">
          {RANKS.map((rk, i) => {
            const passed = i < curIdx;
            const active = i === curIdx;
            return (
              <div
                key={rk.key}
                className={`rank-node${passed ? " passed" : ""}${active ? " active" : ""}`}
              >
                <span className="rn-dot" style={{ background: passed || active ? rk.color : "#e2e8f0" }}>
                  {passed ? <Check size={12} /> : i + 1}
                </span>
                <b>{rk.name}</b>
                <span className="rn-min">{rk.min === 0 ? "起点" : rk.min}</span>
                <span className="rn-extra">{rk.extra}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 权益表 */}
      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            每一阶能做什么
          </h2>
          <span className="sum">当前阶高亮，往下看能得到什么</span>
        </div>
        <div className="grant-table">
          {RANKS.map((rk, i) => (
            <div key={rk.key} className={`grant-row${i === curIdx ? " on" : ""}`}>
              <span className="gr-name" style={{ color: rk.color }}>
                {rk.name}
              </span>
              <span className="gr-min">{rk.min === 0 ? "—" : `${rk.min} 吉值`}</span>
              <span className="gr-grant">{rk.grant}</span>
              {i === curIdx ? <span className="gr-now">当前</span> : <span />}
            </div>
          ))}
        </div>
      </section>

      {/* 吉值怎么来 */}
      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            吉值怎么来
          </h2>
          <span className="sum">每项都有日上限或周上限，防止刷分</span>
        </div>
        <div className="rule-table">
          {POINT_RULES.slice(0, 10).map((p) => (
            <div key={p.action} className="rule-row">
              <span className="rr-act">{p.action}</span>
              <span className="rr-where">{p.where}</span>
              <span className="rr-cap">{p.cap}</span>
              <span className="rr-val">+{p.value}</span>
            </div>
          ))}
        </div>
        <p className="rule-note">
          完整 16 项规则将在正式版的帮助中心提供可直达入口；违规扣分单独处理，不与正常获取混在一起。
        </p>
      </section>

      {/* 记录 */}
      <section className="way-zone">
        <div className="way-zone-head">
          <h2>
            <i className="dot" />
            最近获取
          </h2>
          <span className="sum">每一笔都能对上来源</span>
        </div>
        <div className="ledger">
          {LEDGER.map((l) => (
            <div key={l.when + l.what} className="ledger-row">
              <span className="lg-when">{l.when}</span>
              <span className="lg-what">{l.what}</span>
              <span className="lg-from">{l.from}</span>
              <span className="lg-val">+{l.value}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function WayProfile({
  onNavigate,
  favorites,
  currentPath,
  isLoggedIn,
}: {
  onNavigate: Nav;
  favorites: V2CatalogItem[];
  currentPath?: string;
  isLoggedIn?: boolean;
}) {
  const tab = tabOf(currentPath ?? "/profile/overview");
  const onRecords = currentPath === "/profile/learning-records";
  const [grants, setGrants] = React.useState(GRANTS);

  const goTab = (t: (typeof TABS)[number]) => onNavigate(t.root);

  return (
    <div className="way-wrap">
      {/* 访客视角：先给登录入口，不展示别人的记录 */}
      {!isLoggedIn ? (
        <div className="way-info-box" style={{ marginTop: 26, display: "flex", gap: 10, alignItems: "flex-start" }}>
          <ShieldCheck size={16} style={{ flex: "none", marginTop: 2, color: "var(--w-txt-3)" }} />
          <span style={{ fontSize: 13.5, color: "var(--w-txt-2)" }}>
            <b>登录后这里是你自己的记录：</b>学习进度、报名、作品与授权设置都只对本人可见。
          </span>
        </div>
      ) : null}
      <section style={{ padding: "38px 0 0" }}>
        <div className="pf-head">
          <div className="pf-avatar">林</div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1>林夏</h1>
            <p>{ME.title} · 加入 {ME.days} 天</p>
          </div>
          <div className="pf-stats">
            {[
              { k: "学完课程", v: "7" },
              { k: "发布作品", v: "3" },
              { k: "参与活动", v: "12" },
              { k: "吉值", v: String(ME.points) },
            ].map((s) => (
              <div key={s.k}>
                <b>{s.v}</b>
                <span>{s.k}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="way-chips-row" style={{ margin: "18px 0 22px" }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`way-chip${tab === t.id ? " on" : ""}`}
              onClick={() => goTab(t)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {tab === "overview" && (
        <>
          <GrowthCard onNavigate={onNavigate} />

          <section className="way-zone">
            <div className="way-zone-head">
              <h2>
                <i className="dot" />
                继续学习
              </h2>
              <span className="sum">接着上次的进度往下走</span>
            </div>
            <div className="way-grid way-grid-2">
              {LEARNING.map((c) => (
                <a
                  key={c.title}
                  className="way-card"
                  href={c.route}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(c.route);
                  }}
                >
                  <div className="way-card-top">
                    <h3>{c.title}</h3>
                    <span className="way-avatar" style={{ background: "linear-gradient(135deg,#7c3aed,#a855f7)" }}>
                      <BookOpen size={15} />
                    </span>
                  </div>
                  <div className="pf-bar">
                    <i style={{ width: `${c.progress}%` }} />
                  </div>
                  <p style={{ fontSize: 12.5, color: "var(--w-txt-3)" }}>
                    已完成 {c.progress}% · 下一步：{c.next}
                  </p>
                  <div className="way-card-foot">
                    <span className="way-tag">继续</span>
                    <span className="way-arrow">
                      <ArrowRight size={15} />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </section>

          <section className="way-zone">
            <div className="way-zone-head">
              <h2>
                <i className="dot" />
                我的报名
              </h2>
              <span className="sum">共 2 条，全部列出</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {REGISTRATIONS.map((r) => (
                <a
                  key={r.title}
                  className="way-card"
                  href={r.route}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(r.route);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
                >
                  <Calendar size={16} color="var(--w-purple)" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 14.5, fontWeight: 800, margin: 0 }}>{r.title}</h3>
                    <p style={{ fontSize: 12.5, color: "var(--w-txt-3)", margin: "2px 0 0" }}>{r.when}</p>
                  </div>
                  <span className={`way-tag${r.state === "已确认" ? " way-tag-green" : " way-tag-amber"}`}>
                    {r.state}
                  </span>
                </a>
              ))}
            </div>
          </section>

          <section className="way-zone">
            <div className="way-zone-head">
              <h2>
                <i className="dot" />
                最近收藏
              </h2>
              <a
                className="more"
                href="/profile/favorites"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/profile/favorites");
                }}
              >
                全部收藏
                <ArrowRight size={13} />
              </a>
            </div>
            <div className="way-grid">
              {favorites.slice(0, 4).map((it, i) => (
                <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
              ))}
            </div>
          </section>
        </>
      )}

      {tab === "learning" && (
        <>
          {/* v8.18（P02）：学习记录页不再重复学习卡片，明确空态 */}
          {onRecords ? (
            <div className="way-info-box" style={{ marginTop: 8 }}>
              <b>暂无章节级学习记录</b>
              <div style={{ marginTop: 6 }}>开始上课后，这里会显示每节课的时间、章节、完成状态和续学位置。</div>
            </div>
          ) : null}
          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {LEARNING.map((c) => (
              <div key={c.title} className="way-card">
                <div className="way-card-top">
                  <h3>{c.title}</h3>
                  <span className="way-tag">{c.progress}%</span>
                </div>
                <p>下一步：{c.next}</p>
                <div className="way-card-foot">
                  <button className="way-btn way-btn-purple" onClick={() => onNavigate(c.route)}>
                    继续学习
                  </button>
                  {!onRecords ? (
                    <button
                      className="way-btn way-btn-ghost"
                      onClick={() => onNavigate("/profile/learning-records")}
                    >
                      学习记录
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </section>
          <div className="pf-note">
            <ShieldCheck size={15} />
            学习记录默认只有你自己能看。要提供给讲师或招聘方，需要在页面里单独选择用途并确认。
          </div>
        </>
      )}

      {tab === "saved" && (
        <div className="way-grid">
          {favorites.slice(0, 8).map((it, i) => (
            <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
          ))}
        </div>
      )}

      {tab === "creation" && (
        <>
          <section className="way-zone" style={{ marginTop: 0 }}>
            <div className="way-zone-head">
              <h2>
                <i className="dot" />
                我发布的
              </h2>
              <a
                className="more"
                href="/creation/works/submit"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/creation/works/submit");
                }}
              >
                发布新作品
                <ArrowRight size={13} />
              </a>
            </div>
            <div className="way-grid">
              {favorites.slice(0, 3).map((it, i) => (
                <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
              ))}
            </div>
          </section>
          <div className="pf-note">
            <Award size={15} />
            作品通过审核后计入吉值，也会出现在「内容创作」的作品列表里。
          </div>
        </>
      )}

      {tab === "growth" && <GrowthPage onNavigate={onNavigate} />}

      {tab === "settings" && (
        <section>
          <div className="pf-note" style={{ marginTop: 0 }}>
            <ShieldCheck size={15} />
            每一项授权都写明用途和范围，关掉后立即停止使用；清理按这里写明的时限执行。
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
            {grants.map((g, i) => (
              <div
                key={g.name}
                className="way-card"
                style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ fontSize: 14.5, fontWeight: 800, margin: 0 }}>{g.name}</h3>
                  <p style={{ fontSize: 12.5, color: "var(--w-txt-3)", margin: "2px 0 0" }}>
                    范围：{g.scope}
                  </p>
                </div>
                <button
                  className={`way-btn ${g.on ? "way-btn-ghost" : "way-btn-purple"}`}
                  onClick={() =>
                    setGrants((prev) => prev.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))
                  }
                  style={{ display: "inline-flex", gap: 6 }}
                >
                  {g.on ? (
                    <>
                      <Trash2 size={13} />
                      撤回
                    </>
                  ) : (
                    "开启"
                  )}
                </button>
                <span className={`way-tag${g.on ? " way-tag-green" : " way-tag-gray"}`}>
                  {g.on ? "已开启" : "已关闭"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
