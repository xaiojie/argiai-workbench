import React from "react";
import { Archive, LayoutGrid, List, Search } from "lucide-react";
import {
  resolveV2Page,
  type V2CatalogItem,
  type V2PageConfig,
} from "../data/v2PageCatalog";
import { readToolbox, toggleToolbox } from "../data/toolbox";
import { fixedCategoriesFor } from "../data/taxonomy";
import { Empty, ItemCard, Pager, SubNav, type Nav } from "./WayBits";
import { PackSamples, usePackSamples } from "./PackSamples";
import { WayImmersive } from "./WayImmersive";
import { MODULE_LABEL, normalize } from "./wayLang";

const PAGE_SIZE = 8;
/** 一页能放下就不分页：11 条数据翻两页属于过度设计 */
const NO_PAGER_UNDER = 16;

/** 从条目事实里抽可筛选的取值（工具页：平台/费用；v8.34 课程页：费用/难度）。
 *  兼容 1 个或 2 个捕获组的正则：优先取第 2 组，退回第 1 组 */
function facetValues(items: V2CatalogItem[], re: RegExp, min = 2) {
  const map = new Map<string, number>();
  for (const it of items) {
    const m = (it.facts ?? []).map((f) => f.match(re)).find(Boolean);
    if (!m) continue;
    const value = (m[2] ?? m[1] ?? "")
      .split(/[·/、，]/)[0]
      .trim();
    if (!value) continue;
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([v, c]) => ({ v, c }));
}

