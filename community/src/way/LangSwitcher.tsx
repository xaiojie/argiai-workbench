import React from "react";
import { Check, Languages } from "lucide-react";
import { LANG_OPTIONS, translateText, useUiLang, type UiLang } from "./i18n";

const EXCLUDED_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "SVG"]);
const TRACKED_ATTRS = ["placeholder", "title", "aria-label"] as const;

const textOrigMap = new WeakMap<Text, { orig: string; applied: string }>();
const attrOrigMap = new WeakMap<Element, Record<string, { orig: string; applied: string }>>();

const PORTAL_TITLES: Record<UiLang, string> = {
  zh: "Argi · 阿吉社区",
  ja: "Argi · コミュニティ",
  en: "Argi · Community",
};

function isExcludedNode(node: Node): boolean {
  let el: Element | null =
    node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  while (el) {
    if (EXCLUDED_TAGS.has(el.tagName)) return true;
    if (el.getAttribute("data-no-i18n") === "true") return true;
    if (el.getAttribute("contenteditable") === "true") return true;
    if (el.classList.contains("ProseMirror") || el.classList.contains("markdown-body")) return true;
    el = el.parentElement;
  }
  return false;
}

function applyTextNode(node: Text, lang: UiLang): void {
  if (isExcludedNode(node)) return;
  const cur = node.data;
  if (!cur || !cur.trim()) return;
  let meta = textOrigMap.get(node);
  if (!meta) {
    if (lang === "zh") return;
    meta = { orig: cur, applied: cur };
    textOrigMap.set(node, meta);
  } else if (cur !== meta.applied) {
    meta.orig = cur;
    meta.applied = cur;
  }
  const target = lang === "zh" ? meta.orig : translateText(meta.orig, lang);
  if (cur !== target) {
    meta.applied = target;
    node.data = target;
  }
}

function applyElementAttrs(el: Element, lang: UiLang): void {
  if (isExcludedNode(el)) return;
  let map = attrOrigMap.get(el);
  for (const attr of TRACKED_ATTRS) {
    const cur = el.getAttribute(attr);
    if (cur === null || !cur.trim()) continue;
    let rec = map?.[attr];
    if (!rec) {
      if (lang === "zh") continue;
      if (!map) {
        map = {};
        attrOrigMap.set(el, map);
      }
      rec = { orig: cur, applied: cur };
      map[attr] = rec;
    } else if (cur !== rec.applied) {
      rec.orig = cur;
      rec.applied = cur;
    }
    const target = lang === "zh" ? rec.orig : translateText(rec.orig, lang);
    if (cur !== target) {
      rec.applied = target;
      el.setAttribute(attr, target);
    }
  }
}

function walkTree(root: Node, lang: UiLang): void {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNode(root as Text, lang);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    applyElementAttrs(root as Element, lang);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let cur: Node | null = walker.nextNode();
  while (cur) {
    if (cur.nodeType === Node.TEXT_NODE) applyTextNode(cur as Text, lang);
    else if (cur.nodeType === Node.ELEMENT_NODE) applyElementAttrs(cur as Element, lang);
    cur = walker.nextNode();
  }
}

export function CommunityI18nBridge() {
  const { lang } = useUiLang();

  React.useEffect(() => {
    const opt = LANG_OPTIONS.find((o) => o.id === lang) || LANG_OPTIONS[0];
    document.documentElement.lang = opt.htmlLang;
    if (!document.title || document.title === PORTAL_TITLES.zh || document.title === PORTAL_TITLES.en || document.title === PORTAL_TITLES.ja) {
      document.title = PORTAL_TITLES[lang];
    }

    const rootEl = document.getElementById("root") || document.body;
    let applying = false;
    let rafId = 0;

    const runSweep = () => {
      rafId = 0;
      if (!rootEl) return;
      applying = true;
      try {
        walkTree(rootEl, lang);
      } finally {
        applying = false;
      }
    };

    runSweep();

    if (lang === "zh" || !rootEl) {
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    const obs = new MutationObserver(() => {
      if (applying || rafId) return;
      rafId = window.requestAnimationFrame(runSweep);
    });
    obs.observe(rootEl, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder", "title", "aria-label"],
    });

    return () => {
      obs.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [lang]);

  return null;
}

export function CommunityLangSwitcher({
  variant = "pill",
}: {
  variant?: "pill" | "inline";
}) {
  const { lang, setLang } = useUiLang();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (variant === "inline") {
    return (
      <div
        data-no-i18n="true"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 3,
          padding: 3,
          borderRadius: 10,
          border: "1px solid var(--w-line, rgba(148,163,184,0.28))",
          background: "var(--w-bg-soft, rgba(148,163,184,0.08))",
          flexShrink: 0,
          whiteSpace: "nowrap",
        }}
      >
        {LANG_OPTIONS.map((opt) => {
          const active = lang === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLang(opt.id)}
              style={{
                border: "none",
                borderRadius: 7,
                padding: "4px 8px",
                fontSize: 11.5,
                fontWeight: active ? 600 : 500,
                cursor: "pointer",
                whiteSpace: "nowrap",
                flexShrink: 0,
                background: active ? "var(--w-brand, #7c3aed)" : "transparent",
                color: active ? "#fff" : "var(--w-txt-2, #64748b)",
                transition: "all .15s",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  const cur = LANG_OPTIONS.find((o) => o.id === lang) || LANG_OPTIONS[0];

  return (
    <div data-no-i18n="true" ref={ref} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="way-icon-btn"
        aria-label="Switch language"
        title={`Language: ${cur.label}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: "auto",
          padding: "0 9px",
          gap: 5,
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <Languages size={15} />
        <span>{cur.short}</span>
      </button>

      {open ? (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            minWidth: 148,
            padding: 5,
            borderRadius: 12,
            border: "1px solid var(--w-line, rgba(148,163,184,0.28))",
            background: "var(--w-surface, var(--w-card, #ffffff))",
            boxShadow: "0 12px 32px rgba(15,23,42,0.16)",
            zIndex: 90,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {LANG_OPTIONS.map((opt) => {
            const active = lang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setLang(opt.id);
                  setOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  width: "100%",
                  border: "none",
                  borderRadius: 8,
                  padding: "7px 10px",
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                  cursor: "pointer",
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  background: active ? "rgba(124,58,237,0.12)" : "transparent",
                  color: active ? "var(--w-brand, #7c3aed)" : "var(--w-txt, #0f172a)",
                }}
              >
                <span>{opt.label}</span>
                {active ? <Check size={14} /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
