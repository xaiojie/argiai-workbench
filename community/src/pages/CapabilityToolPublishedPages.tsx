import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bookmark,
  ExternalLink,
  FolderPlus,
  LoaderCircle,
  RotateCcw,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  capabilityToolApi,
  type PublishedTool,
  type ToolCategory,
  type ToolCollection,
} from "../data/capabilityToolApi";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export function PublishedToolListPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<PublishedTool[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    capabilityToolApi
      .listPublished()
      .then((v) => active && setItems(v))
      .catch((e) => active && setError(errorText(e, "暂时无法读取工具岛")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);
  const visible = useMemo(
    () =>
      items.filter((item) =>
        `${item.name} ${item.summary} ${item.productType} ${item.scenarios.join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [items, query],
  );
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="grid gap-7 border-b border-white/8 pb-9 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-end">
        <div>
          <p className="text-xs tracking-[.18em] text-[#14D1A0]">
            AI能力 · 工具岛
          </p>
          <h1 className="mt-4 text-4xl font-semibold text-white md:text-6xl">
            先看适合什么，再决定是否打开
          </h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
            每个工具都展示适用对象、能力边界、价格入口、来源和资料时点。平台只记录公开资料与明确动作。
          </p>
        </div>
        <div>
          <label htmlFor="tool-query" className="text-xs text-slate-500">
            筛选当前工具
          </label>
          <input
            id="tool-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="名称、类型或场景"
            className="mt-2 min-h-12 w-full rounded-2xl border border-white/10 bg-white/4 px-4 text-sm text-white outline-none focus:border-[#14D1A0]/60"
          />
        </div>
      </header>
      {loading && (
        <p
          role="status"
          className="mt-8 flex items-center gap-2 text-sm text-slate-400"
        >
          <LoaderCircle size={16} className="animate-spin" />
          正在读取公开工具…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-8 rounded-2xl border border-red-300/20 bg-red-300/5 p-4 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {!loading && !error && visible.length === 0 && (
        <div className="mt-10 rounded-[28px] border border-white/8 bg-white/[.025] p-10 text-center">
          <Wrench className="mx-auto text-slate-600" />
          <h2 className="mt-4 text-xl font-semibold text-white">
            没有符合条件的工具
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            换一个名称、类型或场景试试。
          </p>
        </div>
      )}
      <section className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(`/capabilities/tools/${item.slug}`)}
            className="group min-h-72 rounded-[28px] border border-white/8 bg-[#06101A] p-6 text-left hover:border-[#14D1A0]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
          >
            <span className="text-xs text-[#14D1A0]">
              {item.productType} · {item.provider}
            </span>
            <h2 className="mt-4 text-2xl font-semibold text-white">
              {item.name}
            </h2>
            <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-400">
              {item.summary}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {item.scenarios.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/8 px-3 py-1 text-xs text-slate-500"
                >
                  {tag}
                </span>
              ))}
            </div>
            <span className="mt-7 inline-flex items-center gap-2 text-sm text-[#14D1A0]">
              查看工具详情
              <ArrowRight size={14} />
            </span>
          </button>
        ))}
      </section>
    </div>
  );
}

export function PublishedToolDetailPage({
  slug,
  isLoggedIn,
  onLogin,
  onNavigate,
}: {
  slug: string;
  isLoggedIn: boolean;
  onLogin: () => void;
  onNavigate: (path: string) => void;
}) {
  const [item, setItem] = useState<PublishedTool | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    let active = true;
    capabilityToolApi
      .detail(slug)
      .then((v) => active && setItem(v))
      .catch((e) => active && setError(errorText(e, "这个工具暂时无法查看")));
    return () => {
      active = false;
    };
  }, [slug]);
  async function favorite() {
    if (!isLoggedIn) return onLogin();
    if (!item) return;
    try {
      await capabilityToolApi.favorite(item.id);
      setNotice("已收藏到“我的工具”的未分类中。");
    } catch (e) {
      setNotice(errorText(e, "暂时无法收藏"));
    }
  }
  async function openOfficial() {
    if (!item) return;
    setOpening(true);
    try {
      const receipt = await capabilityToolApi.requestOpen(item.slug);
      setNotice(
        "已记录你请求打开官网。是否登录、使用或完成任务，以工具官网实际结果为准。",
      );
      const popup = window.open(
        receipt.targetUrl,
        "_blank",
        "noopener,noreferrer",
      );
      if (!popup)
        setNotice(
          "已记录打开请求，但浏览器拦截了新窗口。请允许弹窗后重试；这不代表已使用工具。",
        );
    } catch (e) {
      setNotice(errorText(e, "暂时无法打开官网"));
    } finally {
      setOpening(false);
    }
  }
  if (error)
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <h1 className="text-3xl font-semibold text-white">
          这个工具暂时无法查看
        </h1>
        <p role="alert" className="mt-3 text-sm text-slate-500">
          {error}
        </p>
        <button
          onClick={() => onNavigate("/capabilities/tools")}
          className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-white"
        >
          返回工具岛
        </button>
      </div>
    );
  if (!item)
    return (
      <p role="status" className="py-20 text-center text-sm text-slate-400">
        正在打开工具详情…
      </p>
    );
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/tools")}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#14D1A0]"
      >
        <ArrowLeft size={15} />
        返回工具岛
      </button>
      <article className="mt-5 overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A]">
        <header className="grid gap-8 border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,.18),transparent_42%)] p-7 md:p-12 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            <p className="text-xs text-[#14D1A0]">
              {item.productType} · {item.provider}
            </p>
            <h1 className="mt-5 text-4xl font-semibold text-white md:text-6xl">
              {item.name}
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">
              {item.summary}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={openOfficial}
                disabled={opening}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D] disabled:opacity-50"
              >
                打开官网
                <ExternalLink size={15} />
              </button>
              <button
                onClick={favorite}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/12 px-6 text-sm text-white"
              >
                <Bookmark size={15} />
                收藏到我的工具
              </button>
            </div>
            {notice && (
              <p
                role="status"
                className="mt-5 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm leading-6 text-slate-300"
              >
                {notice}
              </p>
            )}
          </div>
          <aside className="rounded-[26px] border border-white/8 bg-black/20 p-6">
            <p className="text-xs text-slate-500">适合谁</p>
            <p className="mt-3 text-sm leading-7 text-slate-200">
              {item.targetUsers}
            </p>
            <dl className="mt-6 space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">使用平台</dt>
                <dd className="mt-1 text-slate-300">
                  {item.platforms.join("、")}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">价格</dt>
                <dd className="mt-1 text-slate-300">{item.pricing}</dd>
              </div>
              <div>
                <dt className="text-slate-500">进入方式</dt>
                <dd className="mt-1 text-slate-300">{item.accessMethod}</dd>
              </div>
            </dl>
          </aside>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
          <main className="space-y-9 p-7 md:p-12">
            <section>
              <p className="text-xs text-[#14D1A0]">可以用来做什么</p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {item.capabilities.map((v) => (
                  <div
                    key={v}
                    className="rounded-2xl border border-white/8 bg-white/[.025] p-5 text-sm leading-7 text-slate-300"
                  >
                    {v}
                  </div>
                ))}
              </div>
            </section>
            <section>
              <p className="text-xs text-[#14D1A0]">常见场景</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {item.scenarios.map((v) => (
                  <span
                    key={v}
                    className="rounded-full border border-[#14D1A0]/20 bg-[#14D1A0]/6 px-4 py-2 text-sm text-slate-300"
                  >
                    {v}
                  </span>
                ))}
              </div>
            </section>
          </main>
          <aside className="border-t border-white/8 bg-black/15 p-7 md:p-10 xl:border-l xl:border-t-0">
            <p className="text-xs text-[#F6C177]">使用前需要知道</p>
            <ul className="mt-4 space-y-3">
              {item.limitations.map((v) => (
                <li key={v} className="text-sm leading-7 text-slate-300">
                  • {v}
                </li>
              ))}
            </ul>
            <div className="mt-8 border-t border-white/8 pt-6">
              <p className="text-xs text-slate-500">资料来源与时点</p>
              <p className="mt-3 text-sm leading-7 text-slate-300">
                {item.sourceStatement}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                资料截至 {item.materialAsOf.slice(0, 10)}
              </p>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

export function CapabilityMyToolsLivePage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [categories, setCategories] = useState<ToolCategory[]>([]);
  const [collections, setCollections] = useState<ToolCollection[]>([]);
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function load() {
    try {
      const [nextCategories, nextCollections] = await Promise.all([
        capabilityToolApi.categories(),
        capabilityToolApi.collections(true),
      ]);
      setCategories(nextCategories);
      setCollections(nextCollections);
      setError("");
    } catch (e) {
      setError(errorText(e, "暂时无法读取我的工具"));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const active = collections.filter((v) => v.status === "ACTIVE");
  const removed = collections.filter((v) => v.status === "REMOVED");
  const visible = active.filter(
    (v) =>
      filter === "all" ||
      (filter === "uncategorized" ? !v.categoryId : v.categoryId === filter),
  );
  async function createCategory() {
    const name = window.prompt("输入分类名称")?.trim();
    if (!name) return;
    try {
      await capabilityToolApi.createCategory(name);
      setNotice(`已创建分类“${name}”。`);
      await load();
    } catch (e) {
      setNotice(errorText(e, "暂时无法创建分类"));
    }
  }
  async function rename(category: ToolCategory) {
    const name = window.prompt("修改分类名称", category.name)?.trim();
    if (!name) return;
    await capabilityToolApi.renameCategory(category.id, category.version, name);
    setNotice("分类名称已更新。");
    await load();
  }
  async function reorder(category: ToolCategory, offset: -1 | 1) {
    const current = categories.findIndex((entry) => entry.id === category.id);
    const target = current + offset;
    if (target < 0 || target >= categories.length) return;
    await capabilityToolApi.reorderCategory(
      category.id,
      category.version,
      target,
    );
    setNotice("分类顺序已更新。");
    await load();
  }
  async function deleteCategory(category: ToolCategory) {
    if (!window.confirm(`删除分类“${category.name}”？其中工具会回到未分类。`))
      return;
    await capabilityToolApi.deleteCategory(category.id, category.version);
    setFilter("uncategorized");
    setNotice("分类已删除，其中工具已回到未分类。");
    await load();
  }
  async function remove(entry: ToolCollection) {
    if (!window.confirm(`移除“${entry.toolName}”？30天内可以恢复。`)) return;
    await capabilityToolApi.remove(entry.id, entry.version);
    setNotice("已移到可恢复列表，30天内可以恢复。");
    await load();
  }
  async function restore(entry: ToolCollection) {
    await capabilityToolApi.restore(entry.id, entry.version);
    setNotice("已恢复到未分类。");
    await load();
  }
  async function move(entry: ToolCollection, categoryId: string | null) {
    await capabilityToolApi.move(entry.id, entry.version, categoryId);
    setNotice("工具分类已更新。");
    await load();
  }
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="rounded-[34px] border border-white/8 bg-[#06101A] p-7 md:p-10">
        <p className="text-xs text-[#14D1A0]">AI能力 · 我的工具</p>
        <h1 className="mt-4 text-4xl font-semibold text-white md:text-6xl">
          按自己的任务整理工具
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
          收藏和分类只属于当前用户，不会改变平台工具资料。移除后30天内可恢复。
        </p>
        <button
          onClick={createCategory}
          className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D]"
        >
          <FolderPlus size={16} />
          新建分类
        </button>
        {notice && (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm text-slate-300"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-2xl border border-red-300/20 p-4 text-sm text-red-200"
          >
            {error}
          </p>
        )}
      </header>
      <div className="mt-8 grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav
          aria-label="我的工具分类"
          className="self-start rounded-2xl border border-white/8 bg-[#06101A] p-3 lg:sticky lg:top-24"
        >
          {[
            ["all", "全部"],
            ["uncategorized", "未分类"],
            ...categories.map((v) => [v.id, v.name]),
          ].map(([id, name]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`mb-2 min-h-11 w-full rounded-xl px-4 text-left text-sm ${filter === id ? "bg-[#14D1A0]/12 text-[#14D1A0]" : "text-slate-400 hover:bg-white/5"}`}
            >
              {name}
            </button>
          ))}
          <button
            onClick={() => onNavigate("/capabilities/tools")}
            className="mt-3 inline-flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/8 px-4 text-sm text-slate-300"
          >
            浏览工具岛
            <ArrowRight size={14} />
          </button>
        </nav>
        <main className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold text-white">
              {filter === "all"
                ? "全部工具"
                : filter === "uncategorized"
                  ? "未分类"
                  : categories.find((v) => v.id === filter)?.name}
            </h2>
            {categories.find((v) => v.id === filter) && (() => {
              const category = categories.find((v) => v.id === filter)!;
              const index = categories.findIndex((v) => v.id === filter);
              return <div className="flex flex-wrap gap-2">
                <button onClick={() => rename(category)} className="min-h-11 rounded-xl border border-white/10 px-4 text-sm text-slate-300">修改分类名称</button>
                <button aria-label="将当前分类上移" disabled={index === 0} onClick={() => reorder(category, -1)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 text-slate-300 disabled:opacity-35"><ArrowUp size={15} /></button>
                <button aria-label="将当前分类下移" disabled={index === categories.length - 1} onClick={() => reorder(category, 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 text-slate-300 disabled:opacity-35"><ArrowDown size={15} /></button>
                <button onClick={() => deleteCategory(category)} className="min-h-11 rounded-xl border border-red-300/20 px-4 text-sm text-red-200">删除分类</button>
              </div>;
            })()}
          </div>
          {visible.length === 0 && (
            <div className="mt-5 rounded-2xl border border-white/8 p-8 text-center text-sm text-slate-500">
              这个分类里还没有工具。
            </div>
          )}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {visible.map((entry) => (
              <article
                key={entry.id}
                className="rounded-[24px] border border-white/8 bg-[#06101A] p-5"
              >
                <h3 className="text-xl font-semibold text-white">
                  {entry.toolName}
                </h3>
                <button
                  onClick={() =>
                    onNavigate(`/capabilities/tools/${entry.toolSlug}`)
                  }
                  className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-[#14D1A0]"
                >
                  查看详情
                  <ArrowRight size={14} />
                </button>
                <label className="mt-4 block text-xs text-slate-500">
                  所在分类
                  <select
                    value={entry.categoryId ?? ""}
                    onChange={(e) => void move(entry, e.target.value || null)}
                    className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#071114] px-3 text-sm text-slate-200"
                  >
                    <option value="">未分类</option>
                    {categories.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  onClick={() => void remove(entry)}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-red-200"
                >
                  <Trash2 size={15} />
                  移除
                </button>
              </article>
            ))}
          </div>
          {removed.length > 0 && (
            <section className="mt-10 border-t border-white/8 pt-8">
              <h2 className="text-xl font-semibold text-white">可恢复</h2>
              <p className="mt-2 text-sm text-slate-500">
                移除后的工具保留30天；恢复后回到未分类。
              </p>
              <div className="mt-4 space-y-3">
                {removed.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 p-4"
                  >
                    <div>
                      <p className="text-sm text-white">{entry.toolName}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        可恢复至{" "}
                        {entry.recoverUntil
                          ? new Date(entry.recoverUntil).toLocaleDateString(
                              "zh-CN",
                            )
                          : "—"}
                      </p>
                    </div>
                    <button
                      onClick={() => void restore(entry)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200"
                    >
                      <RotateCcw size={15} />
                      恢复
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
