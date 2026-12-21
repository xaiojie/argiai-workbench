import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, User } from 'lucide-react';
import { api, setToken } from '../lib/api';
import { BrandMark } from './BrandMark';

interface LoginViewProps {
  onSuccess: (subject: string) => void;
  sessionExpired?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, sessionExpired = false }) => {
  const [account, setAccount] = useState('owner');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(sessionExpired ? '登录状态已过期，请重新登录' : '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(account, password);
      setToken(res.token);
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">登录账号</label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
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
            <label className="block text-xs font-medium text-muted mb-1.5">访问密码</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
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
            <span>全接口默认 Token 鉴权保护，与阿吉社区共享登录态</span>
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
