import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { MarkdownContent } from './MarkdownContent';

interface TeamCollabModalProps {
  open: boolean;
  onClose: () => void;
  defaultGoal?: string;
  projectId?: string;
  sessionId?: string;
  onCompleted?: (run: any) => void;
}

export const TeamCollabModal: React.FC<TeamCollabModalProps> = ({
  open,
  onClose,
  defaultGoal = '',
  projectId = '',
  sessionId = '',
  onCompleted,
}) => {
  const [bots, setBots] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [goal, setGoal] = useState(defaultGoal);
  const [leadBotId, setLeadBotId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [targetProjectId, setTargetProjectId] = useState(projectId);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [expandedWorkers, setExpandedWorkers] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setGoal((prev) => prev || defaultGoal);
    setTargetProjectId(projectId);
    Promise.all([api.listImBots(), api.listProjects()])
      .then(([bRes, pRes]) => {
        const list = (bRes.items || []).filter((b: any) => b.enabled !== false);
        setBots(list);
        setProjects(pRes.items || []);
        if (list.length > 0 && !leadBotId) {
          setLeadBotId(list[0].id);
          setMemberIds(list.slice(1, 4).map((b: any) => b.id));
        }
      })
      .catch(() => {});
  }, [open, projectId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !running) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, running, onClose]);

  if (!open) return null;

  const toggleMember = (id: string) => {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 5)));
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim() || running) return;
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const res = await api.collaborateTeam({
        goal: goal.trim(),
        lead_bot_id: leadBotId,
        member_bot_ids: memberIds,
        project_id: targetProjectId,
        session_id: sessionId,
        create_task: true,
        save_deliverable: Boolean(targetProjectId),
      });
      setResult(res.run);
      onCompleted?.(res.run);
    } catch (err: any) {
      setError(err?.message || '团队协作执行失败');
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = () => {
    if (!result?.final_synthesis) return;
    navigator.clipboard?.writeText(result.final_synthesis).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div className="bg-surface border border-line rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <header className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">数字员工团队 · 多智能体协同执行</h2>
              <p className="text-[11px] text-muted">主控数字员工拆解分工 → N 位专家并行委派执行 → 审核汇总交付并沉淀版本</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={running} className="p-1.5 rounded-lg hover:bg-subtle text-muted cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!result ? (
            <form onSubmit={handleRun} className="space-y-4">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-ink">团队协作总目标 *</span>
                <textarea
                  required
                  rows={3}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="例如：为 ArgiMow X1 智能割草机制定 Q2 北美独立站与 TikTok 出海营销方案，需包含竞品分析、3 条短视频脚本方向和毛利底线复核。"
                  className="w-full p-3 rounded-xl border border-line bg-panel text-ink text-xs"
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1.5">
                  <span className="font-semibold text-ink">① 主控数字员工（负责拆解任务与最终汇总审核）</span>
                  <select
                    value={leadBotId}
                    onChange={(e) => setLeadBotId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
                  >
                    {bots.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} (@{b.handle}) · {b.role_title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="font-semibold text-ink">归属项目（可选，完成后自动沉淀交付物）</span>
                  <select
                    value={targetProjectId}
                    onChange={(e) => setTargetProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-line bg-panel text-ink"
                  >
                    <option value="">不绑定特定项目</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2 text-xs">
                <span className="font-semibold text-ink">② 勾选并行执行的专业数字员工（1–5 位，各自挂载岗位记忆与知识库）</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bots.map((b) => {
                    const checked = memberIds.includes(b.id);
                    const channels: string[] = b.unified_channels || ['工作台', 'Argi IM'];
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleMember(b.id)}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                          checked ? 'border-brand bg-brand-soft/50' : 'border-line bg-panel/60 hover:border-brand/40'
                        }`}
                      >
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                          style={{ backgroundColor: b.avatar_color || '#7C3AED' }}
                        >
                          {String(b.name || 'AI').slice(0, 2)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink truncate">{b.name}</span>
                            {checked && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                          </div>
                          <div className="text-[11px] text-muted truncate">{b.role_title}</div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {channels.map((ch) => (
                              <span key={ch} className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-line text-muted">
                                {ch}
                              </span>
                            ))}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} disabled={running} className="px-4 py-2 rounded-xl border border-line text-xs cursor-pointer">
                  取消
                </button>
                <button
                  type="submit"
                  disabled={running || !goal.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {running ? '主控拆解与多专家并行执行中…' : '立即启动数字员工团队协作'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* 执行总览条 */}
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {result.status === 'succeeded' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                  )}
                  <span className="font-semibold text-ink">
                    {result.status === 'succeeded' ? '3 阶段多智能体协作已完成并自动归档' : '协作执行未完成'}
                  </span>
                  <span className="text-muted">· {result.review_output}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copied ? '已复制' : '复制汇总方案'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white text-xs cursor-pointer"
                  >
                    再发起一次协作
                  </button>
                </div>
              </div>

              {/* 阶段 1 & 2：各专家并行委派产出 */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-brand" /> 并行专家委派执行明细（{result.worker_outputs?.length || 0} 位）
                </div>
                <div className="space-y-2">
                  {(result.worker_outputs || []).map((w: any) => {
                    const isOpen = Boolean(expandedWorkers[w.bot_id]);
                    return (
                      <div key={w.bot_id} className="rounded-xl border border-line bg-panel/60 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedWorkers((prev) => ({ ...prev, [w.bot_id]: !prev[w.bot_id] }))}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-subtle/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-muted" />}
                            <span className="font-semibold text-ink">{w.name}</span>
                            <span className="text-muted truncate">· {w.role_title}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${w.status === 'succeeded' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/15 text-red-600'}`}>
                            {w.status === 'succeeded' ? '已完成' : '异常'}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-3 pt-1 border-t border-line/60 text-xs">
                            <MarkdownContent content={w.output || ''} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 阶段 3：主控复核汇总最终交付 */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink">③ 主控汇总与最终交付方案</div>
                <div className="rounded-xl border border-line bg-panel/40 p-4 text-sm max-h-[38vh] overflow-y-auto">
                  <MarkdownContent content={result.final_synthesis || ''} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
