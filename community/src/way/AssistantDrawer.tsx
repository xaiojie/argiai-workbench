import React from "react";
import {
  ArrowUpRight,
  Bot,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { MODULE_LABEL } from "./wayLang";
import type { Nav } from "./WayBits";
import { clearCommunitySession, startCommunityChat, uploadCommunityFile, workbenchUrl, type AuthState } from "./workbenchBridge";
import { CommunityMarkdown } from "./CommunityMarkdown";
import { SmoothTypewriter } from "./smoothTypewriter";

const SUGGESTIONS: Record<string, { label: string; prompt: string }[]> = {
  home: [
    { label: "推荐本周值得看的内容", prompt: "请帮我总结阿吉社区首页今天最值得关注的动态和活动方向。" },
    { label: "怎么开始用 AI 工作台", prompt: "介绍一下怎么用 ArgiAI 智能工作台高效处理日常文件和任务。" },
    { label: "帮我规划 AI 学习路径", prompt: "我刚接触 AI，帮我结合社区里的课程和工具规划一条两周入门路线。" },
  ],
  learning: [
    { label: "帮我选一门入门课", prompt: "请对比一下阿吉社区里的 AI 入门课程，给新手推荐最适合先学的一门。" },
    { label: "制定 7 天共学计划", prompt: "帮我制定一份 7 天 AI 提示词与 Agent 实战共学计划。" },
  ],
  capabilities: [
    { label: "主流模型怎么选", prompt: "DeepSeek、Claude、GPT 和 Kimi 分别最适合什么场景？简洁对比一下。" },
    { label: "MCP 和 Skill 的区别", prompt: "用通俗易懂的语言解释一下 AI 工具里 MCP 和 Skill 分别解决什么问题。" },
  ],
  creation: [
    { label: "帮我构思漫剧分镜", prompt: "帮我构思一个 60 秒科幻职场轻喜剧 AI 短片的 4 幕分镜大纲。" },
    { label: "优化我的作品简介", prompt: "写一段吸引人的 AI 创作作品简介模板，适合发布到阿吉社区作品广场。" },
  ],
  hardware: [
    { label: "新手硬件怎么选", prompt: "预算 500 元以内想做 AI 语音/视觉小硬件，树莓派、Jetson 和 ESP32 怎么选？" },
    { label: "具身智能入门建议", prompt: "想了解具身智能与开源机器人二次开发，应该从哪些方向起步？" },
  ],
  community: [
    { label: "推荐活跃圈子", prompt: "帮我推荐几个适合 AI 开发者和产品经理加入的交流圈子方向。" },
    { label: "如何参与共创项目", prompt: "介绍一下在社区里参与开源共创项目的一般流程和建议。" },
  ],
  profile: [
    { label: "回顾我的工作台进展", prompt: "帮我看看当前工作区有哪些文件和记忆，给出今天的工作建议。" },
  ],
};

interface ChatItem {
  id: string;
  role: "ai" | "me";
  text: string;
  files?: string[];
  streaming?: boolean;
  toolHint?: string;
  approvalTitle?: string;
}

const DEFAULT_W = 400;
const MIN_W = 320;
const MAX_W = 640;

export function AssistantDrawer({
  open,
  onClose,
  currentPath,
  module,
  auth,
  onOpenLogin,
  onAuthExpired,
}: {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  module?: V2Module;
  onNavigate?: Nav;
  auth: AuthState;
  onOpenLogin: (hint?: string) => void;
  onAuthExpired: () => void;
}) {
  const [width, setWidth] = React.useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem("argi-drawer-w"));
      return Number.isFinite(saved) && saved >= MIN_W && saved <= MAX_W ? saved : DEFAULT_W;
    } catch {
      return DEFAULT_W;
    }
  });
  const widthRef = React.useRef(width);
  widthRef.current = width;
  const [resizing, setResizing] = React.useState(false);

