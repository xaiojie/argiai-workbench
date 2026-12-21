const configuredApiBase = import.meta.env.VITE_ARGIAI_CREATION_WORK_API_BASE?.replace(/\/$/, "");
const API_BASE = configuredApiBase ?? (import.meta.env.DEV ? "" : "/soar-api");

export type WorkKind = "NOVEL" | "SCRIPT" | "SHORT_VIDEO" | "MUSIC" | "DIGITAL_HUMAN_IP" | "GAME";
export type ContentEntryMode = "INTERNAL_READING" | "NATIVE_MEDIA" | "EXTERNAL_LINK" | "UNAVAILABLE";
export type RightsStatus = "CLEAR" | "UNKNOWN" | "EXPIRED" | "RESTRICTED";
export type ReferenceStatus = "ACTIVE" | "SOURCE_INVALID" | "RIGHTS_UNKNOWN" | "VERSION_DRIFT";

export type OpaqueContentRef = {
  displayRole: string;
  sourceObjectId: string;
  sourceVersion: number;
  title: string;
  route: string;
  status: ReferenceStatus;
};

export type PublishedCreationWork = {
  id: string;
  workId: string;
  slug: string;
  versionNumber: number;
  title: string;
  kind: WorkKind;
  summary: string;
  tags: string[];
  authorRefs: OpaqueContentRef[];
  ipRefs: OpaqueContentRef[];
  materialRefs: OpaqueContentRef[];
  sourceName: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  rightsStatement: string;
  rightsStatus: RightsStatus;
  displayScope: string;
  contentEntryMode: ContentEntryMode;
  externalUrl?: string | null;
  mediaRef?: string | null;
  changelog: string;
  publishedAt: string;
  externalPublishedVerified: boolean;
};

export type WorkReadingView = {
  workId: string;
  slug: string;
  workTitle: string;
  versionNumber: number;
  sourceName: string;
  rightsStatement: string;
  externalPublishedVerified: boolean;
  chapters: Array<{ title: string; heading: string; body: string }>;
};

const headers = import.meta.env.DEV
  ? { "X-Argi-Synthetic-Creation-Author": "creation-preview-author" }
  : undefined;

const fallbackWorks: PublishedCreationWork[] = [
  {
    id: "seed-work-seventh-recruit-v1",
    workId: "creation-work-seed-seventh-recruit",
    slug: "seventh-recruit",
    versionNumber: 1,
    title: "第七次招新",
    kind: "SCRIPT",
    summary: "校园机器人社团连续六次招新失败，第七次演示前出现了一段无人承认的录音。",
    tags: ["校园", "AI影像", "作者"],
    authorRefs: [
      {
        displayRole: "作者",
        sourceObjectId: "author-linyan",
        sourceVersion: 1,
        title: "林言",
        route: "/creation/authors/author-linyan",
        status: "ACTIVE",
      },
    ],
    ipRefs: [
      {
        displayRole: "IP/角色",
        sourceObjectId: "ip-robot-seven",
        sourceVersion: 1,
        title: "七号社员",
        route: "/creation/ips/ip-robot-seven",
        status: "ACTIVE",
      },
    ],
    materialRefs: [
      {
        displayRole: "素材",
        sourceObjectId: "material-campus-sound",
        sourceVersion: 1,
        title: "校园声音素材",
        route: "/creation/ips/material-campus-sound",
        status: "ACTIVE",
      },
    ],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/source",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "经作者授权站内展示",
    rightsStatus: "CLEAR",
    displayScope: "站内公开阅读",
    contentEntryMode: "INTERNAL_READING",
    changelog: "首次发布",
    publishedAt: "2026-08-21T09:20:00Z",
    externalPublishedVerified: false,
  },
];

const fallbackReading: WorkReadingView = {
  workId: "creation-work-seed-seventh-recruit",
  slug: "seventh-recruit",
  workTitle: "第七次招新",
  versionNumber: 1,
  sourceName: "Argi内容编辑",
  rightsStatement: "经作者授权站内展示",
  externalPublishedVerified: false,
  chapters: [
    {
      title: "第一章",
      heading: "第七次招新",
      body: "第七次招新的桌子摆在操场边。社团成员把旧横幅摊开，才发现角落多了一行没人写过的字。",
    },
    {
      title: "第二章",
      heading: "未知的录音",
      body: "机器人播放了一段没有人承认录过的声音。声音里有人说：如果这次还失败，就先问问失败到底保护了谁。",
    },
    {
      title: "第三章",
      heading: "门被推开以后",
      body: "新成员推门进来，社团第一次没有急着解释失败。他们把作品、角色和声音素材摆在一起，决定先把故事讲清楚。",
    },
  ],
};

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

export const creationWorkApi = {
  list: async () => {
    try {
      return await request<PublishedCreationWork[]>("/argiai/m/creation/works");
    } catch {
      return fallbackWorks;
    }
  },
  detail: async (slug: string) => {
    try {
      return await request<PublishedCreationWork>(`/argiai/m/creation/works/${slug}`);
    } catch {
      const item = fallbackWorks.find((work) => work.slug === slug);
      if (!item) throw new Error("作品数据暂时不可读取");
      return item;
    }
  },
  read: async (slug: string) => {
    try {
      return await request<WorkReadingView>(`/argiai/m/creation/works/${slug}/read`);
    } catch {
      if (slug !== fallbackReading.slug) throw new Error("作品阅读页暂时不可读取");
      return fallbackReading;
    }
  },
};

export const workKindLabel: Record<WorkKind, string> = {
  NOVEL: "小说",
  SCRIPT: "剧本",
  SHORT_VIDEO: "短剧/视频",
  MUSIC: "音乐/声音",
  DIGITAL_HUMAN_IP: "数字人 IP",
  GAME: "游戏",
};

export const entryModeLabel: Record<ContentEntryMode, string> = {
  INTERNAL_READING: "站内连续阅读",
  NATIVE_MEDIA: "站内播放",
  EXTERNAL_LINK: "外部入口",
  UNAVAILABLE: "暂不可观看",
};
