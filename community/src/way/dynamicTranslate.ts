/**
 * 阿吉社区动态目录卡片批量按需翻译服务（配合后端 POST /api/i18n/translate 与 MySQL 持久缓存）。
 * - 本地内存 + localStorage 双层缓存，避免重复请求；
 * - 50ms 合并防抖窗口，每次最多 24 条短文本，单个接口失败时优雅回退中文原文本；
 * - 仅在 lang === 'ja' || lang === 'en' 时触发，zh 零开销。
 */
import React from "react";
import { translateText, useUiLang, type UiLang } from "./i18n";

const CJK_RE = /[\u4e00-\u9fff]/;
const LS_PREFIX = "argiai_tr_cache_v1_";
const MAX_LS_KEYS = 800;

const memCache: Record<"en" | "ja", Map<string, string>> = {
  en: new Map(),
  ja: new Map(),
};
const pendingQueues: Record<"en" | "ja", Set<string>> = {
  en: new Set(),
  ja: new Set(),
};
const inflight: Record<"en" | "ja", Set<string>> = {
  en: new Set(),
  ja: new Set(),
};
const timers: Record<"en" | "ja", number | null> = {
  en: null,
  ja: null,
};
const listeners = new Set<() => void>();

function loadLs(lang: "en" | "ja") {
  if (memCache[lang].size > 0) return;
  try {
    const raw = window.localStorage.getItem(LS_PREFIX + lang);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object") {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === "string" && v) memCache[lang].set(k, v);
      }
    }
  } catch {
    /* ignore */
  }
}

function saveLs(lang: "en" | "ja") {
  try {
    const entries = [...memCache[lang].entries()];
    const sliced = entries.length > MAX_LS_KEYS ? entries.slice(-MAX_LS_KEYS) : entries;
    const obj: Record<string, string> = {};
    for (const [k, v] of sliced) obj[k] = v;
    window.localStorage.setItem(LS_PREFIX + lang, JSON.stringify(obj));
  } catch {
    /* ignore */
  }
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

async function flushQueue(lang: "en" | "ja") {
  timers[lang] = null;
  const batch = [...pendingQueues[lang]].slice(0, 24);
  if (batch.length === 0) return;
  for (const s of batch) {
    pendingQueues[lang].delete(s);
    inflight[lang].add(s);
  }
  if (pendingQueues[lang].size > 0) {
    timers[lang] = window.setTimeout(() => flushQueue(lang), 180);
  }
  try {
    const res = await fetch("/api/i18n/translate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Argi-Lang": lang,
      },
      body: JSON.stringify({ target_lang: lang, texts: batch }),
    });
    if (res.ok) {
      const data = await res.json();
      const map = data?.translations || {};
      let updated = false;
      for (const [src, dst] of Object.entries(map)) {
        if (typeof dst === "string" && dst.trim()) {
          memCache[lang].set(src, dst.trim());
          updated = true;
        }
      }
      if (updated) {
        saveLs(lang);
        notify();
      }
    }
  } catch {
    /* graceful fallback */
  } finally {
    for (const s of batch) inflight[lang].delete(s);
  }
}

export function getOrQueueDynamicText(raw: string, lang: UiLang): string {
  if (!raw || lang === "zh" || !CJK_RE.test(raw)) return raw;
  const staticTr = translateText(raw, lang);
  if (staticTr !== raw) return staticTr;

  loadLs(lang);
  const s = raw.trim();
  if (!s || s.length > 300) return raw;
  const hit = memCache[lang].get(s);
  if (hit) return hit;

  if (!inflight[lang].has(s) && !pendingQueues[lang].has(s)) {
    pendingQueues[lang].add(s);
    if (timers[lang] === null) {
      timers[lang] = window.setTimeout(() => flushQueue(lang), 60);
    }
  }
  return raw;
}

export function useDynamicText(raw: string): string {
  const { lang } = useUiLang();
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    if (lang === "zh") return;
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [lang]);

  return getOrQueueDynamicText(raw, lang);
}
