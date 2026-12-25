import React from 'react';

function resolveBotGlyph(handle = '', fallbackColor = ''): { from: string; to: string; glyph: string } {
  const h = handle.toLowerCase().replace(/^@/, '');
  if (h.includes('argi') || h.includes('hermes') || h.includes('boss')) return { from: '#7C3AED', to: '#4F46E5', glyph: 'argi' };
  if (h.includes('coder') || h.includes('dev') || h.includes('eng')) return { from: '#10B981', to: '#0D9488', glyph: 'coder' };
  if (h.includes('analyst') || h.includes('data') || h.includes('bi')) return { from: '#2563EB', to: '#06B6D4', glyph: 'analyst' };
  if (h.includes('writer') || h.includes('content') || h.includes('copy')) return { from: '#F97316', to: '#EC4899', glyph: 'writer' };
  if (h.includes('sales') || h.includes('ops') || h.includes('pm')) return { from: '#EC4899', to: '#8B5CF6', glyph: 'ops' };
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
  const gid = `imbot-${spec.glyph}-${(handle || name || 'x').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={`shrink-0 select-none ${rounded === 'full' ? 'rounded-full' : 'rounded-xl'} ${className}`}
      style={{ width: size, height: size }}
      aria-label={name || handle || '数字员工'}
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
