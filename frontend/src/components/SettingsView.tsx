import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Cpu,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Sliders,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { ModelIcon } from './ModelIcon';
import { HermesIcon, McpSkillIcon } from './EcosystemIcons';
import { MyModelsView } from './MyModelsView';
import type { HermesParamItem, HermesStatus, McpServerItem, ModelConfig, ModelPreset, SkillItem } from '../types/api';

interface SettingsViewProps {
  canManageCapabilities?: boolean;
  onConfigChanged: () => void;
}

type SettingsTab = 'my_models' | 'skills' | 'mcp' | 'models' | 'hermes';

// 识别仅适用于 macOS 桌面或底层 CLI 开发的 Hermes 内置技能，默认不对普通业务用户暴露（Decision 3A）
const DEV_LOCAL_SKILL_PATTERNS = [
  'apple', 'imessage', 'findmy', 'macos', 'xcode', 'homebrew', 'raycast', '1password',
  'tmux', 'ssh', 'docker', 'kubectl', 'k8s', 'terraform', 'sonos', 'spotify', 'things',
  'bear', 'obsidian', 'reminders', 'calendar-cli', 'bird', 'clawhub', 'coding-agent',
  'github', 'git-', 'pty', 'vim', 'neovim', 'shell', 'terminal', 'cron-cli', 'mcporter',
  'sag', 'sherpa', 'whisper-cli', 'summarize-cli', 'gog', 'himalaya', 'wacli', 'blucli',
];

function isDevOrLocalOnlySkill(s: SkillItem): boolean {
  if (s.source === '已导入') return false;
  const hay = `${s.name} ${s.display_name} ${s.description || ''}`.toLowerCase();
  return DEV_LOCAL_SKILL_PATTERNS.some((p) => hay.includes(p));
}

