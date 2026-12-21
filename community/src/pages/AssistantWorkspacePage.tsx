import React, { useState } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Database,
  FileText,
  Link2,
  LockKeyhole,
  MessageSquareText,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  assistantConsumerApi,
  fallbackInvocation,
  localGrantRef,
  type AssistantContextBinding,
  type AssistantInvocationRequest,
  type AssistantReceiptRef,
} from "../data/assistantConsumerApi";

export type AssistantSourceContext = {
  title: string;
  route: string;
};

type Props = {
  onNavigate: (path: string) => void;
  sourceContext: AssistantSourceContext | null;
};

export default function AssistantWorkspacePage({
  onNavigate,
  sourceContext,
}: Props) {
  const [message, setMessage] = useState("");
  const [sentMessages, setSentMessages] = useState<string[]>([]);
  const [invocations, setInvocations] = useState<AssistantInvocationRequest[]>([]);
  const [lastReceipt, setLastReceipt] = useState<AssistantReceiptRef | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("当前没有正在执行的动作");
  const activeGrant = localGrantRef();
  const currentContext: AssistantContextBinding = sourceContext
    ? {
        space: sourceContext.route.split("/").filter(Boolean)[2] ?? "current",
        objectType: sourceContext.route.split("/").filter(Boolean)[3] ?? "page",
        objectId: sourceContext.route.split("/").filter(Boolean).at(-1) ?? "current",
        objectVersion: 1,
        route: sourceContext.route,
        title: sourceContext.title,
      }
    : {
        space: "assistant",
        objectType: "workspace",
        objectId: "independent-assistant",
        objectVersion: 1,
        route: "/apps/argiai-v8/assistant",
        title: "Argi 助理独立工作区",
      };
  const contextItems = [
    {
      icon: FileText,
      label: "正在看的内容",
      value: sourceContext?.title ?? "未带入页面对象",
    },
    {
      icon: Database,
      label: "可带入内容",
      value: sourceContext ? "本页公开内容＋已授权引用" : "本次对话＋已授权引用",
    },
    { icon: Link2, label: "助理服务", value: "演示接入" },
  ];

  const startNewConversation = () => {
    setMessage("");
    setSentMessages([]);
    setInvocations([]);
    setLastReceipt(null);
    setNotice("已开始新的本次对话");
  };

  const send = async () => {
    const nextMessage = message.trim();
    if (!nextMessage || sending) return;
    setSentMessages((items) => [...items, nextMessage]);
    setMessage("");
    setSending(true);
    setNotice("Argi 正在准备本次结果；高影响动作会停在人工确认前。");
    const input = {
      message: nextMessage,
      contextBinding: currentContext,
      grantRefs: [activeGrant],
      intent: "prepare_application",
      riskLevel: "HIGH_IMPACT" as const,
      idempotencyKey: `v8-assistant-${Date.now()}`,
    };
    try {
      const result = await assistantConsumerApi.invoke(input);
      setInvocations((items) => [result, ...items].slice(0, 5));
      setNotice("已返回准备结果；社区只保存本次回执引用，真实动作仍需你确认。");
    } catch {
      const result = fallbackInvocation(input);
      setInvocations((items) => [result, ...items].slice(0, 5));
      setNotice("助理服务暂未连接，已用演示方式展示同一条协作链。");
    } finally {
      setSending(false);
    }
  };

  const latestInvocation = invocations[0] ?? null;
  const latestAction = latestInvocation?.preparedActions[0] ?? null;
  const latestReceipt = latestInvocation?.receiptRefs[0] ?? null;
  const receiptResultLabel =
    latestReceipt?.result === "PREPARATION_ONLY" ? "仅准备，未执行" : latestReceipt?.result;
  const receiptVerificationLabel =
    latestReceipt?.externalVerification === "NOT_VERIFIED"
      ? "外部结果未核验"
      : latestReceipt?.externalVerification;

  const confirmAction = async () => {
    if (!latestAction || !latestReceipt) return;
    try {
      const receipt = await assistantConsumerApi.confirm(latestAction.id, latestReceipt.id);
      setLastReceipt(receipt);
      setNotice("确认请求已记录；社区仍不会直接执行助理动作。");
    } catch {
      setLastReceipt({
        ...latestReceipt,
        result: "AWAITING_HUMAN_CONFIRMATION",
        externalVerification: "NOT_VERIFIED",
        message: "演示确认已记录；真实执行仍需助理服务和有权人确认。",
        createdAt: new Date().toISOString(),
      });
      setNotice("助理服务暂未连接，已用演示回执展示人工确认边界。");
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <section className="v2-hero relative overflow-hidden border border-white/10 bg-[radial-gradient(circle_at_10%_15%,rgba(20,209,160,.18),transparent_32%),radial-gradient(circle_at_90%_0%,rgba(43,89,195,.26),transparent_38%),linear-gradient(145deg,rgba(8,13,22,.96),rgba(2,5,10,.98))]">
        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.25fr_.75fr] lg:items-end">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/8 px-3 py-1.5 text-[11px] font-mono text-[#14D1A0]">
              <Sparkles size={13} aria-hidden="true" /> 独立对话与任务协助
            </div>
            <h1 className="max-w-3xl text-4xl font-semibold tracking-[-0.04em] text-white md:text-6xl">
              Argi 助理
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400 md:text-base">
              Argi
              在你允许的范围内理解当前内容、读取资料、连接工具并准备动作。涉及发布、外发、报名、投递、删除或权限变化时，由你确认后才会执行。
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {contextItems.map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/8 bg-black/25 p-4 backdrop-blur"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-[#14D1A0]">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[10px] uppercase tracking-[.18em] text-slate-600">
                      {label}
                    </p>
                    <p className="mt-1 text-sm text-slate-200">{value}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)_330px]">
        <aside className="v2-card h-fit space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">对话</h2>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="新建对话"
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/8 bg-white/4 text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              <MessageSquareText size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="rounded-2xl border border-white/8 bg-white/3 p-4">
            <p className="text-xs text-slate-300">本次对话</p>
            <p className="mt-2 text-[10px] leading-5 text-slate-600">
              {sentMessages.length > 0
                ? `已发送 ${sentMessages.length} 条消息`
                : "发送消息后，本次对话会显示在这里。"}
            </p>
          </div>
          <div className="border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={() => onNavigate("/profile/argi-settings")}
              className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-xs text-slate-400 hover:bg-white/4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal size={14} aria-hidden="true" /> Argi 设置
              </span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </aside>

        <section className="v2-card flex min-h-[650px] flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#14D1A0] to-[#2B59C3] text-[#010409] shadow-[0_0_24px_rgba(20,209,160,.25)]">
                <Bot size={19} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-white">Argi 助理</h2>
                <p className="mt-0.5 text-[10px] text-[#14D1A0]">
                  随浏览内容保持联动
                </p>
              </div>
            </div>
            <span className="rounded-full border border-white/8 bg-white/4 px-3 py-1 text-[10px] text-slate-500">
              {latestInvocation ? "有待确认动作" : "没有执行中的动作"}
            </span>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5 md:p-7">
            <div className="max-w-[82%] rounded-2xl rounded-tl-sm border border-white/8 bg-white/5 p-4 text-sm leading-7 text-slate-300">
              {sourceContext
                ? `我已经带入“${sourceContext.title}”的公开内容。你可以继续提问；读取个人资料、记忆或工具连接前，我会先说明范围。`
                : "这是 Argi 的独立对话工作区。你可以直接说明目标；需要读取个人资料、记忆或工具连接时，我会先说明范围。"}
              {sourceContext && (
                <button
                  type="button"
                  onClick={() => onNavigate(sourceContext.route)}
                  className="mt-4 flex min-h-11 items-center gap-2 text-xs font-medium text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                >
                  返回{sourceContext.title} <ArrowRight size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            {sentMessages.map((item, index) => (
              <div
                key={`${item}-${index}`}
                className="ml-auto max-w-[82%] rounded-2xl rounded-tr-sm bg-[#14D1A0] p-4 text-sm leading-7 text-[#010409]"
              >
                {item}
              </div>
            ))}
            {latestInvocation && (
              <div className="max-w-[92%] rounded-2xl border border-[#14D1A0]/20 bg-[#081B17] p-4 text-sm leading-7 text-slate-300">
                <p className="text-xs font-semibold text-[#14D1A0]">准备结果</p>
                <p className="mt-2">{latestAction?.preview}</p>
                <div className="mt-4 grid gap-2 text-[11px] text-slate-500 md:grid-cols-2">
                  <span>上下文：{latestInvocation.contextBinding.title}</span>
                  <span>回执：{receiptResultLabel ?? "未生成"}</span>
                  <span>外部核验：{receiptVerificationLabel ?? "未核验"}</span>
                  <span>助理服务：{latestInvocation.providerBindingStatus === "BOUND_SYNTHETIC" ? "演示接入" : "未连接"}</span>
                </div>
                {latestAction && (
                  <div className="mt-4 rounded-xl border border-white/8 bg-black/20 p-3">
                    <p className="text-xs text-slate-200">{latestAction.impact}</p>
                    <p className="mt-1 text-[10px] leading-5 text-slate-600">
                      {latestAction.executionBoundary}
                    </p>
                    <button
                      type="button"
                      onClick={confirmAction}
                      className="mt-3 min-h-10 rounded-xl border border-[#F6C177]/30 bg-[#F6C177]/10 px-4 text-xs font-semibold text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                    >
                      我已阅读，进入人工确认前状态
                    </button>
                    {lastReceipt && (
                      <p role="status" className="mt-2 text-[10px] text-[#8FE8D1]">
                        {lastReceipt.message}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-white/8 p-4 md:p-5">
            <div className="flex items-end gap-3 rounded-2xl border border-white/10 bg-white/4 p-2.5 focus-within:border-[#14D1A0]/35">
              <textarea
                id="argi-workspace-message"
                name="argiWorkspaceMessage"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                aria-label="给 Argi 发送消息"
                rows={2}
                placeholder="告诉 Argi 你想理解或准备什么…"
                className="min-h-[52px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-700"
              />
              <button
                type="button"
                onClick={send}
                disabled={!message.trim() || sending}
                aria-label="发送消息"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14D1A0] text-[#010409] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] disabled:cursor-not-allowed disabled:bg-white/8 disabled:text-slate-600 disabled:hover:brightness-100"
              >
                <Send size={16} aria-hidden="true" />
              </button>
            </div>
            <p
              aria-live="polite"
              className="mt-2 px-1 text-[10px] text-slate-600"
            >
              {notice}
            </p>
          </div>
        </section>

        <aside className="space-y-5">
          <section className="v2-card">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck size={16} aria-hidden="true" className="text-[#14D1A0]" />
              <h2 className="text-sm font-semibold text-white">本次授权</h2>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-3 rounded-xl bg-white/4 p-3">
                <CheckCircle2
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[#14D1A0]"
                />
                <div>
                  <p className="text-slate-300">
                    {sourceContext ? "读取正在看的公开内容" : "使用本次对话内容"}
                  </p>
                  <p className="mt-1 text-slate-600">
                    {sourceContext ? "仅用于本次回答" : "尚未读取个人资料"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl bg-white/4 p-3">
                <LockKeyhole
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[#F6C177]"
                />
                <div>
                  <p className="text-slate-300">个人学习记录</p>
                  <p className="mt-1 text-slate-600">
                    本次使用授权引用，不复制原始记录
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/profile/argi-settings")}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-xs text-slate-300 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              <SlidersHorizontal size={13} aria-hidden="true" /> 管理授权
            </button>
          </section>

          <section className="v2-card">
            <h2 className="text-sm font-semibold text-white">待确认动作</h2>
            {latestAction ? (
              <div className="mt-3 space-y-2 text-xs leading-6 text-slate-500">
                <p className="text-slate-300">{latestAction.preview}</p>
                <p>{latestAction.executionBoundary}</p>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-6 text-slate-600">
                当前没有待你确认的发布、外发、报名、投递、删除或权限变化。
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-[#7C9CFF]/15 bg-[#7C9CFF]/5 p-4">
            <h2 className="text-xs font-medium text-slate-300">最近结果</h2>
            <p className="mt-2 text-[10px] leading-5 text-slate-600">
              {latestReceipt
                ? `${latestReceipt.message}（${receiptVerificationLabel}）`
                : "当前没有可核验的执行结果或失败回执。"}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
