import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import {
  opportunityApi,
  type HandlingOutcome,
  type MaterialConsent,
  type MaterialType,
  type OpportunityApplication,
  type OpportunityDraft,
  type OpportunityRecord,
  type OpportunityType,
  type PublishedOpportunity,
  type PublisherKind,
} from "../data/opportunityApi";
import {
  resumeMaterialApi,
  type ApplicationMaterialSnapshot,
  type ResumeProfile,
} from "../data/resumeMaterialApi";
import {
  learningRecordApi,
  learningRecordLabels,
  type LearningRecordProjection,
  type LearningRecordUseReceipt,
} from "../data/learningRecordApi";

const typeLabel: Record<OpportunityType, string> = {
  RECRUITMENT: "招聘",
  INTERNSHIP: "实习",
  TEAM_UP: "组队",
  PROJECT: "项目",
  COLLABORATION: "合作",
};
const workModeLabel = {
  ONSITE: "线下",
  REMOTE: "远程",
  HYBRID: "灵活安排",
} as const;
const materialLabel: Record<MaterialType, string> = {
  RESUME: "简历",
  PORTFOLIO: "作品",
  LEARNING_RECORD: "学习记录",
  PUBLIC_PROFILE: "公开资料",
};
const applicationStatusLabel = {
  DRAFT: "草稿",
  SUBMITTED: "等待发布方处理",
  HANDLED: "发布方已处理",
  WITHDRAWN: "已撤回",
} as const;
const opportunityStatusLabel = {
  DRAFT: "草稿",
  SUBMITTED: "等待审核",
  CHANGES_REQUESTED: "需要补充",
  APPROVED: "审核通过，待开放",
  REJECTED: "未通过",
  OPEN: "开放中",
  PAUSED: "已暂停",
  CLOSED: "已关闭",
} as const;

