import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import { readSavedResumes, type SavedResume } from "./ResumeManagementPage";

type OptionalAsset = "learning" | "portfolio" | "profile";

const receiverByRoute: Record<string, string> = {
  "/community/opportunities/ai-product-intern/apply": "深湾 AI 实验室招聘团队",
  "/community/opportunities/campus-showcase/apply": "高校 AI 作品展示项目组",
  "/community/opportunities/creator-call/apply": "AI 影像专题编辑团队",
  "/community/opportunities/robotics-volunteer/apply": "机器人体验活动主办方",
};

export default function OpportunityApplicationPage({
  config,
  onNavigate,
  isLoggedIn,
  onLogin,
}: {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  const opportunityRoute = config.route.slice(0, -"/apply".length);
  const storageKey = `argiai-v8-opportunity-application:${config.route}`;
  const [resumes, setResumes] = useState<SavedResume[]>(readSavedResumes);
  const [resumeId, setResumeId] = useState("");
  const [assets, setAssets] = useState<OptionalAsset[]>([]);
  const [note, setNote] = useState("");
  const [step, setStep] = useState<"prepare" | "preview" | "saved">("prepare");
  const [error, setError] = useState("");
  const receiver = receiverByRoute[config.route] ?? "本机会的发布方";
  const selectedResume = useMemo(
    () => resumes.find((resume) => resume.id === resumeId),
    [resumeId, resumes],
  );

  useEffect(() => {
    const refresh = () => setResumes(readSavedResumes());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}");
      setResumeId(saved.resumeId ?? "");
      setAssets(Array.isArray(saved.assets) ? saved.assets : []);
      setNote(saved.note ?? "");
    } catch {
      // Keep a blank draft when stored content cannot be read.
    }
  }, [storageKey]);

  useEffect(() => {
    window.sessionStorage.setItem(storageKey, JSON.stringify({ resumeId, assets, note }));
  }, [assets, note, resumeId, storageKey]);

  if (!isLoggedIn) {
    return (
      <div data-page-id="UI-C021" data-skip-product-interaction className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/4 text-[#F6C177]">
          <BriefcaseBusiness size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-white">登录后申请这个机会</h1>
        <p className="mt-3 text-sm leading-7 text-slate-500">简历、学习记录和作品都由你逐项选择；登录前不会记录申请资料。</p>
        <button type="button" onClick={onLogin} className="mt-7 min-h-12 rounded-full bg-[#14D1A0] px-7 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]">登录 / 注册</button>
        <button type="button" onClick={() => onNavigate(opportunityRoute)} className="mt-3 min-h-11 px-4 text-sm text-slate-400 hover:text-white">返回机会详情</button>
      </div>
    );
  }

  const toggleAsset = (asset: OptionalAsset) => {
    setAssets((current) => current.includes(asset) ? current.filter((entry) => entry !== asset) : [...current, asset]);
    setError("");
    setStep("prepare");
  };

  const assetLabels: Record<OptionalAsset, { title: string; detail: string }> = {
    learning: { title: "学习记录", detail: "只选择与本次机会相关的课程、训练营或竞赛记录" },
    portfolio: { title: "作品集", detail: "附带你主动选择的公开作品或观看入口" },
    profile: { title: "公开个人资料", detail: "只附带当前已经公开的个人介绍" },
  };

  const openResumeManager = () => {
    window.sessionStorage.setItem("argiai-v8-resume-return", config.route);
    onNavigate("/profile/resumes");
  };

  return (
    <div data-page-id="UI-C021" data-skip-product-interaction className="mx-auto max-w-6xl pb-20">
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => onNavigate(opportunityRoute)} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#F6C177] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]"><ArrowLeft size={16} aria-hidden="true" />返回机会详情</button>
        <button type="button" onClick={() => onNavigate("/profile/opportunities")} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-white">我的机会<ArrowRight size={14} aria-hidden="true" /></button>
      </div>

      <header className="mt-5 max-w-3xl">
        <p className="text-xs font-medium text-[#F6C177]">机会申请</p>
        <h1 className="mt-3 text-3xl font-semibold text-white md:text-5xl">{config.title}</h1>
        <p className="mt-4 text-sm leading-7 text-slate-400 md:text-base">选择本次发送的资料，确认接收方和用途后再保存申请草稿。</p>
      </header>

      {step === "saved" ? (
        <section className="mt-8 rounded-[30px] border border-[#14D1A0]/25 bg-[#14D1A0]/7 p-6 md:p-9">
          <CheckCircle2 size={28} className="text-[#14D1A0]" aria-hidden="true" />
          <h2 className="mt-5 text-2xl font-semibold text-white">申请资料已准备好</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">草稿已保存在此设备，尚未发送给 {receiver}，也不代表申请成功。</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => setStep("preview")} className="min-h-11 rounded-xl border border-white/10 px-5 text-sm text-slate-200">返回预览</button>
            <button type="button" onClick={() => onNavigate(opportunityRoute)} className="min-h-11 rounded-xl bg-[#F6C177] px-5 text-sm font-semibold text-[#1A1004]">返回机会详情</button>
          </div>
        </section>
      ) : (
        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <main className="space-y-6">
            <section aria-labelledby="resume-choice" className="rounded-[28px] border border-white/9 bg-white/[0.035] p-5 md:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-[#F6C177]">必选资料</p>
                  <h2 id="resume-choice" className="mt-2 text-2xl font-semibold text-white">选择一份简历</h2>
                </div>
                <button type="button" onClick={openResumeManager} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200"><FileText size={15} aria-hidden="true" />管理简历</button>
              </div>
              {resumes.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-white/12 bg-white/3 p-6">
                  <p className="font-medium text-white">还没有可用简历</p>
                  <p className="mt-2 text-sm leading-7 text-slate-500">先填写标准资料或选择 PDF，保存后再回到本次申请。</p>
                  <button type="button" onClick={openResumeManager} className="mt-4 min-h-11 rounded-xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D]">新增简历</button>
                </div>
              ) : (
                <fieldset className="mt-5 grid gap-3">
                  <legend className="sr-only">选择简历</legend>
                  {resumes.map((resume) => (
                    <label key={resume.id} className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border p-4 ${resumeId === resume.id ? "border-[#F6C177]/45 bg-[#F6C177]/8" : "border-white/9 bg-white/3"}`}>
                      <input type="radio" name="resume" value={resume.id} checked={resumeId === resume.id} onChange={() => { setResumeId(resume.id); setError(""); setStep("prepare"); }} className="mt-1 h-4 w-4 accent-[#F6C177]" />
                      <span><span className="block text-sm font-medium text-white">{resume.title}{resume.isDefault ? " · 默认" : ""}</span><span className="mt-1 block text-xs text-slate-500">{resume.fullName} · {resume.pdfName ?? "标准资料"}</span></span>
                    </label>
                  ))}
                </fieldset>
              )}
            </section>

            <section aria-labelledby="optional-assets" className="rounded-[28px] border border-white/9 bg-white/[0.035] p-5 md:p-8">
              <p className="text-xs text-[#14D1A0]">可选资料</p>
              <h2 id="optional-assets" className="mt-2 text-2xl font-semibold text-white">本次还要附带什么</h2>
              <p className="mt-3 text-sm leading-7 text-slate-500">每项单独选择；不选择不会影响简历申请。</p>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                {(Object.keys(assetLabels) as OptionalAsset[]).map((asset) => {
                  const checked = assets.includes(asset);
                  return (
                    <label key={asset} className={`cursor-pointer rounded-2xl border p-4 ${checked ? "border-[#14D1A0]/40 bg-[#14D1A0]/7" : "border-white/9 bg-white/3"}`}>
                      <span className="flex items-start gap-3"><input type="checkbox" checked={checked} onChange={() => toggleAsset(asset)} className="mt-1 h-4 w-4 accent-[#14D1A0]" /><span><span className="block text-sm font-medium text-white">{assetLabels[asset].title}</span><span className="mt-2 block text-xs leading-6 text-slate-500">{assetLabels[asset].detail}</span></span></span>
                    </label>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="application-note" className="rounded-[28px] border border-white/9 bg-white/[0.035] p-5 md:p-8">
              <label id="application-note" htmlFor="opportunity-note" className="text-2xl font-semibold text-white">附言</label>
              <p className="mt-3 text-sm text-slate-500">向发布方说明与你申请相关的经验、时间或合作意愿。</p>
              <textarea id="opportunity-note" maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); setStep("prepare"); }} className="mt-5 min-h-36 w-full rounded-2xl border border-white/10 bg-white/4 p-4 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6C177]" />
              <p className="mt-2 text-right text-xs tabular-nums text-slate-500">{note.length} / 500</p>
            </section>
          </main>

          <aside className="h-fit rounded-[28px] border border-[#F6C177]/20 bg-[#0B1119] p-5 xl:sticky xl:top-24">
            <p className="text-xs text-[#F6C177]">发送前确认</p>
            <h2 className="mt-2 text-xl font-semibold text-white">接收方与用途</h2>
            <dl className="mt-5 space-y-4 text-sm">
              <div><dt className="text-xs text-slate-500">接收方</dt><dd className="mt-1 text-slate-200">{receiver}</dd></div>
              <div><dt className="text-xs text-slate-500">用途</dt><dd className="mt-1 text-slate-200">仅用于审核本次机会申请和后续沟通</dd></div>
              <div><dt className="text-xs text-slate-500">简历</dt><dd className="mt-1 text-slate-200">{selectedResume?.title ?? "尚未选择"}</dd></div>
              <div><dt className="text-xs text-slate-500">其他资料</dt><dd className="mt-1 text-slate-200">{assets.length ? assets.map((asset) => assetLabels[asset].title).join("、") : "不附带"}</dd></div>
            </dl>
            <div className="mt-6 flex gap-3 rounded-2xl border border-white/8 bg-white/3 p-4 text-xs leading-6 text-slate-400"><ShieldCheck className="mt-1 shrink-0 text-[#14D1A0]" size={16} aria-hidden="true" /><p>学习记录、作品和公开资料只用于这一次申请，不会改变原来的公开范围。</p></div>
            {error ? <p role="alert" className="mt-5 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-300">{error}</p> : null}
            <button type="button" onClick={() => { if (!resumeId) { setError("请先选择一份简历。"); return; } setError(""); setStep(step === "preview" ? "saved" : "preview"); }} className="mt-5 min-h-12 w-full rounded-2xl bg-[#F6C177] px-5 text-sm font-semibold text-[#1A1004] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6C177]">{step === "preview" ? "保存申请草稿" : "预览本次申请"}</button>
            {step === "preview" ? <p role="status" className="mt-3 text-xs leading-6 text-[#F6C177]">请再次核对接收方和资料范围。保存草稿不会向发布方发送申请。</p> : null}
          </aside>
        </div>
      )}
    </div>
  );
}
