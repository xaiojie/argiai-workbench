import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldAlert, ShieldCheck, User } from 'lucide-react';
import { adminApi, getSavedAccount, setSavedAccount, setToken, type AuthMe } from '../lib/adminApi';
import { LangSwitcher } from '../lib/i18n';
import { BrandMark } from './BrandMark';

export const AdminLogin: React.FC<{
  onSuccess: (me: AuthMe) => void;
  sessionExpired?: boolean;
  forbiddenUser?: AuthMe | null;
  onSwitchAccount?: () => void;
}> = ({ onSuccess, sessionExpired = false, forbiddenUser = null, onSwitchAccount }) => {
  const [account, setAccount] = useState(() => getSavedAccount());
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(sessionExpired ? '登录状态已过期，请重新登录' : '');

  if (forbiddenUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-panel px-4 relative">
        <div className="fixed top-4 right-4 z-30">
          <LangSwitcher variant="pill" />
        </div>
        <div className="w-full max-w-md bg-surface border border-line rounded-3xl shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-ink">当前账号无管理后台访问权限</h1>
          <p className="text-xs text-muted leading-relaxed">
            您当前以 <b className="text-ink">@{forbiddenUser.subject}</b>（角色：{forbiddenUser.role_name}，租户：{forbiddenUser.tenant_name}）登录。
            进入 <code className="px-1.5 py-0.5 rounded bg-subtle">/admin</code> 需具备 <code className="px-1.5 py-0.5 rounded bg-subtle">admin.access</code> 权限（平台超管 / 租户管理员 / 运维专员）。
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
            <a
              href="/workbench/"
              className="px-4 py-2 rounded-full bg-brand text-white text-xs font-semibold hover:opacity-90 transition"
            >
              前往 AI 工作台
            </a>
            <a
              href="/"
              className="px-4 py-2 rounded-full border border-line text-xs font-medium text-ink hover:bg-subtle transition"
            >
              返回阿吉社区
            </a>
            {onSwitchAccount && (
              <button
                type="button"
                onClick={onSwitchAccount}
                className="px-4 py-2 rounded-full border border-line text-xs font-medium text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              >
                切换管理员账号
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const acc = account.trim();
    if (!acc || !password) {
      setError('请输入管理员账号和密码');
      return;
    }
    setLoading(true);
    try {
      const res = await adminApi.login(acc, password, remember);
      setToken(res.token, remember);
      setSavedAccount(remember ? acc : '');
      const me = await adminApi.me();
      onSuccess(me);
    } catch (err: any) {
      setError(err?.message || '登录失败，请检查账号和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-panel px-4 relative">
      <div className="fixed top-4 right-4 z-30">
        <LangSwitcher variant="pill" />
      </div>
      <div className="w-full max-w-sm bg-surface border border-line rounded-3xl shadow-sm p-7">
        <div className="mb-6 space-y-2.5">
          <BrandMark height={26} />
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-brand" />
              ArgiAI · 企业级管理后台 (/admin)
            </div>
            <p className="text-xs text-muted mt-1">多租户治理 · RBAC 权限矩阵 · 能力开关 · MySQL 运维</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on" noValidate>
          <div>
            <label htmlFor="admin-user" className="block text-xs font-medium text-muted mb-1.5">管理员账号</label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-user"
                name="username"
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="请输入管理员账号"
                autoComplete="username"
                className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-pass" className="block text-xs font-medium text-muted mb-1.5">访问密码</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-pass"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入管理员密码"
                autoComplete="current-password"
                className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 text-xs text-ink cursor-pointer select-none">
            <span className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-brand cursor-pointer"
              />
              <span>记住登录状态（30 天免重新登录）</span>
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-panel border border-line text-muted">
              {remember ? '30 天' : '本次'}
            </span>
          </label>

          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-brand text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
          >
            <span>{loading ? '正在验证权限...' : '登录管理后台'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-line space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>企业级多租户单点登录，严格校验 RBAC 后台权限</span>
          </div>
          <div className="flex items-center justify-center gap-4 text-xs">
            <a href="/" className="text-muted hover:text-brand">← 阿吉社区</a>
            <span className="text-line">|</span>
            <a href="/workbench/" className="text-brand hover:underline font-medium">智能工作台 →</a>
          </div>
        </div>
      </div>
    </div>
  );
};
