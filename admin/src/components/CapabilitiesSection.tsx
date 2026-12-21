import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Cpu,
  Eye,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, Modal, SectionHeader, ToggleSwitch } from './UiKit';

export const CapabilitiesSection: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onToast }) => {
  const [subTab, setSubTab] = useState<'models' | 'skills' | 'mcp' | 'hermes'>('models');
  const canManage = me.is_super_admin || me.permissions.includes('capability.manage');

  // Models state
  const [presets, setPresets] = useState<any[]>([]);
  const [mProvider, setMProvider] = useState('deepseek');
  const [mBaseUrl, setMBaseUrl] = useState('');
  const [mModel, setMModel] = useState('');
  const [mKey, setMKey] = useState('');
  const [mKeyMasked, setMKeyMasked] = useState('');
  const [mRunner, setMRunner] = useState<'hermes' | 'direct'>('hermes');
  const [syncHermes, setSyncHermes] = useState(true);
  const [probeRes, setProbeRes] = useState<any>(null);
  const [savingModel, setSavingModel] = useState(false);

  // Skills state
  const [skills, setSkills] = useState<any[]>([]);
  const [skillModal, setSkillModal] = useState(false);
  const [sName, setSName] = useState('');
  const [sUrl, setSUrl] = useState('');
  const [sContent, setSContent] = useState('');
  const [viewSkill, setViewSkill] = useState<{ name: string; content: string } | null>(null);

  // MCP state
  const [mcps, setMcps] = useState<any[]>([]);
  const [mcpModal, setMcpModal] = useState(false);
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'http' | 'stdio'>('http');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCmd, setMcpCmd] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpDesc, setMcpDesc] = useState('');
  const [mcpTestRes, setMcpTestRes] = useState<Record<string, any>>({});

  // Hermes state
  const [hermesStatus, setHermesStatus] = useState<any>(null);
  const [hermesParams, setHermesParams] = useState<any[]>([]);
  const [dirtyParams, setDirtyParams] = useState<Record<string, any>>({});
  const [logsModal, setLogsModal] = useState(false);
  const [hermesLogs, setHermesLogs] = useState('');

  const loadModels = async () => {
    const res = await adminApi.getModelConfig();
    setPresets(res.presets || []);
    const c = res.config || {};
    setMProvider(c.provider_id || 'deepseek');
    setMBaseUrl(c.base_url || '');
    setMModel(c.model || '');
    setMKeyMasked(c.api_key_masked || '');
    setMKey('');
    setMRunner(c.default_runner || 'hermes');
  };

  const loadSkills = async () => {
    const res = await adminApi.listSkills();
    setSkills(res.items || []);
  };

  const loadMcps = async () => {
    const res = await adminApi.listMcpServers();
    setMcps(res.items || []);
  };

  const loadHermes = async () => {
    const [st, pm] = await Promise.all([adminApi.hermesStatus(), adminApi.hermesParams()]);
    setHermesStatus(st);
    setHermesParams(pm.items || []);
    setDirtyParams({});
  };

  useEffect(() => {
    (async () => {
      try {
        if (subTab === 'models') await loadModels();
        else if (subTab === 'skills') await loadSkills();
        else if (subTab === 'mcp') await loadMcps();
        else if (subTab === 'hermes') await loadHermes();
      } catch (err: any) {
        onToast(err?.message || '加载能力配置失败', false);
      }
    })();
  }, [subTab]);

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingModel(true);
    try {
      const res: any = await adminApi.saveModelConfig({
        provider_id: mProvider,
        base_url: mBaseUrl,
        model: mModel,
        api_key: mKey,
        default_runner: mRunner,
        sync_hermes: syncHermes,
      });
      onToast(`模型通道已保存${res?.hermes_sync?.ok ? '并同步至 Hermes' : ''}`);
      await loadModels();
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSavingModel(false);
    }
  };

  const handleProbeModel = async () => {
    setProbeRes({ loading: true });
    try {
      const res = await adminApi.probeModel({
        base_url: mBaseUrl || undefined,
        model: mModel || undefined,
        api_key: mKey || undefined,
      });
      setProbeRes(res);
    } catch (err: any) {
      setProbeRes({ ok: false, error: err?.message || '探测失败' });
    }
  };

  const handleImportSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.importSkill({
        name: sName.trim() || undefined,
        url: sUrl.trim() || undefined,
        content: sContent.trim() || undefined,
      });
      onToast('Skill 导入成功并已热镜像至 Hermes');
      setSkillModal(false);
      setSName('');
      setSUrl('');
      setSContent('');
      await loadSkills();
    } catch (err: any) {
      onToast(err?.message || '导入失败', false);
    }
  };

  const handleUpsertMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertMcpServer({
        name: mcpName.trim(),
        transport: mcpTransport,
        url: mcpUrl.trim(),
        command: mcpCmd.trim(),
        args: mcpArgs.split(/\s+/).filter(Boolean),
        description: mcpDesc.trim(),
        enabled: true,
      });
      onToast(`MCP 服务「${mcpName.trim()}」已保存并同步至 Hermes`);
      setMcpModal(false);
      setMcpName('');
      setMcpUrl('');
      setMcpCmd('');
      setMcpArgs('');
      setMcpDesc('');
      await loadMcps();
    } catch (err: any) {
      onToast(err?.message || '保存 MCP 服务失败', false);
    }
  };

  const handleSaveHermesParams = async () => {
    if (Object.keys(dirtyParams).length === 0) return;
    try {
      await adminApi.patchHermesParams(dirtyParams);
      onToast(`已成功写回 ${Object.keys(dirtyParams).length} 项 Hermes 底层参数`);
      await loadHermes();
    } catch (err: any) {
      onToast(err?.message || '写回参数失败', false);
    }
  };

  const openLogs = async () => {
    setLogsModal(true);
    setHermesLogs('正在拉取 Hermes 运行日志...');
    try {
      const res = await adminApi.hermesLogs(120);
      setHermesLogs(res.logs || res.detail || JSON.stringify(res, null, 2));
    } catch (err: any) {
      setHermesLogs(err?.message || '获取日志失败');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="模型通道、Skills、MCP 与 Hermes 内核运维"
        subtitle="集中管理底层大模型中转站、热插拔技能包、外部 MCP 协议工具以及 31 项 Hermes 运行参数"
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'models', label: '模型与中转站', icon: Sparkles },
          { id: 'skills', label: `Skills 技能库 (${skills.length})`, icon: BookOpen },
          { id: 'mcp', label: `MCP 工具服务 (${mcps.length})`, icon: Plug },
          { id: 'hermes', label: 'Hermes 参数与日志', icon: Cpu },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Models */}
      {subTab === 'models' && (
        <Card title="全局默认模型与 OpenAI 兼容中转站配置" subtitle="支持 DeepSeek、OpenAI、通义千问、智谱、Moonshot、硅基流动、自定义中转站与本地 Ollama">
          <form onSubmit={handleSaveModel} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">供应商预设</label>
                <select
                  value={mProvider}
                  disabled={!canManage}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setMProvider(pid);
                    const found = presets.find((p) => p.id === pid);
                    if (found) {
                      setMBaseUrl(found.base_url || '');
                      setMModel(found.models?.default || '');
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>{p.name || p.id}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">默认执行引擎</label>
                <select
                  value={mRunner}
                  disabled={!canManage}
                  onChange={(e) => setMRunner(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                >
                  <option value="hermes">Hermes Agent 内核（推荐）</option>
                  <option value="direct">直连 OpenAI 兼容多步代理</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">接口地址 (Base URL)</label>
                <input value={mBaseUrl} disabled={!canManage} onChange={(e) => setMBaseUrl(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">默认模型标识</label>
                <input value={mModel} disabled={!canManage} onChange={(e) => setMModel(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                API Key {mKeyMasked ? `（当前已保存：${mKeyMasked}，留空保持不变）` : ''}
              </label>
              <input
                type="password"
                value={mKey}
                disabled={!canManage}
                onChange={(e) => setMKey(e.target.value)}
                placeholder="输入新 API Key 覆盖保存"
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input type="checkbox" checked={syncHermes} disabled={!canManage} onChange={(e) => setSyncHermes(e.target.checked)} className="accent-brand" />
              <span>保存时同步写入 Hermes 容器 <code>config.yaml / .env</code></span>
            </label>

            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              {canManage && (
                <button type="submit" disabled={savingModel} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50">
                  <Save className="w-3.5 h-3.5" />
                  {savingModel ? '保存中...' : '保存模型配置'}
                </button>
              )}
              <button type="button" onClick={handleProbeModel} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-line text-ink hover:bg-subtle cursor-pointer">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                测试模型连通性
              </button>
            </div>

            {probeRes && (
              <div className={`p-3 rounded-xl text-xs border ${probeRes.loading ? 'bg-panel border-line text-muted' : probeRes.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-600'}`}>
                {probeRes.loading ? '正在测试上游模型接口连通性...' : probeRes.ok ? `连通成功（延迟 ${probeRes.ms || 0} ms，可用模型数：${probeRes.models_count ?? 'OK'}）` : `连通失败：${probeRes.error || probeRes.detail || '未知错误'}`}
              </div>
            )}
          </form>
        </Card>
      )}

      {/* 2. Skills */}
      {subTab === 'skills' && (
        <Card
          title="标准 Skill 技能库管理"
          subtitle="支持内置技能启停、在线查看 SKILL.md 原文、从 URL/Markdown 导入并实时镜像至 Hermes"
          right={
            canManage && (
              <button type="button" onClick={() => setSkillModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                导入 Skill
              </button>
            )
          }
        >
          {skills.length === 0 ? (
            <EmptyState text="暂无已安装的 Skill" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {skills.map((s) => (
                <div key={s.name} className="p-3.5 rounded-xl bg-panel border border-line flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink font-mono truncate">{s.name}</span>
                      <ToggleSwitch
                        checked={Boolean(s.enabled)}
                        disabled={!canManage}
                        onChange={async (v) => {
                          try {
                            await adminApi.toggleSkill(s.name, v);
                            onToast(`Skill「${s.name}」已${v ? '启用' : '停用'}`);
                            await loadSkills();
                          } catch (err: any) {
                            onToast(err?.message || '切换失败', false);
                          }
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-muted mt-1.5 line-clamp-2">{s.description || '标准 SKILL.md 技能包'}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-line">
                    <Badge tone={s.builtin ? 'default' : 'brand'}>{s.builtin ? '内置技能' : '自定义'}</Badge>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const detail = await adminApi.getSkillDetail(s.name);
                            setViewSkill({ name: s.name, content: detail.content });
                          } catch (err: any) {
                            onToast(err?.message || '读取失败', false);
                          }
                        }}
                        className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                        title="查看 SKILL.md"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canManage && !s.builtin && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确认卸载自定义 Skill「${s.name}」？`)) return;
                            await adminApi.uninstallSkill(s.name);
                            onToast(`已卸载 ${s.name}`);
                            await loadSkills();
                          }}
                          className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                          title="卸载"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 3. MCP */}
      {subTab === 'mcp' && (
        <Card
          title="外部 MCP 工具服务注册表"
          subtitle="支持 HTTP SSE 与本地 stdio 两种传输模式，自动同步到 Hermes Gateway 并受安全确认门管控"
          right={
            canManage && (
              <button type="button" onClick={() => setMcpModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                新增 MCP 服务
              </button>
            )
          }
        >
          {mcps.length === 0 ? (
            <EmptyState text="尚未注册任何外部 MCP 服务" />
          ) : (
            <div className="space-y-2.5">
              {mcps.map((m) => {
                const tr = mcpTestRes[m.name];
                return (
                  <div key={m.name} className="p-3.5 rounded-xl bg-panel border border-line space-y-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-ink font-mono">{m.name}</span>
                          <Badge tone="blue">{m.transport}</Badge>
                          <Badge tone={m.enabled ? 'green' : 'default'}>{m.enabled ? '已启用' : '已停用'}</Badge>
                        </div>
                        <div className="text-[11px] text-muted font-mono mt-1">
                          {m.transport === 'http' ? m.url : `${m.command} ${(m.args || []).join(' ')}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ToggleSwitch
                          checked={Boolean(m.enabled)}
                          disabled={!canManage}
                          onChange={async (v) => {
                            await adminApi.toggleMcpServer(m.name, v);
                            onToast(`MCP 服务「${m.name}」已${v ? '启用' : '停用'}`);
                            await loadMcps();
                          }}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            setMcpTestRes((p) => ({ ...p, [m.name]: { loading: true } }));
                            try {
                              const r = await adminApi.testMcpServer(m.name);
                              setMcpTestRes((p) => ({ ...p, [m.name]: r }));
                            } catch (err: any) {
                              setMcpTestRes((p) => ({ ...p, [m.name]: { ok: false, error: err?.message } }));
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs border border-line bg-surface text-ink hover:border-brand cursor-pointer"
                        >
                          连通测试
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`确认删除 MCP 服务「${m.name}」？`)) return;
                              await adminApi.deleteMcpServer(m.name);
                              onToast(`已删除 MCP 服务「${m.name}」`);
                              await loadMcps();
                            }}
                            className="p-1.5 rounded-lg text-muted hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {tr && (
                      <div className={`text-[11px] px-3 py-1.5 rounded-lg ${tr.loading ? 'bg-surface text-muted' : tr.ok ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 text-red-600'}`}>
                        {tr.loading ? '正在探测 MCP 工具列表...' : tr.ok ? `探测成功，发现 ${tr.tools?.length ?? 0} 个工具：${(tr.tools || []).map((x: any) => x.name).join(', ')}` : `探测失败：${tr.error || tr.detail}`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* 4. Hermes */}
      {subTab === 'hermes' && (
        <Card
          title="Hermes Agent 底层运行参数（31 项）"
          subtitle={`网关状态：${hermesStatus?.available ? '在线' : '未连通'} · ${hermesStatus?.endpoint || ''}`}
          right={
            <div className="flex items-center gap-2">
              <button type="button" onClick={loadHermes} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-line text-ink hover:bg-subtle cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                刷新
              </button>
              <button type="button" onClick={openLogs} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-line text-ink hover:bg-subtle cursor-pointer">
                <Terminal className="w-3.5 h-3.5" />
                实时日志
              </button>
              {canManage && (
                <button
                  type="button"
                  disabled={Object.keys(dirtyParams).length === 0}
                  onClick={handleSaveHermesParams}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  写回 Hermes ({Object.keys(dirtyParams).length})
                </button>
              )}
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hermesParams.map((p) => {
              const val = Object.prototype.hasOwnProperty.call(dirtyParams, p.key) ? dirtyParams[p.key] : p.value;
              return (
                <div key={p.key} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink">{p.label || p.key}</div>
                    <div className="text-[10px] text-muted font-mono truncate">{p.hermes_key || p.key} · [{p.source || 'default'}]</div>
                  </div>
                  <div className="shrink-0">
                    {p.type === 'bool' ? (
                      <ToggleSwitch
                        checked={Boolean(val)}
                        disabled={!canManage}
                        onChange={(v) => setDirtyParams((prev) => ({ ...prev, [p.key]: v }))}
                      />
                    ) : p.options && p.options.length > 0 ? (
                      <select
                        value={String(val ?? '')}
                        disabled={!canManage}
                        onChange={(e) => setDirtyParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                        className="px-2.5 py-1 text-xs bg-surface border border-line rounded-lg text-ink"
                      >
                        {p.options.map((opt: string) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={p.type === 'int' || p.type === 'float' ? 'number' : 'text'}
                        value={String(val ?? '')}
                        disabled={!canManage}
                        onChange={(e) =>
                          setDirtyParams((prev) => ({
                            ...prev,
                            [p.key]: p.type === 'int' ? Number(e.target.value) : e.target.value,
                          }))
                        }
                        className="w-40 px-2.5 py-1 text-xs font-mono bg-surface border border-line rounded-lg text-ink"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Import Skill Modal */}
      <Modal open={skillModal} title="导入标准 Skill" onClose={() => setSkillModal(false)}>
        <form onSubmit={handleImportSkill} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">技能名称（可选，留空自动解析）</label>
            <input value={sName} onChange={(e) => setSName(e.target.value)} placeholder="my-skill" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">SKILL.md 远程 URL 或 GitHub owner/repo（二选一）</label>
            <input value={sUrl} onChange={(e) => setSUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">或直接粘贴 SKILL.md 内容</label>
            <textarea rows={6} value={sContent} onChange={(e) => setSContent(e.target.value)} placeholder="---\nname: ...\ndescription: ...\n---" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSkillModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">导入并启用</button>
          </div>
        </form>
      </Modal>

      {/* View Skill Modal */}
      <Modal open={Boolean(viewSkill)} title={`Skill 原文：${viewSkill?.name || ''}`} onClose={() => setViewSkill(null)} wide>
        <pre className="text-xs font-mono bg-panel border border-line rounded-xl p-4 overflow-x-auto whitespace-pre-wrap text-ink">
          {viewSkill?.content}
        </pre>
      </Modal>

      {/* Add MCP Modal */}
      <Modal open={mcpModal} title="新增外部 MCP 工具服务" onClose={() => setMcpModal(false)}>
        <form onSubmit={handleUpsertMcp} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">服务名称 *</label>
              <input value={mcpName} onChange={(e) => setMcpName(e.target.value)} required placeholder="odoo-mcp" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">传输协议</label>
              <select value={mcpTransport} onChange={(e) => setMcpTransport(e.target.value as any)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="http">HTTP / Streamable</option>
                <option value="stdio">本地 stdio 进程</option>
              </select>
            </div>
          </div>
          {mcpTransport === 'http' ? (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">服务端 URL *</label>
              <input value={mcpUrl} onChange={(e) => setMcpUrl(e.target.value)} required placeholder="https://..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">启动命令 *</label>
                <input value={mcpCmd} onChange={(e) => setMcpCmd(e.target.value)} required placeholder="python3" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">命令参数（空格分隔）</label>
                <input value={mcpArgs} onChange={(e) => setMcpArgs(e.target.value)} placeholder="/workspace/mcp/server.py" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-muted mb-1">服务描述</label>
            <input value={mcpDesc} onChange={(e) => setMcpDesc(e.target.value)} placeholder="简述该 MCP 提供的工具能力" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMcpModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存并同步</button>
          </div>
        </form>
      </Modal>

      {/* Hermes Logs Modal */}
      <Modal open={logsModal} title="Hermes 容器最近运行日志" onClose={() => setLogsModal(false)} wide>
        <pre className="text-[11px] font-mono bg-slate-950 text-slate-200 rounded-xl p-4 max-h-[60vh] overflow-auto whitespace-pre-wrap">
          {hermesLogs}
        </pre>
      </Modal>
    </div>
  );
};
