import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import {
  learningRecordApi,
  learningRecordLabels,
  type LearningRecordProjection,
  type LearningRecordPurpose,
  type LearningRecordPurposeGrant,
  type LearningRecordUseReceipt,
  type LearningRecordVisibility,
} from "../data/learningRecordApi";

const PURPOSE_OPTIONS: Array<{
  purpose: LearningRecordPurpose;
  title: string;
  body: string;
  context: string;
  actionLabel: string;
}> = [
  {
    purpose: "PUBLIC_DISPLAY",
    title: "公开展示",
    body: "让别人看到你主动公开的这一条记录。",
    context: "个人主页公开展示",
    actionLabel: "允许公开这一条",
  },
  {
    purpose: "OPPORTUNITY_APPLICATION",
    title: "用于机会申请",
    body: "申请机会时再选择具体记录，本页只管理授权。",
    context: "机会申请可选学习记录",
    actionLabel: "允许申请时选择",
  },
  {
    purpose: "RECOMMENDATION",
    title: "用于推荐",
    body: "用于后续推荐时，只读取你授权的记录引用。",
    context: "站内学习与机会推荐",
    actionLabel: "允许用于推荐",
  },
  {
    purpose: "ARGI_ASSISTANT_READ",
    title: "允许 Argi 本次读取",
    body: "Argi 只在你明确交给它处理时读取本次授权。",
    context: "Argi 助理本次读取",
    actionLabel: "允许 Argi 读取",
  },
];

const VISIBILITY_OPTIONS: Array<{
  value: LearningRecordVisibility;
  label: string;
  helper: string;
}> = [
  { value: "PRIVATE", label: "仅自己可见", helper: "默认状态" },
  { value: "PUBLIC", label: "公开展示", helper: "只公开这一条记录" },
  { value: "HIDDEN", label: "不展示", helper: "保留但不展示" },
];

function Eyebrow({ children }: { children: string }) {
  return <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#14D1A0]">{children}</p>;
}

function formatTime(value: string) {
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return value;
  }
}

function activeGrant(record: LearningRecordProjection, grants: LearningRecordPurposeGrant[], purpose: LearningRecordPurpose) {
  return grants.find((grant) => grant.recordId === record.id && grant.purpose === purpose && grant.status === "ACTIVE");
}

