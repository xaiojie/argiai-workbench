import React from "react";

/**
 * 社区外部分享与 OG 元信息统一工具：
 * 1) 详情页挂载时动态写入 document.title / description / og:title / og:description / og:url，
 *    确保外部分享链接预览与页面内容一致；
 * 2) 点击分享时优先调用系统分享（移动端 Web Share），桌面端自动生成干净短链 + 推荐语写入剪贴板。
 */

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  if (typeof document === "undefined" || !content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export function cleanShareUrl(rawUrl?: string): string {
  try {
    const u = new URL(rawUrl || window.location.href);
    u.searchParams.delete("from");
    u.searchParams.delete("utm_source");
    return u.toString();
  } catch {
    return rawUrl || (typeof window !== "undefined" ? window.location.href : "");
  }
}

export function usePageShareMeta(title: string, description: string, route?: string) {
  React.useEffect(() => {
    if (typeof document === "undefined" || !title) return;
    const prevTitle = document.title;
    const cleanTitle = `${title} · 阿吉社区`;
    const desc = (description || title).slice(0, 160);
    const url = cleanShareUrl(route ? `${window.location.origin}${route}` : window.location.href);
    document.title = cleanTitle;
    upsertMeta("name", "description", desc);
    upsertMeta("property", "og:title", cleanTitle);
    upsertMeta("property", "og:description", desc);
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:type", "article");
    return () => {
      document.title = prevTitle;
    };
  }, [title, description, route]);
}

export async function shareCommunityPage(opts: {
  title: string;
  summary?: string;
  kind?: string;
  url?: string;
}): Promise<"shared" | "copied"> {
  const url = cleanShareUrl(opts.url);
  const tag = opts.kind ? `[${opts.kind}] ` : "";
  const summary = (opts.summary || "").trim().slice(0, 90);
  const text = summary
    ? `【阿吉社区】${tag}${opts.title}\n${summary}\n${url}`
    : `【阿吉社区】${tag}${opts.title}\n${url}`;

  if (typeof navigator !== "undefined" && typeof (navigator as Navigator & { share?: unknown }).share === "function") {
    try {
      await navigator.share({ title: `${opts.title} · 阿吉社区`, text: summary || opts.title, url });
      return "shared";
    } catch {
      // 用户取消或浏览器拒绝，降级为复制分享卡片文案
    }
  }
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    // 兼容无 clipboard 权限环境
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch {
      /* ignore */
    }
  }
  return "copied";
}
