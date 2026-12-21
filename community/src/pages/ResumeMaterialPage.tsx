import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CheckCircle2,
  FileText,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import {
  resumeMaterialApi,
  type ApplicationMaterialSnapshot,
  type ResumeInput,
  type ResumeProfile,
  type ResumeStatus,
} from "../data/resumeMaterialApi";

const statusLabel: Record<ResumeStatus, string> = {
  DRAFT: "草稿",
  EFFECTIVE: "有效",
  DELETED: "已删除",
};

const statusTone: Record<ResumeStatus, string> = {
  DRAFT: "border-[#F6C177]/25 bg-[#F6C177]/10 text-[#F6C177]",
  EFFECTIVE: "border-[#14D1A0]/25 bg-[#14D1A0]/10 text-[#8FE8D1]",
  DELETED: "border-white/10 bg-white/[0.04] text-slate-500",
};

const emptyDraft: ResumeInput = {
  title: "",
  summary: "",
  attachment: {
    fileName: "",
    contentType: "application/pdf",
    sizeBytes: 380_000,
  },
};

function Eyebrow({ children }: { children: string }) {
  return <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#14D1A0]">{children}</p>;
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function SnapshotCard({
  snapshot,
  onOpen,
  onRevoke,
}: {
  snapshot: ApplicationMaterialSnapshot;
  onOpen: (id: string) => void;
  onRevoke: (snapshot: ApplicationMaterialSnapshot) => void;
}) {
  return (
    <article className="rounded-3xl border border-white/[0.08] bg-[#0C1422] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Eyebrow>申请快照</Eyebrow>
          <h3 className="mt-2 text-base font-display font-bold text-slate-100">{snapshot.opportunityTitle}</h3>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            接收方：{snapshot.receiverName} · 已选择 {snapshot.materials.length} 项材料
          </p>
        </div>
        <span className={`w-fit rounded-full border px-3 py-1 text-[10px] ${snapshot.status === "ACTIVE" ? "border-[#14D1A0]/25 bg-[#14D1A0]/10 text-[#8FE8D1]" : "border-[#F6C177]/25 bg-[#F6C177]/10 text-[#F6C177]"}`}>
          {snapshot.status === "ACTIVE" ? "可回看" : "已撤回"}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onOpen(snapshot.id)}
          className="min-h-10 rounded-xl border border-white/10 px-3 text-xs text-slate-200"
        >
          查看本次资料
        </button>
        {snapshot.status === "ACTIVE" && (
          <button
            type="button"
            onClick={() => onRevoke(snapshot)}
            className="min-h-10 rounded-xl border border-[#F6C177]/25 px-3 text-xs text-[#F6C177]"
          >
            撤回未来读取
          </button>
        )}
      </div>
    </article>
  );
}

