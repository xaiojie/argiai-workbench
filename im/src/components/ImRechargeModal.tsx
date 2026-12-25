import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, CreditCard, Gift, Loader2, ShieldCheck, Sparkles, Ticket, X, Zap } from 'lucide-react';
import { imApi } from '../lib/imApi';

function fmt(v: number | undefined | null): string {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  return n >= 1000 ? n.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : String(Math.round(n * 100) / 100);
}

export const ImRechargeModal: React.FC<{
  open: boolean;
  hint?: string;
  onClose: () => void;
  onRecharged?: (bal: number) => void;
}> = ({ open, hint = '', onClose, onRecharged }) => {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [redeemEnabled, setRedeemEnabled] = useState(true);
  const [selectedPkgId, setSelectedPkgId] = useState('');
  const [selectedChannel, setSelectedChannel] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeOrder, setActiveOrder] = useState<{ order: any; pay_info: any } | null>(null);
  const [paying, setPaying] = useState(false);
  const [redeemCode, setRedeemCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [wRes, pRes] = await Promise.all([imApi.getBillingWallet(), imApi.getBillingPackages()]);
      setWallet(wRes.wallet);
      const pkgs = pRes.packages || [];
      setPackages(pkgs);
      const chs = pRes.channels || wRes.channels || [];
      setChannels(chs);
      setRedeemEnabled(Boolean(pRes.redeem_code_enabled));
      if (!selectedPkgId && pkgs.length) setSelectedPkgId((pkgs.find((p: any) => p.id === 'PKG-standard') || pkgs[0]).id);
      if (chs.length && (!selectedChannel || !chs.some((c: any) => c.id === selectedChannel))) setSelectedChannel(chs[0].id);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '加载积分配置失败' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setActiveOrder(null);
      setFeedback(null);
      load();
    }
  }, [open]);

  if (!open) return null;

  const handleOrder = async () => {
    if (!selectedChannel || !selectedPkgId) return;
    setCreating(true);
    setFeedback(null);
    try {
      const res = await imApi.createPaymentOrder({ package_id: selectedPkgId, channel: selectedChannel });
      setActiveOrder(res);
      if (res.pay_info?.mode === 'redirect' && res.pay_info?.pay_url) {
        window.open(res.pay_info.pay_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '下单失败' });
    } finally {
      setCreating(false);
    }
  };

  const handleSandboxPay = async () => {
    if (!activeOrder) return;
    setPaying(true);
    setFeedback(null);
    try {
      const res = await imApi.sandboxPayOrder(activeOrder.order.order_no);
      setWallet(res.wallet);
      setActiveOrder(null);
      setFeedback({ ok: true, text: `模拟支付成功！已到账 +${fmt(res.order.total_credits)} 积分，当前可用 ${fmt(res.wallet.balance)} 积分。` });
      onRecharged?.(res.wallet.balance);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '模拟支付失败' });
    } finally {
      setPaying(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeeming(true);
    setFeedback(null);
    try {
      const res = await imApi.redeemCreditCode(redeemCode.trim());
      setRedeemCode('');
      setWallet(res.wallet);
      setFeedback({ ok: true, text: `兑换成功！到账 +${fmt(res.credits)} 积分。` });
      onRecharged?.(res.wallet.balance);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || '兑换失败' });
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-surface border border-line rounded-3xl shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <Coins className="w-4 h-4 text-brand" />
              Argi 积分充值中心
            </h2>
            <p className="text-[11px] text-muted mt-0.5">与工作台、阿吉社区共享同一积分钱包，真人单聊/群聊永久免费</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl text-muted hover:text-ink cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {hint && (
          <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
            <Zap className="w-4 h-4 shrink-0" />
            <span>{hint}</span>
          </div>
        )}

        <div className="p-3.5 rounded-2xl bg-brand-soft/50 border border-brand/25 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-muted">当前可用积分</div>
            <div className="text-xl font-bold text-ink">{fmt(wallet?.balance)} <span className="text-xs font-normal text-muted">积分</span></div>
          </div>
          <a href="/workbench/?tab=profile&sub=billing" className="text-xs text-brand font-semibold hover:underline">
            查看完整账单明细 →
          </a>
        </div>

        {feedback && (
          <div className={`p-3 rounded-2xl text-xs border flex items-center gap-2 ${feedback.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'}`}>
            {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="w-4 h-4 animate-spin text-brand" /> 加载中...
          </div>
        ) : activeOrder ? (
          <div className="p-4 rounded-2xl bg-panel border border-brand/30 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ink">{activeOrder.order.title}</span>
              <span className="text-base font-bold text-brand">¥{Number(activeOrder.order.amount_cny).toFixed(2)}</span>
            </div>
            {activeOrder.pay_info?.mode === 'sandbox' ? (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-surface border border-dashed border-brand/40 text-xs text-muted flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand shrink-0" />
                  <span>当前为模拟支付测试模式，点击下方按钮立即模拟付款到账。</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={paying}
                    onClick={handleSandboxPay}
                    className="flex-1 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {paying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {paying ? '模拟入账中...' : '一键模拟支付成功'}
                  </button>
                  <button type="button" onClick={() => setActiveOrder(null)} className="px-3.5 py-2 rounded-xl border border-line text-xs text-muted cursor-pointer">
                    返回
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted space-y-2">
                <div>{activeOrder.pay_info?.hint || '请按提示完成支付'}</div>
                <button type="button" onClick={() => setActiveOrder(null)} className="px-3 py-1.5 rounded-xl border border-line text-xs text-ink cursor-pointer">
                  返回重选
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              {packages.map((p) => {
                const sel = selectedPkgId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPkgId(p.id)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${sel ? 'bg-brand-soft/60 border-brand' : 'bg-panel border-line hover:border-brand/40'}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-ink">{p.title}</span>
                      <span className="text-sm font-extrabold text-brand">¥{Number(p.price_cny).toFixed(p.price_fen % 100 === 0 ? 0 : 2)}</span>
                    </div>
                    <div className="text-xs font-semibold text-ink mt-1">{fmt(p.total_credits)} 积分</div>
                    {p.bonus_credits > 0 && (
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 mt-0.5">
                        <Gift className="w-3 h-3" /> 含赠 {fmt(p.bonus_credits)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {channels.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {channels.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedChannel(c.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${selectedChannel === c.id ? 'bg-brand text-white border-brand' : 'bg-panel border-line text-ink'}`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {c.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={creating || !selectedPkgId}
                  onClick={handleOrder}
                  className="w-full py-2.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-40"
                >
                  {creating ? '正在创建订单...' : '立即充值'}
                </button>
              </div>
            )}
          </>
        )}

        {redeemEnabled && (
          <form onSubmit={handleRedeem} className="pt-3 border-t border-line flex gap-2">
            <div className="relative flex-1">
              <Ticket className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={redeemCode}
                onChange={(e) => setRedeemCode(e.target.value)}
                placeholder="输入卡密兑换码（ARGI-XXXX-...）"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-panel border border-line text-xs font-mono text-ink"
              />
            </div>
            <button type="submit" disabled={redeeming || !redeemCode.trim()} className="px-3.5 py-2 rounded-xl border border-line bg-surface text-xs font-semibold text-brand cursor-pointer disabled:opacity-40">
              {redeeming ? '兑换中' : '兑换'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
