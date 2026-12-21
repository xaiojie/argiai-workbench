const API_BASE = "/soar-api";

export type ProfileDomain =
  | "KNOWLEDGE"
  | "EVENT"
  | "CIRCLE"
  | "OPC_SPACE"
  | "OPPORTUNITY"
  | "LEARNING"
  | "TOOL"
  | "WORKFLOW"
  | "SOLUTION"
  | "DATA_DEMAND";

export type ProfileGrantPurpose = "PUBLIC_PROFILE" | "OPPORTUNITY_APPLICATION" | "ASSISTANT_CONTEXT";
export type ProfileGrantStatus = "ACTIVE" | "REVOKED";

export type UserProfile = {
  userId: string;
  displayName: string;
  bio: string;
  language: string;
  visibility: string;
  recordVersion: number;
  updatedAt: string;
};

export type CrossDomainRecordRef = {
  id: string;
  userId: string;
  domain: ProfileDomain;
  sourceOwnerId: string;
  sourceObjectType: string;
  sourceObjectId: string;
  sourceObjectVersion: number;
  opaqueRef: string;
  title: string;
  summary: string;
  route: string;
  status: "ACTIVE" | "INVALID" | "VERSION_DRIFT";
  updatedAt: string;
};

export type PurposeGrant = {
  id: string;
  userId: string;
  refId: string;
  domain: ProfileDomain;
  purpose: ProfileGrantPurpose;
  receiverContext: string;
  status: ProfileGrantStatus;
  recordVersion: number;
  domainFactModified: boolean;
  grantedAt: string;
  revokedAt?: string;
  revokeReason?: string;
};

export type ProfileAggregateProjection = {
  profile: UserProfile;
  records: CrossDomainRecordRef[];
  grants: PurposeGrant[];
};

const memberHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-Profile-User": "v8-profile-user" } : {};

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
  if (!response.ok) throw new Error(`profile request failed: ${response.status}`);
  const payload = await response.json();
  return payload.data as T;
}

export const profileAuthorizationApi = {
  aggregate: () => request<ProfileAggregateProjection>("/argiai/m/profile/aggregate"),
  grant: (input: { refId: string; purpose: ProfileGrantPurpose; receiverContext: string; expectedObjectVersion: number }) =>
    request<PurposeGrant>("/argiai/m/profile/grants", { method: "POST", body: JSON.stringify(input) }),
  revoke: (grant: PurposeGrant, reason: string) =>
    request<PurposeGrant>(`/argiai/m/profile/grants/${grant.id}/revoke?version=${grant.recordVersion}`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
};

export const profileDomainLabel: Record<ProfileDomain, string> = {
  KNOWLEDGE: "知识",
  EVENT: "活动",
  CIRCLE: "圈子",
  OPC_SPACE: "OPC空间",
  OPPORTUNITY: "机会",
  LEARNING: "学习",
  TOOL: "工具",
  WORKFLOW: "工作流",
  SOLUTION: "方案",
  DATA_DEMAND: "数据需求",
};

export const grantPurposeLabel: Record<ProfileGrantPurpose, string> = {
  PUBLIC_PROFILE: "公开到个人资料",
  OPPORTUNITY_APPLICATION: "用于本次申请",
  ASSISTANT_CONTEXT: "给 Argi 本次协作使用",
};
