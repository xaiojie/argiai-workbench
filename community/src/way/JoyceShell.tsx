import React from "react";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Briefcase,
  ChevronRight,
  LayoutGrid,
  Loader2,
  Lock,
  MessagesSquare,
  Moon,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Sun,
  UserRound,
} from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { MODULE_LABEL } from "./wayLang";
import type { Nav } from "./WayBits";
import { OpsPanel } from "./Ops";
import { consumeOpsUnlockFromUrl, isOpsUnlocked } from "./wayOpsGate";
import { BrandMark } from "./BrandMark";
import { NAV_ITEMS } from "./wayNav";
import { useUiLang, useUiTheme } from "./i18n";
import { openWorkbench, startCommunityChat, workbenchUrl } from "./workbenchBridge";
import { CommunityMarkdown } from "./CommunityMarkdown";
import { SmoothTypewriter } from "./smoothTypewriter";

/* Joyce 式三栏工作区（参考小蓝云 V0.4 PRD 的壳层约定）：
   左栏 = 唯一模块级导航；中栏 = 主链长页；右栏 = Argi 助理（只建议、不代办）。
   助理不用时自动收起，也可用明确的按钮手工收起/展开。
   v8.18：一级导航改用共享源 wayNav.tsx，与浏览模式（WayShell）同一份。 */

const L1 = NAV_ITEMS;

const SUGGESTIONS: Record<string, { label: string; route: string }[]> = {
  home: [
    { label: "看今天的阿吉观察", route: "/community/daily" },
    { label: "本周有什么活动", route: "/community/events" },
    { label: "找感兴趣的圈子", route: "/community/circles" },
  ],
  learning: [
    { label: "找一门入门课", route: "/learning/courses" },
    { label: "看看讲师都有谁", route: "/learning/instructors" },
    { label: "了解共学安排", route: "/learning/co-learning" },
  ],
  capabilities: [
    { label: "找一件趁手的工具", route: "/capabilities/tools" },
    { label: "去圈子找同好", route: "/community/circles" },
    { label: "看看工作流模板", route: "/capabilities/workflows" },
  ],
  creation: [
    { label: "看最新作品", route: "/creation/works" },
    { label: "参加创作月赛", route: "/creation/contests" },
    { label: "认识活跃作者", route: "/creation/authors" },
  ],
  hardware: [
    { label: "对比两款产品", route: "/hardware/compare" },
    { label: "看真实测评", route: "/hardware/reviews" },
    { label: "咨询厂商", route: "/hardware/consultation" },
  ],
  community: [
    { label: "看今天的阿吉观察", route: "/community/daily" },
    { label: "找感兴趣的圈子", route: "/community/circles" },
    { label: "看看点将台机会", route: "/community/opportunities" },
  ],
  profile: [
    { label: "继续上次学习", route: "/profile/learning" },
    { label: "管理我的授权", route: "/profile/settings" },
    { label: "查看我的报名", route: "/profile/learning" },
  ],
};

const AI_IDLE_MS = 120_000; // 120 秒无互动自动收起（对话流式输出中不收起）

interface ChatItem {
  id: string;
  role: "ai" | "me";
  text: string;
  streaming?: boolean;
  toolHint?: string;
  approvalTitle?: string;
}

