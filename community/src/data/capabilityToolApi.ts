export type PublishedTool = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  provider: string;
  officialUrl: string;
  productType: string;
  scenarios: string[];
  targetUsers: string;
  platforms: string[];
  pricing: string;
  accessMethod: string;
  capabilities: string[];
  limitations: string[];
  sourceStatement: string;
  materialAsOf: string;
  updatedAt: string;
  recordVersion: number;
};
export type ToolCategory = {
  id: string;
  ownerId: string;
  name: string;
  sortOrder: number;
  version: number;
};
export type ToolCollection = {
  id: string;
  ownerId: string;
  toolId: string;
  toolSlug: string;
  toolName: string;
  categoryId: string | null;
  sortOrder: number;
  status: "ACTIVE" | "REMOVED";
  removedAt: string | null;
  recoverUntil: string | null;
  version: number;
};
export type OpenReceipt = {
  id: string;
  toolSlug: string;
  targetUrl: string;
  status: "OPEN_REQUESTED";
  loginVerified: false;
  usageVerified: false;
  executionVerified: false;
  createdAt: string;
};

const API_BASE = (
  import.meta.env.VITE_ARGIAI_CAPABILITY_TOOL_API_BASE ?? "/soar-api"
).replace(/\/$/, "");
const memberHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Tool-User": "v8-tool-user" }
  : {};
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    msg?: string;
  } | null;
  if (!response.ok || !payload || payload.success === false)
    throw new Error(payload?.msg || "工具服务暂时不可用");
  return payload.data as T;
}
const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json", ...memberHeaders },
  body: JSON.stringify(body),
});
const memberPost = <T>(path: string) =>
  request<T>(path, { method: "POST", headers: memberHeaders });
export const capabilityToolApi = {
  listPublished: () => request<PublishedTool[]>("/argiai/m/capabilities/tools"),
  detail: (slug: string) =>
    request<PublishedTool>(`/argiai/m/capabilities/tools/${slug}`),
  favorite: (id: string, categoryId?: string) =>
    memberPost<ToolCollection>(
      `/argiai/m/capabilities/tools/${id}/favorite${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ""}`,
    ),
  categories: () =>
    request<ToolCategory[]>("/argiai/m/capabilities/my-tool-categories", {
      headers: memberHeaders,
    }),
  createCategory: (name: string) =>
    request<ToolCategory>(
      "/argiai/m/capabilities/my-tool-categories",
      json({ name }),
    ),
  renameCategory: (id: string, version: number, name: string) =>
    request<ToolCategory>(
      `/argiai/m/capabilities/my-tool-categories/${id}`,
      json({ version, name }, "PUT"),
    ),
  reorderCategory: (id: string, version: number, sortOrder: number) =>
    request<ToolCategory>(
      `/argiai/m/capabilities/my-tool-categories/${id}/reorder`,
      json({ version, sortOrder }),
    ),
  deleteCategory: (id: string, version: number) =>
    request<boolean>(
      `/argiai/m/capabilities/my-tool-categories/${id}?version=${version}`,
      { method: "DELETE", headers: memberHeaders },
    ),
  collections: (includeRemoved = false) =>
    request<ToolCollection[]>(
      `/argiai/m/capabilities/my-tools?includeRemoved=${includeRemoved}`,
      { headers: memberHeaders },
    ),
  move: (id: string, version: number, categoryId: string | null) =>
    request<ToolCollection>(
      `/argiai/m/capabilities/my-tools/${id}/move`,
      json({ version, categoryId }),
    ),
  remove: (id: string, version: number) =>
    memberPost<ToolCollection>(
      `/argiai/m/capabilities/my-tools/${id}/remove?version=${version}`,
    ),
  restore: (id: string, version: number) =>
    memberPost<ToolCollection>(
      `/argiai/m/capabilities/my-tools/${id}/restore?version=${version}`,
    ),
  requestOpen: (slug: string) =>
    request<OpenReceipt>(
      `/argiai/m/capabilities/tools/${slug}/external-opens`,
      { method: "POST" },
    ),
};
