import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Database,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type PageProps = { config: V2PageConfig; onNavigate: (path: string) => void };

const DRAFT_KEY = "argi-v8-data-demand-draft";
const SUBMISSION_KEY = "argi-v8-data-demand-submission";

type DemandDraft = {
  purpose: string;
  specification: string;
  deadline: string;
  license: string;
  contact: string;
  contactMethod: string;
};

const EMPTY_DRAFT: DemandDraft = {
  purpose: "",
  specification: "",
  deadline: "",
  license: "",
  contact: "",
  contactMethod: "",
};

const readDraft = (): DemandDraft => {
  try {
    const saved = window.localStorage.getItem(DRAFT_KEY);
    return saved ? { ...EMPTY_DRAFT, ...JSON.parse(saved) } : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
};

const useMainScrollTop = () =>
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
    document.querySelector("main")?.scrollTo({ top: 0, left: 0 });
  }, []);

export function CapabilityDatasetDemandDetailPage({ onNavigate }: PageProps) {
  useMainScrollTop();
  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/datasets")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回数据资源
      </button>
      <section className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
          <div>
            <p className="text-xs font-medium tracking-[.18em] text-[#14D1A0]">
              数据需求墙 · 高校实践
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight text-slate-100 md:text-6xl">
              高校实践数据需求
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">
              课程、竞赛和学生项目需要一批可说明来源、许可和用途的数据。这里先公开需求条件，供合适的数据方判断是否值得联系。
            </p>
          </div>
          <aside className="rounded-[26px] border border-[#14D1A0]/18 bg-[#14D1A0]/[0.045] p-6">
            <p className="text-xs text-slate-500">需求征集</p>
            <p className="mt-3 text-xl font-semibold text-slate-100">
              说清楚你需要什么数据
            </p>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              平台不交易或托管数据。你的需求可先保存，公开发布和厂商对接需要再次确认。
            </p>
            <button
              type="button"
              onClick={() => onNavigate("/capabilities/datasets/request")}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#14D1A0] px-5 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              发布类似需求
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </aside>
        </div>
        <dl className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["发布方", "Argi高校实践项目组"],
            ["用途", "课程实践、竞赛准备与学生项目"],
            ["期限", "持续征集，具体项目另行确认"],
            ["对接方式", "先核对条件，再进入厂商咨询"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[20px] border border-white/8 bg-white/[0.025] p-4"
            >
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-2 text-sm leading-6 text-slate-200">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <article className="rounded-[28px] border border-white/8 bg-white/[0.025] p-6 md:p-8">
          <Database className="h-6 w-6 text-[#14D1A0]" aria-hidden="true" />
          <h2 className="mt-5 text-2xl font-semibold text-slate-100">
            需要什么
          </h2>
          <ul className="mt-6 space-y-4 text-sm leading-7 text-slate-300">
            <li>
              具身智能：机器人操作、传感器与任务轨迹，需说明设备和采集环境。
            </li>
            <li>
              视觉与语音：适合教学和竞赛的公开或已授权数据，需说明标注与许可。
            </li>
            <li>
              行业实践：能用于公开课程案例的专业数据，需完成脱敏、时效和地域说明。
            </li>
          </ul>
        </article>
        <article className="rounded-[28px] border border-white/8 bg-[#07131F] p-6 md:p-8">
          <ShieldCheck className="h-6 w-6 text-[#F6C177]" aria-hidden="true" />
          <h2 className="mt-5 text-2xl font-semibold text-slate-100">
            必须说清楚
          </h2>
          <ul className="mt-6 space-y-4 text-sm leading-7 text-slate-300">
            <li>数据从哪里来，谁有权提供和允许什么用途。</li>
            <li>是否包含个人信息、敏感场景或跨境处理要求。</li>
            <li>格式、规模、更新频率、交付条件和不可使用的范围。</li>
          </ul>
        </article>
      </section>

      <section className="mt-10 rounded-[28px] border border-white/8 bg-[#06101A] p-6 md:p-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div>
            <Users className="h-5 w-5 text-[#14D1A0]" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-slate-100">
              数据方先自查
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              确认权利、来源、脱敏和可公开范围，再决定是否联系。
            </p>
          </div>
          <div>
            <CalendarClock
              className="h-5 w-5 text-[#14D1A0]"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold text-slate-100">
              逐个项目确认
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              课程、赛事和硬件项目的规格不同，不用一份数据承诺覆盖全部场景。
            </p>
          </div>
          <div>
            <CheckCircle2
              className="h-5 w-5 text-[#14D1A0]"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold text-slate-100">
              对接不等于交易
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              平台帮助双方找到彼此；授权、交付和费用仍由双方明确确认。
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/hardware/consultation")}
          className="mt-8 min-h-11 rounded-full border border-white/10 px-5 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
        >
          了解硬件与厂商咨询
        </button>
      </section>
    </div>
  );
}

