/**
 * 品牌组合标（图像 + 文字）：官方图标 + 官方 ARGI 字母标并排。
 * 资产均为官方源文件（公司LOGO/蔚蓝智能/）的透明底版本，此处只做并排展示，
 * 不做任何像素处理。两个注册商标联合使用：图形标 07/09 类、ARGI 文字标含 42 类（网站服务）。
 * 字母标黑色，仅用于浅色背景；深色背景待有反白版官方素材后再扩展。
 */
export function BrandMark({ height = 26 }: { height?: number }) {
  return (
    <span
      className="way-brand-lockup"
      style={{ display: "inline-flex", alignItems: "center", gap: Math.round(height * 0.38) }}
    >
      <img
        src="/img/brand/argi-icon.png"
        alt="Argi"
        style={{ height, width: "auto" }}
        draggable={false}
      />
      <img
        src="/img/brand/argi-wordmark.png"
        alt=""
        aria-hidden="true"
        className="way-wordmark"
        style={{ height: Math.round(height * 0.5), width: "auto" }}
        draggable={false}
      />
    </span>
  );
}
