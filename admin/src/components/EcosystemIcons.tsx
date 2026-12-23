import React from 'react';
import feishuSvg from '../assets/brands/feishu.svg';
import wecomSvg from '../assets/brands/wecom.svg';
import dingtalkSvg from '../assets/brands/dingtalk.svg';
import odooSvg from '../assets/brands/odoo.svg';
import hermesSvg from '../assets/brands/hermes.svg';
import localdiskSvg from '../assets/brands/localdisk.svg';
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

/** Official Cloud & Object Storage Provider Icons (OSS / R2 / COS / S3 / MinIO / Local) */
const STORAGE_META: Record<
  string,
  { src: string; alt: string; bg: string; lightTile?: boolean }
> = {
  local: { src: localdiskSvg, alt: '本地磁盘', bg: 'bg-indigo-500/12 ring-indigo-500/25' },
  oss: { src: alibabacloudSvg, alt: '阿里云 OSS', bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25' },
  r2: { src: cloudflareSvg, alt: 'Cloudflare R2', bg: 'bg-[#F38020]/12 ring-[#F38020]/25' },
  cos: { src: tencentcloudSvg, alt: '腾讯云 COS', bg: 'bg-[#006EFF]/12 ring-[#006EFF]/25' },
  s3: { src: awsSvg, alt: 'AWS S3', bg: 'bg-white/95 ring-[#FF9900]/35', lightTile: true },
  minio: { src: minioSvg, alt: '自建 MinIO', bg: 'bg-[#C72E49]/12 ring-[#C72E49]/25' },
};

export const StorageProviderIcon: React.FC<{
  provider: string;
  size?: number;
  withBadge?: boolean;
  className?: string;
}> = ({ provider, size = 18, withBadge = true, className = '' }) => {
  const m = STORAGE_META[(provider || 'local').toLowerCase()] || STORAGE_META.local;
  const img = (
    <img
      src={m.src}
      alt={m.alt}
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
      className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${m.bg} ${className}`}
      style={{ width: size + 10, height: size + 10 }}
      title={m.alt}
    >
      {img}
    </span>
  );
};

/** Official Infrastructure Brand Icons (MySQL / Docker / Hermes / Aliyun SMS / Tencent SMS) */
export type InfraKind = 'mysql' | 'docker' | 'hermes' | 'aliyun' | 'tencent' | 'local';

const INFRA_META: Record<InfraKind, { src: string; alt: string; bg: string }> = {
  mysql: { src: mysqlSvg, alt: 'MySQL', bg: 'bg-[#00758F]/12 ring-[#00758F]/25' },
  docker: { src: dockerSvg, alt: 'Docker', bg: 'bg-[#2496ED]/12 ring-[#2496ED]/25' },
  hermes: { src: hermesSvg, alt: 'Hermes Agent', bg: 'bg-brand/12 ring-brand/25' },
  aliyun: { src: alibabacloudSvg, alt: '阿里云', bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25' },
  tencent: { src: tencentcloudSvg, alt: '腾讯云', bg: 'bg-[#006EFF]/12 ring-[#006EFF]/25' },
  local: { src: localdiskSvg, alt: '工作区沙箱', bg: 'bg-indigo-500/12 ring-indigo-500/25' },
};

export const InfraIcon: React.FC<{
  kind: InfraKind;
  size?: number;
  withBadge?: boolean;
  className?: string;
}> = ({ kind, size = 16, withBadge = false, className = '' }) => {
  const m = INFRA_META[kind] || INFRA_META.local;
  const img = (
    <img
      src={m.src}
      alt={m.alt}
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
      className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${m.bg} ${className}`}
      style={{ width: size + 10, height: size + 10 }}
      title={m.alt}
    >
      {img}
    </span>
  );
};

