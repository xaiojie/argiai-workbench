export type EventStatus =
  | "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "REJECTED" | "APPROVED"
  | "REGISTRATION_OPEN" | "IN_PROGRESS" | "ENDED" | "CANCELLED" | "OFFLINE";
export type EventType = "HACKATHON" | "TRAINING" | "INTERVIEW" | "LAUNCH";
export type OrganizerType = "PLATFORM" | "BRAND" | "INSTITUTION" | "OPC" | "OTHER_APPROVED";
export type EventFormat = "ONLINE" | "OFFLINE" | "HYBRID";
export type ParticipationMethod = "INTERNAL_REGISTRATION" | "EXTERNAL_REGISTRATION" | "NO_REGISTRATION" | "INVITE_ONLY" | "MIXED";

export type EventGuest = { name: string; role: string; topic: string };
export type EventAgendaItem = { timeLabel: string; title: string; detail: string };
export type EventDraftInput = {
  title: string; eventType: EventType; organizerType: OrganizerType; organizerName: string;
  responsiblePerson: string; city: string; format: EventFormat; venueOrPlatform: string;
  startsAt: string; endsAt: string; summary: string; introduction: string; audience: string;
  capacity: number | null; participationMethod: ParticipationMethod; participationInstructions: string;
  participationUrl: string | null; sourceName: string; sourceUrl: string;
  guests: EventGuest[]; agenda: EventAgendaItem[]; coverUrl: string | null; liveUrl: string | null;
  retrospective: string | null; replayUrl: string | null;
};
export type EventRecord = EventDraftInput & {
  id: string; slug: string; organizerId: string; status: EventStatus; statusBeforeOffline: EventStatus | null;
  version: number; reviewNote: string | null; cancellationReason: string | null;
  publishedAt: string | null; createdAt: string; updatedAt: string;
};
export type PublishedEvent = Omit<EventRecord, "id" | "organizerId" | "responsiblePerson" | "statusBeforeOffline" | "version" | "reviewNote" | "createdAt" | "updatedAt">;

const API_BASE = (import.meta.env.VITE_ARGIAI_EVENT_API_BASE ?? "/soar-api").replace(/\/$/, "");
const organizerHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-Organizer": "v8-organizer-preview" } : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  const result = await response.json().catch(() => null) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !result || result.success === false) throw new Error(result?.msg || "活动服务暂时不可用");
  return result.data as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json", ...organizerHeaders }, body: JSON.stringify(body),
});

export const eventApi = {
  listPublished: () => request<PublishedEvent[]>("/argiai/m/events"),
  getPublished: (slug: string) => request<PublishedEvent>(`/argiai/m/events/${encodeURIComponent(slug)}`),
  listMine: () => request<EventRecord[]>("/argiai/m/events/mine", { headers: organizerHeaders }),
  createDraft: (draft: EventDraftInput) => request<EventRecord>("/argiai/m/events/drafts", json(draft)),
  updateDraft: (id: string, version: number, draft: EventDraftInput) => request<EventRecord>(`/argiai/m/events/drafts/${encodeURIComponent(id)}`, {
    method: "PUT", headers: { "Content-Type": "application/json", ...organizerHeaders }, body: JSON.stringify({ version, draft }),
  }),
  submit: (id: string, version: number) => request<EventRecord>(`/argiai/m/events/drafts/${encodeURIComponent(id)}/submit?version=${version}`, {
    method: "POST", headers: organizerHeaders,
  }),
  cancel: (id: string, version: number, reason: string) => request<EventRecord>(`/argiai/m/events/${encodeURIComponent(id)}/cancel`, json({ version, reason })),
};
