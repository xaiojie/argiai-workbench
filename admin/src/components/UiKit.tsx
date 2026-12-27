import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function formatCny(val?: number | string | null, decimals = 4): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return `¥${(0).toFixed(decimals)}`;
  return n < 0 ? `-¥${Math.abs(n).toFixed(decimals)}` : `¥${n.toFixed(decimals)}`;
}

const ADMIN_STATUS_MAP: Record<string, string> = {
  pending: '待处理',
  queued: '排队中',
  running: '运行中',
  waiting_approval: '待审批',
  done: '已完成',
  succeeded: '执行成功',
  completed: '已完成',
  failed: '执行失败',
  cancelled: '已取消',
  canceled: '已取消',
  stopped: '已中止',
  PENDING: '待审批',
  APPROVED: '已批准',
  REJECTED: '已拒绝',
  EXPIRED: '已过期',
  paid: '已支付',
  pending_review: '待人工审核',
  refunded: '已退款',
  sandbox: '模拟支付',
  wechat: '微信支付',
  alipay: '支付宝',
  epay: '易支付',
  stripe: 'Stripe',
  manual_qr: '对公/收款码',
  redeem_code: '兑换码',
};

export function formatAdminStatus(status?: string | null): string {
  const s = String(status || '').trim();
  if (!s) return '—';
  return ADMIN_STATUS_MAP[s] || ADMIN_STATUS_MAP[s.toLowerCase()] || s;
}

export function formatTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

export function formatBytes(n?: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export const Badge: React.FC<{
  tone?: 'default' | 'brand' | 'green' | 'amber' | 'red' | 'blue';
  children: React.ReactNode;
}> = ({ tone = 'default', children }) => {
  const styles: Record<string, string> = {
    default: 'bg-subtle text-muted border-line',
    brand: 'bg-brand-soft text-brand border-brand/20',
    green: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    red: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
    blue: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${styles[tone]}`}>
      {children}
    </span>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
    <div>
      <h1 className="text-lg font-bold text-ink tracking-tight">{title}</h1>
      {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, right, children, className = '' }) => (
  <div className={`bg-surface border border-line rounded-2xl ${className}`}>
    {(title || right) && (
      <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-3 flex-wrap">
        <div>
          {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
          {subtitle && <p className="text-[11px] text-muted mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, wide = false, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} bg-surface border border-line rounded-2xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-ink">{title}</h3>
            {subtitle && <p className="text-[11px] text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}> = ({ checked, disabled = false, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      checked ? 'bg-brand' : 'bg-slate-300 dark:bg-slate-700'
    }`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
        checked ? 'translate-x-4.5' : 'translate-x-1'
      }`}
    />
  </button>
);

export const EmptyState: React.FC<{ text: string }> = ({ text }) => (
  <div className="py-12 text-center text-xs text-muted border border-dashed border-line rounded-xl">
    {text}
  </div>
);
