/**
 * 示例标记单点（v8.29）
 *
 * 页面按真实使用场景设计：不出现「候选示例 / 合成数据 / 非实时统计 / 本机试填」
 * 这类审阅用语，也不再为它们单独加解释区块。
 *
 * 全站只有一处标记：**提供方名称后面加「（示例）」**，例如「社区自办（示例）」。
 * 真实内容（接入对象方数据并核验）不加这个标记。
 *
 * 判定依据仍是条目上的 dataNature：
 *   - 缺省（CANDIDATE_SAMPLE）= 版式示例内容 → 提供方名称后标「（示例）」
 *   - LIVE_VERIFIED = 真实内容 → 不标
 * 到期接真实数据时，只改条目上的 dataNature 与这份文件的缺省值即可，
 * 不需要在页面里逐处删标记。
 */

export type DataNatureCode = "CANDIDATE_SAMPLE" | "LIVE_VERIFIED";

/** 站点级缺省：原型阶段全部按示例内容处理 */
export const SITE_DATA_NATURE: DataNatureCode = "CANDIDATE_SAMPLE";

/** 示例标记文案：只跟在提供方名称后面，不单独成为标签或角标 */
export const SAMPLE_MARK = "（示例）";

/** 是否示例内容 */
export function isSample(item?: { dataNature?: DataNatureCode }): boolean {
  return (item?.dataNature ?? SITE_DATA_NATURE) !== "LIVE_VERIFIED";
}

/** 提供方显示名：示例内容在名称后标一次，避免重复拼接（示例）（示例） */
export function providerLabel(name: string, item?: { dataNature?: DataNatureCode }): string {
  const n = (name || "").trim();
  if (!n) return n;
  if (!isSample(item)) return n;
  return n.endsWith(SAMPLE_MARK) || n.endsWith("(示例)") ? n : `${n}${SAMPLE_MARK}`;
}
