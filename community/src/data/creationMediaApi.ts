const configuredApiBase = import.meta.env.VITE_ARGIAI_CREATION_MEDIA_API_BASE?.replace(/\/$/, "");
const API_BASE = configuredApiBase ?? (import.meta.env.DEV ? "" : "/soar-api");
const publicAsset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;

export type MediaEntryMode = "NATIVE_MEDIA" | "EXTERNAL_TARGET" | "UNAVAILABLE";
export type MediaEntryStatus = "DRAFT" | "ACTIVE" | "UNAVAILABLE" | "OFFLINE";
export type RightsStatus = "CLEAR" | "UNKNOWN" | "RESTRICTED";
export type DistributionDraftStatus = "DRAFT" | "PREPARED" | "APPROVED" | "WITHDRAWN";

export type MediaEntry = {
  id: string;
  ownerId: string;
  workId: string;
  workVersionId: string;
  workVersionNumber: number;
  workTitle: string;
  mode: MediaEntryMode;
  mediaRef?: string | null;
  targetPlatform?: string | null;
  externalUrl?: string | null;
  posterUrl?: string | null;
  durationSeconds?: number | null;
  formatLabel: string;
  captionLabel: string;
  sourceName: string;
  sourceUrl: string;
  rightsStatement: string;
  rightsStatus: RightsStatus;
  visibility: string;
  status: MediaEntryStatus;
  availabilityNote: string;
  dataNature: "LOCAL_SYNTHETIC";
  recordVersion: number;
  updatedAt: string;
};

export type DistributionDraft = {
  id: string;
  ownerId: string;
  mediaEntryId: string;
  workVersionId: string;
  mediaRecordVersionSnapshot: number;
  targetPlatform: string;
  targetAccountLabel: string;
  copyText: string;
  materialRefs: string;
  authorizationStatement: string;
  previewText: string;
  targetUrl: string;
  status: DistributionDraftStatus;
  sendStatus: "PREPARATION_ONLY";
  platformReceiptStatus: "NOT_SENT";
  approvalReceiptId?: string | null;
  dataNature: "LOCAL_SYNTHETIC";
  recordVersion: number;
  updatedAt: string;
};

export type ApprovalReceipt = {
  id: string;
  draftId: string;
  approvedBy: string;
  approvedAt: string;
  note: string;
  resultNature: "PREPARATION_ONLY";
  dataNature: "LOCAL_SYNTHETIC";
};

export type AvailabilityProjection = {
  workVersionId: string;
  workTitle: string;
  mode: MediaEntryMode;
  available: boolean;
  actionLabel: string;
  targetPlatform?: string | null;
  externalUrl?: string | null;
  unavailableReason?: string | null;
  sourceName: string;
  rightsStatement: string;
  visibility: string;
  dataNature: "LOCAL_SYNTHETIC";
  resultNature: "PREPARATION_ONLY";
};

export type MediaPreparationView = {
  media: MediaEntry;
  distributionDraft: DistributionDraft;
  approvalReceipt: ApprovalReceipt;
  unavailableExample: AvailabilityProjection;
};

const fallbackMedia: MediaEntry = {
  id: "media-seventh-recruit-v1",
  ownerId: "creation-preview-author",
  workId: "creation-work-seed-seventh-recruit",
  workVersionId: "work-version-seventh-recruit-v1",
  workVersionNumber: 1,
  workTitle: "第七次招新",
  mode: "EXTERNAL_TARGET",
  mediaRef: null,
  targetPlatform: "B站",
  externalUrl: "https://video.example.org/seventh-recruit",
  posterUrl: publicAsset("/media/argi-short-film-poster.svg"),
  durationSeconds: 720,
  formatLabel: "外部平台页面",
  captionLabel: "外部字幕以平台实际为准",
  sourceName: "Argi内容编辑",
  sourceUrl: "https://example.org/source/seventh-recruit",
  rightsStatement: "经作者授权准备外部分发包",
  rightsStatus: "CLEAR",
  visibility: "站内公开",
  status: "ACTIVE",
  availabilityNote: "外部入口只记录可用目标，不代表已发布",
  dataNature: "LOCAL_SYNTHETIC",
  recordVersion: 1,
  updatedAt: "2026-08-21T09:30:00Z",
};

const fallbackDraft: DistributionDraft = {
  id: "distribution-seventh-recruit-v1",
  ownerId: "creation-preview-author",
  mediaEntryId: fallbackMedia.id,
  workVersionId: fallbackMedia.workVersionId,
  mediaRecordVersionSnapshot: 1,
  targetPlatform: "B站",
  targetAccountLabel: "Argi官方内容号",
  copyText: "《第七次招新》外部分发文案草稿",
  materialRefs: "海报、标题、简介、版权说明",
  authorizationStatement: "已核作者授权范围，仅准备不发布",
  previewText: "外部平台预览内容，等待人工确认",
  targetUrl: "https://video.example.org/seventh-recruit",
  status: "APPROVED",
  sendStatus: "PREPARATION_ONLY",
  platformReceiptStatus: "NOT_SENT",
  approvalReceiptId: "approval-seventh-recruit-v1",
  dataNature: "LOCAL_SYNTHETIC",
  recordVersion: 2,
  updatedAt: "2026-08-21T09:35:00Z",
};

const fallbackApproval: ApprovalReceipt = {
  id: "approval-seventh-recruit-v1",
  draftId: fallbackDraft.id,
  approvedBy: "operator-synthetic",
  approvedAt: "2026-08-21T09:35:00Z",
  note: "人工确认仅用于准备包，不发生真实发布。",
  resultNature: "PREPARATION_ONLY",
  dataNature: "LOCAL_SYNTHETIC",
};

const fallbackUnavailable: AvailabilityProjection = {
  workVersionId: "work-version-seventh-recruit-v2",
  workTitle: "第七次招新",
  mode: "UNAVAILABLE",
  available: false,
  actionLabel: "当前不可观看",
  targetPlatform: null,
  externalUrl: null,
  unavailableReason: "当前版本缺少可用媒体或权利声明，不能播放或跳转。",
  sourceName: "Argi内容编辑",
  rightsStatement: "权利待补充，暂不可观看",
  visibility: "仅内部准备",
  dataNature: "LOCAL_SYNTHETIC",
  resultNature: "PREPARATION_ONLY",
};

const headers = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Creation-Author": "creation-preview-author" }
  : undefined;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE) throw new Error("LOCAL_SYNTHETIC_PREVIEW");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...(headers ?? {}), ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  return payload.data as T;
}

export const creationMediaApi = {
  preparationView: async (_slug: string): Promise<MediaPreparationView> => {
    try {
      const availability = await request<AvailabilityProjection>(
        `/argiai/m/creation/work-media/entries/${fallbackMedia.workVersionId}/availability`,
      );
      return {
        media: { ...fallbackMedia, mode: availability.mode, externalUrl: availability.externalUrl ?? fallbackMedia.externalUrl },
        distributionDraft: fallbackDraft,
        approvalReceipt: fallbackApproval,
        unavailableExample: fallbackUnavailable,
      };
    } catch {
      return {
        media: fallbackMedia,
        distributionDraft: fallbackDraft,
        approvalReceipt: fallbackApproval,
        unavailableExample: fallbackUnavailable,
      };
    }
  },
};