/** Official Odoo brand icon */
export const OdooIcon: React.FC<{ size?: number; withBadge?: boolean; className?: string }> = ({
  size = 16,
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
  if (!withBadge) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-white/95 p-0.5 shrink-0 ${className}`}
      >
        {img}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl shrink-0 bg-white/95 ring-1 ring-[#714B67]/30 shadow-2xs ${className}`}
      style={{ width: size + 10, height: size + 10 }}
    >
      {img}
    </span>
  );
};

/** Official Feishu / Lark icon */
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

/** Auto-detecting Email Provider Icon */
const MAIL_PROVIDERS = [
  { id: 'exmail', label: '腾讯企业邮', keys: ['exmail.qq'], icon: wecomSvg, bg: 'bg-[#2B7EFF]/12 ring-[#2B7EFF]/25' },
  { id: 'qq', label: 'QQ 邮箱', keys: ['@qq.com', 'imap.qq.com', 'foxmail.com'], icon: qqmailSvg, bg: 'bg-[#12B7F5]/12 ring-[#12B7F5]/25' },
  { id: 'netease', label: '网易 163', keys: ['163.com', '126.com', 'yeah.net', 'netease'], icon: netease163Svg, bg: 'bg-[#D43C33]/12 ring-[#D43C33]/25' },
  { id: 'aliyun', label: '阿里企业邮', keys: ['aliyun', 'alibaba', 'mxhichina'], icon: alibabacloudSvg, bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25' },
  { id: 'feishu', label: '飞书邮箱', keys: ['feishu', 'larksuite'], icon: feishuSvg, bg: 'bg-[#3370FF]/12 ring-[#3370FF]/25' },
  { id: 'gmail', label: 'Gmail', keys: ['gmail.com', 'googlemail'], icon: gmailSvg, bg: 'bg-[#EA4335]/10 ring-[#EA4335]/25' },
  { id: 'outlook', label: 'Outlook', keys: ['outlook', 'hotmail', 'live.com', 'office365'], icon: outlookSvg, bg: 'bg-[#0078D4]/12 ring-[#0078D4]/25' },
];

export const MailProviderIcon: React.FC<{
  email?: string;
  imapHost?: string;
  size?: number;
  withBadge?: boolean;
  className?: string;
}> = ({ email = '', imapHost = '', size = 16, withBadge = true, className = '' }) => {
  const hay = `${email} ${imapHost}`.toLowerCase();
  const p = MAIL_PROVIDERS.find((x) => x.keys.some((k) => hay.includes(k)));
  if (!p) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl shrink-0 bg-brand/12 text-brand ring-1 ring-brand/20 ${className}`}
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
      src={p.icon}
      alt={p.label}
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
      className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${p.bg} ${className}`}
      style={{ width: size + 10, height: size + 10 }}
      title={p.label}
    >
      {img}
    </span>
  );
};

/** Multi-bot gradient SVG role avatars (synced with Workbench & Community) */
function resolveBotGlyph(handle = '', fallbackColor = ''): { from: string; to: string; glyph: string } {
  const h = handle.toLowerCase().replace(/^@/, '');
  if (h.includes('argi') || h.includes('hermes') || h.includes('boss')) return { from: '#7C3AED', to: '#4F46E5', glyph: 'argi' };
  if (h.includes('coder') || h.includes('dev') || h.includes('eng')) return { from: '#10B981', to: '#0D9488', glyph: 'coder' };
  if (h.includes('analyst') || h.includes('data') || h.includes('bi')) return { from: '#2563EB', to: '#06B6D4', glyph: 'analyst' };
  if (h.includes('writer') || h.includes('content') || h.includes('copy')) return { from: '#F97316', to: '#EC4899', glyph: 'writer' };
  if (h.includes('ops') || h.includes('pm') || h.includes('market')) return { from: '#EC4899', to: '#8B5CF6', glyph: 'ops' };
  if (h.includes('finance') || h.includes('erp') || h.includes('odoo')) return { from: '#059669', to: '#2563EB', glyph: 'finance' };
  return { from: fallbackColor || '#7C3AED', to: '#6366F1', glyph: 'default' };
}

