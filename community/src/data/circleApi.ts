export type CircleType = "REGION" | "THEME" | "LEARNING";
export type JoinMode = "OPEN" | "APPLICATION" | "INVITE_ONLY";
export type CircleApplicationStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "REJECTED" | "APPROVED";
export type CircleStatus = "APPROVED" | "ACTIVE" | "PAUSED" | "CLOSED";
export type MembershipStatus = "PENDING" | "JOINED" | "REJECTED" | "EXITED";

export type CircleDraft = {
  name: string; type: CircleType; locationOrTopic: string; positioning: string;
  targetMembers: string; contentPlan: string; activityPlan: string; hostName: string;
  hostIntroduction: string; joinMode: JoinMode; joinConditions: string;
  managementRules: string; exitRules: string; contentOwnership: string;
  announcement: string; feeDescription: string;
};
export type CircleApplication = CircleDraft & {
  id: string; applicantId: string; circleId: string | null; status: CircleApplicationStatus;
  version: number; reviewNote: string | null; createdAt: string; updatedAt: string;
};
export type PublishedCircle = CircleDraft & {
  id: string; slug: string; status: CircleStatus; memberCount: number; updatedAt: string;
};
export type CircleMembership = {
  id: string; circleId: string; memberId: string; status: MembershipStatus;
  version: number; reviewNote: string | null; createdAt: string; updatedAt: string;
};

const API_BASE = (import.meta.env.VITE_ARGIAI_CIRCLE_API_BASE ?? "/soar-api").replace(/\/$/, "");
const userHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-User": "v8-circle-preview-user" } : {};
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const result = await response.json().catch(() => null) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !result || result.success === false) throw new Error(result?.msg || "圈子服务暂时不可用");
  return result.data as T;
}
const json = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json", ...userHeaders }, body: JSON.stringify(body) });

export const circleApi = {
  listPublished: () => request<PublishedCircle[]>("/argiai/m/circles"),
  getPublished: (slug: string) => request<PublishedCircle>(`/argiai/m/circles/${encodeURIComponent(slug)}`),
  listMyApplications: () => request<CircleApplication[]>("/argiai/m/circles/applications/mine", { headers: userHeaders }),
  createApplication: (draft: CircleDraft) => request<CircleApplication>("/argiai/m/circles/applications", json(draft)),
  updateApplication: (id: string, version: number, draft: CircleDraft) => request<CircleApplication>(`/argiai/m/circles/applications/${encodeURIComponent(id)}`, json({ version, draft }, "PUT")),
  submitApplication: (id: string, version: number) => request<CircleApplication>(`/argiai/m/circles/applications/${encodeURIComponent(id)}/submit?version=${version}`, { method: "POST", headers: userHeaders }),
  listMyMemberships: () => request<CircleMembership[]>("/argiai/m/circles/memberships/mine", { headers: userHeaders }),
  requestJoin: (circleId: string) => request<CircleMembership>(`/argiai/m/circles/${encodeURIComponent(circleId)}/memberships`, { method: "POST", headers: userHeaders }),
  exit: (circleId: string, membershipId: string, version: number) => request<CircleMembership>(`/argiai/m/circles/${encodeURIComponent(circleId)}/memberships/${encodeURIComponent(membershipId)}/exit?version=${version}`, { method: "POST", headers: userHeaders }),
};
