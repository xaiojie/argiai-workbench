import React from "react";
import deepseekSvg from "../assets/brands/deepseek.svg";
import kimiSvg from "../assets/brands/kimi.svg";
import doubaoSvg from "../assets/brands/doubao.svg";
import cursorSvg from "../assets/brands/cursor.svg";
import notebooklmSvg from "../assets/brands/notebooklm.svg";
import comfyuiSvg from "../assets/brands/comfyui.svg";
import jimengSvg from "../assets/brands/jimeng.svg";
import klingSvg from "../assets/brands/kling.svg";
import claudeSvg from "../assets/brands/claude.svg";
import openaiSvg from "../assets/brands/openai.svg";
import geminiSvg from "../assets/brands/gemini.svg";
import qwenSvg from "../assets/brands/qwen.svg";
import zhipuSvg from "../assets/brands/zhipu.svg";
import difySvg from "../assets/brands/dify.svg";
import n8nSvg from "../assets/brands/n8n.svg";
import cozeSvg from "../assets/brands/coze.svg";
import midjourneySvg from "../assets/brands/midjourney.svg";
import runwaySvg from "../assets/brands/runway.svg";
import sunoSvg from "../assets/brands/suno.svg";
import perplexitySvg from "../assets/brands/perplexity.svg";
import ollamaSvg from "../assets/brands/ollama.svg";
import huggingfaceSvg from "../assets/brands/huggingface.svg";
import mcpSvg from "../assets/brands/mcp.svg";
import githubSvg from "../assets/brands/github.svg";
import notionSvg from "../assets/brands/notion.svg";
import pythonSvg from "../assets/brands/python.svg";
import dockerSvg from "../assets/brands/docker.svg";
import feishuSvg from "../assets/brands/feishu.svg";
import odooSvg from "../assets/brands/odoo.svg";
import volcengineSvg from "../assets/brands/volcengine.svg";

export interface ToolBrandMeta {
  id: string;
  label: string;
  src: string;
  /** Render on a subtle crisp light pill so dark-ink marks remain legible on dark imagery */
  lightPill?: boolean;
}

const TOOL_BRANDS: Array<{ keys: string[]; meta: ToolBrandMeta }> = [
  { keys: ["deepseek"], meta: { id: "deepseek", label: "DeepSeek", src: deepseekSvg } },
  { keys: ["kimi", "moonshot"], meta: { id: "kimi", label: "Kimi", src: kimiSvg, lightPill: true } },
  { keys: ["doubao", "豆包"], meta: { id: "doubao", label: "豆包", src: doubaoSvg } },
  { keys: ["cursor"], meta: { id: "cursor", label: "Cursor", src: cursorSvg, lightPill: true } },
  { keys: ["notebooklm", "notebook lm"], meta: { id: "notebooklm", label: "NotebookLM", src: notebooklmSvg, lightPill: true } },
  { keys: ["comfyui", "comfy"], meta: { id: "comfyui", label: "ComfyUI", src: comfyuiSvg } },
  { keys: ["jimeng", "即梦"], meta: { id: "jimeng", label: "即梦", src: jimengSvg } },
  { keys: ["keling", "kling", "可灵"], meta: { id: "kling", label: "可灵", src: klingSvg } },
  { keys: ["claude", "anthropic"], meta: { id: "claude", label: "Claude", src: claudeSvg } },
  { keys: ["openai", "chatgpt", "gpt-4", "gpt-5"], meta: { id: "openai", label: "OpenAI", src: openaiSvg, lightPill: true } },
  { keys: ["gemini"], meta: { id: "gemini", label: "Gemini", src: geminiSvg } },
  { keys: ["qwen", "通义", "千问"], meta: { id: "qwen", label: "通义千问", src: qwenSvg } },
  { keys: ["zhipu", "智谱", "glm"], meta: { id: "zhipu", label: "智谱 GLM", src: zhipuSvg } },
  { keys: ["dify"], meta: { id: "dify", label: "Dify", src: difySvg } },
  { keys: ["n8n"], meta: { id: "n8n", label: "n8n", src: n8nSvg } },
  { keys: ["coze", "扣子"], meta: { id: "coze", label: "Coze", src: cozeSvg, lightPill: true } },
  { keys: ["midjourney"], meta: { id: "midjourney", label: "Midjourney", src: midjourneySvg, lightPill: true } },
  { keys: ["runway"], meta: { id: "runway", label: "Runway", src: runwaySvg, lightPill: true } },
  { keys: ["suno"], meta: { id: "suno", label: "Suno", src: sunoSvg, lightPill: true } },
  { keys: ["perplexity"], meta: { id: "perplexity", label: "Perplexity", src: perplexitySvg } },
  { keys: ["ollama"], meta: { id: "ollama", label: "Ollama", src: ollamaSvg, lightPill: true } },
  { keys: ["huggingface", "hugging face"], meta: { id: "huggingface", label: "Hugging Face", src: huggingfaceSvg } },
  { keys: ["mcp"], meta: { id: "mcp", label: "MCP", src: mcpSvg, lightPill: true } },
  { keys: ["github"], meta: { id: "github", label: "GitHub", src: githubSvg, lightPill: true } },
  { keys: ["notion"], meta: { id: "notion", label: "Notion", src: notionSvg, lightPill: true } },
  { keys: ["python"], meta: { id: "python", label: "Python", src: pythonSvg } },
  { keys: ["docker"], meta: { id: "docker", label: "Docker", src: dockerSvg } },
  { keys: ["feishu", "飞书"], meta: { id: "feishu", label: "飞书", src: feishuSvg } },
  { keys: ["odoo"], meta: { id: "odoo", label: "Odoo", src: odooSvg, lightPill: true } },
  { keys: ["火山", "volcengine"], meta: { id: "volcengine", label: "火山引擎", src: volcengineSvg } },
];

