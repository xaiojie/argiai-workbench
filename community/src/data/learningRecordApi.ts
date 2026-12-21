export type LearningRecordSourceDomain = "LEARNING" | "COMMUNITY" | "CREATION";
export type LearningRecordVerifiableStatus = "PLATFORM_RECORDED" | "USER_DECLARED" | "EXTERNAL_UNVERIFIED";
export type LearningRecordVisibility = "PRIVATE" | "PUBLIC" | "HIDDEN";
export type LearningRecordSourceStatus = "AVAILABLE" | "UNAVAILABLE" | "VERSION_DRIFT";
export type LearningRecordPurpose =
  | "PUBLIC_DISPLAY"
  | "OPPORTUNITY_APPLICATION"
  | "RECOMMENDATION"
  | "ARGI_ASSISTANT_READ";
export type LearningRecordGrantStatus = "ACTIVE" | "REVOKED";
export type LearningRecordUseStatus = "USABLE" | "REVOKED";

export type LearningRecordProjection = {
  id: string;
  userId: string;
  sourceDomain: LearningRecordSourceDomain;
  sourceOwnerId: string;
  sourceObjectType: string;
  sourceObjectId: string;
  sourceObjectVersion: number;
  opaqueRef: string;
  eventType: string;
  title: string;
  summary: string;
  occurredAt: string;
  recordedAt: string;
  verifiableStatus: LearningRecordVerifiableStatus;
  visibility: LearningRecordVisibility;
  sourceStatus: LearningRecordSourceStatus;
  route: string;
  bodySnapshot?: never;
};

export type LearningRecordPurposeGrant = {
  id: string;
  userId: string;
  recordId: string;
  sourceDomain: LearningRecordSourceDomain;
  sourceOwnerId: string;
  sourceObjectType: string;
  sourceObjectId: string;
  sourceObjectVersion: number;
  opaqueRef: string;
  purpose: LearningRecordPurpose;
  receiverContext: string;
  status: LearningRecordGrantStatus;
  recordVersion: number;
  domainFactModified: boolean;
  grantedAt: string;
  revokedAt?: string;
  revokeReason?: string;
};

export type LearningRecordUseItem = {
  recordId: string;
  sourceObjectVersion: number;
  title: string;
  opaqueRef: string;
  purpose: LearningRecordPurpose;
};

export type LearningRecordUseReceipt = {
  id: string;
  userId: string;
  purpose: LearningRecordPurpose;
  receiverContext: string;
  status: LearningRecordUseStatus;
  recordVersion: number;
  recordRefs: LearningRecordUseItem[];
  includesUnselectedRecords: boolean;
  createdAt: string;
  recordBodySnapshot?: never;
};

export type LearningRecordGrantInput = {
  recordId: string;
  purpose: LearningRecordPurpose;
  receiverContext: string;
  expectedSourceObjectVersion: number;
};

export type LearningRecordUseRequest = {
  purpose: LearningRecordPurpose;
  receiverContext: string;
  grantIds: string[];
};

const API_BASE = (import.meta.env.VITE_ARGIAI_LEARNING_RECORD_API_BASE ?? "/soar-api").replace(/\/$/, "");
const USE_REMOTE = Boolean(import.meta.env.VITE_ARGIAI_LEARNING_RECORD_API_BASE) || !import.meta.env.DEV;
const USER_ID = "v8-learning-user";
const OPERATOR_ID = "v8-learning-operator";
const RECORD_STORE_KEY = "argiai.v8.learning-record.records";
const GRANT_STORE_KEY = "argiai.v8.learning-record.grants";
const RECEIPT_STORE_KEY = "argiai.v8.learning-record.receipts";

const memberHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Learning-Record-User": USER_ID }
  : {};
const adminHeaders = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Learning-Record-Operator": OPERATOR_ID }
  : {};

