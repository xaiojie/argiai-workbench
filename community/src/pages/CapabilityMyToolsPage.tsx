import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clock3,
  FolderPen,
  FolderPlus,
  RotateCcw,
  Share2,
  Trash2,
  Wrench,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = { config: V2PageConfig; onNavigate: (path: string) => void };
type Removed = { id: string; removedAt: string };
type Recent = { id: string; openedAt: string };
const FAVORITES = "argi-v8-tool-favorites";
const CATEGORIES = "argi-v8-tool-categories";
const CATEGORY_ORDER = "argi-v8-tool-category-order";
const REMOVED = "argi-v8-tool-removed";
const RECENT = "argi-v8-tool-recent";
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const read = <T,>(key: string, fallback: T): T => {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
};

export default function CapabilityMyToolsPage({ config, onNavigate }: Props) {
  const tools = config.items ?? [];
  const [favorites, setFavorites] = useState<string[]>(() =>
    read(FAVORITES, []),
  );
  const [categories, setCategories] = useState<Record<string, string>>(() =>
    read(CATEGORIES, {}),
  );
  const [categoryOrder, setCategoryOrder] = useState<string[]>(() => {
    const saved = read<string[]>(CATEGORY_ORDER, []);
    const assigned = Object.values(
      read<Record<string, string>>(CATEGORIES, {}),
    ).filter(Boolean);
    return [...new Set([...saved, ...assigned])];
  });
  const [removed, setRemoved] = useState<Removed[]>(() =>
    read<Removed[]>(REMOVED, []).filter(
      (entry) => Date.now() - new Date(entry.removedAt).getTime() < THIRTY_DAYS,
    ),
  );
  const [recent, setRecent] = useState<Recent[]>(() => read(RECENT, []));
  const [filter, setFilter] = useState("全部");
  const [notice, setNotice] = useState("");
  const selected = tools.filter((tool) => favorites.includes(tool.id));
  const visible = useMemo(
    () =>
      selected.filter(
        (tool) =>
          filter === "全部" ||
          (filter === "未分类"
            ? !categories[tool.id]
            : categories[tool.id] === filter),
      ),
    [categories, filter, selected],
  );
  const custom = categoryOrder;
  const saveFavorites = (next: string[]) => {
    setFavorites(next);
    window.localStorage.setItem(FAVORITES, JSON.stringify(next));
  };
  const saveCategories = (next: Record<string, string>) => {
    setCategories(next);
    window.localStorage.setItem(CATEGORIES, JSON.stringify(next));
  };
  const saveCategoryOrder = (next: string[]) => {
    setCategoryOrder(next);
    window.localStorage.setItem(CATEGORY_ORDER, JSON.stringify(next));
  };
  const remove = (id: string) => {
    const tool = tools.find((item) => item.id === id);
    if (
      !window.confirm(
        `移除“${tool?.title ?? "这个工具"}”？移除后 30 天内可以恢复。`,
      )
    )
      return;
    saveFavorites(favorites.filter((entry) => entry !== id));
    const next = [
      ...removed.filter((entry) => entry.id !== id),
      { id, removedAt: new Date().toISOString() },
    ];
    setRemoved(next);
    window.localStorage.setItem(REMOVED, JSON.stringify(next));
    setNotice("已移到可恢复列表，30 天内可以恢复。");
  };
  const restore = (id: string) => {
    saveFavorites([...new Set([...favorites, id])]);
    const next = removed.filter((entry) => entry.id !== id);
    setRemoved(next);
    window.localStorage.setItem(REMOVED, JSON.stringify(next));
    setNotice("已恢复到未分类。");
  };
  const assign = (id: string, category: string) =>
    saveCategories({ ...categories, [id]: category });
  const createCategory = () => {
    const name = window.prompt("输入分类名称");
    const nextName = name?.trim();
    if (!nextName) return;
    if (categoryOrder.includes(nextName)) {
      setFilter(nextName);
      setNotice(`分类“${nextName}”已经存在。`);
      return;
    }
    saveCategoryOrder([...categoryOrder, nextName]);
    setFilter(nextName);
    setNotice(`已创建分类“${nextName}”，请在工具卡中选择该分类。`);
  };
  const renameCategory = () => {
    if (!custom.includes(filter)) return;
    const name = window.prompt("修改分类名称", filter);
    const nextName = name?.trim();
    if (!nextName || nextName === filter) return;
    if (categoryOrder.includes(nextName)) {
      setNotice(`分类“${nextName}”已经存在。`);
      return;
    }
    saveCategoryOrder(
      categoryOrder.map((entry) => (entry === filter ? nextName : entry)),
    );
    saveCategories(
      Object.fromEntries(
        Object.entries(categories).map(([id, category]) => [
          id,
          category === filter ? nextName : category,
        ]),
      ),
    );
    setFilter(nextName);
    setNotice(`分类已改为“${nextName}”。`);
  };
  const deleteCategory = () => {
    if (
      !custom.includes(filter) ||
      !window.confirm(`删除分类“${filter}”？分类内工具会回到“未分类”。`)
    )
      return;
    saveCategoryOrder(categoryOrder.filter((entry) => entry !== filter));
    saveCategories(
      Object.fromEntries(
        Object.entries(categories).map(([id, category]) => [
          id,
          category === filter ? "" : category,
        ]),
      ),
    );
    setFilter("未分类");
    setNotice("分类已删除，原有工具已回到未分类。");
  };
  const moveCategory = (offset: -1 | 1) => {
    const index = categoryOrder.indexOf(filter);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= categoryOrder.length) return;
    const next = [...categoryOrder];
    [next[index], next[target]] = [next[target], next[index]];
    saveCategoryOrder(next);
    setNotice("分类顺序已更新。");
  };
  const openTool = (id: string, route: string) => {
    const next = [
      { id, openedAt: new Date().toISOString() },
      ...recent.filter((entry) => entry.id !== id),
    ].slice(0, 5);
    setRecent(next);
    window.localStorage.setItem(RECENT, JSON.stringify(next));
    onNavigate(route);
  };
  const share = () =>
    setNotice("公开分享需由你主动生成并管理链接；当前尚未创建公开地址。");
  const currentCategoryIndex = categoryOrder.indexOf(filter);

  return (
    <div
      data-skip-product-interaction
      className="mx-auto max-w-7xl pb-24 [&_button]:focus-visible:outline [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-[#14D1A0]"
    >
      <section className="rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="text-xs tracking-[.18em] text-[#14D1A0]">
              AI能力 · 我的工具
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold text-slate-100 md:text-6xl">
              把常用工具按自己的任务整理好
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">
              这里管理你的收藏、分类和最近打开。打开工具只说明离开过页面，不代表完成了使用。
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <button
              type="button"
              onClick={createCategory}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-5 text-sm text-slate-200"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              新建分类
            </button>
            <button
              type="button"
              onClick={share}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              分享工具集
            </button>
          </div>
        </div>
        {notice && (
          <p
            role="status"
            className="mt-6 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm text-slate-300"
          >
            {notice}
          </p>
        )}
      </section>
      <section className="mt-8 grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)_280px]">
        <nav
          aria-label="工具分类"
          className="self-start rounded-[24px] border border-white/8 bg-[#06101A] p-4 lg:sticky lg:top-6"
        >
          {["全部", "未分类", ...custom].map((entry) => (
            <button
              type="button"
              key={entry}
              onClick={() => setFilter(entry)}
              className={`mb-2 min-h-10 w-full rounded-xl px-4 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${filter === entry ? "bg-[#14D1A0]/12 text-[#14D1A0]" : "text-slate-400 hover:bg-white/4 hover:text-slate-200"}`}
            >
              {entry}
              <span className="float-right text-xs text-slate-600">
                {entry === "全部"
                  ? selected.length
                  : selected.filter((tool) =>
                      entry === "未分类"
                        ? !categories[tool.id]
                        : categories[tool.id] === entry,
                    ).length}
              </span>
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">当前分类</p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-100">
                {filter}
              </h2>
            </div>
            {custom.includes(filter) && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={renameCategory}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-3 text-xs text-slate-300"
                >
                  <FolderPen className="h-4 w-4" aria-hidden="true" />
                  改名
                </button>
                <button
                  type="button"
                  onClick={() => moveCategory(-1)}
                  aria-label="将当前分类上移"
                  disabled={currentCategoryIndex <= 0}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-slate-300 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => moveCategory(1)}
                  aria-label="将当前分类下移"
                  disabled={
                    currentCategoryIndex < 0 ||
                    currentCategoryIndex >= categoryOrder.length - 1
                  }
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-slate-300 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={deleteCategory}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-red-300/20 px-3 text-xs text-red-200"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  删除分类
                </button>
              </div>
            )}
          </div>
          {visible.length ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {visible.map((tool) => (
                <article
                  key={tool.id}
                  className="rounded-[24px] border border-white/8 bg-white/[0.025] p-5"
                >
                  <p className="text-xs text-[#14D1A0]">{tool.type}</p>
                  <h3 className="mt-3 text-lg font-semibold text-slate-100">
                    {tool.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {tool.summary}
                  </p>
                  <label className="mt-5 grid gap-2 text-xs text-slate-500">
                    个人分类
                    <select
                      value={categories[tool.id] ?? ""}
                      onChange={(event) => assign(tool.id, event.target.value)}
                      className="min-h-10 rounded-xl border border-white/10 bg-[#07131F] px-3 text-sm text-slate-300"
                    >
                      <option value="">未分类</option>
                      {custom.map((entry) => (
                        <option key={entry}>{entry}</option>
                      ))}
                    </select>
                  </label>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openTool(tool.id, tool.route)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#14D1A0] px-4 text-sm font-medium text-[#03110D]"
                    >
                      查看工具
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(tool.id)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-sm text-slate-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      移除
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-[24px] border border-dashed border-white/12 p-10 text-center">
              <Wrench
                className="mx-auto h-7 w-7 text-slate-600"
                aria-hidden="true"
              />
              <p className="mt-4 text-sm text-slate-400">这个分类还没有工具</p>
              <button
                type="button"
                onClick={() => onNavigate("/capabilities/tools")}
                className="mt-5 min-h-10 rounded-full border border-[#14D1A0]/24 px-5 text-sm text-[#14D1A0]"
              >
                去工具岛看看
              </button>
            </div>
          )}
        </div>
        <aside className="self-start space-y-6 rounded-[24px] border border-white/8 bg-[#07131F] p-5 lg:sticky lg:top-6">
          <section>
            <h2 className="text-sm font-semibold text-slate-100">使用记录</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-[18px] border border-white/8 p-3">
                <p className="text-xl font-semibold text-slate-100">
                  {selected.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">已收藏工具</p>
              </div>
              <div className="rounded-[18px] border border-white/8 p-3">
                <p className="text-xl font-semibold text-slate-100">
                  {recent.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">最近打开</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-600">
              只记录从这里打开，不代表已完成使用。
            </p>
          </section>
          <section className="border-t border-white/8 pt-5">
            <div className="flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-[#14D1A0]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-100">最近打开</h2>
            </div>
            {recent.length ? (
              <div className="mt-4 space-y-3">
                {recent.map((entry) => {
                  const tool = tools.find((item) => item.id === entry.id);
                  if (!tool) return null;
                  return (
                    <button
                      type="button"
                      key={entry.id}
                      onClick={() => openTool(entry.id, tool.route)}
                      className="block w-full rounded-[18px] border border-white/8 p-3 text-left text-sm text-slate-300"
                    >
                      {tool.title}
                      <span className="mt-1 block text-xs text-slate-600">
                        最近从这里打开
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-slate-500">
                还没有从这里打开工具。
              </p>
            )}
          </section>
          <section className="border-t border-white/8 pt-5">
            <div className="flex items-center gap-2">
              <RotateCcw
                className="h-4 w-4 text-[#14D1A0]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-slate-100">
                可恢复的工具
              </h2>
            </div>
            {removed.length ? (
              <div className="mt-4 space-y-3">
                {removed.map((entry) => {
                  const tool = tools.find((item) => item.id === entry.id);
                  if (!tool) return null;
                  const expiresAt = new Date(
                    new Date(entry.removedAt).getTime() + THIRTY_DAYS,
                  );
                  return (
                    <div
                      key={entry.id}
                      className="rounded-[18px] border border-white/8 p-4"
                    >
                      <p className="text-sm text-slate-200">{tool.title}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        可恢复至{" "}
                        {new Intl.DateTimeFormat("zh-CN", {
                          month: "numeric",
                          day: "numeric",
                        }).format(expiresAt)}
                      </p>
                      <button
                        type="button"
                        onClick={() => restore(entry.id)}
                        className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-full border border-white/10 px-3 text-xs text-slate-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        恢复
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-slate-500">
                当前没有可恢复的工具。
              </p>
            )}
          </section>
          <section className="border-t border-white/8 pt-5">
            <h2 className="text-sm font-semibold text-slate-100">
              可以继续了解
            </h2>
            <div className="mt-3 space-y-2">
              {tools
                .filter((tool) => !favorites.includes(tool.id))
                .slice(0, 2)
                .map((tool) => (
                  <button
                    type="button"
                    key={tool.id}
                    onClick={() => openTool(tool.id, tool.route)}
                    className="block w-full rounded-xl bg-white/4 p-3 text-left text-xs text-slate-400 hover:text-slate-200"
                  >
                    {tool.title}
                  </button>
                ))}
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}
