export type OpcSpaceType = "CITY_PARK" | "THEME";
export type ApplicantEntityType = "PARK_OPERATOR" | "ORGANIZATION" | "OPC_TEAM" | "INDIVIDUAL";
export type ProofStatus = "NOT_SUBMITTED" | "DECLARED" | "VERIFIED" | "NEEDS_UPDATE";
export type OpcApplicationStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED" | "WITHDRAWN";
export type OpcSpaceStatus = "APPROVED" | "ACTIVE" | "PAUSED" | "DEACTIVATED";
export type NamedRef = { name: string; reference: string; description: string };
export type ProofRef = { name: string; reference: string; status: ProofStatus };
export type OpcSpaceDraft = {
  name: string; type: OpcSpaceType; applicantEntityType: ApplicantEntityType;
  applicantName: string; applicantIntroduction: string; positioning: string; targetAudience: string;
  city: string; parkName: string; address: string; parkIntroduction: string;
  themeDirection: string; memberSkillTags: string[]; resources: NamedRef[];
  plannedActivities: NamedRef[]; proofMaterials: ProofRef[];
};
export type OpcSpaceApplication = OpcSpaceDraft & { id: string; applicantId: string; spaceId: string | null; status: OpcApplicationStatus; version: number; reviewNote: string | null; createdAt: string; updatedAt: string };
export type PublishedOpcSpace = OpcSpaceDraft & { id: string; slug: string; status: OpcSpaceStatus; updatedAt: string };

const API_BASE = (import.meta.env.VITE_ARGIAI_OPC_API_BASE ?? "/soar-api").replace(/\/$/, "");
const userHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-User": "v8-opc-preview-user" } : {};
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const result = await response.json().catch(() => null) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !result || result.success === false) throw new Error(result?.msg || "OPC空间服务暂时不可用");
  return result.data as T;
}
const json = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json", ...userHeaders }, body: JSON.stringify(body) });
export const opcSpaceApi = {
  listPublished: () => request<PublishedOpcSpace[]>("/argiai/m/opc-spaces"),
  getPublished: (slug: string) => request<PublishedOpcSpace>(`/argiai/m/opc-spaces/${encodeURIComponent(slug)}`),
  listMine: () => request<OpcSpaceApplication[]>("/argiai/m/opc-spaces/applications/mine", { headers: userHeaders }),
  create: (draft: OpcSpaceDraft) => request<OpcSpaceApplication>("/argiai/m/opc-spaces/applications", json(draft)),
  update: (id: string, version: number, draft: OpcSpaceDraft) => request<OpcSpaceApplication>(`/argiai/m/opc-spaces/applications/${encodeURIComponent(id)}`, json({ version, draft }, "PUT")),
  submit: (id: string, version: number) => request<OpcSpaceApplication>(`/argiai/m/opc-spaces/applications/${encodeURIComponent(id)}/submit?version=${version}`, { method: "POST", headers: userHeaders }),
  withdraw: (id: string, version: number, reason: string) => request<OpcSpaceApplication>(`/argiai/m/opc-spaces/applications/${encodeURIComponent(id)}/withdraw`, json({ version, reason })),
};

