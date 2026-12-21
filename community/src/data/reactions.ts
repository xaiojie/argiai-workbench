/**
 * v8.39 本机互动存储：点赞 与 收藏 分开（口径基线 V1.2「点赞与收藏分离」）
 *
 * 收藏 = 个人留存清单（个人中心可见、可移出）；
 * 点赞 = 轻互动表达（只记本机状态，**不显示计数**——合成数字不上页面）。
 *
 * 两者独立存储、互不影响：
 *   way-fav   收藏（沿用，见 WayDetail readFav/toggleFav）
 *   way-likes 点赞（本文件）
 *
 * 登录体系接通后，两者都应迁移为用户维度存储（后台定义 §2.9 like / favorite）。
 */

const LIKE_KEY = "way-likes";

export function readLiked(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LIKE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function hasLiked(route: string): boolean {
  return readLiked().includes(route);
}

/** 切换点赞，返回切换后的状态 */
export function toggleLike(route: string): boolean {
  const cur = new Set(readLiked());
  const next = !cur.has(route);
  if (next) cur.add(route);
  else cur.delete(route);
  try {
    window.localStorage.setItem(LIKE_KEY, JSON.stringify([...cur]));
  } catch {
    /* 隐私模式写不进去不阻断浏览 */
  }
  return next;
}
