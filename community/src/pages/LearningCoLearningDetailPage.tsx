import React, { useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  MessageCircle,
  Users,
} from "lucide-react";
import type { V2PageConfig } from "../data/v2PageCatalog";

type Props = { config: V2PageConfig; onNavigate: (path: string) => void };

const ROUTE_MAP: Record<
  string,
  {
    sourceKind: "课程" | "训练营";
    sourceTitle: string;
    sourceRoute: string;
    schedule: string[];
    takeaways: string[];
  }
> = {
  "/learning/co-learning/datawhale-llm": {
    sourceKind: "课程",
    sourceTitle: "零基础搭建你的第一个AI Agent",
    sourceRoute: "/learning/courses/prompt-engineering",
    schedule: [
      "认识课程与准备实践工具",
      "拆解一个真实任务并交流方案",
      "完成小作品并自愿分享问题",
      "复盘过程，决定是否保存到个人学习记录",
    ],
    takeaways: [
      "与同学交流课程中的真实问题",
      "获得发起人整理的共学提醒与资料",
      "自愿保留自己的实践作品和学习记录",
    ],
  },
  "/learning/co-learning/pumpkin-book": {
    sourceKind: "课程",
    sourceTitle: "AI产品从想法到首个可用版本",
    sourceRoute: "/learning/courses/d2l",
    schedule: [
      "带着一个真实用户问题加入",
      "共同拆解对象、行动与结果",
      "交换原型与判断依据",
      "整理复盘与下一步",
    ],
    takeaways: [
      "获得同伴对真实问题的反馈",
      "完成一条可说明的产品链路",
      "自愿保留自己的原型与复盘",
    ],
  },
  "/learning/co-learning/robotics": {
    sourceKind: "课程",
    sourceTitle: "具身智能与机器人入门导览",
    sourceRoute: "/learning/courses/hung-yi-lee-ml",
    schedule: [
      "确认资料主题与设备边界",
      "共读本体、感知与控制资料",
      "交流仿真和开发资源",
      "整理个人继续学习清单",
    ],
    takeaways: [
      "理解公开资料适用的设备和版本",
      "和同伴交换可靠学习资源",
      "形成个人可继续使用的资料清单",
    ],
  },
  "/learning/co-learning/embodied-7d": {
    sourceKind: "训练营",
    sourceTitle: "具身智能7日入门实践",
    sourceRoute: "/learning/bootcamps/paddle-dl",
    schedule: [
      "确认营期目标、工具和设备边界",
      "交流公开资料与仿真配置问题",
      "围绕小型任务分享过程和问题",
      "整理实践记录并决定是否保留到个人学习记录",
    ],
    takeaways: [
      "获得与当前营期对应的提醒和资料",
      "与同期参与者交流实践问题",
      "自愿整理自己的仿真任务与复盘",
    ],
  },
};

