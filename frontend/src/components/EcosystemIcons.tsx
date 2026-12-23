import React from 'react';
import feishuSvg from '../assets/brands/feishu.svg';
import wecomSvg from '../assets/brands/wecom.svg';
import dingtalkSvg from '../assets/brands/dingtalk.svg';
import odooSvg from '../assets/brands/odoo.svg';
import hermesSvg from '../assets/brands/hermes.svg';
import gmailSvg from '../assets/brands/gmail.svg';
import outlookSvg from '../assets/brands/outlook.svg';
import qqmailSvg from '../assets/brands/qqmail.svg';
import netease163Svg from '../assets/brands/netease163.svg';
import alibabacloudSvg from '../assets/brands/alibabacloud.svg';
import tencentcloudSvg from '../assets/brands/tencentcloud.svg';
import awsSvg from '../assets/brands/aws.svg';
import cloudflareSvg from '../assets/brands/cloudflare.svg';
import minioSvg from '../assets/brands/minio.svg';
import mysqlSvg from '../assets/brands/mysql.svg';
import dockerSvg from '../assets/brands/docker.svg';
import mcpSvg from '../assets/brands/mcp.svg';
import githubSvg from '../assets/brands/github.svg';
import notionSvg from '../assets/brands/notion.svg';
import pythonSvg from '../assets/brands/python.svg';
import postgresqlSvg from '../assets/brands/postgresql.svg';
import playwrightSvg from '../assets/brands/playwright.svg';
import googleSvg from '../assets/brands/google.svg';
import microsoftSvg from '../assets/brands/microsoft.svg';
import difySvg from '../assets/brands/dify.svg';
import n8nSvg from '../assets/brands/n8n.svg';
import huggingfaceSvg from '../assets/brands/huggingface.svg';
import deepseekSvg from '../assets/brands/deepseek.svg';
import openaiSvg from '../assets/brands/openai.svg';
import claudeSvg from '../assets/brands/claude.svg';
import geminiSvg from '../assets/brands/gemini.svg';
import qwenSvg from '../assets/brands/qwen.svg';
import ollamaSvg from '../assets/brands/ollama.svg';
import cursorSvg from '../assets/brands/cursor.svg';
import comfyuiSvg from '../assets/brands/comfyui.svg';

/** Official Odoo brand icon */
export const OdooIcon: React.FC<{ size?: number; withBadge?: boolean; className?: string }> = ({
  size = 18,
  withBadge = false,
  className = '',
}) => {
  const img = (
    <img
      src={odooSvg}
      alt="Odoo ERP"
      width={size}
      height={size}
      className="object-contain select-none shrink-0"
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
  if (!withBadge) return <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>{img}</span>;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl shrink-0 bg-white/95 dark:bg-white/95 ring-1 ring-[#714B67]/30 shadow-2xs ${className}`}
      style={{ width: size + 12, height: size + 12 }}
    >
      {img}
    </span>
  );
};

/** Hermes Agent winged gradient emblem */
export const HermesIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className = '' }) => (
  <img
    src={hermesSvg}
    alt="Hermes Agent"
    width={size}
    height={size}
    className={`object-contain select-none shrink-0 rounded-md ${className}`}
    style={{ width: size, height: size }}
    draggable={false}
  />
);