export function detectToolBrand(route = "", title = ""): ToolBrandMeta | null {
  const hay = `${route} ${title}`.toLowerCase();
  const hit = TOOL_BRANDS.find((b) => b.keys.some((k) => hay.includes(k)));
  return hit ? hit.meta : null;
}

export const ToolBrandBadge: React.FC<{
  route?: string;
  title?: string;
  size?: number;
  style?: React.CSSProperties;
}> = ({ route = "", title = "", size = 20, style }) => {
  const meta = detectToolBrand(route, title);
  if (!meta) return null;
  const box = size + 10;
  return (
    <span
      title={meta.label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: box,
        height: box,
        borderRadius: 10,
        background: meta.lightPill ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.92)",
        boxShadow: "0 2px 10px rgba(15, 23, 42, 0.22)",
        border: "1px solid rgba(255,255,255,0.65)",
        flexShrink: 0,
        ...style,
      }}
    >
      <img
        src={meta.src}
        alt={meta.label}
        width={size}
        height={size}
        style={{ width: size, height: size, objectFit: "contain", display: "block" }}
        draggable={false}
      />
    </span>
  );
};

/** Multi-bot gradient SVG role avatars (synced with Workbench & Admin) */
function resolveBotSpec(handle = "", senderType = "bot"): { from: string; to: string; glyph: string } {
  if (senderType === "cron") return { from: "#F59E0B", to: "#EA580C", glyph: "cron" };
  if (senderType === "system") return { from: "#6366F1", to: "#8B5CF6", glyph: "system" };
  const h = handle.toLowerCase().replace(/^@/, "");
  if (h.includes("argi") || h.includes("hermes") || h.includes("总控")) return { from: "#7C3AED", to: "#4F46E5", glyph: "argi" };
  if (h.includes("coder") || h.includes("研发") || h.includes("工程")) return { from: "#10B981", to: "#0D9488", glyph: "coder" };
  if (h.includes("analyst") || h.includes("分析") || h.includes("数据")) return { from: "#2563EB", to: "#06B6D4", glyph: "analyst" };
  if (h.includes("writer") || h.includes("文案") || h.includes("内容")) return { from: "#F97316", to: "#EC4899", glyph: "writer" };
  if (h.includes("ops") || h.includes("运营")) return { from: "#EC4899", to: "#8B5CF6", glyph: "ops" };
  return { from: "#7C3AED", to: "#6366F1", glyph: "default" };
}

export const BotRoleAvatar: React.FC<{
  handle?: string;
  name?: string;
  senderType?: string;
  size?: number;
}> = ({ handle = "", name = "", senderType = "bot", size = 18 }) => {
  const spec = resolveBotSpec(handle || name, senderType);
  const gid = `cmbot-${spec.glyph}-${(handle || name || "x").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}`;

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
      aria-label={name || handle || "AI 机器人"}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={spec.from} />
          <stop offset="100%" stopColor={spec.to} />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="18" fill={`url(#${gid})`} />
      {spec.glyph === "argi" && (
        <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8.5 25.5 25.5h-4.1l-1.4-3.6h-4l-1.4 3.6H10.5L18 8.5Z" fill="#fff" fillOpacity="0.2" />
          <circle cx="18" cy="17.5" r="2" fill="#fff" stroke="none" />
        </g>
      )}
      {spec.glyph === "coder" && (
        <g fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="13.5 13 9 18 13.5 23" />
          <polyline points="22.5 13 27 18 22.5 23" />
          <line x1="19.6" y1="11.5" x2="16.4" y2="24.5" />
        </g>
      )}
      {spec.glyph === "analyst" && (
        <g fill="#fff">
          <rect x="9.5" y="19.5" width="3.8" height="7" rx="1.4" fillOpacity="0.8" />
          <rect x="16.1" y="14.5" width="3.8" height="12" rx="1.4" fillOpacity="0.92" />
          <rect x="22.7" y="10" width="3.8" height="16.5" rx="1.4" />
        </g>
      )}
      {spec.glyph === "writer" && (
        <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23.5 10.5a2.6 2.6 0 0 1 2 4.4L15 25.4l-5.2 1.2 1.2-5.2L21.5 11a2.6 2.6 0 0 1 2-.5Z" fill="#fff" fillOpacity="0.18" />
          <path d="m19.2 13.3 3.5 3.5" />
        </g>
      )}
      {spec.glyph === "ops" && (
        <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="8" strokeOpacity="0.45" />
          <circle cx="18" cy="18" r="4" />
          <circle cx="18" cy="18" r="1.5" fill="#fff" stroke="none" />
        </g>
      )}
      {spec.glyph === "cron" && (
        <g fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="8" />
          <polyline points="18 13.5 18 18 21.5 20" />
        </g>
      )}
      {spec.glyph === "system" && (
        <path d="M18 9.5 20.2 15.8 26.5 18l-6.3 2.2L18 26.5l-2.2-6.3L9.5 18l6.3-2.2L18 9.5Z" fill="#fff" />
      )}
      {spec.glyph === "default" && (
        <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="12.5" width="16" height="12.5" rx="3.5" fill="#fff" fillOpacity="0.16" />
          <line x1="18" y1="9" x2="18" y2="12.5" />
          <circle cx="15" cy="18.5" r="1.3" fill="#fff" stroke="none" />
          <circle cx="21" cy="18.5" r="1.3" fill="#fff" stroke="none" />
        </g>
      )}
    </svg>
  );
};
