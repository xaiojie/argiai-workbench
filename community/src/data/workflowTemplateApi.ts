export type WorkflowStep = { order: number; name: string; instruction: string; toolId: string; toolName: string; configHint: string; expectedOutput: string };
export type WorkflowTool = { id: string; name: string; availability: "AVAILABLE" | "MISSING" };
export type PublishedWorkflow = {
  id: string; slug: string; name: string; goal: string; summary: string; sourceStatement: string; license: string;
  applicableConditions: string[]; prerequisites: string[]; inputs: string[]; outputs: string[]; steps: WorkflowStep[];
  tools: WorkflowTool[]; limitations: string[]; exampleResult: string; changelog: string; versionId: string; versionNumber: number; publishedAt: string;
};
export type WorkflowCopy = {
  id: string; templateId: string; templateSlug: string; templateName: string; sourceVersionNumber: number; mode: "SNAPSHOT" | "REFERENCE";
  snapshotGoal: string; snapshotSummary: string; snapshotInputs: string[]; snapshotOutputs: string[]; snapshotSteps: WorkflowStep[];
  snapshotTools: WorkflowTool[]; sourceStatement: string; license: string; updateAvailable: boolean;
  updateChoice: "NONE" | "KEEP_CURRENT" | "RECOPIED"; executionVerified: false; createdAt: string; recordVersion: number;
};

const API_BASE = (import.meta.env.VITE_ARGIAI_WORKFLOW_API_BASE ?? "/soar-api").replace(/\/$/, "");
const memberHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-Workflow-User": "v8-workflow-user" } : {};
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "工作流服务暂时不可用");
  return payload.data as T;
}
const memberPost = <T>(path: string, body?: unknown) => request<T>(path, {
  method: "POST", headers: { ...memberHeaders, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
export const workflowTemplateApi = {
  listPublished: () => request<PublishedWorkflow[]>("/argiai/m/capabilities/workflows"),
  detail: (slug: string) => request<PublishedWorkflow>(`/argiai/m/capabilities/workflows/${slug}`),
  copy: (id: string, mode: "SNAPSHOT" | "REFERENCE") => memberPost<WorkflowCopy>(`/argiai/m/capabilities/workflows/${id}/copies`, { mode }),
  copies: () => request<WorkflowCopy[]>("/argiai/m/capabilities/my-workflows", { headers: memberHeaders }),
  keep: (id: string, version: number) => memberPost<WorkflowCopy>(`/argiai/m/capabilities/my-workflows/${id}/keep?version=${version}`),
  recopy: (id: string, version: number) => memberPost<WorkflowCopy>(`/argiai/m/capabilities/my-workflows/${id}/recopy?version=${version}`),
};
