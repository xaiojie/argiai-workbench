import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  FlaskConical,
  Gift,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatAdminStatus, formatCny, formatTime, Modal, SectionHeader, ToggleSwitch } from './UiKit';
import { ModelIcon } from './ModelIcon';

const StatCard: React.FC<{
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'brand' | 'blue' | 'emerald' | 'amber';
}> = ({ label, value, sub, icon: Icon, tone = 'brand' }) => {
  const toneCls: Record<string, string> = {
    brand: 'bg-brand-soft text-brand',
    blue: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
    emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    amber: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  };
  return (
    <div className="bg-surface border border-line rounded-2xl p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-muted">{label}</div>
        <div className="text-xl font-bold text-ink mt-1 font-mono tracking-tight truncate">{value}</div>
        {sub && <div className="text-[11px] text-muted mt-1 truncate">{sub}</div>}
      </div>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${toneCls[tone] || toneCls.brand}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
};

type BillingTab = 'overview' | 'models' | 'packages' | 'orders' | 'codes';

function fmtCredits(v: any): string {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  return n >= 1000 ? n.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : String(Math.round(n * 100) / 100);
}

export const BillingSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [tab, setTab] = useState<BillingTab>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<any>(null);
  const [bcfg, setBcfg] = useState<any>({
    billing_enabled: true,
    credits_per_cny: 1000,
    base_credits_per_1k_tokens: 2.0,
    register_gift_credits: 2000,
    daily_free_credits: 0,
    min_start_credits: 1,
    super_admin_exempt: true,
    show_message_cost: true,
    allow_custom_recharge: true,
    min_custom_cny: 1,
    max_custom_cny: 5000,
  });
  const [channels, setChannels] = useState<any>({
    sandbox_enabled: true,
    redeem_code_enabled: true,
    wechat_enabled: false,
    alipay_enabled: false,
    epay_enabled: false,
    stripe_enabled: false,
    manual_qr_enabled: false,
  });
  const [savingCfg, setSavingCfg] = useState(false);

  // Models multiplier table
  const [models, setModels] = useState<any[]>([]);
  const [autoMargin, setAutoMargin] = useState('1.5');
  const [autoPricing, setAutoPricing] = useState(false);
  const [savingModelId, setSavingModelId] = useState('');

  // Packages
  const [packages, setPackages] = useState<any[]>([]);
  const [pkgModal, setPkgModal] = useState(false);
  const [editingPkg, setEditingPkg] = useState<any | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgSub, setPkgSub] = useState('');
  const [pkgPrice, setPkgPrice] = useState('49');
  const [pkgCredits, setPkgCredits] = useState('49000');
  const [pkgBonus, setPkgBonus] = useState('3000');
  const [pkgBadge, setPkgBadge] = useState('');
  const [pkgLimit, setPkgLimit] = useState('0');
  const [pkgSort, setPkgSort] = useState('50');
  const [pkgEnabled, setPkgEnabled] = useState(true);

  // Orders, Wallets & Ledger
  const [orders, setOrders] = useState<any[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [wallets, setWallets] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [adjUserId, setAdjUserId] = useState('');
  const [adjDelta, setAdjDelta] = useState('1000');
  const [adjBucket, setAdjBucket] = useState<'grant' | 'paid'>('grant');
  const [adjNote, setAdjNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Redemption Codes
  const [codes, setCodes] = useState<any[]>([]);
  const [genCredits, setGenCredits] = useState('5000');
  const [genCount, setGenCount] = useState('5');
  const [genMaxUses, setGenMaxUses] = useState('1');
  const [genNote, setGenNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [lastBatchCsv, setLastBatchCsv] = useState<{ batch_no: string; csv: string; items: any[] } | null>(null);

  const canManage = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.manage');

  const load = async () => {
    setLoading(true);
    const tid = scopeTenant !== '*' ? scopeTenant : undefined;
    try {
      const [ovRes, mRes, pRes, oRes, wRes, lRes, cRes] = await Promise.all([
        adminApi.getBillingOverview({ tenant_id: tid, days: 14 }),
        adminApi.listProviderModels().catch(() => ({ items: [] })),
        adminApi.listBillingPackages().catch(() => ({ items: [] })),
        adminApi.listBillingOrders({ tenant_id: tid, limit: 100 }).catch(() => ({ items: [] })),
        adminApi.listBillingWallets(tid).catch(() => ({ items: [] })),
        adminApi.listBillingLedger({ tenant_id: tid, limit: 80 }).catch(() => ({ items: [] })),
        adminApi.listRedemptionCodes({ limit: 150 }).catch(() => ({ items: [] })),
      ]);
      setOverview(ovRes);
      if (ovRes.billing_config) setBcfg(ovRes.billing_config);
      if (ovRes.payment_channels) setChannels(ovRes.payment_channels);
      setModels(mRes.items || []);
      setPackages(pRes.items || []);
      setOrders(oRes.items || []);
      setWallets(wRes.items || []);
      setLedger(lRes.items || []);
      setCodes(cRes.items || []);
      if (!adjUserId && wRes.items?.length) setAdjUserId(wRes.items[0].owner_id);
    } catch (err: any) {
      onToast(err?.message || '加载计费与支付中心失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [scopeTenant]);

  const saveConfig = async (overrideCfg?: Record<string, any>, overrideCh?: Record<string, any>) => {
    setSavingCfg(true);
    try {
      const res = await adminApi.saveBillingConfig({
        billing_config: overrideCfg ?? bcfg,
        payment_channels: overrideCh ?? channels,
      });
      if (res.billing_config) setBcfg(res.billing_config);
      if (res.payment_channels) setChannels(res.payment_channels);
      onToast('计费规则与支付渠道开关已保存生效');
    } catch (err: any) {
      onToast(err?.message || '保存配置失败', false);
    } finally {
      setSavingCfg(false);
    }
  };

  const quickToggleSandbox = async (nextOn: boolean) => {
    const nextCh = { ...channels, sandbox_enabled: nextOn };
    setChannels(nextCh);
    await saveConfig(undefined, { sandbox_enabled: nextOn });
  };

  const quickToggleBilling = async (nextOn: boolean) => {
    const nextCfg = { ...bcfg, billing_enabled: nextOn };
    setBcfg(nextCfg);
    await saveConfig({ billing_enabled: nextOn }, undefined);
  };

  const handleAutoPrice = async () => {
    setAutoPricing(true);
    try {
      const margin = Math.max(0.1, Number(autoMargin) || 1.5);
      const res = await adminApi.autoPriceModels(margin);
      setModels(res.items || []);
      onToast(`已按 ${margin}x 毛利系数一键更新 ${res.updated} 个模型倍率`);
    } catch (err: any) {
      onToast(err?.message || '批量配平失败', false);
    } finally {
      setAutoPricing(false);
    }
  };

  const saveSingleModelRate = async (m: any) => {
    setSavingModelId(m.id);
    try {
      await adminApi.updateModelBilling(m.id, {
        billing_mode: m.billing_mode || 'token',
        input_multiplier: Number(m.input_multiplier) || 0,
        output_multiplier: Number(m.output_multiplier) || 0,
        fixed_credits: Number(m.fixed_credits) || 0,
      });
      onToast(`模型「${m.display_name}」计费倍率已生效`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '保存倍率失败', false);
    } finally {
      setSavingModelId('');
    }
  };

  const openPkgModal = (pkg?: any) => {
    setEditingPkg(pkg || null);
    setPkgTitle(pkg?.title || '');
    setPkgSub(pkg?.subtitle || '');
    setPkgPrice(String(pkg?.price_cny ?? 49));
    setPkgCredits(String(pkg?.credits ?? 49000));
    setPkgBonus(String(pkg?.bonus_credits ?? 0));
    setPkgBadge(pkg?.badge || '');
    setPkgLimit(String(pkg?.limit_per_user ?? 0));
    setPkgSort(String(pkg?.sort_order ?? 50));
    setPkgEnabled(pkg ? Boolean(pkg.enabled) : true);
    setPkgModal(true);
  };

  const submitPkg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertBillingPackage({
        id: editingPkg?.id || undefined,
        title: pkgTitle.trim(),
        subtitle: pkgSub.trim(),
        price_cny: Number(pkgPrice),
        credits: Number(pkgCredits),
        bonus_credits: Number(pkgBonus) || 0,
        badge: pkgBadge.trim(),
        limit_per_user: Number(pkgLimit) || 0,
        sort_order: Number(pkgSort) || 50,
        enabled: pkgEnabled,
      });
      setPkgModal(false);
      onToast('充值套餐已保存');
      await load();
    } catch (err: any) {
      onToast(err?.message || '保存套餐失败', false);
    }
  };

  const submitManualAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjUserId || !Number(adjDelta)) return;
    setAdjusting(true);
    try {
      const res = await adminApi.adjustUserWallet({
        user_id: adjUserId,
        delta_credits: Number(adjDelta),
        bucket: adjBucket,
        note: adjNote.trim() || '后台手动调账',
      });
      setAdjNote('');
      onToast(`调账成功！变动 ${res.delta_credits > 0 ? '+' : ''}${res.delta_credits} 积分，最新余额 ${res.wallet.balance} 积分`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '调账失败', false);
    } finally {
      setAdjusting(false);
    }
  };

  const submitGenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await adminApi.createRedemptionCodes({
        credits: Number(genCredits) || 1000,
        count: Number(genCount) || 5,
        max_uses: Number(genMaxUses) || 1,
        note: genNote.trim(),
      });
      setLastBatchCsv({ batch_no: res.batch_no, csv: res.csv, items: res.items });
      setGenNote('');
      onToast(`已生成 ${res.total} 张面额 ${genCredits} 积分卡密（批次 ${res.batch_no}）`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '生成卡密失败', false);
    } finally {
      setGenerating(false);
    }
  };

  const downloadCsv = (filename: string, csvText: string) => {
    const blob = new Blob(['\ufeff' + csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = overview?.summary || {};
  const visibleOrders = orderStatusFilter ? orders.filter((o) => o.status === orderStatusFilter) : orders;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="计费、积分钱包、模型倍率与支付中心"
        subtitle="一站式配置全站模型扣费总开关、可调模拟支付（测试沙箱）与正式微信/支付宝/易支付/Stripe 渠道、各模型倍率、充值套餐与卡密发卡"
        actions={
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
          </button>
        }
      />

      {/* Top Quick Master Switches Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
            channels.sandbox_enabled
              ? 'bg-amber-500/10 border-amber-500/35'
              : 'bg-surface border-line'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-ink flex items-center gap-2">
                <span>模拟支付（测试沙箱）总开关</span>
                <Badge tone={channels.sandbox_enabled ? 'amber' : 'default'}>
                  {channels.sandbox_enabled ? '当前已开启' : '已关闭'}
                </Badge>
              </div>
              <div className="text-[11px] text-muted mt-0.5 leading-relaxed">
                开启时前台收银台支持「一键模拟支付到账」跑通完整购买与扣费闭环；接入正式微信/支付宝商户号上线收款时，直接关闭此开关即可禁止模拟下单。
              </div>
            </div>
          </div>
          <ToggleSwitch
            checked={Boolean(channels.sandbox_enabled)}
            disabled={!canManage || savingCfg}
            onChange={quickToggleSandbox}
          />
        </div>

        <div className="p-4 rounded-2xl bg-surface border border-line flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-ink flex items-center gap-2">
                <span>全站模型积分计费与拦截总开关</span>
                <Badge tone={bcfg.billing_enabled ? 'green' : 'default'}>
                  {bcfg.billing_enabled ? '真实扣费中' : '免费模式'}
                </Badge>
              </div>
              <div className="text-[11px] text-muted mt-0.5 leading-relaxed">
                开启后调用工作台对话、异步任务、Argi IM 数字员工均实时验资并按模型倍率扣积分（0 余额弹充值）；关闭后退化为仅记录 Token 不拦截。
              </div>
            </div>
          </div>
          <ToggleSwitch
            checked={Boolean(bcfg.billing_enabled)}
            disabled={!canManage || savingCfg}
            onChange={quickToggleBilling}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview' as const, label: '营收毛利与计费规则', icon: TrendingUp },
          { id: 'models' as const, label: `模型倍率调价台 (${models.length})`, icon: Sliders },
          { id: 'packages' as const, label: `充值套餐与支付渠道 (${packages.length})`, icon: CreditCard },
          { id: 'orders' as const, label: `订单对账与人工调账 (${orders.length})`, icon: Receipt },
          { id: 'codes' as const, label: `兑换码 / 卡密发卡台 (${codes.length})`, icon: Ticket },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                tab === t.id ? 'bg-brand text-white border-brand' : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Overview & Rules */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="累计充值实收"
              value={`¥${Number(summary.total_revenue_cny || 0).toFixed(2)}`}
              sub={`今日 ¥${Number(summary.today_revenue_cny || 0).toFixed(2)} · 付费订单 ${summary.paid_orders_count || 0} 笔`}
              icon={CreditCard}
              tone="brand"
            />
            <StatCard
              label="流通积分总池"
              value={fmtCredits((summary.circulating_paid_credits || 0) + (summary.circulating_grant_credits || 0))}
              sub={`充值 ${fmtCredits(summary.circulating_paid_credits)} · 赠送 ${fmtCredits(summary.circulating_grant_credits)}`}
              icon={Wallet}
              tone="blue"
            />
            <StatCard
              label="近 14 日积分消耗折算"
              value={`¥${Number(summary.period_credit_value_cny || 0).toFixed(4)}`}
              sub={`消耗 ${fmtCredits(summary.period_consumed_credits)} 积分 · 累计 ${fmtCredits(summary.total_consumed_credits)}`}
              icon={Coins}
              tone="emerald"
            />
            <StatCard
              label="近 14 日测算毛利"
              value={formatCny(summary.period_gross_profit_cny, 4)}
              sub={`上游估算 API 成本 ${formatCny(summary.period_upstream_cost_cny, 4)}`}
              icon={TrendingUp}
              tone={(summary.period_gross_profit_cny || 0) >= 0 ? 'emerald' : 'amber'}
            />
          </div>

          <Card
            title="全局积分汇率、赠送策略与扣费规则"
            subtitle="修改后立即对工作台、Argi IM 与社区助理同步生效"
            right={
              canManage && (
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={() => saveConfig()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingCfg ? '保存中...' : '保存计费规则'}
                </button>
              )
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">汇率基准（¥1 兑换积分数）</label>
                <input
                  type="number"
                  min={1}
                  value={bcfg.credits_per_cny ?? 1000}
                  disabled={!canManage}
                  onChange={(e) => setBcfg((p: any) => ({ ...p, credits_per_cny: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">1.0x 模型基准价（积分 / 1K Tokens）</label>
                <input
                  type="number"
                  step="0.1"
                  min={0.01}
                  value={bcfg.base_credits_per_1k_tokens ?? 2.0}
                  disabled={!canManage}
                  onChange={(e) => setBcfg((p: any) => ({ ...p, base_credits_per_1k_tokens: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">新用户注册/初始化赠送体验积分</label>
                <input
                  type="number"
                  min={0}
                  value={bcfg.register_gift_credits ?? 2000}
                  disabled={!canManage}
                  onChange={(e) => setBcfg((p: any) => ({ ...p, register_gift_credits: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">每日登录免费补足积分（0 = 关闭）</label>
                <input
                  type="number"
                  min={0}
                  value={bcfg.daily_free_credits ?? 0}
                  disabled={!canManage}
                  onChange={(e) => setBcfg((p: any) => ({ ...p, daily_free_credits: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">发起对话最低余额门槛（积分）</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={bcfg.min_start_credits ?? 1}
                  disabled={!canManage}
                  onChange={(e) => setBcfg((p: any) => ({ ...p, min_start_credits: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">自定义起充 (¥)</label>
                  <input
                    type="number"
                    min={1}
                    value={bcfg.min_custom_cny ?? 1}
                    disabled={!canManage}
                    onChange={(e) => setBcfg((p: any) => ({ ...p, min_custom_cny: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">单笔上限 (¥)</label>
                  <input
                    type="number"
                    min={10}
                    value={bcfg.max_custom_cny ?? 5000}
                    disabled={!canManage}
                    onChange={(e) => setBcfg((p: any) => ({ ...p, max_custom_cny: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4 pt-4 border-t border-line">
              <div className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-ink">平台超管免扣积分</div>
                  <div className="text-[10px] text-muted">owner / super_admin 调试免拦截</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(bcfg.super_admin_exempt)}
                  disabled={!canManage}
                  onChange={(v) => setBcfg((p: any) => ({ ...p, super_admin_exempt: v }))}
                />
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-ink">前台展示单轮消耗提示</div>
                  <div className="text-[10px] text-muted">对话完成后轻提示消耗积分</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(bcfg.show_message_cost)}
                  disabled={!canManage}
                  onChange={(v) => setBcfg((p: any) => ({ ...p, show_message_cost: v }))}
                />
              </div>
              <div className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-ink">允许用户自定义充值金额</div>
                  <div className="text-[10px] text-muted">除套餐外支持自由输入元数</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(bcfg.allow_custom_recharge)}
                  disabled={!canManage}
                  onChange={(v) => setBcfg((p: any) => ({ ...p, allow_custom_recharge: v }))}
                />
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Model Multipliers Table */}
      {tab === 'models' && (
        <Card
          title="模型计费倍率调价台（行内实时可调）"
          subtitle={`公式：消耗积分 = (输入 Tokens × ${bcfg.base_credits_per_1k_tokens ?? 2} × 输入倍率 + 输出 Tokens × ${bcfg.base_credits_per_1k_tokens ?? 2} × 输出倍率) / 1000`}
          right={
            canManage && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted hidden sm:inline">目标毛利系数：</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="10"
                  value={autoMargin}
                  onChange={(e) => setAutoMargin(e.target.value)}
                  className="w-16 px-2 py-1 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                />
                <button
                  type="button"
                  disabled={autoPricing}
                  onClick={handleAutoPrice}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {autoPricing ? '配平中...' : '一键按成本配平全部倍率'}
                </button>
              </div>
            )
          }
        >
          {models.length === 0 ? (
            <EmptyState text="暂无模型目录，请先在「模型 / Skill / MCP」中拉取或新增模型" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] text-muted">
                    <th className="py-2 pr-3">模型</th>
                    <th className="py-2 pr-3">状态</th>
                    <th className="py-2 pr-3">计费模式</th>
                    <th className="py-2 pr-3">输入倍率</th>
                    <th className="py-2 pr-3">输出倍率</th>
                    <th className="py-2 pr-3">按次固定积分</th>
                    <th className="py-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {models.map((m, idx) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <ModelIcon icon={m.icon || m.provider_icon || 'openai'} size={18} />
                          <div>
                            <div className="font-semibold text-ink">{m.display_name}</div>
                            <div className="text-[10px] font-mono text-muted">{m.model_id} · {m.provider_name || m.provider_id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={m.enabled ? 'green' : 'default'}>{m.enabled ? '已启用' : '未启用'}</Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={m.billing_mode || 'token'}
                          disabled={!canManage}
                          onChange={(e) =>
                            setModels((prev) => prev.map((x, i) => (i === idx ? { ...x, billing_mode: e.target.value } : x)))
                          }
                          className="px-2 py-1 rounded-lg bg-panel border border-line text-xs text-ink"
                        >
                          <option value="token">按 Token 倍率</option>
                          <option value="per_call">按次固定积分</option>
                          <option value="free">限时免费 (0)</option>
                        </select>
                      </td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          disabled={!canManage || m.billing_mode !== 'token'}
                          value={m.input_multiplier ?? 1}
                          onChange={(e) =>
                            setModels((prev) => prev.map((x, i) => (i === idx ? { ...x, input_multiplier: e.target.value } : x)))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-panel border border-line text-xs font-mono text-ink disabled:opacity-40"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          disabled={!canManage || m.billing_mode !== 'token'}
                          value={m.output_multiplier ?? 4}
                          onChange={(e) =>
                            setModels((prev) => prev.map((x, i) => (i === idx ? { ...x, output_multiplier: e.target.value } : x)))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-panel border border-line text-xs font-mono text-ink disabled:opacity-40"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          disabled={!canManage || m.billing_mode !== 'per_call'}
                          value={m.fixed_credits ?? 0}
                          onChange={(e) =>
                            setModels((prev) => prev.map((x, i) => (i === idx ? { ...x, fixed_credits: e.target.value } : x)))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-panel border border-line text-xs font-mono text-ink disabled:opacity-40"
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        {canManage && (
                          <button
                            type="button"
                            disabled={savingModelId === m.id}
                            onClick={() => saveSingleModelRate(m)}
                            className="px-3 py-1 rounded-lg bg-brand-soft text-brand hover:bg-brand hover:text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40"
                          >
                            {savingModelId === m.id ? '保存中' : '保存'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Packages & Payment Channels */}
      {tab === 'packages' && (
        <div className="space-y-5">
          <Card
            title={`积分充值套餐配置（${packages.length}）`}
            subtitle="前台收银台与个人中心自动按排序展示已上架套餐；订单金额与赠送积分 100% 由服务端套餐表锁定"
            right={
              canManage && (
                <button
                  type="button"
                  onClick={() => openPkgModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 新增套餐
                </button>
              )
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {packages.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-panel border border-line space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-ink">{p.title}</span>
                      <Badge tone={p.enabled ? 'green' : 'default'}>{p.enabled ? '上架' : '下架'}</Badge>
                    </div>
                    <div className="text-xl font-extrabold text-brand">¥{Number(p.price_cny).toFixed(2)}</div>
                    <div className="text-xs text-ink font-semibold">
                      基础 {fmtCredits(p.credits)} {p.bonus_credits > 0 ? `+ 赠 ${fmtCredits(p.bonus_credits)}` : ''} 积分
                    </div>
                    <p className="text-[11px] text-muted line-clamp-2">{p.subtitle || '无描述'}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {p.badge && <Badge tone="brand">{p.badge}</Badge>}
                      {p.limit_per_user > 0 && <Badge tone="amber">限购 {p.limit_per_user} 次</Badge>}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                      <button
                        type="button"
                        onClick={() => openPkgModal(p)}
                        className="px-2.5 py-1 rounded-lg border border-line bg-surface text-xs text-ink hover:border-brand cursor-pointer"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`确认删除套餐「${p.title}」？`)) return;
                          await adminApi.deleteBillingPackage(p.id);
                          onToast('已删除套餐');
                          await load();
                        }}
                        className="p-1 text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card
            title="多渠道支付网关热插拔配置（模拟支付 / 微信 V3 / 支付宝 / 易支付 / Stripe / 人工收款码）"
            subtitle="填好密钥并打开对应渠道开关即可上线正式收款；正式上线后建议关闭「模拟支付」开关。所有私钥与密钥保存后自动脱敏。"
            right={
              canManage && (
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={() => saveConfig()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingCfg ? '保存中...' : '保存全部渠道配置'}
                </button>
              )
            }
          >
            <div className="space-y-4 text-xs">
              {/* Sandbox & Redeem Code */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-amber-500/8 border border-amber-500/30 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-ink">1. 模拟支付（测试沙箱）</div>
                    <div className="text-[11px] text-muted mt-0.5">开启后用户可在收银台一键模拟付款到账；关闭后后端拦截 422</div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(channels.sandbox_enabled)}
                    disabled={!canManage}
                    onChange={(v) => setChannels((p: any) => ({ ...p, sandbox_enabled: v }))}
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-ink">2. 卡密 / 兑换码充值入口</div>
                    <div className="text-[11px] text-muted mt-0.5">允许用户在前台输入后台生成的 ARGI-XXXX 卡密秒充积分</div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(channels.redeem_code_enabled)}
                    disabled={!canManage}
                    onChange={(v) => setChannels((p: any) => ({ ...p, redeem_code_enabled: v }))}
                  />
                </div>
              </div>

              {/* WeChat Pay V3 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-ink">3. 微信支付官方 V3（Native 扫码）</div>
                    <div className="text-[11px] text-muted">回调 URL：<span className="font-mono">/api/billing/webhooks/wechat</span></div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(channels.wechat_enabled)}
                    disabled={!canManage}
                    onChange={(v) => setChannels((p: any) => ({ ...p, wechat_enabled: v }))}
                  />
                </div>
                {channels.wechat_enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input value={channels.wechat_mch_id || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_mch_id: e.target.value }))} placeholder="商户号 MchID" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input value={channels.wechat_app_id || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_app_id: e.target.value }))} placeholder="AppID" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input value={channels.wechat_cert_serial_no || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_cert_serial_no: e.target.value }))} placeholder="商户 API 证书序列号" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input type="password" value={channels.wechat_api_v3_key || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_api_v3_key: e.target.value }))} placeholder="APIv3 密钥（32位）" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input value={channels.wechat_notify_url || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_notify_url: e.target.value }))} placeholder="自定义回调 URL（留空自动拼接）" className="md:col-span-2 px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <textarea rows={2} value={channels.wechat_private_key_pem || ''} onChange={(e) => setChannels((p: any) => ({ ...p, wechat_private_key_pem: e.target.value }))} placeholder="apiclient_key.pem 商户私钥内容（留空保持不变）" className="md:col-span-3 px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                  </div>
                )}
              </div>

              {/* Alipay */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-ink">4. 支付宝官方（当面付扫码 / 电脑网站支付）</div>
                    <div className="text-[11px] text-muted">回调 URL：<span className="font-mono">/api/billing/webhooks/alipay</span></div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(channels.alipay_enabled)}
                    disabled={!canManage}
                    onChange={(v) => setChannels((p: any) => ({ ...p, alipay_enabled: v }))}
                  />
                </div>
                {channels.alipay_enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input value={channels.alipay_app_id || ''} onChange={(e) => setChannels((p: any) => ({ ...p, alipay_app_id: e.target.value }))} placeholder="支付宝 AppID" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <select value={channels.alipay_mode || 'precreate'} onChange={(e) => setChannels((p: any) => ({ ...p, alipay_mode: e.target.value }))} className="px-3 py-2 bg-surface border border-line rounded-xl text-ink">
                      <option value="precreate">当面付原页扫码（推荐）</option>
                      <option value="page">电脑网站跳转收银台</option>
                    </select>
                    <input value={channels.alipay_notify_url || ''} onChange={(e) => setChannels((p: any) => ({ ...p, alipay_notify_url: e.target.value }))} placeholder="异步回调 URL（留空自动拼接）" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <textarea rows={2} value={channels.alipay_private_key || ''} onChange={(e) => setChannels((p: any) => ({ ...p, alipay_private_key: e.target.value }))} placeholder="应用 RSA2 私钥" className="md:col-span-3 px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                  </div>
                )}
              </div>

              {/* EPay */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-ink">5. 易支付 / 码支付聚合免签兼容协议</div>
                    <div className="text-[11px] text-muted">无企业商户号过渡期快速收款 · 回调 URL：<span className="font-mono">/api/billing/webhooks/epay</span></div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(channels.epay_enabled)}
                    disabled={!canManage}
                    onChange={(v) => setChannels((p: any) => ({ ...p, epay_enabled: v }))}
                  />
                </div>
                {channels.epay_enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input value={channels.epay_api_url || ''} onChange={(e) => setChannels((p: any) => ({ ...p, epay_api_url: e.target.value }))} placeholder="网关地址 https://pay.example.com" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input value={channels.epay_pid || ''} onChange={(e) => setChannels((p: any) => ({ ...p, epay_pid: e.target.value }))} placeholder="商户 PID" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    <input type="password" value={channels.epay_key || ''} onChange={(e) => setChannels((p: any) => ({ ...p, epay_key: e.target.value }))} placeholder="商户通信密钥 Key" className="px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                  </div>
                )}
              </div>

              {/* Stripe & Manual QR */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-ink">6. Stripe 国际收银台</div>
                      <div className="text-[11px] text-muted">Webhook：<span className="font-mono">/api/billing/webhooks/stripe</span></div>
                    </div>
                    <ToggleSwitch
                      checked={Boolean(channels.stripe_enabled)}
                      disabled={!canManage}
                      onChange={(v) => setChannels((p: any) => ({ ...p, stripe_enabled: v }))}
                    />
                  </div>
                  {channels.stripe_enabled && (
                    <div className="space-y-2">
                      <input type="password" value={channels.stripe_secret_key || ''} onChange={(e) => setChannels((p: any) => ({ ...p, stripe_secret_key: e.target.value }))} placeholder="sk_live_... 或 sk_test_..." className="w-full px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                      <input type="password" value={channels.stripe_webhook_secret || ''} onChange={(e) => setChannels((p: any) => ({ ...p, stripe_webhook_secret: e.target.value }))} placeholder="whsec_... Webhook 签名密钥" className="w-full px-3 py-2 bg-surface border border-line rounded-xl font-mono text-ink" />
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-ink">7. 人工收款码（个人/对公扫码核销）</div>
                      <div className="text-[11px] text-muted">用户转账提交备注，管理员在订单页一键放行</div>
                    </div>
                    <ToggleSwitch
                      checked={Boolean(channels.manual_qr_enabled)}
                      disabled={!canManage}
                      onChange={(v) => setChannels((p: any) => ({ ...p, manual_qr_enabled: v }))}
                    />
                  </div>
                  {channels.manual_qr_enabled && (
                    <div className="space-y-2">
                      <input value={channels.manual_wechat_qr_url || ''} onChange={(e) => setChannels((p: any) => ({ ...p, manual_wechat_qr_url: e.target.value }))} placeholder="微信收款码图片 URL" className="w-full px-3 py-2 bg-surface border border-line rounded-xl text-ink" />
                      <input value={channels.manual_alipay_qr_url || ''} onChange={(e) => setChannels((p: any) => ({ ...p, manual_alipay_qr_url: e.target.value }))} placeholder="支付宝收款码图片 URL" className="w-full px-3 py-2 bg-surface border border-line rounded-xl text-ink" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 4: Orders, Refunds & Manual Wallet Adjustment */}
      {tab === 'orders' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card title="管理员手动调账（加减积分）" subtitle="给指定用户手工充值、赠送体验金或扣减积分，强制写入复式流水与操作审计">
              <form onSubmit={submitManualAdjust} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] text-muted mb-1">目标用户</label>
                  <select
                    value={adjUserId}
                    onChange={(e) => setAdjUserId(e.target.value)}
                    className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink"
                  >
                    {wallets.map((w) => (
                      <option key={w.owner_id} value={w.owner_id}>
                        {w.display_name} (@{w.username}) · 当前 {fmtCredits(w.balance)} 积分
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">变动积分（可负）</label>
                    <input
                      type="number"
                      step="1"
                      required
                      value={adjDelta}
                      onChange={(e) => setAdjDelta(e.target.value)}
                      className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">入账钱包桶</label>
                    <select
                      value={adjBucket}
                      onChange={(e) => setAdjBucket(e.target.value as 'grant' | 'paid')}
                      className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink"
                    >
                      <option value="grant">赠送积分桶</option>
                      <option value="paid">充值永久桶</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-muted mb-1">调账说明</label>
                  <input
                    value={adjNote}
                    onChange={(e) => setAdjNote(e.target.value)}
                    placeholder="如：对公打款充值 / 活动奖励"
                    className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!canManage || adjusting}
                  className="w-full py-2 rounded-xl bg-brand text-white font-semibold cursor-pointer disabled:opacity-40"
                >
                  {adjusting ? '处理中...' : '确认执行调账'}
                </button>
              </form>
            </Card>

            <div className="lg:col-span-2">
              <Card
                title={`全站充值订单对账（${visibleOrders.length}）`}
                subtitle="支持人工核销确认到账，及已支付订单一键退款并扣回积分"
                right={
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-panel border border-line text-xs text-ink"
                  >
                    <option value="">全部状态</option>
                    <option value="paid">已支付</option>
                    <option value="pending_review">待人工审核</option>
                    <option value="pending">待支付</option>
                    <option value="refunded">已退款</option>
                  </select>
                }
              >
                {visibleOrders.length === 0 ? (
                  <EmptyState text="暂无匹配条件的充值订单" />
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {visibleOrders.map((o) => (
                      <div key={o.order_no} className="p-3 rounded-xl bg-panel border border-line text-xs flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-ink">{o.title}</span>
                            <Badge tone={o.status === 'paid' ? 'green' : o.status === 'refunded' ? 'red' : 'amber'}>
                              {formatAdminStatus(o.status)}
                            </Badge>
                            <Badge tone="brand">{formatAdminStatus(o.channel)}</Badge>
                            <span className="text-muted">@{o.username}</span>
                          </div>
                          <div className="text-[10px] font-mono text-muted mt-0.5">
                            {o.order_no} · ¥{Number(o.amount_cny).toFixed(2)} → {fmtCredits(o.total_credits)} 积分 · {formatTime(o.created_at)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canManage && (o.status === 'pending' || o.status === 'pending_review') && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.approveManualOrder(o.order_no);
                                onToast(`订单 ${o.order_no} 已确认到账`);
                                await load();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" /> 确认到账
                            </button>
                          )}
                          {canManage && o.status === 'paid' && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`确认对订单 ${o.order_no} 执行退款并从用户钱包扣回 ${o.total_credits} 积分？`)) return;
                                await adminApi.refundBillingOrder(o.order_no, '管理员后台退款');
                                onToast(`已退款并扣回积分`);
                                await load();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/40 text-red-600 text-[11px] hover:bg-red-500/10 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> 退款扣回
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>

          <Card title={`全站积分流水账本（最近 ${ledger.length} 条）`} subtitle="不可篡改复式流水：精确记录充值、卡密、模型消耗、赠送与管理员调账">
            {ledger.length === 0 ? (
              <EmptyState text="暂无积分流水" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] text-muted">
                      <th className="py-2 pr-3">时间</th>
                      <th className="py-2 pr-3">用户 ID</th>
                      <th className="py-2 pr-3">类型</th>
                      <th className="py-2 pr-3">摘要 / Token 与倍率</th>
                      <th className="py-2 pr-3 text-right">变动积分</th>
                      <th className="py-2 text-right">结余积分</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 font-mono text-[11px] text-muted whitespace-nowrap">{formatTime(l.created_at)}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-ink">{l.user_id}</td>
                        <td className="py-2 pr-3"><Badge tone={l.delta_credits >= 0 ? 'green' : 'default'}>{l.tx_type}</Badge></td>
                        <td className="py-2 pr-3">
                          <div className="text-ink">{l.title}</div>
                          {(l.prompt_tokens || l.completion_tokens || l.multiplier_info) && (
                            <div className="text-[10px] text-muted font-mono">
                              {l.model_id ? `${l.model_id} · ` : ''}
                              {l.prompt_tokens || l.completion_tokens ? `in:${l.prompt_tokens} out:${l.completion_tokens} · ` : ''}
                              {l.multiplier_info}
                            </div>
                          )}
                        </td>
                        <td className={`py-2 pr-3 text-right font-mono font-bold ${l.delta_credits >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink'}`}>
                          {l.delta_credits >= 0 ? `+${l.delta_credits}` : l.delta_credits}
                        </td>
                        <td className="py-2 text-right font-mono text-muted">{l.balance_after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 5: Redemption Codes */}
      {tab === 'codes' && (
        <div className="space-y-5">
          <Card title="批量生成积分兑换码（卡密）" subtitle="可导出 CSV 放到发卡网、小红书/淘宝自动发货或直接私发给试点客户核销">
            <form onSubmit={submitGenerateCodes} className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs items-end">
              <div>
                <label className="block text-[11px] text-muted mb-1">单张面额（积分）</label>
                <input type="number" min={10} required value={genCredits} onChange={(e) => setGenCredits(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">生成数量（1~200）</label>
                <input type="number" min={1} max={200} required value={genCount} onChange={(e) => setGenCount(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">单码可用次数</label>
                <input type="number" min={1} max={10000} value={genMaxUses} onChange={(e) => setGenMaxUses(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] text-muted mb-1">批次备注</label>
                <input value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="例如：首期种子用户体验卡" className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink" />
              </div>
              <button
                type="submit"
                disabled={!canManage || generating}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-brand text-white font-semibold cursor-pointer disabled:opacity-40"
              >
                <Gift className="w-3.5 h-3.5" />
                {generating ? '生成中...' : '批量生成卡密'}
              </button>
            </form>

            {lastBatchCsv && (
              <div className="mt-4 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    最新批次 {lastBatchCsv.batch_no} 已生成 {lastBatchCsv.items.length} 张卡密
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadCsv(`argiai-codes-${lastBatchCsv.batch_no}.csv`, lastBatchCsv.csv)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> 导出 CSV
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {lastBatchCsv.items.slice(0, 10).map((it) => (
                    <span key={it.id} className="px-2 py-0.5 rounded-md bg-surface border border-line text-ink">
                      {it.code}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title={`全部兑换码台账（${codes.length}）`}>
            {codes.length === 0 ? (
              <EmptyState text="暂无已生成的卡密兑换码" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] text-muted">
                      <th className="py-2 pr-3">卡密码</th>
                      <th className="py-2 pr-3">批次 / 备注</th>
                      <th className="py-2 pr-3">面额积分</th>
                      <th className="py-2 pr-3">核销进度</th>
                      <th className="py-2 pr-3">状态</th>
                      <th className="py-2 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {codes.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 font-mono font-bold text-brand">{c.code}</td>
                        <td className="py-2 pr-3">
                          <div className="font-mono text-[11px] text-ink">{c.batch_no}</div>
                          {c.note && <div className="text-[10px] text-muted">{c.note}</div>}
                        </td>
                        <td className="py-2 pr-3 font-mono font-semibold text-ink">{fmtCredits(c.credits)}</td>
                        <td className="py-2 pr-3 font-mono text-muted">{c.used_count} / {c.max_uses}</td>
                        <td className="py-2 pr-3">
                          <Badge tone={c.status === 'active' ? 'green' : c.status === 'revoked' ? 'red' : 'default'}>
                            {c.status}
                          </Badge>
                        </td>
                        <td className="py-2 text-right">
                          {canManage && c.status === 'active' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.revokeRedemptionCode(c.id);
                                onToast(`已作废卡密 ${c.code}`);
                                await load();
                              }}
                              className="px-2.5 py-1 rounded-lg border border-line text-[11px] text-muted hover:text-red-600 cursor-pointer"
                            >
                              作废
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: Upsert Recharge Package */}
      <Modal open={pkgModal} title={editingPkg ? `编辑充值套餐：${editingPkg.title}` : '新增积分充值套餐'} onClose={() => setPkgModal(false)}>
        <form onSubmit={submitPkg} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-muted mb-1">套餐名称 *</label>
              <input required value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} placeholder="如：标准进阶包" className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">角标标签（可选）</label>
              <input value={pkgBadge} onChange={(e) => setPkgBadge(e.target.value)} placeholder="如：最受欢迎 / 首充特惠" className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-muted mb-1">副标题说明</label>
            <input value={pkgSub} onChange={(e) => setPkgSub(e.target.value)} placeholder="如：约 800 万 Tokens" className="w-full px-3 py-2 bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-muted mb-1">售价（元）*</label>
              <input required type="number" step="0.01" min="0.01" value={pkgPrice} onChange={(e) => setPkgPrice(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">基础积分 *</label>
              <input required type="number" min="1" value={pkgCredits} onChange={(e) => setPkgCredits(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">额外赠送积分</label>
              <input type="number" min="0" value={pkgBonus} onChange={(e) => setPkgBonus(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-muted mb-1">每人限购次数（0=不限）</label>
              <input type="number" min="0" value={pkgLimit} onChange={(e) => setPkgLimit(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">排序权重（小靠前）</label>
              <input type="number" value={pkgSort} onChange={(e) => setPkgSort(e.target.value)} className="w-full px-3 py-2 bg-panel border border-line rounded-xl font-mono text-ink" />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
            <input type="checkbox" checked={pkgEnabled} onChange={(e) => setPkgEnabled(e.target.checked)} className="accent-[var(--brand-purple)]" />
            <span>立即上架展示在前台收银台</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPkgModal(false)} className="px-4 py-2 rounded-xl border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white font-semibold cursor-pointer">保存套餐</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
