import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Loader2, ShieldCheck, Smartphone, UserRound } from 'lucide-react';
import { getSavedAccount, imApi, setSavedAccount, setToken } from '../lib/imApi';
import { LangSwitcher } from '../lib/i18n';
import { BrandMark } from './BrandMark';

export const ImLoginView: React.FC<{
  onAuthenticated: () => Promise<void>;
}> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'phone'>('login');
  const [account, setAccount] = useState(getSavedAccount);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsTip, setSmsTip] = useState('');
  const [allowPhone, setAllowPhone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    imApi
      .publicAuthConfig()
      .then((cfg) => setAllowPhone(Boolean(cfg?.allow_phone_login)))
      .catch(() => {});
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const acc = account.trim();
    if (!acc) {
      setError('请输入账号或用户名');
      return;
    }
    if (!password) {
      setError('请输入密码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await imApi.login(acc, password, remember);
      setToken(res.token, remember);
      setSavedAccount(remember ? acc : '');
      await onAuthenticated();
    } catch (err: any) {
      setError(err?.message || '账号或密码不正确');
    } finally {
      setLoading(false);
    }
  };

  const handleSendSms = async () => {
    setError('');
    setSmsTip('');
    try {
      const r = await imApi.sendSms(phone.trim(), 'login');
      setSmsTip(r.debug_code ? `调试验证码：${r.debug_code}` : '验证码已发送，请注意查收');
    } catch (err: any) {
      setError(err?.message || '发送验证码失败');
    }
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await imApi.loginPhone({ phone: phone.trim(), code: smsCode.trim(), remember });
      setToken(res.token, remember);
      await onAuthenticated();
    } catch (err: any) {
      setError(err?.message || '手机号登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-panel flex items-center justify-center p-4 relative">
      <div className="fixed top-4 right-4 z-30">
        <LangSwitcher variant="pill" />
      </div>
      <div className="w-full max-w-md rounded-3xl bg-surface border border-line shadow-xl p-7 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <BrandMark height={26} />
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-soft text-brand">
              Argi IM 独立端
            </span>
          </div>
          <h1 className="text-xl font-bold text-ink pt-1">登录 Argi IM</h1>
          <p className="text-xs text-muted leading-relaxed">
            统一 <span className="font-mono text-ink">Argi ID</span>，与阿吉社区和 ArgiAI 工作台同源互通：真人沟通、数字员工协同与交办工作一站直达。
          </p>
        </div>

        {allowPhone && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-panel border border-line text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-xl font-medium transition cursor-pointer ${
                mode === 'login' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              账号密码登录
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('phone');
                setError('');
              }}
              className={`py-2 rounded-xl font-medium transition cursor-pointer ${
                mode === 'phone' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              手机号验证码
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handlePasswordLogin} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted">账号 / 用户名</label>
              <div className="relative">
                <UserRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder="请输入账号或用户名"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-panel border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted">密码</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-panel border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
            </div>
            <label className="flex items-center justify-between text-xs text-muted cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="accent-[var(--brand-purple)]"
                />
                30 天保持登录（三端免登互通）
              </span>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              进入 Argi IM
            </button>
          </form>
        ) : (
          <form onSubmit={handlePhoneLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted">手机号</label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="11 位中国大陆手机号"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-panel border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <input
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value)}
                placeholder="6 位短信验证码"
                required
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-panel border border-line text-sm text-ink focus:outline-none focus:border-brand"
              />
              <button
                type="button"
                onClick={handleSendSms}
                className="px-4 py-2.5 rounded-xl border border-line bg-panel text-xs font-semibold text-brand hover:bg-brand-soft cursor-pointer"
              >
                获取验证码
              </button>
            </div>
            {smsTip && <div className="text-xs text-emerald-600 dark:text-emerald-400">{smsTip}</div>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              验证并登录
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-line flex items-center justify-between text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-brand" />
            全链路合规风控保护
          </span>
          <div className="flex items-center gap-3">
            <a href="/" className="hover:text-brand">阿吉社区</a>
            <a href="/workbench/" className="hover:text-brand">AI 工作台</a>
          </div>
        </div>
      </div>
    </div>
  );
};
