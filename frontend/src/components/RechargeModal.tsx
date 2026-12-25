import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';

interface RechargeModalProps {
  open?: boolean;
  embedded?: boolean;
  hint?: string;
  onClose?: () => void;
  onRecharged?: (newBalance: number) => void;
}

function formatCredits(v: number | undefined | null): string {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  return n >= 1000 ? n.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : String(Math.round(n * 100) / 100);
}

export const RechargeModal: React.FC<RechargeModalProps> = ({
  open = true,
  embedded = false,
  hint = '',
  onClose,
  onRecharged,
}) => {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [redeemEnabled, setRedeemEnabled] = useState(true);

  const [selectedPkgId, setSelectedPkgId] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [customCny, setCustomCny] = useState('20');
  const [selectedChannel, setSelectedChannel] = useState('');

  const [creating, setCreating] = useState(false);
  const [activeOrder, setActiveOrder] = useState<{ order: any; pay_info: any } | null>(null);
  const [sandboxPaying, setSandboxPaying] = useState(false);
  const [manualNote, setManualNote] = useState('');
  const [manualSubmitted, setManualSubmitted] = useState(false);
  const [paidSuccess, setPaidSuccess] = useState<{ credits: number; balance: number; title: string } | null>(null);

  const [redeemCode, setRedeemCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [wRes, pRes] = await Promise.all([api.getBillingWallet(), api.getBillingPackages()]);
      setWallet(wRes.wallet);
      setConfig(wRes.config);
      const pkgs = pRes.packages || [];
      setPackages(pkgs);
      const chs = pRes.channels || wRes.channels || [];
      setChannels(chs);
      setRedeemEnabled(Boolean(pRes.redeem_code_enabled));
      if (!selectedPkgId && pkgs.length > 0) {
        const popular = pkgs.find((p: any) => p.id === 'PKG-standard') || pkgs[0];
        setSelectedPkgId(popular.id);
      }
      if (chs.length > 0 && (!selectedChannel || !chs.some((c: any) => c.id === selectedChannel))) {
        setSelectedChannel(chs[0].id);
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '加载积分充值配置失败' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (embedded || open) {
      setActiveOrder(null);
      setPaidSuccess(null);
      setFeedback(null);
      setManualSubmitted(false);
      loadData();
    }
  }, [open, embedded]);

  // 轮询待支付订单状态（正式扫码渠道自动感知到账）
  useEffect(() => {
    if (!activeOrder || activeOrder.order?.status === 'paid' || activeOrder.pay_info?.mode === 'sandbox' || activeOrder.pay_info?.mode === 'manual') {
      return;
    }
    const ono = activeOrder.order.order_no;
    const timer = window.setInterval(async () => {
      try {
        const res = await api.getPaymentOrder(ono);
        if (res.order?.status === 'paid') {
          setWallet(res.wallet);
          setPaidSuccess({
            credits: res.order.total_credits,
            balance: res.wallet.balance,
            title: res.order.title,
          });
          setActiveOrder(null);
          onRecharged?.(res.wallet.balance);
        }
      } catch {
        // ignore
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activeOrder]);

  if (!embedded && !open) return null;

  const handleCreateOrder = async () => {
    if (!selectedChannel) {
      setFeedback({ ok: false, text: '当前管理员暂未开启在线支付渠道，请使用下方卡密兑换码或联系管理员' });
      return;
    }
    setCreating(true);
    setFeedback(null);
    setPaidSuccess(null);
    setManualSubmitted(false);
    try {
      const payload = useCustom
        ? { custom_amount_cny: Number(customCny), channel: selectedChannel }
        : { package_id: selectedPkgId, channel: selectedChannel };
      const res = await api.createPaymentOrder(payload);
      setActiveOrder(res);
      if (res.pay_info?.mode === 'redirect' && res.pay_info?.pay_url) {
        window.open(res.pay_info.pay_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '创建充值订单失败' });
    } finally {
      setCreating(false);
    }
  };

  const handleSandboxConfirm = async () => {
    if (!activeOrder) return;
    setSandboxPaying(true);
    setFeedback(null);
    try {
      const res = await api.sandboxPayOrder(activeOrder.order.order_no);
      setWallet(res.wallet);
      setPaidSuccess({
        credits: res.order.total_credits,
        balance: res.wallet.balance,
        title: res.order.title,
      });
      setActiveOrder(null);
      onRecharged?.(res.wallet.balance);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '模拟支付失败' });
    } finally {
      setSandboxPaying(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeeming(true);
    setFeedback(null);
    try {
      const res = await api.redeemCreditCode(redeemCode.trim());
      setRedeemCode('');
      setWallet(res.wallet);
      setFeedback({
        ok: true,
        text: `兑换成功！已到账 +${formatCredits(res.credits)} 积分，当前可用 ${formatCredits(res.wallet.balance)} 积分。`,
      });
      onRecharged?.(res.wallet.balance);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '兑换码无效或已被核销' });
    } finally {
      setRedeeming(false);
    }
  };

  const selectedPkg = packages.find((p) => p.id === selectedPkgId);
  const cpc = Number(config?.credits_per_cny || 1000);
  const customCreditsPreview = Math.max(0, Math.round(Number(customCny || 0) * cpc));

  const body = (
    <div className="space-y-4">
      {hint && (
        <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
          <Zap className="w-4 h-4 shrink-0" />
          <span>{hint}</span>
        </div>
      )}

      {/* Wallet Header Bar */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-brand/12 via-brand-soft/60 to-surface border border-brand/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-brand text-white flex items-center justify-center shrink-0 shadow-sm">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-muted flex items-center gap-2">
              <span>当前可用积分</span>
              {wallet?.exempt && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                  超管免扣已生效
                </span>
              )}
            </div>
            <div className="text-2xl font-bold text-ink leading-tight flex items-baseline gap-1.5">
              <span>{formatCredits(wallet?.balance)}</span>
              <span className="text-xs font-medium text-muted">积分</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-muted">
          <div>
            <div>充值永久积分</div>
            <div className="text-xs font-semibold text-ink">{formatCredits(wallet?.paid_credits)}</div>
          </div>
          <div className="w-px h-6 bg-line" />
          <div>
            <div>赠送/卡密积分</div>
            <div className="text-xs font-semibold text-brand">{formatCredits(wallet?.grant_credits)}</div>
          </div>
          <div className="w-px h-6 bg-line" />
          <div>
            <div>换算基准</div>
            <div className="text-xs font-semibold text-ink">¥1 = {cpc.toLocaleString()} 积分</div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs border flex items-center justify-between gap-2 ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {paidSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            <span>充值成功！「{paidSuccess.title}」已实时到账</span>
          </div>
          <div className="text-xs">
            本次到账 <b>+{formatCredits(paidSuccess.credits)} 积分</b>，当前总可用余额：<b>{formatCredits(paidSuccess.balance)} 积分</b>。你现在可以立即继续使用所有已启用大模型。
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted">
          <Loader2 className="w-4 h-4 animate-spin text-brand" />
          <span>正在加载充值套餐与支付通道...</span>
        </div>
      ) : activeOrder ? (
        /* Active Order Checkout Step */
        <div className="p-5 rounded-2xl bg-panel border border-brand/30 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <div className="text-sm font-bold text-ink flex items-center gap-2">
                <QrCode className="w-4 h-4 text-brand" />
                <span>待支付订单：{activeOrder.order.title}</span>
              </div>
              <div className="text-[11px] text-muted font-mono mt-0.5">
                订单号：{activeOrder.order.order_no} · 到账 {formatCredits(activeOrder.order.total_credits)} 积分
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-bold text-brand">¥{Number(activeOrder.order.amount_cny).toFixed(2)}</div>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="text-[11px] text-muted hover:text-ink underline cursor-pointer"
              >
                返回重选套餐
              </button>
            </div>
          </div>

          {activeOrder.pay_info?.mode === 'sandbox' && (
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-surface border border-dashed border-brand/40">
              <div className="w-32 h-32 rounded-2xl bg-brand-soft/60 border border-brand/30 flex flex-col items-center justify-center text-brand shrink-0 p-3 text-center">
                <Sparkles className="w-8 h-8 mb-1" />
                <span className="text-[11px] font-bold">测试沙箱收银台</span>
                <span className="text-[10px] font-mono opacity-80 mt-0.5">¥{Number(activeOrder.order.amount_cny).toFixed(2)}</span>
              </div>
              <div className="flex-1 space-y-3 text-xs">
                <div className="font-semibold text-ink">模拟支付模式已开启（无需真实扣款）</div>
                <p className="text-muted leading-relaxed">
                  {activeOrder.pay_info.hint || '点击下方按钮将立即触发幂等支付回调，向当前账号实时发放本金与加赠积分。'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sandboxPaying}
                    onClick={handleSandboxConfirm}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                  >
                    {sandboxPaying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {sandboxPaying ? '模拟入账中...' : `一键模拟支付成功（+¥${Number(activeOrder.order.amount_cny).toFixed(2)}）`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrder(null)}
                    className="px-3.5 py-2 rounded-xl border border-line text-xs text-muted hover:text-ink cursor-pointer"
                  >
                    取消订单
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeOrder.pay_info?.mode === 'qr' && (
            <div className="p-4 rounded-2xl bg-surface border border-line text-center space-y-3">
              <div className="text-xs font-semibold text-ink">{activeOrder.pay_info.hint}</div>
              <div className="p-3 rounded-xl bg-panel border border-line font-mono text-[11px] break-all max-w-md mx-auto text-muted">
                {activeOrder.pay_info.qr_code}
              </div>
              <div className="flex items-center justify-center gap-2 text-[11px] text-brand">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>正在自动等待支付回调，支付成功后自动刷新余额...</span>
              </div>
            </div>
          )}

          {activeOrder.pay_info?.mode === 'redirect' && (
            <div className="p-4 rounded-2xl bg-surface border border-line space-y-3 text-center">
              <div className="text-xs text-ink">{activeOrder.pay_info.hint}</div>
              <div className="flex items-center justify-center gap-2">
                <a
                  href={activeOrder.pay_info.pay_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold"
                >
                  打开支付页面 <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await api.getPaymentOrder(activeOrder.order.order_no);
                    if (r.order?.status === 'paid') {
                      setWallet(r.wallet);
                      setPaidSuccess({ credits: r.order.total_credits, balance: r.wallet.balance, title: r.order.title });
                      setActiveOrder(null);
                      onRecharged?.(r.wallet.balance);
                    } else {
                      setFeedback({ ok: false, text: '尚未收到支付结果，请确认付款后再试' });
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-line text-xs text-ink cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> 我已支付，同步结果
                </button>
              </div>
            </div>
          )}

          {activeOrder.pay_info?.mode === 'manual' && (
            <div className="p-4 rounded-2xl bg-surface border border-line space-y-3 text-xs">
              <p className="text-muted">{activeOrder.pay_info.hint}</p>
              <div className="flex flex-wrap gap-4">
                {activeOrder.pay_info.wechat_qr_url && (
                  <div className="text-center space-y-1">
                    <img src={activeOrder.pay_info.wechat_qr_url} alt="微信收款码" className="w-36 h-36 rounded-xl border border-line object-contain bg-white p-1" />
                    <div className="text-[11px] text-muted">微信收款码</div>
                  </div>
                )}
                {activeOrder.pay_info.alipay_qr_url && (
                  <div className="text-center space-y-1">
                    <img src={activeOrder.pay_info.alipay_qr_url} alt="支付宝收款码" className="w-36 h-36 rounded-xl border border-line object-contain bg-white p-1" />
                    <div className="text-[11px] text-muted">支付宝收款码</div>
                  </div>
                )}
              </div>
              {manualSubmitted ? (
                <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
                  已提交转账凭证，管理员后台核对通过后积分将自动到账。
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={manualNote}
                    onChange={(e) => setManualNote(e.target.value)}
                    placeholder="填写付款人昵称或转账单号后 6 位..."
                    className="flex-1 px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!manualNote.trim()) return;
                      await api.submitManualTransfer(activeOrder.order.order_no, manualNote.trim());
                      setManualSubmitted(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
                  >
                    我已完成转账
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Package Selection Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">1. 选择积分充值档位</span>
              {config?.allow_custom_recharge && (
                <button
                  type="button"
                  onClick={() => setUseCustom((v) => !v)}
                  className="text-xs text-brand hover:underline cursor-pointer"
                >
                  {useCustom ? '切回推荐套餐' : '自定义充值金额'}
                </button>
              )}
            </div>

            {!useCustom ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {packages.map((p) => {
                  const sel = selectedPkgId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPkgId(p.id)}
                      className={`relative p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                        sel
                          ? 'bg-brand-soft/60 border-brand shadow-xs'
                          : 'bg-panel border-line hover:border-brand/40'
                      }`}
                    >
                      {p.badge && (
                        <span className="absolute -top-2 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand text-white shadow-xs">
                          {p.badge}
                        </span>
                      )}
                      <div>
                        <div className="text-xs font-bold text-ink">{p.title}</div>
                        <div className="text-lg font-extrabold text-brand mt-1">
                          ¥{Number(p.price_cny).toFixed(p.price_fen % 100 === 0 ? 0 : 2)}
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-ink">
                          {formatCredits(p.total_credits)} 积分
                        </div>
                        {p.bonus_credits > 0 && (
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                            <Gift className="w-3 h-3" /> 含赠 {formatCredits(p.bonus_credits)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-panel border border-line flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-ink">¥</span>
                  <input
                    type="number"
                    min={config?.min_custom_cny || 1}
                    max={config?.max_custom_cny || 5000}
                    value={customCny}
                    onChange={(e) => setCustomCny(e.target.value)}
                    className="w-28 px-3 py-2 rounded-xl bg-surface border border-line text-sm font-bold text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <span className="text-xs text-muted">
                  预计到账 <b className="text-brand">{customCreditsPreview.toLocaleString()} 积分</b>
                  （范围 ¥{config?.min_custom_cny || 1} ~ ¥{config?.max_custom_cny || 5000}）
                </span>
              </div>
            )}
          </div>

          {/* Payment Channel Selector */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-ink">2. 选择支付方式</div>
            {channels.length === 0 ? (
              <div className="p-3 rounded-xl bg-panel border border-line text-xs text-muted">
                当前未开启在线支付渠道，请使用下方卡密兑换码或联系管理员人工充值。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {channels.map((c) => {
                  const sel = selectedChannel === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedChannel(c.id)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        sel
                          ? 'bg-brand-soft/50 border-brand text-ink'
                          : 'bg-panel border-line text-ink hover:border-brand/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span className="truncate">{c.name}</span>
                          {c.badge && (
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-full font-medium shrink-0 ${
                                c.is_sandbox
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-brand/15 text-brand'
                              }`}
                            >
                              {c.badge}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted truncate mt-0.5">{c.desc}</div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          sel ? 'border-brand bg-brand' : 'border-line'
                        }`}
                      >
                        {sel && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {channels.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-muted">
                  应付：
                  <b className="text-base text-brand ml-1">
                    ¥{useCustom ? Number(customCny || 0).toFixed(2) : Number(selectedPkg?.price_cny || 0).toFixed(2)}
                  </b>
                  <span className="ml-2">
                    到账 {useCustom ? customCreditsPreview.toLocaleString() : formatCredits(selectedPkg?.total_credits)} 积分
                  </span>
                </div>
                <button
                  type="button"
                  disabled={creating || (!useCustom && !selectedPkgId)}
                  onClick={handleCreateOrder}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-40"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                  {creating ? '正在创建订单...' : '立即去支付'}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Redeem Code Section */}
      {redeemEnabled && (
        <form onSubmit={handleRedeem} className="pt-3 border-t border-line space-y-2">
          <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
            <Ticket className="w-3.5 h-3.5 text-brand" />
            <span>卡密 / 兑换码充值</span>
          </div>
          <div className="flex gap-2">
            <input
              value={redeemCode}
              onChange={(e) => setRedeemCode(e.target.value)}
              placeholder="输入兑换码（如 ARGI-XXXX-XXXX-XXXX）"
              className="flex-1 px-3 py-2 rounded-xl bg-panel border border-line text-xs font-mono text-ink focus:outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={redeeming || !redeemCode.trim()}
              className="px-4 py-2 rounded-xl bg-surface border border-line hover:border-brand text-xs font-semibold text-ink hover:text-brand transition cursor-pointer disabled:opacity-40"
            >
              {redeeming ? '核销中...' : '立即兑换'}
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-surface border border-line rounded-3xl shadow-2xl p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Coins className="w-4 h-4 text-brand" />
              积分充值中心
            </h2>
            <p className="text-[11px] text-muted mt-0.5">
              全站通用积分钱包（工作台对话、异步任务、Argi IM 数字员工与社区助理共享余额）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {body}
      </div>
    </div>
  );
};
