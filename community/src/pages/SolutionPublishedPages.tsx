import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  LoaderCircle,
  PackagePlus,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  solutionApi,
  type PublishedSolution,
  type SolutionToolJoinReceipt,
} from "../data/solutionApi";

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export function PublishedSolutionListPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<PublishedSolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("全部");

  async function load() {
    setLoading(true);
    try {
      setItems(await solutionApi.listPublished());
      setError("");
    } catch (cause) {
      setError(errorMessage(cause, "暂时无法读取场景解决方案"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const industries = useMemo(
    () => ["全部", ...Array.from(new Set(items.map((item) => item.industry)))],
    [items],
  );
  const visible = items.filter(
    (item) => filter === "全部" || item.industry === filter,
  );

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <header className="grid gap-7 border-b border-white/8 pb-9 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
        <div>
          <p className="text-xs tracking-[.18em] text-[#14D1A0]">
            AI能力 · 场景解决方案
          </p>
          <h1 className="mt-4 text-4xl font-semibold text-white md:text-6xl">
            从真实问题找到可理解的工具组合
          </h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
            先看适合对象、预期结果、步骤、案例和限制，再决定是否把相关工具加入自己的工具区。
          </p>
        </div>
        <div className="rounded-[26px] border border-white/8 bg-white/[.025] p-5">
          <ShieldCheck className="text-[#14D1A0]" size={20} />
          <p className="mt-3 text-sm leading-7 text-slate-300">
            加入工具只保存可用工具，不会运行工作流、连接账号或部署方案。
          </p>
        </div>
      </header>

      {industries.length > 1 ? (
        <div aria-label="按行业筛选" className="mt-7 flex flex-wrap gap-2">
          {industries.map((industry) => (
            <button
              type="button"
              key={industry}
              aria-pressed={filter === industry}
              onClick={() => setFilter(industry)}
              className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${
                filter === industry
                  ? "border-[#14D1A0]/40 bg-[#14D1A0]/10 text-[#9DF3D7]"
                  : "border-white/8 text-slate-400"
              }`}
            >
              {industry}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-400">
          <LoaderCircle size={16} className="animate-spin" />
          正在读取已发布方案…
        </p>
      ) : null}
      {error ? (
        <div role="alert" className="mt-8 rounded-2xl border border-red-300/20 bg-red-300/5 p-5 text-sm text-red-100">
          <p>{error}</p>
          <button type="button" onClick={() => void load()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-white">
            <RotateCcw size={14} />重新读取
          </button>
        </div>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <section className="mt-10 rounded-[28px] border border-white/8 bg-white/[.025] p-10 text-center">
          <Wrench className="mx-auto text-slate-600" />
          <h2 className="mt-4 text-xl font-semibold text-white">暂时没有已发布方案</h2>
          <p className="mt-2 text-sm text-slate-500">运营审核并发布后会在这里出现。</p>
        </section>
      ) : null}
      {!loading && !error && items.length > 0 && visible.length === 0 ? (
        <section className="mt-10 rounded-[28px] border border-dashed border-white/10 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">当前行业没有已发布方案</h2>
          <button type="button" onClick={() => setFilter("全部")} className="mt-4 min-h-11 rounded-xl border border-white/10 px-4 text-sm text-white">查看全部</button>
        </section>
      ) : null}

      <section aria-label="场景解决方案列表" className="mt-9 grid gap-5 lg:grid-cols-2">
        {visible.map((item) => (
          <article key={item.id} className="rounded-[30px] border border-white/8 bg-[#06101A] p-6 md:p-8">
            <p className="text-xs text-[#14D1A0]">
              {item.sourceType} · {item.industry} · {item.scene}
            </p>
            <h2 className="mt-4 text-2xl font-semibold text-white">{item.name}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{item.goal}</p>
            <dl className="mt-6 grid grid-cols-3 gap-3 border-y border-white/8 py-4 text-xs">
              <div><dt className="text-slate-500">工具</dt><dd className="mt-1 text-slate-200">{item.tools.length} 个</dd></div>
              <div><dt className="text-slate-500">步骤</dt><dd className="mt-1 text-slate-200">{item.steps.length} 步</dd></div>
              <div><dt className="text-slate-500">版本</dt><dd className="mt-1 text-slate-200">{item.versionNumber}</dd></div>
            </dl>
            <button type="button" onClick={() => onNavigate(`/capabilities/solutions/${item.slug}`)} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              查看方案详情<ArrowRight size={15} />
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

export function PublishedSolutionDetailPage({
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
  const [item, setItem] = useState<PublishedSolution | null>(null);
  const [receipt, setReceipt] = useState<SolutionToolJoinReceipt | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    let active = true;
    solutionApi
      .detail(slug)
      .then((value) => active && setItem(value))
      .catch((cause) => active && setError(errorMessage(cause, "这个方案暂时无法查看")));
    return () => {
      active = false;
    };
  }, [slug]);

  async function joinTools() {
    if (!isLoggedIn) return onLogin();
    if (!item) return;
    setBusy(true);
    setNotice("");
    try {
      const value = await solutionApi.joinTools(item.id, item.versionNumber);
      setReceipt(value);
      setNotice("已逐项处理方案工具。结果仅表示个人工具收藏变化，不代表方案已经部署。");
    } catch (cause) {
      setNotice(errorMessage(cause, "暂时无法加入方案工具，请稍后重试"));
    } finally {
      setBusy(false);
    }
  }

  if (error)
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <CircleAlert className="mx-auto text-red-200" />
        <h1 className="mt-4 text-3xl font-semibold text-white">这个方案暂时无法查看</h1>
        <p role="alert" className="mt-3 text-sm text-slate-500">{error}</p>
        <button type="button" onClick={() => onNavigate("/capabilities/solutions")} className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-white">返回场景解决方案</button>
      </div>
    );
  if (!item)
    return <p role="status" className="py-20 text-center text-sm text-slate-400">正在打开方案详情…</p>;

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-20">
      <button type="button" onClick={() => onNavigate("/capabilities/solutions")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} />返回场景解决方案
      </button>
      <article className="mt-5 overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A]">
        <header className="grid gap-8 border-b border-white/8 bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,.18),transparent_42%)] p-7 md:p-12 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <p className="text-xs text-[#14D1A0]">{item.sourceType} · {item.industry} · {item.scene} · 版本 {item.versionNumber}</p>
            <h1 className="mt-5 text-4xl font-semibold text-white md:text-6xl">{item.name}</h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{item.goal}</p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-500">{item.summary}</p>
          </div>
          <aside className="rounded-[26px] border border-white/8 bg-black/20 p-6">
            <p className="text-xs text-slate-500">由 {item.maintainerName} 维护</p>
            <button disabled={busy} type="button" onClick={() => void joinTools()} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <PackagePlus size={16} />}
              {isLoggedIn ? "逐项加入方案工具" : "登录后加入工具"}
            </button>
            <p className="mt-4 text-xs leading-6 text-slate-500">加入工具不等于方案部署，不会运行工作流、连接外部账号或产生服务结果。</p>
            <dl className="mt-6 space-y-4 border-t border-white/8 pt-5 text-sm"><div><dt className="text-slate-500">预计准备</dt><dd className="mt-1 text-slate-300">{item.duration}</dd></div><div><dt className="text-slate-500">成本边界</dt><dd className="mt-1 leading-6 text-slate-300">{item.cost}</dd></div></dl>
          </aside>
        </header>

        {notice ? <p role="status" className="mx-7 mt-7 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm leading-6 text-slate-200 md:mx-12">{notice}</p> : null}
        {receipt ? (
          <section aria-labelledby="join-result-title" className="mx-7 mt-6 rounded-[24px] border border-white/8 p-5 md:mx-12">
            <h2 id="join-result-title" className="text-lg font-semibold text-white">逐项加入结果</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {receipt.items.map((result) => {
                const ok = result.status === "ADDED" || result.status === "ALREADY_PRESENT";
                return <div key={result.toolId} className="rounded-2xl border border-white/8 bg-white/[.025] p-4"><div className="flex items-start gap-3">{ok ? <Check size={18} className="mt-0.5 shrink-0 text-[#14D1A0]" /> : <CircleAlert size={18} className="mt-0.5 shrink-0 text-[#F6C177]" />}<div><h3 className="font-medium text-white">{result.toolName}</h3><p className="mt-1 text-sm leading-6 text-slate-400">{result.message}</p>{!ok ? <button type="button" onClick={() => onNavigate(`/capabilities/tools/${result.toolSlug}`)} className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm text-[#14D1A0]">查看当前工具详情<ArrowRight size={14} /></button> : null}</div></div></div>;
              })}
            </div>
            <p className="mt-4 text-xs leading-6 text-slate-500">本次回执对应方案版本 {receipt.solutionVersionNumber}；方案以后更新不会改写这份结果。</p>
          </section>
        ) : null}

        <div className="grid xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,.65fr)]">
          <main className="space-y-10 p-7 md:p-12">
            <section><p className="text-xs text-[#14D1A0]">适合谁，以及希望得到什么</p><div className="mt-4 grid gap-4 md:grid-cols-2"><div className="rounded-2xl border border-white/8 p-5"><h2 className="font-semibold text-white">适合对象</h2><ul className="mt-3 space-y-2 text-sm leading-7 text-slate-400">{item.audiences.map((value) => <li key={value}>• {value}</li>)}</ul></div><div className="rounded-2xl border border-white/8 p-5"><h2 className="font-semibold text-white">目标结果</h2><ul className="mt-3 space-y-2 text-sm leading-7 text-slate-400">{item.targetResults.map((value) => <li key={value}>• {value}</li>)}</ul></div></div></section>
            <section><p className="text-xs text-[#14D1A0]">按这个顺序准备</p><ol className="mt-5 space-y-4">{item.steps.map((step) => <li key={step.order} className="grid gap-4 rounded-[24px] border border-white/8 p-5 md:grid-cols-[42px_1fr]"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14D1A0]/12 text-sm text-[#14D1A0]">{step.order}</span><div><h2 className="font-semibold text-white">{step.name}</h2><p className="mt-2 text-sm leading-7 text-slate-400">{step.action}</p><p className="mt-3 text-xs text-slate-500">得到：{step.result}</p>{step.workflowSlug ? <button type="button" onClick={() => onNavigate(`/capabilities/workflows/${step.workflowSlug}`)} className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm text-[#14D1A0]">查看相关工作流<ArrowRight size={14} /></button> : null}</div></li>)}</ol></section>
            <section><p className="text-xs text-[#14D1A0]">方案案例</p><div className="mt-4 rounded-2xl border border-white/8 bg-white/[.025] p-6"><h2 className="font-semibold text-white">{item.caseTitle}</h2><p className="mt-3 text-sm leading-7 text-slate-300">{item.caseSummary}</p><p className="mt-4 text-xs text-slate-500">来源：{item.caseSource}</p></div></section>
            {item.relatedObjects.length ? <section><p className="text-xs text-[#14D1A0]">相关内容</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{item.relatedObjects.map((related) => <button key={`${related.type}-${related.route}`} type="button" onClick={() => onNavigate(related.route)} className="flex min-h-12 items-center justify-between rounded-2xl border border-white/8 px-4 text-left text-sm text-slate-200"><span>{related.name}</span><ArrowRight size={14} /></button>)}</div></section> : null}
          </main>
          <aside className="border-t border-white/8 bg-black/15 p-7 md:p-10 xl:border-l xl:border-t-0">
            <p className="text-xs text-slate-500">方案涉及工具</p><div className="mt-4 space-y-3">{item.tools.map((tool) => <button key={tool.toolId} type="button" onClick={() => onNavigate(`/capabilities/tools/${tool.toolSlug}`)} className="block min-h-14 w-full rounded-2xl border border-white/8 p-4 text-left"><span className="font-medium text-white">{tool.toolName}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{tool.purpose}</span></button>)}</div>
            <div className="mt-8 border-t border-white/8 pt-6"><p className="text-xs text-[#F6C177]">开始前需要知道</p><ul className="mt-4 space-y-3 text-sm leading-7 text-slate-300">{item.prerequisites.map((value) => <li key={value}>• {value}</li>)}{item.limitations.map((value) => <li key={value}>• {value}</li>)}</ul></div>
            <dl className="mt-8 space-y-5 border-t border-white/8 pt-6 text-sm"><div><dt className="text-slate-500">来源</dt><dd className="mt-1 leading-6 text-slate-300">{item.sourceStatement}</dd></div><div><dt className="text-slate-500">许可</dt><dd className="mt-1 text-slate-300">{item.license}</dd></div><div><dt className="text-slate-500">咨询边界</dt><dd className="mt-1 leading-6 text-slate-300">{item.consultationBoundary}</dd></div><div><dt className="text-slate-500">本版更新</dt><dd className="mt-1 leading-6 text-slate-300">{item.changelog}</dd></div></dl>
          </aside>
        </div>
      </article>
    </div>
  );
}
