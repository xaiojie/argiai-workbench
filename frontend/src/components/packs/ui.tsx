import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../lib/api';

export const field = 'w-full min-w-0 px-3 py-2 rounded-xl border border-line bg-surface text-sm text-ink outline-none focus:border-brand/60 focus:ring-2 focus:ring-brand/10';
export const primary = 'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium cursor-pointer bg-accent text-surface hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40';
export const secondary = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full border border-line bg-surface text-sm text-ink hover:bg-subtle cursor-pointer disabled:cursor-not-allowed disabled:opacity-40';
export const card = 'rounded-2xl border border-line bg-surface';

export const scopes = { site: '平台公共知识', workspace: '当前工作空间', instance: '当前行业包' };
export const methods = { csv: 'CSV 文件', manual: '手动录入' };
export const access = { active: '已授权', revoked: '已撤销', expired: '已过期' };

export function dateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

export function errorMessage(e: unknown) {
  if (e instanceof ApiError && Array.isArray(e.detail)) return e.detail.map(item => item.msg).join(' · ');
  return e instanceof Error ? e.message : '操作失败，请重试';
}

export function Alert({ children }: { children: ReactNode }) {
  return <div role="alert" className="px-3 py-2 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-sm break-words">{children}</div>;
}

export function Field({ title, children }: { title: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1.5">
    <span className="block text-xs font-medium text-muted">{title}</span>
    {children}
  </label>;
}

export function Dialog({ title, busy, onClose, children, footer }: {
  title: string; busy: boolean; onClose: () => void; children: ReactNode; footer: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    className="m-auto w-[min(94vw,620px)] max-w-none max-h-[93dvh] overflow-hidden rounded-2xl bg-surface text-ink border border-line shadow-2xl backdrop:bg-black/35">
    <div className="flex flex-col max-h-[91dvh]">
      <header className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <button aria-label="关闭" type="button" disabled={busy} onClick={onClose} className="p-1.5 rounded-lg hover:bg-subtle cursor-pointer"><X size={17}/></button>
      </header>
      <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
      <footer className="flex flex-wrap gap-2 items-center justify-end bg-panel px-5 py-3 border-t border-line">{footer}</footer>
    </div>
  </dialog>;
}
