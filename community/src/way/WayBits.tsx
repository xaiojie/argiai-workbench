import React from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { V2CatalogItem, V2Module } from "../data/v2PageCatalog";
import {
  fieldPairs,
  MODULE_MENU,
  normalize,
  statusOf,
} from "./wayLang";
import { imageOf, tintOf } from "./wayImages";
import { TypeIcon } from "./TypeIcon";
import { ToolBrandBadge } from "./BrandIcons";
import { providerLabel } from "../data/dataNature";
import { useDynamicText } from "./dynamicTranslate";

export type Nav = (path: string) => void;

/** 图片加载失败：隐藏破图，露出模块色兜底渐变 */
function imgFallback(e: React.SyntheticEvent<HTMLImageElement>) {
  e.currentTarget.style.display = "none";
}

/* ---------------- 二级导航（模块内） ---------------- */
export function SubNav({
  module,
  activeRoute,
  onNavigate,
}: {
  module: V2Module;
  activeRoute: string;
  onNavigate: Nav;
}) {
  const menu = MODULE_MENU[module] ?? [];
  if (menu.length === 0) return null;
  return (
    <div className="way-subnav">
      <div className="way-subnav-in">
        {menu.map((m) => {
          const on =
            activeRoute === m.route ||
            activeRoute.startsWith(m.route.split("/").slice(0, 3).join("/") + "/");
          return (
            <a
              key={m.route}
              href={m.route}
              className={`way-chip${on ? " on" : ""}`}
              aria-current={on ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(m.route);
              }}
            >
              {m.label}
            </a>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- 分区标题 ---------------- */
export function renderZoneSum(raw?: string) {
  if (!raw) return null;
  const text = normalize(raw);
  const idx = text.indexOf(" · ");
  if (idx === -1) return <span className="sum">{text}</span>;
  return (
    <span className="sum">
      <em className="sum-title">{text.slice(0, idx)}</em>
      <span className="sum-sep"> · </span>
      <span className="sum-sub">{text.slice(idx + 3)}</span>
    </span>
  );
}

export function SectionHead({
  title,
  summary,
  moreRoute,
  onNavigate,
  moreLabel = "查看全部",
}: {
  title: string;
  summary?: string;
  moreRoute?: string;
  onNavigate: Nav;
  moreLabel?: string;
}) {
  return (
    <div className="way-zone-head">
      <h2>
        <i className="dot" />
        {title}
      </h2>
      {renderZoneSum(summary)}
      {moreRoute ? (
        <a
          className="more"
          href={moreRoute}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(moreRoute);
          }}
        >
          {moreLabel}
          <ArrowRight size={13} />
        </a>
      ) : null}
    </div>
  );
}

/* ---------------- 紧凑卡 ---------------- */
export function ItemCard({
  item,
  onNavigate,
  siblingIndex = 0,
  onClick,
  toolbox,
}: {
  item: V2CatalogItem;
  onNavigate: Nav;
  /** 同屏同类卡片的序号：图池轮换用，避免相邻卡撞图 */
  siblingIndex?: number;
  /** 可选自定义跳转：不传则默认进 item.route */
  onClick?: () => void;
  /** v8.35：工具卡「加入我的工具箱」按钮（传了才显示） */
  toolbox?: { joined: boolean; onToggle: () => void };
}) {
  const st = statusOf(item);
  const fields = fieldPairs(item);
  const external = item.route.startsWith("http");
  const tint = tintOf(item);
  const titleText = useDynamicText(normalize(item.title));
  const summaryText = useDynamicText(normalize(item.summary));
  return (
    <a
      className="way-card way-card-media"
      href={item.route}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      onClick={(e) => {
        if (external) return;
        e.preventDefault();
        if (onClick) onClick();
        else onNavigate(item.route);
      }}
    >
      <div className={`way-card-img tint-${tint}`}>
        <img src={imageOf(item, siblingIndex)} alt="" loading="eager" onError={imgFallback} />
        <span className="kind">
          <TypeIcon type={item.type} />
          {normalize(item.type)}
        </span>
        {item.route.startsWith("/capabilities/") && (
          <ToolBrandBadge
            route={item.route}
            title={item.title}
            size={18}
            style={{ position: "absolute", top: 10, right: 10, zIndex: 2 }}
          />
        )}
      </div>
      <div className="way-card-body">
        <div className="way-card-top">
          <h3>{titleText}</h3>
        </div>
        <p>{summaryText}</p>
        {fields.length ? (
          <div className="way-fields">
            {fields.map((f, i) => (
              <span key={i}>{f}</span>
            ))}
          </div>
        ) : null}
        <div className="way-card-foot">
          <span className="way-card-by">{providerLabel(normalize(item.provider), item)}</span>
          <span
            className={`way-tag${st.tone === "gray" ? " way-tag-gray" : st.tone === "green" ? " way-tag-green" : st.tone === "amber" ? " way-tag-amber" : ""}`}
          >
            {st.text}
          </span>
          {toolbox ? (
            <button
              type="button"
              className={`way-chip way-chip-sm${toolbox.joined ? " on" : ""}`}
              aria-pressed={toolbox.joined}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toolbox.onToggle();
              }}
            >
              {toolbox.joined ? "已加入" : "加入我的工具箱"}
            </button>
          ) : (
            <span className="way-arrow">
              <ArrowRight size={15} />
            </span>
          )}
        </div>
      </div>
    </a>
  );
}

/* ---------------- 封面卡（首页/专栏） ---------------- */

export function CoverCard({
  item,
  onNavigate,
  toneIndex = 0,
}: {
  item: V2CatalogItem;
  onNavigate: Nav;
  toneIndex?: number;
}) {
  void toneIndex;
  const tint = tintOf(item);
  const st = statusOf(item);
  const titleText = useDynamicText(normalize(item.title));
  /* 活动卡在点开前就要能判断「还能不能去」：状态 + 时间都写进卡片 */
  const when = (item.facts ?? [])
    .map(normalize)
    .map((f) => f.match(/((?:\d{1,2}\s*月\s*\d{1,2}\s*日)|(?:周[一二三四五六日]))[^|·]{0,14}/)?.[0]?.trim())
    .find(Boolean);
  return (
    <a
      className={`way-cover way-cover-media tint-${tint}`}
      href={item.route}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(item.route);
      }}
    >
      <img src={imageOf(item, toneIndex)} alt="" loading="eager" onError={imgFallback} />
      <span className="shade" aria-hidden="true" />
      <span className="kind">
        <TypeIcon type={item.type} />
        {item.type}
      </span>
      <span className={`co-status ${st.tone}`}>{st.text}</span>
      <h3>{titleText}</h3>
      <span className="meta">
        {when ? `${when} · ` : ""}
        {providerLabel(normalize(item.provider), item)}
      </span>
    </a>
  );
}

