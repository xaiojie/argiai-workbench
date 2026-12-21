/* ============================================================
   圈子成员与私信（v8.30 原型）
   - 成员状态：none / pending（已提交待审核）/ member（已加入）
   - 加入成功后圈子群才出现在「消息」里；站外群只对成员展示
   - 联系主理人走站内私信：未加入最多 3 条，加入后按正常规则
   ============================================================ */

const STATE_KEY = (slug: string) => `way-circle-state:${slug}`;
const DM_KEY = (slug: string) => `way-circle-dm:${slug}`;
const LEGACY_APPLY = (slug: string) => `way-circle-apply:${slug}`;

export type CircleState = "none" | "pending" | "member";

export type DmMessage = {
  id: string;
  text: string;
  at: number;
};

/** 未加入圈子时，联系主理人的条数上限 */
export const DM_FREE_LIMIT = 3;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 无痕模式写不进去：本次会话内的页面状态照常展示 */
  }
}

export function circleStateOf(slug: string): CircleState {
  const v = read(STATE_KEY(slug));
  if (v === "member" || v === "pending") return v;
  /* 旧版本只有「已申请」标记，按待审核处理，历史状态不丢 */
  if (read(LEGACY_APPLY(slug)) === "1") return "pending";
  return "none";
}

/** 提交加入：开放加入直接成为成员，需审核的先进入待审核 */
export function joinCircle(slug: string, mode: "open" | "review"): CircleState {
  const next: CircleState = mode === "open" ? "member" : "pending";
  write(STATE_KEY(slug), next);
  write(LEGACY_APPLY(slug), "1");
  return next;
}

export function leaveCircle(slug: string) {
  try {
    window.localStorage.removeItem(STATE_KEY(slug));
    window.localStorage.removeItem(LEGACY_APPLY(slug));
  } catch {
    /* ignore */
  }
}

export function isCircleMember(slug: string): boolean {
  return circleStateOf(slug) === "member";
}

/* ---------- 站内私信 ---------- */

export function dmMessages(slug: string): DmMessage[] {
  try {
    const raw = read(DM_KEY(slug));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list)
      ? list
          .filter((m): m is DmMessage => Boolean(m) && typeof (m as DmMessage).text === "string")
          .sort((a, b) => a.at - b.at)
      : [];
  } catch {
    return [];
  }
}

export function dmCount(slug: string): number {
  return dmMessages(slug).length;
}

/** 剩余可发条数：成员不限（返回 Infinity） */
export function dmRemaining(slug: string): number {
  if (isCircleMember(slug)) return Infinity;
  return Math.max(0, DM_FREE_LIMIT - dmCount(slug));
}

export function sendDm(slug: string, text: string): { ok: boolean; reason?: "limit" | "empty" } {
  const body = text.trim();
  if (!body) return { ok: false, reason: "empty" };
  if (dmRemaining(slug) <= 0) return { ok: false, reason: "limit" };
  const list = dmMessages(slug);
  list.push({ id: `${Date.now()}`, text: body, at: Date.now() });
  write(DM_KEY(slug), JSON.stringify(list.slice(-200)));
  return { ok: true };
}

/** 消息页：哪些圈子有私信往来 */
export function dmSlugs(all: string[]): string[] {
  return all.filter((s) => dmMessages(s).length > 0);
}
