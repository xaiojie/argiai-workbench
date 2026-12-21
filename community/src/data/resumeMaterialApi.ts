export type ResumeStatus = "DRAFT" | "EFFECTIVE" | "DELETED";
export type ApplicationSnapshotStatus = "ACTIVE" | "REVOKED";
export type OpportunityAvailability = "OPEN" | "CLOSED" | "PAUSED" | "EXPIRED";

export type ResumeAttachmentInput = {
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type ResumeAttachmentRef = ResumeAttachmentInput & {
  id: string;
  opaqueRef: string;
};

export type ResumeInput = {
  title: string;
  summary: string;
  attachment: ResumeAttachmentInput;
};

export type ResumeProfile = {
  id: string;
  userId: string;
  title: string;
  summary: string;
  status: ResumeStatus;
  defaultProfile: boolean;
  version: number;
  attachment: ResumeAttachmentRef;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  bodySnapshot?: never;
};

export type SelectedResumeMaterial = {
  resumeId: string;
  resumeVersion: number;
  attachmentRef: string;
};

export type ApplicationSnapshotInput = {
  opportunityId: string;
  opportunityVersion: number;
  opportunityTitle: string;
  opportunityAvailability: OpportunityAvailability;
  receiverId: string;
  receiverName: string;
  purpose: string;
  selectedResumeMaterials: SelectedResumeMaterial[];
};

export type ApplicationMaterialItem = {
  resumeId: string;
  resumeVersion: number;
  title: string;
  summary: string;
  attachmentRef: string;
  attachmentName: string;
  selectedAt: string;
};

export type ApplicationMaterialSnapshot = {
  id: string;
  userId: string;
  opportunityId: string;
  opportunityVersion: number;
  opportunityTitle: string;
  receiverId: string;
  receiverName: string;
  purpose: string;
  status: ApplicationSnapshotStatus;
  version: number;
  materials: ApplicationMaterialItem[];
  includesUnselectedMaterials: boolean;
  createdAt: string;
  revokedAt?: string;
  revokeReason?: string;
  resumeBodySnapshot?: never;
};

export type ResumeMaterialExceptionProjection = {
  id: string;
  userId: string;
  aggregateType: "RESUME_PROFILE" | "APPLICATION_MATERIAL_SNAPSHOT";
  aggregateId: string;
  title: string;
  reason: string;
  severity: "INFO" | "WARNING" | "BLOCKED";
  updatedAt: string;
};

const API_BASE = (import.meta.env.VITE_ARGIAI_RESUME_API_BASE ?? "/soar-api").replace(/\/$/, "");
const USER_ID = "v8-profile-user";
const OPERATOR_ID = "v8-profile-operator";
const RESUME_STORE_KEY = "argiai.v8.resume-material.resumes";
const SNAPSHOT_STORE_KEY = "argiai.v8.resume-material.snapshots";

const memberHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-User": USER_ID } : {};
const adminHeaders = import.meta.env.DEV ? { "X-Argi-Synthetic-Operator": OPERATOR_ID } : {};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...memberHeaders,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "简历材料服务暂时不可用");
  return payload.data as T;
}

async function adminRequest<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      ...adminHeaders,
    },
  });
  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: T; msg?: string } | null;
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "简历材料审计暂时不可用");
  return payload.data as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(body),
});