function RecordCard({
  record,
  grants,
  busyId,
  onVisibility,
  onGrant,
  onRevoke,
  onUse,
}: {
  record: LearningRecordProjection;
  grants: LearningRecordPurposeGrant[];
  busyId: string | null;
  onVisibility: (record: LearningRecordProjection, visibility: LearningRecordVisibility) => void;
  onGrant: (record: LearningRecordProjection, purpose: LearningRecordPurpose, context: string) => void;
  onRevoke: (grant: LearningRecordPurposeGrant) => void;
  onUse: (grant: LearningRecordPurposeGrant) => void;
}) {
  const unavailable = record.sourceStatus !== "AVAILABLE";
  return (
    <article className="overflow-hidden rounded-[30px] border border-white/[0.08] bg-[#0C1422]">
      <div className="border-b border-white/[0.07] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 py-1 text-[10px] text-[#8FE8D1]">
                {learningRecordLabels.sourceDomain[record.sourceDomain]}
              </span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-[10px] text-slate-400">
                {record.eventType}
              </span>
              <span className={`rounded-full border px-3 py-1 text-[10px] ${unavailable ? "border-[#F6C177]/25 bg-[#F6C177]/10 text-[#F6C177]" : "border-white/10 text-slate-400"}`}>
                {learningRecordLabels.sourceStatus[record.sourceStatus]}
              </span>
            </div>
            <h2 className="mt-4 text-xl font-display font-bold text-white">{record.title}</h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">{record.summary}</p>
            <p className="mt-3 text-xs leading-6 text-slate-600">
              来源：{record.sourceObjectType} · 版本 {record.sourceObjectVersion} · {learningRecordLabels.verifiableStatus[record.verifiableStatus]} · 记录于 {formatTime(record.recordedAt)}
            </p>
          </div>
          <a
            data-skip-product-interaction
            href={record.route}
            className="inline-flex min-h-10 w-fit shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs text-slate-300 hover:border-[#14D1A0]/30 hover:text-[#14D1A0]"
          >
            回到来源 <ArrowRight size={12} />
          </a>
        </div>
      </div>

      <section className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-3xl border border-white/[0.07] bg-white/[0.025] p-4">
          <div className="flex items-center gap-2">
            <Eye size={16} className="text-[#14D1A0]" />
            <h3 className="text-sm font-semibold text-slate-100">可见范围</h3>
          </div>
          <div className="mt-4 grid gap-2">
            {VISIBILITY_OPTIONS.map((option) => (
              <button
                data-skip-product-interaction
                type="button"
                key={option.value}
                disabled={busyId === `${record.id}-visibility` || unavailable}
                onClick={() => onVisibility(record, option.value)}
                className={`min-h-12 rounded-2xl border px-4 text-left text-xs transition-colors disabled:opacity-50 ${
                  record.visibility === option.value
                    ? "border-[#14D1A0]/35 bg-[#14D1A0]/10 text-[#8FE8D1]"
                    : "border-white/8 bg-[#07131E] text-slate-400 hover:border-white/15"
                }`}
              >
                <span className="block font-semibold">{option.label}</span>
                <span className="mt-1 block text-[10px] opacity-70">{option.helper}</span>
              </button>
            ))}
          </div>
          {unavailable && (
            <p className="mt-3 flex items-start gap-2 text-xs leading-6 text-[#F6C177]">
              <TriangleAlert className="mt-1 shrink-0" size={14} />
              这条记录的来源已变化，请先回到来源确认后再使用。
            </p>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {PURPOSE_OPTIONS.map((option) => {
            const grant = activeGrant(record, grants, option.purpose);
            const busy = busyId === `${record.id}-${option.purpose}` || busyId === grant?.id;
            return (
              <div key={option.purpose} className="rounded-3xl border border-white/[0.07] bg-[#07131E] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{option.title}</h3>
                    <p className="mt-1 text-xs leading-6 text-slate-500">{option.body}</p>
                  </div>
                  {grant ? <CheckCircle2 className="shrink-0 text-[#14D1A0]" size={17} /> : <LockKeyhole className="shrink-0 text-slate-600" size={17} />}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {grant ? (
                    <>
                      <button
                        data-skip-product-interaction
                        type="button"
                        disabled={busy}
                        onClick={() => onRevoke(grant)}
                        className="min-h-10 rounded-xl border border-[#F6C177]/25 px-3 text-xs font-semibold text-[#F6C177] disabled:opacity-60"
                      >
                        撤回这项允许
                      </button>
                      {option.purpose === "OPPORTUNITY_APPLICATION" && (
                        <button
                          data-skip-product-interaction
                          type="button"
                          disabled={busy}
                          onClick={() => onUse(grant)}
                          className="min-h-10 rounded-xl border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 text-xs font-semibold text-[#8FE8D1] disabled:opacity-60"
                        >
                          准备这次申请记录
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      data-skip-product-interaction
                      type="button"
                      disabled={busy || unavailable}
                      onClick={() => onGrant(record, option.purpose, option.context)}
                      className="min-h-10 rounded-xl border border-[#14D1A0]/25 bg-[#14D1A0]/10 px-3 text-xs font-semibold text-[#8FE8D1] disabled:opacity-60"
                    >
                      {option.actionLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </article>
  );
}

export default function LearningRecordAuthorizationPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [records, setRecords] = useState<LearningRecordProjection[]>([]);
  const [grants, setGrants] = useState<LearningRecordPurposeGrant[]>([]);
  const [exceptions, setExceptions] = useState<LearningRecordProjection[]>([]);
  const [receipt, setReceipt] = useState<LearningRecordUseReceipt | null>(null);
  const [notice, setNotice] = useState("正在读取学习记录…");
  const [busyId, setBusyId] = useState<string | null>(null);

  const availableRecords = useMemo(() => records.filter((record) => record.sourceStatus === "AVAILABLE"), [records]);

  const refresh = async () => {
    const [recordValues, grantValues, exceptionValues] = await Promise.all([
      learningRecordApi.listRecords(),
      learningRecordApi.listGrants(),
      learningRecordApi.exceptions(),
    ]);
    setRecords(recordValues);
    setGrants(grantValues);
    setExceptions(exceptionValues);
    setNotice("学习记录默认只对你可见。每个用途都需要单独允许，撤回后不会再用于新的申请或展示。");
  };

  useEffect(() => {
    let active = true;
    refresh().catch((reason) => {
      if (active) setNotice(reason instanceof Error ? reason.message : "读取失败");
    });
    return () => {
      active = false;
    };
  }, []);

  const run = async (busy: string, task: () => Promise<unknown>, message: string) => {
    setBusyId(busy);
    try {
      await task();
      await refresh();
      setNotice(message);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "操作失败");
    } finally {
      setBusyId(null);
    }
  };

  const updateVisibility = (record: LearningRecordProjection, visibility: LearningRecordVisibility) => {
    if (record.visibility === visibility) return;
    void run(
      `${record.id}-visibility`,
      () => learningRecordApi.updateVisibility(record.id, record.sourceObjectVersion, visibility),
      `已把“${record.title}”设置为${learningRecordLabels.visibility[visibility]}。`,
    );
  };

  const grant = (record: LearningRecordProjection, purpose: LearningRecordPurpose, context: string) => {
    void run(
      `${record.id}-${purpose}`,
      () =>
        learningRecordApi.grant({
          recordId: record.id,
          purpose,
          receiverContext: context,
          expectedSourceObjectVersion: record.sourceObjectVersion,
        }),
      `已允许“${record.title}”用于${learningRecordLabels.purpose[purpose]}。`,
    );
  };

  const revoke = (active: LearningRecordPurposeGrant) => {
    void run(
      active.id,
      () => learningRecordApi.revoke(active, "用户在学习记录授权页撤回"),
      "已撤回。之后不会再把这条记录用于新的申请或展示。",
    );
  };

  const createReceipt = (grantValue: LearningRecordPurposeGrant) => {
    void run(
      `${grantValue.id}-use`,
      async () => {
        const next = await learningRecordApi.createUseReceipt({
          purpose: "OPPORTUNITY_APPLICATION",
          receiverContext: "机会申请预览",
          grantIds: [grantValue.id],
        });
        setReceipt(next);
      },
      "已准备好这次申请要用的学习记录；未选择的学习记录不会附带。",
    );
  };

  return (
    <div className="mx-auto max-w-7xl pb-20">
      <button
        type="button"
        onClick={() => onNavigate("/profile/learning")}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回我的学习
      </button>

      <header className="mt-6 overflow-hidden rounded-[32px] border border-[#14D1A0]/20 bg-[#0C1A1D] p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <Eyebrow>我的学习记录</Eyebrow>
            <h1 className="mt-3 text-3xl font-display font-bold tracking-tight text-white md:text-5xl">
              学习记录先归你自己，再由你决定怎么用。
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              这里整理课程、训练营、活动、作品或作业留下的记录。个人中心不会复制课程、活动或作品的正文内容，也不会替你改动原来的记录。
            </p>
          </div>
          <div className="grid gap-2 text-xs text-slate-400 sm:min-w-64">
            <div className="rounded-2xl border border-white/8 bg-black/15 p-3">可授权记录：{availableRecords.length}</div>
            <div className="rounded-2xl border border-white/8 bg-black/15 p-3">当前有效授权：{grants.filter((item) => item.status === "ACTIVE").length}</div>
            <div className="rounded-2xl border border-white/8 bg-black/15 p-3">需要确认：{exceptions.length}</div>
          </div>
        </div>
      </header>

      <div role="status" className="mt-6 rounded-2xl border border-white/[0.08] bg-[#0C1422] px-4 py-3 text-sm leading-7 text-slate-400">
        {notice}
      </div>

      {receipt && (
        <section className="mt-6 rounded-[28px] border border-[#14D1A0]/20 bg-[#14D1A0]/5 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-1 text-[#14D1A0]" size={20} />
            <div>
              <h2 className="text-lg font-semibold text-white">这次申请的学习记录已准备好</h2>
              <p className="mt-2 text-sm leading-7 text-slate-400">
                将用于{learningRecordLabels.purpose[receipt.purpose]}；已选择 {receipt.recordRefs.length} 条；不会附带其他学习记录。
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="mt-8 space-y-5">
        {records.length ? (
          records.map((record) => (
            <RecordCard
              key={record.id}
              record={record}
              grants={grants}
              busyId={busyId}
              onVisibility={updateVisibility}
              onGrant={grant}
              onRevoke={revoke}
              onUse={createReceipt}
            />
          ))
        ) : (
          <div className="rounded-[28px] border border-dashed border-white/10 bg-black/10 p-10 text-center">
            <BookOpenCheck className="mx-auto text-slate-600" size={36} />
            <h2 className="mt-5 text-xl font-semibold text-white">还没有学习记录</h2>
            <p className="mt-3 text-sm text-slate-500">从课程、训练营、社区活动或作品练习开始，记录会回到这里。</p>
          </div>
        )}
      </section>

      {exceptions.length > 0 && (
        <section className="mt-8 rounded-[28px] border border-[#F6C177]/20 bg-[#F6C177]/5 p-5">
          <div className="flex items-center gap-2">
            <TriangleAlert size={18} className="text-[#F6C177]" />
            <h2 className="text-base font-semibold text-white">需要回到来源确认的记录</h2>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {exceptions.map((item) => (
              <a
                data-skip-product-interaction
                key={item.id}
                href={item.route}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#07131E] p-4 text-sm text-slate-300"
              >
                <span className="min-w-0">
                  <span className="block truncate text-slate-100">{item.title}</span>
                  <span className="mt-1 block text-xs text-[#F6C177]">{learningRecordLabels.sourceStatus[item.sourceStatus]}</span>
                </span>
                <RotateCcw size={15} className="shrink-0 text-[#F6C177]" />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