/** Official Feishu / Lark brand icon */
export const FeishuBrandIcon: React.FC<{ size?: number; withBadge?: boolean; className?: string }> = ({
  size = 16,
  withBadge = false,
  className = '',
}) => {
  const img = (
    <img
      src={feishuSvg}
      alt="飞书"
      width={size}
      height={size}
      className="object-contain select-none shrink-0"
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
  if (!withBadge) return <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>{img}</span>;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl shrink-0 bg-[#3370FF]/12 ring-1 ring-[#3370FF]/25 ${className}`}
      style={{ width: size + 10, height: size + 10 }}
    >
      {img}
    </span>
  );
};

/** Common enterprise & personal email provider presets */
export interface MailProviderPreset {
  id: string;
  label: string;
  imap: string;
  smtp: string;
  hint: string;
  icon: string;
  bg: string;
}

export const MAIL_PROVIDER_PRESETS: MailProviderPreset[] = [
  {
    id: 'exmail',
    label: '腾讯企业邮',
    imap: 'imap.exmail.qq.com',
    smtp: 'smtp.exmail.qq.com',
    hint: '企微/腾讯企业邮箱',
    icon: wecomSvg,
    bg: 'bg-[#2B7EFF]/12 ring-[#2B7EFF]/25',
  },
  {
    id: 'qq',
    label: 'QQ 邮箱',
    imap: 'imap.qq.com',
    smtp: 'smtp.qq.com',
    hint: '@qq.com',
    icon: qqmailSvg,
    bg: 'bg-[#12B7F5]/12 ring-[#12B7F5]/25',
  },
  {
    id: 'netease',
    label: '网易 163',
    imap: 'imap.163.com',
    smtp: 'smtp.163.com',
    hint: '@163.com / 126',
    icon: netease163Svg,
    bg: 'bg-[#D43C33]/12 ring-[#D43C33]/25',
  },
  {
    id: 'aliyun',
    label: '阿里企业邮',
    imap: 'imap.qiye.aliyun.com',
    smtp: 'smtp.qiye.aliyun.com',
    hint: '阿里云企业邮箱',
    icon: alibabacloudSvg,
    bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25',
  },
  {
    id: 'feishu',
    label: '飞书邮箱',
    imap: 'imap.feishu.cn',
    smtp: 'smtp.feishu.cn',
    hint: '飞书企业邮箱',
    icon: feishuSvg,
    bg: 'bg-[#3370FF]/12 ring-[#3370FF]/25',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    imap: 'imap.gmail.com',
    smtp: 'smtp.gmail.com',
    hint: '@gmail.com',
    icon: gmailSvg,
    bg: 'bg-[#EA4335]/10 ring-[#EA4335]/25',
  },
  {
    id: 'outlook',
    label: 'Outlook',
    imap: 'outlook.office365.com',
    smtp: 'smtp.office365.com',
    hint: 'Microsoft 365',
    icon: outlookSvg,
    bg: 'bg-[#0078D4]/12 ring-[#0078D4]/25',
  },
];

export function detectMailProvider(email = '', imapHost = ''): MailProviderPreset | null {
  const e = `${email} ${imapHost}`.toLowerCase();
  if (e.includes('exmail.qq')) return MAIL_PROVIDER_PRESETS[0];
  if (e.includes('@qq.com') || e.includes('imap.qq.com') || e.includes('foxmail.com')) return MAIL_PROVIDER_PRESETS[1];
  if (e.includes('163.com') || e.includes('126.com') || e.includes('yeah.net') || e.includes('netease')) return MAIL_PROVIDER_PRESETS[2];
  if (e.includes('aliyun') || e.includes('alibaba') || e.includes('mxhichina')) return MAIL_PROVIDER_PRESETS[3];
  if (e.includes('feishu') || e.includes('larksuite')) return MAIL_PROVIDER_PRESETS[4];
  if (e.includes('gmail.com') || e.includes('googlemail')) return MAIL_PROVIDER_PRESETS[5];
  if (e.includes('outlook') || e.includes('hotmail') || e.includes('live.com') || e.includes('office365')) return MAIL_PROVIDER_PRESETS[6];
  return null;
}

export const MailProviderIcon: React.FC<{
  email?: string;
  imapHost?: string;
  presetId?: string;
  size?: number;
  withBadge?: boolean;
  className?: string;
}> = ({ email, imapHost, presetId, size = 16, withBadge = false, className = '' }) => {
  const preset =
    (presetId ? MAIL_PROVIDER_PRESETS.find((p) => p.id === presetId) : null) || detectMailProvider(email, imapHost);

  if (!preset) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg shrink-0 bg-brand/12 text-brand ring-1 ring-brand/20 ${className}`}
        style={{ width: withBadge ? size + 10 : size + 4, height: withBadge ? size + 10 : size + 4 }}
      >
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="3" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      </span>
    );
  }

  const img = (
    <img
      src={preset.icon}
      alt={preset.label}
      width={size}
      height={size}
      className="object-contain select-none shrink-0"
      style={{ width: size, height: size }}
      draggable={false}
    />
  );

  if (!withBadge) {
    return <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>{img}</span>;
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${preset.bg} ${className}`}
      style={{ width: size + 10, height: size + 10 }}
      title={preset.label}
    >
      {img}
    </span>
  );
};

