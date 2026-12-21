import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, User } from 'lucide-react';
import { api, getSavedAccount, setSavedAccount, setToken } from '../lib/api';
import { BrandMark } from './BrandMark';

interface LoginViewProps {
  onSuccess: (subject: string) => void;
  sessionExpired?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, sessionExpired = false }) => {
  const [account, setAccount] = useState(() => getSavedAccount());
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(sessionExpired ? '登录状态已过期，请重新登录' : '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const acc = account.trim() || 'owner';
      const res = await api.login(acc, password, remember);
      setToken(res.token, remember);
      setSavedAccount(remember ? acc : '');
      onSuccess(res.subject);
    } catch (err: any) {
      setError(err?.message || '登录失败，请检查账号和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-panel px-4">
      <div className="w-full max-w-sm bg-surface border border-line rounded-3xl shadow-sm p-7">
        <div className="mb-6 space-y-2.5">
          <BrandMark height={28} />
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-brand" />
              ArgiAI · 智能工作台
            </div>
            <p className="text-xs text-muted mt-1">智能对话助理 · 安全确认门 · 第二大脑</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
          <div>
            <label htmlFor="argi-wb-username" className="block text-xs font-medium text-muted mb-1.5">登录账号</label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="argi-wb-username"
                name="username"
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
                placeholder="owner"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="argi-wb-password" className="block text-xs font-medium text-muted mb-1.5">访问密码</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="argi-wb-password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
                placeholder="请输入密码（默认 argiai-local）"
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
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
                {remember ? '30 天有效' : '本次有效'}
              </span>
            </label>
            <p className="text-[11px] text-muted pl-5">
              {remember ? '持久化保存登录凭证，并支持浏览器密码管理器自动填充' : '仅当前浏览器会话有效，关闭后自动退出'}
            </p>
          </div>

          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-accent text-surface text-sm font-medium hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
          >
            <span>{loading ? '正在验证...' : '进入工作台'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-line space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>标准 HS256 JWT 鉴权保护，与阿吉社区同源共享登录态</span>
          </div>
          <a
            href="/"
            className="block text-center text-xs text-brand hover:underline font-medium pt-0.5"
          >
            ← 返回阿吉社区浏览
          </a>
        </div>
      </div>
    </div>
  );
};
