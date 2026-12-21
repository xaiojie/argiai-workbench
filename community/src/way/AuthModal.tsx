import React from "react";
import { ArrowRight, Lock, ShieldCheck, User, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { getSavedAccount, loginBackend, type AuthState } from "./workbenchBridge";

export function AuthModal({
  open,
  hint,
  onClose,
  onSuccess,
}: {
  open: boolean;
  hint?: string;
  onClose: () => void;
  onSuccess: (auth: AuthState) => void;
}) {
  const [account, setAccount] = React.useState(() => getSavedAccount());
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const pwdRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError("");
    setAccount(getSavedAccount());
    const timer = window.setTimeout(() => pwdRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const state = await loginBackend(account.trim() || "owner", password, remember);
      setPassword("");
      onSuccess(state);
    } catch (err: any) {
      setError(err?.message || "账号或密码不正确，请重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="argi-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="登录 Argi 账号">
      <div className="argi-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="argi-modal-close" onClick={onClose} aria-label="关闭登录弹窗">
          <X size={16} />
        </button>

        <div className="argi-modal-brand">
          <BrandMark />
          <h3>登录 Argi 账号</h3>
          <p>{hint || "登录后即可启用真实 Argi 助理、同步个人中心收藏与无缝使用 AI 工作台。"}</p>
        </div>

        <form onSubmit={submit} className="argi-modal-form" autoComplete="on">
          <label className="argi-field">
            <span>账号</span>
            <div className="argi-input-wrap">
              <User size={15} />
              <input
                id="argi-community-username"
                name="username"
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="owner"
                autoComplete="username"
                required
              />
            </div>
          </label>

          <label className="argi-field">
            <span>密码</span>
            <div className="argi-input-wrap">
              <Lock size={15} />
              <input
                ref={pwdRef}
                id="argi-community-password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入访问密码"
                autoComplete="current-password"
                required
              />
            </div>
          </label>

          <label className="argi-remember-row">
            <span className="argi-remember-left">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>记住登录状态（30 天免重新登录）</span>
            </span>
            <span className="argi-remember-badge">{remember ? "30 天有效" : "本次有效"}</span>
          </label>

          {error ? <div className="argi-modal-err">{error}</div> : null}

          <button type="submit" className="argi-modal-submit" disabled={loading}>
            <span>{loading ? "正在登录…" : "立即登录"}</span>
            <ArrowRight size={15} />
          </button>
        </form>

        <div className="argi-modal-foot">
          <ShieldCheck size={14} />
          <span>标准 HS256 JWT 鉴权，阿吉社区与工作台同源共享登录态</span>
        </div>
      </div>
    </div>
  );
}