/** Color-coded vector file-type SVG icon for workspace file trees & previews */
interface FileTypeStyle {
  label: string;
  color: string;
  fold: string;
}

const FILE_EXT_STYLES: Record<string, FileTypeStyle> = {
  pdf: { label: 'PDF', color: '#E11D48', fold: '#FDA4AF' },
  doc: { label: 'DOC', color: '#2563EB', fold: '#93C5FD' },
  docx: { label: 'DOC', color: '#2563EB', fold: '#93C5FD' },
  xls: { label: 'XLS', color: '#16A34A', fold: '#86EFAC' },
  xlsx: { label: 'XLS', color: '#16A34A', fold: '#86EFAC' },
  csv: { label: 'CSV', color: '#059669', fold: '#6EE7B7' },
  ppt: { label: 'PPT', color: '#EA580C', fold: '#FDBA74' },
  pptx: { label: 'PPT', color: '#EA580C', fold: '#FDBA74' },
  md: { label: 'MD', color: '#7C3AED', fold: '#C4B5FD' },
  mdx: { label: 'MDX', color: '#7C3AED', fold: '#C4B5FD' },
  txt: { label: 'TXT', color: '#64748B', fold: '#CBD5E1' },
  log: { label: 'LOG', color: '#64748B', fold: '#CBD5E1' },
  py: { label: 'PY', color: '#2563EB', fold: '#FACC15' },
  ts: { label: 'TS', color: '#3178C6', fold: '#93C5FD' },
  tsx: { label: 'TSX', color: '#0284C7', fold: '#7DD3FC' },
  js: { label: 'JS', color: '#CA8A04', fold: '#FDE047' },
  jsx: { label: 'JSX', color: '#0891B2', fold: '#67E8F9' },
  json: { label: '{}', color: '#D97706', fold: '#FDE68A' },
  yaml: { label: 'YML', color: '#DB2777', fold: '#F9A8D4' },
  yml: { label: 'YML', color: '#DB2777', fold: '#F9A8D4' },
  toml: { label: 'TML', color: '#9333EA', fold: '#D8B4FE' },
  html: { label: 'HTM', color: '#E34F26', fold: '#FDBA74' },
  css: { label: 'CSS', color: '#264DE4', fold: '#93C5FD' },
  sql: { label: 'SQL', color: '#0D9488', fold: '#5EEAD4' },
  sh: { label: 'SH', color: '#15803D', fold: '#86EFAC' },
  bash: { label: 'SH', color: '#15803D', fold: '#86EFAC' },
  zip: { label: 'ZIP', color: '#B45309', fold: '#FCD34D' },
  tar: { label: 'TAR', color: '#B45309', fold: '#FCD34D' },
  gz: { label: 'GZ', color: '#B45309', fold: '#FCD34D' },
  png: { label: 'IMG', color: '#0891B2', fold: '#67E8F9' },
  jpg: { label: 'IMG', color: '#0891B2', fold: '#67E8F9' },
  jpeg: { label: 'IMG', color: '#0891B2', fold: '#67E8F9' },
  webp: { label: 'IMG', color: '#0891B2', fold: '#67E8F9' },
  gif: { label: 'GIF', color: '#0891B2', fold: '#67E8F9' },
  svg: { label: 'SVG', color: '#9333EA', fold: '#D8B4FE' },
  mp4: { label: 'MP4', color: '#C026D3', fold: '#F0ABFC' },
  mp3: { label: 'MP3', color: '#7E22CE', fold: '#D8B4FE' },
};

