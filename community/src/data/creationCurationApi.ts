const configuredApiBase = import.meta.env.VITE_ARGIAI_CREATION_CURATION_API_BASE?.replace(/\/$/, "");
const API_BASE = configuredApiBase ?? (import.meta.env.DEV ? "" : "/soar-api");

export type CreationCurationKind = "REVIEW" | "CURATION_TOPIC";
export type CurationRightsStatus = "CLEAR" | "UNKNOWN" | "EXPIRED" | "RESTRICTED";
export type CurationReferenceStatus = "ACTIVE" | "SOURCE_INVALID" | "VERSION_DRIFT" | "UNPUBLISHED" | "RIGHTS_UNKNOWN";

export type CurationOpaqueRef = {
  displayRole: string;
  sourceObjectId: string;
  sourceVersion: number;
  title: string;
  route: string;
  status: CurationReferenceStatus;
};

export type PublishedCreationCuration = {
  id: string;
  contentId: string;
  slug: string;
  versionNumber: number;
  kind: CreationCurationKind;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  workRefs: CurationOpaqueRef[];
  authorRefs: CurationOpaqueRef[];
  relatedReviewRoutes: string[];
  relatedContentRoutes: string[];
  sourceName: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  rightsStatement: string;
  rightsStatus: CurationRightsStatus;
  displayScope: string;
  standaloneColumnAllowed: boolean;
  route: string;
  changelog: string;
  publishedAt: string;
};

const headers = import.meta.env.DEV ? { "X-Argi-Synthetic-Creation-Curation-Author": "creation-preview-author" } : undefined;

const fallbackItems: PublishedCreationCuration[] = [
  {
    id: "seed-review-seventh-recruit-v1",
    contentId: "review-seventh-recruit",
    slug: "review-seventh-recruit",
    versionNumber: 1,
    kind: "REVIEW",
    title: "第七次招新的影像叙事为什么成立",
    summary: "围绕作品节奏、声音素材和角色关系做一次策展式解读。",
    body: "这篇影评关注《第七次招新》如何用招新场景组织角色关系。作品没有把 AI 当成炫技中心，而是用一段无人承认的录音，把社团、角色和素材之间的关系推到台前。影评只引用作品和作者的公开版本，不复制作品正文，也不复制作者身份事实。",
    tags: ["影评", "校园", "AI影像"],
    workRefs: [
      { displayRole: "作品", sourceObjectId: "work-seventh-recruit", sourceVersion: 1, title: "第七次招新", route: "/creation/works/seventh-recruit", status: "ACTIVE" },
    ],
    authorRefs: [
      { displayRole: "作者", sourceObjectId: "author-linyan", sourceVersion: 1, title: "林言", route: "/creation/authors/author-linyan", status: "ACTIVE" },
    ],
    relatedReviewRoutes: [],
    relatedContentRoutes: ["/creation/works/seventh-recruit"],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/reviews/seventh-recruit",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "作者授权站内展示影评内容",
    rightsStatus: "CLEAR",
    displayScope: "站内公开展示",
    standaloneColumnAllowed: false,
    route: "/creation/reviews/review-seventh-recruit",
    changelog: "首次发布",
    publishedAt: "2026-08-21T10:10:00Z",
  },
  {
    id: "seed-topic-campus-ai-v1",
    contentId: "topic-campus-ai",
    slug: "topic-campus-ai",
    versionNumber: 1,
    kind: "CURATION_TOPIC",
    title: "校园AI影像专题",
    summary: "把校园、AI影像和角色叙事放在同一条阅读线索里。",
    body: "这个专题把作品、作者和影评组织成一条可继续阅读的内容线。它不是新的独立栏目，也不复制作品或作者事实；用户从作品、内容创作入口或关联专题进入，再回到原作品继续阅读。",
    tags: ["专题", "校园", "AI影像"],
    workRefs: [
      { displayRole: "作品", sourceObjectId: "work-seventh-recruit", sourceVersion: 1, title: "第七次招新", route: "/creation/works/seventh-recruit", status: "ACTIVE" },
    ],
    authorRefs: [
      { displayRole: "作者", sourceObjectId: "author-linyan", sourceVersion: 1, title: "林言", route: "/creation/authors/author-linyan", status: "ACTIVE" },
    ],
    relatedReviewRoutes: ["/creation/reviews/review-seventh-recruit"],
    relatedContentRoutes: ["/creation/works/seventh-recruit"],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/topics/campus-ai",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "专题内容授权站内展示",
    rightsStatus: "CLEAR",
    displayScope: "站内公开展示",
    standaloneColumnAllowed: false,
    route: "/creation/columns/campus-ai",
    changelog: "首次发布",
    publishedAt: "2026-08-21T10:10:00Z",
  },
];

async function request<T>(path: string): Promise<T> {
  if (!API_BASE) throw new Error("LOCAL_SYNTHETIC_PREVIEW");
  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  return payload.data as T;
}

const bySlug = (slug: string, kind: CreationCurationKind) => {
  const item = fallbackItems.find((entry) => entry.slug === slug && entry.kind === kind);
  if (!item) throw new Error("影评或专题当前不可查看");
  return item;
};

export const creationCurationApi = {
  reviewsByWork: async (workSlug: string) => {
    try {
      return await request<PublishedCreationCuration[]>(`/argiai/m/creation/reviews?workSlug=${encodeURIComponent(workSlug)}`);
    } catch {
      return fallbackItems.filter((entry) => entry.kind === "REVIEW" && entry.workRefs.some((ref) => ref.route.endsWith(`/${workSlug}`)));
    }
  },
  topicsForCreation: async () => {
    try {
      return await request<PublishedCreationCuration[]>("/argiai/m/creation/curation-topics?entry=creation");
    } catch {
      return fallbackItems.filter((entry) => entry.kind === "CURATION_TOPIC");
    }
  },
  reviewDetail: async (slug: string) => {
    try {
      return await request<PublishedCreationCuration>(`/argiai/m/creation/reviews/${slug}`);
    } catch {
      return bySlug(slug, "REVIEW");
    }
  },
  topicDetail: async (slug: string) => {
    try {
      return await request<PublishedCreationCuration>(`/argiai/m/creation/curation-topics/${slug}`);
    } catch {
      return bySlug(slug, "CURATION_TOPIC");
    }
  },
};

export const curationKindLabel: Record<CreationCurationKind, string> = {
  REVIEW: "影评",
  CURATION_TOPIC: "专题",
};