const WELCOME_MSG: ChatItem = {
  id: "welcome",
  role: "ai",
  text: "你好，我是 Argi 智能助理。我与 AI 工作台实时打通，可以结合你当前浏览的页面解答疑问、对比方案，并随时一键转到完整工作台继续处理。",
};

const DRAWER_CHAT_KEY_PREFIX = "argi_community_drawer_chat_v1_";
const DRAWER_SID_KEY_PREFIX = "argi_community_drawer_sid_v1_";

  const storageScope = auth.authenticated && auth.subject ? auth.subject : "anon";

  const [chat, setChat] = React.useState<ChatItem[]>(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAWER_CHAT_KEY_PREFIX + storageScope);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [WELCOME_MSG];
  });
  const [draft, setDraft] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [activeSessionId, setActiveSessionId] = React.useState(() => {
    try {
      return window.sessionStorage.getItem(DRAWER_SID_KEY_PREFIX + storageScope) || "";
    } catch {
      return "";
    }
  });

  React.useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAWER_CHAT_KEY_PREFIX + storageScope);
      const parsed = raw ? JSON.parse(raw) : null;
      setChat(Array.isArray(parsed) && parsed.length > 0 ? parsed : [WELCOME_MSG]);
      setActiveSessionId(window.sessionStorage.getItem(DRAWER_SID_KEY_PREFIX + storageScope) || "");
    } catch {
      setChat([WELCOME_MSG]);
      setActiveSessionId("");
    }
  }, [storageScope]);

  React.useEffect(() => {
    if (streaming) return;
    try {
      const serializable = chat.slice(-30).map((m) => ({ ...m, streaming: false }));
      window.sessionStorage.setItem(DRAWER_CHAT_KEY_PREFIX + storageScope, JSON.stringify(serializable));
    } catch {
      // ignore
    }
  }, [chat, streaming, storageScope]);

  React.useEffect(() => {
    try {
      if (activeSessionId) {
        window.sessionStorage.setItem(DRAWER_SID_KEY_PREFIX + storageScope, activeSessionId);
      } else {
        window.sessionStorage.removeItem(DRAWER_SID_KEY_PREFIX + storageScope);
      }
    } catch {
      // ignore
    }
  }, [activeSessionId, storageScope]);

  const handleResetChat = () => {
    stopRef.current?.();
    clearCommunitySession();
    setActiveSessionId("");
    setChat([WELCOME_MSG]);
  };
  const stopRef = React.useRef<(() => void) | null>(null);
  const writerRef = React.useRef<SmoothTypewriter | null>(null);
  const bodyRef = React.useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = React.useRef<boolean>(true);
  const endRef = React.useRef<HTMLDivElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [attachedFiles, setAttachedFiles] = React.useState<Array<{ path: string; name: string; note?: string }>>([]);
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [uploadErr, setUploadErr] = React.useState("");
  const [dragOver, setDragOver] = React.useState(false);

  const handleUploadFiles = async (files: File[]) => {
    const picked = files.filter(Boolean).slice(0, 5);
    if (!picked.length) return;
    if (!auth.authenticated) {
      onOpenLogin("登录后即可上传文档或截图给阿吉助理分析。");
      return;
    }
    setUploadingFile(true);
    setUploadErr("");
    try {
      const added: Array<{ path: string; name: string; note?: string }> = [];
      for (const f of picked) {
        const res = await uploadCommunityFile(f, "uploads");
        added.push({ path: res.file.path, name: res.file.name || f.name, note: res.preview?.meta_note });
      }
      setAttachedFiles((prev) => {
        const map = new Map(prev.map((x) => [x.path, x]));
        for (const a of added) map.set(a.path, a);
        return Array.from(map.values());
      });
    } catch (err: any) {
      if (err?.status === 401) {
        onAuthExpired();
        onOpenLogin("登录已过期，请重新登录后再上传文件。");
      } else {
        setUploadErr(err?.message || "文件上传失败");
      }
    } finally {
      setUploadingFile(false);
    }
  };

  const scrollBottom = () => {
    const el = bodyRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  };

  React.useEffect(() => {
    return () => {
      stopRef.current?.();
      writerRef.current?.cancel();
    };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  React.useEffect(() => {
    if (open) window.requestAnimationFrame(scrollBottom);
  }, [chat.length, open]);

  if (!open) return null;

  const ctxKey = module ?? "home";
  const ctxLabel = module ? MODULE_LABEL[module] : "阿吉社区";
  const suggestions = SUGGESTIONS[ctxKey] ?? SUGGESTIONS.home;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    setResizing(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(MAX_W, Math.max(MIN_W, startW + (startX - ev.clientX)));
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      try {
        window.localStorage.setItem("argi-drawer-w", String(widthRef.current));
      } catch {
        // ignore
      }
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const sendPrompt = async (rawText: string) => {
    const refsToSend = attachedFiles.map((f) => f.path);
    const refNames = attachedFiles.map((f) => f.name);
    const text = rawText.trim() || (refsToSend.length > 0 ? "请帮我阅读并分析上传的文件内容。" : "");
    if (!text || streaming) return;
    if (!auth.authenticated) {
      onOpenLogin("登录后即可直接在这里与真实 Argi 智能助理对话，并自动同步至 AI 工作台。");
      return;
    }

    const userId = `u-${Date.now()}`;
    const aiId = `a-${Date.now()}`;
    isNearBottomRef.current = true;
    setChat((c) => [...c, { id: userId, role: "me", text, files: refNames.length ? refNames : undefined }, { id: aiId, role: "ai", text: "", streaming: true }]);
    setDraft("");
    setAttachedFiles([]);
    setUploadErr("");
    setStreaming(true);
    writerRef.current?.cancel();

    const writer = new SmoothTypewriter({
      onUpdate: (visible) => {
        setChat((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: visible, streaming: true } : m)));
        window.requestAnimationFrame(scrollBottom);
      },
      onDone: (full) => {
        stopRef.current = null;
        writerRef.current = null;
        setStreaming(false);
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId ? { ...m, toolHint: undefined, streaming: false, text: full || "已完成回复。" } : m,
          ),
        );
      },
    });
    writerRef.current = writer;

    try {
      const handle = await startCommunityChat(text, ctxLabel, currentPath, {
        onDelta: (chunk) => {
          writer.push(chunk);
        },
        onTool: (tool, phase) => {
          setChat((prev) =>
            prev.map((m) =>
              m.id === aiId ? { ...m, toolHint: phase === "started" ? `正在调用 ${tool}…` : undefined } : m,
            ),
          );
        },
        onConfirmation: (title) => {
          setChat((prev) => prev.map((m) => (m.id === aiId ? { ...m, approvalTitle: title } : m)));
        },
        onEnd: () => {
          writer.finish();
        },
        onError: (msg, unauthorized) => {
          stopRef.current = null;
          writer.cancel();
          writerRef.current = null;
          setStreaming(false);
          if (unauthorized) onAuthExpired();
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
      }, refsToSend);
      setActiveSessionId(handle.sessionId);
      stopRef.current = () => {
        handle.stop();
        writer.flushNow();
        writer.cancel();
        writerRef.current = null;
        setStreaming(false);
        setChat((prev) => prev.map((m) => (m.id === aiId ? { ...m, streaming: false, toolHint: undefined } : m)));
      };
    } catch (err: any) {
      writer.cancel();
      writerRef.current = null;
      setStreaming(false);
      if (err?.status === 401) {
        onAuthExpired();
        onOpenLogin("登录已过期，请重新登录后继续对话。");
      } else {
        setChat((prev) =>
          prev.map((m) =>
            m.id === aiId ? { ...m, streaming: false, text: `⚠️ ${err?.message || "发送失败，请稍后重试。"}` } : m,
          ),
        );
      }
    }
  };

  return (
    <>
      <div className="argi-drawer-scrim" onClick={onClose} aria-hidden="true" />
      <aside
        className="argi-drawer"
        style={{ width }}
        role="dialog"
        aria-label="Argi 智能助理"
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragOver) setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = Array.from(e.dataTransfer.files || []);
          if (dropped.length) void handleUploadFiles(dropped);
        }}
      >
        <div
          className={`argi-drawer-resizer ${resizing ? "active" : ""}`}
          onMouseDown={startResize}
          onDoubleClick={() => setWidth(DEFAULT_W)}
          title="拖拽调整宽度（双击恢复默认）"
        />

        <div className="argi-drawer-head">
          <div className="argi-drawer-title">
            <span className="argi-drawer-bot">
              <Bot size={16} />
            </span>
            <b>Argi 智能助理</b>
            <span className="argi-ctx-pill">{ctxLabel}</span>
          </div>
          <div className="argi-drawer-head-act">
            {chat.length > 1 && !streaming ? (
              <button
                type="button"
                className="argi-drawer-wb-btn"
                onClick={handleResetChat}
                title="清空并开启新对话"
              >
                <span>新对话</span>
              </button>
            ) : null}
            <a
              href={workbenchUrl(
                activeSessionId ? { sessionId: activeSessionId } : draft.trim() ? { ask: draft.trim() } : undefined,
              )}
              className="argi-drawer-wb-btn"
              title="在完整 AI 工作台继续当前对话"
            >
              <span>完整工作台</span>
              <ArrowUpRight size={13} />
            </a>
            <button type="button" className="argi-drawer-close" onClick={onClose} aria-label="收起助理">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="argi-drawer-slogan">
          <b>陪你把想法理清楚</b>
          <span>当方向还不明确时，先聊一聊，再找到适合自己的路径。</span>
        </div>

        <div className="argi-drawer-chips">
          {suggestions.map((s) => (
            <button key={s.label} type="button" onClick={() => sendPrompt(s.prompt)} disabled={streaming}>
              <Sparkles size={11} />
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        {!auth.authenticated ? (
          <div className="argi-drawer-body">
            <div className="joyce-auth-card">
              <div className="joyce-auth-head">
                <Lock size={15} />
                <span>登录后启用真实 Argi 智能助理</span>
              </div>
              <p>
                你现在可以自由浏览阿吉社区全部内容；点击下方登录账号后，即可原页开启真实 AI 流式问答，并与 AI 工作台共享全部会话、文件与记忆。
              </p>
              <button
                type="button"
                className="argi-btn-primary"
                onClick={() => onOpenLogin("登录后即可原页开启 Argi 智能助理，并自动同步 AI 工作台。")}
              >
                <Sparkles size={14} />
                <span>立即登录</span>
              </button>
            </div>
          </div>
        ) : auth.features?.community_assistant === false || auth.features?.chat === false ? (
          <div className="argi-drawer-body">
            <div className="joyce-auth-card">
              <div className="joyce-auth-head">
                <Lock size={15} />
                <span>当前租户未开启社区随行助理</span>
              </div>
              <p>
                所属租户管理员已关闭【阿吉社区随行助理】或【智能对话】能力开关。如需开启，请联系平台或租户管理员调整。
              </p>
            </div>
          </div>
        ) : auth.permissions && auth.permissions.length > 0 && !auth.permissions.includes("*") && !auth.permissions.includes("session.write") ? (
          <div className="argi-drawer-body">
            <div className="joyce-auth-card">
              <div className="joyce-auth-head">
                <Lock size={15} />
                <span>当前账号为只读权限</span>
              </div>
              <p>
                你的账号当前为只读访客角色，可自由浏览阿吉社区与历史记录，但无法发起新的 AI 对话执行。
              </p>
            </div>
          </div>
        ) : (
          <>
            <div
              className="argi-drawer-body"
              ref={bodyRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
              }}
            >
              {chat.map((m) => (
                <div key={m.id} className={`joyce-msg ${m.role}`}>
                  {m.role === "ai" ? (
                    m.text ? (
                      <CommunityMarkdown content={m.text} streaming={Boolean(m.streaming)} />
                    ) : (
                      <span style={{ opacity: 0.78 }}>
                        正在思考并准备回复
                        <span className="argi-stream-caret" aria-hidden="true" />
                      </span>
                    )
                  ) : (
                    <div>
                      {m.files && m.files.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
                          {m.files.map((fn) => (
                            <span
                              key={fn}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                fontSize: 11,
                                padding: "2px 8px",
                                borderRadius: 999,
                                background: "rgba(255,255,255,0.18)",
                              }}
                            >
                              <FileText size={11} />
                              {fn}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <div>{m.text}</div>
                    </div>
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
                        去工作台审批 →
                      </a>
                    </div>
                  ) : null}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {attachedFiles.length > 0 || uploadErr || dragOver ? (
              <div style={{ padding: "6px 12px 0", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                {dragOver ? (
                  <span style={{ fontSize: 11, color: "var(--w-brand, #2563eb)", fontWeight: 600 }}>松开即可上传文件给阿吉助理分析…</span>
                ) : null}
                {attachedFiles.map((f) => (
                  <span
                    key={f.path}
                    title={f.note || f.path}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      padding: "3px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(37,99,235,0.28)",
                      background: "rgba(37,99,235,0.08)",
                      color: "var(--w-brand, #2563eb)",
                      maxWidth: 210,
                    }}
                  >
                    <FileText size={11} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((x) => x.path !== f.path))}
                      style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "inline-flex", color: "inherit" }}
                      aria-label="移除附件"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
                {uploadErr ? <span style={{ fontSize: 11, color: "#dc2626" }}>{uploadErr}</span> : null}
              </div>
            ) : null}

            <form
              className="argi-drawer-input"
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt(draft);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.txt,.md,.csv,.json,.yaml,.yml,.png,.jpg,.jpeg,.webp,.gif,.py,.ts,.tsx,.js,.html,.css,.sql,.log"
                style={{ display: "none" }}
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (chosen.length) void handleUploadFiles(chosen);
                }}
              />
              <button
                type="button"
                disabled={streaming || uploadingFile}
                onClick={() => fileInputRef.current?.click()}
                title="上传文件或图片（支持 PDF/Word/Excel/PPT/截图粘贴）"
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  padding: "4px 6px",
                  display: "inline-flex",
                  alignItems: "center",
                  color: "var(--w-txt-2, #64748b)",
                  flexShrink: 0,
                }}
              >
                {uploadingFile ? <Loader2 size={15} className="way-spin" /> : <Paperclip size={15} />}
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={(e) => {
                  const pasted: File[] = [];
                  for (const item of Array.from(e.clipboardData?.items || [])) {
                    if (item.kind === "file") {
                      const f = item.getAsFile();
                      if (f) pasted.push(f);
                    }
                  }
                  if (pasted.length) {
                    e.preventDefault();
                    void handleUploadFiles(pasted);
                  }
                }}
                disabled={streaming}
                placeholder={`围绕「${ctxLabel}」问点什么，或直接上传/粘贴文件…`}
              />
              {streaming ? (
                <button type="button" className="argi-stop-btn" onClick={() => stopRef.current?.()} title="停止生成">
                  <Square size={13} />
                </button>
              ) : (
                <button type="submit" className="argi-send-btn" disabled={!draft.trim() && attachedFiles.length === 0} aria-label="发送">
                  <Send size={14} />
                </button>
              )}
            </form>

            <div className="argi-drawer-foot">
              {activeSessionId ? (
                <a href={workbenchUrl({ sessionId: activeSessionId })} className="joyce-wb-link">
                  已实时同步工作台会话 · 在完整工作台展开 →
                </a>
              ) : (
                <span>已连接真实 AI 工作台 · 拖拽左边缘可自由调宽</span>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
