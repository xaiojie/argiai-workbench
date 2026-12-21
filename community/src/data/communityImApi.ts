export type ConversationAccessProjection = {
  bindingId: string;
  userId: string;
  objectOwner: string;
  objectType: "EVENT" | "CIRCLE" | "COURSE_COLEARNING" | "CREATION_COLLAB" | "OPPORTUNITY";
  objectId: string;
  objectVersion: number;
  objectTitle: string;
  objectRoute: string;
  conversationRef: string;
  groupRef: string;
  conversationKind: string;
  accessCondition: string;
  displayTitle: string;
  unreadCount: number;
  latestStatus: string;
  memberStatus: string;
  objectStatus: string;
  accessStatus: string;
  reason: string;
  canSend: boolean;
  canHandoffArgi: boolean;
  providerBindingStatus: "UNBOUND" | "BOUND_SYNTHETIC";
  availableActions: string[];
  messageBodySnapshot?: never;
  memberFactSnapshot?: never;
};

export type MessageReceiptRef = {
  id: string;
  bindingId: string;
  userId: string;
  conversationRef: string;
  groupRef: string;
  providerReceiptRef: string;
  result: string;
  messageStatus: string;
  externalVerification: string;
  message: string;
  argiContextShared: boolean;
  contextBoundary: string;
  messageBodySnapshot?: never;
  createdAt: string;
};

const API_BASE = (import.meta.env.VITE_ARGIAI_COMMUNITY_IM_API_BASE ?? "/soar-api").replace(/\/$/, "");
const userId = "community-user-1";
const memberHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-Community-User": userId } : {};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...memberHeaders,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "社区消息暂时不可用");
  return payload.data as T;
}

export const fallbackConversations: ConversationAccessProjection[] = [
  ["bind-event-campus", "EVENT", "campus-night", 3, "AI 校园实践夜", "/apps/argiai-v8/community/events/campus-night", "community:event", "活动群", "已报名或受邀成员可进入", "报名提醒已经更新", 2],
  ["bind-circle-embodied", "CIRCLE", "embodied-ai", 2, "具身智能实践圈", "/apps/argiai-v8/community/circles/embodied-ai", "community:circle", "圈子群", "已加入圈子成员可进入", "周末拆机交流资料已置顶", 1],
  ["bind-course-first-agent", "COURSE_COLEARNING", "first-agent", 4, "第一个 AI Agent 共学", "/apps/argiai-v8/learning/co-learning/datawhale-llm", "learning:co-learning", "课程共学群", "已参与课程共学的用户可进入", "讲师发布了本周公告", 0],
  ["bind-collab-short-drama", "CREATION_COLLAB", "short-drama", 2, "城市记忆短剧共创", "/apps/argiai-v8/creation/collabs/short-drama", "creation:collab", "共创项目群", "项目参与者和编辑可进入", "等待新的分镜稿", 0],
  ["bind-opportunity-ai-product", "OPPORTUNITY", "ai-product-intern", 3, "AI 产品实习机会", "/apps/argiai-v8/community/opportunities/ai-product-intern", "community:opportunity", "机会沟通", "提交申请或发布方授权后可进入", "等待申请资料确认", 0],
].map(([bindingId, objectType, objectId, objectVersion, objectTitle, objectRoute, objectOwner, conversationKind, accessCondition, latestStatus, unreadCount]) => ({
  bindingId: bindingId as string,
  userId,
  objectOwner: objectOwner as string,
  objectType: objectType as ConversationAccessProjection["objectType"],
  objectId: objectId as string,
  objectVersion: objectVersion as number,
  objectTitle: objectTitle as string,
  objectRoute: objectRoute as string,
  conversationRef: `conversation_ref:synthetic-${String(bindingId).replace(/^bind-/, "")}`,
  groupRef: `group_ref:synthetic-${String(bindingId).replace(/^bind-/, "")}`,
  conversationKind: conversationKind as string,
  accessCondition: accessCondition as string,
  displayTitle: `${objectTitle} · ${conversationKind}`,
  unreadCount: unreadCount as number,
  latestStatus: latestStatus as string,
  memberStatus: "JOINED",
  objectStatus: "ACTIVE",
  accessStatus: "ALLOWED",
  reason: "满足来源对象的进入条件",
  canSend: true,
  canHandoffArgi: true,
  providerBindingStatus: "BOUND_SYNTHETIC",
  availableActions: ["SEND_MESSAGE", "VIEW_GROUP_PROFILE", "HANDOFF_ARGI_EXPLICIT"],
}));

export function normalizeBindingId(value?: string): string | undefined {
  const aliases: Record<string, string> = {
    "campus-night": "bind-event-campus",
    "embodied-circle": "bind-circle-embodied",
    "first-agent": "bind-course-first-agent",
    "short-drama": "bind-collab-short-drama",
    "ai-product-intern": "bind-opportunity-ai-product",
  };
  return value ? aliases[value] ?? value : undefined;
}

export function fallbackReceipt(binding: ConversationAccessProjection, result: "SEND_REQUESTED" | "ARGI_CONTEXT_SHARED"): MessageReceiptRef {
  const id = `local-community-im-${Date.now()}`;
  return {
    id,
    bindingId: binding.bindingId,
    userId,
    conversationRef: binding.conversationRef,
    groupRef: binding.groupRef,
    providerReceiptRef: `local-im-receipt-${id}`,
    result,
    messageStatus: result === "ARGI_CONTEXT_SHARED" ? "CONTEXT_REQUESTED" : "SENT",
    externalVerification: "NOT_VERIFIED",
    message: result === "ARGI_CONTEXT_SHARED"
      ? "已按你的明确触发把本次必要上下文交给 Argi；不会读取全群历史。"
      : "已记录本次发送请求；实际送达以消息服务回执为准。",
    argiContextShared: result === "ARGI_CONTEXT_SHARED",
    contextBoundary: result === "ARGI_CONTEXT_SHARED" ? "EXPLICIT_TRIGGER_ONLY" : "IM_PROVIDER_OWNS_MESSAGE",
    createdAt: new Date().toISOString(),
  };
}

export const communityImApi = {
  list: () => request<ConversationAccessProjection[]>("/argiai/m/community-im/conversations"),
  open: (bindingId: string) => request<ConversationAccessProjection>(`/argiai/m/community-im/conversations/${bindingId}`),
  send: (bindingId: string, input: { message: string; idempotencyKey: string }) =>
    request<MessageReceiptRef>(`/argiai/m/community-im/conversations/${bindingId}/messages`, { method: "POST", body: JSON.stringify(input) }),
  handoffArgi: (bindingId: string, input: { explicitTrigger: boolean; triggerText: string; contextSummary: string; idempotencyKey: string }) =>
    request<MessageReceiptRef>(`/argiai/m/community-im/conversations/${bindingId}/argi-handoff`, { method: "POST", body: JSON.stringify(input) }),
};
