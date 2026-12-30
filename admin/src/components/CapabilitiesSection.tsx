import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Cpu,
  Eye,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Server,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, Modal, SectionHeader, ToggleSwitch } from './UiKit';
import { ModelManagementView } from './ModelManagementView';
import { InfraIcon, McpSkillIcon } from './EcosystemIcons';

export const CapabilitiesSection: React.FC<{
  me: AuthMe;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onToast }) => {
  const [subTab, setSubTab] = useState<'providers' | 'models' | 'skills' | 'mcp' | 'hermes'>('providers');
  const [modelFilterPid, setModelFilterPid] = useState('');
  const [modelCounts, setModelCounts] = useState({ providers: 0, models: 0, enabledModels: 0 });
  const canManage = me.is_super_admin || me.permissions.includes('capability.manage');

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

  // Hermes + Multi-Engine (Hermes / Octop / Direct) state
  const [hermesStatus, setHermesStatus] = useState<any>(null);
  const [hermesParams, setHermesParams] = useState<any[]>([]);
  const [dirtyParams, setDirtyParams] = useState<Record<string, any>>({});
  const [logsModal, setLogsModal] = useState(false);
  const [hermesLogs, setHermesLogs] = useState('');
  const [enginesInfo, setEnginesInfo] = useState<{ default_runner: 'hermes' | 'octop' | 'direct'; engines: any[]; octop: { endpoint: string; has_bearer: boolean; timeout_s: number } } | null>(null);
  const [octopEndpoint, setOctopEndpoint] = useState('');
  const [octopBearer, setOctopBearer] = useState('');
  const [savingEngine, setSavingEngine] = useState(false);

  const loadSkills = async () => {
    const res = await adminApi.listSkills();
    setSkills(res.items || []);
  };

  const loadMcps = async () => {
    const res = await adminApi.listMcpServers();
    setMcps(res.items || []);
  };

  const loadHermes = async () => {
    const [st, pm, eng] = await Promise.all([
      adminApi.hermesStatus(),
      adminApi.hermesParams(),
      adminApi.getEnginesConfig().catch(() => null),
    ]);
    setHermesStatus(st);
    setHermesParams(pm.items || []);
    setDirtyParams({});
    if (eng) {
      setEnginesInfo(eng);
      setOctopEndpoint(eng.octop?.endpoint || '');
      setOctopBearer(eng.octop?.has_bearer ? '••••••••' : '');
    }
  };

  const handleSaveEngineConfig = async (nextDefault?: 'hermes' | 'octop' | 'direct') => {
    setSavingEngine(true);
    try {
      const res = await adminApi.saveEnginesConfig({
        ...(nextDefault ? { default_runner: nextDefault } : {}),
        ...(me.is_super_admin ? { octop_endpoint: octopEndpoint.trim(), octop_bearer: octopBearer } : {}),
      });
      setEnginesInfo(res);
      onToast(nextDefault ? `已将默认执行引擎切换为 ${nextDefault.toUpperCase()}（统一记忆库零丢失）` : 'Octop Sidecar 配置已保存');
    } catch (err: any) {
      onToast(err?.message || '保存引擎配置失败', false);
    } finally {
      setSavingEngine(false);
    }
  };

  // 首屏预加载 Skills / MCP 计数，避免标签页未点开前显示 (0)（P1-18）
  useEffect(() => {
    void loadSkills().catch(() => {});
    void loadMcps().catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (subTab === 'skills') await loadSkills();
        else if (subTab === 'mcp') await loadMcps();
        else if (subTab === 'hermes') await loadHermes();
      } catch (err: any) {
        onToast(err?.message || '加载能力配置失败', false);
      }
    })();
  }, [subTab]);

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
      if (typeof res?.logs === 'string' && res.logs.trim()) {
        const raw = res.logs.trim();
        if (raw.startsWith('{')) {
          try {
            const parsed = JSON.parse(raw);
            setHermesLogs(
              `[状态提示] ${parsed.detail || parsed.message || parsed.error || raw}\n\n` +
                '提示：Hermes 运行日志可在容器宿主机通过 `docker compose logs -f hermes` 实时查看。',
            );
            return;
          } catch {
            // fall through
          }
        }
        setHermesLogs(raw);
      } else if (res?.detail || res?.error) {
        setHermesLogs(
          `[状态提示] ${res.detail || res.error}\n\n` +
            '提示：当前 Hermes 网关未开放 HTTP 日志拉取接口，可通过服务器 `docker compose logs -f` 查看底层运行日志。',
        );
      } else {
        setHermesLogs('当前暂无最新日志输出。');
      }
    } catch (err: any) {
      setHermesLogs(`暂无法拉取远程日志：${err?.message || '网关未开启日志接口'}`);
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
          { id: 'providers', label: `模型供应商管理${modelCounts.providers ? ` (${modelCounts.providers})` : ''}`, icon: Server },
          { id: 'models', label: `模型管理${modelCounts.models ? ` (${modelCounts.enabledModels}/${modelCounts.models})` : ''}`, icon: Boxes },
          { id: 'skills', label: `Skills 技能库 (${skills.length})`, icon: BookOpen },
          { id: 'mcp', label: `MCP 工具服务 (${mcps.length})`, icon: Plug },
          { id: 'hermes', label: '执行引擎 (Hermes / Octop)', icon: Cpu },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'models' && subTab !== 'models') setModelFilterPid('');
                setSubTab(t.id as any);
              }}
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

      {/* 1. Model Providers & Model Catalog */}
      {(subTab === 'providers' || subTab === 'models') && (
        <ModelManagementView
          mode={subTab}
          canManage={canManage}
          onToast={onToast}
          initialProviderFilter={modelFilterPid}
          onCountsChange={setModelCounts}
          onSwitchToModels={(pid) => {
            setModelFilterPid(pid);
            setSubTab('models');
          }}
        />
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
                      <div className="flex items-center gap-2 min-w-0">
                        <McpSkillIcon name={`${s.name} ${s.description || ''}`} kind="skill" size={16} />
                        <span className="text-xs font-bold text-ink font-mono truncate">{s.name}</span>
                      </div>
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
                      <div className="flex items-center gap-2.5 min-w-0">
                        <McpSkillIcon name={`${m.name} ${m.url || m.command || ''}`} kind="mcp" size={18} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-ink font-mono">{m.name}</span>
                            <Badge tone="blue">{m.transport}</Badge>
                            <Badge tone={m.enabled ? 'green' : 'default'}>{m.enabled ? '已启用' : '已停用'}</Badge>
                          </div>
                          <div className="text-[11px] text-muted font-mono mt-1">
                            {m.transport === 'http' ? m.url : `${m.command} ${(m.args || []).join(' ')}`}
                          </div>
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

      {/* 4. Multi-Engine Switcher (Hermes / Octop / Direct) + Hermes Params */}
      {subTab === 'hermes' && (
        <div className="space-y-4">
        <Card
          title="执行引擎热切换（Hermes / Octop Harness / Direct）"
          subtitle="三引擎完全共享 ArgiAI 四层统一记忆中枢、知识库、文件沙箱与安全审批门，随时切换零数据丢失"
          right={
            <button type="button" onClick={loadHermes} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
              刷新状态
            </button>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(enginesInfo?.engines || [
                { id: 'hermes', name: 'Hermes Agent', tagline: '自主执行 / 沙箱终端 / 技能自进化', license: 'MIT', health: {} },
                { id: 'octop', name: 'Octop Harness', tagline: '状态图协作 / 可接腾讯 Octop Sidecar', license: 'MIT', health: {} },
                { id: 'direct', name: 'Direct 直连引擎', tagline: '多模态看图 / 租户隔离 / BYOK 透传', license: 'ArgiAI', health: {} },
              ]).map((eng: any) => {
                const isDef = (enginesInfo?.default_runner || 'hermes') === eng.id;
                const ok = eng.health?.ok !== false;
                return (
                  <div
                    key={eng.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      isDef ? 'border-brand bg-brand-soft/40' : 'border-line bg-panel/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-ink">{eng.name}</div>
                      <Badge tone={ok ? 'green' : 'amber'}>
                        {eng.id === 'octop' && eng.health?.mode === 'sidecar'
                          ? 'Sidecar 在线'
                          : eng.id === 'octop'
                            ? '内置状态图'
                            : ok
                              ? '在线'
                              : '离线'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted leading-relaxed">{eng.tagline}</p>
                    {eng.health?.detail && (
                      <div className="text-[10px] text-muted truncate" title={eng.health.detail}>
                        {eng.health.detail}
                      </div>
                    )}
                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[10px] font-mono text-muted">{eng.license}</span>
                      {canManage && (
                        <button
                          type="button"
                          disabled={isDef || savingEngine}
                          onClick={() => handleSaveEngineConfig(eng.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                            isDef
                              ? 'bg-brand text-white opacity-90 cursor-default'
                              : 'bg-surface border border-line text-ink hover:border-brand hover:text-brand'
                          }`}
                        >
                          {isDef ? '当前默认引擎' : '设为默认'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {me.is_super_admin && (
              <div className="p-3.5 rounded-xl bg-panel border border-line flex flex-wrap items-end gap-3">
                <label className="flex-1 min-w-[220px] space-y-1 text-xs">
                  <span className="text-muted font-medium">独立 Octop Harness Sidecar 地址（可选，留空则使用内置状态图模式）</span>
                  <input
                    value={octopEndpoint}
                    onChange={(e) => setOctopEndpoint(e.target.value)}
                    placeholder="例如：http://argiai-octop:8765"
                    className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink font-mono"
                  />
                </label>
                <label className="w-48 space-y-1 text-xs">
                  <span className="text-muted font-medium">Sidecar Bearer 令牌（可选）</span>
                  <input
                    type="password"
                    value={octopBearer}
                    onChange={(e) => setOctopBearer(e.target.value)}
                    placeholder="留空不鉴权"
                    className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink font-mono"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingEngine}
                  onClick={() => handleSaveEngineConfig()}
                  className="px-3.5 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {savingEngine ? '保存中…' : '保存 Octop 配置'}
                </button>
              </div>
            )}
          </div>
        </Card>

        <Card
          title="Hermes Agent 底层运行参数（31 项）"
          subtitle={`网关状态：${hermesStatus?.available ? '在线' : '未连通'} · ${hermesStatus?.endpoint || ''}`}
          right={
            <div className="flex items-center gap-2">
              <InfraIcon kind="hermes" size={20} withBadge />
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
        </div>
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
