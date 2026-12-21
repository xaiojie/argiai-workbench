import React from "react";

export interface PresetAvatar {
  id: string;
  label: string;
  bg: string;
  render: () => React.ReactNode;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: "preset:argi-bot",
    label: "阿吉机器人",
    bg: "linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-bot" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#9333EA" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-bot)" />
        <rect x="16" y="21" width="32" height="24" rx="10" fill="#fff" fillOpacity="0.95" />
        <circle cx="26" cy="33" r="3.5" fill="#4F46E5" />
        <circle cx="38" cy="33" r="3.5" fill="#4F46E5" />
        <path d="M27 39.5c2.2 1.8 7.8 1.8 10 0" stroke="#7C3AED" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <line x1="32" y1="13" x2="32" y2="21" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="12" r="3" fill="#FDE047" />
      </svg>
    ),
  },
  {
    id: "preset:aurora",
    label: "极光几何",
    bg: "linear-gradient(135deg, #0EA5E9 0%, #7C3AED 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-au" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-au)" />
        <circle cx="32" cy="24" r="10" fill="#fff" fillOpacity="0.92" />
        <path d="M16 52c2.5-10 10-15 16-15s13.5 5 16 15" fill="#fff" fillOpacity="0.88" />
      </svg>
    ),
  },
  {
    id: "preset:emerald",
    label: "翡翠星云",
    bg: "linear-gradient(135deg, #10B981 0%, #0D9488 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-em" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-em)" />
        <circle cx="48" cy="16" r="12" fill="#A7F3D0" fillOpacity="0.28" />
        <path d="M32 14l4.5 11.5L48 30l-11.5 4.5L32 46l-4.5-11.5L16 30l11.5-4.5z" fill="#fff" fillOpacity="0.95" />
      </svg>
    ),
  },
  {
    id: "preset:sunset",
    label: "日落暖橘",
    bg: "linear-gradient(135deg, #F59E0B 0%, #EC4899 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-sun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-sun)" />
        <circle cx="32" cy="27" r="11" fill="#FEF3C7" />
        <path d="M8 50 Q22 36 36 46 T64 44 L64 64 L8 64 Z" fill="#fff" fillOpacity="0.35" />
        <path d="M0 54 Q20 42 40 52 T64 50 L64 64 L0 64 Z" fill="#fff" fillOpacity="0.65" />
      </svg>
    ),
  },
  {
    id: "preset:cyber",
    label: "深空极客",
    bg: "linear-gradient(135deg, #0F172A 0%, #312E81 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-cy" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#3730A3" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-cy)" />
        <polygon points="32,12 50,22 50,42 32,52 14,42 14,22" fill="none" stroke="#38BDF8" strokeWidth="2.8" />
        <polygon points="32,20 42,26 42,38 32,44 22,38 22,26" fill="#818CF8" fillOpacity="0.85" />
      </svg>
    ),
  },
  {
    id: "preset:cat",
    label: "灵感萌猫",
    bg: "linear-gradient(135deg, #FB7185 0%, #F97316 100%)",
    render: () => (
      <svg viewBox="0 0 64 64" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="c-av-cat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#c-av-cat)" />
        <path d="M18 22l4-10 8 7h4l8-7 4 10c2 3 3 7 3 11 0 10-8 17-17 17s-17-7-17-17c0-4 1-8 3-11z" fill="#fff" fillOpacity="0.95" />
        <circle cx="26" cy="34" r="2.8" fill="#1E293B" />
        <circle cx="38" cy="34" r="2.8" fill="#1E293B" />
        <polygon points="32,37 29.5,40 34.5,40" fill="#FB7185" />
      </svg>
    ),
  },
];

export function UserAvatar({
  name = "A",
  avatarUrl = "",
  avatarColor = "#7C3AED",
  size = 28,
  radius = "999px",
}: {
  name?: string;
  avatarUrl?: string;
  avatarColor?: string;
  size?: number;
  radius?: string;
}) {
  const initial = (name || "A").trim().slice(0, 1).toUpperCase();
  const preset = PRESET_AVATARS.find((p) => p.id === avatarUrl);
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
        fontWeight: 700,
        fontSize: Math.max(11, Math.round(size * 0.42)),
        color: "#fff",
        background: preset ? preset.bg : avatarUrl ? "#f1f5f9" : avatarColor || "#7C3AED",
      }}
    >
      {preset ? (
        preset.render()
      ) : avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        initial
      )}
    </span>
  );
}