export const FileTypeIcon: React.FC<{
  name: string;
  isDir?: boolean;
  size?: number;
  className?: string;
}> = ({ name, isDir = false, size = 18, className = '' }) => {
  if (isDir) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9a2 2 0 0 1 1.48.66L12.1 6h6.4A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z"
          fill="#F59E0B"
        />
        <path
          d="M3 9.5h18v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-8Z"
          fill="#FBBF24"
        />
      </svg>
    );
  }

  const base = String(name || '').split('/').pop() || '';
  const ext = base.includes('.') ? base.split('.').pop()!.toLowerCase() : '';

  // Special case: Python files use official Python brand SVG!
  if (ext === 'py') {
    return (
      <img
        src={pythonSvg}
        alt="Python"
        width={size}
        height={size}
        className={`object-contain shrink-0 select-none ${className}`}
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }

  const style = FILE_EXT_STYLES[ext] || { label: ext ? ext.slice(0, 3).toUpperCase() : 'DOC', color: '#6366F1', fold: '#A5B4FC' };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M5.5 2.5h8.7L19.5 7.8v12.7a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 20.5V4a1.5 1.5 0 0 1 1.5-1.5Z"
        fill={style.color}
      />
      <path d="M14.2 2.5v4.3a1 1 0 0 0 1 1h4.3l-5.3-5.3Z" fill={style.fold} />
      <text
        x="11.75"
        y="17.2"
        textAnchor="middle"
        fontFamily="ui-monospace,SFMono-Regular,Menlo,sans-serif"
        fontSize={style.label.length > 2 ? '5.4' : '6.4'}
        fontWeight="800"
        fill="#FFFFFF"
      >
        {style.label}
      </text>
    </svg>
  );
};

/** Distinct gradient SVG role avatars for multi-bot IM collaboration */
interface BotVisualSpec {
  from: string;
  to: string;
  glyph: 'argi' | 'coder' | 'analyst' | 'writer' | 'ops' | 'finance' | 'cron' | 'system' | 'default';
}

function resolveBotVisual(handle = '', senderType = 'bot', fallbackColor = ''): BotVisualSpec {
  if (senderType === 'cron') return { from: '#F59E0B', to: '#EA580C', glyph: 'cron' };
  if (senderType === 'system') return { from: '#6366F1', to: '#8B5CF6', glyph: 'system' };
  const h = handle.toLowerCase().replace(/^@/, '');
  if (h.includes('argi') || h.includes('hermes') || h.includes('boss') || h.includes('master')) {
    return { from: '#7C3AED', to: '#4F46E5', glyph: 'argi' };
  }
  if (h.includes('coder') || h.includes('dev') || h.includes('eng') || h.includes('tech')) {
    return { from: '#10B981', to: '#0D9488', glyph: 'coder' };
  }
  if (h.includes('analyst') || h.includes('data') || h.includes('bi') || h.includes('research')) {
    return { from: '#2563EB', to: '#06B6D4', glyph: 'analyst' };
  }
  if (h.includes('writer') || h.includes('content') || h.includes('copy') || h.includes('media')) {
    return { from: '#F97316', to: '#EC4899', glyph: 'writer' };
  }
  if (h.includes('ops') || h.includes('pm') || h.includes('market') || h.includes('growth')) {
    return { from: '#EC4899', to: '#8B5CF6', glyph: 'ops' };
  }
  if (h.includes('finance') || h.includes('erp') || h.includes('odoo') || h.includes('sales')) {
    return { from: '#059669', to: '#2563EB', glyph: 'finance' };
  }
  return { from: fallbackColor || '#7C3AED', to: '#6366F1', glyph: 'default' };
}

