import type { DetailBody } from "./detailBody";

/* ============================================================
   v8.31 知识内容编辑：作者 / 运营人员在编辑后台改稿，
   草稿保存在本机（演示态不发布），详情页同地址即时生效。
   ============================================================ */

export type KnowledgeDraftSec = {
  h: string;
  p: string;
  img?: string;
  video?: string;
  cap?: string;
};

export type KnowledgeDraft = {
  title: string;
  author: string;
  lead: string;
  secs: KnowledgeDraftSec[];
};

const keyOf = (route: string) => `way-knowledge-draft:${route}`;

export function readKnowledgeDraft(route: string): KnowledgeDraft | null {
  try {
    const raw = window.localStorage.getItem(keyOf(route));
    if (!raw) return null;
    const d = JSON.parse(raw) as KnowledgeDraft;
    if (!d || typeof d !== "object" || !Array.isArray(d.secs)) return null;
    return d;
  } catch {
    return null;
  }
}

export function writeKnowledgeDraft(route: string, draft: KnowledgeDraft): boolean {
  try {
    window.localStorage.setItem(keyOf(route), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearKnowledgeDraft(route: string): void {
  try {
    window.localStorage.removeItem(keyOf(route));
  } catch {
    /* ignore */
  }
}

export function hasKnowledgeDraft(route: string): boolean {
  return readKnowledgeDraft(route) !== null;
}

/** 有草稿时正文以草稿为准（标题/作者由详情页单独取草稿字段） */
export function draftOverlay(route: string, body: DetailBody): DetailBody {
  const d = readKnowledgeDraft(route);
  if (!d) return body;
  const secs = d.secs
    .map((s) => ({ h: (s.h || "").trim(), p: (s.p || "").trim(), img: s.img, video: s.video, cap: s.cap }))
    .filter((s) => s.h || s.p);
  if (!secs.length) return body;
  return { ...body, lead: d.lead.trim() || body.lead, secs };
}
