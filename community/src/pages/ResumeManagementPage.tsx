import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";

export type SavedResume = {
  id: string;
  title: string;
  fullName: string;
  contact: string;
  skills: string;
  experience: string;
  pdfName?: string;
  isDefault: boolean;
  updatedAt: string;
};

export const RESUME_STORAGE_KEY = "argiai-v8-private-resumes";

export const readSavedResumes = (): SavedResume[] => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RESUME_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
};

const blankDraft = {
  title: "",
  fullName: "",
  contact: "",
  skills: "",
  experience: "",
};

export default function ResumeManagementPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [resumes, setResumes] = useState<SavedResume[]>(readSavedResumes);
  const [draft, setDraft] = useState(blankDraft);
  const [pdf, setPdf] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const canAdd = resumes.length < 3;
  const returnRoute = window.sessionStorage.getItem("argiai-v8-resume-return");
  const returnTarget = returnRoute?.startsWith("/community/opportunities/")
    ? { route: returnRoute, label: "返回本次申请" }
    : { route: "/profile/opportunities", label: "返回我的机会" };

  const persist = (next: SavedResume[]) => {
    setResumes(next);
    window.localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(next));
  };

  const defaultResume = useMemo(
    () => resumes.find((resume) => resume.isDefault),
    [resumes],
  );

  const saveResume = () => {
    const missing = [
      ["简历名称", draft.title],
      ["姓名", draft.fullName],
      ["联系方式", draft.contact],
      ["技能标签", draft.skills],
      ["工作或项目经历", draft.experience],
    ].find(([, value]) => !value.trim());
    if (missing) {
      setError(`请先填写“${missing[0]}”。`);
      return;
    }
    if (!canAdd) {
      setError("最多保存 3 份简历。请先移除一份不再使用的简历。");
      return;
    }
    const nextResume: SavedResume = {
      id: `resume-${Date.now()}`,
      ...draft,
      pdfName: pdf?.name,
      isDefault: resumes.length === 0,
      updatedAt: new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    };
    persist([...resumes, nextResume]);
    setDraft(blankDraft);
    setPdf(null);
    if (fileRef.current) fileRef.current.value = "";
    setError("");
    setMessage("简历草稿已保存。你可以在申请具体机会时选择它。");
  };

  return (
    <div data-page-id="UI-P011" data-skip-product-interaction className="mx-auto max-w-6xl pb-20">
      <button
        type="button"
        onClick={() => {
          window.sessionStorage.removeItem("argiai-v8-resume-return");
          onNavigate(returnTarget.route);
        }}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {returnTarget.label}
      </button>

      <header className="mt-5 max-w-3xl">
        <p className="text-xs font-medium text-[#14D1A0]">个人中心</p>
        <h1 className="mt-3 text-3xl font-semibold text-white md:text-5xl">我的简历</h1>
        <p className="mt-4 text-sm leading-7 text-slate-400 md:text-base">
          最多保存 3 份简历。未用于申请时只有你能看到；每次申请由你选择发送哪一份资料。
        </p>
      </header>

      <section aria-labelledby="saved-resumes" className="mt-9">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#14D1A0]">{resumes.length} / 3</p>
            <h2 id="saved-resumes" className="mt-2 text-2xl font-semibold text-white">
              已保存的简历
            </h2>
          </div>
          {defaultResume ? (
            <p className="text-xs text-slate-500">默认使用：{defaultResume.title}</p>
          ) : null}
        </div>

        {resumes.length === 0 ? (
          <div className="mt-5 rounded-[26px] border border-dashed border-white/12 bg-white/3 p-8 text-center">
            <FileText className="mx-auto text-slate-600" size={28} aria-hidden="true" />
            <h3 className="mt-4 font-semibold text-white">还没有简历</h3>
            <p className="mt-2 text-sm text-slate-500">先填写一份标准资料，再去申请具体机会。</p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {resumes.map((resume) => (
              <article key={resume.id} className="rounded-[26px] border border-white/9 bg-white/3 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-white">{resume.title}</h3>
                      {resume.isDefault ? (
                        <span className="rounded-full bg-[#14D1A0]/10 px-2.5 py-1 text-[11px] text-[#14D1A0]">默认</span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">更新于 {resume.updatedAt}</p>
                  </div>
                  <FileText size={20} className="shrink-0 text-[#F6C177]" aria-hidden="true" />
                </div>
                <dl className="mt-5 space-y-3 text-sm">
                  <div><dt className="text-xs text-slate-500">姓名</dt><dd className="mt-1 text-slate-200">{resume.fullName}</dd></div>
                  <div><dt className="text-xs text-slate-500">技能</dt><dd className="mt-1 line-clamp-2 text-slate-300">{resume.skills}</dd></div>
                  <div><dt className="text-xs text-slate-500">PDF</dt><dd className="mt-1 text-slate-300">{resume.pdfName ?? "未附带"}</dd></div>
                </dl>
                <div className="mt-5 flex flex-wrap gap-2">
                  {!resume.isDefault ? (
                    <button
                      type="button"
                      onClick={() => persist(resumes.map((entry) => ({ ...entry, isDefault: entry.id === resume.id })))}
                      className="min-h-11 rounded-xl border border-white/10 px-4 text-xs text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                    >
                      设为默认
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`移除简历：${resume.title}`}
                    onClick={() => {
                      const filtered = resumes.filter((entry) => entry.id !== resume.id);
                      if (resume.isDefault && filtered[0]) filtered[0] = { ...filtered[0], isDefault: true };
                      persist(filtered);
                      setMessage("这份简历已从你的列表中移除。");
                    }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-400/20 px-4 text-xs text-rose-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    移除
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="new-resume" className="mt-10 rounded-[30px] border border-white/9 bg-white/[0.035] p-5 md:p-9">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#14D1A0]/10 text-[#14D1A0]">
            <Plus size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 id="new-resume" className="text-2xl font-semibold text-white">新增简历</h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">标准资料和 PDF 可以一起使用；学习记录在每次申请时另行选择。</p>
          </div>
        </div>

        <div className="mt-7 grid gap-5 md:grid-cols-2">
          {[
            ["title", "简历名称", "例如：AI 产品方向简历"],
            ["fullName", "姓名", "填写真实姓名"],
            ["contact", "联系方式", "手机号、邮箱或站内联系方法"],
            ["skills", "技能标签", "例如：AI产品、用户研究、原型"],
          ].map(([key, label, placeholder]) => {
            const id = `resume-${key}`;
            return (
              <div key={key}>
                <label htmlFor={id} className="text-sm font-medium text-slate-200">{label}<span className="ml-1 text-[#F6C177]">必填</span></label>
                <input
                  id={id}
                  value={draft[key as keyof typeof draft]}
                  onChange={(event) => {
                    setDraft((current) => ({ ...current, [key]: event.target.value }));
                    setError("");
                    setMessage("");
                  }}
                  placeholder={placeholder}
                  className="mt-2 min-h-12 w-full rounded-2xl border border-white/10 bg-white/4 px-4 text-sm text-slate-100 placeholder:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
                />
              </div>
            );
          })}
          <div className="md:col-span-2">
            <label htmlFor="resume-experience" className="text-sm font-medium text-slate-200">工作或项目经历<span className="ml-1 text-[#F6C177]">必填</span></label>
            <textarea
              id="resume-experience"
              value={draft.experience}
              onChange={(event) => {
                setDraft((current) => ({ ...current, experience: event.target.value }));
                setError("");
                setMessage("");
              }}
              placeholder="按时间说明职责、项目和结果"
              className="mt-2 min-h-36 w-full rounded-2xl border border-white/10 bg-white/4 p-4 text-sm text-slate-100 placeholder:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="resume-pdf" className="text-sm font-medium text-slate-200">PDF 简历</label>
            <div className="mt-2 flex flex-col gap-3 rounded-2xl border border-dashed border-white/12 bg-white/3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-slate-200">{pdf?.name ?? "可选；单份不超过 10MB"}</p>
                <p className="mt-1 text-xs text-slate-500">只接受 PDF 文件。</p>
              </div>
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#14D1A0]">
                <Upload size={15} aria-hidden="true" />
                选择 PDF
                <input
                  ref={fileRef}
                  id="resume-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    if (file && file.size > 10 * 1024 * 1024) {
                      setPdf(null);
                      setError("PDF 文件不能超过 10MB。");
                      return;
                    }
                    setPdf(file);
                    setError("");
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {error ? <p role="alert" className="mt-5 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-300">{error}</p> : null}
        {message ? <p role="status" className="mt-5 flex items-center gap-2 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-4 text-sm text-[#14D1A0]"><CheckCircle2 size={17} aria-hidden="true" />{message}</p> : null}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex max-w-xl gap-3 text-xs leading-6 text-slate-500">
            <ShieldCheck className="mt-1 shrink-0" size={16} aria-hidden="true" />
            <p>简历与学习记录是两类资料。申请时可以只选简历，也可以另行选择具体学习记录或作品。</p>
          </div>
          <button
            type="button"
            disabled={!canAdd}
            onClick={saveResume}
            className="min-h-12 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
          >
            保存简历
          </button>
        </div>
      </section>
    </div>
  );
}
