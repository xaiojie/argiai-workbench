import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bell, CheckCheck, ChevronRight, Flag, LogOut, MessageCircle, MoreHorizontal, Send, ShieldCheck, UserRound, Users } from "lucide-react";
import { communityImApi, fallbackConversations, fallbackReceipt, normalizeBindingId, type ConversationAccessProjection, type MessageReceiptRef } from "../data/communityImApi";

type Props = { path: string; onNavigate: (path: string) => void };

const typeLabel: Record<string, string> = {
  EVENT: "活动群",
  CIRCLE: "圈子群",
  COURSE_COLEARNING: "课程共学群",
  CREATION_COLLAB: "共创项目群",
  OPPORTUNITY: "机会沟通",
};

function localFallback(bindingId?: string) {
  const normalized = normalizeBindingId(bindingId);
  return normalized ? fallbackConversations.find((item) => item.bindingId === normalized) ?? fallbackConversations[0] : fallbackConversations[0];
}

function toAppPath(route: string) {
  return route.replace(/^\/apps\/argiai-v8/, "") || "/";
}

export default function CommunityConversationPage({ path, onNavigate }: Props) {
  const parts = path.split("/").filter(Boolean);
  const rawId = normalizeBindingId(parts[2]);
  const isSettings = parts[3] === "settings";
  const [items, setItems] = useState<ConversationAccessProjection[]>(fallbackConversations);
  const [current, setCurrent] = useState<ConversationAccessProjection>(() => localFallback(rawId));
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [receipts, setReceipts] = useState<MessageReceiptRef[]>([]);
  const [notice, setNotice] = useState("");
  const activeId = rawId ?? current.bindingId;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    communityImApi.list()
      .then((next) => {
        if (!alive) return;
        setItems(next);
        setCurrent(next.find((item) => item.bindingId === activeId) ?? next[0] ?? localFallback(activeId));
      })
      .catch(() => {
        if (!alive) return;
        setItems(fallbackConversations);
        setCurrent(localFallback(activeId));
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [activeId]);

  useEffect(() => {
    if (!rawId) return;
    let alive = true;
    communityImApi.open(rawId)
      .then((next) => alive && setCurrent(next))
      .catch(() => alive && setCurrent(localFallback(rawId)));
    return () => { alive = false; };
  }, [rawId]);

  const visibleItems = useMemo(() => items.filter((item) => item.accessStatus === "ALLOWED"), [items]);
  const currentType = typeLabel[current.objectType] ?? current.conversationKind;

  const submit = async () => {
    const value = message.trim();
    if (!value || !current.canSend) return;
    setMessage("");
    try {
      const receipt = await communityImApi.send(current.bindingId, { message: value, idempotencyKey: `v8-message-${Date.now()}` });
      setReceipts((list) => [...list, receipt]);
      setNotice(receipt.message);
    } catch {
      const receipt = fallbackReceipt(current, "SEND_REQUESTED");
      setReceipts((list) => [...list, receipt]);
      setNotice(receipt.message);
    }
  };

  const handoffArgi = async () => {
    if (!current.canHandoffArgi) return;
    try {
      const receipt = await communityImApi.handoffArgi(current.bindingId, {
        explicitTrigger: true,
        triggerText: "@Argi 整理这次会话中的行动事项",
        contextSummary: `${current.objectTitle}、${current.objectRoute} 和本次会话摘要`,
        idempotencyKey: `v8-argi-${Date.now()}`,
      });
      setReceipts((list) => [...list, receipt]);
      setNotice(receipt.message);
    } catch {
      const receipt = fallbackReceipt(current, "ARGI_CONTEXT_SHARED");
      setReceipts((list) => [...list, receipt]);
      setNotice(receipt.message);
    }
  };

  if (!rawId) {
    return (
      <div className="mx-auto max-w-5xl pb-16">
        <header className="mb-8">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#14D1A0]">社区消息</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-100">与你参与的内容保持联系</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
            会话来自具体活动、圈子、课程共学、共创项目或机会。社区只保存进入入口和回执引用，消息内容仍由 Argi IM 承载。
          </p>
        </header>
        <div aria-live="polite" className="mb-4 text-xs text-slate-500">
          {loading ? "正在读取会话入口…" : `可进入 ${visibleItems.length} 个会话入口`}
        </div>
        <div className="grid gap-3">
          {visibleItems.map((item) => (
            <button key={item.bindingId} type="button" data-skip-product-interaction onClick={() => onNavigate(`/community/messages/${item.bindingId}`)} className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/3 p-4 text-left hover:border-[#2B59C3]/35">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#2B59C3]/18 text-[#91B7FF]"><MessageCircle size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-100">{item.objectTitle}</span>
                <span className="mt-1 block text-xs text-slate-500">{typeLabel[item.objectType] ?? item.conversationKind} · {item.accessCondition}</span>
                <span className="mt-1 block text-xs text-slate-600">{item.latestStatus}</span>
              </span>
              {!!item.unreadCount && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#F6C177] px-1 text-[10px] font-semibold text-[#010409]">{item.unreadCount}</span>}
              <ChevronRight size={16} className="text-slate-600 group-hover:text-[#14D1A0]" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (isSettings) {
    return (
      <div className="mx-auto max-w-5xl pb-16">
        <button type="button" data-skip-product-interaction onClick={() => onNavigate(`/community/messages/${current.bindingId}`)} className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0]">
          <ArrowLeft size={14} /> 返回会话
        </button>
        <header className="mb-8">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#14D1A0]">{currentType}</p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-100">{current.objectTitle} · 群组资料</h1>
          <p className="mt-3 text-sm text-slate-500">来源对象：{current.objectTitle}</p>
        </header>
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            [Users, "成员与角色", current.accessCondition, "成员关系由来源对象和 Argi IM 共同决定，社区只显示可进入状态。"],
            [Bell, "公告与提醒", current.latestStatus, "重要变化会回到来源对象，不把聊天结果写成业务处理结果。"],
            [ShieldCheck, "权限与安全", current.reason, "举报、屏蔽与内容处置由消息治理规则处理。"],
            [LogOut, "退出与解除关系", "退出后不删除来源对象记录", "历史消息查看、导出和保留仍按 Argi IM 与合规策略处理。"],
          ].map(([Icon, title, value, body]) => {
            const C = Icon as typeof Users;
            return (
              <section key={title as string} className="rounded-3xl border border-white/8 bg-white/3 p-6">
                <C size={19} className="text-[#14D1A0]" />
                <h2 className="mt-5 text-lg font-semibold text-slate-100">{title as string}</h2>
                <p className="mt-2 text-sm text-slate-300">{value as string}</p>
                <p className="mt-2 text-xs leading-6 text-slate-400">{body as string}</p>
              </section>
            );
          })}
        </div>
        <button type="button" data-skip-product-interaction onClick={() => onNavigate(toAppPath(current.objectRoute))} className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 px-5 py-3 text-sm text-[#14D1A0]">
          返回来源对象 <ChevronRight size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-5 pb-12 xl:grid-cols-[minmax(0,1fr)_290px]">
      <section className="flex min-h-[720px] flex-col overflow-hidden rounded-[28px] border border-white/8 bg-white/[0.035]">
        <header className="flex items-center justify-between gap-4 border-b border-white/8 p-4 md:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" data-skip-product-interaction onClick={() => onNavigate("/community/messages")} aria-label="返回会话列表" className="grid h-9 w-9 place-items-center rounded-xl border border-white/8 text-slate-500 hover:text-[#14D1A0]">
              <ArrowLeft size={15} />
            </button>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#2B59C3]/18 text-[#91B7FF]"><Users size={18} /></span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-100">{current.objectTitle}</h1>
              <p className="mt-1 text-[10px] text-slate-400">{currentType} · {current.accessCondition}</p>
            </div>
          </div>
          <button type="button" data-skip-product-interaction onClick={() => onNavigate(`/community/messages/${current.bindingId}/settings`)} aria-label="打开群组资料" className="grid h-9 w-9 place-items-center rounded-xl border border-white/8 text-slate-500 hover:text-slate-200">
            <MoreHorizontal size={16} />
          </button>
        </header>
        <div className="border-b border-white/7 bg-[#14D1A0]/5 px-5 py-3 text-xs leading-6 text-slate-400">
          <strong className="mr-2 text-[#14D1A0]">状态</strong>{current.latestStatus}
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5 md:p-7">
          <div className="flex gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/6 text-slate-400"><UserRound size={14} /></span>
            <div className="max-w-[78%]">
              <p className="mb-1 text-[10px] text-slate-400">{currentType}</p>
              <div className="rounded-2xl rounded-tl-sm border border-white/8 bg-white/5 px-4 py-3 text-sm leading-7 text-slate-300">
                这里展示你和来源对象相关的沟通状态。消息正文和成员资料不复制到社区业务域。
              </div>
            </div>
          </div>
          <div className="ml-auto max-w-[78%] rounded-2xl rounded-tr-sm bg-[#2B59C3] px-4 py-3 text-sm leading-7 text-white">我想从这里继续了解下一步。</div>
          {receipts.map((receipt) => (
            <div key={receipt.id} className="ml-auto max-w-[78%]">
              <div className="rounded-2xl rounded-tr-sm bg-[#2B59C3] px-4 py-3 text-sm leading-7 text-white">{receipt.result === "ARGI_CONTEXT_SHARED" ? "已选择交给 Argi 处理本次摘要" : "已提交本地发送请求"}</div>
              <p className="mt-1 flex items-center justify-end gap-1 text-[9px] text-slate-400"><CheckCheck size={11} />{receipt.result === "ARGI_CONTEXT_SHARED" ? "已形成上下文回执" : "本地回执已记录"}</p>
            </div>
          ))}
        </div>
        <footer className="border-t border-white/8 p-4">
          {notice && <p role="status" className="mb-3 text-xs leading-6 text-[#70E2C2]">{notice}</p>}
          <div className="flex items-end gap-2 rounded-2xl border border-white/9 bg-white/4 p-2 focus-within:border-[#14D1A0]/35">
            <textarea id="community-message" name="communityMessage" value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(); } }} rows={2} aria-label="发送社区消息" placeholder="发送消息" className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-700" />
            <button type="button" data-skip-product-interaction onClick={() => void submit()} aria-label="发送消息" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14D1A0] text-[#010409]">
              <Send size={15} />
            </button>
          </div>
        </footer>
      </section>
      <aside className="space-y-4">
        <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate-400">来源对象</p>
          <h2 className="mt-3 text-lg font-semibold text-slate-100">{current.objectTitle}</h2>
          <p className="mt-2 text-xs leading-6 text-slate-400">会话入口来自该对象的参与关系；对象下线、退出或成员关系失效时会关闭后续进入。</p>
          <button type="button" data-skip-product-interaction onClick={() => onNavigate(toAppPath(current.objectRoute))} className="mt-4 inline-flex items-center gap-1 text-xs text-[#14D1A0]">
            返回来源对象 <ChevronRight size={13} />
          </button>
        </section>
        <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
          <div className="flex items-center gap-2"><Flag size={15} className="text-[#F6C177]" /><h2 className="text-sm font-semibold text-slate-100">交给 Argi</h2></div>
          <p className="mt-3 text-xs leading-6 text-slate-400">只有你明确选择时，才会把当前对象和本次必要摘要交给 Argi。</p>
          <button type="button" data-skip-product-interaction onClick={() => void handoffArgi()} className="mt-4 min-h-11 w-full rounded-2xl border border-[#14D1A0]/25 px-4 text-xs text-[#14D1A0]">交给 Argi</button>
        </section>
      </aside>
    </div>
  );
}