export function OpportunityListPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<PublishedOpportunity[]>([]);
  const [filter, setFilter] = useState<"ALL" | OpportunityType>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    opportunityApi
      .listPublished()
      .then((value) => active && setItems(value))
      .catch(() => active && setError("暂时无法读取机会，请稍后再试。"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);
  const visible = items.filter(
    (item) => filter === "ALL" || item.type === filter,
  );
  return (
    <div className="mx-auto max-w-7xl pb-16">
      <header className="border-b border-white/8 pb-8 md:flex md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#F6C177]">Argi AI 社区</p>
          <h1 className="mt-3 text-4xl font-semibold text-white md:text-6xl">
            机会与 Argi 点将台
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400">
            发现招聘、实习、组队、项目与合作机会，先看清主体和要求，再决定是否申请。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/community/opportunities/publish")}
          className="mt-6 min-h-12 rounded-2xl bg-[#F6C177] px-5 text-sm font-semibold text-[#1A1004] md:mt-0"
        >
          发布机会
        </button>
      </header>
      <div className="mt-7 flex flex-wrap gap-2" aria-label="机会类型筛选">
        {(
          [
            ["ALL", "全部"],
            ["RECRUITMENT", "招聘"],
            ["INTERNSHIP", "实习"],
            ["TEAM_UP", "组队"],
            ["PROJECT", "项目"],
            ["COLLABORATION", "合作"],
          ] as const
        ).map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-11 rounded-full px-4 text-sm ${filter === value ? "bg-white text-slate-950" : "border border-white/10 text-slate-300"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {loading && (
        <p
          role="status"
          className="mt-10 flex items-center gap-2 text-sm text-slate-400"
        >
          <LoaderCircle className="animate-spin" size={16} />
          正在读取机会…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-10 rounded-2xl border border-red-400/20 bg-red-400/5 p-5 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {!loading && !error && visible.length === 0 && (
        <section className="mt-10 rounded-[28px] border border-dashed border-white/10 px-6 py-16 text-center">
          <BriefcaseBusiness className="mx-auto text-slate-600" size={34} />
          <h2 className="mt-5 text-xl font-semibold text-white">
            开放中的机会会出现在这里
          </h2>
          <p className="mt-3 text-sm text-slate-500">
            草稿、审核中、暂停或关闭的机会不会公开。
          </p>
        </section>
      )}
      <section
        aria-label="开放机会"
        className="mt-9 grid gap-5 md:grid-cols-2 xl:grid-cols-3"
      >
        {visible.map((item) => (
          <article
            key={item.id}
            className="rounded-[26px] border border-white/8 bg-[#07131E] p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-[#F6C177]/12 px-3 py-1 text-xs text-[#F6C177]">
                {typeLabel[item.type]}
              </span>
              <span className="text-xs text-slate-500">
                截止 {item.deadline}
              </span>
            </div>
            <h2 className="mt-5 text-2xl font-semibold text-white">
              {item.title}
            </h2>
            <p className="mt-3 text-sm text-slate-400">{item.publisherName}</p>
            <p className="mt-4 min-h-14 text-sm leading-7 text-slate-400">
              {item.responsibilities}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {item.skillTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/8 px-2.5 py-1 text-xs text-slate-500"
                >
                  {tag}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(`/community/opportunities/published/${item.slug}`)
              }
              className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#F6C177]"
            >
              查看机会 <ArrowRight size={15} />
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

export function PublishedOpportunityDetailPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (path: string) => void;
}) {
  const [item, setItem] = useState<PublishedOpportunity | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    opportunityApi
      .getPublished(slug)
      .then((value) => active && setItem(value))
      .catch((reason: Error) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [slug]);
  if (error)
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <h1 className="text-3xl font-semibold text-white">
          这个机会暂时无法查看
        </h1>
        <p role="alert" className="mt-3 text-sm text-slate-500">
          {error}
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/community/opportunities")}
          className="mt-7 min-h-12 rounded-2xl border border-white/10 px-6 text-white"
        >
          返回机会列表
        </button>
      </div>
    );
  if (!item)
    return (
      <p role="status" className="py-20 text-center text-sm text-slate-400">
        正在打开机会…
      </p>
    );
  const conversationBindingId = slug === "ai-product-intern" ? "bind-opportunity-ai-product" : "";
  return (
    <div className="mx-auto max-w-7xl pb-16">
      <button
        type="button"
        onClick={() => onNavigate("/community/opportunities")}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回机会列表
      </button>
      <article className="overflow-hidden rounded-[30px] border border-white/8 bg-[#06101A]">
        <header className="relative border-b border-white/8 px-6 py-12 md:px-12 md:py-16">
          <div className="absolute inset-0 bg-gradient-to-br from-[#F6C177]/14 via-transparent to-[#2B59C3]/8" />
          <div className="relative">
            <span className="rounded-full bg-[#F6C177]/14 px-3 py-1.5 text-xs text-[#F6C177]">
              {typeLabel[item.type]} · 开放中
            </span>
            <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-tight text-white md:text-6xl">
              {item.title}
            </h1>
            <div className="mt-7 flex flex-wrap gap-5 text-sm text-slate-400">
              <span className="inline-flex items-center gap-2">
                <Building2 size={16} className="text-[#F6C177]" />
                {item.publisherName}
              </span>
              <span className="inline-flex items-center gap-2">
                <MapPin size={16} className="text-[#F6C177]" />
                {item.location} · {workModeLabel[item.workMode]}
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock3 size={16} className="text-[#F6C177]" />
                {item.duration} · 截止 {item.deadline}
              </span>
            </div>
          </div>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1fr)_350px]">
          <div className="px-6 md:px-12">
            <section className="border-b border-white/8 py-10">
              <p className="text-xs text-[#F6C177]">你会参与什么</p>
              <h2 className="mt-3 text-3xl font-semibold text-white">
                职责或合作内容
              </h2>
              <p className="mt-5 text-sm leading-8 text-slate-300">
                {item.responsibilities}
              </p>
            </section>
            <section className="border-b border-white/8 py-10">
              <h2 className="text-3xl font-semibold text-white">我们在寻找</h2>
              <p className="mt-5 text-sm leading-8 text-slate-300">
                {item.requirements}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {item.skillTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </section>
            <section className="py-10">
              <h2 className="text-3xl font-semibold text-white">申请资料</h2>
              <p className="mt-4 text-sm leading-7 text-slate-400">
                申请时由你逐项选择本次要提供的资料；未选择的资料不会发送给发布方。
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {item.requestedMaterials.map((type) => (
                  <span
                    key={type}
                    className="rounded-full bg-white/5 px-3 py-2 text-xs text-slate-300"
                  >
                    {materialLabel[type]}
                  </span>
                ))}
              </div>
            </section>
          </div>
          <aside className="border-t border-white/8 bg-black/15 p-6 md:p-8 xl:border-l xl:border-t-0">
            <div className="space-y-8 xl:sticky xl:top-24">
              <section>
                <p className="text-xs text-slate-500">机会信息</p>
                <dl className="mt-4 space-y-4 text-sm">
                  <div>
                    <dt className="text-slate-500">领域</dt>
                    <dd className="mt-1 text-white">{item.domain}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">回馈</dt>
                    <dd className="mt-1 text-white">
                      {item.compensation || "以发布方说明为准"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">来源</dt>
                    <dd className="mt-1 text-white">{item.sourceStatement}</dd>
                  </div>
                </dl>
              </section>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    `/community/opportunities/published/${item.slug}/apply`,
                  )
                }
                className="min-h-12 w-full rounded-2xl bg-[#F6C177] px-5 text-sm font-semibold text-[#1A1004]"
              >
                准备申请
              </button>
              {conversationBindingId && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/community/messages/${conversationBindingId}`)}
                  className="min-h-11 w-full rounded-2xl border border-white/10 px-5 text-sm text-slate-200 hover:border-[#F6C177]/35"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle size={15} />
                    进入机会沟通
                  </span>
                </button>
              )}
              <p className="text-xs leading-6 text-slate-500">
                提交只代表平台收到本次申请，不代表录用、入选或合作已经成立。
              </p>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}

const demoMaterials: {
  type: MaterialType;
  label: string;
  reference: string;
}[] = [
  {
    type: "PORTFOLIO",
    label: "个人作品集",
    reference: "portfolio-preview-001",
  },
  {
    type: "LEARNING_RECORD",
    label: "我选择的学习记录",
    reference: "learning-preview-001",
  },
  {
    type: "PUBLIC_PROFILE",
    label: "公开个人资料",
    reference: "profile-preview-001",
  },
];

export function OpportunityApplyPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (path: string) => void;
}) {
  const [item, setItem] = useState<PublishedOpportunity | null>(null);
  const [resumes, setResumes] = useState<ResumeProfile[]>([]);
  const [learningRecords, setLearningRecords] = useState<LearningRecordProjection[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [selectedLearningRecordId, setSelectedLearningRecordId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [application, setApplication] = useState<OpportunityApplication | null>(
    null,
  );
  const [snapshot, setSnapshot] = useState<ApplicationMaterialSnapshot | null>(null);
  const [learningReceipt, setLearningReceipt] = useState<LearningRecordUseReceipt | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    opportunityApi
      .getPublished(slug)
      .then(setItem)
      .catch((reason: Error) => setNotice(reason.message));
  }, [slug]);
  useEffect(() => {
    resumeMaterialApi
      .listResumes()
      .then((values) => {
        const effective = values.filter((entry) => entry.status === "EFFECTIVE");
        setResumes(effective);
        const defaultResume = effective.find((entry) => entry.defaultProfile) ?? effective[0];
        if (defaultResume) setSelectedResumeId(defaultResume.id);
      })
      .catch(() => setResumes([]));
  }, []);
  useEffect(() => {
    learningRecordApi
      .listRecords()
      .then((values) => {
        const availableValues = values.filter((entry) => entry.sourceStatus === "AVAILABLE");
        setLearningRecords(availableValues);
        if (availableValues[0]) setSelectedLearningRecordId(availableValues[0].id);
      })
      .catch(() => setLearningRecords([]));
  }, []);
  const available = useMemo(
    () =>
      item
        ? demoMaterials.filter((entry) =>
            item.requestedMaterials.includes(entry.type) && entry.type !== "LEARNING_RECORD",
          )
        : [],
    [item],
  );
  const save = async () => {
    const selectedResume = resumes.find((entry) => entry.id === selectedResumeId);
    const selectedLearningRecord = learningRecords.find((entry) => entry.id === selectedLearningRecordId);
    const needsResume = item?.requestedMaterials.includes("RESUME") ?? false;
    const needsLearningRecord = item?.requestedMaterials.includes("LEARNING_RECORD") ?? false;
    if (!item)
      return;
    if (needsResume && !selectedResume)
      return setNotice("请先选择一份有效简历，或到个人中心维护简历材料。");
    if (!needsResume && !selected.length)
      return setNotice("请至少选择一项本次要提供的资料。");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const resumeSnapshot = selectedResume
        ? await resumeMaterialApi.createSnapshot({
            opportunityId: item.id,
            opportunityVersion: 1,
            opportunityTitle: item.title,
            opportunityAvailability: item.status === "OPEN" ? "OPEN" : "CLOSED",
            receiverId: item.slug,
            receiverName: item.publisherName,
            purpose: `用于“${item.title}”本次申请`,
            selectedResumeMaterials: [
              {
                resumeId: selectedResume.id,
                resumeVersion: selectedResume.version,
                attachmentRef: selectedResume.attachment.opaqueRef,
              },
            ],
          })
        : null;
      const consents: MaterialConsent[] = available
        .filter((entry) => selected.includes(entry.reference))
        .map((entry) => ({
          type: entry.type,
          opaqueReference: entry.reference,
          receiverSnapshot: item.publisherName,
          purpose: `用于“${item.title}”本次申请`,
          consentedAt: now,
        }));
      const learningRecordReceipt = needsLearningRecord && selectedLearningRecord
        ? await (async () => {
            const grant = await learningRecordApi.grant({
              recordId: selectedLearningRecord.id,
              purpose: "OPPORTUNITY_APPLICATION",
              receiverContext: `用于“${item.title}”本次申请`,
              expectedSourceObjectVersion: selectedLearningRecord.sourceObjectVersion,
            });
            return learningRecordApi.createUseReceipt({
              purpose: "OPPORTUNITY_APPLICATION",
              receiverContext: `用于“${item.title}”本次申请`,
              grantIds: [grant.id],
            });
          })()
        : null;
      if (learningRecordReceipt) {
        consents.push({
          type: "LEARNING_RECORD",
          opaqueReference: learningRecordReceipt.id,
          receiverSnapshot: item.publisherName,
          purpose: `用于“${item.title}”这次申请的学习记录`,
          consentedAt: learningRecordReceipt.createdAt,
        });
        setLearningReceipt(learningRecordReceipt);
      }
      if (resumeSnapshot) {
        consents.unshift({
          type: "RESUME",
          opaqueReference: resumeSnapshot.id,
          receiverSnapshot: item.publisherName,
          purpose: `用于“${item.title}”本次申请的材料快照`,
          consentedAt: resumeSnapshot.createdAt,
        });
        setSnapshot(resumeSnapshot);
      }
      const saved = await opportunityApi.createApplication(
        item.id,
        note,
        consents,
      );
      setApplication(saved);
      setNotice("申请草稿已保存，请核对接收方、用途和本次材料快照后再提交。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    if (!application) return;
    setBusy(true);
    try {
      const next = await opportunityApi.submitApplication(
        application.id,
        application.version,
      );
      setApplication(next);
      setNotice("申请已提交，可在申请记录中查看处理状态。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "提交失败");
    } finally {
      setBusy(false);
    }
  };
  if (!item)
    return (
      <div className="mx-auto max-w-3xl py-20 text-center">
        <p role="status" className="text-sm text-slate-400">
          {notice || "正在准备申请…"}
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/community/opportunities")}
          className="mt-6 min-h-11 text-[#F6C177]"
        >
          返回机会列表
        </button>
      </div>
    );
  return (
    <div className="mx-auto max-w-5xl pb-16">
      <button
        type="button"
        onClick={() => onNavigate(`/community/opportunities/published/${slug}`)}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回机会详情
      </button>
      <header className="mt-6 border-b border-white/8 pb-8">
        <p className="text-xs text-[#F6C177]">申请预览</p>
        <h1 className="mt-3 text-4xl font-semibold text-white">{item.title}</h1>
        <p className="mt-4 text-sm leading-7 text-slate-400">
          接收方：{item.publisherName}。你只会提交下面逐项选择的资料。
        </p>
      </header>
      <section className="mt-8 rounded-[26px] border border-white/8 bg-[#07131E] p-6">
        <h2 className="text-xl font-semibold text-white">选择本次资料</h2>
        {item.requestedMaterials.includes("RESUME") && (
          <div className="mt-5 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/5 p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold text-white">本次简历材料</p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  只会把你选择的这份简历生成申请快照，其他简历保持私有。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("/profile/resumes")}
                className="min-h-10 rounded-xl border border-[#14D1A0]/25 px-3 text-xs text-[#14D1A0]"
              >
                管理简历
              </button>
            </div>
            <div className="mt-4 grid gap-3">
              {resumes.length ? resumes.map((resume) => (
                <label
                  key={resume.id}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-white/8 px-4 text-sm text-slate-300"
                >
                  <input
                    type="radio"
                    name="resume"
                    checked={selectedResumeId === resume.id}
                    disabled={!!application}
                    onChange={() => setSelectedResumeId(resume.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-100">{resume.title}{resume.defaultProfile ? " · 默认" : ""}</span>
                    <span className="mt-1 block truncate text-xs text-slate-600">{resume.attachment.fileName} · v{resume.version}</span>
                  </span>
                </label>
              )) : (
                <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-4 text-xs leading-6 text-slate-600">
                  还没有有效简历。请先到个人中心新增并设为有效。
                </div>
              )}
            </div>
          </div>
        )}
        {item.requestedMaterials.includes("LEARNING_RECORD") && (
          <div className="mt-5 rounded-2xl border border-[#7DB4FF]/18 bg-[#7DB4FF]/5 p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold text-white">本次学习记录</p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  学习记录不会默认附带。你只选择这次申请要提供的一条记录，平台只记录本次选择，不带入其他学习内容。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("/profile/learning-records")}
                className="min-h-10 rounded-xl border border-[#7DB4FF]/25 px-3 text-xs text-[#A5CCFF]"
              >
                管理学习记录
              </button>
            </div>
            <div className="mt-4 grid gap-3">
              {learningRecords.length ? learningRecords.map((record) => (
                <label
                  key={record.id}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-white/8 px-4 text-sm text-slate-300"
                >
                  <input
                    type="radio"
                    name="learning-record"
                    checked={selectedLearningRecordId === record.id}
                    disabled={!!application}
                    onChange={() => setSelectedLearningRecordId(record.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-100">{record.title}</span>
                    <span className="mt-1 block truncate text-xs text-slate-600">
                      {learningRecordLabels.sourceDomain[record.sourceDomain]} · {record.sourceObjectType} v{record.sourceObjectVersion} · {learningRecordLabels.verifiableStatus[record.verifiableStatus]}
                    </span>
                  </span>
                </label>
              )) : (
                <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-4 text-xs leading-6 text-slate-600">
                  还没有可用于申请的学习记录。你可以先提交申请，或到个人中心确认记录来源。
                </div>
              )}
            </div>
          </div>
        )}
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {available.map((entry) => (
            <label
              key={entry.reference}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-white/8 px-4 text-sm text-slate-300"
            >
              <input
                type="checkbox"
                checked={selected.includes(entry.reference)}
                disabled={!!application}
                onChange={() =>
                  setSelected((values) =>
                    values.includes(entry.reference)
                      ? values.filter((value) => value !== entry.reference)
                      : [...values, entry.reference],
                  )
                }
              />
              <span>{entry.label}</span>
            </label>
          ))}
        </div>
        <label className="mt-6 grid gap-2 text-sm text-slate-300">
          <span>附言（可选）</span>
          <textarea
            value={note}
            disabled={!!application}
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
            className="min-h-32 rounded-2xl border border-white/10 bg-black/20 p-4 text-white"
          />
        </label>
      </section>
      <section className="mt-6 rounded-[26px] border border-[#F6C177]/18 bg-[#F6C177]/5 p-6">
        <div className="flex items-center gap-3">
          <ShieldCheck size={20} className="text-[#F6C177]" />
          <h2 className="text-lg font-semibold text-white">提交前确认</h2>
        </div>
        <dl className="mt-5 grid gap-4 text-sm md:grid-cols-2">
          <div>
            <dt className="text-slate-500">接收方</dt>
            <dd className="mt-1 text-white">{item.publisherName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">用途</dt>
            <dd className="mt-1 text-white">仅用于本次机会申请</dd>
          </div>
        </dl>
        <p className="mt-5 text-xs leading-6 text-slate-500">
          未选择的简历、作品、学习记录和联系方式不会发送。申请提交后仍可在发布方处理前撤回。
        </p>
        {snapshot && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/10 p-4 text-xs leading-6 text-slate-400">
            已生成本次申请材料快照：{snapshot.materials.map((entry) => entry.title).join("、")}。
            <button
              type="button"
              onClick={() => onNavigate(`/profile/application-material-snapshots/${snapshot.id}`)}
              className="ml-2 text-[#F6C177]"
            >
              查看快照
            </button>
          </div>
        )}
        {learningReceipt && (
          <div className="mt-4 rounded-2xl border border-[#7DB4FF]/20 bg-[#7DB4FF]/5 p-4 text-xs leading-6 text-slate-400">
            已选择本次申请要用的学习记录：{learningReceipt.recordRefs.map((entry) => entry.title).join("、")}。
            <button
              type="button"
              onClick={() => onNavigate("/profile/learning-records")}
              className="ml-2 text-[#A5CCFF]"
            >
              管理学习记录
            </button>
          </div>
        )}
      </section>
      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !!application}
          onClick={() => void save()}
          className="min-h-12 rounded-2xl border border-white/10 px-6 text-sm font-semibold text-white disabled:opacity-40"
        >
          保存并预览
        </button>
        <button
          type="button"
          disabled={busy || !application || application.status !== "DRAFT"}
          onClick={() => void submit()}
          className="min-h-12 rounded-2xl bg-[#F6C177] px-6 text-sm font-semibold text-[#1A1004] disabled:opacity-40"
        >
          确认提交
        </button>
        {application && (
          <button
            type="button"
            onClick={() =>
              onNavigate(
                `/community/opportunities/applications/${application.id}`,
              )
            }
            className="min-h-12 px-4 text-sm text-[#F6C177]"
          >
            查看申请记录
          </button>
        )}
      </div>
      <p aria-live="polite" className="mt-4 min-h-6 text-sm text-[#F6C177]">
        {notice}
      </p>
    </div>
  );
}

const emptyDraft: OpportunityDraft = {
  title: "",
  type: "TEAM_UP",
  domain: "",
  location: "远程",
  workMode: "REMOTE",
  compensation: "",
  duration: "",
  deadline: "",
  responsibilities: "",
  requirements: "",
  skillTags: [],
  requestedMaterials: ["PORTFOLIO"],
  sourceStatement: "发布方声明",
  assistantPreparationAllowed: false,
};
export function OpportunityPublisherPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [kind, setKind] = useState<PublisherKind>("OPC_TEAM");
  const [publisherName, setPublisherName] = useState("AI共创团队");
  const [draft, setDraft] = useState(emptyDraft);
  const [mine, setMine] = useState<OpportunityRecord[]>([]);
  const [received, setReceived] = useState<OpportunityApplication[]>([]);
  const [editing, setEditing] = useState<OpportunityRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () =>
    opportunityApi
      .listPublisherMine()
      .then(setMine)
      .catch(() => setMine([]));
  useEffect(() => {
    void refresh();
  }, []);
  const update = <K extends keyof OpportunityDraft>(
    key: K,
    value: OpportunityDraft[K],
  ) => setDraft((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setBusy(true);
    try {
      await opportunityApi.savePublisher({
        kind,
        displayName: publisherName,
        qualificationReference: "publisher-preview-ref",
        verified: true,
      });
      const record = editing
        ? await opportunityApi.updateOpportunity(
            editing.id,
            editing.version,
            draft,
          )
        : await opportunityApi.createOpportunity(draft);
      setMine((items) =>
        editing
          ? items.map((item) => (item.id === record.id ? record : item))
          : [record, ...items],
      );
      setEditing(null);
      setDraft(emptyDraft);
      setNotice(
        editing
          ? "补充内容已保存，可以重新提交审核。"
          : "机会草稿已保存。提交审核前还可以继续核对内容。",
      );
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };
  const edit = (record: OpportunityRecord) => {
    setEditing(record);
    setKind(record.publisherKind);
    setPublisherName(record.publisherName);
    setDraft({
      title: record.title,
      type: record.type,
      domain: record.domain,
      location: record.location,
      workMode: record.workMode,
      compensation: record.compensation,
      duration: record.duration,
      deadline: record.deadline,
      responsibilities: record.responsibilities,
      requirements: record.requirements,
      skillTags: record.skillTags,
      requestedMaterials: record.requestedMaterials,
      sourceStatement: record.sourceStatement,
      assistantPreparationAllowed: record.assistantPreparationAllowed,
    });
    setNotice(
      record.status === "CHANGES_REQUESTED"
        ? `请根据反馈补充：${record.reviewNote || "请核对机会内容"}`
        : "正在修改这条草稿。",
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const submit = async (record: OpportunityRecord) => {
    setBusy(true);
    try {
      const next = await opportunityApi.submitOpportunity(
        record.id,
        record.version,
      );
      setMine((items) =>
        items.map((item) => (item.id === next.id ? next : item)),
      );
      setNotice("机会已提交运营审核，尚未公开。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "提交失败");
    } finally {
      setBusy(false);
    }
  };
  const openApplications = async (record: OpportunityRecord) => {
    try {
      setReceived(await opportunityApi.listReceived(record.id));
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "读取申请失败");
    }
  };
  const handle = async (
    application: OpportunityApplication,
    outcome: HandlingOutcome,
  ) => {
    try {
      const next = await opportunityApi.handle(
        application.id,
        application.version,
        outcome,
        outcome === "FOLLOW_UP_REQUESTED"
          ? "希望进一步了解相关经历"
          : outcome === "NOT_PROCEEDING"
            ? "本次暂不继续"
            : "已查看本次申请",
      );
      setReceived((items) =>
        items.map((item) => (item.id === next.id ? next : item)),
      );
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "处理失败");
    }
  };
  return (
    <div className="mx-auto max-w-7xl pb-16">
      <button
        type="button"
        onClick={() => onNavigate("/community/opportunities")}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回机会列表
      </button>
      <header className="mt-6 border-b border-white/8 pb-8">
        <p className="text-xs text-[#F6C177]">发布机会</p>
        <h1 className="mt-3 text-4xl font-semibold text-white">
          让申请人先看清机会，再决定是否申请
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">
          个人和OPC团队当前只可发布组队类；招聘、实习、项目与合作类需由通过审核的企业或机构发布。
        </p>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]"
      >
        <section className="rounded-[26px] border border-white/8 bg-[#07131E] p-6">
          <h2 className="text-xl font-semibold text-white">
            {editing ? "修改机会" : "机会内容"}
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-slate-300">
              <span>发布主体</span>
              <input
                value={publisherName}
                onChange={(e) => setPublisherName(e.target.value)}
                className="min-h-12 rounded-2xl border border-white/10 bg-black/20 px-4 text-white"
              />
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              <span>主体类型</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as PublisherKind)}
                className="min-h-12 rounded-2xl border border-white/10 bg-[#07131E] px-4 text-white"
              >
                <option value="OPC_TEAM">OPC团队</option>
                <option value="INDIVIDUAL">个人</option>
                <option value="VERIFIED_COMPANY">企业</option>
                <option value="VERIFIED_ORGANIZATION">机构</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              <span>机会名称</span>
              <input
                value={draft.title}
                onChange={(e) => update("title", e.target.value)}
                className="min-h-12 rounded-2xl border border-white/10 bg-black/20 px-4 text-white"
              />
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              <span>类型</span>
              <select
                value={draft.type}
                onChange={(e) =>
                  update("type", e.target.value as OpportunityType)
                }
                className="min-h-12 rounded-2xl border border-white/10 bg-[#07131E] px-4 text-white"
              >
                {Object.entries(typeLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ["领域", "domain"],
                ["地点", "location"],
                ["周期", "duration"],
                ["截止时间", "deadline"],
                ["报酬或回馈", "compensation"],
              ] as const
            ).map(([label, key]) => (
              <label key={key} className="grid gap-2 text-sm text-slate-300">
                <span>{label}</span>
                <input
                  value={String(draft[key])}
                  onChange={(e) => update(key, e.target.value)}
                  className="min-h-12 rounded-2xl border border-white/10 bg-black/20 px-4 text-white"
                />
              </label>
            ))}
            <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
              <span>职责或合作内容</span>
              <textarea
                value={draft.responsibilities}
                onChange={(e) => update("responsibilities", e.target.value)}
                className="min-h-32 rounded-2xl border border-white/10 bg-black/20 p-4 text-white"
              />
            </label>
            <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
              <span>希望申请人具备</span>
              <textarea
                value={draft.requirements}
                onChange={(e) => update("requirements", e.target.value)}
                className="min-h-32 rounded-2xl border border-white/10 bg-black/20 p-4 text-white"
              />
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              <span>技能标签（顿号分隔）</span>
              <input
                value={draft.skillTags.join("、")}
                onChange={(e) =>
                  update(
                    "skillTags",
                    e.target.value.split("、").filter(Boolean),
                  )
                }
                className="min-h-12 rounded-2xl border border-white/10 bg-black/20 px-4 text-white"
              />
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              <span>申请资料</span>
              <select
                value={draft.requestedMaterials[0]}
                onChange={(e) =>
                  update("requestedMaterials", [e.target.value as MaterialType])
                }
                className="min-h-12 rounded-2xl border border-white/10 bg-[#07131E] px-4 text-white"
              >
                {Object.entries(materialLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-7 min-h-12 rounded-2xl bg-[#F6C177] px-6 text-sm font-semibold text-[#1A1004] disabled:opacity-40"
          >
            {editing ? "保存修改" : "保存草稿"}
          </button>
        </section>
        <aside className="space-y-5">
          <section className="rounded-[26px] border border-white/8 bg-[#07131E] p-5">
            <h2 className="text-lg font-semibold text-white">我的发布</h2>
            <div className="mt-4 space-y-3">
              {mine.map((record) => (
                <article
                  key={record.id}
                  className="rounded-2xl border border-white/8 p-4"
                >
                  <p className="font-medium text-white">
                    {record.title || "未命名机会"}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {opportunityStatusLabel[record.status]} · 第{" "}
                    {record.version} 版
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(record.status === "DRAFT" ||
                      record.status === "CHANGES_REQUESTED") && (
                      <>
                        <button
                          type="button"
                          onClick={() => edit(record)}
                          className="min-h-10 text-xs text-slate-300"
                        >
                          {record.status === "CHANGES_REQUESTED"
                            ? "补充内容"
                            : "修改草稿"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void submit(record)}
                          className="min-h-10 text-xs text-[#F6C177]"
                        >
                          提交审核
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void openApplications(record)}
                      className="min-h-10 text-xs text-slate-300"
                    >
                      查看申请
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
          {!!received.length && (
            <section className="rounded-[26px] border border-white/8 bg-[#07131E] p-5">
              <h2 className="text-lg font-semibold text-white">收到的申请</h2>
              <div className="mt-4 space-y-3">
                {received.map((application) => (
                  <article
                    key={application.id}
                    className="rounded-2xl border border-white/8 p-4"
                  >
                    <p className="text-sm font-medium text-white">
                      {application.opportunityTitle}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      {applicationStatusLabel[application.status]} · 已授权{" "}
                      {application.materialConsents
                        .map((v) => materialLabel[v.type])
                        .join("、")}
                    </p>
                    {application.status === "SUBMITTED" && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handle(application, "REVIEWED")}
                          className="min-h-10 text-xs text-slate-300"
                        >
                          标记已查看
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handle(application, "FOLLOW_UP_REQUESTED")
                          }
                          className="min-h-10 text-xs text-[#F6C177]"
                        >
                          希望进一步了解
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handle(application, "NOT_PROCEEDING")
                          }
                          className="min-h-10 text-xs text-slate-400"
                        >
                          本次暂不继续
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </aside>
      </form>
      <p aria-live="polite" className="mt-5 min-h-6 text-sm text-[#F6C177]">
        {notice}
      </p>
    </div>
  );
}

export function OpportunityApplicationStatusPage({
  id,
  onNavigate,
}: {
  id: string;
  onNavigate: (path: string) => void;
}) {
  const [record, setRecord] = useState<OpportunityApplication | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    opportunityApi
      .listMyApplications()
      .then((items) => {
        const found = items.find((item) => item.id === id);
        if (found) setRecord(found);
        else setNotice("没有找到这条申请记录。");
      })
      .catch((reason: Error) => setNotice(reason.message));
  }, [id]);
  const withdraw = async () => {
    if (!record) return;
    try {
      const next = await opportunityApi.withdrawApplication(
        record.id,
        record.version,
        "申请人主动撤回",
      );
      setRecord(next);
      setNotice("申请已撤回，发布方不能再处理这次申请。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "撤回失败");
    }
  };
  if (!record)
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <p role="status" className="text-sm text-slate-400">
          {notice || "正在读取申请记录…"}
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/community/opportunities")}
          className="mt-6 min-h-11 text-[#F6C177]"
        >
          返回机会列表
        </button>
      </div>
    );
  return (
    <div className="mx-auto max-w-3xl pb-16">
      <button
        type="button"
        onClick={() =>
          onNavigate(
            `/community/opportunities/published/${record.opportunitySlug}`,
          )
        }
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回机会详情
      </button>
      <section className="mt-6 rounded-[28px] border border-white/8 bg-[#07131E] p-7 md:p-10">
        <CheckCircle2 size={30} className="text-[#F6C177]" />
        <p className="mt-6 text-xs text-[#F6C177]">我的申请</p>
        <h1 className="mt-3 text-3xl font-semibold text-white">
          {record.opportunityTitle}
        </h1>
        <p className="mt-4 text-sm text-slate-400">
          {applicationStatusLabel[record.status]}
        </p>
        <div className="mt-8 border-t border-white/8 pt-7">
          <h2 className="text-lg font-semibold text-white">本次提供的资料</h2>
          <ul className="mt-4 space-y-3">
            {record.materialConsents.map((consent) => (
              <li
                key={`${consent.type}-${consent.opaqueReference}`}
                className="rounded-2xl border border-white/8 p-4 text-sm text-slate-300"
              >
                <span className="font-medium text-white">
                  {materialLabel[consent.type]}
                </span>
                <span className="mt-2 block text-xs text-slate-500">
                  接收方：{consent.receiverSnapshot} · 用途：{consent.purpose}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {record.handlingOutcome && (
          <div className="mt-7 rounded-2xl bg-white/4 p-5">
            <p className="text-sm font-medium text-white">发布方处理结果</p>
            <p className="mt-2 text-sm leading-7 text-slate-400">
              {record.handlingOutcome === "FOLLOW_UP_REQUESTED"
                ? "发布方希望进一步了解"
                : record.handlingOutcome === "NOT_PROCEEDING"
                  ? "发布方本次暂不继续"
                  : "发布方已查看"}
              。这不代表录用或合作已经成立。
            </p>
          </div>
        )}
        {record.status === "SUBMITTED" && (
          <button
            type="button"
            onClick={() => void withdraw()}
            className="mt-7 min-h-12 rounded-2xl border border-red-300/20 px-6 text-sm text-red-200"
          >
            撤回申请
          </button>
        )}
        <p aria-live="polite" className="mt-4 min-h-6 text-sm text-[#F6C177]">
          {notice}
        </p>
      </section>
    </div>
  );
}
