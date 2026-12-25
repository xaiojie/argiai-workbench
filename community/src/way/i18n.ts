/**
 * ArgiAI 整站三语（简体中文 zh / 日本語 ja / English en）与深浅色主题统一内核（阿吉社区端）。
 * 与 /workbench/、/im/、/admin/ 共享 localStorage「argiai_lang」与「way-lang」，切一次全站四端同步生效。
 */
import React from "react";
import { LANG_OPTIONS, normalizeUiLang, translateText, type UiLang } from "./i18nDict";

export { LANG_OPTIONS, normalizeUiLang, translateText, type UiLang };
export type UiTheme = "light" | "dark";

const PRIMARY_LANG_KEY = "argiai_lang";
const LEGACY_LANG_KEY = "way-lang";
const THEME_KEY = "way-theme";
export const UI_LANG_EVENT = "way-ui-lang-change";
export const ARGIAI_LANG_EVENT = "argiai-lang-change";
export const UI_THEME_EVENT = "way-ui-theme-change";

/* ---------- 读写与跨标签/跨端口同步 ---------- */

export function readUiLang(): UiLang {
  try {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("lang");
      if (q === "zh" || q === "ja" || q === "en") {
        if (window.localStorage.getItem(PRIMARY_LANG_KEY) !== q) {
          window.localStorage.setItem(PRIMARY_LANG_KEY, q);
          window.localStorage.setItem(LEGACY_LANG_KEY, q);
        }
        return q;
      }
      const saved =
        window.localStorage.getItem(PRIMARY_LANG_KEY) ||
        window.localStorage.getItem(LEGACY_LANG_KEY);
      if (saved) return normalizeUiLang(saved);
    }
  } catch {
    /* ignore */
  }
  return "zh";
}

export function writeUiLang(lang: UiLang) {
  const next = normalizeUiLang(lang);
  try {
    window.localStorage.setItem(PRIMARY_LANG_KEY, next);
    window.localStorage.setItem(LEGACY_LANG_KEY, next);
  } catch {
    /* ignore */
  }
  const opt = LANG_OPTIONS.find((o) => o.id === next) || LANG_OPTIONS[0];
  if (typeof document !== "undefined") {
    document.documentElement.lang = opt.htmlLang;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UI_LANG_EVENT, { detail: next }));
    window.dispatchEvent(new CustomEvent(ARGIAI_LANG_EVENT, { detail: next }));
  }
}

export function readUiTheme(): UiTheme {
  try {
    const saved =
      window.localStorage.getItem(THEME_KEY) ||
      window.localStorage.getItem("argiai_theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* ignore */
  }
  return "light";
}

export function writeUiTheme(theme: UiTheme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
    window.localStorage.setItem("argiai_theme", theme);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(UI_THEME_EVENT));
}

export function translate(zh: string, lang: UiLang): string {
  return translateText(zh, lang);
}

/* ---------- React Hooks ---------- */

export function useUiLang() {
  const [lang, setLangState] = React.useState<UiLang>(readUiLang);

  React.useEffect(() => {
    const onChange = () => setLangState(readUiLang());
    const onStorage = (e: StorageEvent) => {
      if (e.key === PRIMARY_LANG_KEY || e.key === LEGACY_LANG_KEY) onChange();
    };
    window.addEventListener(UI_LANG_EVENT, onChange);
    window.addEventListener(ARGIAI_LANG_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(UI_LANG_EVENT, onChange);
      window.removeEventListener(ARGIAI_LANG_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setLang = React.useCallback((next: UiLang) => writeUiLang(next), []);
  const t = React.useCallback((zh: string) => translateText(zh, lang), [lang]);
  return { lang, setLang, t };
}

export function useUiTheme() {
  const [theme, setThemeState] = React.useState<UiTheme>(readUiTheme);

  React.useEffect(() => {
    const onChange = () => setThemeState(readUiTheme());
    window.addEventListener(UI_THEME_EVENT, onChange);
    return () => window.removeEventListener(UI_THEME_EVENT, onChange);
  }, []);

  const setTheme = React.useCallback((next: UiTheme) => writeUiTheme(next), []);
  const toggle = React.useCallback(
    () => writeUiTheme(readUiTheme() === "dark" ? "light" : "dark"),
    [],
  );
  return { theme, setTheme, toggle };
}
