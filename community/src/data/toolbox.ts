/**
 * v8.35 我的工具箱：本机 localStorage 保存加入的工具条目 id。
 * 工具页卡片「加入我的工具箱」→「已加入」，我的工具箱页集中查看。
 */
const KEY = "way-toolbox";

export function readToolbox(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toggleToolbox(id: string): string[] {
  const cur = readToolbox();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