export const BotRoleAvatar: React.FC<{
  handle?: string;
  name?: string;
  senderType?: string;
  color?: string;
  size?: number;
  rounded?: 'full' | 'xl';
  className?: string;
}> = ({ handle = '', name = '', senderType = 'bot', color = '', size = 32, rounded = 'full', className = '' }) => {
  const spec = resolveBotVisual(handle || name, senderType, color);
  const gid = `botg-${spec.glyph}-${(handle || name || 'x').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={`shrink-0 select-none ${rounded === 'full' ? 'rounded-full' : 'rounded-xl'} ${className}`}
      style={{ width: size, height: size }}
      aria-label={name || handle || 'AI 机器人'}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={spec.from} />
          <stop offset="100%" stopColor={spec.to} />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx={rounded === 'full' ? 18 : 10} fill={`url(#${gid})`} />
      {spec.glyph === 'argi' && (
        <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8.5 25.5 25.5h-4.1l-1.4-3.6h-4l-1.4 3.6H10.5L18 8.5Z" fill="#fff" fillOpacity="0.18" />
          <circle cx="18" cy="17.5" r="2" fill="#fff" stroke="none" />
        </g>
      )}
      {spec.glyph === 'coder' && (
        <g fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="13.5 13 9 18 13.5 23" />
          <polyline points="22.5 13 27 18 22.5 23" />
          <line x1="19.6" y1="11.5" x2="16.4" y2="24.5" />
        </g>
      )}
      {spec.glyph === 'analyst' && (
        <g fill="#fff">
          <rect x="9.5" y="19.5" width="3.8" height="7" rx="1.4" fillOpacity="0.78" />
          <rect x="16.1" y="14.5" width="3.8" height="12" rx="1.4" fillOpacity="0.92" />
          <rect x="22.7" y="10" width="3.8" height="16.5" rx="1.4" />
        </g>
      )}
      {spec.glyph === 'writer' && (
        <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23.5 10.5a2.6 2.6 0 0 1 2 4.4L15 25.4l-5.2 1.2 1.2-5.2L21.5 11a2.6 2.6 0 0 1 2-.5Z" fill="#fff" fillOpacity="0.16" />
          <path d="m19.2 13.3 3.5 3.5" />
        </g>
      )}
      {spec.glyph === 'ops' && (
        <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="8" strokeOpacity="0.45" />
          <circle cx="18" cy="18" r="4" />
          <circle cx="18" cy="18" r="1.5" fill="#fff" stroke="none" />
        </g>
      )}
      {spec.glyph === 'finance' && (
        <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.5 22.5 15.5 17l3.5 3 6.5-7.5" />
          <polyline points="21 12.5 25.5 12.5 25.5 17" />
        </g>
      )}
      {spec.glyph === 'cron' && (
        <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="8" />
          <polyline points="18 13.5 18 18 21.5 20" />
        </g>
      )}
      {spec.glyph === 'system' && (
        <path
          d="M18 9.5 20.2 15.8 26.5 18l-6.3 2.2L18 26.5l-2.2-6.3L9.5 18l6.3-2.2L18 9.5Z"
          fill="#fff"
        />
      )}
      {spec.glyph === 'default' && (
        <g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="12.5" width="16" height="12.5" rx="3.5" fill="#fff" fillOpacity="0.15" />
          <line x1="18" y1="9" x2="18" y2="12.5" />
          <circle cx="15" cy="18.5" r="1.3" fill="#fff" stroke="none" />
          <circle cx="21" cy="18.5" r="1.3" fill="#fff" stroke="none" />
        </g>
      )}
    </svg>
  );
};

/** Smart MCP & Skill ecosystem SVG icon resolver */
interface EcosystemMatch {
  src: string;
  alt: string;
  bg: string;
  invertDark?: boolean;
  lightTile?: boolean;
}

