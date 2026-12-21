/* ============================================================
   导航轨迹（v8.30）

   圈子详情的「返回」要按进入来源走：从首页进来回首页、从圈子列表进来回列表，
   不能一律回列表，也不能在「详情 ↔ 加入页」之间来回打转。

   实现：只记路径（不含查询串），存 sessionStorage，刷新/后退都还在。
   - 连续相同路径只记一次；
   - 新路径等于倒数第二条时视为「后退」，把栈回退一格，避免 A→B→A 堆出一串。
   ============================================================ */

const KEY = "way-nav-trail";
const MAX = 30;

function read(): string[] {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

function write(list: string[]) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* 无痕模式下写不进去，退化为本次会话内的临时数组 */
    memory = list.slice(-MAX);
  }
}

let memory: string[] = [];

/** 每次路径变化时调用一次（WayApp 内） */
export function recordVisit(path: string) {
  const list = read().length ? read() : memory;
  if (list[list.length - 1] === path) return;
  if (list.length >= 2 && list[list.length - 2] === path) {
    list.pop();
  } else {
    list.push(path);
  }
  memory = list;
  write(list);
}

/** 当前路径之前的那一页；没有则 null（直接打开、外链进来） */
export function previousPath(current?: string): string | null {
  const list = read().length ? read() : memory;
  if (!list.length) return null;
  const cur = current ?? list[list.length - 1];
  if (list[list.length - 1] === cur) return list[list.length - 2] ?? null;
  return list[list.length - 1] ?? null;
}
