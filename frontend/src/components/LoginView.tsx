import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, Smartphone, Ticket, User, UserPlus } from 'lucide-react';
import { api, getSavedAccount, setSavedAccount, setToken } from '../lib/api';
import { LangSwitcher } from '../lib/i18n';
import { BrandMark } from './BrandMark';

interface LoginViewProps {
  onSuccess: (subject: string) => void;
  sessionExpired?: boolean;
}

type AuthMode = 'password' | 'phone' | 'register';

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, sessionExpired = false }) => {
  const [mode, setMode] = useState<AuthMode>('password');
  const [pubCfg, setPubCfg] = useState({
    self_register: false,
    require_invite_code: true,
    phone_sms_login: false,
    sms_provider: 'debug',
  });

  // Password login
  const [account, setAccount] = useState(() => getSavedAccount());
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);

  // Phone SMS login
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsCooldown, setSmsCooldown] = useState(0);
  const [smsHint, setSmsHint] = useState('');

  // Self-register
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regInvite, setRegInvite] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(sessionExpired ? '登录状态已过期，请重新登录' : '');

  useEffect(() => {
    api
      .publicAuthConfig()
      .then((c) => setPubCfg(c))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (smsCooldown <= 0) return;
    const t = window.setInterval(() => {
      setSmsCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [smsCooldown]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const acc = account.trim();
    if (!acc) {
      setError('请输入登录账号');
      return;
    }
    if (!password) {
      setError('请输入访问密码');
      return;
    }
    setLoading(true);
    try {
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

  const handleSendSms = async () => {
    setError('');
    setSmsHint('');
    if (!phone.trim()) {
      setError('请先输入手机号');
      return;
    }
    try {
      const res = await api.sendSmsCode(phone.trim(), 'login');
      setSmsCooldown(60);
      if (res.debug_code) {
        setSmsHint(`当前为联调模式，验证码：${res.debug_code}`);
      } else {
        setSmsHint('验证码已发送，请查收短信（5 分钟内有效）');
      }
    } catch (err: any) {
      setError(err?.message || '验证码发送失败');
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.loginPhone(phone.trim(), smsCode.trim(), remember);
      setToken(res.token, remember);
      setSavedAccount(remember ? res.subject : '');
      onSuccess(res.subject);
    } catch (err: any) {
      setError(err?.message || '手机号验证码登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.register({
        username: regUsername.trim(),
        password: regPassword,
        display_name: regDisplayName.trim() || undefined,
        phone: regPhone.trim() || undefined,
        invite_code: regInvite.trim() || undefined,
        remember,
      });
      setToken(res.token, remember);
      setSavedAccount(remember ? res.subject : '');
      onSuccess(res.subject);
    } catch (err: any) {
      setError(err?.message || '注册失败，请检查输入信息');
    } finally {
      setLoading(false);
    }
  };

  const hasExtraModes = pubCfg.phone_sms_login || pubCfg.self_register;

  return (
    <div className="min-h-screen flex items-center justify-center bg-panel px-4 py-8 relative">
      <div className="fixed top-4 right-4 z-30">
        <LangSwitcher variant="pill" />
      </div>
      <div className="w-full max-w-sm bg-surface border border-line rounded-3xl shadow-sm p-7">
        <div className="mb-5 space-y-2.5">
          <BrandMark height={28} />
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-brand" />
              ArgiAI · 智能工作台
            </div>
            <p className="text-xs text-muted mt-1">智能对话助理 · 群聊协作 · 安全确认门 · 第二大脑</p>
          </div>
        </div>

        {hasExtraModes && (
          <div className="flex items-center gap-1 p-1 mb-5 rounded-2xl bg-panel border border-line text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError('');
              }}
              className={`flex-1 py-1.5 rounded-xl font-medium transition cursor-pointer ${
                mode === 'password' ? 'bg-surface text-brand shadow-2xs' : 'text-muted hover:text-ink'
              }`}
            >
              密码登录
            </button>
            {pubCfg.phone_sms_login && (
              <button
                type="button"
                onClick={() => {
                  setMode('phone');
                  setError('');
                }}
                className={`flex-1 py-1.5 rounded-xl font-medium transition cursor-pointer ${
                  mode === 'phone' ? 'bg-surface text-brand shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                手机验证码
              </button>
            )}
            {pubCfg.self_register && (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 py-1.5 rounded-xl font-medium transition cursor-pointer ${
                  mode === 'register' ? 'bg-surface text-brand shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                新用户注册
              </button>
            )}
          </div>
        )}

        {mode === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4" autoComplete="on" noValidate>
            <div>
              <label htmlFor="argi-wb-username" className="block text-xs font-medium text-muted mb-1.5">
                登录账号
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="argi-wb-username"
                  name="username"
                  type="text"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
                  placeholder="请输入账号或用户名"
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="argi-wb-password" className="block text-xs font-medium text-muted mb-1.5">
                访问密码
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="argi-wb-password"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition"
                  placeholder="请输入密码"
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
        )}

        {mode === 'phone' && (
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">手机号</label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  placeholder="请输入 11 位手机号"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">短信验证码</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                    placeholder="6 位验证码"
                    required
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendSms}
                  disabled={smsCooldown > 0}
                  className="px-3.5 py-2 rounded-xl border border-line bg-panel text-xs font-medium text-brand hover:border-brand/50 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {smsCooldown > 0 ? `${smsCooldown}s` : '获取验证码'}
                </button>
              </div>
              {smsHint && <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5">{smsHint}</p>}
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
              <span>{loading ? '正在验证...' : '验证并登录'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">用户名 *</label>
              <div className="relative">
                <UserPlus className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  placeholder="3-32 位字母/数字/下划线"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">设置密码 *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  placeholder="至少 6 位字符"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">显示昵称</label>
                <input
                  type="text"
                  value={regDisplayName}
                  onChange={(e) => setRegDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  placeholder="可选"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">手机号</label>
                <input
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand"
                  placeholder="可选"
                />
              </div>
            </div>

            {pubCfg.require_invite_code && (
              <div>
                <label className="block text-xs font-medium text-muted mb-1">邀请码 *</label>
                <div className="relative">
                  <Ticket className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={regInvite}
                    onChange={(e) => setRegInvite(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 text-sm bg-panel border border-line rounded-xl text-ink focus:outline-none focus:border-brand font-mono uppercase"
                    placeholder="请输入管理员发放的邀请码"
                    required
                  />
                </div>
              </div>
            )}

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
              <span>{loading ? '正在注册...' : '注册并进入工作台'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-line space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>与阿吉社区及 Argi IM 同源统一账号体系，登录态安全加密</span>
          </div>
          <a href="/" className="block text-center text-xs text-brand hover:underline font-medium pt-0.5">
            ← 返回阿吉社区浏览
          </a>
        </div>
      </div>
    </div>
  );
};
