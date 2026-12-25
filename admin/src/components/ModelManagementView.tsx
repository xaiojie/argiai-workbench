import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CloudDownload,
  Edit3,
  Loader2,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { Badge, Card, EmptyState, Modal, ToggleSwitch } from './UiKit';
import { ModelIcon, ModelIconPicker, inferIconKey } from './ModelIcon';

const CAP_OPTIONS: Array<{ id: string; label: string; tone: 'default' | 'brand' | 'blue' | 'amber' }> = [
  { id: 'chat', label: '对话', tone: 'default' },
  { id: 'tools', label: '工具调用', tone: 'blue' },
  { id: 'reasoning', label: '深度思考', tone: 'brand' },
  { id: 'vision', label: '多模态视觉', tone: 'amber' },
];

export const ModelManagementView: React.FC<{
  mode: 'providers' | 'models';
  canManage: boolean;
  onToast: (msg: string, ok?: boolean) => void;
  onSwitchToModels?: (providerId: string) => void;
  initialProviderFilter?: string;
  onCountsChange?: (counts: { providers: number; models: number; enabledModels: number }) => void;
}> = ({ mode, canManage, onToast, onSwitchToModels, initialProviderFilter = '', onCountsChange }) => {
  const [providers, setProviders] = useState<any[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected provider in "providers" mode
  const [selectedPid, setSelectedPid] = useState('');
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState('openai');
  const [pIcon, setPIcon] = useState('openai');
  const [pBaseUrl, setPBaseUrl] = useState('');
  const [pKey, setPKey] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pIsDefault, setPIsDefault] = useState(false);
  const [pSyncHermes, setPSyncHermes] = useState(false);
  const [pChatOnly, setPChatOnly] = useState(true);
  const [pAutoEnable, setPAutoEnable] = useState(false);

  const [savingProv, setSavingProv] = useState(false);
  const [probing, setProbing] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // New provider modal
  const [addProvOpen, setAddProvOpen] = useState(false);
  const [npPresetId, setNpPresetId] = useState('openai');
  const [npName, setNpName] = useState('');
  const [npType, setNpType] = useState('openai');
  const [npIcon, setNpIcon] = useState('openai');
  const [npBaseUrl, setNpBaseUrl] = useState('');
  const [npKey, setNpKey] = useState('');
  const [npDesc, setNpDesc] = useState('');

  // Models tab state
  const [filterPid, setFilterPid] = useState(initialProviderFilter);
  const [filterEnabled, setFilterEnabled] = useState('');
  const [filterQ, setFilterQ] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [fetchingInModels, setFetchingInModels] = useState(false);

  // Add / Edit model modal
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<any | null>(null);
  const [mProvId, setMProvId] = useState('');
  const [mModelId, setMModelId] = useState('');
  const [mDisplayName, setMDisplayName] = useState('');
  const [mIcon, setMIcon] = useState('openai');
  const [mGroup, setMGroup] = useState('');
  const [mCtx, setMCtx] = useState(128000);
  const [mCaps, setMCaps] = useState<string[]>(['chat', 'tools']);
  const [mEnabled, setMEnabled] = useState(true);
  const [mIsDefault, setMIsDefault] = useState(false);
  const [mBillingMode, setMBillingMode] = useState<'token_multiplier' | 'per_call' | 'free'>('token_multiplier');
  const [mInMul, setMInMul] = useState<number>(1);
  const [mOutMul, setMOutMul] = useState<number>(2);
  const [mFixedCredits, setMFixedCredits] = useState<number>(0);

  useEffect(() => {
    if (initialProviderFilter !== undefined) {
      setFilterPid(initialProviderFilter);
    }
  }, [initialProviderFilter]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, mRes] = await Promise.all([adminApi.listModelProviders(), adminApi.listProviderModels()]);
      const pItems = pRes.items || [];
      const mItems = mRes.items || [];
      setProviders(pItems);
      setPresets(pRes.presets || []);
      setModels(mItems);
      onCountsChange?.({
        providers: pItems.length,
        models: mItems.length,
        enabledModels: mItems.filter((m) => m.enabled).length,
      });
      if (pItems.length > 0 && (!selectedPid || !pItems.some((x) => x.id === selectedPid))) {
        setSelectedPid(pItems[0].id);
      }
    } catch (err: any) {
      onToast(err?.message || '加载模型配置失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === selectedPid) || null,
    [providers, selectedPid],
  );

  useEffect(() => {
    if (!activeProvider) return;
    setPName(activeProvider.name || '');
    setPType(activeProvider.provider_type || 'openai');
    setPIcon(activeProvider.icon || 'openai');
    setPBaseUrl(activeProvider.base_url || '');
    setPKey('');
    setPDesc(activeProvider.description || '');
    setPIsDefault(Boolean(activeProvider.is_default));
    setPSyncHermes(Boolean(activeProvider.sync_hermes));
    setActionFeedback(null);
  }, [activeProvider?.id, activeProvider?.updated_at]);

  const openAddProvider = (preset?: any) => {
    const p = preset || presets[0] || {
      id: 'newapi',
      name: '自定义中转站',
      provider_type: 'custom',
      icon: 'newapi',
      base_url: '',
      description: '',
    };
    setNpPresetId(p.id);
    setNpName(p.name || '');
    setNpType(p.provider_type || p.id || 'openai');
    setNpIcon(p.icon || inferIconKey(p.id, 'openai'));
    setNpBaseUrl(p.base_url || '');
    setNpKey('');
    setNpDesc(p.description || '');
    setAddProvOpen(true);
  };

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!npName.trim()) {
      onToast('请输入供应商名称', false);
      return;
    }
    try {
      const res = await adminApi.createModelProvider({
        id: npPresetId,
        name: npName.trim(),
        provider_type: npType,
        icon: npIcon.trim() || 'openai',
        base_url: npBaseUrl.trim(),
        api_key: npKey.trim(),
        enabled: true,
        is_default: providers.length === 0,
        sync_hermes: providers.length === 0,
        description: npDesc.trim(),
      });
      onToast(`已新增供应商「${res.item.name}」，可立即拉取模型`);
      setAddProvOpen(false);
      await loadAll();
      setSelectedPid(res.item.id);
    } catch (err: any) {
      onToast(err?.message || '创建供应商失败', false);
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProvider) return;
    setSavingProv(true);
    try {
      const res = await adminApi.updateModelProvider(activeProvider.id, {
        name: pName.trim(),
        provider_type: pType,
        icon: pIcon.trim() || 'openai',
        base_url: pBaseUrl.trim(),
        api_key: pKey.trim() || undefined,
        is_default: pIsDefault,
        sync_hermes: pSyncHermes,
        description: pDesc.trim(),
      });
      onToast(`已保存「${pName.trim()}」${res?.hermes_sync?.ok ? '并同步至 Hermes' : ''}`);
      setPKey('');
      await loadAll();
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSavingProv(false);
    }
  };

  const handleProbeProvider = async () => {
    if (!activeProvider) return;
    setProbing(true);
    setActionFeedback(null);
    try {
      const res = await adminApi.probeModelProvider(activeProvider.id, {
        base_url: pBaseUrl.trim() || undefined,
        api_key: pKey.trim() || undefined,
      });
      if (res.ok) {
        setActionFeedback({ ok: true, text: `连通成功（延迟 ${res.ms} ms，测试模型：${res.model}，回复：${res.reply || 'OK'}）` });
      } else {
        setActionFeedback({ ok: false, text: `连通失败：${res.error || '请检查地址与 API Key'}` });
      }
      await loadAll();
    } catch (err: any) {
      setActionFeedback({ ok: false, text: err?.message || '探测异常' });
    } finally {
      setProbing(false);
    }
  };

  const handleFetchModels = async (pid: string, overrides?: { base_url?: string; api_key?: string }) => {
    if (!pid) return;
    const isModelTab = mode === 'models';
    if (isModelTab) setFetchingInModels(true);
    else setFetching(true);
    setActionFeedback(null);
    try {
      const res = await adminApi.fetchProviderModels(pid, {
        base_url: overrides?.base_url || undefined,
        api_key: overrides?.api_key || undefined,
        chat_only: pChatOnly,
        auto_enable: pAutoEnable,
      });
      if (res.ok) {
        const msg = `拉取成功（${res.ms} ms）：发现 ${res.fetched_count} 个上游模型，新增入库 ${res.added_count} 个${res.skipped_non_chat ? `（已自动过滤 ${res.skipped_non_chat} 个非对话模型）` : ''}`;
        setActionFeedback({ ok: true, text: msg });
        onToast(msg);
        await loadAll();
      } else {
        const msg = `拉取失败：${res.error || '上游不支持 /v1/models 或 Key 无效'}`;
        setActionFeedback({ ok: false, text: msg });
        onToast(msg, false);
      }
    } catch (err: any) {
      const msg = err?.message || '拉取模型失败';
      setActionFeedback({ ok: false, text: msg });
      onToast(msg, false);
    } finally {
      if (isModelTab) setFetchingInModels(false);
      else setFetching(false);
    }
  };

  const handleDeleteProvider = async (p: any) => {
    if (!window.confirm(`确认删除供应商「${p.name}」及其名下所有模型？`)) return;
    try {
      await adminApi.deleteModelProvider(p.id);
      onToast(`已删除供应商「${p.name}」`);
      await loadAll();
    } catch (err: any) {
      onToast(err?.message || '删除失败', false);
    }
  };

  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      if (filterPid && m.provider_id !== filterPid) return false;
      if (filterEnabled === 'true' && !m.enabled) return false;
      if (filterEnabled === 'false' && m.enabled) return false;
      if (filterQ.trim()) {
        const kw = filterQ.trim().toLowerCase();
        const hay = `${m.model_id} ${m.display_name} ${m.group_name} ${m.provider_name}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [models, filterPid, filterEnabled, filterQ]);

  const openAddModelModal = () => {
    const defPid = filterPid || activeProvider?.id || providers[0]?.id || '';
    const prov = providers.find((p) => p.id === defPid);
    setEditingModel(null);
    setMProvId(defPid);
    setMModelId('');
    setMDisplayName('');
    setMIcon(prov?.icon || 'openai');
    setMGroup(prov?.name || '');
    setMCtx(128000);
    setMCaps(['chat', 'tools']);
    setMEnabled(true);
    setMIsDefault(false);
    setMBillingMode('token_multiplier');
    setMInMul(1);
    setMOutMul(2);
    setMFixedCredits(0);
    setModelModalOpen(true);
  };

  const openEditModelModal = (m: any) => {
    setEditingModel(m);
    setMProvId(m.provider_id);
    setMModelId(m.model_id);
    setMDisplayName(m.display_name || m.model_id);
    setMIcon(m.icon || m.provider_icon || 'openai');
    setMGroup(m.group_name || '');
    setMCtx(m.context_length || 128000);
    setMCaps(Array.isArray(m.capabilities) ? m.capabilities : ['chat', 'tools']);
    setMEnabled(Boolean(m.enabled));
    setMIsDefault(Boolean(m.is_default));
    setMBillingMode((m.billing_mode || 'token_multiplier') as 'token_multiplier' | 'per_call' | 'free');
    setMInMul(Number(m.input_multiplier ?? 1));
    setMOutMul(Number(m.output_multiplier ?? 2));
    setMFixedCredits(Number(m.fixed_credits ?? 0));
    setModelModalOpen(true);
  };

  const handleSaveModelModal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingModel) {
        const res = await adminApi.updateProviderModel(editingModel.id, {
          display_name: mDisplayName.trim() || editingModel.model_id,
          icon: mIcon.trim() || 'openai',
          group_name: mGroup.trim(),
          capabilities: mCaps,
          context_length: mCtx,
          enabled: mEnabled,
          is_default: mIsDefault,
          billing_mode: mBillingMode,
          input_multiplier: Number(mInMul),
          output_multiplier: Number(mOutMul),
          fixed_credits: Number(mFixedCredits),
        });
        onToast(`已更新模型「${mDisplayName.trim() || editingModel.model_id}」${res?.hermes_sync?.ok ? '并同步至 Hermes' : ''}`);
      } else {
        if (!mProvId || !mModelId.trim()) {
          onToast('请选择供应商并填写模型 ID', false);
          return;
        }
        await adminApi.createProviderModel({
          provider_id: mProvId,
          model_id: mModelId.trim(),
          display_name: mDisplayName.trim() || mModelId.trim(),
          icon: mIcon.trim() || inferIconKey(mModelId, 'openai'),
          group_name: mGroup.trim(),
          capabilities: mCaps,
          context_length: mCtx,
          enabled: mEnabled,
          is_default: mIsDefault,
          billing_mode: mBillingMode,
          input_multiplier: Number(mInMul),
          output_multiplier: Number(mOutMul),
          fixed_credits: Number(mFixedCredits),
        });
        onToast(`已添加模型「${mDisplayName.trim() || mModelId.trim()}」`);
      }
      setModelModalOpen(false);
      await loadAll();
    } catch (err: any) {
      onToast(err?.message || '保存模型失败', false);
    }
  };

  const handleBatch = async (action: 'enable' | 'disable' | 'delete') => {
    if (selectedIds.length === 0) return;
    if (action === 'delete' && !window.confirm(`确认删除选中的 ${selectedIds.length} 个模型？`)) return;
    try {
      const res = await adminApi.batchProviderModels({
        ids: selectedIds,
        enabled: action === 'enable' ? true : action === 'disable' ? false : undefined,
        delete: action === 'delete',
      });
      onToast(`批量操作完成，共影响 ${res.affected} 个模型`);
      setSelectedIds([]);
      await loadAll();
    } catch (err: any) {
      onToast(err?.message || '批量操作失败', false);
    }
  };

  if (loading && providers.length === 0) {
    return (
      <Card title={mode === 'providers' ? '模型供应商管理' : '模型管理'}>
        <div className="py-12 text-center text-xs text-muted">正在加载模型供应商与模型目录...</div>
      </Card>
    );
  }

  return (
    <>
      {mode === 'providers' ? (
        <div className="space-y-4">
          {/* Quick-add preset strip */}
          <Card
            title="模型供应商管理"
            subtitle="配置任意 OpenAI 兼容模型通道与开源品牌图标（@lobehub/icons），支持一键拉取上游 /v1/models 模型列表"
            right={
              canManage && (
                <button
                  type="button"
                  onClick={() => openAddProvider()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增供应商
                </button>
              )
            }
          >
            {canManage && presets.length > 0 && (
              <div className="mb-4 pb-3.5 border-b border-line">
                <div className="text-[11px] text-muted mb-2">快捷接入主流供应商模板：</div>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => openAddProvider(pr)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-panel border border-line text-ink hover:border-brand/50 hover:bg-brand-soft/40 transition cursor-pointer"
                    >
                      <ModelIcon icon={pr.icon} size={14} />
                      <span>{pr.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Provider list */}
              <div className="lg:col-span-4 space-y-2">
                {providers.length === 0 ? (
                  <EmptyState text="尚未添加模型供应商，点击上方快捷模板或「新增供应商」开始" />
                ) : (
                  providers.map((p) => {
                    const active = p.id === selectedPid;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPid(p.id)}
                        className={`p-3 rounded-xl border transition cursor-pointer ${
                          active
                            ? 'bg-brand-soft/60 border-brand shadow-xs'
                            : 'bg-panel border-line hover:border-brand/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-surface border border-line flex items-center justify-center shrink-0">
                              <ModelIcon icon={p.icon} fallback={p.provider_type} size={19} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-ink truncate">{p.name}</span>
                                {p.is_default && <Badge tone="brand">默认</Badge>}
                              </div>
                              <div className="text-[10px] text-muted flex items-center gap-2 mt-0.5">
                                <span>已启用 {p.enabled_model_count}/{p.model_count} 模型</span>
                                {p.last_status === 'ok' && (
                                  <span className="text-emerald-600 dark:text-emerald-400">● {p.last_latency_ms}ms</span>
                                )}
                                {p.last_status === 'error' && <span className="text-red-500">● 异常</span>}
                              </div>
                            </div>
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>
                            <ToggleSwitch
                              checked={Boolean(p.enabled)}
                              disabled={!canManage}
                              onChange={async (v) => {
                                try {
                                  await adminApi.updateModelProvider(p.id, { enabled: v });
                                  onToast(`供应商「${p.name}」已${v ? '启用' : '停用'}`);
                                  await loadAll();
                                } catch (err: any) {
                                  onToast(err?.message || '操作失败', false);
                                }
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right: Selected provider configuration & Fetch Models */}
              <div className="lg:col-span-8">
                {!activeProvider ? (
                  <EmptyState text="请从左侧选择一个模型供应商进行配置" />
                ) : (
                  <form onSubmit={handleSaveProvider} className="p-4 rounded-2xl bg-panel/60 border border-line space-y-4">
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-line flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-2xl bg-surface border border-line flex items-center justify-center">
                          <ModelIcon icon={pIcon} fallback={pType} size={24} />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-ink flex items-center gap-2">
                            <span>{activeProvider.name}</span>
                            <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-muted">
                              {activeProvider.id}
                            </code>
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            {activeProvider.description || 'OpenAI 兼容大模型通道'}
                          </div>
                        </div>
                      </div>
                      {onSwitchToModels && (
                        <button
                          type="button"
                          onClick={() => onSwitchToModels(activeProvider.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-brand hover:border-brand/50 cursor-pointer"
                        >
                          <span>管理该供应商模型 ({activeProvider.model_count})</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-muted mb-1">供应商展示名称</label>
                        <input
                          value={pName}
                          disabled={!canManage}
                          onChange={(e) => setPName(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-muted mb-1">接口协议类型</label>
                        <select
                          value={pType}
                          disabled={!canManage}
                          onChange={(e) => setPType(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                        >
                          <option value="deepseek">DeepSeek (OpenAI 兼容)</option>
                          <option value="openai">OpenAI 标准兼容</option>
                          <option value="qwen">通义千问 / 阿里云百炼</option>
                          <option value="zhipu">智谱 BigModel</option>
                          <option value="moonshot">Moonshot / Kimi</option>
                          <option value="doubao">火山引擎 / 豆包</option>
                          <option value="siliconcloud">硅基流动 SiliconFlow</option>
                          <option value="openrouter">OpenRouter 聚合</option>
                          <option value="gemini">Google Gemini</option>
                          <option value="anthropic">Anthropic / Claude 网关</option>
                          <option value="ollama">Ollama 本地模型</option>
                          <option value="custom">自定义中转站 (NewAPI / OneAPI)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">
                        品牌图标（开源 @lobehub/icons 图标库，可点选或填自定义 URL）
                      </label>
                      <ModelIconPicker value={pIcon} onChange={setPIcon} disabled={!canManage} />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">接口地址 (Base URL)</label>
                      <input
                        value={pBaseUrl}
                        disabled={!canManage}
                        onChange={(e) => setPBaseUrl(e.target.value)}
                        placeholder="https://api.deepseek.com/v1"
                        className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">
                        API Key {activeProvider.api_key_masked ? `（当前已保存：${activeProvider.api_key_masked}，留空保持不变）` : '（未配置）'}
                      </label>
                      <input
                        type="password"
                        value={pKey}
                        disabled={!canManage}
                        onChange={(e) => setPKey(e.target.value)}
                        placeholder="输入新 API Key 覆盖保存，留空不修改"
                        className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">说明备注</label>
                      <input
                        value={pDesc}
                        disabled={!canManage}
                        onChange={(e) => setPDesc(e.target.value)}
                        placeholder="如：主生产 DeepSeek 通道 / 备用中转站"
                        className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                      />
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-ink">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pIsDefault}
                          disabled={!canManage}
                          onChange={(e) => setPIsDefault(e.target.checked)}
                          className="accent-brand"
                        />
                        <span>设为平台默认供应商</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pSyncHermes}
                          disabled={!canManage}
                          onChange={(e) => setPSyncHermes(e.target.checked)}
                          className="accent-brand"
                        />
                        <span>默认模型变更时同步写入 Hermes 容器</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pChatOnly}
                          onChange={(e) => setPChatOnly(e.target.checked)}
                          className="accent-brand"
                        />
                        <span>拉取时自动过滤向量/语音等非对话模型</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pAutoEnable}
                          onChange={(e) => setPAutoEnable(e.target.checked)}
                          className="accent-brand"
                        />
                        <span>拉取后全部自动启用到工作台</span>
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-2.5 flex-wrap pt-2 border-t border-line">
                      <div className="flex items-center gap-2 flex-wrap">
                        {canManage && (
                          <button
                            type="submit"
                            disabled={savingProv}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingProv ? '保存中...' : '保存供应商'}
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            disabled={fetching}
                            onClick={() => handleFetchModels(activeProvider.id, { base_url: pBaseUrl.trim(), api_key: pKey.trim() })}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                          >
                            {fetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudDownload className="w-3.5 h-3.5" />}
                            {fetching ? '正在拉取 /v1/models...' : '拉取模型'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={probing}
                          onClick={handleProbeProvider}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:bg-subtle cursor-pointer disabled:opacity-50"
                        >
                          {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-amber-500" />}
                          测试连通性
                        </button>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProvider(activeProvider)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs text-red-600 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          删除
                        </button>
                      )}
                    </div>

                    {actionFeedback && (
                      <div
                        className={`p-3 rounded-xl text-xs border ${
                          actionFeedback.ok
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-500/10 border-red-500/30 text-red-600'
                        }`}
                      >
                        {actionFeedback.text}
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </Card>
        </div>
      ) : (
        /* Models Management Tab */
        <Card
          title="模型管理与工作台可用模型目录"
          subtitle="管理从供应商拉取或手动添加的全部模型，支持配置开源品牌图标、展示名、能力标签与工作台启用开关"
          right={
            canManage && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={fetchingInModels || (!filterPid && providers.length === 0)}
                  onClick={() => handleFetchModels(filterPid || providers.find((p) => p.is_default)?.id || providers[0]?.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {fetchingInModels ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudDownload className="w-3.5 h-3.5" />}
                  {fetchingInModels ? '拉取中...' : `拉取${filterPid ? '当前供应商' : '默认供应商'}模型`}
                </button>
                <button
                  type="button"
                  onClick={openAddModelModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  手动添加模型
                </button>
              </div>
            )
          }
        >
          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <select
              value={filterPid}
              onChange={(e) => {
                setFilterPid(e.target.value);
                setSelectedIds([]);
              }}
              className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
            >
              <option value="">全部供应商 ({providers.length})</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.enabled_model_count}/{p.model_count})
                </option>
              ))}
            </select>

            <select
              value={filterEnabled}
              onChange={(e) => setFilterEnabled(e.target.value)}
              className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
            >
              <option value="">全部状态</option>
              <option value="true">已启用（工作台可选）</option>
              <option value="false">未启用</option>
            </select>

            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-panel border border-line rounded-xl flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-muted" />
              <input
                value={filterQ}
                onChange={(e) => setFilterQ(e.target.value)}
                placeholder="搜索模型 ID、名称或分组..."
                className="flex-1 bg-transparent text-xs text-ink focus:outline-none"
              />
            </div>

            {canManage && selectedIds.length > 0 && (
              <div className="flex items-center gap-1.5 ml-auto bg-brand-soft/60 border border-brand/25 px-3 py-1 rounded-xl">
                <span className="text-[11px] font-medium text-brand">已选 {selectedIds.length} 项</span>
                <button
                  type="button"
                  onClick={() => handleBatch('enable')}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white cursor-pointer"
                >
                  批量启用
                </button>
                <button
                  type="button"
                  onClick={() => handleBatch('disable')}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-surface border border-line text-ink cursor-pointer"
                >
                  批量停用
                </button>
                <button
                  type="button"
                  onClick={() => handleBatch('delete')}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  删除
                </button>
              </div>
            )}
          </div>

          {filteredModels.length === 0 ? (
            <EmptyState text="暂无符合条件的模型，请点击右上角「拉取模型」或「手动添加模型」" />
          ) : (
            <div className="overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-panel border-b border-line text-[11px] text-muted">
                    {canManage && (
                      <th className="py-2.5 pl-3 pr-2 w-8">
                        <input
                          type="checkbox"
                          className="accent-brand cursor-pointer"
                          checked={filteredModels.length > 0 && selectedIds.length === filteredModels.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? filteredModels.map((m) => m.id) : [])
                          }
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 font-medium">模型名称 / 图标 / ID</th>
                    <th className="py-2.5 px-3 font-medium">所属供应商</th>
                    <th className="py-2.5 px-3 font-medium">能力标签 / 上下文</th>
                    <th className="py-2.5 px-3 font-medium text-center">工作台启用</th>
                    <th className="py-2.5 px-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredModels.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    return (
                      <tr key={m.id} className="hover:bg-panel/50 transition">
                        {canManage && (
                          <td className="py-2.5 pl-3 pr-2">
                            <input
                              type="checkbox"
                              className="accent-brand cursor-pointer"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                                )
                              }
                            />
                          </td>
                        )}
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-panel border border-line flex items-center justify-center shrink-0">
                              <ModelIcon icon={m.icon} fallback={m.provider_icon} size={18} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-ink">{m.display_name || m.model_id}</span>
                                {m.is_default && <Badge tone="brand">全局默认</Badge>}
                                {m.source === 'fetched' && <Badge tone="default">拉取</Badge>}
                              </div>
                              <div className="font-mono text-[11px] text-muted truncate max-w-[280px]">{m.model_id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-panel border border-line">
                            <ModelIcon icon={m.provider_icon} size={13} />
                            <span className="text-[11px] font-medium text-ink">{m.provider_name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1 flex-wrap">
                            {(m.capabilities || []).map((c: string) => {
                              const def = CAP_OPTIONS.find((o) => o.id === c);
                              return (
                                <Badge key={c} tone={def?.tone || 'default'}>
                                  {def?.label || c}
                                </Badge>
                              );
                            })}
                            <span className="text-[10px] font-mono text-muted ml-1">
                              {Math.round((m.context_length || 128000) / 1000)}K
                            </span>
                            <Badge
                              tone={
                                m.billing_mode === 'free'
                                  ? 'green'
                                  : m.billing_mode === 'per_call'
                                    ? 'amber'
                                    : 'blue'
                              }
                            >
                              {m.billing_mode === 'free'
                                ? '限免'
                                : m.billing_mode === 'per_call'
                                  ? `${Number(m.fixed_credits ?? 0)} 积分/次`
                                  : `入 ${Number(m.input_multiplier ?? 1)}x / 出 ${Number(m.output_multiplier ?? 2)}x`}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex justify-center">
                            <ToggleSwitch
                              checked={Boolean(m.enabled)}
                              disabled={!canManage}
                              onChange={async (v) => {
                                try {
                                  await adminApi.updateProviderModel(m.id, { enabled: v });
                                  onToast(`模型「${m.display_name}」已${v ? '启用至工作台' : '从工作台隐藏'}`);
                                  await loadAll();
                                } catch (err: any) {
                                  onToast(err?.message || '操作失败', false);
                                }
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canManage && !m.is_default && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await adminApi.updateProviderModel(m.id, { is_default: true, enabled: true });
                                    onToast(`已将「${m.display_name}」设为全局默认模型${res?.hermes_sync?.ok ? '并同步至 Hermes' : ''}`);
                                    await loadAll();
                                  } catch (err: any) {
                                    onToast(err?.message || '设置默认失败', false);
                                  }
                                }}
                                className="p-1.5 rounded-lg text-muted hover:text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                                title="设为全局默认模型"
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => openEditModelModal(m)}
                                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                                title="编辑模型图标、名称与能力"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`确认删除模型「${m.display_name}」？`)) return;
                                  await adminApi.deleteProviderModel(m.id);
                                  onToast(`已删除模型 ${m.model_id}`);
                                  await loadAll();
                                }}
                                className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                                title="删除模型"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Add Provider Modal */}
      <Modal open={addProvOpen} onClose={() => setAddProvOpen(false)} title="新增模型供应商">
        <form onSubmit={handleCreateProvider} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">从预设快速填充</label>
            <select
              value={npPresetId}
              onChange={(e) => {
                const pid = e.target.value;
                setNpPresetId(pid);
                const found = presets.find((x) => x.id === pid);
                if (found) {
                  setNpName(found.name);
                  setNpType(found.provider_type || found.id);
                  setNpIcon(found.icon || found.id);
                  setNpBaseUrl(found.base_url || '');
                  setNpDesc(found.description || '');
                }
              }}
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            >
              {presets.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">供应商展示名称 *</label>
            <input
              required
              value={npName}
              onChange={(e) => setNpName(e.target.value)}
              placeholder="如：硅基流动主通道 / 内部 NewAPI 中转站"
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">供应商图标（@lobehub/icons 开源图标库）</label>
            <ModelIconPicker value={npIcon} onChange={setNpIcon} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">接口地址 (Base URL)</label>
            <input
              value={npBaseUrl}
              onChange={(e) => setNpBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">API Key（本地 Ollama 可留空）</label>
            <input
              type="password"
              value={npKey}
              onChange={(e) => setNpKey(e.target.value)}
              placeholder="sk-..."
              className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">备注说明</label>
            <input
              value={npDesc}
              onChange={(e) => setNpDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddProvOpen(false)}
              className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
            >
              保存并创建
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Model Modal */}
      <Modal
        open={modelModalOpen}
        onClose={() => setModelModalOpen(false)}
        title={editingModel ? `编辑模型：${editingModel.model_id}` : '手动添加模型'}
      >
        <form onSubmit={handleSaveModelModal} className="space-y-3.5">
          {!editingModel && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">所属供应商 *</label>
                <select
                  required
                  value={mProvId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setMProvId(pid);
                    const p = providers.find((x) => x.id === pid);
                    if (p) {
                      setMIcon(p.icon || 'openai');
                      setMGroup(p.name || '');
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">模型 ID（API model 字段）*</label>
                <input
                  required
                  value={mModelId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setMModelId(v);
                    if (!mDisplayName) setMIcon(inferIconKey(v, mIcon));
                  }}
                  placeholder="如 deepseek-reasoner / gpt-4o"
                  className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">前台展示名称</label>
              <input
                value={mDisplayName}
                onChange={(e) => setMDisplayName(e.target.value)}
                placeholder="如 DeepSeek R1 深度思考"
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">分组名称</label>
              <input
                value={mGroup}
                onChange={(e) => setMGroup(e.target.value)}
                placeholder="如 DeepSeek / OpenAI / Claude"
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">模型图标（开源 @lobehub/icons，可配置）</label>
            <ModelIconPicker value={mIcon} onChange={setMIcon} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">模型能力标签</label>
              <div className="flex flex-wrap gap-1.5">
                {CAP_OPTIONS.map((opt) => {
                  const on = mCaps.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setMCaps((prev) => (prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer transition ${
                        on ? 'bg-brand-soft border-brand text-brand font-semibold' : 'bg-panel border-line text-muted'
                      }`}
                    >
                      {on && <Check className="w-3 h-3" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">上下文长度 (Tokens)</label>
              <input
                type="number"
                min={4096}
                step={4096}
                value={mCtx}
                onChange={(e) => setMCtx(Number(e.target.value) || 128000)}
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-subtle/60 border border-line space-y-2.5">
            <div className="text-xs font-semibold text-ink">积分计费与模型倍率（同步至「计费、积分与支付」调价台）</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">计费模式</label>
                <select
                  value={mBillingMode}
                  onChange={(e) => setMBillingMode(e.target.value as 'token_multiplier' | 'per_call' | 'free')}
                  className="w-full px-2.5 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  <option value="token_multiplier">按 Token 倍率</option>
                  <option value="per_call">按次固定积分</option>
                  <option value="free">限时免费 (0 积分)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">输入倍率 (x)</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  disabled={mBillingMode !== 'token_multiplier'}
                  value={mInMul}
                  onChange={(e) => setMInMul(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">输出倍率 (x)</label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  disabled={mBillingMode !== 'token_multiplier'}
                  value={mOutMul}
                  onChange={(e) => setMOutMul(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">按次固定积分</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={mBillingMode !== 'per_call'}
                  value={mFixedCredits}
                  onChange={(e) => setMFixedCredits(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5 pt-1 text-xs text-ink">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={mEnabled} onChange={(e) => setMEnabled(e.target.checked)} className="accent-brand" />
              <span>在工作台对话框中显示</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={mIsDefault} onChange={(e) => setMIsDefault(e.target.checked)} className="accent-brand" />
              <span>设为全局默认模型</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModelModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
            >
              保存模型
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