const purposeLabel: Record<LearningRecordPurpose, string> = {
  PUBLIC_DISPLAY: "公开展示",
  OPPORTUNITY_APPLICATION: "机会申请",
  RECOMMENDATION: "推荐使用",
  ARGI_ASSISTANT_READ: "Argi 助理读取",
};

export const learningRecordLabels = {
  purpose: purposeLabel,
  visibility: {
    PRIVATE: "仅自己可见",
    PUBLIC: "公开展示",
    HIDDEN: "不展示",
  } satisfies Record<LearningRecordVisibility, string>,
  sourceStatus: {
    AVAILABLE: "来源可用",
    UNAVAILABLE: "来源不可用",
    VERSION_DRIFT: "来源已变化",
  } satisfies Record<LearningRecordSourceStatus, string>,
  verifiableStatus: {
    PLATFORM_RECORDED: "平台记录",
    USER_DECLARED: "本人记录",
    EXTERNAL_UNVERIFIED: "外部未核验",
  } satisfies Record<LearningRecordVerifiableStatus, string>,
  sourceDomain: {
    LEARNING: "AI 学习",
    COMMUNITY: "社区活动",
    CREATION: "内容创作",
  } satisfies Record<LearningRecordSourceDomain, string>,
};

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
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "学习记录服务暂时不可用");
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
  if (!response.ok || !payload || payload.success === false) throw new Error(payload?.msg || "学习记录审计暂时不可用");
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

