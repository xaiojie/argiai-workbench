export type DetailCategory =
  | "DATASET"
  | "DATA_API_SERVICE"
  | "INDUSTRY_DATA_ASSET"
  | "EMBODIED_AI_DATA"
  | "DATA_TOOL";
export type SummaryCategory =
  | "AI_TRAINING_DATA"
  | "EMBODIED_AI_DATA"
  | "COMMUNITY_CONTRIBUTED_DATA";
export type AccessLevel =
  | "OPEN_REFERENCE"
  | "RESTRICTED_REFERENCE"
  | "SOURCE_INVALID"
  | "UNKNOWN_LICENSE";

export type PublishedDataResource = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  detailCategory: DetailCategory;
  summaryCategory: SummaryCategory;
  domain: string;
  editorName: string;
  providerName: string;
  sourceName: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  license: string;
  licenseNote: string;
  regionAndCrossBorder: string;
  dataType: string;
  scale: string;
  format: string;
  suitableTask: string;
  accessCondition: string;
  accessLevel: AccessLevel;
  suitableFor: string[];
  limitations: string[];
  sourceMaterials: string[];
  changelog: string;
  versionId: string;
  versionNumber: number;
  publishedAt: string;
  downloadHosted: false;
  authorizationGranted: false;
};

export type DataDemand = {
  id: string;
  requesterId: string;
  status:
    | "DRAFT"
    | "SUBMITTED"
    | "CHANGES_REQUESTED"
    | "OPEN"
    | "IN_PROGRESS"
    | "CLOSED"
    | "REJECTED"
    | "WITHDRAWN";
  draft: DataDemandDraft;
  recordVersion: number;
  reviewNote: string | null;
  supplyVerified: false;
  transactionVerified: false;
  createdAt: string;
  updatedAt: string;
};

export type DataDemandDraft = {
  title: string;
  purpose: string;
  detailCategory: DetailCategory;
  specification: string;
  deadline: string;
  complianceStatement: string;
  contact: string;
  contactMethod: string;
};

export type DataResourceAccessReceipt = {
  id: string;
  resourceId: string;
  resourceSlug: string;
  resourceTitle: string;
  resourceVersionNumber: number;
  status: "REQUEST_RECORDED" | "FAILED_RESTRICTED";
  purpose: string;
  message: string;
  downloadProvided: false;
  authorizationGranted: false;
  transactionVerified: false;
  createdAt: string;
};

const API_BASE = (
  import.meta.env.VITE_ARGIAI_DATA_RESOURCE_API_BASE ?? "/soar-api"
).replace(/\/$/, "");
const memberHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Data-User": "v8-data-user" }
  : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    msg?: string;
  } | null;
  if (!response.ok || !payload || payload.success === false)
    throw new Error(payload?.msg || "数据资源服务暂时不可用");
  return payload.data as T;
}

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json", ...memberHeaders },
  body: JSON.stringify(body),
});

export const detailCategoryLabel: Record<DetailCategory, string> = {
  DATASET: "数据集",
  DATA_API_SERVICE: "数据 API/服务",
  INDUSTRY_DATA_ASSET: "行业数据资产",
  EMBODIED_AI_DATA: "具身智能数据",
  DATA_TOOL: "数据工具",
};

export const summaryCategoryLabel: Record<SummaryCategory, string> = {
  AI_TRAINING_DATA: "AI训练数据",
  EMBODIED_AI_DATA: "具身智能数据",
  COMMUNITY_CONTRIBUTED_DATA: "社区贡献数据",
};

export const dataResourceApi = {
  listPublished: () =>
    request<PublishedDataResource[]>("/argiai/m/capabilities/data-resources"),
  detail: (slug: string) =>
    request<PublishedDataResource>(
      `/argiai/m/capabilities/data-resources/${slug}`,
    ),
  requestAccess: (id: string, resourceVersionNumber: number, purpose: string) =>
    request<DataResourceAccessReceipt>(
      `/argiai/m/capabilities/data-resources/${id}/access-requests`,
      json({ resourceVersionNumber, purpose }),
    ),
  listOpenDemands: () =>
    request<DataDemand[]>("/argiai/m/capabilities/data-demands"),
  saveDemand: (draft: DataDemandDraft) =>
    request<DataDemand>("/argiai/m/capabilities/data-demands", json(draft)),
  submitDemand: (id: string, version: number) =>
    request<DataDemand>(
      `/argiai/m/capabilities/data-demands/${id}/submit?version=${version}`,
      { method: "POST", headers: memberHeaders },
    ),
};
