import React from "react";
import { createPortal } from "react-dom";
import { Play, X } from "lucide-react";
import type { V2CatalogItem } from "../data/v2PageCatalog";
import { imageOf } from "./wayImages";
import { normalize } from "./wayLang";

/**
 * 沉浸模式（v8.22）：手机端红果式竖滑信息流。
 * 一屏一部作品，上滑进下一部；演示数据阶段卡面为封面+简介，
 * 真视频/章节内容就绪后直接内嵌进卡片，交互骨架不变。
 * 仅在移动端从作品页进入（入口按钮 ≤700px 显示）。
 */
export function WayImmersive({
  items,
  onNavigate,
  onClose,
}: {
  items: V2CatalogItem[];
  onNavigate: Nav;
  onClose: () => void;
}) {
  const list = items.length ? items : [];
  const [index, setIndex] = React.useState(0);
  const boxRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const onScroll = () => {
    const el = boxRef.current;
    if (!el) return;
    const i = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
    setIndex(Math.min(list.length, Math.max(1, i + 1)));
  };

  return createPortal(
    <div className="way-immersive" role="dialog" aria-label="沉浸模式">
      <header className="way-immersive-bar">
        <span className="way-immersive-title">阿吉创作 · 沉浸模式</span>
        <span className="way-immersive-progress">
          {index} / {list.length}
        </span>
        <button
          type="button"
          className="way-immersive-close"
          aria-label="退出沉浸模式"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>

      <div className="way-immersive-feed" ref={boxRef} onScroll={onScroll}>
        {list.map((it, i) => (
          <section className="way-immersive-card" key={it.id}>
            <img
              className="way-immersive-cover"
              src={imageOf(it, i)}
              alt=""
              loading={i < 2 ? "eager" : "lazy"}
            />
            <div className="way-immersive-shade" />
            <div className="way-immersive-info">
              <span className="col-badge">{normalize(it.type)}</span>
              <h2>{normalize(it.title)}</h2>
              <p>{normalize(it.summary)}</p>
              <div className="way-immersive-row">
                <span className="way-immersive-by">{normalize(it.provider)}</span>
                <button
                  type="button"
                  className="way-btn way-btn-primary"
                  onClick={() => {
                    onClose();
                    onNavigate(it.route);
                  }}
                >
                  <Play size={14} />
                  观看 / 阅读
                </button>
              </div>
            </div>
          </section>
        ))}
        {list.length === 0 ? (
          <section className="way-immersive-card">
            <div className="way-immersive-info">
              <h2>这里还没有作品</h2>
              <p>回作品页看看全部内容。</p>
            </div>
          </section>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

type Nav = (route: string) => void;
