/**
 * 运营看板门禁（演示环境口径）
 *
 * 正式环境应由账号体系（角色=运营管理者）控制 /ops 与助理「运营」tab 的可见性；
 * 演示环境没有账号系统，这里用本机解锁位代替：
 * - 访问任意页面带 ?ops=1 → 本机解锁并清掉 URL 参数（钥匙不留地址栏，防止误分享出去）
 * - 未解锁时：助理右栏不出现「运营」tab；/ops 路由渲染门禁说明页
 * - 解锁状态存 localStorage，仅对本浏览器生效
 * 注意替换：接入真实登录后，用 role === "ops-admin" 替换本文件的判断。
 */
const KEY = "wayOpsUnlocked";

function readFlag(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** 渲染期安全读取（不做副作用，只看本机解锁位） */
export function isOpsUnlocked(): boolean {
  return readFlag();
}

/** 在导航副作用中调用：检查 ?ops=1，命中则解锁并清参 */
export function consumeOpsUnlockFromUrl(): boolean {
  const q = new URLSearchParams(window.location.search);
  if (q.get("ops") !== "1") return readFlag();
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* 隐私模式等场景：本次会话内仍视为已解锁 */
  }
  q.delete("ops");
  const rest = q.toString();
  history.replaceState(
    window.history.state,
    "",
    window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash,
  );
  return true;
}

/** 撤销本机解锁（预留：正式接入账号后由登出逻辑调用） */
export function lockOps(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
