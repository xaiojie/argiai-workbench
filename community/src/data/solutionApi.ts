export type SolutionStep = {
  order: number;
  name: string;
  action: string;
  result: string;
  workflowSlug: string | null;
};

export type SolutionToolRelation = {
  order: number;
  toolId: string;
  toolSlug: string;
  toolName: string;
  toolVersion: number;
  purpose: string;
};

export type SolutionRelatedObject = {
  type: string;
  name: string;
  route: string;
};

export type PublishedSolution = {
  id: string;
  slug: string;
  name: string;
  goal: string;
  summary: string;
  industry: string;
  scene: string;
  sourceType: string;
  maintainerName: string;
  sourceStatement: string;
  license: string;
  audiences: string[];
  targetResults: string[];
  prerequisites: string[];
  duration: string;
  cost: string;
  steps: SolutionStep[];
  tools: SolutionToolRelation[];
  industryContext: string[];
  limitations: string[];
  caseTitle: string;
  caseSummary: string;
  caseSource: string;
  relatedObjects: SolutionRelatedObject[];
  consultationBoundary: string;
  changelog: string;
  versionId: string;
  versionNumber: number;
  publishedAt: string;
};

export type SolutionToolJoinItem = {
  toolId: string;
  toolSlug: string;
  toolName: string;
  expectedToolVersion: number;
  observedToolVersion: number | null;
  status:
    | "ADDED"
    | "ALREADY_PRESENT"
    | "FAILED_UNAVAILABLE"
    | "FAILED_VERSION_DRIFT";
  collectionId: string | null;
  message: string;
};

export type SolutionToolJoinReceipt = {
  id: string;
  solutionId: string;
  solutionSlug: string;
  solutionName: string;
  solutionGoal: string;
  solutionVersionId: string;
  solutionVersionNumber: number;
  items: SolutionToolJoinItem[];
  deploymentVerified: false;
  createdAt: string;
};

const API_BASE = (
  import.meta.env.VITE_ARGIAI_SOLUTION_API_BASE ?? "/soar-api"
).replace(/\/$/, "");
const memberHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Solution-User": "v8-solution-user" }
  : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    msg?: string;
  } | null;
  if (!response.ok || !payload || payload.success === false)
    throw new Error(payload?.msg || "场景解决方案服务暂时不可用");
  return payload.data as T;
}

export const solutionApi = {
  listPublished: () =>
    request<PublishedSolution[]>("/argiai/m/capabilities/solutions"),
  detail: (slug: string) =>
    request<PublishedSolution>(`/argiai/m/capabilities/solutions/${slug}`),
  joinTools: (id: string, solutionVersionNumber: number) =>
    request<SolutionToolJoinReceipt>(
      `/argiai/m/capabilities/solutions/${id}/join-tools`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...memberHeaders },
        body: JSON.stringify({ solutionVersionNumber }),
      },
    ),
  receipts: () =>
    request<SolutionToolJoinReceipt[]>(
      "/argiai/m/capabilities/my-solution-tool-joins",
      { headers: memberHeaders },
    ),
};
