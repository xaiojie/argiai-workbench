export type ProviderType = "INSTRUCTOR" | "INSTITUTION" | "UNIVERSITY_OR_TEAM" | "TRAINING_BASE";
export type ProviderStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "ENABLED" | "REJECTED" | "PAUSED" | "EXITED";
export type CourseStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "PUBLISHED" | "UNPUBLISHED" | "REJECTED";
export type ParticipationMode = "INTERNAL" | "EXTERNAL" | "MIXED";
export type ParticipationStatus = "REGISTERED" | "WITHDRAWN" | "EXTERNAL_UNVERIFIED";

export type ProviderDraft = { type: ProviderType; displayName: string; positioning: string; directions: string[]; introduction: string; publicEvidence: string };
export type ProviderProfile = ProviderDraft & { id: string; ownerId: string; status: ProviderStatus; version: number; reviewNote: string | null; updatedAt: string };
export type CourseDraft = { title: string; summary: string; audience: string; direction: string; difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; format: "LIVE" | "RECORDED" | "LIVE_AND_RECORDED" | "OFFLINE" | "EXTERNAL"; sourceStatement: string; syllabus: string[]; feeLabel: string; participationMode: ParticipationMode; externalUrl: string | null };
export type CourseRecord = CourseDraft & { id: string; slug: string; providerProfileId: string; providerOwnerId: string; providerName: string; status: CourseStatus; version: number; reviewNote: string | null; updatedAt: string };
export type PublishedCourse = Omit<CourseRecord, "providerOwnerId" | "status" | "version" | "reviewNote" | "updatedAt">;
export type LearningParticipation = { id: string; courseId: string; courseSlug: string; courseTitle: string; learnerId: string; participationMode: ParticipationMode; status: ParticipationStatus; evidence: "INTERNAL_REGISTRATION" | "INTERNAL_WITHDRAWAL" | "JUMP_REQUESTED" | "USER_RECORDED"; externalUrl: string | null; platformVerified: boolean; note: string; version: number; updatedAt: string };

const API_BASE = (import.meta.env.VITE_ARGIAI_LEARNING_API_BASE ?? "/soar-api").replace(/\/$/, "");
const previewHeaders = import.meta.env.DEV ? {
  "X-Argi-Synthetic-Learner": "v8-learning-learner",
  "X-Argi-Synthetic-Learning-Provider": "v8-learning-provider",
} : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const result = (await response.json().catch(() => null)) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !result || result.success === false) throw new Error(result?.msg || "学习服务暂时不可用");
  return result.data as T;
}
const json = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json", ...previewHeaders }, body: JSON.stringify(body) });
const post = <T>(path: string) => request<T>(path, { method: "POST", headers: previewHeaders });

export const learningApi = {
  listPublished: () => request<PublishedCourse[]>("/argiai/m/learning/courses"),
  getPublished: (slug: string) => request<PublishedCourse>(`/argiai/m/learning/courses/${slug}`),
  createProvider: (input: ProviderDraft) => request<ProviderProfile>("/argiai/m/learning/providers/profile", json(input)),
  updateProvider: (id: string, version: number, input: ProviderDraft) => request<ProviderProfile>(`/argiai/m/learning/providers/profile/${id}?version=${version}`, json(input, "PUT")),
  submitProvider: (id: string, version: number) => post<ProviderProfile>(`/argiai/m/learning/providers/profile/${id}/submit?version=${version}`),
  myProvider: () => request<ProviderProfile | null>("/argiai/m/learning/providers/profile/mine", { headers: previewHeaders }),
  createCourse: (input: CourseDraft) => request<CourseRecord>("/argiai/m/learning/providers/courses", json(input)),
  submitCourse: (id: string, version: number) => post<CourseRecord>(`/argiai/m/learning/providers/courses/${id}/submit?version=${version}`),
  myCourses: () => request<CourseRecord[]>("/argiai/m/learning/providers/courses/mine", { headers: previewHeaders }),
  registerInternal: (courseId: string) => post<LearningParticipation>(`/argiai/m/learning/courses/${courseId}/participations/internal`),
  requestExternal: (courseId: string) => post<LearningParticipation>(`/argiai/m/learning/courses/${courseId}/participations/external`),
  myParticipations: () => request<LearningParticipation[]>("/argiai/m/learning/participations/mine", { headers: previewHeaders }),
  withdraw: (id: string, version: number, note: string) => request<LearningParticipation>(`/argiai/m/learning/participations/${id}/withdraw`, json({ version, note })),
  recordExternal: (id: string, version: number, note: string) => request<LearningParticipation>(`/argiai/m/learning/participations/${id}/external-note`, json({ version, note })),
};
