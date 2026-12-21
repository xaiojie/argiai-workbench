export type AssistantContextBinding = {
  space: string;
  objectType: string;
  objectId: string;
  objectVersion: number;
  route: string;
  title: string;
};

export type AssistantGrantRef = {
  grantId: string;
  refId: string;
  userId: string;
  domain: string;
  title: string;
  sourceObjectVersion: number;
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
  expiresAt: string;
};

export type PreparedActionProjection = {
  id: string;
  invocationId: string;
  actionType: string;
  risk: "LOW" | "HIGH_IMPACT";
  status: "PREPARED" | "REQUIRES_CONFIRMATION" | "CONFIRMATION_REQUIRED" | "BLOCKED";
  targetObjectType: string;
  targetObjectId: string;
  targetRoute: string;
  preview: string;
  impact: string;
  executed: boolean;
  executionBoundary: string;
};

export type AssistantReceiptRef = {
  id: string;
  invocationId: string;
  preparedActionId: string;
  providerReceiptRef: string;
  result: string;
  externalVerification: "NOT_VERIFIED" | string;
  message: string;
  createdAt: string;
};

export type AssistantInvocationRequest = {
  id: string;
  userId: string;
  message: string;
  contextBinding: AssistantContextBinding;
  grantRefs: AssistantGrantRef[];
  intent: string;
  risk: "LOW" | "HIGH_IMPACT";
  status: "PROVIDER_UNBOUND" | "PREPARING" | "WAITING_CONFIRMATION" | "COMPLETED" | "FAILED";
  providerBindingStatus: "UNBOUND" | "BOUND_SYNTHETIC";
  providerTaskRef: string | null;
  providerFactSnapshot?: never;
  preparedActions: PreparedActionProjection[];
  receiptRefs: AssistantReceiptRef[];
  createdAt: string;
  updatedAt: string;
};

const API_BASE = (import.meta.env.VITE_ARGIAI_ASSISTANT_API_BASE ?? "/soar-api").replace(/\/$/, "");
const userId = "v8-assistant-user";
const memberHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Assistant-User": userId }
  : {};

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
  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    msg?: string;
  } | null;
  if (!response.ok || !payload || payload.success === false) {
    throw new Error(payload?.msg || "Argi 助理暂时不可用");
  }
  return payload.data as T;
}

export function localGrantRef(): AssistantGrantRef {
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  return {
    grantId: "local-assistant-grant-learning",
    refId: "profile-ref-learning-synthetic",
    userId,
    domain: "LEARNING",
    title: "学习记录引用",
    sourceObjectVersion: 1,
    status: "ACTIVE",
    expiresAt,
  };
}

export function fallbackInvocation(input: {
  message: string;
  contextBinding: AssistantContextBinding;
  grantRefs: AssistantGrantRef[];
  intent: string;
  riskLevel: "LOW" | "HIGH_IMPACT";
  idempotencyKey: string;
}): AssistantInvocationRequest {
  const now = new Date().toISOString();
  const id = `local-assistant-${Date.now()}`;
  const actionId = `${id}-action-1`;
  const receiptId = `${id}-receipt-1`;
  return {
    id,
    userId,
    message: input.message,
    contextBinding: input.contextBinding,
    grantRefs: input.grantRefs,
    intent: input.intent,
    risk: input.riskLevel,
    status: input.riskLevel === "HIGH_IMPACT" ? "WAITING_CONFIRMATION" : "COMPLETED",
    providerBindingStatus: "BOUND_SYNTHETIC",
    providerTaskRef: `local-synthetic-provider-${id}`,
    preparedActions: [
      {
        id: actionId,
        invocationId: id,
        actionType: input.intent,
        risk: input.riskLevel,
        status: input.riskLevel === "HIGH_IMPACT" ? "REQUIRES_CONFIRMATION" : "PREPARED",
        targetObjectType: input.contextBinding.objectType,
        targetObjectId: input.contextBinding.objectId,
        targetRoute: input.contextBinding.route,
        preview: "已根据正在看的内容和授权引用整理出可编辑的行动预览。",
        impact: "只形成准备结果，不写入业务事实。",
        executed: false,
        executionBoundary: "人工确认前不会发布、外发、投递、删除、改权限或交易。",
      },
    ],
    receiptRefs: [
      {
        id: receiptId,
        invocationId: id,
        preparedActionId: actionId,
        providerReceiptRef: `local-synthetic-receipt-${id}`,
        result: "PREPARATION_ONLY",
        externalVerification: "NOT_VERIFIED",
        message: "助理服务已返回准备结果；社区仅保存回执引用。",
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export const assistantConsumerApi = {
  invoke: (input: {
    message: string;
    contextBinding: AssistantContextBinding;
    grantRefs: AssistantGrantRef[];
    intent: string;
    riskLevel: "LOW" | "HIGH_IMPACT";
    idempotencyKey: string;
  }) =>
    request<AssistantInvocationRequest>("/argiai/m/assistant/invocations", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  listMine: () => request<AssistantInvocationRequest[]>("/argiai/m/assistant/invocations"),
  confirm: (actionId: string, receiptId: string) =>
    request<AssistantReceiptRef>(`/argiai/m/assistant/prepared-actions/${actionId}/confirm`, {
      method: "POST",
      body: JSON.stringify({ receiptId }),
    }),
};
