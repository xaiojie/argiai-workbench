#!/usr/bin/env node
/**
 * 将 community/src/data 中的全站 5 大板块（阿吉社区 / AI 学习 / AI 能力 / AI 硬件 / 阿吉创作）
 * 存量内容导出为 backend/app/core/community_seed.json，供 MySQL CMS 启动自动同步与后台富文本管理。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "../../admin/node_modules/vite/dist/node/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const communityRoot = path.resolve(__dirname, "..");
const outPath = path.resolve(communityRoot, "..", "backend", "app", "core", "community_seed.json");

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function detailBodyToHtml(item, body, dailyMap) {
  // 1) 阿吉观察日报条目优先取 dailyData 完整段落
  const dailyMatch = String(item.route || "").match(/^\/community\/daily\/entry\/(.+)$/);
  if (dailyMatch && dailyMap.has(dailyMatch[1])) {
    const d = dailyMap.get(dailyMatch[1]);
    const parts = [];
    if (d.lead) parts.push(`<blockquote><p>${escHtml(d.lead)}</p></blockquote>`);
    for (const p of d.paras || []) {
      parts.push(`<p>${escHtml(p)}</p>`);
    }
    if (d.closing) parts.push(`<p><strong>编辑观察：</strong>${escHtml(d.closing)}</p>`);
    if (d.sourceNote) parts.push(`<p><em>来源：${escHtml(d.source)} · ${escHtml(d.sourceNote)}</em></p>`);
    return parts.join("\n");
  }

  // 2) 标准 DETAIL_BODY 富结构转换
  if (body && !body.pending) {
    const parts = [];
    if (body.lead) {
      parts.push(`<p>${escHtml(body.lead)}</p>`);
    }
    for (const sec of body.secs || []) {
      if (sec.h) parts.push(`<h2>${escHtml(sec.h)}</h2>`);
      if (sec.p) parts.push(`<p>${escHtml(sec.p)}</p>`);
      if (sec.img && !sec.video) {
        parts.push(`<p><img src="${escHtml(sec.img)}" alt="${escHtml(sec.cap || sec.h || item.title)}" /></p>`);
      }
      if (Array.isArray(sec.list) && sec.list.length) {
        const tag = sec.num ? "ol" : "ul";
        parts.push(`<${tag}>${sec.list.map((li) => `<li><p>${escHtml(li)}</p></li>`).join("")}</${tag}>`);
      }
      if (Array.isArray(sec.table) && sec.table.length) {
        const rows = sec.table
          .map((r) => `<tr><th><p>${escHtml(r.k)}</p></th><td><p>${escHtml(r.v)}</p></td></tr>`)
          .join("");
        parts.push(`<table><tbody>${rows}</tbody></table>`);
      }
    }
    if (Array.isArray(body.steps) && body.steps.length) {
      parts.push(`<h2>参与与使用步骤</h2>`);
      parts.push(`<ol>${body.steps.map((s) => `<li><p>${escHtml(s)}</p></li>`).join("")}</ol>`);
    }
    if (Array.isArray(body.faq) && body.faq.length) {
      parts.push(`<h2>常见问题</h2>`);
      for (const qa of body.faq) {
        parts.push(`<h3>${escHtml(qa.q)}</h3>`);
        parts.push(`<p>${escHtml(qa.a)}</p>`);
      }
    }
    if (parts.length) return parts.join("\n");
  }

  // 3) 兜底：使用 summary + facts 构建干净 HTML
  const fallback = [];
  if (item.summary) fallback.push(`<p>${escHtml(item.summary)}</p>`);
  const facts = (item.facts || []).filter((f) => f && !/^(重点|Stats)\s*[:：]/i.test(f));
  if (facts.length) {
    fallback.push(`<h2>核心信息</h2>`);
    fallback.push(`<ul>${facts.map((f) => `<li><p>${escHtml(f)}</p></li>`).join("")}</ul>`);
  }
  return fallback.join("\n") || `<p>${escHtml(item.title)}</p>`;
}

function inferSectionRoute(module, route, pageRoute) {
  if (pageRoute && pageRoute.split("/").length === 3 && pageRoute.startsWith(`/${module}/`)) {
    return pageRoute;
  }
  const parts = String(route || "").split("/").filter(Boolean);
  if (parts.length >= 2) {
    return `/${parts[0]}/${parts[1]}`;
  }
  return `/${module}`;
}

const server = await createServer({
  root: communityRoot,
  configFile: false,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});

try {
  const cat = await server.ssrLoadModule("/src/data/v2PageCatalog.ts");
  const bodyMod = await server.ssrLoadModule("/src/data/detailBody.ts");
  const dailyMod = await server.ssrLoadModule("/src/data/dailyData.ts");

  const dailyMap = new Map((dailyMod.DAILY_ARTICLES || []).map((a) => [a.id, a]));
  const detailBodies = bodyMod.DETAIL_BODY || {};

  // 先收集每个 item 所属的 list 路由，保证 section_route 精准对齐二级栏目
  const routeToListRoute = new Map();
  for (const page of cat.V2_PAGE_CONFIGS) {
    if (page.module === "profile") continue;
    if (page.kind === "list") {
      for (const it of page.items || []) {
        if (it?.route && !routeToListRoute.has(it.route)) {
          routeToListRoute.set(it.route, page.route);
        }
      }
    }
    if (page.kind === "landing") {
      for (const sec of page.sections || []) {
        for (const it of sec.items || []) {
          if (it?.route && !routeToListRoute.has(it.route)) {
            routeToListRoute.set(it.route, sec.route);
          }
        }
      }
    }
  }

  const seen = new Set();
  const records = [];
  let idx = 0;

  for (const page of cat.V2_PAGE_CONFIGS) {
    if (page.module === "profile") continue;
    const candidates = [
      ...(page.items || []),
      ...(page.item ? [page.item] : []),
      ...((page.sections || []).flatMap((s) => s.items || [])),
    ];
    for (const it of candidates) {
      if (!it?.id || !it?.route || seen.has(it.route)) continue;
      if (it.route.startsWith("/profile")) continue;
      seen.add(it.route);
      idx += 1;

      const listRoute = routeToListRoute.get(it.route) || "";
      const sectionRoute = inferSectionRoute(page.module, it.route, listRoute);
      const richBody = detailBodyToHtml(it, detailBodies[it.id] || detailBodies[it.route], dailyMap);

      records.push({
        source_route: it.route,
        module: page.module,
        section_route: sectionRoute,
        kind: it.type || "资讯",
        title: it.title || it.id,
        summary: it.summary || "",
        body: richBody,
        body_format: "html",
        cover_url: it.cover || "",
        link_url: it.route,
        tags: Array.isArray(it.tags) ? it.tags : [],
        status: "published",
        status_label: it.statusLabel || "",
        pinned: false,
        sort_order: Math.max(1, 500 - idx),
        author: it.provider || "阿吉社区",
      });
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(records, null, 2), "utf-8");

  const stats = {};
  for (const r of records) stats[r.module] = (stats[r.module] || 0) + 1;
  console.log(`Exported ${records.length} CMS seed records to ${outPath}`);
  console.log("By module:", stats);
} finally {
  await server.close();
}
