import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { hardwareCatalogForRoute, allHardwareCatalogProducts } from "../data/hardwareCatalogApi";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
};

type ConsultationStatus = "WAITING_ASSESSMENT" | "RELIABILITY_ASSESSED" | "CHANGES_REQUESTED" | "ARCHIVED";
type LocalConsultationReceipt = {
  id: string;
  targetName: string;
  targetRoute: string;
  targetVersion: string;
  scenario: string;
  subjectType: string;
  budgetRange: string;
  timeline: string;
  opaqueGrantRef: string;
  status: ConsultationStatus;
  externalDeliveryStatus: "NOT_SENT_TO_VENDOR";
  createdAt: string;
};

const statusCopy: Record<ConsultationStatus, { title: string; body: string }> = {
  WAITING_ASSESSMENT: {
    title: "已进入平台本地评估",
    body: "运营会先核对联系方式授权、需求完整度、主体真实性和是否重复提交。",
  },
  RELIABILITY_ASSESSED: {
    title: "已完成可靠性分级",
    body: "这一步只代表平台内部完成判断，不代表已经联系厂商。",
  },
  CHANGES_REQUESTED: {
    title: "需要补充信息",
    body: "请补充场地、预算、时间或主体说明后再继续处理。",
  },
  ARCHIVED: {
    title: "已归档",
    body: "归档记录可追溯，但不会继续进入厂商或外部沟通。",
  },
};

const consultationStorageKey = "argiai-v8-hardware-consultations";

function readRecords(): LocalConsultationReceipt[] {
  try {
    return JSON.parse(window.sessionStorage.getItem(consultationStorageKey) ?? "[]");
  } catch {
    return [];
  }
}