export default function ResumeMaterialPage({
  snapshotId,
  onNavigate,
}: {
  snapshotId?: string;
  onNavigate: (path: string) => void;
}) {
  const [resumes, setResumes] = useState<ResumeProfile[]>([]);
  const [snapshots, setSnapshots] = useState<ApplicationMaterialSnapshot[]>([]);
  const [selectedSnapshot, setSelectedSnapshot] = useState<ApplicationMaterialSnapshot | null>(null);
  const [draft, setDraft] = useState<ResumeInput>(emptyDraft);
  const [notice, setNotice] = useState("正在读取简历材料…");
  const [busy, setBusy] = useState(false);

  const activeCount = useMemo(() => resumes.filter((item) => item.status !== "DELETED").length, [resumes]);
  const defaultResume = resumes.find((item) => item.defaultProfile && item.status === "EFFECTIVE");

  const refresh = async () => {
    const [resumeValues, snapshotValues] = await Promise.all([
      resumeMaterialApi.listResumes(),
      resumeMaterialApi.listSnapshots(),
    ]);
    setResumes(resumeValues);
    setSnapshots(snapshotValues);
    if (snapshotId) {
      const snapshot = await resumeMaterialApi.getSnapshot(snapshotId);
      setSelectedSnapshot(snapshot);
    }
    setNotice("");
  };

  useEffect(() => {
    let active = true;
    refresh().catch((reason) => active && setNotice(reason instanceof Error ? reason.message : "读取失败"));
    return () => {
      active = false;
    };
  }, [snapshotId]);

  const run = async (task: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await task();
      await refresh();
      setNotice(message);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(
    () => resumeMaterialApi.createResume({
      ...draft,
      title: draft.title || `标准简历 ${activeCount + 1}`,
      summary: draft.summary || "用于机会申请时按次选择，不会默认公开。",
      attachment: {
        ...draft.attachment,
        fileName: draft.attachment.fileName || `标准简历${activeCount + 1}.pdf`,
      },
    }),
    "已保存为简历草稿。请确认后设为有效，再用于申请。",
  );

  const createDemoSnapshot = () => {
    if (!defaultResume) {
      setNotice("请先把一份简历设为默认有效简历。");
      return;
    }
    void run(
      () => resumeMaterialApi.createSnapshot({
        opportunityId: "preview-opportunity",
        opportunityVersion: 1,
        opportunityTitle: "申请材料预览",
        opportunityAvailability: "OPEN",
        receiverId: "preview-receiver",
        receiverName: "预览接收方",
        purpose: "用于预览本次申请会交付哪些材料",
        selectedResumeMaterials: [
          {
            resumeId: defaultResume.id,
            resumeVersion: defaultResume.version,
            attachmentRef: defaultResume.attachment.opaqueRef,
          },
        ],
      }),
      "已生成一份预览快照。未选择的材料仍然私有。",
    );
  };

  return (
    <div className="mx-auto max-w-6xl pb-20">
      <button
        type="button"
        onClick={() => onNavigate("/profile/opportunities")}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={15} />
        返回个人空间
      </button>

      <header className="mt-6 overflow-hidden rounded-[32px] border border-[#14D1A0]/20 bg-[#0C1A1D] p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Eyebrow>简历与申请材料</Eyebrow>
            <h1 className="mt-3 text-3xl font-display font-bold tracking-tight text-white">
              先管理自己的材料，再按次交给具体机会。
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              你最多维护 3 份标准简历。机会申请时只选择本次要提供的快照；未选择的简历、学习记录和材料不会被读取或发送。
            </p>
          </div>
          <div className="grid gap-2 text-xs text-slate-400 sm:min-w-64">
            <div className="rounded-2xl border border-white/8 bg-black/15 p-3">当前简历：{activeCount}/3</div>
            <div className="rounded-2xl border border-white/8 bg-black/15 p-3">默认简历：{defaultResume?.title ?? "未设置"}</div>
          </div>
        </div>
      </header>

      {selectedSnapshot && (
        <section className="mt-7 rounded-[28px] border border-[#F6C177]/20 bg-[#F6C177]/5 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <Eyebrow>本次申请快照</Eyebrow>
              <h2 className="mt-2 text-xl font-display font-bold text-white">{selectedSnapshot.opportunityTitle}</h2>
              <p className="mt-2 text-sm leading-7 text-slate-400">
                这份记录只展示当次选择的材料。撤回后，后续读取会关闭；已经形成的历史审计回执保留。
              </p>
            </div>
            <span className="w-fit rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
              {selectedSnapshot.status === "ACTIVE" ? "可回看" : "已撤回"}
            </span>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {selectedSnapshot.materials.map((material) => (
              <div key={`${material.resumeId}-${material.resumeVersion}`} className="rounded-2xl border border-white/10 bg-[#0C1422] p-4">
                <p className="text-sm font-semibold text-white">{material.title}</p>
                <p className="mt-2 text-xs leading-6 text-slate-500">{material.summary}</p>
                <p className="mt-3 text-[10px] text-slate-600">附件引用：{material.attachmentName} · v{material.resumeVersion}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-7 grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <Eyebrow>我的标准简历</Eyebrow>
              <h2 className="mt-1 text-xl font-display font-bold text-white">维护最多 3 份可选择材料</h2>
            </div>
            <button
              type="button"
              disabled={busy || activeCount >= 3}
              onClick={() => void create()}
              className="min-h-11 rounded-2xl bg-[#14D1A0] px-4 text-xs font-semibold text-[#06221E] disabled:opacity-40"
            >
              新增草稿
            </button>
          </div>
          {resumes.map((resume) => (
            <article key={resume.id} className="rounded-[28px] border border-white/[0.08] bg-[#0C1422] p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#14D1A0]">
                    <FileText size={20} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-display font-bold text-slate-100">{resume.title}</h3>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] ${statusTone[resume.status]}`}>{statusLabel[resume.status]}</span>
                      {resume.defaultProfile && <span className="rounded-full border border-[#F6C177]/25 bg-[#F6C177]/10 px-2.5 py-1 text-[10px] text-[#F6C177]">默认</span>}
                    </div>
                    <p className="mt-2 text-sm leading-7 text-slate-500">{resume.summary}</p>
                    <p className="mt-3 text-[10px] text-slate-600">
                      {resume.attachment.fileName} · {formatSize(resume.attachment.sizeBytes)} · v{resume.version}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 md:justify-end">
                  {resume.status === "DRAFT" && (
                    <button type="button" disabled={busy} onClick={() => void run(() => resumeMaterialApi.activateResume(resume.id, resume.version), "已设为有效简历。")} className="min-h-10 rounded-xl border border-[#14D1A0]/25 px-3 text-xs text-[#14D1A0]">
                      设为有效
                    </button>
                  )}
                  {resume.status === "EFFECTIVE" && !resume.defaultProfile && (
                    <button type="button" disabled={busy} onClick={() => void run(() => resumeMaterialApi.setDefaultResume(resume.id, resume.version), "已设为默认简历。")} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[#F6C177]/25 px-3 text-xs text-[#F6C177]">
                      <Star size={13} />
                      设为默认
                    </button>
                  )}
                  {resume.status !== "DELETED" ? (
                    <button type="button" disabled={busy} onClick={() => void run(() => resumeMaterialApi.deleteResume(resume.id, resume.version), "已删除，可在恢复期内恢复。")} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs text-slate-400">
                      <Trash2 size={13} />
                      删除
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => void run(() => resumeMaterialApi.restoreResume(resume.id, resume.version), "已恢复为草稿。")} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs text-slate-300">
                      <RotateCcw size={13} />
                      恢复
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>

        <aside className="space-y-5">
          <section className="rounded-[28px] border border-white/[0.08] bg-[#0C1422] p-5">
            <Eyebrow>新增材料引用</Eyebrow>
            <h2 className="mt-1 text-lg font-display font-bold text-white">本阶段只保存文件引用</h2>
            <p className="mt-2 text-xs leading-6 text-slate-500">
              不上传真实 PDF，不保存联系方式正文；这里用于验证申请选材边界。
            </p>
            <label className="mt-5 block text-xs text-slate-400">
              简历名称
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="mt-2 w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#14D1A0]/40" placeholder="例如：AI产品实习简历" />
            </label>
            <label className="mt-4 block text-xs text-slate-400">
              展示摘要
              <textarea value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} rows={3} className="mt-2 w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#14D1A0]/40" placeholder="写清这份简历适合哪类机会" />
            </label>
            <label className="mt-4 block text-xs text-slate-400">
              PDF 文件名
              <input value={draft.attachment.fileName} onChange={(event) => setDraft({ ...draft, attachment: { ...draft.attachment, fileName: event.target.value } })} className="mt-2 w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#14D1A0]/40" placeholder="例如：AI产品实习简历.pdf" />
            </label>
          </section>

          <section className="rounded-[28px] border border-[#14D1A0]/20 bg-[#0C1A1D] p-5">
            <div className="flex items-center gap-3">
              <ShieldCheck size={20} className="text-[#14D1A0]" />
              <div>
                <Eyebrow>按次授权</Eyebrow>
                <h2 className="mt-1 text-lg font-display font-bold text-white">生成申请材料预览</h2>
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              申请前会生成当次快照，接收方、用途和所选材料固定下来；未选择资料仍归你自己。
            </p>
            <button type="button" disabled={busy || !defaultResume} onClick={createDemoSnapshot} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-[#14D1A0]/25 px-4 text-xs font-semibold text-[#14D1A0] disabled:opacity-40">
              <BriefcaseBusiness size={14} />
              用默认简历生成预览
            </button>
          </section>

          <section className="space-y-3">
            <div>
              <Eyebrow>申请快照</Eyebrow>
              <h2 className="mt-1 text-lg font-display font-bold text-white">已经选择过的材料</h2>
            </div>
            {snapshots.length ? snapshots.map((snapshot) => (
              <SnapshotCard
                key={snapshot.id}
                snapshot={snapshot}
                onOpen={(id) => onNavigate(`/profile/application-material-snapshots/${id}`)}
                onRevoke={(value) => void run(() => resumeMaterialApi.revokeSnapshot(value.id, value.version, "用户撤回未来读取"), "已撤回未来读取。")}
              />
            )) : (
              <div className="rounded-3xl border border-dashed border-white/10 bg-black/10 p-6 text-sm text-slate-600">
                还没有申请材料快照。
              </div>
            )}
          </section>
        </aside>
      </div>

      <p aria-live="polite" className="mt-6 min-h-6 text-sm text-[#F6C177]">{notice}</p>
      <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        <CheckCircle2 size={14} />
        本页仅验证本地合成闭环，不上传真实文件，不代表正式投递。
      </div>
    </div>
  );
}