/* ---------------- 分页 ---------------- */
export function Pager({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (p: number) => void;
}) {
  if (total <= 1) return null;
  const nums = Array.from({ length: total }, (_, i) => i + 1).slice(0, 7);
  return (
    <div className="way-pager">
      <button
        disabled={page === 1}
        aria-label="上一页"
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={14} />
      </button>
      {nums.map((n) => (
        <button
          key={n}
          className={n === page ? "on" : ""}
          aria-current={n === page ? "page" : undefined}
          aria-label={`第 ${n} 页`}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
      <button
        disabled={page === total}
        aria-label="下一页"
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

/* ---------------- 面包屑 ---------------- */
export function Crumb({
  trail,
  onNavigate,
}: {
  trail: { label: string; route?: string }[];
  onNavigate: Nav;
}) {
  return (
    <nav className="way-crumb">
      {trail.map((t, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <span className="sep">/</span> : null}
          {t.route ? (
            <a
              href={t.route}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(t.route!);
              }}
            >
              {t.label}
            </a>
          ) : (
            <span>{t.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

/* ---------------- 参数表 ---------------- */
export function SpecTable({ rows }: { rows: { k: string; v?: string }[] }) {
  return (
    <div className="way-spec">
      {rows.map((r, i) => (
        <div key={i}>
          <span>{r.k}</span>
          <b className={r.v ? "" : "miss"}>{r.v ? normalize(r.v) : "未提供"}</b>
        </div>
      ))}
    </div>
  );
}

/* ---------------- 相关推荐 ---------------- */
export function Related({
  items,
  onNavigate,
  title = "你可能还感兴趣",
}: {
  items: V2CatalogItem[];
  onNavigate: Nav;
  title?: string;
}) {
  if (!items.length) return null;
  return (
    <section className="way-related">
      <h2>{title}</h2>
      <div className="way-grid">
        {items.slice(0, 4).map((it, i) => (
          <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
        ))}
      </div>
    </section>
  );
}

export function Empty({
  text,
  title,
  hint,
  action,
}: {
  /** 兼容旧调用：只有一句话时按标题渲染 */
  text?: string;
  title?: string;
  hint?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="way-empty">
      <b>{title || text || "这里暂时没有内容"}</b>
      {hint ? <span>{hint}</span> : null}
      {action ? (
        <button type="button" className="way-btn way-btn-ghost" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