const ECOSYSTEM_MATCHERS: Array<{ keys: string[]; icon: EcosystemMatch }> = [
  { keys: ['github', 'git', 'repo', 'pr-'], icon: { src: githubSvg, alt: 'GitHub', bg: 'bg-slate-500/12 ring-slate-500/25' } },
  { keys: ['notion'], icon: { src: notionSvg, alt: 'Notion', bg: 'bg-white/95 ring-black/15', lightTile: true } },
  { keys: ['feishu', 'lark', '飞书'], icon: { src: feishuSvg, alt: '飞书', bg: 'bg-[#3370FF]/12 ring-[#3370FF]/25' } },
  { keys: ['wecom', 'qywx', '企微'], icon: { src: wecomSvg, alt: '企业微信', bg: 'bg-[#2B7EFF]/12 ring-[#2B7EFF]/25' } },
  { keys: ['dingtalk', '钉钉'], icon: { src: dingtalkSvg, alt: '钉钉', bg: 'bg-[#0089FF]/12 ring-[#0089FF]/25' } },
  { keys: ['odoo', 'erp'], icon: { src: odooSvg, alt: 'Odoo', bg: 'bg-white/95 ring-[#714B67]/30', lightTile: true } },
  { keys: ['postgres', 'psql', 'pg_'], icon: { src: postgresqlSvg, alt: 'PostgreSQL', bg: 'bg-[#336791]/12 ring-[#336791]/25' } },
  { keys: ['mysql', 'mariadb', 'sql'], icon: { src: mysqlSvg, alt: 'MySQL', bg: 'bg-[#00758F]/12 ring-[#00758F]/25' } },
  { keys: ['docker', 'container', 'k8s', 'kubernetes'], icon: { src: dockerSvg, alt: 'Docker', bg: 'bg-[#2496ED]/12 ring-[#2496ED]/25' } },
  { keys: ['python', 'pypi', 'pandas', 'jupyter'], icon: { src: pythonSvg, alt: 'Python', bg: 'bg-[#3776AB]/12 ring-[#3776AB]/25' } },
  { keys: ['playwright', 'browser', 'scrape', 'crawl', 'web-'], icon: { src: playwrightSvg, alt: 'Playwright', bg: 'bg-[#2EAD33]/12 ring-[#2EAD33]/25' } },
  { keys: ['gmail', 'email', 'mail', 'smtp', 'imap'], icon: { src: gmailSvg, alt: 'Mail', bg: 'bg-[#EA4335]/10 ring-[#EA4335]/25' } },
  { keys: ['outlook', 'office', 'excel', 'word', 'ppt'], icon: { src: microsoftSvg, alt: 'Microsoft', bg: 'bg-[#0078D4]/12 ring-[#0078D4]/25' } },
  { keys: ['google', 'search', 'calendar', 'drive'], icon: { src: googleSvg, alt: 'Google', bg: 'bg-[#4285F4]/12 ring-[#4285F4]/25' } },
  { keys: ['aliyun', 'alibaba', 'oss'], icon: { src: alibabacloudSvg, alt: '阿里云', bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25' } },
  { keys: ['tencent', 'cos'], icon: { src: tencentcloudSvg, alt: '腾讯云', bg: 'bg-[#006EFF]/12 ring-[#006EFF]/25' } },
  { keys: ['aws', 's3', 'bedrock'], icon: { src: awsSvg, alt: 'AWS', bg: 'bg-white/95 ring-[#FF9900]/30', lightTile: true } },
  { keys: ['cloudflare', 'r2', 'worker'], icon: { src: cloudflareSvg, alt: 'Cloudflare', bg: 'bg-[#F38020]/12 ring-[#F38020]/25' } },
  { keys: ['minio'], icon: { src: minioSvg, alt: 'MinIO', bg: 'bg-[#C72E49]/12 ring-[#C72E49]/25' } },
  { keys: ['dify'], icon: { src: difySvg, alt: 'Dify', bg: 'bg-[#155EEF]/12 ring-[#155EEF]/25' } },
  { keys: ['n8n', 'workflow'], icon: { src: n8nSvg, alt: 'n8n', bg: 'bg-[#EA4B71]/12 ring-[#EA4B71]/25' } },
  { keys: ['huggingface', 'hf-', 'dataset'], icon: { src: huggingfaceSvg, alt: 'Hugging Face', bg: 'bg-[#FFD21E]/15 ring-[#FFD21E]/30' } },
  { keys: ['deepseek'], icon: { src: deepseekSvg, alt: 'DeepSeek', bg: 'bg-[#4D6BFE]/12 ring-[#4D6BFE]/25' } },
  { keys: ['openai', 'gpt'], icon: { src: openaiSvg, alt: 'OpenAI', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['claude', 'anthropic'], icon: { src: claudeSvg, alt: 'Claude', bg: 'bg-[#D97757]/12 ring-[#D97757]/25' } },
  { keys: ['gemini'], icon: { src: geminiSvg, alt: 'Gemini', bg: 'bg-[#4E8CFF]/12 ring-[#4E8CFF]/25' } },
  { keys: ['qwen', '通义'], icon: { src: qwenSvg, alt: 'Qwen', bg: 'bg-[#615CED]/12 ring-[#615CED]/25' } },
  { keys: ['ollama'], icon: { src: ollamaSvg, alt: 'Ollama', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['cursor', 'code', 'ide'], icon: { src: cursorSvg, alt: 'Cursor', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['comfy', 'image', 'sdxl', 'flux'], icon: { src: comfyuiSvg, alt: 'ComfyUI', bg: 'bg-[#4F46E5]/12 ring-[#4F46E5]/25' } },
  { keys: ['hermes', 'agent', 'skill'], icon: { src: hermesSvg, alt: 'Hermes', bg: 'bg-brand/12 ring-brand/25' } },
];

export const McpSkillIcon: React.FC<{
  name: string;
  kind?: 'mcp' | 'skill';
  size?: number;
  className?: string;
}> = ({ name, kind = 'skill', size = 18, className = '' }) => {
  const lower = String(name || '').toLowerCase();
  const matched = ECOSYSTEM_MATCHERS.find((m) => m.keys.some((k) => lower.includes(k)))?.icon;

  if (matched) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${matched.bg} ${className}`}
        style={{ width: size + 12, height: size + 12 }}
        title={matched.alt}
      >
        <img
          src={matched.src}
          alt={matched.alt}
          width={size}
          height={size}
          className={`object-contain select-none shrink-0 ${matched.invertDark ? 'dark:invert' : ''}`}
          style={{ width: size, height: size }}
          draggable={false}
        />
      </span>
    );
  }

  if (kind === 'mcp') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl shrink-0 bg-brand/12 ring-1 ring-brand/25 ${className}`}
        style={{ width: size + 12, height: size + 12 }}
        title="Model Context Protocol (MCP)"
      >
        <img
          src={mcpSvg}
          alt="MCP"
          width={size}
          height={size}
          className="object-contain select-none shrink-0 dark:invert"
          style={{ width: size, height: size }}
          draggable={false}
        />
      </span>
    );
  }

  // Deterministic colorful geometric vector badge for general skills
  const palette = [
    ['#7C3AED', '#4F46E5'],
    ['#2563EB', '#06B6D4'],
    ['#10B981', '#0D9488'],
    ['#F59E0B', '#EA580C'],
    ['#EC4899', '#8B5CF6'],
  ];
  let hash = 0;
  for (let i = 0; i < lower.length; i++) hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  const [c1, c2] = palette[hash % palette.length];
  const gid = `sk-${hash.toString(36)}`;

  return (
    <svg
      viewBox="0 0 30 30"
      width={size + 12}
      height={size + 12}
      className={`shrink-0 rounded-xl ${className}`}
      style={{ width: size + 12, height: size + 12 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} stopOpacity="0.18" />
          <stop offset="100%" stopColor={c2} stopOpacity="0.28" />
        </linearGradient>
      </defs>
      <rect width="30" height="30" rx="10" fill={`url(#${gid})`} stroke={c1} strokeOpacity="0.3" />
      <path
        d="M15 7.5 17.1 12.9 22.5 15l-5.4 2.1L15 22.5l-2.1-5.4L7.5 15l5.4-2.1L15 7.5Z"
        fill={c1}
      />
    </svg>
  );
};