export const BotRoleAvatar: React.FC<{
  handle?: string;
  name?: string;
  color?: string;
  size?: number;
  rounded?: 'full' | 'xl';
  className?: string;
}> = ({ handle = '', name = '', color = '', size = 36, rounded = 'xl', className = '' }) => {
  const spec = resolveBotGlyph(handle || name, color);
  const gid = `adbot-${spec.glyph}-${(handle || name || 'x').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={`shrink-0 select-none ${rounded === 'full' ? 'rounded-full' : 'rounded-xl'} ${className}`}
      style={{ width: size, height: size }}
      aria-label={name || handle || '机器人'}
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

/** Official MCP & Skill Ecosystem SVG resolver */
interface EcoItem {
  src: string;
  alt: string;
  bg: string;
  invertDark?: boolean;
}

const ECO_MATCHERS: Array<{ keys: string[]; icon: EcoItem }> = [
  { keys: ['github', 'git', 'repo'], icon: { src: githubSvg, alt: 'GitHub', bg: 'bg-slate-500/12 ring-slate-500/25' } },
  { keys: ['notion'], icon: { src: notionSvg, alt: 'Notion', bg: 'bg-white/95 ring-black/15' } },
  { keys: ['feishu', 'lark', '飞书'], icon: { src: feishuSvg, alt: '飞书', bg: 'bg-[#3370FF]/12 ring-[#3370FF]/25' } },
  { keys: ['wecom', 'qywx', '企微'], icon: { src: wecomSvg, alt: '企业微信', bg: 'bg-[#2B7EFF]/12 ring-[#2B7EFF]/25' } },
  { keys: ['dingtalk', '钉钉'], icon: { src: dingtalkSvg, alt: '钉钉', bg: 'bg-[#0089FF]/12 ring-[#0089FF]/25' } },
  { keys: ['odoo', 'erp'], icon: { src: odooSvg, alt: 'Odoo', bg: 'bg-white/95 ring-[#714B67]/30' } },
  { keys: ['postgres', 'psql'], icon: { src: postgresqlSvg, alt: 'PostgreSQL', bg: 'bg-[#336791]/12 ring-[#336791]/25' } },
  { keys: ['mysql', 'sql'], icon: { src: mysqlSvg, alt: 'MySQL', bg: 'bg-[#00758F]/12 ring-[#00758F]/25' } },
  { keys: ['docker', 'container', 'k8s'], icon: { src: dockerSvg, alt: 'Docker', bg: 'bg-[#2496ED]/12 ring-[#2496ED]/25' } },
  { keys: ['python', 'pypi', 'pandas'], icon: { src: pythonSvg, alt: 'Python', bg: 'bg-[#3776AB]/12 ring-[#3776AB]/25' } },
  { keys: ['playwright', 'browser', 'scrape', 'crawl'], icon: { src: playwrightSvg, alt: 'Playwright', bg: 'bg-[#2EAD33]/12 ring-[#2EAD33]/25' } },
  { keys: ['gmail', 'email', 'mail', 'smtp'], icon: { src: gmailSvg, alt: 'Mail', bg: 'bg-[#EA4335]/10 ring-[#EA4335]/25' } },
  { keys: ['outlook', 'office', 'excel', 'word'], icon: { src: microsoftSvg, alt: 'Microsoft', bg: 'bg-[#0078D4]/12 ring-[#0078D4]/25' } },
  { keys: ['google', 'search', 'calendar'], icon: { src: googleSvg, alt: 'Google', bg: 'bg-[#4285F4]/12 ring-[#4285F4]/25' } },
  { keys: ['aliyun', 'alibaba', 'oss'], icon: { src: alibabacloudSvg, alt: '阿里云', bg: 'bg-[#FF6A00]/12 ring-[#FF6A00]/25' } },
  { keys: ['tencent', 'cos'], icon: { src: tencentcloudSvg, alt: '腾讯云', bg: 'bg-[#006EFF]/12 ring-[#006EFF]/25' } },
  { keys: ['aws', 's3'], icon: { src: awsSvg, alt: 'AWS', bg: 'bg-white/95 ring-[#FF9900]/30' } },
  { keys: ['cloudflare', 'r2'], icon: { src: cloudflareSvg, alt: 'Cloudflare', bg: 'bg-[#F38020]/12 ring-[#F38020]/25' } },
  { keys: ['minio'], icon: { src: minioSvg, alt: 'MinIO', bg: 'bg-[#C72E49]/12 ring-[#C72E49]/25' } },
  { keys: ['dify'], icon: { src: difySvg, alt: 'Dify', bg: 'bg-[#155EEF]/12 ring-[#155EEF]/25' } },
  { keys: ['n8n', 'workflow'], icon: { src: n8nSvg, alt: 'n8n', bg: 'bg-[#EA4B71]/12 ring-[#EA4B71]/25' } },
  { keys: ['huggingface', 'dataset'], icon: { src: huggingfaceSvg, alt: 'Hugging Face', bg: 'bg-[#FFD21E]/15 ring-[#FFD21E]/30' } },
  { keys: ['deepseek'], icon: { src: deepseekSvg, alt: 'DeepSeek', bg: 'bg-[#4D6BFE]/12 ring-[#4D6BFE]/25' } },
  { keys: ['openai', 'gpt'], icon: { src: openaiSvg, alt: 'OpenAI', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['claude', 'anthropic'], icon: { src: claudeSvg, alt: 'Claude', bg: 'bg-[#D97757]/12 ring-[#D97757]/25' } },
  { keys: ['gemini'], icon: { src: geminiSvg, alt: 'Gemini', bg: 'bg-[#4E8CFF]/12 ring-[#4E8CFF]/25' } },
  { keys: ['qwen'], icon: { src: qwenSvg, alt: 'Qwen', bg: 'bg-[#615CED]/12 ring-[#615CED]/25' } },
  { keys: ['ollama'], icon: { src: ollamaSvg, alt: 'Ollama', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['cursor', 'code'], icon: { src: cursorSvg, alt: 'Cursor', bg: 'bg-slate-500/12 ring-slate-500/25', invertDark: true } },
  { keys: ['comfy', 'image'], icon: { src: comfyuiSvg, alt: 'ComfyUI', bg: 'bg-[#4F46E5]/12 ring-[#4F46E5]/25' } },
  { keys: ['hermes', 'agent', 'skill'], icon: { src: hermesSvg, alt: 'Hermes', bg: 'bg-brand/12 ring-brand/25' } },
];

export const McpSkillIcon: React.FC<{
  name: string;
  kind?: 'mcp' | 'skill';
  size?: number;
  className?: string;
}> = ({ name, kind = 'skill', size = 16, className = '' }) => {
  const lower = String(name || '').toLowerCase();
  const matched = ECO_MATCHERS.find((m) => m.keys.some((k) => lower.includes(k)))?.icon;

  if (matched) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl shrink-0 ring-1 ${matched.bg} ${className}`}
        style={{ width: size + 10, height: size + 10 }}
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
        style={{ width: size + 10, height: size + 10 }}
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
  const gid = `ask-${hash.toString(36)}`;

  return (
    <svg
      viewBox="0 0 28 28"
      width={size + 10}
      height={size + 10}
      className={`shrink-0 rounded-xl ${className}`}
      style={{ width: size + 10, height: size + 10 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} stopOpacity="0.18" />
          <stop offset="100%" stopColor={c2} stopOpacity="0.28" />
        </linearGradient>
      </defs>
      <rect width="28" height="28" rx="9" fill={`url(#${gid})`} stroke={c1} strokeOpacity="0.3" />
      <path d="M14 7 15.9 12.1 21 14l-5.1 1.9L14 21l-1.9-5.1L7 14l5.1-1.9L14 7Z" fill={c1} />
    </svg>
  );
};