export const SettingsView: React.FC<SettingsViewProps> = ({ canManageCapabilities = false, onConfigChanged }) => {
  // 默认首屏展示全员可用的「我的模型与 API（BYOK 与多模型策略）」，业务技能与工具连接次之；底层全局通道与 Hermes YAML 仅向管理员按需展开
  const [tab, setTab] = useState<SettingsTab>('my_models');
  const [showAdmin, setShowAdmin] = useState(false);
  const [showAllBuiltinSkills, setShowAllBuiltinSkills] = useState(false);
  const [skillQuery, setSkillQuery] = useState('');
  const [showImportSkill, setShowImportSkill] = useState(false);
  const [notice, setNotice] = useState('');

  // Models state
  const [presets, setPresets] = useState<ModelPreset[]>([]);
  const [modelCfg, setModelCfg] = useState<ModelConfig | null>(null);
  const [providerId, setProviderId] = useState('deepseek');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelName, setModelName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [defaultRunner, setDefaultRunner] = useState<'hermes' | 'direct'>('hermes');
  const [syncHermes, setSyncHermes] = useState(true);
  const [probeResult, setProbeResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [probing, setProbing] = useState(false);

  // Skills state
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [skillUrl, setSkillUrl] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillContent, setSkillContent] = useState('');
  const [skillDetail, setSkillDetail] = useState<{ name: string; content: string } | null>(null);

  // MCP state
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'http' | 'stdio'>('http');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCmd, setMcpCmd] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpTestRes, setMcpTestRes] = useState<Record<string, { ok: boolean; detail: string }>>({});

  // Hermes state
  const [hermesStatus, setHermesStatus] = useState<HermesStatus | null>(null);
  const [hermesParams, setHermesParams] = useState<HermesParamItem[]>([]);
  const [dirtyParams, setDirtyParams] = useState<Record<string, any>>({});
  const [hermesLogs, setHermesLogs] = useState('');
  const [showLogs, setShowLogs] = useState(false);

  const loadModels = async () => {
    const res = await api.getModelConfig();
    setPresets(res.presets);
    setModelCfg(res.config);
    setProviderId(res.config.provider_id);
    setBaseUrl(res.config.base_url);
    setModelName(res.config.model);
    setApiKey('');
    setDefaultRunner(res.config.default_runner);
  };

  const loadSkills = async () => {
    const res = await api.listSkills();
    setSkills(res.items);
  };

  const loadMcp = async () => {
    const res = await api.listMcpServers();
    setMcpServers(res.items);
  };

  const loadHermes = async () => {
    const [st, pm] = await Promise.all([api.getHermesStatus(), api.getHermesParams()]);
    setHermesStatus(st);
    setHermesParams(pm.items);
    setDirtyParams({});
  };

  useEffect(() => {
    if (tab === 'models') loadModels().catch(() => {});
    if (tab === 'skills') loadSkills().catch(() => {});
    if (tab === 'mcp') loadMcp().catch(() => {});
    if (tab === 'hermes') loadHermes().catch(() => {});
  }, [tab]);

  const applyPreset = (p: ModelPreset) => {
    setProviderId(p.id);
    setBaseUrl(p.base_url);
    setModelName(p.models.default || '');
    setProbeResult(null);
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.saveModelConfig({
        provider_id: providerId,
        base_url: baseUrl,
        model: modelName,
        api_key: apiKey || undefined,
        default_runner: defaultRunner,
        sync_hermes: syncHermes,
      });
      setModelCfg(res.config);
      setApiKey('');
      onConfigChanged();
      const syncHint = res.hermes_sync?.synced ? '，并已同步写入 Hermes 配置' : '';
      setNotice(`模型与通道配置已保存${syncHint}`);
    } catch (err: any) {
      setNotice(err?.message || '保存失败');
    }
  };

  const handleProbeModel = async () => {
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await api.probeModel({
        base_url: baseUrl,
        model: modelName,
        api_key: apiKey || undefined,
      });
      setProbeResult({
        ok: res.ok,
        detail: res.ok ? `连通成功 · 模型 ${res.model} · 延迟 ${res.ms}ms · 返回 "${res.reply}"` : `连通失败：${res.error}`,
      });
    } catch (err: any) {
      setProbeResult({ ok: false, detail: err?.message || '探测异常' });
    } finally {
      setProbing(false);
    }
  };

  const handleImportSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.importSkill({
        name: skillName.trim() || undefined,
        url: skillUrl.trim() || undefined,
        content: skillContent.trim() || undefined,
      });
      setSkillUrl('');
      setSkillName('');
      setSkillContent('');
      await loadSkills();
      setNotice(`Skill「${res.name}」已导入并启用${res.hermes_synced ? '，已同步落盘到 Hermes 技能目录' : ''}`);
    } catch (err: any) {
      setNotice(err?.message || '导入 Skill 失败');
    }
  };

  const handleAddMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    try {
      const res = await api.upsertMcpServer({
        name: mcpName.trim(),
        transport: mcpTransport,
        url: mcpTransport === 'http' ? mcpUrl.trim() : '',
        command: mcpTransport === 'stdio' ? mcpCmd.trim() : '',
        args: mcpTransport === 'stdio' ? mcpArgs.split(/\s+/).filter(Boolean) : [],
        enabled: true,
      });
      setMcpName('');
      setMcpUrl('');
      setMcpCmd('');
      setMcpArgs('');
      await loadMcp();
      setNotice(`MCP 服务已保存${res.hermes_sync?.synced ? '，已自动同步写入 Hermes config.yaml' : ''}`);
    } catch (err: any) {
      setNotice(err?.message || '保存 MCP 服务失败');
    }
  };

  const handleSaveHermesParams = async () => {
    const keys = Object.keys(dirtyParams);
    if (!keys.length) return;
    try {
      const res = await api.patchHermesParams(dirtyParams);
      setHermesParams(res.items);
      setDirtyParams({});
      setNotice(`已实时写回 ${res.written.length} 项 Hermes 运行参数`);
    } catch (err: any) {
      setNotice(err?.message || '写回 Hermes 参数失败');
    }
  };

  const paramGroups = Array.from(new Set(hermesParams.map((p) => p.group)));
  const visibleBaseSkills = canManageCapabilities && showAllBuiltinSkills
    ? skills
    : skills.filter((s) => !isDevOrLocalOnlySkill(s));
  const hiddenDevCount = skills.length - skills.filter((s) => !isDevOrLocalOnlySkill(s)).length;
  const filteredSkills = visibleBaseSkills.filter((s) => {
    const q = skillQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.display_name.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      (s.description || '').toLowerCase().includes(q)
    );
  });

  const visibleTabs = [
    { id: 'my_models', label: '我的模型与 API', icon: KeyRound },
    { id: 'skills', label: '业务技能', icon: BookOpen },
    { id: 'mcp', label: '工具连接', icon: Plug },
    ...(canManageCapabilities && showAdmin
      ? [
          { id: 'models', label: '全局模型通道', icon: Cpu },
          { id: 'hermes', label: '运行参数', icon: Sliders },
        ]
      : []),
  ];

  const toggleAdmin = () => {
    const next = !showAdmin;
    setShowAdmin(next);
    if (!next && (tab === 'models' || tab === 'hermes')) {
      setTab('my_models');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-3 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-3 shrink-0">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <h2 className="text-sm font-semibold text-ink">能力与扩展</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs">
            {visibleTabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as SettingsTab)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full transition cursor-pointer ${
                    tab === item.id ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {canManageCapabilities && (
          <button
            type="button"
            onClick={toggleAdmin}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition shrink-0 cursor-pointer ${
              showAdmin
                ? 'border-brand/30 bg-brand-soft text-brand font-medium'
                : 'border-line text-muted hover:text-ink hover:border-brand/30'
            }`}
            title="展开或收起底层模型通道与引擎参数（管理员使用）"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{showAdmin ? '收起高级配置' : '高级配置'}</span>
          </button>
        )}
      </header>

      {notice && (
        <div className="px-6 py-2 bg-subtle border-b border-line flex items-center justify-between text-xs text-ink">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-5xl mx-auto">
          {/* 0. Personal BYOK & Multi-Model Strategy (all members) */}
          {tab === 'my_models' && <MyModelsView onConfigChanged={onConfigChanged} />}
          {/* 1. Models & Relay */}
          {tab === 'models' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-2.5">常用通道与 OpenAI 兼容中转站预设</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => applyPreset(p)}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                        providerId === p.id ? 'border-brand bg-brand-soft/60 shadow-2xs' : 'border-line bg-surface hover:bg-panel/60'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <ModelIcon icon={p.id} size={18} />
                        <div className="text-xs font-semibold text-ink truncate">{p.name}</div>
                      </div>
                      <div className="text-[11px] text-muted mt-1.5 line-clamp-2">{p.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSaveModel} className="bg-panel border border-line rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">接口地址（OpenAI 兼容 Base URL）</label>
                    <input
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      placeholder="https://api.deepseek.com/v1"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">默认模型名</label>
                    <input
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      placeholder="deepseek-chat"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      API Key（{modelCfg?.has_key ? `已配置: ${modelCfg.api_key_masked || '环境变量'}` : '未配置'}）
                    </label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      placeholder="留空则保持当前密钥不变"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">默认执行引擎</label>
                    <select
                      value={defaultRunner}
                      onChange={(e) => setDefaultRunner(e.target.value as 'hermes' | 'direct')}
                      className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    >
                      <option value="hermes">Hermes Agent 内核（推荐主力）</option>
                      <option value="direct">直连模型多步代理（无容器备选）</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncHermes}
                    onChange={(e) => setSyncHermes(e.target.checked)}
                    className="rounded"
                  />
                  <span>保存时自动将模型地址、模型名与密钥同步写入本机 Hermes 配置（如已初始化）</span>
                </label>

                {probeResult && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                      probeResult.ok
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {probeResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                    <span>{probeResult.detail}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleProbeModel}
                    disabled={probing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface text-xs text-ink hover:bg-subtle disabled:opacity-50 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {probing ? '正在真实探测...' : '测试连通性'}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    保存配置
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 2. Skills */}
          {tab === 'skills' && (
            <div className="space-y-5">
              {/* 面向业务用户的核心内建能力卡片总览（Decision 3A） */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { title: '文档解析与编写', desc: '读写 Markdown / CSV / 方案计划并沉淀到工作区', badge: '已就绪' },
                  { title: '三层知识库召回', desc: '整站社区 + 团队空间 + 个人私有库智能检索', badge: '已就绪' },
                  { title: '沙箱数据分析', desc: '隔离沙箱内处理表格、验证脚本与生成报告', badge: '已就绪' },
                  { title: '多渠道与任务流', desc: '一键转异步任务、对接邮箱与外部 IM 推送', badge: '已就绪' },
                ].map((cap) => (
                  <div key={cap.title} className="p-3.5 rounded-2xl bg-panel border border-line space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-ink">{cap.title}</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium shrink-0">
                        {cap.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted leading-snug">{cap.desc}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    placeholder={`搜索 ${visibleBaseSkills.length} 项可用扩展技能...`}
                    className="w-full pl-8 pr-3 py-2 text-xs bg-panel border border-line rounded-full text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="flex items-center gap-2">
                  {canManageCapabilities && hiddenDevCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllBuiltinSkills((v) => !v)}
                      className="px-3 py-2 rounded-full border border-line text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      {showAllBuiltinSkills ? '隐藏底层开发技能' : `显示全部内置 (${skills.length})`}
                    </button>
                  )}
                  {canManageCapabilities && (
                    <button
                      type="button"
                      onClick={() => setShowImportSkill((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showImportSkill ? '收起导入面板' : '导入新技能'}</span>
                    </button>
                  )}
                </div>
              </div>

              {showImportSkill && (
                <form onSubmit={handleImportSkill} className="bg-panel border border-line rounded-2xl p-5 space-y-3">
                  <div className="text-xs font-semibold text-ink">导入标准技能文档（支持链接、GitHub 仓库或直接粘贴内容）</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      value={skillUrl}
                      onChange={(e) => setSkillUrl(e.target.value)}
                      placeholder="https://.../SKILL.md 或 owner/repo（选填）"
                      className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    />
                    <input
                      value={skillName}
                      onChange={(e) => setSkillName(e.target.value)}
                      placeholder="自定义技能名称（如 weekly-report，选填）"
                      className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    />
                  </div>
                  <textarea
                    rows={4}
                    value={skillContent}
                    onChange={(e) => setSkillContent(e.target.value)}
                    placeholder="或者直接粘贴 SKILL.md 文档内容..."
                    className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      导入并立即启用
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredSkills.length === 0 ? (
                  <div className="md:col-span-2 py-10 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                    未找到匹配的技能，可点击右上角「导入新技能」添加。
                  </div>
                ) : (
                  filteredSkills.map((s) => (
                    <div key={s.id} className="p-4 rounded-2xl bg-panel/60 border border-line flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <McpSkillIcon name={`${s.name} ${s.display_name}`} kind="skill" size={16} className="mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-ink truncate">{s.display_name}</span>
                            <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[10px] text-muted shrink-0">{s.source}</span>
                          </div>
                          <p className="text-xs text-muted mt-1 line-clamp-2">{s.description || '已启用的智能技能'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={async () => {
                            const d = await api.getSkillDetail(s.name);
                            setSkillDetail({ name: d.name, content: d.content });
                          }}
                          className="px-2.5 py-1 rounded-lg border border-line text-xs text-ink hover:bg-surface cursor-pointer"
                        >
                          详情
                        </button>
                        <button
                          onClick={async () => {
                            await api.toggleSkill(s.name, !s.enabled);
                            loadSkills();
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                            s.enabled ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-subtle text-muted'
                          }`}
                        >
                          {s.enabled ? '已启用' : '已停用'}
                        </button>
                        {s.source === '已导入' && (
                          <button
                            onClick={async () => {
                              await api.deleteSkill(s.name);
                              loadSkills();
                            }}
                            className="p-1.5 text-muted hover:text-red-500 cursor-pointer"
                            title="卸载"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {skillDetail && (
                <div className="border border-line rounded-2xl overflow-hidden bg-panel">
                  <div className="px-4 py-2 border-b border-line flex items-center justify-between bg-surface">
                    <span className="text-xs font-mono font-medium text-ink">{skillDetail.name} / SKILL.md</span>
                    <button onClick={() => setSkillDetail(null)} className="text-muted hover:text-ink cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-ink whitespace-pre-wrap max-h-72 overflow-auto">
                    {skillDetail.content}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* 3. MCP Servers */}
          {tab === 'mcp' && (
            <div className="space-y-6">
              <form onSubmit={handleAddMcp} className="bg-panel border border-line rounded-2xl p-5 space-y-3">
                <div className="text-xs font-semibold text-ink">新增标准 MCP 服务（支持 Streamable HTTP 与本地 stdio）</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    value={mcpName}
                    onChange={(e) => setMcpName(e.target.value)}
                    placeholder="服务名称（如 odoo-mcp）"
                    className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                    required
                  />
                  <select
                    value={mcpTransport}
                    onChange={(e) => setMcpTransport(e.target.value as 'http' | 'stdio')}
                    className="px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  >
                    <option value="http">Streamable HTTP</option>
                    <option value="stdio">本地 stdio 进程</option>
                  </select>
                  {mcpTransport === 'http' ? (
                    <input
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8080/mcp"
                      className="px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      required
                    />
                  ) : (
                    <input
                      value={mcpCmd}
                      onChange={(e) => setMcpCmd(e.target.value)}
                      placeholder="启动命令（如 npx / python3）"
                      className="px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                      required
                    />
                  )}
                </div>
                {mcpTransport === 'stdio' && (
                  <input
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    placeholder="命令参数（空格分隔，如 -y @modelcontextprotocol/server-filesystem /workspace）"
                    className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  />
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-accent text-surface text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    保存 MCP 服务
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {mcpServers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                    暂未配置外部 MCP 服务，添加后装好即全局自动可用
                  </div>
                ) : (
                  mcpServers.map((s) => {
                    const test = mcpTestRes[s.name];
                    return (
                      <div key={s.name} className="p-4 rounded-2xl bg-panel/60 border border-line space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <McpSkillIcon name={`${s.name} ${s.url || s.command || ''}`} kind="mcp" size={18} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-ink">{s.name}</span>
                                <span className="px-2 py-0.5 rounded-md bg-surface border border-line text-[10px] font-mono text-muted">
                                  {s.transport}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-muted truncate mt-0.5">
                                {s.transport === 'http' ? s.url : `${s.command} ${(s.args || []).join(' ')}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={async () => {
                                const r = await api.testMcpServer(s.name);
                                setMcpTestRes((prev) => ({ ...prev, [s.name]: { ok: r.ok, detail: r.detail } }));
                              }}
                              className="px-2.5 py-1 rounded-lg border border-line text-xs text-ink hover:bg-surface cursor-pointer"
                            >
                              测试连接
                            </button>
                            <button
                              onClick={async () => {
                                await api.toggleMcpServer(s.name, !s.enabled);
                                loadMcp();
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                s.enabled ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-subtle text-muted'
                              }`}
                            >
                              {s.enabled ? '已启用' : '已停用'}
                            </button>
                            <button
                              onClick={async () => {
                                await api.deleteMcpServer(s.name);
                                loadMcp();
                              }}
                              className="p-1.5 text-muted hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {test && (
                          <div className={`text-xs ${test.ok ? 'text-emerald-600' : 'text-red-500'}`}>{test.detail}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 4. Hermes Runtime Params */}
          {tab === 'hermes' && (
            <div className="space-y-5">
              {/* Status Card */}
              <div className="bg-panel border border-line rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <HermesIcon size={32} />
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${hermesStatus?.gateway_ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      <span className="text-sm font-semibold text-ink">
                        Hermes Agent 引擎（{hermesStatus?.gateway_ok ? '在线' : '未运行'}）
                      </span>
                      {hermesStatus?.version && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-line text-muted">
                          {/^\d/.test(hermesStatus.version) ? `v${hermesStatus.version}` : '运行中'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted font-mono">
                      {hermesStatus?.endpoint} · {hermesStatus?.detail}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={loadHermes}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs text-ink cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    刷新状态
                  </button>
                  <button
                    onClick={async () => {
                      const next = !showLogs;
                      setShowLogs(next);
                      if (next) {
                        const r = await api.getHermesLogs(80);
                        setHermesLogs(r.text);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs text-ink cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    容器日志
                  </button>
                  <button
                    onClick={handleSaveHermesParams}
                    disabled={Object.keys(dirtyParams).length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    写回 Hermes（{Object.keys(dirtyParams).length}）
                  </button>
                </div>
              </div>

              {showLogs && (
                <pre className="p-4 rounded-2xl bg-black text-emerald-300 text-[11px] font-mono max-h-60 overflow-auto whitespace-pre-wrap">
                  {hermesLogs || '暂无日志'}
                </pre>
              )}

              {/* Grouped 31 Params */}
              {paramGroups.map((grp) => (
                <div key={grp} className="bg-panel/60 border border-line rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-ink">{grp}</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {hermesParams
                      .filter((p) => p.group === grp)
                      .map((p) => {
                        const val = p.key in dirtyParams ? dirtyParams[p.key] : p.value;
                        const updateVal = (v: any) => setDirtyParams((prev) => ({ ...prev, [p.key]: v }));
                        return (
                          <div key={p.key} className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-ink">{p.label}</div>
                              <div className="text-[10px] font-mono text-muted flex items-center gap-1.5">
                                <span>{p.hermes_key}</span>
                                <span className={p.source === 'hermes' ? 'text-emerald-600' : 'text-muted'}>
                                  [{p.source === 'hermes' ? '实值' : '默认'}]
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0">
                              {p.type === 'bool' ? (
                                <input
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) => updateVal(e.target.checked)}
                                  className="w-4 h-4 cursor-pointer"
                                />
                              ) : p.type === 'select' ? (
                                <select
                                  value={String(val)}
                                  onChange={(e) => updateVal(e.target.value)}
                                  className="px-2 py-1 text-xs bg-panel border border-line rounded-lg text-ink"
                                >
                                  {p.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : p.type === 'number' ? (
                                <input
                                  type="number"
                                  step="any"
                                  value={Number(val)}
                                  onChange={(e) => updateVal(Number(e.target.value))}
                                  className="w-24 px-2 py-1 text-xs font-mono bg-panel border border-line rounded-lg text-ink text-right"
                                />
                              ) : (
                                <input
                                  type="text"
                                  value={String(val ?? '')}
                                  onChange={(e) => updateVal(e.target.value)}
                                  className="w-40 px-2 py-1 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