export function JoyceShell({
  children,
  currentPath,
  module,
  onNavigate,
  isLoggedIn,
  authSubject,
  onLogin,
  onAuthExpired,
  onSwitchLayout,
}: {
  children: React.ReactNode;
  currentPath: string;
  module?: V2Module;
  onNavigate: Nav;
  isLoggedIn: boolean;
  authSubject?: string;
  onLogin: () => void;
  onAuthExpired?: () => void;
  onSwitchLayout: () => void;
}) {
  const [q, setQ] = React.useState("");
  const [chat, setChat] = React.useState<ChatItem[]>([
    {
      id: "welcome",
      role: "ai",
      text: "你好，我是 Argi 智能助理。我已接入真实工作台内核，可结合你当前浏览的社区页面实时解答、分析对比或起草方案，并随时一键转到完整工作台继续处理。",
    },
  ]);
  const [draft, setDraft] = React.useState("");
  const draftRef = React.useRef("");
  const [aiTab, setAiTab] = React.useState<"ask" | "ops">("ask");
  const [streaming, setStreaming] = React.useState(false);
  const streamingRef = React.useRef(false);
  const [activeSessionId, setActiveSessionId] = React.useState<string>("");
  const stopRef = React.useRef<(() => void) | null>(null);
  const msgsEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    streamingRef.current = streaming;
  }, [streaming]);

  React.useEffect(() => {
    return () => {
      stopRef.current?.();
    };
  }, []);

  React.useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat]);

  /* 运营 tab 仅对本机已解锁者可见（?ops=1 解锁；正式环境换成账号角色判断） */
  const [opsOpen, setOpsOpen] = React.useState(() => isOpsUnlocked());
  React.useEffect(() => {
    setOpsOpen(consumeOpsUnlockFromUrl());
  }, [currentPath]);

  /* 助理开合：宽屏默认展开；窄屏默认收起（否则悬浮抽屉会盖住正文） */
  const [aiOpen, setAiOpen] = React.useState(
    () => typeof window === "undefined" || window.innerWidth > 1180,
  );
  const idleTimer = React.useRef<number | undefined>(undefined);

  /* ≤1180 时右栏是覆盖式抽屉：必须按对话框语义管理（Esc 关闭、焦点进入面板） */
  const narrow = typeof window !== "undefined" && window.innerWidth <= 1180;
  const panelRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!aiOpen || !narrow) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAiOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aiOpen, narrow]);

  const armIdle = React.useCallback(() => {
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      /* 流式回答中或正在写字时不要自动收起 */
      if (streamingRef.current || draftRef.current.trim()) {
        armIdle();
        return;
      }
      /* 输入框正在聚焦（在想措辞但还没打字）时也不要收起 */
      if (panelRef.current?.contains(document.activeElement)) {
        armIdle();
        return;
      }
      setAiOpen(false);
    }, AI_IDLE_MS);
  }, []);

  React.useEffect(() => {
    armIdle();
    return () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
    };
  }, [currentPath, armIdle]);

  const ctxKey = module ?? "home";
  const ctxLabel = module ? MODULE_LABEL[module] : "阿吉社区";
  const suggestions = SUGGESTIONS[ctxKey] ?? SUGGESTIONS.home;
  /* v8.38：主题与语言（吸收原 UI 能力） */
  const { lang, setLang, t } = useUiLang();
  const { theme, toggle: toggleTheme } = useUiTheme();

  const send = async () => {
    const text = draft.trim();
    if (!text || streaming) return;
    if (!isLoggedIn) {
      openWorkbench({ ask: text, next: currentPath });
      return;
    }

    const userId = `u-${Date.now()}`;
    const aiId = `a-${Date.now()}`;
    setChat((c) => [
      ...c,
      { id: userId, role: "me", text },
      { id: aiId, role: "ai", text: "", streaming: true },
    ]);
    setDraft("");
    draftRef.current = "";
    setStreaming(true);
    armIdle();

    const writer = new SmoothTypewriter({
      onUpdate: (visible) => {
        setChat((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: visible, streaming: true } : m)));
        window.requestAnimationFrame(() => msgsEndRef.current?.scrollIntoView({ behavior: "auto" }));
      },
      onDone: (full) => {
        stopRef.current = null;
        setStreaming(false);
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? { ...m, toolHint: undefined, streaming: false, text: full || "已完成回复。" }
              : m,
          ),
        );
        armIdle();
      },
    });

    try {
      const handle = await startCommunityChat(text, ctxLabel, currentPath, {
        onDelta: (chunk) => {
          writer.push(chunk);
        },
        onTool: (tool, phase) => {
          setChat((prev) =>
            prev.map((m) =>
              m.id === aiId
                ? { ...m, toolHint: phase === "started" ? `正在调用 ${tool}…` : undefined }
                : m,
            ),
          );
        },
        onConfirmation: (title) => {
          setChat((prev) =>
            prev.map((m) => (m.id === aiId ? { ...m, approvalTitle: title } : m)),
          );
        },
        onEnd: () => {
          writer.finish();
        },
        onError: (msg, unauthorized) => {
          stopRef.current = null;
          writer.cancel();
          setStreaming(false);
          if (unauthorized) onAuthExpired?.();
          setChat((prev) =>
            prev.map((m) =>
              m.id === aiId
                ? {
                    ...m,
                    toolHint: undefined,
                    streaming: false,
                    text: writer.fullText ? `${writer.fullText}\n⚠️ ${msg}` : `⚠️ ${msg}`,
                  }
                : m,
            ),
          );
        },
      });
      setActiveSessionId(handle.sessionId);
      stopRef.current = () => {
        handle.stop();
        writer.flushNow();
        writer.cancel();
        setStreaming(false);
        setChat((prev) => prev.map((m) => (m.id === aiId ? { ...m, streaming: false, toolHint: undefined } : m)));
      };
    } catch (err: any) {
      writer.cancel();
      setStreaming(false);
      if (err?.status === 402 || String(err?.message || "").includes("积分")) {
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? {
                  ...m,
                  streaming: false,
                  text: `⚠️ ${err?.message || "积分余额不足"} — [点击前往工作台积分充值中心](/workbench/?tab=profile&sub=billing)`,
                }
              : m,
          ),
        );
      } else if (err?.status === 401) {
        onAuthExpired?.();
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? { ...m, streaming: false, text: "登录状态已过期，请前往工作台重新登录后继续对话。" }
              : m,
          ),
        );
      } else {
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? { ...m, streaming: false, text: `⚠️ ${err?.message || "发送失败，请稍后重试。"}` }
              : m,
          ),
        );
      }
    }
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const key = q.trim();
    if (!key) return;
    /* v8.18：全站搜索（G01）——不再把所有查询都送进课程列表 */
    onNavigate(`/search?q=${encodeURIComponent(key)}`);
  };

  return (
    <div className="way-root joyce-root" data-theme={theme}>
      <a className="way-skip" href="#main">
        {t("跳到主要内容")}
      </a>
      {/* 左栏：唯一模块级导航 */}
      <aside className="joyce-left">
        <a
          className="way-logo"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("/");
          }}
        >
          <BrandMark />
        </a>

        <nav className="joyce-menu">
          {L1.map((n) => (
            <a
              key={n.route}
              href={n.route}
              aria-current={module && n.module === module ? "page" : currentPath === n.route ? "page" : undefined}
              className={module && n.module === module ? "on" : currentPath === n.route ? "on" : ""}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(n.route);
              }}
            >
              {n.icon}
              <span className="label">{t(n.label)}</span>
            </a>
          ))}
          <div className="joyce-div" />
          <a
            href="/workbench/"
            className="joyce-wb-nav"
            title="进入 ArgiAI 完整智能工作台"
          >
            <Sparkles size={16} />
            <span className="label">{t("AI 工作台")}</span>
          </a>
          <a
            href="/im/"
            className="joyce-wb-nav"
            title="打开 Argi IM 独立端（企业单聊 · 群聊 · 数字员工协作）"
          >
            <MessagesSquare size={16} />
            <span className="label">{t("Argi IM")}</span>
          </a>
          <a
            href="/lanyun/"
            className="joyce-wb-nav"
            title="进入小蓝云 AI（真人专业服务与协作网络）"
          >
            <Briefcase size={16} />
            <span className="label">{t("小蓝云 AI")}</span>
          </a>
          <a
            href="/profile/overview"
            aria-current={module === "profile" ? "page" : undefined}
            className={module === "profile" ? "on" : ""}
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/profile/overview");
            }}
          >
            <UserRound size={16} />
            <span className="label">{t("个人中心")}</span>
          </a>
        </nav>

        <div className="joyce-foot">
          {/* v8.38：主题与语言切换 */}
          <button type="button" className="joyce-switch" onClick={toggleTheme} title={t("切换深浅色主题")}>
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            <span className="label">{theme === "dark" ? "浅色" : "深色"}</span>
          </button>
          <button
            type="button"
            data-no-i18n="true"
            className="joyce-switch"
            onClick={() => setLang(lang === "zh" ? "ja" : lang === "ja" ? "en" : "zh")}
            title={t("切换语言")}
          >
            <span className="label">{lang === "zh" ? "中文" : lang === "ja" ? "日本語" : "EN"}</span>
          </button>
          <button type="button" className="joyce-switch" onClick={onSwitchLayout} title={t("切换回浏览模式")}>
            <LayoutGrid size={14} />
            <span className="label">{t("浏览模式")}</span>
          </button>
          {isLoggedIn ? (
            <button type="button" className="joyce-switch" onClick={() => onNavigate("/profile/overview")}>
              <UserRound size={14} />
              <span className="label">{authSubject || "已登录"}</span>
            </button>
          ) : (
            <button type="button" className="joyce-switch" onClick={onLogin}>
              <UserRound size={14} />
              <span className="label">登录</span>
            </button>
          )}
        </div>
      </aside>

      {/* 中栏：主链长页 */}
      <div className="joyce-center">
        <div className="joyce-top">
          <form onSubmit={submitSearch}>
            <input
              id="joyce-search"
              aria-label="站内搜索"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索课程、工具、活动…"
            />
          </form>
          {/* v8.17：撤掉全局「发布内容」——发布入口跟随板块与权限 */}
        </div>
        <main className="joyce-body" id="main" tabIndex={-1}>{children}</main>
      </div>

      {/* 右栏：Argi 助理（展开态） */}
      {aiOpen && narrow ? (
        <div className="joyce-scrim" onClick={() => setAiOpen(false)} aria-hidden="true" />
      ) : null}
      {aiOpen ? (
        <aside
          className="joyce-right"
          role={narrow ? "dialog" : undefined}
          aria-modal={narrow ? true : undefined}
          aria-label="Argi 助理"
          tabIndex={narrow ? -1 : undefined}
          ref={panelRef}
        >
          <div className="head">
            <Bot size={17} style={{ color: "var(--w-purple)", flex: "none" }} />
            <b>Argi 助理</b>
            <span className="ctx-chip">{ctxLabel}</span>
            <button
              type="button"
              className="joyce-ai-toggle"
              title="收起助理"
              aria-label="收起助理"
              onClick={() => setAiOpen(false)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <div className="joyce-tabs">
            <button
              type="button"
              className={aiTab === "ask" ? "on" : ""}
              onClick={() => setAiTab("ask")}
            >
              <Bot size={13} />
              问我
            </button>
            {opsOpen && (
              <button
                type="button"
                className={aiTab === "ops" ? "on" : ""}
                onClick={() => {
                  setAiTab("ops");
                  armIdle();
                }}
              >
                <Activity size={13} />
                运营
              </button>
            )}
          </div>

          {aiTab === "ask" ? (
            <div className="joyce-ask">
              <div className="argi-drawer-slogan">
                <b>陪你把想法理清楚</b>
                <span>当方向还不明确时，先聊一聊，再找到适合自己的路径。</span>
              </div>
              <div className="joyce-ctx-bar">
                <span>当前浏览：{ctxLabel}</span>
                <a
                  href={workbenchUrl(
                    activeSessionId
                      ? { sessionId: activeSessionId }
                      : draft.trim()
                        ? { ask: draft.trim() }
                        : undefined,
                  )}
                  className="joyce-wb-link"
                  title="在完整 AI 工作台继续当前对话"
                >
                  <span>进工作台</span>
                  <ArrowUpRight size={13} />
                </a>
              </div>
              <div className="joyce-chips">
                {suggestions.map((s) => (
                  <button
                    key={s.route}
                    type="button"
                    onClick={() => {
                      onNavigate(s.route);
                      armIdle();
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {!isLoggedIn ? (
                <div className="joyce-msgs">
                  <div className="joyce-auth-card">
                    <div className="joyce-auth-head">
                      <Lock size={15} />
                      <span>登录后启用真实 Argi 助理</span>
                    </div>
                    <p>
                      你现在可以自由浏览阿吉社区全部内容；登录工作台账号后，即可在这里直接与真实 AI 助理流式对话、调用工具，并一键同步到工作台继续深度处理。
                    </p>
                    <button
                      type="button"
                      className="way-btn way-btn-purple"
                      onClick={() => openWorkbench({ next: currentPath })}
                    >
                      <Sparkles size={14} />
                      <span>前往工作台登录</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="joyce-msgs">
                    {chat.map((m) => (
                      <div key={m.id} className={`joyce-msg ${m.role}`}>
                        {m.role === "ai" ? (
                          m.text ? (
                            <CommunityMarkdown content={m.text} streaming={Boolean(m.streaming)} />
                          ) : (
                            <span style={{ opacity: 0.78 }}>
                              思考中
                              <span className="argi-stream-caret" aria-hidden="true" />
                            </span>
                          )
                        ) : (
                          m.text
                        )}
                        {m.toolHint ? (
                          <div className="joyce-status">
                            <Loader2 size={12} className="way-spin" />
                            <span>{m.toolHint}</span>
                          </div>
                        ) : null}
                        {m.approvalTitle ? (
                          <div className="joyce-approval-alert">
                            <ShieldAlert size={13} />
                            <span>触发安全确认门：{m.approvalTitle}</span>
                            <a
                              href={workbenchUrl(activeSessionId ? { sessionId: activeSessionId } : undefined)}
                              className="joyce-wb-link"
                            >
                              去工作台审批
                            </a>
                          </div>
                        ) : null}
                      </div>
                    ))}
                    <div ref={msgsEndRef} />
                  </div>
                  <form
                    className="joyce-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send();
                    }}
                  >
                    <input
                      value={draft}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        draftRef.current = e.target.value;
                        armIdle();
                      }}
                      onFocus={armIdle}
                      disabled={streaming}
                      placeholder="问问当前页面内容，或让助理帮分析…"
                    />
                    {streaming ? (
                      <button
                        type="button"
                        className="way-btn way-btn-ghost"
                        aria-label="停止"
                        title="停止生成"
                        onClick={() => stopRef.current?.()}
                      >
                        <Square size={14} />
                      </button>
                    ) : (
                      <button type="submit" className="way-btn way-btn-purple" aria-label="发送">
                        <Send size={15} />
                      </button>
                    )}
                  </form>
                  <div className="joyce-note">
                    {activeSessionId ? (
                      <a href={workbenchUrl({ sessionId: activeSessionId })} className="joyce-wb-link">
                        已同步工作台会话 · 点此在完整工作台继续 →
                      </a>
                    ) : (
                      "已接入真实 AI 助理 · 高危动作均经安全确认门"
                    )}
                  </div>
                </>
              )}
            </div>
          ) : aiTab === "ops" && opsOpen ? (
            <div className="joyce-ops">
              <OpsPanel onNavigate={onNavigate} />
            </div>
          ) : null}
        </aside>
      ) : (
        /* 收起态：右缘一条明显的竖向把手，点击展开 */
        <button
          type="button"
          className="joyce-ai-rail"
          title="展开 Argi 助理"
          aria-label="展开 Argi 助理"
          onClick={() => {
            setAiOpen(true);
            armIdle();
          }}
        >
          <Bot size={16} />
          <span className="vlabel">Argi 助理</span>
        </button>
      )}
    </div>
  );
}
