const configuredApiBase = import.meta.env.VITE_ARGIAI_CREATION_ASSET_API_BASE?.replace(/\/$/, "");
const API_BASE = configuredApiBase ?? (import.meta.env.DEV ? "" : "/soar-api");

export type CreationReferenceAssetKind = "AUTHOR_PROFILE" | "IP_ROLE" | "MATERIAL";
export type CreationReferenceAssetRightsStatus = "CLEAR" | "UNKNOWN" | "EXPIRED" | "RESTRICTED";

export type PublishedCreationReferenceAsset = {
  id: string;
  assetId: string;
  slug: string;
  versionNumber: number;
  kind: CreationReferenceAssetKind;
  title: string;
  summary: string;
  userRef?: string | null;
  professionalDirections: string[];
  capabilityTags: string[];
  relatedWorks: string[];
  sourceName: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  rightsStatement: string;
  rightsStatus: CreationReferenceAssetRightsStatus;
  displayScope: string;
  relationColor?: string | null;
  route: string;
  changelog: string;
  publishedAt: string;
  identityVerified: boolean;
};

const headers = import.meta.env.DEV ? { "X-Argi-Synthetic-Creation-Asset-Owner": "creation-preview-owner" } : undefined;

const fallbackAssets: PublishedCreationReferenceAsset[] = [
  {
    id: "seed-author-linyan-v1",
    assetId: "author-linyan",
    slug: "author-linyan",
    versionNumber: 1,
    kind: "AUTHOR_PROFILE",
    title: "林言",
    summary: "专注校园科幻与 AI 影像策展的作者。这里展示的是内容创作域的公开创作资料，不代表平台身份认证。",
    userRef: "user-opaque-linyan",
    professionalDirections: ["作家", "编辑"],
    capabilityTags: ["编剧", "AI影像策展"],
    relatedWorks: ["第七次招新"],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/authors/linyan",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "本人授权站内展示公开创作资料",
    rightsStatus: "CLEAR",
    displayScope: "站内公开展示",
    relationColor: "蓝",
    route: "/creation/authors/author-linyan",
    changelog: "首次创建",
    publishedAt: "2026-08-21T09:20:00Z",
    identityVerified: false,
  },
  {
    id: "seed-ip-robot-seven-v1",
    assetId: "ip-robot-seven",
    slug: "ip-robot-seven",
    versionNumber: 1,
    kind: "IP_ROLE",
    title: "七号社员",
    summary: "校园机器人社团中的核心角色，承载连续阅读作品的世界观入口。",
    professionalDirections: [],
    capabilityTags: ["角色设定", "校园科幻"],
    relatedWorks: ["第七次招新"],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/ip/robot-seven",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "角色设定授权站内展示",
    rightsStatus: "CLEAR",
    displayScope: "站内公开展示",
    relationColor: "紫",
    route: "/creation/ips/ip-robot-seven",
    changelog: "首次创建",
    publishedAt: "2026-08-21T09:20:00Z",
    identityVerified: false,
  },
  {
    id: "seed-material-campus-sound-v1",
    assetId: "material-campus-sound",
    slug: "material-campus-sound",
    versionNumber: 1,
    kind: "MATERIAL",
    title: "校园声音素材",
    summary: "用于短剧和连续阅读配套的校园环境声。页面只说明来源、权利和可见范围，不提供真实下载。",
    professionalDirections: [],
    capabilityTags: ["声音素材"],
    relatedWorks: ["第七次招新"],
    sourceName: "Argi内容编辑",
    sourceUrl: "https://example.org/materials/campus-sound",
    sourceCheckedAt: "2026-08-21",
    rightsStatement: "素材权利方授权站内展示",
    rightsStatus: "CLEAR",
    displayScope: "站内公开展示",
    relationColor: "橙",
    route: "/creation/ips/material-campus-sound",
    changelog: "首次创建",
    publishedAt: "2026-08-21T09:20:00Z",
    identityVerified: false,
  },
];

async function request<T>(path: string): Promise<T> {
  if (!API_BASE) throw new Error("LOCAL_SYNTHETIC_PREVIEW");
  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  return payload.data as T;
}

export const creationReferenceAssetApi = {
  list: async (kind: CreationReferenceAssetKind) => {
    try {
      return await request<PublishedCreationReferenceAsset[]>(`/argiai/m/creation/reference-assets?kind=${kind}`);
    } catch {
      return fallbackAssets.filter((item) => item.kind === kind);
    }
  },
  detail: async (slug: string, kind?: CreationReferenceAssetKind) => {
    try {
      return await request<PublishedCreationReferenceAsset>(`/argiai/m/creation/reference-assets/${slug}`);
    } catch {
      const normalizedSlug =
        kind === "AUTHOR_PROFILE" && !slug.startsWith("author-")
          ? `author-${slug}`
          : kind === "IP_ROLE" && !slug.startsWith("ip-")
            ? `ip-${slug}`
            : slug;
      const item = fallbackAssets.find((asset) => asset.slug === normalizedSlug);
      if (!item) throw new Error("引用资产当前不可查看");
      return item;
    }
  },
};

export const referenceAssetKindLabel: Record<CreationReferenceAssetKind, string> = {
  AUTHOR_PROFILE: "作者公开创作资料",
  IP_ROLE: "IP / 角色",
  MATERIAL: "素材",
};
