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
  Sliders,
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
  const [labMode, setLabMode] = useState<'sandbox_dev' | 'prompt_evo'>(
    me.is_super_admin ? 'sandbox_dev' : 'prompt_evo',
  );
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
    }
  }, [scopeTenant, labMode]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-brand" />
            进化实验室（独立沙箱研发 + 提示词/技能进化）
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {labMode === 'sandbox_dev'
              ? '物理隔离代码沙箱 · 固化架构规范与记忆 · 支持外接大模型 · 自动红线体检并导出 .patch 补丁供人工审阅'
              : '轻量配置进化闭环：执行复盘 → 生成提示词/技能/策略优化建议 → 沙箱 A/B 对比评分 → 人工一键发布 / 回滚'}
          </p>
        </div>

        {/* Dual Track Switcher */}
        <div className="inline-flex items-center p-1 rounded-xl border border-line bg-panel">
          {me.is_super_admin && (
            <button
              type="button"
              onClick={() => setLabMode('sandbox_dev')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                labMode === 'sandbox_dev'
                  ? 'bg-surface text-brand shadow-xs border border-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> 沙箱研发实验室（代码演进）
            </button>
          )}
          <button
            type="button"
            onClick={() => setLabMode('prompt_evo')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              labMode === 'prompt_evo'
                ? 'bg-surface text-brand shadow-xs border border-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> 提示词 / 技能轻量进化
          </button>
        </div>
      </div>

      {labMode === 'sandbox_dev' ? (
        <SandboxLabWorkspace
          me={me}
          onToast={onToast}
          fullscreen={fullscreen}
          onToggleFullscreen={onToggleFullscreen}
        />
      ) : (
        <div className="space-y-5">
          <SectionHeader
            title="轨道一 · 提示词 / 技能 / 策略轻量进化"
            subtitle="不修改源码，针对租户系统提示词、Skill 与策略做沙箱 A/B 对比评分，支持一键发布与一键回滚"
            actions={
              <>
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:border-brand cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> 手动新建提案
                    </button>
                    <button
                      type="button"
                      disabled={retroBusy}
                      onClick={runRetrospective}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      {retroBusy ? 'AI 复盘分析中...' : '一键 AI 复盘生成建议'}
                    </button>
                  </>
                )}
              </>
            }
          />

          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <b>安全护栏强约束：</b>
              {guardrail || '本轨道仅允许针对系统提示词（system_prompt）、Skill 技能文档（skill）与安全策略（policy_rule）进行沙箱 A/B 对比与人工一键发布/回滚，严禁无审核修改源码。'}
            </div>
          </div>

          {items.length === 0 ? (
            <Card>
              <EmptyState text="暂无进化优化提案，点击右上角「一键 AI 复盘生成建议」即可自动分析近期运行记录并启动沙箱 A/B 对比" />
            </Card>
          ) : (
            <div className="space-y-4">
              {items.map((p) => (
                <Card
                  key={p.id}
                  title={p.title}
                  subtitle={`${p.id} · 目标：${p.target_type} (${p.target_name}) · 创建于 ${formatTime(p.created_at)}`}
                  right={
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge tone={p.status === 'published' ? 'green' : p.status === 'tested' ? 'blue' : p.status === 'rolled_back' ? 'amber' : 'default'}>
                        {p.status === 'published' ? '已发布生效' : p.status === 'tested' ? '已完成沙箱对比' : p.status === 'rolled_back' ? '已回滚' : '草稿待测'}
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
                                onToast('沙箱 A/B 对比已完成，请查看左右输出与评分');
                                await load();
                              } catch (err: any) {
                                onToast(err?.message || '沙箱对比失败', false);
                              } finally {
                                setComparingId('');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-panel border border-line text-ink hover:border-brand cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3 h-3" />
                            {comparingId === p.id ? '对比运行中...' : '沙箱 A/B 对比'}
                          </button>

                          {p.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`确认人工发布提案「${p.title}」？系统会自动保存当前快照以便随时回滚。`)) return;
                                await adminApi.publishEvolutionProposal(p.id);
                                onToast(`已人工发布「${p.title}」并备份快照`);
                                await load();
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> 人工一键发布
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`确认将「${p.title}」一键回滚至发布前快照？`)) return;
                                await adminApi.rollbackEvolutionProposal(p.id);
                                onToast('已回滚至发布前快照');
                                await load();
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 text-white cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> 一键回滚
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
                        <div className="font-semibold text-brand">复盘诊断</div>
                        <MarkdownContent content={String(p.diagnosis)} />
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-panel border border-line space-y-1.5">
                        <div className="text-[11px] font-semibold text-muted">基线内容（当前生效）</div>
                        <pre className="text-[11px] font-mono whitespace-pre-wrap text-ink max-h-40 overflow-y-auto">{p.current_content || '（空）'}</pre>
                      </div>
                      <div className="p-3 rounded-xl bg-brand-soft/40 border border-brand/25 space-y-1.5">
                        <div className="text-[11px] font-semibold text-brand">候选优化内容（待发布）</div>
                        <pre className="text-[11px] font-mono whitespace-pre-wrap text-ink max-h-40 overflow-y-auto">{p.proposed_content}</pre>
                      </div>
                    </div>

                    {(p.baseline_output || p.candidate_output) && (
                      <div className="pt-3 border-t border-line space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-ink inline-flex items-center gap-1.5">
                            <FlaskConical className="w-3.5 h-3.5 text-brand" />
                            沙箱 A/B 对比结果（测试题：{p.sandbox_prompt}）
                          </span>
                          <div className="flex items-center gap-2">
                            <Badge tone="default">基线评分：{p.score_baseline}</Badge>
                            <Badge tone={p.score_candidate >= p.score_baseline ? 'green' : 'amber'}>候选评分：{p.score_candidate}</Badge>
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

          <Modal open={createOpen} title="手动新建进化优化提案" onClose={() => setCreateOpen(false)} wide>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">受控优化目标（禁改源码）</label>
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
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：优化周报输出模板与风险高亮规范" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">复盘诊断说明</label>
                <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="说明发现的问题和预期收益" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">候选优化内容 *</label>
                <textarea required rows={5} value={proposed} onChange={(e) => setProposed(e.target.value)} placeholder="填写优化后的完整提示词 / SKILL.md / 策略 JSON..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">沙箱 A/B 对比测试题</label>
                <input value={sandboxQ} onChange={(e) => setSandboxQ(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
                <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">创建提案</button>
              </div>
            </form>
          </Modal>
        </div>
      )}
    </div>
  );
};
