import React from "react";
import { ChevronRight, Layers } from "lucide-react";

// ─── Shared Types ─────────────────────────────────────────────────────────────

export type NavId =
  | "home"
  | "community"
  | "learning"
  | "capabilities"
  | "creation"
  | "hardware"
  | "profile";

export type LoginState = "out" | "in";

export type Lang = "zh" | "en";

// ─── Status Badge ─────────────────────────────────────────────────────────────

export const StatusBadge = ({
  status,
  label,
}: {
  status: string;
  label: string;
}) => {
  const variants: Record<string, string> = {
    registration: "bg-[#14D1A0]/15 text-[#14D1A0] border border-[#14D1A0]/30",
    upcoming: "bg-[#60a5fa]/15 text-[#60a5fa] border border-[#60a5fa]/30",
    ended: "bg-white/5 text-slate-500 border border-white/10",
    available: "bg-[#14D1A0]/15 text-[#14D1A0] border border-[#14D1A0]/30",
    trial: "bg-orange-400/15 text-orange-400 border border-orange-400/30",
    planned: "bg-white/5 text-slate-600 border border-white/8",
  };
  return (
    <span
      className={`text-[10px] font-medium px-2.5 py-1 rounded-full ${variants[status] ?? variants.planned}`}
    >
      {label}
    </span>
  );
};

// ─── Section Header ───────────────────────────────────────────────────────────

export const SectionHeader = ({
  title,
  subtitle,
  moreText = "查看更多",
  onMore,
}: {
  title: string;
  subtitle?: string;
  moreText?: string;
  onMore?: () => void;
}) => (
  <div className="flex items-end justify-between mb-6">
    <div>
      <h2 className="text-2xl font-display font-bold text-slate-100 tracking-tight">
        {title}
      </h2>
      {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
    </div>
    <button
      onClick={onMore}
      className="argi-action flex items-center gap-1 px-3 text-xs text-[#14D1A0] hover:bg-[#14D1A0]/8"
    >
      {moreText}
      <ChevronRight size={14} aria-hidden="true" />
    </button>
  </div>
);

// ─── Secondary Nav ───────────────────────────────────────────────────────────

export interface SecondaryTab {
  id: string;
  label: string;
}

export const SecondaryNav = ({
  tabs,
  active,
  onChange,
}: {
  tabs: SecondaryTab[];
  active: string;
  onChange: (id: string) => void;
}) => (
  <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar border-b border-white/6 mb-10">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        onClick={() => onChange(tab.id)}
        className={`shrink-0 px-5 py-3 text-xs border-b-2 argi-transition -mb-px ${
          active === tab.id
            ? "text-[#14D1A0] border-[#14D1A0]"
            : "text-slate-600 border-transparent hover:text-slate-400 hover:border-white/15"
        }`}
      >
        {tab.label}
      </button>
    ))}
  </div>
);

// ─── Coming Soon Placeholder ──────────────────────────────────────────────────

export const ComingSoon = ({ name }: { name: string }) => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
    <div className="w-16 h-16 rounded-3xl bg-white/4 flex items-center justify-center border border-white/8">
      <Layers size={26} className="text-[#14D1A0]/40" />
    </div>
    <p className="text-slate-400 font-mono text-sm">{name} 正在建设中</p>
    <p className="text-slate-700 text-xs">即将上线，敬请期待</p>
  </div>
);