function now() {
  return new Date().toISOString();
}

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}`;
}

const initialResumes: ResumeProfile[] = [
  {
    id: "resume-product-operator",
    userId: USER_ID,
    title: "AI产品运营方向简历",
    summary: "突出社区运营、内容策划、AI工具使用与项目协调经历。",
    status: "EFFECTIVE",
    defaultProfile: true,
    version: 1,
    attachment: {
      id: "att-product-operator",
      fileName: "AI产品运营方向简历.pdf",
      contentType: "application/pdf",
      sizeBytes: 420_000,
      opaqueRef: "opaque:file:resume-product-operator:v1",
    },
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: "resume-creator",
    userId: USER_ID,
    title: "作者与内容策划简历",
    summary: "突出剧本、影评、专题策展和IP资料整理能力。",
    status: "DRAFT",
    defaultProfile: false,
    version: 1,
    attachment: {
      id: "att-creator",
      fileName: "作者与内容策划简历.pdf",
      contentType: "application/pdf",
      sizeBytes: 390_000,
      opaqueRef: "opaque:file:resume-creator:v1",
    },
    createdAt: now(),
    updatedAt: now(),
  },
];

function readStored<T>(key: string, fallback: T): T {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T): T {
  localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function readResumes(): ResumeProfile[] {
  return readStored(RESUME_STORE_KEY, initialResumes);
}

function writeResumes(items: ResumeProfile[]) {
  return writeStored(RESUME_STORE_KEY, items);
}

function readSnapshots(): ApplicationMaterialSnapshot[] {
  return readStored(SNAPSHOT_STORE_KEY, []);
}

function writeSnapshots(items: ApplicationMaterialSnapshot[]) {
  return writeStored(SNAPSHOT_STORE_KEY, items);
}

function validateAttachment(input: ResumeAttachmentInput) {
  if (!input.fileName.toLowerCase().endsWith(".pdf") || input.contentType !== "application/pdf")
    throw new Error("当前只接受 PDF 材料引用。");
  if (input.sizeBytes > 10 * 1024 * 1024) throw new Error("单份附件不能超过 10MB。");
}

const fallbackApi = {
  listResumes: async () => readResumes(),
  createResume: async (input: ResumeInput) => {
    validateAttachment(input.attachment);
    const existing = readResumes();
    if (existing.filter((item) => item.status !== "DELETED").length >= 3) throw new Error("最多只能维护 3 份标准简历。");
    const createdAt = now();
    const resume: ResumeProfile = {
      id: makeId("resume"),
      userId: USER_ID,
      title: input.title.trim() || "未命名简历",
      summary: input.summary.trim(),
      status: "DRAFT",
      defaultProfile: false,
      version: 1,
      attachment: {
        id: makeId("att"),
        ...input.attachment,
        opaqueRef: `opaque:file:${makeId("resume-file")}`,
      },
      createdAt,
      updatedAt: createdAt,
    };
    writeResumes([resume, ...existing]);
    return resume;
  },
  activateResume: async (id: string, version: number) => {
    const items = readResumes();
    const target = items.find((item) => item.id === id);
    if (!target || target.version !== version || target.status === "DELETED") throw new Error("这份简历已变化，请刷新后再试。");
    const updated = { ...target, status: "EFFECTIVE" as const, version: target.version + 1, updatedAt: now() };
    writeResumes(items.map((item) => item.id === id ? updated : item));
    return updated;
  },
  setDefaultResume: async (id: string, version: number) => {
    const items = readResumes();
    const target = items.find((item) => item.id === id);
    if (!target || target.version !== version || target.status !== "EFFECTIVE") throw new Error("只有有效简历可以设为默认。");
    const timestamp = now();
    const updatedItems = items.map((item) => {
      if (item.id === id) return { ...item, defaultProfile: true, version: item.version + 1, updatedAt: timestamp };
      return { ...item, defaultProfile: false };
    });
    writeResumes(updatedItems);
    return updatedItems.find((item) => item.id === id)!;
  },
  deleteResume: async (id: string, version: number) => {
    const items = readResumes();
    const target = items.find((item) => item.id === id);
    if (!target || target.version !== version) throw new Error("这份简历已变化，请刷新后再试。");
    const updated = { ...target, status: "DELETED" as const, defaultProfile: false, version: target.version + 1, updatedAt: now(), deletedAt: now() };
    writeResumes(items.map((item) => item.id === id ? updated : item));
    return updated;
  },
  restoreResume: async (id: string, version: number) => {
    const items = readResumes();
    if (items.filter((item) => item.status !== "DELETED").length >= 3) throw new Error("恢复后会超过 3 份简历上限。");
    const target = items.find((item) => item.id === id);
    if (!target || target.version !== version || target.status !== "DELETED") throw new Error("这份简历当前不能恢复。");
    const updated = { ...target, status: "DRAFT" as const, version: target.version + 1, updatedAt: now(), deletedAt: undefined };
    writeResumes(items.map((item) => item.id === id ? updated : item));
    return updated;
  },
  listSnapshots: async () => readSnapshots(),
  getSnapshot: async (id: string) => {
    const snapshot = readSnapshots().find((item) => item.id === id);
    if (!snapshot) throw new Error("申请材料快照不存在。");
    return snapshot;
  },
  createSnapshot: async (input: ApplicationSnapshotInput) => {
    if (input.opportunityAvailability !== "OPEN") throw new Error("机会未开放，不能提交申请材料。");
    if (!input.selectedResumeMaterials.length) throw new Error("请至少选择一份本次申请材料。");
    const resumes = readResumes();
    const timestamp = now();
    const materials = input.selectedResumeMaterials.map((selected) => {
      const resume = resumes.find((item) => item.id === selected.resumeId);
      if (!resume || resume.userId !== USER_ID || resume.status !== "EFFECTIVE") throw new Error("所选简历当前不可用于申请。");
      if (resume.version !== selected.resumeVersion || resume.attachment.opaqueRef !== selected.attachmentRef) throw new Error("所选简历版本已变化，请重新选择。");
      return {
        resumeId: resume.id,
        resumeVersion: resume.version,
        title: resume.title,
        summary: resume.summary,
        attachmentRef: resume.attachment.opaqueRef,
        attachmentName: resume.attachment.fileName,
        selectedAt: timestamp,
      };
    });
    const snapshot: ApplicationMaterialSnapshot = {
      id: makeId("snapshot"),
      userId: USER_ID,
      opportunityId: input.opportunityId,
      opportunityVersion: input.opportunityVersion,
      opportunityTitle: input.opportunityTitle,
      receiverId: input.receiverId,
      receiverName: input.receiverName,
      purpose: input.purpose,
      status: "ACTIVE",
      version: 1,
      materials,
      includesUnselectedMaterials: false,
      createdAt: timestamp,
    };
    writeSnapshots([snapshot, ...readSnapshots()]);
    return snapshot;
  },
  revokeSnapshot: async (id: string, version: number, reason: string) => {
    const items = readSnapshots();
    const target = items.find((item) => item.id === id);
    if (!target || target.version !== version || target.status !== "ACTIVE") throw new Error("这份申请快照当前不能撤回。");
    const updated = { ...target, status: "REVOKED" as const, version: target.version + 1, revokedAt: now(), revokeReason: reason };
    writeSnapshots(items.map((item) => item.id === id ? updated : item));
    return updated;
  },
  exceptions: async () => {
    const deleted = readResumes().filter((item) => item.status === "DELETED").map((item) => ({
      id: `resume-ex-${item.id}`,
      userId: item.userId,
      aggregateType: "RESUME_PROFILE" as const,
      aggregateId: item.id,
      title: item.title,
      reason: "用户已删除，可在恢复期内恢复；不会被新的申请读取。",
      severity: "INFO" as const,
      updatedAt: item.updatedAt,
    }));
    const revoked = readSnapshots().filter((item) => item.status === "REVOKED").map((item) => ({
      id: `snapshot-ex-${item.id}`,
      userId: item.userId,
      aggregateType: "APPLICATION_MATERIAL_SNAPSHOT" as const,
      aggregateId: item.id,
      title: item.opportunityTitle,
      reason: "申请材料授权已撤回，未来读取关闭。",
      severity: "WARNING" as const,
      updatedAt: item.revokedAt ?? item.createdAt,
    }));
    return [...deleted, ...revoked];
  },
};

async function withFallback<T>(remote: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
  try {
    return await remote();
  } catch {
    return fallback();
  }
}

export const resumeMaterialApi = {
  listResumes: () => withFallback(
    () => request<ResumeProfile[]>("/argiai/m/profile/resumes"),
    fallbackApi.listResumes,
  ),
  createResume: (input: ResumeInput) => withFallback(
    () => request<ResumeProfile>("/argiai/m/profile/resumes", json(input)),
    () => fallbackApi.createResume(input),
  ),
  activateResume: (id: string, version: number) => withFallback(
    () => request<ResumeProfile>(`/argiai/m/profile/resumes/${id}/activate?version=${version}`, { method: "POST" }),
    () => fallbackApi.activateResume(id, version),
  ),
  setDefaultResume: (id: string, version: number) => withFallback(
    () => request<ResumeProfile>(`/argiai/m/profile/resumes/${id}/default?version=${version}`, { method: "POST" }),
    () => fallbackApi.setDefaultResume(id, version),
  ),
  deleteResume: (id: string, version: number) => withFallback(
    () => request<ResumeProfile>(`/argiai/m/profile/resumes/${id}/delete?version=${version}`, { method: "POST" }),
    () => fallbackApi.deleteResume(id, version),
  ),
  restoreResume: (id: string, version: number) => withFallback(
    () => request<ResumeProfile>(`/argiai/m/profile/resumes/${id}/restore?version=${version}`, { method: "POST" }),
    () => fallbackApi.restoreResume(id, version),
  ),
  listSnapshots: () => withFallback(
    () => request<ApplicationMaterialSnapshot[]>("/argiai/m/profile/application-material-snapshots"),
    fallbackApi.listSnapshots,
  ),
  getSnapshot: (id: string) => withFallback(
    () => request<ApplicationMaterialSnapshot>(`/argiai/m/profile/application-material-snapshots/${id}`),
    () => fallbackApi.getSnapshot(id),
  ),
  createSnapshot: (input: ApplicationSnapshotInput) => withFallback(
    () => request<ApplicationMaterialSnapshot>("/argiai/m/profile/application-material-snapshots", json(input)),
    () => fallbackApi.createSnapshot(input),
  ),
  revokeSnapshot: (id: string, version: number, reason: string) => withFallback(
    () => request<ApplicationMaterialSnapshot>(`/argiai/m/profile/application-material-snapshots/${id}/revoke?version=${version}`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
    () => fallbackApi.revokeSnapshot(id, version, reason),
  ),
  exceptions: () => withFallback(
    () => adminRequest<ResumeMaterialExceptionProjection[]>("/argiai/a/profile/resume-material-exceptions"),
    fallbackApi.exceptions,
  ),
};
