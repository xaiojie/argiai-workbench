import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Database,
  ExternalLink,
  FileKey2,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  dataResourceApi,
  detailCategoryLabel,
  summaryCategoryLabel,
  type DataDemand,
  type DataDemandDraft,
  type DetailCategory,
  type PublishedDataResource,
} from "../data/dataResourceApi";

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const detailOptions: DetailCategory[] = [
  "DATASET",
  "DATA_API_SERVICE",
  "INDUSTRY_DATA_ASSET",
  "EMBODIED_AI_DATA",
  "DATA_TOOL",
];

function PageStatus({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  if (loading)
    return (
      <p role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-400">
        <LoaderCircle size={16} className="animate-spin" />
        正在读取数据资源…
      </p>
    );
  if (!error) return null;
  return (
    <div role="alert" className="mt-8 rounded-2xl border border-red-300/20 bg-red-300/5 p-5 text-sm text-red-100">
      <p>{error}</p>
      <button type="button" onClick={onRetry} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-white">
        <RotateCcw size={14} />重新读取
      </button>
    </div>
  );
}

export function PublishedDataResourceListPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<PublishedDataResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailFilter, setDetailFilter] = useState<"全部" | DetailCategory>("全部");
  const [summaryFilter, setSummaryFilter] = useState("全部");

  async function load() {
    setLoading(true);
    try {
      setItems(await dataResourceApi.listPublished());
      setError("");
    } catch (cause) {
      setError(errorMessage(cause, "暂时无法读取数据资源"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const summaries = useMemo(
    () => ["全部", ...Array.from(new Set(items.map((item) => item.summaryCategory)))],
    [items],
  );
  const visible = items.filter(
    (item) =>
      (detailFilter === "全部" || item.detailCategory === detailFilter) &&
      (summaryFilter === "全部" || item.summaryCategory === summaryFilter),
  );

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <header className="grid gap-7 border-b border-white/8 pb-9 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
        <div>
          <p className="text-xs tracking-[.18em] text-[#14D1A0]">AI能力 · 数据资源</p>
          <h1 className="mt-4 text-4xl font-semibold text-white md:text-6xl">
            先看清来源、许可和访问条件
          </h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
            这里展示可公开阅读的数据资源说明。资源展示不等于下载、托管、授权或交易。
          </p>
        </div>
        <aside className="rounded-[26px] border border-[#14D1A0]/18 bg-[#14D1A0]/[.045] p-5">
          <Database className="text-[#14D1A0]" size={22} />
          <p className="mt-4 text-sm leading-7 text-slate-300">
            首页三类摘要用于发现，列表和详情只使用五类详细字典。
          </p>
          <button type="button" onClick={() => onNavigate("/capabilities/datasets/campus-needs")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/10 px-4 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
            查看数据需求墙<ArrowRight size={15} />
          </button>
        </aside>
      </header>

      <div className="mt-7 flex flex-wrap gap-2" aria-label="数据资源筛选">
        <button type="button" aria-pressed={detailFilter === "全部"} onClick={() => setDetailFilter("全部")} className="min-h-11 rounded-full border border-white/8 px-4 text-sm text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">全部类型</button>
        {detailOptions.map((option) => (
          <button key={option} type="button" aria-pressed={detailFilter === option} onClick={() => setDetailFilter(option)} className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0] ${detailFilter === option ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#9DF3D7]" : "border-white/8 text-slate-400"}`}>
            {detailCategoryLabel[option]}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="首页摘要映射筛选">
        {summaries.map((summary) => (
          <button key={summary} type="button" aria-pressed={summaryFilter === summary} onClick={() => setSummaryFilter(summary)} className={`min-h-10 rounded-full border px-4 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0] ${summaryFilter === summary ? "border-white/20 bg-white/10 text-white" : "border-white/8 text-slate-500"}`}>
            {summary === "全部" ? "全部摘要" : summaryCategoryLabel[summary as keyof typeof summaryCategoryLabel]}
          </button>
        ))}
      </div>

      <PageStatus loading={loading} error={error} onRetry={() => void load()} />
      {!loading && !error && visible.length === 0 ? (
        <section className="mt-10 rounded-[28px] border border-dashed border-white/10 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">当前没有符合条件的数据资源</h2>
          <button type="button" onClick={() => { setDetailFilter("全部"); setSummaryFilter("全部"); }} className="mt-4 min-h-11 rounded-xl border border-white/10 px-4 text-sm text-white">清除筛选</button>
        </section>
      ) : null}
      <section className="mt-9 grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="数据资源列表">
        {visible.map((item) => (
          <article key={item.id} className="flex min-h-[360px] flex-col rounded-[30px] border border-white/8 bg-[#06101A] p-6">
            <p className="text-xs text-[#14D1A0]">
              {detailCategoryLabel[item.detailCategory]} · {summaryCategoryLabel[item.summaryCategory]}
            </p>
            <h2 className="mt-4 text-2xl font-semibold text-white">{item.title}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{item.summary}</p>
            <dl className="mt-6 grid gap-3 text-xs">
              <div><dt className="text-slate-500">提供方</dt><dd className="mt-1 text-slate-200">{item.providerName}</dd></div>
              <div><dt className="text-slate-500">许可</dt><dd className="mt-1 line-clamp-2 text-slate-300">{item.license}</dd></div>
              <div><dt className="text-slate-500">访问条件</dt><dd className="mt-1 line-clamp-2 text-slate-400">{item.accessCondition}</dd></div>
            </dl>
            <button type="button" onClick={() => onNavigate(`/capabilities/datasets/${item.slug}`)} className="mt-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              查看资源详情<ArrowRight size={15} />
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

export function PublishedDataResourceDetailPage({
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
  const [item, setItem] = useState<PublishedDataResource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [purpose, setPurpose] = useState("课程或项目调研");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setItem(await dataResourceApi.detail(slug));
      setError("");
    } catch (cause) {
      setError(errorMessage(cause, "这个数据资源暂时无法查看"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0);
    void load();
  }, [slug]);

  async function requestAccess() {
    if (!isLoggedIn) return onLogin();
    if (!item) return;
    setBusy(true);
    try {
      const receipt = await dataResourceApi.requestAccess(item.id, item.versionNumber, purpose);
      setNotice(receipt.message);
    } catch (cause) {
      setNotice(errorMessage(cause, "暂时无法记录访问意向，请稍后重试"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status" className="py-20 text-center text-sm text-slate-400">正在打开数据资源…</p>;
  if (error || !item)
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <CircleAlert className="mx-auto text-red-200" />
        <h1 className="mt-4 text-3xl font-semibold text-white">这个数据资源暂时无法查看</h1>
        <p role="alert" className="mt-3 text-sm text-slate-500">{error}</p>
        <button type="button" onClick={() => onNavigate("/capabilities/datasets")} className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-white">返回数据资源</button>
      </div>
    );

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button type="button" onClick={() => onNavigate("/capabilities/datasets")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} />返回数据资源
      </button>
      <article className="mt-5 overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A]">
        <header className="grid gap-8 border-b border-white/8 p-7 md:p-12 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <p className="text-xs text-[#14D1A0]">
              {detailCategoryLabel[item.detailCategory]} · {summaryCategoryLabel[item.summaryCategory]} · 版本 {item.versionNumber}
            </p>
            <h1 className="mt-5 text-4xl font-semibold text-white md:text-6xl">{item.title}</h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{item.summary}</p>
          </div>
          <aside className="rounded-[26px] border border-white/8 bg-white/[.025] p-6">
            <ShieldCheck className="text-[#14D1A0]" size={22} />
            <p className="mt-4 text-sm leading-7 text-slate-300">
              平台只展示资源说明和来源入口，不下载、不托管、不授予使用权，也不形成交易。
            </p>
            <label className="mt-5 grid gap-2 text-xs text-slate-500" htmlFor="data-access-purpose">
              使用目的
              <input id="data-access-purpose" value={purpose} onChange={(event) => setPurpose(event.target.value)} className="min-h-11 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-sm text-white" />
            </label>
            <button disabled={busy} type="button" onClick={() => void requestAccess()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <FileKey2 size={16} />}
              {isLoggedIn ? "记录访问意向" : "登录后记录意向"}
            </button>
            {item.sourceUrl ? (
              <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-4 text-sm text-white">
                打开来源页面<ExternalLink size={15} />
              </a>
            ) : null}
            {notice ? <p role="status" className="mt-4 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-3 text-xs leading-6 text-slate-300">{notice}</p> : null}
          </aside>
        </header>
        <section className="grid gap-5 p-7 md:grid-cols-2 md:p-12">
          <InfoCard title="来源与许可" lines={[item.providerName, item.sourceName, item.license, item.licenseNote]} />
          <InfoCard title="访问条件" lines={[item.accessCondition, item.regionAndCrossBorder, item.sourceCheckedAt]} />
          <InfoCard title="格式与规模" lines={[item.dataType, item.scale, item.format, item.suitableTask]} />
          <InfoCard title="适合使用" lines={item.suitableFor} />
          <InfoCard title="限制与风险" lines={item.limitations} />
          <InfoCard title="来源材料" lines={item.sourceMaterials} />
        </section>
      </article>
    </div>
  );
}

function InfoCard({ title, lines }: { title: string; lines: string[] }) {
  return (
    <section className="rounded-[24px] border border-white/8 bg-white/[.025] p-5">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <ul className="mt-4 space-y-2 text-sm leading-7 text-slate-400">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

export function DataDemandWallPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<DataDemand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      setItems(await dataResourceApi.listOpenDemands());
      setError("");
    } catch (cause) {
      setError(errorMessage(cause, "暂时无法读取数据需求墙"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button type="button" onClick={() => onNavigate("/capabilities/datasets")} className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} />返回数据资源
      </button>
      <header className="grid gap-7 border-b border-white/8 pb-9 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <p className="text-xs tracking-[.18em] text-[#14D1A0]">AI能力 · 数据需求墙</p>
          <h1 className="mt-4 text-4xl font-semibold text-white md:text-6xl">把需求说清楚，再进入人工对接</h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
            需求开放和处理中只代表平台记录了需求状态，不代表已经交易、供数或完成授权。
          </p>
        </div>
        <button type="button" onClick={() => onNavigate("/capabilities/datasets/request")} className="self-end inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          提交数据需求<ArrowRight size={15} />
        </button>
      </header>
      <PageStatus loading={loading} error={error} onRetry={() => void load()} />
      {!loading && !error && items.length === 0 ? (
        <section className="mt-10 rounded-[28px] border border-dashed border-white/10 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">暂无开放中的数据需求</h2>
          <p className="mt-3 text-sm text-slate-500">需求通过运营审核后会显示在这里。</p>
        </section>
      ) : null}
      <section className="mt-9 grid gap-5 lg:grid-cols-2">
        {items.map((item) => (
          <article key={item.id} className="rounded-[28px] border border-white/8 bg-[#06101A] p-6">
            <p className="text-xs text-[#14D1A0]">{detailCategoryLabel[item.draft.detailCategory]} · {item.status === "IN_PROGRESS" ? "处理中" : "开放中"}</p>
            <h2 className="mt-4 text-2xl font-semibold text-white">{item.draft.title}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">{item.draft.specification}</p>
            <dl className="mt-6 grid gap-3 text-xs md:grid-cols-2">
              <div><dt className="text-slate-500">用途</dt><dd className="mt-1 text-slate-300">{item.draft.purpose}</dd></div>
              <div><dt className="text-slate-500">期限</dt><dd className="mt-1 text-slate-300">{item.draft.deadline}</dd></div>
              <div><dt className="text-slate-500">对接</dt><dd className="mt-1 text-slate-300">{item.draft.contactMethod}</dd></div>
              <div><dt className="text-slate-500">结果边界</dt><dd className="mt-1 text-slate-300">未供数、未交易</dd></div>
            </dl>
          </article>
        ))}
      </section>
    </div>
  );
}

export function DataDemandFormPage({
  isLoggedIn,
  onLogin,
  onNavigate,
}: {
  isLoggedIn: boolean;
  onLogin: () => void;
  onNavigate: (path: string) => void;
}) {
  const [draft, setDraft] = useState<DataDemandDraft>({
    title: "",
    purpose: "",
    detailCategory: "EMBODIED_AI_DATA",
    specification: "",
    deadline: "",
    complianceStatement: "",
    contact: "",
    contactMethod: "先由平台核对后联系",
  });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function update<K extends keyof DataDemandDraft>(key: K, value: DataDemandDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!isLoggedIn) return onLogin();
    setBusy(true);
    try {
      const saved = await dataResourceApi.saveDemand(draft);
      const submitted = await dataResourceApi.submitDemand(saved.id, saved.recordVersion);
      setNotice(`需求已提交审核，当前状态：${submitted.status}。这不代表交易或供数已经发生。`);
    } catch (cause) {
      setNotice(errorMessage(cause, "暂时无法提交数据需求"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-skip-product-interaction className="mx-auto max-w-4xl pb-24">
      <button type="button" onClick={() => onNavigate("/capabilities/datasets/campus-needs")} className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]">
        <ArrowLeft size={15} />返回数据需求墙
      </button>
      <form onSubmit={(event) => void submit(event)} className="rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <p className="text-xs tracking-[.18em] text-[#14D1A0]">提交数据需求</p>
        <h1 className="mt-4 text-4xl font-semibold text-white md:text-5xl">只提交需求，不形成交易</h1>
        <p className="mt-5 text-sm leading-7 text-slate-400">运营审核通过后才会开放到需求墙；处理过程仍不代表平台已经提供数据。</p>
        <div className="mt-8 grid gap-5">
          <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-title">需求标题<input id="data-demand-title" required value={draft.title} onChange={(event) => update("title", event.target.value)} className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-white" /></label>
          <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-purpose">用途<input id="data-demand-purpose" required value={draft.purpose} onChange={(event) => update("purpose", event.target.value)} className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-white" /></label>
          <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-category">资源类型<select id="data-demand-category" value={draft.detailCategory} onChange={(event) => update("detailCategory", event.target.value as DetailCategory)} className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-white">{detailOptions.map((item) => <option key={item} value={item}>{detailCategoryLabel[item]}</option>)}</select></label>
          <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-spec">数据规格<textarea id="data-demand-spec" required value={draft.specification} onChange={(event) => update("specification", event.target.value)} className="min-h-28 rounded-2xl border border-white/10 bg-[#07131F] p-4 text-white" /></label>
          <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-compliance">合规与许可声明<textarea id="data-demand-compliance" required value={draft.complianceStatement} onChange={(event) => update("complianceStatement", event.target.value)} className="min-h-28 rounded-2xl border border-white/10 bg-[#07131F] p-4 text-white" /></label>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-deadline">期望时间<input id="data-demand-deadline" required value={draft.deadline} onChange={(event) => update("deadline", event.target.value)} className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-white" /></label>
            <label className="grid gap-2 text-sm text-slate-300" htmlFor="data-demand-contact">联系信息<input id="data-demand-contact" required value={draft.contact} onChange={(event) => update("contact", event.target.value)} className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-white" /></label>
          </div>
        </div>
        <button disabled={busy} type="submit" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
          {isLoggedIn ? "提交审核" : "登录后提交"}
        </button>
        {notice ? <p role="status" className="mt-6 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm text-slate-300">{notice}</p> : null}
      </form>
    </div>
  );
}
