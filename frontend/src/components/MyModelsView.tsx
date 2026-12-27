import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cpu,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';

interface MyModelsViewProps {
  onConfigChanged?: () => void;
}

const PROVIDER_TEMPLATES = [
  { id: 'openai', name: 'OpenAI 官方', base_url: 'https://api.openai.com/v1', default_model: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'] },
  { id: 'deepseek', name: 'DeepSeek 官方', base_url: 'https://api.deepseek.com/v1', default_model: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'openrouter', name: 'OpenRouter 多模型聚合', base_url: 'https://openrouter.ai/api/v1', default_model: 'anthropic/claude-3.7-sonnet', models: ['anthropic/claude-3.7-sonnet', 'openai/gpt-4o', 'google/gemini-2.5-pro'] },
  { id: 'siliconflow', name: '硅基流动 SiliconFlow', base_url: 'https://api.siliconflow.cn/v1', default_model: 'deepseek-ai/DeepSeek-V3', models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-R1', 'Qwen/Qwen2.5-VL-72B-Instruct'] },
  { id: 'custom', name: '自定义中转站（OpenAI 兼容）', base_url: '', default_model: '', models: [] },
];

const CAP_OPTIONS = [
  { id: 'text_chat', label: '文本对话' },
  { id: 'deep_reasoning', label: '深度推理' },
  { id: 'vision_image', label: '图片理解/生成' },
  { id: 'video', label: '视频理解/分镜' },
  { id: 'audio_speech', label: '语音 ASR/TTS' },
  { id: 'embedding', label: '向量检索' },
];

export const MyModelsView: React.FC<MyModelsViewProps> = ({ onConfigChanged }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [sourceMode, setSourceMode] = useState<'platform' | 'tenant' | 'personal'>('platform');
  const [strategy, setStrategy] = useState<'auto' | 'cost' | 'quality' | 'speed' | 'manual' | 'custom'>('auto');
  const [manualModelKey, setManualModelKey] = useState('');
  const [allowFallback, setAllowFallback] = useState(false);
  const [slots, setSlots] = useState<Record<string, string>>({
    text_chat: '',
    deep_reasoning: '',
    vision_image: '',
    video: '',
    audio_speech: '',
    embedding: '',
  });

  const [personalProviders, setPersonalProviders] = useState<any[]>([]);
  const [platformModels, setPlatformModels] = useState<any[]>([]);
  const [tenantByok, setTenantByok] = useState<{ available: boolean; provider_id: string; model: string; base_url: string }>({
    available: false,
    provider_id: '',
    model: '',
    base_url: '',
  });
  const [strategiesMeta, setStrategiesMeta] = useState<Array<{ id: string; name: string; desc: string }>>([]);
  const [slotsMeta, setSlotsMeta] = useState<Array<{ id: string; name: string; desc: string }>>([]);

  // Add/Edit Personal Provider Form
  const [showAdd, setShowAdd] = useState(false);
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState('openai');
  const [pBaseUrl, setPBaseUrl] = useState('https://api.openai.com/v1');
  const [pApiKey, setPApiKey] = useState('');
  const [pDefaultModel, setPDefaultModel] = useState('gpt-4o-mini');
  const [pModelsText, setPModelsText] = useState('gpt-4o-mini, gpt-4o');
  const [pCaps, setPCaps] = useState<string[]>(['text_chat', 'deep_reasoning']);
  const [pIsDefault, setPIsDefault] = useState(true);
  const [probing, setProbing] = useState(false);
  const [probeRes, setProbeRes] = useState<{ ok: boolean; detail: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMyModelSettings();
      const prefs = res.preferences || {};
      setSourceMode((prefs.source_mode || 'platform') as any);
      setStrategy((prefs.strategy || 'auto') as any);
      setManualModelKey(prefs.manual_model_key || '');
      setAllowFallback(Boolean(prefs.allow_platform_fallback));
      setSlots({
        text_chat: '',
        deep_reasoning: '',
        vision_image: '',
        video: '',
        audio_speech: '',
        embedding: '',
        ...(prefs.multimodal_slots || {}),
      });
      setPersonalProviders(res.personal_providers || []);
      setPlatformModels(res.platform_models || []);
      setTenantByok(res.tenant_byok || { available: false, provider_id: '', model: '', base_url: '' });
      setStrategiesMeta(res.strategies || []);
      setSlotsMeta(res.multimodal_slots_meta || []);
    } catch (e: any) {
      setError(e?.message || '加载个人模型设置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSavePrefs = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.saveMyModelPreferences({
        source_mode: sourceMode,
        strategy,
        manual_model_key: manualModelKey,
        allow_platform_fallback: allowFallback,
        multimodal_slots: slots,
      });
      setNotice('已保存你的三层模型来源、调度策略与多模态分工设置！');
      onConfigChanged?.();
    } catch (e: any) {
      setError(e?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const applyTemplate = (tpl: (typeof PROVIDER_TEMPLATES)[number]) => {
    setPType(tpl.id);
    setPName(tpl.name);
    setPBaseUrl(tpl.base_url);
    setPDefaultModel(tpl.default_model);
    setPModelsText(tpl.models.join(', '));
    setProbeRes(null);
  };

  const handleProbePersonal = async () => {
    setProbing(true);
    setProbeRes(null);
    try {
      const res = await api.probeMyModelProvider({
        base_url: pBaseUrl.trim(),
        api_key: pApiKey.trim(),
        model: pDefaultModel.trim(),
        fetch_models: true,
      });
      if (res.discovered_models?.length) {
        setPModelsText(res.discovered_models.slice(0, 12).join(', '));
        if (!pDefaultModel.trim()) setPDefaultModel(res.discovered_models[0]);
      }
      setProbeRes({
        ok: Boolean(res.ok),
        detail: res.ok
          ? `连通成功 · 模型 ${res.model} · 延迟 ${res.ms}ms${res.discovered_models?.length ? ` · 已自动拉取 ${res.discovered_models.length} 个模型` : ''}`
          : `连通失败：${res.error || '请检查 Base URL 与 API Key'}`,
      });
    } catch (e: any) {
      setProbeRes({ ok: false, detail: e?.message || '连通测试异常' });
    } finally {
      setProbing(false);
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const models = pModelsText
        .split(/[\n,，]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      await api.createMyModelProvider({
        name: pName.trim() || '我的个人 API',
        provider_type: pType,
        base_url: pBaseUrl.trim(),
        api_key: pApiKey.trim(),
        default_model: pDefaultModel.trim() || models[0] || '',
        models,
        capabilities: pCaps.length ? pCaps : ['text_chat'],
        is_default: pIsDefault,
        enabled: true,
      });
      setShowAdd(false);
      setPApiKey('');
      setProbeRes(null);
      await load();
      // 若用户刚添加第一个个人通道，友好提示可切至「个人自有 API」免积分使用
      setNotice('个人 API 通道已加密保存！上方第一层切换为「个人自有 API（BYOK）」后，0 积分即可全链路免扣费使用。');
      onConfigChanged?.();
    } catch (e: any) {
      setError(e?.message || '保存个人 API 失败');
    }
  };

  const handleDeleteProvider = async (id: string) => {
    try {
      await api.deleteMyModelProvider(id);
      await load();
      setNotice('已删除该个人 API 通道');
      onConfigChanged?.();
    } catch (e: any) {
      setError(e?.message || '删除失败');
    }
  };

  const handleSetDefaultProvider = async (id: string) => {
    try {
      await api.updateMyModelProvider(id, { is_default: true, enabled: true });
      await load();
      onConfigChanged?.();
    } catch (e: any) {
      setError(e?.message || '更新失败');
    }
  };

  // 构建下拉可选模型清单（同时汇总个人 BYOK 模型与平台模型）
  const personalModelOptions: Array<{ key: string; label: string }> = [];
  for (const p of personalProviders) {
    if (!p.enabled) continue;
    const list: string[] = p.models?.length ? p.models : p.default_model ? [p.default_model] : [];
    for (const m of list) {
      personalModelOptions.push({ key: `user::${p.id}::${m}`, label: `[个人 API · 免积分] ${p.name} / ${m}` });
    }
  }
  const platformModelOptions = platformModels.map((m) => ({
    key: m.id,
    label: `[平台积分] ${m.provider_name} / ${m.display_name || m.model_id}`,
  }));
  const allSelectableModels = sourceMode === 'personal'
    ? personalModelOptions
    : [...personalModelOptions, ...platformModelOptions];

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-xs text-muted">
        <Loader2 className="w-4 h-4 animate-spin" /> 正在加载你的模型策略与自有 API 配置…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* 第一层：模型来源与计费彻底解耦 */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-brand" /> 第一层 · 模型来源与计费解耦
            </h2>
            <p className="text-xs text-muted mt-0.5">
              自由决定使用平台积分模型、企业自有通道，或直接使用你自己的 API Key（BYOK）——积分为 0 也能完整使用全部对话、数字员工与任务能力。
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSavePrefs}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            保存全部模型策略
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              id: 'platform' as const,
              title: '平台提供模型',
              badge: '消耗平台积分',
              badgeCls: 'bg-brand-soft text-brand',
              desc: '免配置开箱即用，统一接入平台多模型池，按模型倍率实时结算积分。',
              status: `可用 ${platformModels.length} 个平台模型`,
            },
            {
              id: 'tenant' as const,
              title: '企业自有 API',
              badge: '企业担费 · 免扣积分',
              badgeCls: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
              desc: '走所属企业管理员配置的企业专属中转站或私有模型通道，不消耗个人平台积分。',
              status: tenantByok.available ? `已就绪 · ${tenantByok.model}` : '当前企业暂未配置企业通道',
            },
            {
              id: 'personal' as const,
              title: '个人自有 API（BYOK）',
              badge: '0 积分可用 · 零平台扣费',
              badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
              desc: '填写你自己的 OpenAI / DeepSeek / OpenRouter 或中转站 Key，费用由你直接向供应商结算。',
              status: personalProviders.length ? `已配置 ${personalProviders.filter((p) => p.enabled).length} 条个人通道` : '尚未添加个人 API Key',
            },
          ].map((opt) => {
            const selected = sourceMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceMode(opt.id)}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer space-y-2 ${
                  selected
                    ? 'border-brand bg-brand-soft/45 ring-2 ring-brand/25'
                    : 'border-line bg-panel/60 hover:border-brand/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">{opt.title}</span>
                  {selected && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                </div>
                <span className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full ${opt.badgeCls}`}>
                  {opt.badge}
                </span>
                <p className="text-xs text-muted leading-relaxed">{opt.desc}</p>
                <div className="text-[11px] font-medium text-ink/80 pt-1">{opt.status}</div>
              </button>
            );
          })}
        </div>

        {/* 安全红线保护开关 */}
        <div className="p-3.5 rounded-xl bg-amber-500/[0.06] border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-ink">防误扣费保护：个人/企业 API 失效时的处理策略</div>
              <div className="text-muted mt-0.5">
                默认关闭自动回落——当你的个人 API 欠费、限流或 Key 失效时，系统将明确报错提示，**绝不在未经同意时自动切到平台付费积分模型**。
              </div>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={allowFallback}
              onChange={(e) => setAllowFallback(e.target.checked)}
            />
            允许失败时自动回落平台积分模型
          </label>
        </div>
      </section>

      {/* 个人 API 通道（BYOK）管理卡片 */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> 我的个人 API 通道（BYOK · 仅本人可见可用）
            </h2>
            <p className="text-xs text-muted mt-0.5">
              支持添加多套个人 API Key（如 DeepSeek、OpenRouter、硅基流动、自建中转站），服务端加密存储、脱敏展示，不会同步给其他成员。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-panel border border-line hover:border-brand text-xs font-medium text-ink cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-brand" /> {showAdd ? '收起表单' : '添加个人 API Key'}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAddProvider} className="p-4 rounded-2xl border border-brand/30 bg-panel/70 space-y-3.5">
            <div className="flex flex-wrap gap-1.5">
              {PROVIDER_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    pType === t.id ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-muted font-medium">通道名称 *</span>
                <input
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="例如：我的 DeepSeek / OpenRouter 密钥"
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted font-medium">API Base URL *</span>
                <input
                  required
                  value={pBaseUrl}
                  onChange={(e) => setPBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted font-medium">个人 API Key *</span>
                <input
                  required={pType !== 'ollama'}
                  type="password"
                  value={pApiKey}
                  onChange={(e) => setPApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted font-medium">默认模型 ID *</span>
                <input
                  required
                  value={pDefaultModel}
                  onChange={(e) => setPDefaultModel(e.target.value)}
                  placeholder="deepseek-chat 或 gpt-4o-mini"
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink font-mono"
                />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="text-muted font-medium">可用模型列表（逗号分隔，点击下方「测连通」可自动拉取上游模型）</span>
              <input
                value={pModelsText}
                onChange={(e) => setPModelsText(e.target.value)}
                placeholder="gpt-4o-mini, gpt-4o, deepseek-r1"
                className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink font-mono"
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <span className="text-muted font-medium">支持的多模态能力标签</span>
              <div className="flex flex-wrap gap-2">
                {CAP_OPTIONS.map((c) => {
                  const checked = pCaps.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setPCaps((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                        checked ? 'border-brand bg-brand-soft text-brand font-medium' : 'border-line bg-surface text-muted'
                      }`}
                    >
                      {checked ? '✓ ' : '+ '}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {probeRes && (
              <div
                className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                  probeRes.ok
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25'
                }`}
              >
                {probeRes.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>{probeRes.detail}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input type="checkbox" checked={pIsDefault} onChange={(e) => setPIsDefault(e.target.checked)} />
                设为默认个人通道
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={probing || !pBaseUrl.trim()}
                  onClick={handleProbePersonal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-surface hover:bg-subtle text-xs cursor-pointer"
                >
                  {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  测连通并拉取模型
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> 保存通道
                </button>
              </div>
            </div>
          </form>
        )}

        {personalProviders.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-line text-center text-xs text-muted space-y-2">
            <div>你还没有配置个人 API Key。</div>
            <div>点击右上角「添加个人 API Key」，即可用自己的 OpenAI / DeepSeek / 中转站密钥实现 0 积分全链路免费使用。</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {personalProviders.map((p) => (
              <div key={p.id} className="p-4 rounded-xl border border-line bg-panel/60 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{p.name}</span>
                      {p.is_default && <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">默认</span>}
                    </div>
                    <div className="text-[11px] text-muted font-mono mt-0.5 break-all">{p.base_url}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!p.is_default && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultProvider(p.id)}
                        className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px] hover:border-brand cursor-pointer"
                      >
                        设为默认
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteProvider(p.id)}
                      className="p-1.5 rounded-lg text-muted hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="删除通道"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] text-muted">
                  <span className="px-2 py-0.5 rounded bg-surface border border-line font-mono">Key: {p.api_key_masked || '无'}</span>
                  <span className="px-2 py-0.5 rounded bg-surface border border-line font-mono">默认模型: {p.default_model}</span>
                </div>
                {p.models?.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {p.models.slice(0, 6).map((m: string) => (
                      <span key={m} className="text-[10px] px-1.5 py-0.5 rounded bg-brand-soft/60 text-brand font-mono">
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 第二层：多模型调度策略 */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-ink flex items-center gap-2">
            <Sliders className="w-4 h-4 text-brand" /> 第二层 · 多模型调度策略（同时适配平台积分与自有 API）
          </h2>
          <p className="text-xs text-muted mt-0.5">
            决定每次对话、数字员工执行与多智能体协作时如何从可用模型池中智能挑选模型。
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {(strategiesMeta.length
            ? strategiesMeta
            : [
                { id: 'auto', name: '智能自动选择', desc: '按任务复杂度自动匹配性价比或深度推理模型' },
                { id: 'cost', name: '成本优先', desc: '优先单价最低/低倍率模型' },
                { id: 'quality', name: '质量优先', desc: '优先旗舰推理与高质量模型' },
                { id: 'speed', name: '速度优先', desc: '优先极速低延迟模型' },
                { id: 'manual', name: '手动指定模型', desc: '始终使用你固定的单个模型' },
                { id: 'custom', name: '自定义多模态组合', desc: '按第三层不同模态槽位分别路由' },
              ]
          ).map((s) => {
            const on = strategy === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStrategy(s.id as any)}
                className={`text-left p-3.5 rounded-xl border transition cursor-pointer space-y-1 ${
                  on ? 'border-brand bg-brand-soft/50' : 'border-line bg-panel/60 hover:border-brand/40'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span className="flex items-center gap-1.5">
                    {s.id === 'speed' ? <Zap className="w-3.5 h-3.5 text-amber-500" /> : <Sparkles className="w-3.5 h-3.5 text-brand" />}
                    {s.name}
                  </span>
                  {on && <Check className="w-3.5 h-3.5 text-brand" />}
                </div>
                <div className="text-[11px] text-muted leading-relaxed">{s.desc}</div>
              </button>
            );
          })}
        </div>

        {strategy === 'manual' && (
          <div className="pt-1">
            <label className="block text-xs space-y-1.5">
              <span className="text-muted font-medium">指定默认固定模型</span>
              <select
                value={manualModelKey}
                onChange={(e) => setManualModelKey(e.target.value)}
                className="w-full max-w-lg px-3 py-2 rounded-xl border border-line bg-panel text-xs text-ink"
              >
                <option value="">自动使用默认模型</option>
                {allSelectableModels.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      {/* 第三层：多模态能力分工 */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand" /> 第三层 · 多模态能力分工配置
            </h2>
            <p className="text-xs text-muted mt-0.5">
              按任务类型将文本对话、深度推理、读图生图、视频分镜、语音与向量检索路由到各自最擅长的模型（可混搭平台与个人 BYOK 模型）。
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSavePrefs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5" />}
            应用多模态配置
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(slotsMeta.length
            ? slotsMeta
            : [
                { id: 'text_chat', name: '文本对话与日常协作', desc: '常规问答与数字员工回复' },
                { id: 'deep_reasoning', name: '深度推理与复杂规划', desc: '代码、分析与团队主控拆解' },
                { id: 'vision_image', name: '图片理解与图像生成', desc: '截图诊断与海报封面' },
                { id: 'video', name: '视频理解与分镜生成', desc: '短视频脚本与画面拆解' },
                { id: 'audio_speech', name: '语音识别与语音合成', desc: 'ASR 转写与口播配音' },
                { id: 'embedding', name: '向量模型与知识检索', desc: '三层知识库语义检索' },
              ]
          ).map((slot) => (
            <label key={slot.id} className="p-3.5 rounded-xl border border-line bg-panel/60 space-y-2 block">
              <div>
                <div className="text-xs font-semibold text-ink">{slot.name}</div>
                <div className="text-[11px] text-muted mt-0.5">{slot.desc}</div>
              </div>
              <select
                value={slots[slot.id] || ''}
                onChange={(e) => setSlots((prev) => ({ ...prev, [slot.id]: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs text-ink"
              >
                <option value="">跟随第二层策略自动分配</option>
                {allSelectableModels.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
