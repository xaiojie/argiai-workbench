import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  HardHat,
  Loader2,
  MapPin,
  MessagesSquare,
  Plus,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';
import { lanyunApi, type LanyunOrderItem } from './packs/api';

interface RecommendedPro {
  id: string;
  name: string;
  role: string;
  industry: string;
  city: string;
  distanceKm: number;
  rating: string;
  completedOrders: number;
  rateHint: string;
  certs: string[];
}

const RECOMMENDED_PROS: RecommendedPro[] = [
  {
    id: 'PRO-01',
    name: '陈建国 · 机电安装班组',
    role: '强弱电桥架 / 配电箱安装与调试',
    industry: '工程施工',
    city: '深圳市南山区',
    distanceKm: 3.2,
    rating: '4.9',
    completedOrders: 68,
    rateHint: '¥480~620 / 工日 或按米包工',
    certs: ['高压电工证', '二级机电建造师', '近 1 年零返工'],
  },
  {
    id: 'PRO-02',
    name: '林晓敏 · 工程造价与清单核对',
    role: '安装工程算量 / 清单组价 / 变更签证审核',
    industry: '工程施工',
    city: '深圳市宝安区',
    distanceKm: 6.8,
    rating: '4.9',
    completedOrders: 52,
    rateHint: '¥1,500 起 / 单项核对',
    certs: ['一级造价工程师', '广联达/CAD 精通'],
  },
  {
    id: 'PRO-03',
    name: '周凯 · 跨境电商短视频与视觉拍剪',
    role: 'AI 硬件开箱实测 / TikTok 投流脚本与成片',
    industry: '电商运营',
    city: '深圳市福田区',
    distanceKm: 5.4,
    rating: '4.8',
    completedOrders: 94,
    rateHint: '¥1,200~2,400 / 3 条成片',
    certs: ['实拍棚资源', '48h 快交付'],
  },
  {
    id: 'PRO-04',
    name: '吴志强 · 暖通与消防验收指导',
    role: '风管/消防管网施工交底与竣工资料整理',
    industry: '工程施工',
    city: '珠海市香洲区',
    distanceKm: 11.5,
    rating: '4.9',
    completedOrders: 41,
    rateHint: '¥800 / 次驻场巡检',
    certs: ['注册消防工程师', '现场验收专家'],
  },
];

const QUICK_SCENARIOS = [
  '急需 2 名有高压电工证的机电师傅，明早到深圳南山完成 B 区 60m 桥架安装与接地，预算约 4500 元',
  '找一位一级造价工程师，帮我们核对一份 2800 ㎡ 机电改造项目的工程量清单和材料主材价差',
  '需要深圳本地团队 3 天内拍 3 条智能硬件卖点短视频，带实景演示和字幕',
];

