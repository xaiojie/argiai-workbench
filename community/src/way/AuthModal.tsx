import React from "react";
import { ArrowRight, KeyRound, Lock, ShieldCheck, Smartphone, Ticket, User, UserPlus, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { CommunityLangSwitcher } from "./LangSwitcher";
import {
  fetchPublicAuthConfig,
  getSavedAccount,
  loginBackend,
  loginPhoneBackend,
  registerBackend,
  sendSmsCodeBackend,
  type AuthState,
  type PublicAuthConfig,
} from "./workbenchBridge";

type ModalMode = "password" | "phone" | "register";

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
  const [mode, setMode] = React.useState<ModalMode>("password");
  const [pubCfg, setPubCfg] = React.useState<PublicAuthConfig>({
    self_register: false,
    require_invite_code: true,
    phone_sms_login: false,
    sms_provider: "debug",
  });

  const [account, setAccount] = React.useState(() => getSavedAccount());
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(true);

  const [phone, setPhone] = React.useState("");
  const [smsCode, setSmsCode] = React.useState("");
  const [smsCooldown, setSmsCooldown] = React.useState(0);
  const [smsHint, setSmsHint] = React.useState("");

  const [regUsername, setRegUsername] = React.useState("");
  const [regPassword, setRegPassword] = React.useState("");
  const [regDisplayName, setRegDisplayName] = React.useState("");
  const [regPhone, setRegPhone] = React.useState("");
  const [regInvite, setRegInvite] = React.useState("");

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const pwdRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError("");
    setSmsHint("");
    setMode("password");
    setAccount(getSavedAccount());
    fetchPublicAuthConfig().then(setPubCfg);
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

  React.useEffect(() => {
    if (smsCooldown <= 0) return;
    const t = window.setInterval(() => setSmsCooldown((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [smsCooldown]);

  if (!open) return null;

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const acc = account.trim();
    if (!acc || !password) {
      setError("请输入账号和密码");
      return;
    }
    setLoading(true);
    try {
      const state = await loginBackend(acc, password, remember);
      setPassword("");
      onSuccess(state);
    } catch (err: any) {
      setError(err?.message || "账号或密码不正确，请重试");
    } finally {
      setLoading(false);
    }
  };

  const handleSendSms = async () => {
    setError("");
    setSmsHint("");
    if (!phone.trim()) {
      setError("请先输入手机号");
      return;
    }
    try {
      const res = await sendSmsCodeBackend(phone.trim(), "login");
      setSmsCooldown(60);
      setSmsHint(res.debug_code ? `联调验证码：${res.debug_code}` : "验证码已发送，请查收短信");
    } catch (err: any) {
      setError(err?.message || "发送验证码失败");
    }
  };

  const submitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const state = await loginPhoneBackend(phone.trim(), smsCode.trim(), remember);
      setSmsCode("");
      onSuccess(state);
    } catch (err: any) {
      setError(err?.message || "手机号验证码登录失败");
    } finally {
      setLoading(false);
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const state = await registerBackend({
        username: regUsername.trim(),
        password: regPassword,
        display_name: regDisplayName.trim() || undefined,
        phone: regPhone.trim() || undefined,
        invite_code: regInvite.trim() || undefined,
        remember,
      });
      setRegPassword("");
      onSuccess(state);
    } catch (err: any) {
      setError(err?.message || "注册失败，请检查输入信息");
    } finally {
      setLoading(false);
    }
  };

  const hasExtraModes = pubCfg.phone_sms_login || pubCfg.self_register;

  return (
    <div className="argi-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="登录 Argi 账号">
      <div className="argi-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="argi-modal-close" onClick={onClose} aria-label="关闭登录弹窗">
          <X size={16} />
        </button>

        <div className="argi-modal-brand">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              width: "100%",
              paddingRight: 40,
              boxSizing: "border-box",
              flexWrap: "wrap",
            }}
          >
            <BrandMark />
            <CommunityLangSwitcher variant="inline" />
          </div>
          <h3>{mode === "register" ? "注册 Argi 账号" : "登录 Argi 账号"}</h3>
          <p>{hint || "登录后即可启用真实 Argi 助理、同步个人中心收藏与无缝使用 AI 工作台。"}</p>
        </div>

        {hasExtraModes ? (
          <div
            style={{
              display: "flex",
              gap: 4,
              padding: 4,
              marginBottom: 14,
              borderRadius: 12,
              background: "var(--w-bg-soft)",
              border: "1px solid var(--w-line-2)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setError("");
              }}
              style={{
                flex: 1,
                padding: "6px 8px",
                borderRadius: 9,
                border: "none",
                fontSize: 12,
                fontWeight: mode === "password" ? 700 : 500,
                background: mode === "password" ? "var(--w-surface)" : "transparent",
                color: mode === "password" ? "var(--w-purple)" : "var(--w-txt-2)",
                cursor: "pointer",
              }}
            >
              密码登录
            </button>
            {pubCfg.phone_sms_login ? (
              <button
                type="button"
                onClick={() => {
                  setMode("phone");
                  setError("");
                }}
                style={{
                  flex: 1,
                  padding: "6px 8px",
                  borderRadius: 9,
                  border: "none",
                  fontSize: 12,
                  fontWeight: mode === "phone" ? 700 : 500,
                  background: mode === "phone" ? "var(--w-surface)" : "transparent",
                  color: mode === "phone" ? "var(--w-purple)" : "var(--w-txt-2)",
                  cursor: "pointer",
                }}
              >
                手机验证码
              </button>
            ) : null}
            {pubCfg.self_register ? (
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                style={{
                  flex: 1,
                  padding: "6px 8px",
                  borderRadius: 9,
                  border: "none",
                  fontSize: 12,
                  fontWeight: mode === "register" ? 700 : 500,
                  background: mode === "register" ? "var(--w-surface)" : "transparent",
                  color: mode === "register" ? "var(--w-purple)" : "var(--w-txt-2)",
                  cursor: "pointer",
                }}
              >
                新用户注册
              </button>
            ) : null}
          </div>
        ) : null}

        {mode === "password" ? (
          <form onSubmit={submitPassword} className="argi-modal-form" autoComplete="on" noValidate>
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
                  placeholder="请输入账号"
                  autoComplete="username"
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
                />
              </div>
            </label>

            <label className="argi-remember-row">
              <span className="argi-remember-left">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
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
        ) : null}

        {mode === "phone" ? (
          <form onSubmit={submitPhone} className="argi-modal-form">
            <label className="argi-field">
              <span>手机号</span>
              <div className="argi-input-wrap">
                <Smartphone size={15} />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="请输入 11 位手机号"
                  required
                />
              </div>
            </label>

            <label className="argi-field">
              <span>短信验证码</span>
              <div style={{ display: "flex", gap: 8 }}>
                <div className="argi-input-wrap" style={{ flex: 1 }}>
                  <KeyRound size={15} />
                  <input
                    type="text"
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value)}
                    placeholder="6 位验证码"
                    required
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendSms}
                  disabled={smsCooldown > 0}
                  style={{
                    padding: "0 12px",
                    borderRadius: 12,
                    border: "1px solid var(--w-line-2)",
                    background: "var(--w-bg-soft)",
                    color: "var(--w-purple)",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: smsCooldown > 0 ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {smsCooldown > 0 ? `${smsCooldown}s` : "获取验证码"}
                </button>
              </div>
              {smsHint ? <span style={{ fontSize: 11.5, color: "#059669", marginTop: 4 }}>{smsHint}</span> : null}
            </label>

            {error ? <div className="argi-modal-err">{error}</div> : null}

            <button type="submit" className="argi-modal-submit" disabled={loading}>
              <span>{loading ? "正在验证…" : "验证并登录"}</span>
              <ArrowRight size={15} />
            </button>
          </form>
        ) : null}

        {mode === "register" ? (
          <form onSubmit={submitRegister} className="argi-modal-form">
            <label className="argi-field">
              <span>用户名 *</span>
              <div className="argi-input-wrap">
                <UserPlus size={15} />
                <input
                  type="text"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="3-32 位字母/数字/下划线"
                  required
                />
              </div>
            </label>

            <label className="argi-field">
              <span>密码 *</span>
              <div className="argi-input-wrap">
                <Lock size={15} />
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="至少 6 位字符"
                  required
                />
              </div>
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label className="argi-field">
                <span>昵称</span>
                <div className="argi-input-wrap">
                  <input
                    type="text"
                    value={regDisplayName}
                    onChange={(e) => setRegDisplayName(e.target.value)}
                    placeholder="可选"
                  />
                </div>
              </label>
              <label className="argi-field">
                <span>手机号</span>
                <div className="argi-input-wrap">
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="可选"
                  />
                </div>
              </label>
            </div>

            {pubCfg.require_invite_code ? (
              <label className="argi-field">
                <span>邀请码 *</span>
                <div className="argi-input-wrap">
                  <Ticket size={15} />
                  <input
                    type="text"
                    value={regInvite}
                    onChange={(e) => setRegInvite(e.target.value)}
                    placeholder="请输入管理员发放的邀请码"
                    required
                  />
                </div>
              </label>
            ) : null}

            {error ? <div className="argi-modal-err">{error}</div> : null}

            <button type="submit" className="argi-modal-submit" disabled={loading}>
              <span>{loading ? "正在注册…" : "注册并登录"}</span>
              <ArrowRight size={15} />
            </button>
          </form>
        ) : null}

        <div className="argi-modal-foot">
          <ShieldCheck size={14} />
          <span>与 AI 工作台和 Argi IM 共享同一账号登录态</span>
        </div>
      </div>
    </div>
  );
}
