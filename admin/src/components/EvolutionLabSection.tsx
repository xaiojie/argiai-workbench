import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  FlaskConical,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader } from './UiKit';
import { MarkdownContent } from './MarkdownContent';
import { SandboxLabWorkspace } from './SandboxLabWorkspace';

export const EvolutionLabSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}> = ({ me, scopeTenant, onToast, fullscreen = false, onToggleFullscreen }) => {
  const [labMode, setLabMode] = useState<'sandbox_dev' | 'prompt_evo' | 'benchmark'>(
    me.is_super_admin ? 'sandbox_dev' : 'prompt_evo',
  );
  const [benchPrompt, setBenchPrompt] = useState('请结合我已保存的偏好记忆，为跨境电商团队写一段 120 字以内的周报结论与 3 条待办建议。');
  const [benchRunners, setBenchRunners] = useState<Array<'hermes' | 'octop' | 'direct'>>(['hermes', 'octop', 'direct']);
  const [benchUseMem, setBenchUseMem] = useState(true);
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchHistory, setBenchHistory] = useState<any[]>([]);
  const [benchDefaultRunner, setBenchDefaultRunner] = useState('hermes');
  const [items, setItems] = useState<any[]>([]);
  const [guardrail, setGuardrail] = useState('');
  const [loading, setLoading] = useState(true);
  const [retroBusy, setRetroBusy] = useState(false);
  const [comparingId, setComparingId] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [targetType, setTargetType] = useState<'system_prompt' | 'skill' | 'policy_rule'>('system_prompt');
  const [targetName, setTargetName] = useState('tenant_prompt');
  const [title, setTitle] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [proposed, setProposed] = useState('');
  const [sandboxQ, setSandboxQ] = useState('请总结本周项目核心风险并给出 3 条可执行建议。');

  const canManage = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.settings');

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listEvolutionProposals({ tenant_id: scopeTenant !== '*' ? scopeTenant : undefined });
      setItems(res.items || []);
      setGuardrail(res.guardrail || '');
    } catch (err: any) {
      onToast(err?.message || '加载进化实验室提案失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (labMode === 'prompt_evo') {
      void load();
    } else if (labMode === 'benchmark' && me.is_super_admin) {
      adminApi.listLabBenchmarks().then((r) => {
        setBenchHistory(r.items || []);
        if (r.default_runner) setBenchDefaultRunner(r.default_runner);
      }).catch(() => {});
    }
  }, [scopeTenant, labMode]);

  const handleRunBenchmark = async () => {
    if (!benchPrompt.trim() || benchRunners.length === 0 || benchRunning) return;
    setBenchRunning(true);
    try {
      const targets = benchRunners.map((r) => ({
        runner: r,
        label: r === 'hermes' ? 'Hermes Agent' : r === 'octop' ? 'Octop Harness' : 'Direct 直连',
      }));
      const rec = await adminApi.runLabBenchmark({ prompt: benchPrompt.trim(), targets, use_memory: benchUseMem });
      setBenchHistory((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
      onToast(`已完成 ${targets.length} 引擎同题并行对照评测`);
    } catch (err: any) {
      onToast(err?.message || '并行评测失败', false);
    } finally {
      setBenchRunning(false);
    }
  };

  const runRetrospective = async () => {
    setRetroBusy(true);
    try {
      const res = await adminApi.runEvolutionRetrospective();
      onToast(`AI 复盘了近 ${res.analyzed_runs} 条执行记录，已生成新优化提案`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '自动复盘失败', false);
    } finally {
      setRetroBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createEvolutionProposal({
        target_type: targetType,
        target_name: targetName,
        title,
        diagnosis,
        proposed_content: proposed,
        sandbox_prompt: sandboxQ,
      });
      setCreateOpen(false);
      setTitle('');
      setDiagnosis('');
      setProposed('');
      onToast('进化优化提案已创建，建议先运行「沙箱 A/B 对比」');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建失败', false);
    }
  };

  // 沙箱研发模式直接独占全高画布，不再在上方重复堆叠大标题和横幅
  if (labMode === 'sandbox_dev' && me.is_super_admin) {
    return (
      <div className={fullscreen ? 'h-full' : 'h-[calc(100vh-104px)] min-h-[580px]'}>
        <SandboxLabWorkspace
          me={me}
          onToast={onToast}
          fullscreen={fullscreen}
          onToggleFullscreen={onToggleFullscreen}
          onSwitchPromptEvo={() => setLabMode('prompt_evo')}
          onSwitchBenchmark={() => setLabMode('benchmark')}
        />
      </div>
    );
  }

  // 引擎与模型同题对照评测台（L02/L03 可插拔评测）
  if (labMode === 'benchmark' && me.is_super_admin) {
    return (
      <div className="space-y-5">
        <SectionHeader
          title="引擎与模型同题对照评测台（L02 / L03）"
          subtitle="同题、同记忆库、同文件条件下并行实跑 Hermes Agent / Octop Harness / Direct，用真实耗时、Token 与输出质量决定主引擎"
          actions={
            <>
              <button
                type="button"
                onClick={() => setLabMode('sandbox_dev')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" /> 沙箱研发
              </button>
              <button
                type="button"
                onClick={() => setLabMode('prompt_evo')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
              >
                提示词进化
              </button>
            </>
          }
        />

        <Card title="发起多引擎并行实测" subtitle={`当前平台默认引擎：${benchDefaultRunner.toUpperCase()} · 全部引擎共享同一套 ArgiAI 统一记忆中枢`}>
          <div className="space-y-3">
            <textarea
              rows={3}
              value={benchPrompt}
              onChange={(e) => setBenchPrompt(e.target.value)}
              placeholder="输入同一道真实业务测试题，同时发给多个引擎对比回复质量、耗时与消耗..."
              className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(['hermes', 'octop', 'direct'] as const).map((r) => {
                  const checked = benchRunners.includes(r);
                  const lbl = r === 'hermes' ? 'Hermes Agent' : r === 'octop' ? 'Octop Harness' : 'Direct 直连';
                  return (
                    <label key={r} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer ${checked ? 'bg-brand-soft border-brand/40 text-brand font-semibold' : 'bg-panel border-line text-muted'}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBenchRunners((prev) =>
                            prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r],
                          )
                        }
                      />
                      <span>{lbl}</span>
                    </label>
                  );
                })}
                <label className="inline-flex items-center gap-1.5 text-muted ml-2 cursor-pointer">
                  <input type="checkbox" checked={benchUseMem} onChange={(e) => setBenchUseMem(e.target.checked)} />
                  <span>挂载统一记忆库</span>
                </label>
              </div>
              <button
                type="button"
                disabled={benchRunning || !benchPrompt.trim() || benchRunners.length === 0}
                onClick={handleRunBenchmark}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5" />
                {benchRunning ? '并行实跑中…' : `并行实跑对照 (${benchRunners.length})`}
              </button>
            </div>
          </div>
        </Card>

        {benchHistory.length === 0 ? (
          <Card>
            <EmptyState text="暂无对照评测记录，点击上方「并行实跑对照」即可实时对比 Hermes 与 Octop 的回复质量与耗时" />
          </Card>
        ) : (
          benchHistory.map((bm) => (
            <Card key={bm.id} title={`测试题：${bm.prompt}`} subtitle={`${bm.id} · ${formatTime(bm.created_at)} · 命中统一记忆 ${bm.memory_hits || 0} 条`}>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {(bm.results || []).map((r: any, idx: number) => (
                  <div key={`${bm.id}-${idx}`} className="p-3.5 rounded-xl border border-line bg-panel/60 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">{r.label}</span>
                      <Badge tone={r.status === 'succeeded' ? 'green' : 'amber'}>{r.status}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted font-mono">
                      <span>耗时 {(r.latency_ms / 1000).toFixed(2)}s</span>
                      <span>Tokens {r.total_tokens || 0}</span>
                      <span>记忆 {r.memory_hits || 0}</span>
                    </div>
                    <div className="flex-1 p-2.5 rounded-lg bg-surface border border-line text-xs text-ink whitespace-pre-wrap max-h-64 overflow-y-auto leading-relaxed">
                      {r.reply || r.error || '（无输出）'}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-muted font-mono truncate">{r.model}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.saveEnginesConfig({ default_runner: r.requested_runner || r.runner });
                          setBenchDefaultRunner(r.requested_runner || r.runner);
                          onToast(`已将默认引擎切换为 ${r.label}`);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-line bg-surface text-[11px] font-medium text-brand hover:border-brand cursor-pointer"
                      >
                        设为默认引擎
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="提示词 / 技能轻量进化"
        subtitle="不修改源码，针对租户系统提示词、Skill 与策略做沙箱 A/B 对比评分，支持一键发布与一键回滚"
        actions={
          <>
            {me.is_super_admin && (
              <button
                type="button"
                onClick={() => setLabMode('sandbox_dev')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" /> 返回沙箱研发工作台
              </button>
            )}
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-blue-500 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 新建提案
                </button>
                <button
                  type="button"
                  disabled={retroBusy}
                  onClick={runRetrospective}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  {retroBusy ? '复盘中...' : '一键 AI 复盘'}
                </button>
              </>
            )}
          </>
        }
      />

      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          {guardrail || '本轨道仅优化系统提示词、Skill 技能与策略规则，支持沙箱 A/B 对比与一键回滚，不修改源码。'}
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState text="暂无提示词优化提案，点击右上角「一键 AI 复盘」自动分析近期运行记录" />
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((p) => (
            <Card
              key={p.id}
              title={p.title}
              subtitle={`${p.id} · ${p.target_type} (${p.target_name}) · ${formatTime(p.created_at)}`}
              right={
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone={p.status === 'published' ? 'green' : p.status === 'tested' ? 'blue' : p.status === 'rolled_back' ? 'amber' : 'default'}>
                    {p.status === 'published' ? '已发布' : p.status === 'tested' ? '已对比' : p.status === 'rolled_back' ? '已回滚' : '草稿'}
                  </Badge>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        disabled={comparingId === p.id}
                        onClick={async () => {
                          setComparingId(p.id);
                          try {
                            await adminApi.sandboxCompareProposal(p.id);
                            onToast('沙箱 A/B 对比已完成');
                            await load();
                          } catch (err: any) {
                            onToast(err?.message || '对比失败', false);
                          } finally {
                            setComparingId('');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-panel border border-line text-ink hover:border-blue-500 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" />
                        {comparingId === p.id ? '运行中...' : 'A/B 对比'}
                      </button>

                      {p.status !== 'published' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确认发布「${p.title}」？系统会自动保存快照以便回滚。`)) return;
                            await adminApi.publishEvolutionProposal(p.id);
                            onToast('已发布并备份快照');
                            await load();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> 发布
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确认回滚「${p.title}」至发布前快照？`)) return;
                            await adminApi.rollbackEvolutionProposal(p.id);
                            onToast('已回滚至发布前快照');
                            await load();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> 回滚
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.deleteEvolutionProposal(p.id);
                          await load();
                        }}
                        className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              }
            >
              <div className="space-y-4">
                {p.diagnosis && (
                  <div className="p-3 rounded-xl bg-panel border border-line text-xs text-ink space-y-1">
                    <div className="font-semibold text-blue-700 dark:text-blue-400">复盘诊断</div>
                    <MarkdownContent content={String(p.diagnosis)} />
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-panel border border-line space-y-1.5">
                    <div className="text-[11px] font-semibold text-muted">基线内容（当前生效）</div>
                    <pre className="text-[11px] font-mono whitespace-pre-wrap text-ink max-h-40 overflow-y-auto">{p.current_content || '（空）'}</pre>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-500/25 space-y-1.5">
                    <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">候选优化内容</div>
                    <pre className="text-[11px] font-mono whitespace-pre-wrap text-ink max-h-40 overflow-y-auto">{p.proposed_content}</pre>
                  </div>
                </div>

                {(p.baseline_output || p.candidate_output) && (
                  <div className="pt-3 border-t border-line space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-ink">沙箱 A/B 对比结果（{p.sandbox_prompt}）</span>
                      <div className="flex items-center gap-2">
                        <Badge tone="default">基线：{p.score_baseline}</Badge>
                        <Badge tone={p.score_candidate >= p.score_baseline ? 'green' : 'amber'}>候选：{p.score_candidate}</Badge>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-surface border border-line text-xs text-muted max-h-64 overflow-y-auto">
                        <MarkdownContent content={String(p.baseline_output || '')} />
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/25 text-xs text-ink max-h-64 overflow-y-auto">
                        <MarkdownContent content={String(p.candidate_output || '')} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} title="新建进化优化提案" onClose={() => setCreateOpen(false)} wide>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">优化目标</label>
              <select value={targetType} onChange={(e) => setTargetType(e.target.value as any)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="system_prompt">租户系统提示词 (system_prompt)</option>
                <option value="skill">Skill 技能文档 (skill)</option>
                <option value="policy_rule">安全策略规则 JSON (policy_rule)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">目标标识名</label>
              <input value={targetName} onChange={(e) => setTargetName(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">提案标题 *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">复盘诊断</label>
            <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">候选优化内容 *</label>
            <textarea required rows={5} value={proposed} onChange={(e) => setProposed(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">沙箱 A/B 测试题</label>
            <input value={sandboxQ} onChange={(e) => setSandboxQ(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 cursor-pointer">创建提案</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