export const ProServicesView: React.FC = () => {
  const [requirement, setRequirement] = useState('');
  const [industry, setIndustry] = useState('工程施工');
  const [city, setCity] = useState('深圳市南山区');
  const [budgetText, setBudgetText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiDraft, setAiDraft] = useState('');
  const [aiMeta, setAiMeta] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderNotice, setOrderNotice] = useState('');
  const [orders, setOrders] = useState<LanyunOrderItem[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [proFilter, setProFilter] = useState<'全部' | '工程施工' | '电商运营'>('全部');

  const loadOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await lanyunApi.listOrders();
      setOrders(res.items || []);
    } catch {
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const handleGenerate = async (customText?: string) => {
    const q = (customText ?? requirement).trim();
    if (!q || generating) return;
    if (customText) setRequirement(customText);
    setGenerating(true);
    setOrderNotice('');
    try {
      const res = await lanyunApi.aiAssist({
        prompt: q,
        mode: 'post_job',
        industry,
        city,
      });
      setAiDraft(res.reply || '');
      setAiMeta(res.model ? `模型：${res.model} · ${(res.elapsed_ms / 1000).toFixed(1)}s` : '');
    } catch (e: any) {
      setOrderNotice(e?.message || '生成外包需求草稿失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveOrder = async () => {
    const baseText = requirement.trim() || aiDraft.trim();
    if (!baseText || savingOrder) return;
    setSavingOrder(true);
    setOrderNotice('');
    try {
      const title = baseText.replace(/\s+/g, ' ').slice(0, 48);
      const res = await lanyunApi.createOrder({
        title,
        industry,
        city,
        budget_text: budgetText.trim() || '按 AI 参考估价核定',
        requirement: requirement.trim(),
        ai_draft: aiDraft.trim(),
        source_portal: 'workbench',
      });
      setOrderNotice(`已生成小蓝云委托单「${res.item.id}」，已纳入下方订单跟踪，也可前往小蓝云 AI 正式派单履约。`);
      await loadOrders();
    } catch (e: any) {
      setOrderNotice(e?.message || '保存委托单失败');
    } finally {
      setSavingOrder(false);
    }
  };

  const filteredPros = RECOMMENDED_PROS.filter((p) => proFilter === '全部' || p.industry === proFilter);

  return (
    <div className="flex-1 overflow-y-auto bg-panel/30 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* 顶栏说明 */}
        <div className="rounded-2xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-semibold">
                由小蓝云 AI 提供
              </span>
              <span className="text-[11px] text-muted">珠海市晓蓝科技 · 独立履约与交易主体</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-ink">专业服务 · 真人专业能力网络</h1>
            <p className="text-xs text-muted max-w-2xl">
              Argi 负责定义工作、数字化与智能决策；需要真人现场施工、专业核价、实拍或驻场验收时，直接在这里用 AI 生成标准外包需求、匹配附近认证人员并跟踪订单，完整履约与结算直通小蓝云 AI。
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/lanyun/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-95 transition"
            >
              <span>进入完整小蓝云 AI</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="/im/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-surface text-xs font-medium text-ink hover:border-brand/40 transition"
            >
              <MessagesSquare className="w-3.5 h-3.5 text-brand" />
              <span>Argi IM 沟通</span>
            </a>
          </div>
        </div>

        {/* 1. AI 生成外包需求草稿 */}
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-brand" /> AI 一键生成标准外包需求与参考估价
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-line bg-panel text-ink text-xs"
              >
                <option value="工程施工">工程施工</option>
                <option value="电商运营">电商运营</option>
                <option value="机电运维">机电运维</option>
                <option value="造价与设计">造价与设计</option>
              </select>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="项目地（如 深圳市南山区）"
                className="px-2.5 py-1.5 rounded-lg border border-line bg-panel text-ink text-xs w-40"
              />
              <input
                value={budgetText}
                onChange={(e) => setBudgetText(e.target.value)}
                placeholder="预算参考（选填）"
                className="px-2.5 py-1.5 rounded-lg border border-line bg-panel text-ink text-xs w-32"
              />
            </div>
          </div>

          <textarea
            rows={3}
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder="用一句话描述你要外包的工作，例如：急需 2 名持证电工明早到深圳南山做 60m 桥架安装与配电箱接线，含现场拍照验收…"
            className="w-full rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm text-ink placeholder:text-muted outline-none focus:border-brand/50"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SCENARIOS.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleGenerate(s)}
                  className="px-2.5 py-1 rounded-lg border border-line bg-panel/70 text-[11px] text-muted hover:text-brand hover:border-brand/40 transition cursor-pointer"
                >
                  示例 {idx + 1}：{s.slice(0, 18)}…
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!requirement.trim() || generating}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-surface text-xs font-semibold hover:opacity-90 disabled:opacity-45 cursor-pointer"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {generating ? 'AI 生成标准工单中…' : 'AI 生成标准外包需求'}
              </button>
            </div>
          </div>

          {orderNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{orderNotice}</span>
            </div>
          )}

          {aiDraft && (
            <div className="rounded-xl border border-brand/25 bg-panel/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <span className="text-xs font-semibold text-brand">AI 生成的标准外包工单草稿</span>
                <div className="flex items-center gap-3">
                  {aiMeta && <span className="text-[11px] text-muted">{aiMeta}</span>}
                  <button
                    type="button"
                    disabled={savingOrder}
                    onClick={() => void handleSaveOrder()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {savingOrder ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                    写入订单跟踪并去小蓝云派单
                  </button>
                  <a
                    href="/lanyun/"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs text-ink hover:border-brand/40"
                  >
                    跳小蓝云 AI 发单 <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
              </div>
              <div className="prose-sm max-w-none text-xs text-ink leading-relaxed">
                <MarkdownContent content={aiDraft} />
              </div>
            </div>
          )}
        </section>

        {/* 2. 附近认证专业人员 + 订单跟踪双栏 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <Users className="w-4 h-4 text-brand" /> 附近推荐专业人员 / 班组（按距离优先）
              </h2>
              <div className="flex items-center gap-1 text-[11px]">
                {(['全部', '工程施工', '电商运营'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProFilter(k)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      proFilter === k ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredPros.map((p) => (
                <div key={p.id} className="rounded-xl border border-line bg-panel/40 p-3.5 space-y-2 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                        <HardHat className="w-3.5 h-3.5 text-brand shrink-0" />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">{p.role}</div>
                    </div>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                      <Star className="w-2.5 h-2.5 fill-current" /> {p.rating}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-0.5 text-brand font-medium">
                      <MapPin className="w-3 h-3" /> 距项目地 {p.distanceKm} km
                    </span>
                    <span>·</span>
                    <span>{p.city}</span>
                    <span>·</span>
                    <span>已履约 {p.completedOrders} 单</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {p.certs.map((c) => (
                      <span key={c} className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] text-muted">
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="pt-2 mt-auto border-t border-line/70 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-ink">{p.rateHint}</span>
                    <a href="/lanyun/" className="text-brand font-medium hover:underline inline-flex items-center gap-0.5">
                      去小蓝云派单 <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-line bg-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4 text-brand" /> 关联外包服务订单跟踪
              </h2>
              <span className="text-[11px] text-muted">{orders.length} 单</span>
            </div>
            {loadingOrders && orders.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted flex items-center justify-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> 读取订单中…
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-panel/40 p-6 text-center space-y-2">
                <p className="text-xs text-muted">暂无关联到小蓝云的外部服务单</p>
                <p className="text-[11px] text-muted">
                  在上方用 AI 生成标准外包需求并写入跟踪，或直接进入小蓝云 AI 发单，履约与验收进度将自动同步回流。
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {orders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-line bg-panel/40 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink truncate">{o.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-medium shrink-0">
                        {o.status_label}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-ink/80">{o.id}</span>
                      <span>·</span>
                      <span>{o.industry}</span>
                      <span>·</span>
                      <span>{o.city}</span>
                      <span>·</span>
                      <span>{o.budget_text}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span className="text-muted">{(o.created_at || '').slice(0, 16)}</span>
                      <a href="/lanyun/" className="text-brand hover:underline inline-flex items-center gap-0.5">
                        在小蓝云查看履约 <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
