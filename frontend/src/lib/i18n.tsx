import React, { useEffect, useRef, useState } from 'react';
import { Check, Languages } from 'lucide-react';
import { LANG_OPTIONS, normalizeUiLang, translateText, type UiLang } from './i18nDict';

export { LANG_OPTIONS, normalizeUiLang, translateText, type UiLang };

const PRIMARY_KEY = 'argiai_lang';
const LEGACY_KEY = 'way-lang';
const LANG_EVENT = 'argiai-lang-change';
const WAY_EVENT = 'way-ui-lang-change';

const EXCLUDED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'SVG']);
const TRACKED_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const textOrigMap = new WeakMap<Text, { orig: string; applied: string }>();
const attrOrigMap = new WeakMap<Element, Record<string, { orig: string; applied: string }>>();

export function readUiLang(): UiLang {
  try {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('lang');
      if (q === 'zh' || q === 'ja' || q === 'en') {
        if (window.localStorage.getItem(PRIMARY_KEY) !== q) {
          window.localStorage.setItem(PRIMARY_KEY, q);
          window.localStorage.setItem(LEGACY_KEY, q);
        }
        return q;
      }
      const saved = window.localStorage.getItem(PRIMARY_KEY) || window.localStorage.getItem(LEGACY_KEY);
      if (saved) return normalizeUiLang(saved);
    }
  } catch {
    // ignore
  }
  return 'zh';
}

export function writeUiLang(lang: UiLang): void {
  const next = normalizeUiLang(lang);
  try {
    window.localStorage.setItem(PRIMARY_KEY, next);
    window.localStorage.setItem(LEGACY_KEY, next);
  } catch {
    // ignore
  }
  const opt = LANG_OPTIONS.find((o) => o.id === next) || LANG_OPTIONS[0];
  if (typeof document !== 'undefined') {
    document.documentElement.lang = opt.htmlLang;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: next }));
    window.dispatchEvent(new CustomEvent(WAY_EVENT, { detail: next }));
  }
}

export function useI18n() {
  const [lang, setLangState] = useState<UiLang>(readUiLang);

  useEffect(() => {
    const sync = () => setLangState(readUiLang());
    const onStorage = (e: StorageEvent) => {
      if (e.key === PRIMARY_KEY || e.key === LEGACY_KEY) sync();
    };
    window.addEventListener(LANG_EVENT, sync);
    window.addEventListener(WAY_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LANG_EVENT, sync);
      window.removeEventListener(WAY_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setLang = (next: UiLang) => writeUiLang(next);
  const t = (zh: string) => translateText(zh, lang);
  return { lang, setLang, t };
}

function isExcludedNode(node: Node): boolean {
  let el: Element | null = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  while (el) {
    if (EXCLUDED_TAGS.has(el.tagName)) return true;
    if (el.getAttribute('data-no-i18n') === 'true') return true;
    if (el.getAttribute('contenteditable') === 'true') return true;
    if (el.classList.contains('ProseMirror') || el.classList.contains('markdown-body')) return true;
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
    if (lang === 'zh') return;
    meta = { orig: cur, applied: cur };
    textOrigMap.set(node, meta);
  } else if (cur !== meta.applied) {
    meta.orig = cur;
    meta.applied = cur;
  }
  const target = lang === 'zh' ? meta.orig : translateText(meta.orig, lang);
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
      if (lang === 'zh') continue;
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
    const target = lang === 'zh' ? rec.orig : translateText(rec.orig, lang);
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
    if (cur.nodeType === Node.TEXT_NODE) {
      applyTextNode(cur as Text, lang);
    } else if (cur.nodeType === Node.ELEMENT_NODE) {
      applyElementAttrs(cur as Element, lang);
    }
    cur = walker.nextNode();
  }
}

export const I18nDomBridge: React.FC<{
  portalTitle: Record<UiLang, string>;
}> = ({ portalTitle }) => {
  const { lang } = useI18n();

  useEffect(() => {
    const opt = LANG_OPTIONS.find((o) => o.id === lang) || LANG_OPTIONS[0];
    document.documentElement.lang = opt.htmlLang;
    if (portalTitle[lang]) {
      document.title = portalTitle[lang];
    }

    const rootEl = document.getElementById('root') || document.body;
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

    if (lang === 'zh' || !rootEl) {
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
      attributeFilter: ['placeholder', 'title', 'aria-label'],
    });

    return () => {
      obs.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [lang, portalTitle.zh, portalTitle.ja, portalTitle.en]);

  return null;
};

export const LangSwitcher: React.FC<{
  variant?: 'pill' | 'compact' | 'rail' | 'inline';
  dropUp?: boolean;
  align?: 'left' | 'right';
}> = ({ variant = 'pill', dropUp = false, align = 'right' }) => {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (variant === 'inline') {
    return (
      <div
        data-no-i18n="true"
        className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-subtle/80 border border-line"
        role="group"
        aria-label="Language"
      >
        {LANG_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLang(opt.id)}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
              lang === opt.id
                ? 'bg-brand text-white shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
  }

  const cur = LANG_OPTIONS.find((o) => o.id === lang) || LANG_OPTIONS[0];
  const posClass = dropUp
    ? `bottom-full mb-1.5 ${align === 'left' ? 'left-0' : 'right-0'}`
    : `top-full mt-1.5 ${align === 'left' ? 'left-0' : 'right-0'}`;

  return (
    <div data-no-i18n="true" className="relative inline-flex" ref={ref}>
      {variant === 'rail' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={`Language: ${cur.label}`}
          aria-label="Switch language"
          className="w-10 h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 text-muted hover:text-ink hover:bg-subtle transition cursor-pointer"
        >
          <Languages className="w-4 h-4" />
          <span className="text-[9px] font-bold leading-none">{cur.short}</span>
        </button>
      ) : variant === 'compact' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={`Language: ${cur.label}`}
          aria-label="Switch language"
          className="px-2 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-subtle transition cursor-pointer inline-flex items-center gap-1"
        >
          <Languages className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] font-semibold">{cur.short}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={`Language: ${cur.label}`}
          aria-label="Switch language"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:border-brand/40 transition cursor-pointer"
        >
          <Languages className="w-3.5 h-3.5 text-brand shrink-0" />
          <span>{cur.short}</span>
        </button>
      )}

      {open && (
        <div
          className={`absolute ${posClass} min-w-[132px] bg-surface border border-line rounded-xl shadow-xl p-1 z-[80] space-y-0.5`}
          role="menu"
        >
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setLang(opt.id);
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer text-left ${
                lang === opt.id
                  ? 'bg-brand-soft text-brand font-semibold'
                  : 'text-ink hover:bg-subtle'
              }`}
            >
              <span>{opt.label}</span>
              {lang === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
