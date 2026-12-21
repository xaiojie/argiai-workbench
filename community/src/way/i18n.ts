/**
 * v8.38 主题与语言（吸收原 UI 能力，口径基线 V1.1「语言与主题」行）
 *
 * 主题：浅色 / 深色两种，浅色为默认；持久化 localStorage「way-theme」。
 * 语言：中文 / English（先做英语）；持久化 localStorage「way-lang」。
 * 范围：本批接入顶栏（WayShell）的界面框架文案——导航、按钮、页脚、
 *       空态提示；内容数据（课程/产品/圈子条目等）暂不翻译，
 *       后续批次按同一 t() 机制逐步接入。
 *
 * 用法：
 *   const { lang, setLang, t } = useUiLang();
 *   t("登录")  // 英文环境返回 "Log in"
 */

export type UiLang = "zh" | "en";
export type UiTheme = "light" | "dark";

const LANG_KEY = "way-lang";
const THEME_KEY = "way-theme";
export const UI_LANG_EVENT = "way-ui-lang-change";
export const UI_THEME_EVENT = "way-ui-theme-change";

/* ---------- 界面框架文案字典（key = 中文原文） ---------- */
const DICT: Record<string, string> = {
  /* 顶栏与导航 */
  "阿吉社区": "Argi Community",
  "AI 学习": "AI Learning",
  "AI 能力": "AI Tools",
  "AI 硬件": "AI Hardware",
  "阿吉创作": "Argi Creation",
  /* 移动端 tab（一级标签去掉「AI 」前缀后的缩写） */
  "学习": "Learning",
  "能力": "Tools",
  "硬件": "Hardware",
  "内容": "Content",
  "跳到主要内容": "Skip to main content",
  "登录": "Log in",
  "AI 工作台": "AI Workbench",
  "问 Argi 助理": "Ask Argi",
  "搜索": "Search",
  "通知": "Notifications",
  "个人中心": "Profile",
  "切换三栏工作区": "Switch to 3-pane workspace",
  "切换为三栏工作区（左导航 · 中内容 · 右助理）": "Switch to 3-pane workspace (nav · content · assistant)",
  "切换深浅色主题": "Toggle light / dark theme",
  "切换语言": "Switch language",
  "切换为浏览模式": "Switch to browse mode",
  "浏览模式": "Browse mode",
  "浅色": "Light",
  "深色": "Dark",
  /* 页脚 */
  "阿吉社区：课程、工具、作品与活动集中在这里，报名、投稿与共创都可以在站内完成。":
    "Argi Community: courses, tools, works and events in one place — sign up, submit and co-create inside the site.",
  "学习与能力": "Learning & Tools",
  "创作与硬件": "Creation & Hardware",
  "课程": "Courses",
  "AI 工具": "AI Tools",
  "圈子（含工具岛）": "Circles",
  "作品广场": "Works Gallery",
  "产品与方案": "Products & Solutions",
  "真实测评": "Real Reviews",
  "社区": "Community",
  "阿吉观察": "Argi Observer",
  "线下活动": "Offline Events",
  "点将台": "Talent Board",
  "主导航": "Main navigation",
  "内容规范 · 隐私与授权 · 联系我们": "Content rules · Privacy & consent · Contact us",
};

/* ---------- 读写与事件 ---------- */

export function readUiLang(): UiLang {
  try {
    return window.localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh";
  } catch {
    return "zh";
  }
}

export function writeUiLang(lang: UiLang) {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(UI_LANG_EVENT));
}

export function readUiTheme(): UiTheme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY) || window.localStorage.getItem("argiai_theme");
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

/* ---------- 翻译函数 ---------- */

export function translate(zh: string, lang: UiLang): string {
  if (lang === "zh") return zh;
  return DICT[zh] ?? zh;
}

/* ---------- React hook（两个 Shell 共用） ---------- */

import React from "react";

export function useUiLang() {
  const [lang, setLangState] = React.useState<UiLang>(readUiLang);

  React.useEffect(() => {
    const onChange = () => setLangState(readUiLang());
    window.addEventListener(UI_LANG_EVENT, onChange);
    return () => window.removeEventListener(UI_LANG_EVENT, onChange);
  }, []);

  const setLang = React.useCallback((next: UiLang) => writeUiLang(next), []);
  const t = React.useCallback((zh: string) => translate(zh, lang), [lang]);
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
