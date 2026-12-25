import React from "react";
import { Search } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { ItemCard, SectionHead, SubNav, type Nav } from "./WayBits";
import { MODULE_LABEL, normalize } from "./wayLang";
import { MODULE_MENU } from "./wayLang";

/** 二级根页：居中标题 + 搜索 + 模块二级导航 + 分区（每区最多两行） */
export function WayLanding({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: Nav;
}) {
  const [q, setQ] = React.useState("");
  const sections = config.sections ?? [];

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const key = q.trim();
    if (!key) return;
    const menu = MODULE_MENU[config.module] ?? [];
    onNavigate(`${menu[0]?.route ?? config.route}?q=${encodeURIComponent(key)}`);
  };

  return (
    <div className="way-wrap">
      <div className="way-hero">
        {/* v8.26：所有模块页统一带品牌标（Argi · 阿吉创作 / Argi · AI 学习 …） */}
        <p className="way-brandmark">Argi · {MODULE_LABEL[config.module]}</p>
        {/* v8.23：去掉各模块页统一挂的「，从这里开始」，标题只留模块名 */}
        <h1>{MODULE_LABEL[config.module]}</h1>
        {config.title ? <p className="lead">{normalize(config.title)}</p> : null}
        {config.summary && config.summary !== config.title ? (
          <p className="way-hero-note">{normalize(config.summary)}</p>
        ) : null}
        <span className="lead-en">
          {config.module === "learning" && "Learn · Practice · Build"}
          {config.module === "capabilities" && "Models · Tools · Agents · Datasets"}
          {config.module === "creation" && "Create · Share · Get recognized"}
          {config.module === "hardware" && "Compare · Review · Buy right"}
          {config.module === "community" && "Daily · Events · Circles"}
        </span>

        <form className="way-search" onSubmit={go}>
          <span className="ico">
            <Search size={17} />
          </span>
          <input
            id="way-global-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`搜索${MODULE_LABEL[config.module]}下的内容、人或项目`}
            aria-label="搜索"
          />
          <button className="go" type="submit">
            搜索
          </button>
        </form>

        <SubNav module={config.module} activeRoute={config.route} onNavigate={onNavigate} />
      </div>

      {sections.map((s) => (
        <section className="way-zone" key={s.route}>
          <SectionHead
            title={normalize(s.title)}
            summary={normalize(s.summary)}
            moreRoute={s.route}
            onNavigate={onNavigate}
          />
          <div className="way-grid">
            {(s.items ?? []).slice(0, 8).map((it, i) => (
              <ItemCard key={it.id} item={it} onNavigate={onNavigate} siblingIndex={i} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
