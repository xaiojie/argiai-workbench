export type PublisherKind =
  "VERIFIED_COMPANY" | "VERIFIED_ORGANIZATION" | "OPC_TEAM" | "INDIVIDUAL";
export type OpportunityType =
  "RECRUITMENT" | "INTERNSHIP" | "TEAM_UP" | "PROJECT" | "COLLABORATION";
export type WorkMode = "ONSITE" | "REMOTE" | "HYBRID";
export type MaterialType =
  "RESUME" | "PORTFOLIO" | "LEARNING_RECORD" | "PUBLIC_PROFILE";
export type OpportunityStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "OPEN"
  | "PAUSED"
  | "CLOSED";
export type ApplicationStatus = "DRAFT" | "SUBMITTED" | "HANDLED" | "WITHDRAWN";
export type HandlingOutcome =
  "REVIEWED" | "FOLLOW_UP_REQUESTED" | "NOT_PROCEEDING";

export type OpportunityDraft = {
  title: string;
  type: OpportunityType;
  domain: string;
  location: string;
  workMode: WorkMode;
  compensation: string;
  duration: string;
  deadline: string;
  responsibilities: string;
  requirements: string;
  skillTags: string[];
  requestedMaterials: MaterialType[];
  sourceStatement: string;
  assistantPreparationAllowed: boolean;
};
export type OpportunityRecord = OpportunityDraft & {
  id: string;
  slug: string;
  publisherId: string;
  publisherName: string;
  publisherKind: PublisherKind;
  status: OpportunityStatus;
  version: number;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
};
export type PublishedOpportunity = Omit<
  OpportunityRecord,
  "publisherId" | "version" | "reviewNote" | "createdAt"
>;
export type MaterialConsent = {
  type: MaterialType;
  opaqueReference: string;
  receiverSnapshot: string;
  purpose: string;
  consentedAt: string;
};
export type OpportunityApplication = {
  id: string;
  opportunityId: string;
  opportunitySlug: string;
  opportunityTitle: string;
  publisherId: string;
  publisherName: string;
  applicantId: string;
  note: string;
  materialConsents: MaterialConsent[];
  status: ApplicationStatus;
  handlingOutcome: HandlingOutcome | null;
  handlingNote: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

const API_BASE = (
  import.meta.env.VITE_ARGIAI_OPPORTUNITY_API_BASE ?? "/soar-api"
).replace(/\/$/, "");
const previewHeaders = import.meta.env.DEV
  ? {
      "X-Argi-Synthetic-User": "v8-opportunity-applicant",
      "X-Argi-Synthetic-Publisher": "v8-opportunity-publisher",
    }
  : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const result = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    msg?: string;
  } | null;
  if (!response.ok || !result || result.success === false)
    throw new Error(result?.msg || "机会服务暂时不可用");
  return result.data as T;
}
const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...previewHeaders },
  body: JSON.stringify(body),
});
const putJson = (body: unknown): RequestInit => ({
  method: "PUT",
  headers: { "Content-Type": "application/json", ...previewHeaders },
  body: JSON.stringify(body),
});
const post = (path: string) =>
  request<OpportunityRecord>(path, { method: "POST", headers: previewHeaders });

const APPLICATION_STORE_KEY = "argiai.v8.opportunity.applications";
const PUBLISHED_FALLBACK: PublishedOpportunity[] = [
  {
    id: "opp-ai-product-intern",
    slug: "ai-product-intern",
    title: "AI 产品实习机会",
    type: "INTERNSHIP",
    publisherName: "Argi AI社区运营组",
    publisherKind: "VERIFIED_ORGANIZATION",
    domain: "AI产品与社区运营",
    location: "远程为主，可参加线下活动",
    workMode: "HYBRID",
    compensation: "面议",
    duration: "8—12周",
    deadline: "长期滚动",
    responsibilities: "参与AI社区内容整理、活动运营、工具体验和用户反馈归纳。",
    requirements: "需要提供一份标准简历，可选补充作品或学习记录；平台只接收本次选择的资料。",
    skillTags: ["AI产品", "社区运营", "内容策划"],
    requestedMaterials: ["RESUME", "PORTFOLIO", "LEARNING_RECORD"],
    sourceStatement: "本地合成机会，用于验证申请材料按次选择与撤回边界。",
    assistantPreparationAllowed: true,
    status: "OPEN",
    updatedAt: new Date().toISOString(),
  },
];