export default function LearningCoLearningDetailPage({
  config,
  onNavigate,
}: Props) {
  const item = config.item!;
  const profile = ROUTE_MAP[config.route] ?? {
    sourceKind: "课程" as const,
    sourceTitle: "关联课程",
    sourceRoute: "/learning/courses",
    schedule: [
      "了解主题和参与方式",
      "围绕内容交流问题",
      "自愿完成实践",
      "整理个人记录",
    ],
    takeaways: [
      "与同伴交流学习问题",
      "获得与主题相关的资料",
      "自愿保存个人学习记录",
    ],
  };
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const conversationBindingId =
    config.route === "/learning/co-learning/datawhale-llm"
      ? "bind-course-first-agent"
      : "";

  return (
    <div className="mx-auto max-w-[1240px] pb-20">
      <button
        type="button"
        data-skip-product-interaction
        onClick={() => onNavigate(profile.sourceRoute)}
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-slate-500 hover:bg-white/5 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        返回{profile.sourceKind}详情
      </button>
      <article className="overflow-hidden rounded-[34px] border border-white/8 bg-[#06101A] shadow-[0_30px_90px_rgba(0,0,0,.28)]">
        <header className="grid border-b border-white/8 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
          <div className="p-7 md:p-11 lg:p-14">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#14D1A0]">
              <span>AI 学习 · {profile.sourceKind}共学</span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className="text-slate-400">{item.statusLabel}</span>
            </div>
            <h1 className="mt-6 max-w-4xl text-pretty text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-100 md:text-6xl">
              {item.title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 md:text-lg">
              {item.summary}
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col justify-end bg-[radial-gradient(circle_at_top_right,rgba(20,209,160,.18),transparent_48%),linear-gradient(155deg,#081B24,#03080D)] p-7 md:p-10">
            <p className="text-xs text-slate-500">围绕{profile.sourceKind}</p>
            <h2 className="mt-3 text-2xl font-semibold leading-9 text-slate-100">
              {profile.sourceTitle}
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              共学是{profile.sourceKind}的可选参与方式。你可以先查看
              {profile.sourceKind}，再决定是否加入。
            </p>
            <button
              type="button"
              data-skip-product-interaction
              onClick={() => onNavigate(profile.sourceRoute)}
              className="mt-7 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl border border-[#14D1A0]/30 px-4 text-sm font-medium text-[#14D1A0] hover:bg-[#14D1A0]/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
            >
              <BookOpen size={15} aria-hidden="true" />
              查看关联{profile.sourceKind}
            </button>
          </div>
        </header>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 p-6 md:p-10 lg:p-12">
            <section
              aria-labelledby="colearning-value"
              className="border-b border-white/8 pb-12"
            >
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <Users size={19} aria-hidden="true" />
                <span className="text-xs">一起学习</span>
              </div>
              <h2
                id="colearning-value"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                在这里可以做什么
              </h2>
              <div className="mt-7 grid gap-4 md:grid-cols-3">
                {profile.takeaways.map((takeaway) => (
                  <div
                    key={takeaway}
                    className="rounded-[22px] border border-white/8 bg-white/[0.035] p-5"
                  >
                    <CheckCircle2
                      size={18}
                      aria-hidden="true"
                      className="text-[#14D1A0]"
                    />
                    <p className="mt-4 text-sm leading-7 text-slate-200">
                      {takeaway}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section
              aria-labelledby="colearning-schedule"
              className="border-b border-white/8 py-12"
            >
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <CalendarDays size={19} aria-hidden="true" />
                <span className="text-xs">共学安排</span>
              </div>
              <h2
                id="colearning-schedule"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                参与过程
              </h2>
              <ol className="mt-7 space-y-3">
                {profile.schedule.map((step, index) => (
                  <li
                    key={step}
                    className="grid gap-3 rounded-[22px] border border-white/8 bg-white/[0.028] p-5 sm:grid-cols-[44px_minmax(0,1fr)]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#14D1A0]/25 bg-[#14D1A0]/8 text-xs font-medium text-[#14D1A0]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <p className="self-center text-sm leading-7 text-slate-200">
                      {step}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
            <section aria-labelledby="colearning-choice" className="pt-12">
              <div className="flex items-center gap-3 text-[#14D1A0]">
                <MessageCircle size={19} aria-hidden="true" />
                <span className="text-xs">参与选择</span>
              </div>
              <h2
                id="colearning-choice"
                className="mt-3 text-pretty text-3xl font-semibold text-slate-100"
              >
                按自己的方式参与
              </h2>
              <div className="mt-7 rounded-[24px] border border-white/8 bg-white/[0.028] p-6">
                <p className="text-sm leading-7 text-slate-300">
                  提问、交流、作业和作品分享均为自愿。学习记录默认只对本人可见；公开作品或用于其他场景时，需要你另行同意。
                </p>
              </div>
            </section>
          </div>
          <aside className="border-t border-white/8 bg-[#040B12] p-6 lg:border-l lg:border-t-0 lg:p-7">
            <div className="lg:sticky lg:top-24">
              <p className="text-xs text-slate-500">发起方</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100">
                {item.provider}
              </h2>
              <p className="mt-4 text-sm leading-7 text-slate-400">
                {item.summary}
              </p>
              <button
                type="button"
                data-skip-product-interaction
                onClick={() =>
                  setNotice(
                    "当前共学申请尚未开放。开放后，这里会显示参与条件、时间和申请结果。",
                  )
                }
                className="mt-7 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#14D1A0] px-5 text-sm font-semibold text-[#02130F] hover:bg-[#35E4B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                查看加入方式
              </button>
              {conversationBindingId && (
                <button
                  type="button"
                  data-skip-product-interaction
                  onClick={() => onNavigate(`/community/messages/${conversationBindingId}`)}
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
                >
                  <MessageCircle size={15} aria-hidden="true" />
                  进入共学群
                </button>
              )}
              <button
                type="button"
                data-skip-product-interaction
                aria-pressed={saved}
                onClick={() => {
                  setSaved((value) => !value);
                  setNotice(
                    saved ? "已取消收藏。" : "已收藏，可从个人中心继续查看。",
                  );
                }}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm text-slate-300 hover:border-[#14D1A0]/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                <Bookmark
                  size={15}
                  fill={saved ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {saved ? "已收藏" : "收藏共学"}
              </button>
              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-4 rounded-2xl border border-[#14D1A0]/20 bg-[#14D1A0]/8 p-4 text-xs leading-6 text-[#7DECCF]"
                >
                  {notice}
                </div>
              )}
              <button
                type="button"
                data-skip-product-interaction
                onClick={() => onNavigate(profile.sourceRoute)}
                className="mt-7 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/8 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                返回{profile.sourceKind}详情
              </button>
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