export function CapabilityDatasetDemandFormPage({ onNavigate }: PageProps) {
  useMainScrollTop();
  const [savedDraft] = useState(readDraft);
  const [purpose, setPurpose] = useState(savedDraft.purpose);
  const [specification, setSpecification] = useState(savedDraft.specification);
  const [deadline, setDeadline] = useState(savedDraft.deadline);
  const [license, setLicense] = useState(savedDraft.license);
  const [contact, setContact] = useState(savedDraft.contact);
  const [contactMethod, setContactMethod] = useState(savedDraft.contactMethod);
  const [notice, setNotice] = useState(
    savedDraft.purpose ? "已恢复你上次保存在此设备的草稿。" : "",
  );
  const [savedStatus, setSavedStatus] = useState("");
  const draft = {
    purpose,
    specification,
    deadline,
    license,
    contact,
    contactMethod,
  };
  const saveDraft = () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    setNotice("草稿已保存在此设备，没有公开发布。");
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    window.localStorage.setItem(
      SUBMISSION_KEY,
      JSON.stringify({ ...draft, status: "待本人确认公开范围" }),
    );
    setSavedStatus("待本人确认公开范围");
    setNotice("需求说明已保存在此设备。尚未公开，也没有发送给数据方或厂商。");
  };
  return (
    <div data-skip-product-interaction className="mx-auto max-w-4xl pb-24">
      <button
        type="button"
        onClick={() => onNavigate("/capabilities/datasets/campus-needs")}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-xs text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回需求说明
      </button>
      <form
        onSubmit={submit}
        className="rounded-[34px] border border-white/8 bg-[#06101A] p-6 md:p-9"
      >
        <p className="text-xs font-medium tracking-[.18em] text-[#14D1A0]">
          发布数据需求
        </p>
        <h1 className="mt-5 text-4xl font-semibold text-slate-100 md:text-5xl">
          先把用途和边界写清楚
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-400">
          当前只保存在此设备。真正公开前，你仍可以检查并确认联系人、权利边界和可见范围。
        </p>
        <div className="mt-9 grid gap-6">
          <label
            className="grid gap-2 text-sm text-slate-300"
            htmlFor="demand-purpose"
          >
            用途与项目
            <input
              id="demand-purpose"
              required
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
              className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-slate-100"
              placeholder="例如：机器人课程中的抓取任务实践"
            />
          </label>
          <label
            className="grid gap-2 text-sm text-slate-300"
            htmlFor="demand-specification"
          >
            数据规格
            <textarea
              id="demand-specification"
              required
              value={specification}
              onChange={(event) => setSpecification(event.target.value)}
              className="min-h-32 rounded-2xl border border-white/10 bg-[#07131F] p-4 text-slate-100"
              placeholder="数据类型、规模、格式、设备或场景条件"
            />
          </label>
          <div className="grid gap-6 md:grid-cols-2">
            <label
              className="grid gap-2 text-sm text-slate-300"
              htmlFor="demand-deadline"
            >
              期望时间
              <input
                id="demand-deadline"
                value={deadline}
                onChange={(event) => setDeadline(event.target.value)}
                className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-slate-100"
                placeholder="例如：2026年10月前"
              />
            </label>
            <label
              className="grid gap-2 text-sm text-slate-300"
              htmlFor="demand-contact"
            >
              联系信息
              <input
                id="demand-contact"
                required
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-slate-100"
                placeholder="邮箱或其他可联系渠道"
              />
            </label>
          </div>
          <label
            className="grid gap-2 text-sm text-slate-300"
            htmlFor="demand-license"
          >
            合规与许可要求
            <textarea
              id="demand-license"
              required
              value={license}
              onChange={(event) => setLicense(event.target.value)}
              className="min-h-28 rounded-2xl border border-white/10 bg-[#07131F] p-4 text-slate-100"
              placeholder="数据来源、允许用途、隐私、地域或跨境要求"
            />
          </label>
          <label
            className="grid gap-2 text-sm text-slate-300"
            htmlFor="demand-contact-method"
          >
            希望如何对接
            <select
              id="demand-contact-method"
              required
              value={contactMethod}
              onChange={(event) => setContactMethod(event.target.value)}
              className="min-h-12 rounded-2xl border border-white/10 bg-[#07131F] px-4 text-slate-100"
            >
              <option value="">请选择对接方式</option>
              <option value="先由平台核对后联系">先由平台核对后联系</option>
              <option value="进入硬件与厂商咨询">进入硬件与厂商咨询</option>
            </select>
          </label>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="submit"
            className="min-h-12 rounded-full bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            保存需求说明
          </button>
          <button
            type="button"
            onClick={saveDraft}
            className="min-h-12 rounded-full border border-white/10 px-6 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
          >
            保存草稿
          </button>
        </div>
        {notice && (
          <p
            role="status"
            className="mt-6 rounded-2xl border border-[#14D1A0]/18 bg-[#14D1A0]/6 p-4 text-sm leading-7 text-slate-300"
          >
            {notice}
          </p>
        )}
        {savedStatus && (
          <section className="mt-6 rounded-[24px] border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs text-slate-500">当前保存结果</p>
            <h2 className="mt-2 text-lg font-semibold text-slate-100">
              {savedStatus}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              对接方式：{contactMethod}
              。这份说明仍未公开，也没有发送给数据方或厂商。
            </p>
            <button
              type="button"
              onClick={() => onNavigate("/capabilities/datasets/campus-needs")}
              className="mt-5 min-h-11 rounded-full border border-white/10 px-5 text-sm text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#14D1A0]"
            >
              返回需求说明
            </button>
          </section>
        )}
      </form>
    </div>
  );
}