export default function HardwareConsultationPage({ config, onNavigate }: Props) {
  const returnRoute = window.sessionStorage.getItem("argiai-v8-hardware-consult-return") ?? "/hardware/products/unitree-g1";
  const target = hardwareCatalogForRoute(returnRoute) ?? allHardwareCatalogProducts()[0];
  const [scenario, setScenario] = useState("高校机器人实验室希望判断是否适合引入人形机器人做课程和开放实验。");
  const [subjectType, setSubjectType] = useState("高校实验室");
  const [budgetRange, setBudgetRange] = useState("50万以内");
  const [timeline, setTimeline] = useState("三个月内完成选型");
  const [contactGrant, setContactGrant] = useState(true);
  const [message, setMessage] = useState("");
  const [latest, setLatest] = useState<LocalConsultationReceipt | null>(() => {
    const records = readRecords().filter((record) => record.targetRoute === target.route);
    return records[0] ?? null;
  });

  const opaqueGrantRef = useMemo(() => `contact-grant:${target.slug}:local-preview`, [target.slug]);

  const submit = () => {
    if (!contactGrant) {
      setMessage("请先确认联系方式授权。当前不会保存真实联系方式，只记录本次用途的不透明授权引用。");
      return;
    }
    if (scenario.trim().length < 20) {
      setMessage("请把需求场景写得再具体一点，至少说明使用对象、场景和希望判断的问题。");
      return;
    }
    const records = readRecords();
    if (records.some((record) => record.targetRoute === target.route && record.status !== "ARCHIVED")) {
      setMessage("同一对象已有未归档咨询，请先查看原记录。");
      setLatest(records.find((record) => record.targetRoute === target.route && record.status !== "ARCHIVED") ?? null);
      return;
    }
    const next: LocalConsultationReceipt = {
      id: `hardware-consult-${Date.now()}`,
      targetName: target.name,
      targetRoute: target.route,
      targetVersion: `${target.slug} · ${target.updatedAtLabel}`,
      scenario: scenario.trim(),
      subjectType,
      budgetRange,
      timeline,
      opaqueGrantRef,
      status: "WAITING_ASSESSMENT",
      externalDeliveryStatus: "NOT_SENT_TO_VENDOR",
      createdAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(consultationStorageKey, JSON.stringify([next, ...records]));
    setLatest(next);
    setMessage("已生成本地咨询记录，尚未发送给厂商或外部人员。");
  };

  const clearLocal = () => {
    const records = readRecords().filter((record) => record.id !== latest?.id);
    window.sessionStorage.setItem(consultationStorageKey, JSON.stringify(records));
    setLatest(null);
    setMessage("已清除本地预览记录，可重新提交。");
  };

  return (
    <div data-skip-product-interaction className="mx-auto max-w-7xl pb-16">
      <button
        type="button"
        onClick={() => onNavigate(target.route)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        返回产品详情
      </button>

      <header className="overflow-hidden rounded-[30px] border border-white/8 bg-[radial-gradient(circle_at_80%_15%,rgba(20,209,160,.18),transparent_34%),linear-gradient(145deg,#07111d,#02060a)] p-6 md:p-10">
        <p className="text-xs font-medium tracking-[.16em] text-[#14D1A0]">{config.eyebrow}</p>
        <h1 className="mt-4 text-3xl font-semibold leading-tight text-white md:text-5xl">{config.title}</h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
          围绕一个固定产品或方案提交最小咨询。当前只生成平台本地回执，不保存真实联系方式，不发送厂商，也不形成报价、合同或交易。
        </p>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            ["咨询对象", target.name],
            ["固定版本", `${target.slug} · ${target.materialAsOf}`],
            ["处理结果", "NOT_SENT_TO_VENDOR"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-2 text-sm leading-6 text-slate-200">{value}</p>
            </div>
          ))}
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="space-y-6">
          <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
            <div className="flex items-center gap-2 text-[#14D1A0]">
              <FileText size={18} aria-hidden="true" />
              <span className="text-xs">需求信息</span>
            </div>
            <h2 className="mt-3 text-2xl font-semibold text-white">先让平台知道你要判断什么</h2>
            <label className="mt-6 block text-sm text-slate-300" htmlFor="hardware-consult-scenario">需求场景</label>
            <textarea
              id="hardware-consult-scenario"
              aria-label="需求场景"
              value={scenario}
              onChange={(event) => setScenario(event.target.value)}
              className="mt-2 min-h-[130px] w-full rounded-2xl border border-white/10 bg-black/25 p-4 text-sm leading-7 text-slate-100 outline-none focus:border-[#14D1A0]/45"
            />
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <label className="text-sm text-slate-300">主体类型
                <select aria-label="主体类型" value={subjectType} onChange={(event) => setSubjectType(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#06101A] px-3 text-sm text-slate-100">
                  <option>高校实验室</option>
                  <option>企业项目组</option>
                  <option>个人开发者</option>
                  <option>OPC团队</option>
                </select>
              </label>
              <label className="text-sm text-slate-300">预算范围（可选）
                <select aria-label="预算范围" value={budgetRange} onChange={(event) => setBudgetRange(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#06101A] px-3 text-sm text-slate-100">
                  <option>待定</option>
                  <option>10万以内</option>
                  <option>50万以内</option>
                  <option>100万以内</option>
                  <option>需要分阶段评估</option>
                </select>
              </label>
              <label className="text-sm text-slate-300">时间计划（可选）
                <select aria-label="时间计划" value={timeline} onChange={(event) => setTimeline(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#06101A] px-3 text-sm text-slate-100">
                  <option>待定</option>
                  <option>一个月内了解</option>
                  <option>三个月内完成选型</option>
                  <option>半年内规划建设</option>
                </select>
              </label>
            </div>
          </section>

          <section className="rounded-3xl border border-white/8 bg-white/3 p-6">
            <div className="flex items-center gap-2 text-[#14D1A0]">
              <ShieldCheck size={18} aria-hidden="true" />
              <span className="text-xs">联系方式授权</span>
            </div>
            <h2 className="mt-3 text-2xl font-semibold text-white">只记录本次用途的不透明引用</h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              本次咨询不会保存手机号、微信、邮箱或附件正文；只保存一条用于本次用途的授权引用。撤销授权后，后续处理会停止。
            </p>
            <label className="mt-5 flex cursor-pointer gap-3 rounded-2xl border border-white/8 bg-black/15 p-4 text-sm leading-6 text-slate-300">
              <input
                type="checkbox"
                aria-label="允许本次咨询使用联系方式授权引用"
                checked={contactGrant}
                onChange={(event) => setContactGrant(event.target.checked)}
                className="mt-1 h-4 w-4 accent-[#14D1A0]"
              />
              <span>允许本次咨询使用个人中心中的联系方式授权引用：{opaqueGrantRef}</span>
            </label>
            <button
              type="button"
              onClick={submit}
              className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#010409] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
            >
              <ClipboardCheck size={17} aria-hidden="true" />
              生成本地咨询回执
            </button>
            {message && <p role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-sm leading-6 text-[#7DECCF]">{message}</p>}
          </section>
        </main>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-3xl border border-white/8 bg-white/3 p-5">
            <h2 className="text-lg font-semibold text-white">本地状态</h2>
            {latest ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#7DECCF]"><CheckCircle2 size={16} aria-hidden="true" />{statusCopy[latest.status].title}</div>
                  <p className="mt-3 text-xs leading-6 text-slate-300">{statusCopy[latest.status].body}</p>
                </div>
                <dl className="space-y-3 text-sm">
                  <div><dt className="text-slate-500">回执编号</dt><dd className="mt-1 text-slate-200">{latest.id}</dd></div>
                  <div><dt className="text-slate-500">外部发送</dt><dd className="mt-1 text-[#F6C177]">{latest.externalDeliveryStatus}</dd></div>
                  <div><dt className="text-slate-500">处理说明</dt><dd className="mt-1 leading-6 text-slate-300">没有真实外部回执前，只显示平台本地处理结果，不展示厂商处理阶段。</dd></div>
                </dl>
                <button type="button" onClick={clearLocal} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#F6C177]/35 hover:text-white">
                  <RotateCcw size={15} aria-hidden="true" />
                  清除本地预览记录
                </button>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-7 text-slate-400">提交后这里会显示本地咨询编号、对象版本和外部发送状态。</p>
            )}
          </section>
          <section className="rounded-3xl border border-white/8 bg-white/3 p-5 text-xs leading-6 text-slate-500">
            运营处理只允许可靠性评估、补件或归档。需要真实外部回执的后续进展，本地候选不会模拟。
          </section>
        </aside>
      </div>
    </div>
  );
}
