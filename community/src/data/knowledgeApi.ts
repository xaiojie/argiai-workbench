export type KnowledgeDraftInput = {
  title: string;
  category: string;
  contentType: string;
  tags: string[];
  summary: string;
  guideContent: string;
  sourceUrl: string;
  sourceName: string;
  byline: string;
  rightsStatement: string;
  contact: string;
};

export type KnowledgeSubmission = KnowledgeDraftInput & {
  id: string;
  ownerId: string;
  slug: string;
  status: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "REJECTED" | "APPROVED" | "PUBLISHED" | "OFFLINE";
  version: number;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
};

export type PublishedKnowledge = Omit<KnowledgeDraftInput, "contact"> & {
  submissionId: string;
  slug: string;
  sourceVersion: number;
  publishedAt: string;
};

type HttpResult<T> = { success: boolean; code?: string; msg?: string; data: T };

const API_BASE = import.meta.env.VITE_ARGIAI_KNOWLEDGE_API_BASE ?? "/soar-api";

async function request<T>(path: string, init?: RequestInit, actor: "public" | "member" = "public"): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");
  if (import.meta.env.DEV && actor === "member") {
    headers.set("X-Argi-Synthetic-User", "v8-preview-member");
  }
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  let result: HttpResult<T>;
  try {
    result = (await response.json()) as HttpResult<T>;
  } catch {
    throw new Error("投稿服务暂时没有返回可处理的结果");
  }
  if (!response.ok || result.success === false) {
    throw new Error(result.msg || "投稿服务暂时不可用");
  }
  return result.data;
}

export const knowledgeApi = {
  createDraft: (draft: KnowledgeDraftInput) =>
    request<KnowledgeSubmission>("/argiai/m/knowledge/submissions", {
      method: "POST",
      body: JSON.stringify(draft),
    }, "member"),
  updateDraft: (id: string, version: number, draft: KnowledgeDraftInput) =>
    request<KnowledgeSubmission>(`/argiai/m/knowledge/submissions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ version, draft }),
    }, "member"),
  submit: (id: string, version: number) =>
    request<KnowledgeSubmission>(
      `/argiai/m/knowledge/submissions/${encodeURIComponent(id)}/submit?version=${version}`,
      { method: "POST" },
      "member",
    ),
  ownDetail: (id: string) =>
    request<KnowledgeSubmission>(
      `/argiai/m/knowledge/submissions/${encodeURIComponent(id)}`,
      undefined,
      "member",
    ),
  listPublished: () => request<PublishedKnowledge[]>("/argiai/m/knowledge"),
  publishedDetail: (slug: string) =>
    request<PublishedKnowledge>(`/argiai/m/knowledge/${encodeURIComponent(slug)}`),
};
