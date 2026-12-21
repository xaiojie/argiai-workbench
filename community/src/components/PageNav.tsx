import React, { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, ChevronRight } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface L4Item {
  id: string;
  label: string;
}

export interface L3Item {
  id: string;
  label: string;
  icon?: React.ReactNode;
  desc?: string;
  children?: L4Item[];
}

export interface PageNavTab {
  id: string;
  label: string;
  children?: L3Item[];  // L3 dropdown items
}

// ─── PageNav ──────────────────────────────────────────────────────────────────

export const PageNav = ({
  tabs,
  active,
  activeSub,
  onChange,
  onSubChange,
}: {
  tabs: PageNavTab[];
  active: string;
  activeSub?: { tabId: string; l3Id: string; l4Id?: string } | null;
  onChange: (tabId: string) => void;
  onSubChange?: (tabId: string, l3Id: string, l4Id?: string) => void;
}) => {
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>();

  const handleTabEnter = useCallback((id: string) => {
    clearTimeout(leaveTimer.current);
    const tab = tabs.find((t) => t.id === id);
    if (tab?.children?.length) setHoveredTab(id);
  }, [tabs]);

  const handleLeave = useCallback(() => {
    leaveTimer.current = setTimeout(() => setHoveredTab(null), 180);
  }, []);

  const handleDropdownEnter = useCallback(() => {
    clearTimeout(leaveTimer.current);
  }, []);

  const handleSelect = (tabId: string, l3Id: string, l4Id?: string) => {
    onChange(tabId);
    onSubChange?.(tabId, l3Id, l4Id);
    setHoveredTab(null);
  };

  const hoveredTabData = tabs.find((t) => t.id === hoveredTab);

  return (
    <div className="relative mb-10">
      {/* ── L2 Tab bar ── */}
      <div className="flex max-w-full items-center gap-0.5 overflow-x-auto border-b border-white/6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab) => {
          const isActive = active === tab.id;
          const hasChildren = !!tab.children?.length;
          return (
            <button
              key={tab.id}
              onClick={() => { onChange(tab.id); onSubChange?.(tab.id, "", undefined); }}
              onMouseEnter={() => handleTabEnter(tab.id)}
              onMouseLeave={handleLeave}
              className={`group relative shrink-0 flex items-center gap-1 px-5 py-3 text-xs border-b-2 argi-transition -mb-px ${
                isActive
                  ? "text-[#14D1A0] border-[#14D1A0]"
                  : "text-slate-600 border-transparent hover:text-slate-400 hover:border-white/15"
              }`}
            >
              {tab.label}
              {hasChildren && (
                <ChevronDown
                  size={10}
                  className={`transition-transform duration-200 ${hoveredTab === tab.id ? "rotate-180 text-[#14D1A0]" : "text-slate-700"}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ── Active sub-filter pill ── */}
      {activeSub?.l3Id && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 mt-3"
        >
          <span className="text-[10px] text-slate-600 font-mono">筛选：</span>
          <span className="flex items-center gap-1.5 text-[10px] px-3 py-1 rounded-full bg-[#14D1A0]/12 text-[#14D1A0] border border-[#14D1A0]/25">
            {tabs.find((t) => t.id === activeSub.tabId)?.children?.find((s) => s.id === activeSub.l3Id)?.label}
            {activeSub.l4Id && (
              <>
                <ChevronRight size={9} />
                {tabs.find((t) => t.id === activeSub.tabId)?.children?.find((s) => s.id === activeSub.l3Id)?.children?.find((s4) => s4.id === activeSub.l4Id)?.label}
              </>
            )}
            <button
              onClick={() => onSubChange?.(activeSub.tabId, "", undefined)}
              className="ml-1 text-[#14D1A0]/60 hover:text-[#14D1A0] transition-colors"
            >
              ×
            </button>
          </span>
        </motion.div>
      )}

      {/* ── L3/L4 Dropdown ── */}
      <AnimatePresence>
        {hoveredTab && hoveredTabData?.children?.length && (
          <motion.div
            key={hoveredTab}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            onMouseEnter={handleDropdownEnter}
            onMouseLeave={handleLeave}
            className="absolute top-full left-0 z-50 mt-0.5 w-full min-w-[480px] max-w-3xl rounded-2xl border border-white/10 bg-[#010409]/95 backdrop-blur-2xl shadow-[0_16px_64px_rgba(0,0,0,0.7)] overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-3 border-b border-white/5 flex items-center gap-2">
              <div className="w-1 h-3 rounded-full bg-[#14D1A0] shadow-[0_0_6px_#14D1A0]" />
              <span className="text-[9px] text-slate-600 uppercase tracking-widest">
                {hoveredTabData.label}
              </span>
            </div>

            {/* L3/L4 grid */}
            <div
              className="p-4 grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${Math.min(hoveredTabData.children.length, 4)}, 1fr)`,
              }}
            >
              {hoveredTabData.children.map((l3) => (
                <div key={l3.id} className="group/col">
                  {/* L3 item */}
                  <button
                    onClick={() => handleSelect(hoveredTab, l3.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl argi-transition hover:bg-white/5 ${
                      activeSub?.tabId === hoveredTab && activeSub?.l3Id === l3.id
                        ? "bg-[#14D1A0]/8 text-[#14D1A0]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {l3.icon && (
                        <span className="text-[#14D1A0]/60 shrink-0">{l3.icon}</span>
                      )}
                      <span className="text-xs font-semibold text-slate-300 group-hover/col:text-slate-100 transition-colors">
                        {l3.label}
                      </span>
                    </div>
                    {l3.desc && (
                      <p className="text-[10px] text-slate-600 leading-relaxed pl-0">
                        {l3.desc}
                      </p>
                    )}
                  </button>

                  {/* L4 items */}
                  {l3.children && l3.children.length > 0 && (
                    <div className="pl-3 pb-2 space-y-0.5">
                      {l3.children.map((l4) => (
                        <button
                          key={l4.id}
                          onClick={() => handleSelect(hoveredTab, l3.id, l4.id)}
                          className={`w-full text-left flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] argi-transition hover:bg-white/5 ${
                            activeSub?.l4Id === l4.id
                              ? "text-[#14D1A0]"
                              : "text-slate-600 hover:text-slate-400"
                          }`}
                        >
                          <span className="w-1 h-1 rounded-full bg-white/15 shrink-0" />
                          {l4.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