const initialRecords: LearningRecordProjection[] = [
  {
    id: "course-local",
    userId: USER_ID,
    sourceDomain: "LEARNING",
    sourceOwnerId: "learning-course",
    sourceObjectType: "课程",
    sourceObjectId: "course-ai-product-basics",
    sourceObjectVersion: 1,
    opaqueRef: "opaque:learning:course-ai-product-basics:v1",
    eventType: "课程参与",
    title: "AI 产品入门课参与记录",
    summary: "你保留了课程参与记录，可用于回看或按次附带到机会申请。",
    occurredAt: now(),
    recordedAt: now(),
    verifiableStatus: "PLATFORM_RECORDED",
    visibility: "PRIVATE",
    sourceStatus: "AVAILABLE",
    route: "/apps/argiai-v8/learning/courses/published/ai-product-basics",
  },
  {
    id: "bootcamp-local",
    userId: USER_ID,
    sourceDomain: "LEARNING",
    sourceOwnerId: "learning-bootcamp",
    sourceObjectType: "训练营",
    sourceObjectId: "bootcamp-agent-practice",
    sourceObjectVersion: 1,
    opaqueRef: "opaque:learning:bootcamp-agent-practice:v1",
    eventType: "训练营报名",
    title: "Agent 实战训练营报名记录",
    summary: "记录你主动保留的训练营参与意向，外部结果仍未核验。",
    occurredAt: now(),
    recordedAt: now(),
    verifiableStatus: "EXTERNAL_UNVERIFIED",
    visibility: "PRIVATE",
    sourceStatus: "AVAILABLE",
    route: "/apps/argiai-v8/learning/bootcamps/agent-practice",
  },
  {
    id: "work-local",
    userId: USER_ID,
    sourceDomain: "CREATION",
    sourceOwnerId: "creation-work",
    sourceObjectType: "作品",
    sourceObjectId: "work-forest-script",
    sourceObjectVersion: 2,
    opaqueRef: "opaque:creation:work-forest-script:v2",
    eventType: "作品学习记录",
    title: "《森林里的机器人》创作练习记录",
    summary: "这条记录来自作品版本，只引用作品固定版本，不复制作品正文。",
    occurredAt: now(),
    recordedAt: now(),
    verifiableStatus: "USER_DECLARED",
    visibility: "PRIVATE",
    sourceStatus: "AVAILABLE",
    route: "/apps/argiai-v8/creation/works/forest-robot",
  },
  {
    id: "drift-local",
    userId: USER_ID,
    sourceDomain: "COMMUNITY",
    sourceOwnerId: "community-event",
    sourceObjectType: "活动",
    sourceObjectId: "campus-night",
    sourceObjectVersion: 1,
    opaqueRef: "opaque:community:event-campus-night:v1",
    eventType: "活动参与",
    title: "校园 AI 共创夜参与记录",
    summary: "来源活动已更新，当前不能继续授权给新的用途。",
    occurredAt: now(),
    recordedAt: now(),
    verifiableStatus: "PLATFORM_RECORDED",
    visibility: "PRIVATE",
    sourceStatus: "VERSION_DRIFT",
    route: "/apps/argiai-v8/community/events/campus-night",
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

function readRecords(): LearningRecordProjection[] {
  return readStored(RECORD_STORE_KEY, initialRecords);
}

function writeRecords(items: LearningRecordProjection[]) {
  return writeStored(RECORD_STORE_KEY, items);
}

function readGrants(): LearningRecordPurposeGrant[] {
  return readStored(GRANT_STORE_KEY, []);
}

function writeGrants(items: LearningRecordPurposeGrant[]) {
  return writeStored(GRANT_STORE_KEY, items);
}

function readReceipts(): LearningRecordUseReceipt[] {
  return readStored(RECEIPT_STORE_KEY, []);
}

function writeReceipts(items: LearningRecordUseReceipt[]) {
  return writeStored(RECEIPT_STORE_KEY, items);
}

function assertRecordUsable(record: LearningRecordProjection, expectedVersion: number) {
  if (record.userId !== USER_ID) throw new Error("这条记录不属于当前用户。");
  if (record.sourceObjectVersion !== expectedVersion) throw new Error("来源记录版本已变化，请回到来源重新确认。");
  if (record.sourceStatus !== "AVAILABLE") throw new Error("来源记录当前不可用，不能继续授权。");
}

const fallbackApi = {
  listRecords: async () => readRecords(),
  updateVisibility: async (id: string, version: number, visibility: LearningRecordVisibility) => {
    const records = readRecords();
    const found = records.find((item) => item.id === id);
    if (!found) throw new Error("没有找到这条学习记录。");
    assertRecordUsable(found, version);
    const next = { ...found, visibility };
    writeRecords(records.map((item) => (item.id === id ? next : item)));
    return next;
  },
  listGrants: async () => readGrants(),
  grant: async (input: LearningRecordGrantInput) => {
    const record = readRecords().find((item) => item.id === input.recordId);
    if (!record) throw new Error("没有找到这条学习记录。");
    assertRecordUsable(record, input.expectedSourceObjectVersion);
    const revokedAt = undefined;
    const revokeReason = undefined;
    const next: LearningRecordPurposeGrant = {
      id: makeId("learning-grant"),
      userId: USER_ID,
      recordId: record.id,
      sourceDomain: record.sourceDomain,
      sourceOwnerId: record.sourceOwnerId,
      sourceObjectType: record.sourceObjectType,
      sourceObjectId: record.sourceObjectId,
      sourceObjectVersion: record.sourceObjectVersion,
      opaqueRef: record.opaqueRef,
      purpose: input.purpose,
      receiverContext: input.receiverContext,
      status: "ACTIVE",
      recordVersion: 1,
      domainFactModified: false,
      grantedAt: now(),
      revokedAt,
      revokeReason,
    };
    writeGrants([
      next,
      ...readGrants().filter(
        (item) => !(item.recordId === input.recordId && item.purpose === input.purpose && item.status === "ACTIVE"),
      ),
    ]);
    return next;
  },
  revoke: async (id: string, version: number, reason: string) => {
    const grants = readGrants();
    const found = grants.find((item) => item.id === id);
    if (!found || found.recordVersion !== version || found.status !== "ACTIVE") {
      throw new Error("授权记录已变化，请刷新后再试。");
    }
    const next: LearningRecordPurposeGrant = {
      ...found,
      status: "REVOKED",
      recordVersion: found.recordVersion + 1,
      revokedAt: now(),
      revokeReason: reason,
    };
    writeGrants(grants.map((item) => (item.id === id ? next : item)));
    return next;
  },
  createUseReceipt: async (input: LearningRecordUseRequest) => {
    const grants = readGrants().filter((item) => input.grantIds.includes(item.id));
    if (!grants.length) throw new Error("请先选择并授权至少一条学习记录。");
    const records = readRecords();
    const recordRefs = grants.map((grant) => {
      if (grant.userId !== USER_ID || grant.purpose !== input.purpose || grant.status !== "ACTIVE") {
        throw new Error("有学习记录未完成本用途授权。");
      }
      const source = records.find((record) => record.id === grant.recordId);
      if (!source) throw new Error("来源学习记录不存在。");
      assertRecordUsable(source, grant.sourceObjectVersion);
      return {
        recordId: grant.recordId,
        sourceObjectVersion: grant.sourceObjectVersion,
        title: source.title,
        opaqueRef: grant.opaqueRef,
        purpose: grant.purpose,
      };
    });
    const receipt: LearningRecordUseReceipt = {
      id: makeId("learning-use"),
      userId: USER_ID,
      purpose: input.purpose,
      receiverContext: input.receiverContext,
      status: "USABLE",
      recordVersion: 1,
      recordRefs,
      includesUnselectedRecords: false,
      createdAt: now(),
    };
    writeReceipts([receipt, ...readReceipts()]);
    return receipt;
  },
  getUseReceipt: async (id: string) => {
    const receipt = readReceipts().find((item) => item.id === id);
    if (!receipt) throw new Error("没有找到这次使用回执。");
    return receipt;
  },
  exceptions: async () => readRecords().filter((item) => item.sourceStatus !== "AVAILABLE"),
};

async function withFallback<T>(remote: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
  if (!USE_REMOTE) return fallback();
  try {
    return await remote();
  } catch {
    return fallback();
  }
}

export const learningRecordApi = {
  listRecords: () =>
    withFallback(
      () => request<LearningRecordProjection[]>("/argiai/m/profile/learning-records"),
      fallbackApi.listRecords,
    ),
  updateVisibility: (id: string, version: number, visibility: LearningRecordVisibility) =>
    withFallback(
      () =>
        request<LearningRecordProjection>(
          `/argiai/m/profile/learning-records/${id}/visibility?version=${version}`,
          json({ visibility }),
        ),
      () => fallbackApi.updateVisibility(id, version, visibility),
    ),
  listGrants: () =>
    withFallback(
      () => request<LearningRecordPurposeGrant[]>("/argiai/m/profile/learning-record-grants"),
      fallbackApi.listGrants,
    ),
  grant: (input: LearningRecordGrantInput) =>
    withFallback(
      () => request<LearningRecordPurposeGrant>("/argiai/m/profile/learning-record-grants", json(input)),
      () => fallbackApi.grant(input),
    ),
  revoke: (grant: LearningRecordPurposeGrant, reason: string) =>
    withFallback(
      () =>
        request<LearningRecordPurposeGrant>(
          `/argiai/m/profile/learning-record-grants/${grant.id}/revoke?version=${grant.recordVersion}`,
          json({ reason }),
        ),
      () => fallbackApi.revoke(grant.id, grant.recordVersion, reason),
    ),
  createUseReceipt: (input: LearningRecordUseRequest) =>
    withFallback(
      () => request<LearningRecordUseReceipt>("/argiai/m/profile/learning-record-use-receipts", json(input)),
      () => fallbackApi.createUseReceipt(input),
    ),
  getUseReceipt: (id: string) =>
    withFallback(
      () => request<LearningRecordUseReceipt>(`/argiai/m/profile/learning-record-use-receipts/${id}`),
      () => fallbackApi.getUseReceipt(id),
    ),
  exceptions: () =>
    withFallback(
      () => adminRequest<LearningRecordProjection[]>("/argiai/a/profile/learning-record-exceptions"),
      fallbackApi.exceptions,
    ),
};
