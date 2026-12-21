/**
 * 全站 5 大板块（阿吉社区 / AI 学习 / AI 能力 / AI 硬件 / 阿吉创作）CMS 实时数据融合层。
 *
 * 规则：
 * 1. 后台下线为草稿 / 归档 / 删除的存量条目（hiddenRoutes）立即在前台隐藏；
 * 2. 后台编辑过的存量条目（bySourceRoute）实时覆写前台标题、摘要、封面、标签、类型、状态角标及详情富文本正文；
 * 3. 后台新建发布的 CMS 文章（source_route === ''）实时插入对应一级板块与二级栏目列表，点击进入 `/article/:id` 富文本阅读页。
 */
import type { V2CatalogItem, V2Module, V2PageConfig } from "../data/v2PageCatalog";
import type { PublicCmsItem } from "./workbenchBridge";

export interface CmsSnapshot {
  loaded: boolean;
  items: PublicCmsItem[];
  hiddenRoutes: Set<string>;
  bySourceRoute: Map<string, PublicCmsItem>;
  byId: Map<string, PublicCmsItem>;
  customItems: PublicCmsItem[];
}

export const EMPTY_CMS_SNAPSHOT: CmsSnapshot = {
  loaded: false,
  items: [],
  hiddenRoutes: new Set<string>(),
  bySourceRoute: new Map<string, PublicCmsItem>(),
  byId: new Map<string, PublicCmsItem>(),
  customItems: [],
};

const DATA_OWNER_MAP: Record<string, V2CatalogItem["dataOwner"]> = {
  learning: "AI学习",
  community: "社区",
  capabilities: "AI能力",
  creation: "内容创作",
  hardware: "AI硬件",
  profile: "用户系统",
};

export function buildCmsSnapshot(items: PublicCmsItem[], hiddenRoutes: string[]): CmsSnapshot {
  const bySourceRoute = new Map<string, PublicCmsItem>();
  const byId = new Map<string, PublicCmsItem>();
  const customItems: PublicCmsItem[] = [];

  for (const it of items) {
    if (!it?.id) continue;
    byId.set(it.id, it);
    const sr = (it.source_route || "").trim();
    if (sr) {
      bySourceRoute.set(sr, it);
    } else {
      customItems.push(it);
    }
  }

  return {
    loaded: true,
    items,
    hiddenRoutes: new Set(hiddenRoutes.filter(Boolean)),
    bySourceRoute,
    byId,
    customItems,
  };
}

export function cmsItemToCatalogItem(it: PublicCmsItem): V2CatalogItem {
  const sr = (it.source_route || "").trim();
  const extLink = (it.link_url || "").trim();
  // 新建文章默认进站内富文本阅读页 `/article/:id`；若只填了外链且无正文则直跳外链
  const route = sr || (extLink && !it.has_body && !it.body ? extLink : `/article/${it.id}`);
  return {
    id: it.id,
    type: it.kind || "资讯",
    title: it.title || "未命名文章",
    summary: it.summary || "",
    provider: it.author || "阿吉社区",
    route,
    status: route.startsWith("http") ? "external" : "open",
    statusLabel: it.status_label || (it.pinned ? "精选" : "最新"),
    tags: Array.isArray(it.tags) ? it.tags : [],
    source: "后台 CMS 发布",
    updatedAt: (it.updated_at || it.created_at || "").slice(0, 10) || "2026-12-21",
    action: "查看详情",
    facts: [],
    cover: it.cover_url || "",
    dataOwner: DATA_OWNER_MAP[it.module] || "社区",
  };
}

export function overlayStaticItem(it: V2CatalogItem, cms: CmsSnapshot): V2CatalogItem | null {
  if (!it?.route) return it;
  if (cms.hiddenRoutes.has(it.route)) return null;
  const ov = cms.bySourceRoute.get(it.route);
  if (!ov) return it;
  return {
    ...it,
    title: ov.title || it.title,
    summary: ov.summary !== undefined ? ov.summary : it.summary,
    type: ov.kind || it.type,
    provider: ov.author || it.provider,
    tags: Array.isArray(ov.tags) && ov.tags.length ? ov.tags : it.tags,
    cover: ov.cover_url || it.cover,
    statusLabel: ov.status_label || it.statusLabel,
    updatedAt: (ov.updated_at || it.updatedAt || "").slice(0, 10),
  };
}

export function mergeCatalogItems(
  staticItems: V2CatalogItem[],
  cms: CmsSnapshot,
  opts: {
    module: V2Module;
    sectionRoute?: string;
    includeFallbackToFirstSection?: boolean;
  },
): V2CatalogItem[] {
  const mergedStatic: V2CatalogItem[] = [];
  const seenRoutes = new Set<string>();

  for (const it of staticItems) {
    const overlaid = overlayStaticItem(it, cms);
    if (!overlaid) continue;
    seenRoutes.add(overlaid.route);
    mergedStatic.push(overlaid);
  }

  const customMatches = cms.customItems
    .filter((c) => {
      if (c.module !== opts.module) return false;
      const sec = (c.section_route || "").trim();
      if (opts.sectionRoute) {
        if (sec === opts.sectionRoute) return true;
        if (opts.includeFallbackToFirstSection && (!sec || sec === `/${opts.module}`)) return true;
        return false;
      }
      return true;
    })
    .map(cmsItemToCatalogItem)
    .filter((c) => !seenRoutes.has(c.route));

  // 新建 CMS 文章展示在最前排（已按 pinned DESC, sort_order DESC, created_at DESC 排序）
  return [...customMatches, ...mergedStatic];
}

export function mergePageConfig(config: V2PageConfig, cms: CmsSnapshot): V2PageConfig {
  if (!cms.loaded) return config;

  if (config.kind === "landing" && Array.isArray(config.sections)) {
    const sections = config.sections.map((sec, idx) => ({
      ...sec,
      items: mergeCatalogItems(sec.items || [], cms, {
        module: config.module,
        sectionRoute: sec.route,
        includeFallbackToFirstSection: idx === 0,
      }),
    }));
    return { ...config, sections };
  }

  if (config.kind === "list") {
    return {
      ...config,
      items: mergeCatalogItems(config.items || [], cms, {
        module: config.module,
        sectionRoute: config.route,
      }),
    };
  }

  if (config.kind === "detail" && config.item) {
    const overlaid = overlayStaticItem(config.item, cms);
    if (!overlaid) {
      return { ...config, item: undefined };
    }
    return { ...config, item: overlaid, title: overlaid.title, summary: overlaid.summary };
  }

  return config;
}

/** 前端纵深防御 HTML 清洗 + 兼容旧纯文本自动转段落 */
export function toRenderableHtml(raw: string, bodyFormat?: string): string {
  const s = (raw || "").trim();
  if (!s) return "";
  const isHtml = bodyFormat === "html" || /<(p|h[1-6]|div|ul|ol|blockquote|pre|table|img|hr|br)\b/i.test(s);
  if (!isHtml) {
    return s
      .split(/\n{2,}/)
      .map((para) => {
        const esc = para
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br />");
        return `<p>${esc}</p>`;
      })
      .join("\n");
  }
  return s
    .replace(/<\s*(script|style|iframe|object|embed|applet|form|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(\b(?:href|src|xlink:href)\s*=\s*)(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi, '$1"#blocked"');
}