/** 二级列表页：居中标题 + 搜索 + 筛选 chips + 紧凑卡网格 + 分页 */
export function WayList({
  config,
  onNavigate,
}: {
  config: V2PageConfig;
  onNavigate: Nav;
}) {
  const items = config.items ?? [];
  /* v8.14.5：首页撤掉「+」占位卡后，发布/创建动作收拢到对应列表页头部
     v8.17：活动按讨论记录改为独立「申请活动」按钮，放在活动专属筛选栏右侧，
     随内容滚动、不全局固定，离开活动板块后不残留。 */
  const LIST_ACTION: Record<string, { label: string; route: string }> = {
    "/community/opportunities": { label: "发布机会", route: "/community/opportunities/publish" },
    "/community/circles": { label: "申请创建圈子", route: "/community/circles/apply" },
    /* v8.22：工具评测撤出内容创作菜单，从工具页头部进入 */
    "/capabilities/tools": { label: "看工具评测", route: "/creation/tool-reviews" },
    /* v8.35：场景方案用户入口——咨询方案 */
    "/capabilities/solutions": { label: "咨询方案", route: "/capabilities/solutions/consult" },
  };
  const action = LIST_ACTION[config.route];
  /** 筛选栏右侧的独立操作（不参与筛选，不置于筛选 chips 内） */
  const BAR_ACTION: Record<string, { label: string; route: string }> = {
    "/community/events": { label: "申请活动", route: "/community/events/apply" },
    /* v8.21：硬件咨询从一级菜单降级为产品库页头按钮；2026-12-28 实验室与实训/共享算力同步挂载咨询入口 */
    "/hardware/products": { label: "买前咨询", route: "/hardware/consultation" },
    "/hardware/labs": { label: "预约实训方案咨询", route: "/hardware/consultation" },
    "/hardware/compute": { label: "申请算力配额 / 合作", route: "/hardware/consultation" },
    /* v8.34：学习板块——讲师与机构合作、申请办赛 */
    "/learning/instructors": { label: "讲师与机构合作", route: "/learning/partner" },
    "/learning/institutions": { label: "讲师与机构合作", route: "/learning/partner" },
    "/learning/competitions": { label: "申请办赛", route: "/learning/competitions/publish" },
    /* v8.35：AI 能力——提供方入口 */
    "/capabilities/solutions": { label: "提交方案／申请合作", route: "/capabilities/solutions/publish" },
    "/capabilities/datasets": { label: "提交数据集／申请合作", route: "/capabilities/datasets/publish" },
  };
  const barAction = BAR_ACTION[config.route];
  /** v8.19：个别列表页的归档口径说明（写在结果区下方，随内容滚动） */
  const LIST_NOTE: Record<string, string> = {
    "/community/daily": "每天 08:00 一期（AI资讯、人物访谈、活动现场、行业观点）；往期归档保留近半年，更早期次整理进知识库。",
    "/community/opportunities": "按招聘、组队、项目接单三类组织；内容由发布方提供，运营核验后发布。",
    "/community/co-creation": "发起和参与作品或项目；加入后进入站内协作群交流，成果以作品形式进入内容创作作品区。",
    "/learning/co-learning": "免费的小组学习：定一个共同目标，按节奏一起推进。",
    "/capabilities/tools": "按形式区分应用软件、Skill、MCP；用途可另行筛选，详细费用以各工具官网为准。",
    "/capabilities/workflows": "支持查看输入、步骤与所需工具；行业为可选标签。",
    "/capabilities/solutions": "方案内容以提供方图文资料为主，平台协助整理；行业标签可选。",
    "/capabilities/datasets": "按文本、图片、音频、视频、多模态与结构化数据分类；行业标签可选。",
    "/creation/columns": "有主理人的长期栏目：涵盖高校专区、签约专栏、作者专栏与系列专栏。",
    "/creation/authors": "汇集作者与制作团队的代表作品、擅长题材和合作方式。",
    "/creation/ips": "汇集角色设定、世界观与开放创作素材，使用边界以各条目授权说明为准。",
    "/hardware/labs": "汇聚高校、职校与团队可落地的实验室与课程实训方案；设备由第三方供给，实施前需核对场地与安全要求。",
    "/hardware/compute": "本栏目提供第三方算力目录、教育配额申请与自有算力 BYOK 接入指引，不自建重资产算力池；GPU 算力与模型积分严格分离。",
  };
  const listNote = LIST_NOTE[config.route];
  const initialQ =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("q") ?? ""
      : "";
  const [q, setQ] = React.useState(initialQ);
  const [filter, setFilter] = React.useState<string>("全部");
  /* v8.21：类型筛选（封闭集，单选）——圈子按聚人方式、工具按形态分类；
     类型来自条目 kind 字段，只显示非空类型，前期不设分类菜单 */
  const [typeSel, setTypeSel] = React.useState<string>("全部");
  const [facet, setFacet] = React.useState<{ key: string; value: string } | null>(null);
  const [page, setPage] = React.useState(1);
  const [dense, setDense] = React.useState(false);
  /* v8.35：我的工具箱——加入的工具集中在这里（本机保存，随时可移出） */
  const isMyTools = config.route === "/capabilities/my-tools";
  const [toolbox, setToolbox] = React.useState<string[]>(() => readToolbox());
  /* v8.22：手机端红果式沉浸模式，仅作品页提供入口 */
  const [immersive, setImmersive] = React.useState(false);
  const isWorks = config.route === "/creation/works";
  /* v8.42：作品库「精选 / 全部」双态（讨论稿 V1.4 方案A——精选=品味圈策展位：
     角标含「精选/推荐」的条目，由运营在后台设置，前台不自动计算） */
  const [scope, setScope] = React.useState<"all" | "featured">("all");
  const isToolsView = config.route === "/capabilities/tools";

  /** 页面实际展示的条目：我的工具箱页只显示已加入的工具；作品页可切到精选 */
  const pageItems = React.useMemo(() => {
    let list = items;
    if (isMyTools) list = list.filter((it) => toolbox.includes(it.id));
    if (isWorks && scope === "featured")
      list = list.filter((it) => /精选|推荐/.test(it.statusLabel));
    return list;
  }, [items, isMyTools, toolbox, isWorks, scope]);

  /** 平台/费用分组筛选只给「工具」页（工具岛按岛看，不需要这两组）；
   *  v8.34：课程页提供 费用 / 难度 两组独立筛选（见 facets useMemo） */

  /** 类型 chips：社区（圈子/活动）、阿吉创作（作品/专栏/IP/作者）与能力（模型/工具/Agent 与工作流/数据集）；
   *  v8.33：共创的分类固定五类，走 tagPool 固定集，不再按 type 聚合
   *  v8.34：课程分类同样固定五类（AI基础/模型与工具/AI开发/内容创作/智能硬件）
   *  v8.35：数据集按六类（文本/图片/音频/视频/多模态/结构化数据）走 type 聚合 */
  const useTypeChips =
    config.route === "/community/circles" ||
    config.route === "/community/events" ||
    config.route === "/capabilities/models" ||
    config.route === "/capabilities/tools" ||
    config.route === "/capabilities/workflows" ||
    config.route === "/capabilities/datasets" ||
    /* v8.36：产品类型即六个硬件方向，与测评/二开/厂商的筛选口径一致
       （改用 tagPool 固定集，实验室方案等描述性类型留在卡片角标，不进筛选） */
    config.route === "/creation/works" ||
    config.route === "/creation/columns" ||
    config.route === "/creation/ips" ||
    config.route === "/creation/authors";
  const typePool = React.useMemo(() => {
    if (!useTypeChips) return [];
    const m = new Map<string, number>();
    pageItems.forEach((it) => m.set(it.type, (m.get(it.type) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t, c]) => ({ t, c }));
  }, [pageItems, useTypeChips]);

  const facets = React.useMemo(() => {
    /* v8.34：课程免费/收费、难度作为筛选（来自条目 facts） */
    if (config.route === "/learning/courses") {
      return [
        { key: "费用", values: facetValues(pageItems, /^费用[：:]\s*(.+)$/) },
        { key: "难度", values: facetValues(pageItems, /^难度[：:]\s*(.+)$/) },
      ].filter((g) => g.values.length >= 2);
    }
    /* v8.36：厂商可多选硬件方向，地区作为额外筛选（地区值多为唯一，允许计 1） */
    if (config.route === "/hardware/vendors") {
      return [
        { key: "地区", values: facetValues(pageItems, /^地区[：:]\s*(.+)$/, 1) },
      ].filter((g) => g.values.length >= 2);
    }
    /* v8.42：作品库「形态」筛选（讨论稿 V1.4——动态漫/微短剧/AI+真人混合/概念短片，
       来自条目 facts 的「形态：」行；小说/剧本无形态，选中形态即只看漫剧类） */
    if (config.route === "/creation/works") {
      return [
        { key: "形态", values: facetValues(pageItems, /^形态[：:]\s*(.+)$/, 1) },
      ].filter((g) => g.values.length >= 2);
    }
    if (!isToolsView) return [];
    return [
      { key: "平台", values: facetValues(pageItems, /^(使用|平台)[：:]\s*(.+)$/) },
      { key: "费用", values: facetValues(pageItems, /^费用[：:]\s*(.+)$/) },
    ].filter((g) => g.values.length >= 2);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [pageItems, config.route, isToolsView]);

  const tagPool = React.useMemo(() => {
    // 排除与 typePool 同名的标签，避免同屏出现两个同名但计数冲突的筛选胶囊（P1-14）
    const typeLabels = new Set(typePool.map((x) => x.t));
    const dedup = (arr: { t: string; c: number }[]) => arr.filter((x) => !typeLabels.has(x.t));
    /* v8.33：共创分类固定五类，一个项目可选多个标签（tags 多选），筛选默认全部
       v8.34：课程分类固定五类（AI基础/模型与工具/AI开发/内容创作/智能硬件） */
    if (config.route === "/community/co-creation" || config.route === "/learning/courses") {
      const cats = ["AI基础", "模型与工具", "AI开发", "内容创作", "智能硬件"];
      return dedup(
        cats
          .map((t) => ({ t, c: pageItems.filter((it) => (it.tags ?? []).includes(t)).length }))
          .filter((x) => x.c > 0),
      );
    }
    /* v8.36：产品/测评/二开/厂商统一按六个硬件方向筛选（产品用 tags，与测评等一致） */
    if (
      config.route === "/hardware/products" ||
      config.route === "/hardware/reviews" ||
      config.route === "/hardware/tutorials" ||
      config.route === "/hardware/vendors"
    ) {
      const dirs = ["机器人", "智能穿戴", "电脑与边缘算力", "开发板与套件", "传感器与配件", "其他"];
      return dedup(
        dirs
          .map((t) => ({ t, c: pageItems.filter((it) => (it.tags ?? []).includes(t)).length }))
          .filter((x) => x.c > 0),
      );
    }
    /* v8.39（口径基线 V1.2「能力分类固定体系」）：模型/工具/Agent 与工作流
       按固定分类集渲染 chips（主分类落在固定集内，数量为 0 的分类不出现）。
       体系定义在 src/data/taxonomy.ts，调整体系不改渲染代码。 */
    const fixed = fixedCategoriesFor(config.route);
    if (fixed) {
      return dedup(
        fixed
          .map((t) => ({ t, c: pageItems.filter((it) => (it.tags ?? []).includes(t)).length }))
          .filter((x) => x.c > 0),
      );
    }
    const set = new Map<string, number>();
    pageItems.forEach((it) => {
      (it.tags ?? []).forEach((t) => {
        if (!typeLabels.has(t)) set.set(t, (set.get(t) ?? 0) + 1);
      });
    });
    const all = Array.from(set.entries()).sort((a, b) => b[1] - a[1]);
    /* P0-3：筛选只能用于「能把内容分开」的场景。
       - 一个标签至少要留下 2 条才有筛选意义，只对应 1 条的等于空转；
       - 条目不足 15 条的页面最多给 2 个筛选项，避免筛选比内容还细。 */
    const useful = all.filter(([, c]) => c >= 2);
    const cap = pageItems.length >= 15 ? 6 : 2;
    return useful.slice(0, cap).map(([t, c]) => ({ t, c }));
  }, [pageItems, config.route, typePool]);

  const matchesFacet = React.useCallback(
    (it: V2CatalogItem) => {
      if (!facet) return true;
      const re =
        facet.key === "形态"
          ? /^形态[：:]\s*(.+)$/
          : facet.key === "平台"
            ? /^(使用|平台)[：:]\s*(.+)$/
            : facet.key === "难度"
              ? /^难度[：:]\s*(.+)$/
              : facet.key === "地区"
                ? /^地区[：:]\s*(.+)$/
                : /^费用[：:]\s*(.+)$/;
      const fact = (it.facts ?? []).map((f) => f.match(re)).find(Boolean);
      if (!fact) return false;
      const value = (fact[2] ?? fact[1] ?? "")
        .split(/[·/、，]/)[0]
        .trim();
      return value === facet.value;
    },
    [facet],
  );

  const filtered = React.useMemo(() => {
    const kw = q.trim().toLowerCase();
    return pageItems.filter((it) => {
      const okType = typeSel === "全部" || it.type === typeSel;
      if (!okType) return false;
      const okTag = filter === "全部" || (it.tags ?? []).includes(filter);
      if (!okTag) return false;
      if (!matchesFacet(it)) return false;
      if (!kw) return true;
      return (
        it.title.toLowerCase().includes(kw) ||
        it.summary.toLowerCase().includes(kw) ||
        (it.provider ?? "").toLowerCase().includes(kw)
      );
    });
  }, [pageItems, typeSel, filter, q, matchesFacet]);

  const solutions = config.route === "/capabilities/solutions";
  const showPacks = solutions && filter === "全部" && typeSel === "全部" && !facet;
  const packs = usePackSamples(solutions, q);
  const count = filtered.length + (showPacks ? packs.items.length : 0);
  const incomplete = showPacks && packs.phase !== "ready";

  const usePager = filtered.length > NO_PAGER_UNDER;
  const total = usePager ? Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) : 1;
  const current = Math.min(page, total);
  const slice = usePager
    ? filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
    : filtered;

  const reset = () => {
    setQ("");
    setFilter("全部");
    setTypeSel("全部");
    setFacet(null);
    setPage(1);
  };

  return (
    <div className={solutions ? "way-wrap way-solutions" : "way-wrap"}>
      <div className="way-hero" style={{ paddingBottom: 0 }}>
        {/* v8.30：板块首页只留两行——板块名 + 一句主题语；
            原来第三层的分类/用法说明整段撤掉，不再叠标题和口号 */}
        <p className="way-brandmark">
          Argi · {normalize(config.eyebrow || MODULE_LABEL[config.module])}
        </p>
        <h1 style={{ fontSize: 40 }}>{normalize(config.eyebrow || MODULE_LABEL[config.module])}</h1>
        {config.title ? <p className="lead">{normalize(config.title)}</p> : null}
        {config.summary && config.summary !== config.title ? (
          <p className="way-hero-note">{normalize(config.summary)}</p>
        ) : null}

        <form
          className="way-search"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
          }}
        >
          <span className="ico">
            <Search size={17} />
          </span>
          <input
            id="way-global-search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={`在${normalize(config.eyebrow || MODULE_LABEL[config.module])}中搜索`}
            aria-label="搜索"
          />
          <button className="go" type="submit">
            搜索
          </button>
        </form>

        <SubNav module={config.module} activeRoute={config.route} onNavigate={onNavigate} />

        {showPacks && <PackSamples catalog={packs} showEmpty={!q.trim()} />}

        {action || config.route === "/community/events" || config.route === "/community/circles" || config.route === "/community/daily" || config.route === "/community/opc" || config.route === "/community/opportunities" ? (
          <div style={{ marginTop: 14, display: "flex", gap: 10 }}>
            {action ? (
              <a
                className="way-btn way-btn-ghost"
                href={action.route}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(action.route);
                }}
              >
                {action.label}
              </a>
            ) : null}
            {config.route === "/community/events" ? (
              <a
                className="way-btn way-btn-ghost"
                href="/community/events/studio"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/community/events/studio");
                }}
              >
                办活动
              </a>
            ) : null}
            {config.route === "/community/circles" ? (
              <a
                className="way-btn way-btn-ghost"
                href="/community/circles/guide"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/community/circles/guide");
                }}
              >
                圈子说明
              </a>
            ) : null}
            {/* v8.32：点将台发布入口——自己提交审核发布，或联系运营协助整理 */}
            {config.route === "/community/opportunities" ? (
              <a
                className="way-btn way-btn-ghost"
                href="/community/opportunities/publish"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/community/opportunities/publish");
                }}
              >
                发布机会
              </a>
            ) : null}
            {/* v8.32：OPC 空间申请加入——个人或园区提交资料，平台审核后发布 */}
            {config.route === "/community/opc" ? (
              <a
                className="way-btn way-btn-ghost"
                href="/community/opc/join"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/community/opc/join");
                }}
              >
                申请加入
              </a>
            ) : null}
            {/* v8.32：往期是查看历史内容的入口，不算第五个栏目 */}
            {config.route === "/community/daily" ? (
              <a
                className="way-btn way-btn-ghost"
                href="/community/daily/past"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/community/daily/past");
                }}
              >
                往期
              </a>
            ) : null}
          </div>
        ) : null}

      </div>

      {/* v8.42：作品库「精选 / 全部」双态标签（电影分类类比中的精选位） */}
      {isWorks ? (
        <div className="way-scope-tabs" role="tablist" aria-label="作品范围">
          <button
            type="button"
            role="tab"
            aria-selected={scope === "featured"}
            className={`way-scope-tab${scope === "featured" ? " on" : ""}`}
            onClick={() => {
              setScope("featured");
              setPage(1);
            }}
          >
            精选
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === "all"}
            className={`way-scope-tab${scope === "all" ? " on" : ""}`}
            onClick={() => {
              setScope("all");
              setPage(1);
            }}
          >
            全部
          </button>
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          margin: "26px 0 14px",
          flexWrap: "wrap",
        }}
      >
        <div className="way-chips-row" style={{ flex: 1, minWidth: 0 }}>
          <button
            type="button"
            className={`way-chip${filter === "全部" && typeSel === "全部" && !facet ? " on" : ""}`}
            aria-pressed={filter === "全部" && typeSel === "全部" && !facet}
            onClick={() => {
              setFilter("全部");
              setTypeSel("全部");
              setFacet(null);
              setPage(1);
            }}
          >
            全部
            <span className="cnt">{pageItems.length + packs.available}</span>
          </button>
          {typePool.map((f) => (
            <button
              key={`type-${f.t}`}
              type="button"
              className={`way-chip${typeSel === f.t ? " on" : ""}`}
              aria-pressed={typeSel === f.t}
              onClick={() => {
                setTypeSel(typeSel === f.t ? "全部" : f.t);
                setPage(1);
              }}
            >
              {f.t}
              <span className="cnt">{f.c}</span>
            </button>
          ))}
          {tagPool.map((f) => (
            <button
              key={f.t}
              type="button"
              className={`way-chip${filter === f.t ? " on" : ""}`}
              aria-pressed={filter === f.t}
              onClick={() => {
                setFilter(f.t);
                setPage(1);
              }}
            >
              {f.t}
              <span className="cnt">{f.c}</span>
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {config.route === "/community/daily" ? (
            <span className="way-list-meta">每天 08:00 更新</span>
          ) : null}
          <span
            style={{ fontSize: 13, color: "var(--w-txt-2)" }}
            aria-live="polite"
          >
            {incomplete ? `方案 ${filtered.length} 条` : `共 ${count} 个结果`}
          </span>
          {isWorks ? (
            <button
              type="button"
              className="way-immersive-entry way-btn way-btn-ghost"
              onClick={() => setImmersive(true)}
              title="一屏一部，上滑切换"
            >
              沉浸模式
            </button>
          ) : null}
          <button
            type="button"
            className="way-icon-btn"
            aria-label="切换密度"
            onClick={() => setDense((d) => !d)}
            title={dense ? "切换到卡片视图" : "切换到紧凑视图"}
          >
            {dense ? <LayoutGrid size={15} /> : <List size={15} />}
          </button>
        </div>
        {barAction ? (
          <button
            type="button"
            className="way-btn way-btn-primary"
            onClick={() => onNavigate(barAction.route)}
          >
            {barAction.label}
          </button>
        ) : null}
      </div>

      {facets.length ? (
        <div className="way-facets">
          {facets.map((g) => (
            <div className="way-facet-row" key={g.key}>
              <span className="way-facet-key">{g.key}</span>
              {g.values.map(({ v, c }) => {
                const on = facet?.key === g.key && facet.value === v;
                return (
                  <button
                    key={v}
                    type="button"
                    className={`way-chip way-chip-sm${on ? " on" : ""}`}
                    aria-pressed={on}
                    onClick={() => {
                      setFacet(on ? null : { key: g.key, value: v });
                      setPage(1);
                    }}
                  >
                    {v}
                    <span className="cnt">{c}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}

      {!slice.length && (count > 0 || incomplete) ? null : slice.length === 0 ? (
        isMyTools ? (
          <Empty
            title="还没有加入工具"
            hint="在工具页看到感兴趣的工具，点「加入我的工具箱」就会出现在这里。"
            action={{ label: "去工具页看看", onClick: () => onNavigate("/capabilities/tools") }}
          />
        ) : (
          <Empty
            title={q ? `没有找到与「${q}」相关的内容` : "这个筛选下暂时没有内容"}
            hint="可以换个说法，或者把筛选清掉看看全部。"
            action={{ label: "清空条件", onClick: reset }}
          />
        )
      ) : dense ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {slice.map((it: V2CatalogItem) => (
            <a
              key={it.id}
              className="way-card"
              href={it.route}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(it.route);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 16 }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                  {normalize(it.title)}
                </h3>
                <p style={{ marginTop: 2 }}>{normalize(it.summary)}</p>
              </div>
              <span className="col-badge">{normalize(it.type)}</span>
            </a>
          ))}
        </div>
      ) : (
        <div className="way-grid">
          {slice.map((it, i) => (
            <ItemCard
              key={it.id}
              item={it}
              onNavigate={onNavigate}
              siblingIndex={i}
              toolbox={
                isToolsView || isMyTools
                  ? {
                      joined: toolbox.includes(it.id),
                      onToggle: () => setToolbox(toggleToolbox(it.id)),
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {usePager ? <Pager page={current} total={total} onChange={setPage} /> : null}

      {immersive ? (
        <WayImmersive
          items={filtered.length ? filtered : items}
          onNavigate={onNavigate}
          onClose={() => setImmersive(false)}
        />
      ) : null}

      {listNote ? (
        <div
          style={{
            marginTop: 20,
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12.5,
            color: "var(--w-txt-2)",
          }}
        >
          <Archive size={13} />
          {listNote}
        </div>
      ) : null}
    </div>
  );
}