function readApplications(): OpportunityApplication[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(APPLICATION_STORE_KEY) ?? "[]") as OpportunityApplication[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeApplications(values: OpportunityApplication[]) {
  localStorage.setItem(APPLICATION_STORE_KEY, JSON.stringify(values));
  return values;
}

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}`;
}

async function withFallback<T>(remote: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
  try {
    return await remote();
  } catch {
    return fallback();
  }
}

const fallbackOpportunityApi = {
  listPublished: async () => PUBLISHED_FALLBACK,
  getPublished: async (slug: string) => {
    const found = PUBLISHED_FALLBACK.find((item) => item.slug === slug);
    if (!found) throw new Error("没有找到这条机会。");
    return found;
  },
  createApplication: async (
    opportunityId: string,
    note: string,
    materialConsents: MaterialConsent[],
  ) => {
    const item = PUBLISHED_FALLBACK.find((value) => value.id === opportunityId || value.slug === opportunityId);
    if (!item || item.status !== "OPEN") throw new Error("机会未开放，不能提交申请。");
    if (!materialConsents.length) throw new Error("请先选择本次要提供的资料。");
    const now = new Date().toISOString();
    const application: OpportunityApplication = {
      id: makeId("opp-app"),
      opportunityId: item.id,
      opportunitySlug: item.slug,
      opportunityTitle: item.title,
      publisherId: item.slug,
      publisherName: item.publisherName,
      applicantId: "v8-opportunity-applicant",
      note,
      materialConsents,
      status: "DRAFT",
      handlingOutcome: null,
      handlingNote: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    writeApplications([application, ...readApplications()]);
    return application;
  },
  submitApplication: async (id: string, version: number) => {
    const values = readApplications();
    const found = values.find((item) => item.id === id);
    if (!found || found.version !== version || found.status !== "DRAFT") throw new Error("申请记录已变化，请刷新后再试。");
    const next = { ...found, status: "SUBMITTED" as const, version: found.version + 1, updatedAt: new Date().toISOString() };
    writeApplications(values.map((item) => item.id === id ? next : item));
    return next;
  },
  withdrawApplication: async (id: string, version: number) => {
    const values = readApplications();
    const found = values.find((item) => item.id === id);
    if (!found || found.version !== version || found.status === "WITHDRAWN") throw new Error("申请记录当前不能撤回。");
    const next = { ...found, status: "WITHDRAWN" as const, version: found.version + 1, updatedAt: new Date().toISOString() };
    writeApplications(values.map((item) => item.id === id ? next : item));
    return next;
  },
  listMyApplications: async () => readApplications(),
};

export const opportunityApi = {
  listPublished: () =>
    withFallback(
      () => request<PublishedOpportunity[]>("/argiai/m/opportunities"),
      fallbackOpportunityApi.listPublished,
    ),
  getPublished: (slug: string) =>
    withFallback(
      () => request<PublishedOpportunity>(`/argiai/m/opportunities/${slug}`),
      () => fallbackOpportunityApi.getPublished(slug),
    ),
  savePublisher: (input: {
    kind: PublisherKind;
    displayName: string;
    qualificationReference: string;
    verified: boolean;
  }) => request("/argiai/m/opportunities/publisher/profile", json(input)),
  createOpportunity: (input: OpportunityDraft) =>
    request<OpportunityRecord>(
      "/argiai/m/opportunities/publisher",
      json(input),
    ),
  updateOpportunity: (id: string, version: number, input: OpportunityDraft) =>
    request<OpportunityRecord>(
      `/argiai/m/opportunities/publisher/${id}?version=${version}`,
      putJson(input),
    ),
  submitOpportunity: (id: string, version: number) =>
    post(`/argiai/m/opportunities/publisher/${id}/submit?version=${version}`),
  listPublisherMine: () =>
    request<OpportunityRecord[]>("/argiai/m/opportunities/publisher/mine", {
      headers: previewHeaders,
    }),
  listReceived: (id: string) =>
    request<OpportunityApplication[]>(
      `/argiai/m/opportunities/publisher/${id}/applications`,
      { headers: previewHeaders },
    ),
  handle: (
    id: string,
    version: number,
    outcome: HandlingOutcome,
    note: string,
  ) =>
    request<OpportunityApplication>(
      `/argiai/m/opportunities/publisher/applications/${id}/handle`,
      json({ version, outcome, note }),
    ),
  createApplication: (
    opportunityId: string,
    note: string,
    materialConsents: MaterialConsent[],
  ) =>
    withFallback(
      () => request<OpportunityApplication>(
        `/argiai/m/opportunities/${opportunityId}/applications`,
        json({ note, materialConsents }),
      ),
      () => fallbackOpportunityApi.createApplication(opportunityId, note, materialConsents),
    ),
  submitApplication: (id: string, version: number) =>
    withFallback(
      () => request<OpportunityApplication>(
        `/argiai/m/opportunities/applications/${id}/submit?version=${version}`,
        { method: "POST", headers: previewHeaders },
      ),
      () => fallbackOpportunityApi.submitApplication(id, version),
    ),
  withdrawApplication: (id: string, version: number, reason: string) =>
    withFallback(
      () => request<OpportunityApplication>(
        `/argiai/m/opportunities/applications/${id}/withdraw`,
        json({ version, reason }),
      ),
      () => fallbackOpportunityApi.withdrawApplication(id, version),
    ),
  listMyApplications: () =>
    withFallback(
      () => request<OpportunityApplication[]>(
        "/argiai/m/opportunities/applications/mine",
        { headers: previewHeaders },
      ),
      fallbackOpportunityApi.listMyApplications,
    ),
};
