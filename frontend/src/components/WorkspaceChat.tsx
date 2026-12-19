import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  FileText,
  FolderOpen,
  ListTodo,
  Loader2,
  PanelRight,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { api, downloadFileUrl, streamRunEvents } from '../lib/api';
import type {
  ApprovalItem,
  Artifact,
  ChatMessage,
  FileItem,
  HealthSummary,
  RunEvent,
  Session,
} from '../types/api';

interface WorkspaceChatProps {
  sessionId: string;
  sessions: Session[];
  health: HealthSummary | null;
  onSessionMutated: () => void;
  onApprovalsChanged: () => void;
  onPromotedToTask: (taskId: string) => void;
  onOpenSettings: () => void;
}

interface LiveState {
  runId: string;
  runner: string;
  status: string;
  reasoning: string;
  content: string;
  tools: Array<{ tool: string; phase: string; ok: boolean; preview?: string; args?: any }>;
  confirmations: Array<{
    confirmation_id: string;
    status: string;
    title: string;
    reason: string;
    tool_name?: string;
    args?: any;
  }>;
  error?: string;
}

export const WorkspaceChat: React.FC<WorkspaceChatProps> = ({
  sessionId,
  health,
  onSessionMutated,
  onApprovalsChanged,
  onPromotedToTask,
  onOpenSettings,
}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [runner, setRunner] = useState<'hermes' | 'direct'>(health?.default_runner || 'hermes');

  const [input, setInput] = useState('');
  const [fileRefs, setFileRefs] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<FileItem[]>([]);

  const [live, setLive] = useState<LiveState | null>(null);
  const [showReasoning, setShowReasoning] = useState(true);
  const [showTools, setShowTools] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [toast, setToast] = useState('');

  const stopStreamRef = useRef<(() => void) | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSession = async (sid: string) => {
    if (!sid) {
      setSession(null);
      setMessages([]);
      setArtifacts([]);
      setApprovals([]);
      return;
    }
    try {
      const detail = await api.getSession(sid);
      setSession(detail.session);
      setMessages(detail.messages);
      setArtifacts(detail.artifacts);
      setApprovals(detail.approvals);
      setRunner(detail.session.runner || health?.default_runner || 'hermes');
    } catch {
      // ignore if deleted
    }
  };

  useEffect(() => {
    stopStreamRef.current?.();
    setLive(null);
    loadSession(sessionId);
    return () => {
      stopStreamRef.current?.();
    };
  }, [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, live?.content, live?.tools.length, live?.confirmations.length]);

  const openFilePicker = async () => {
    setShowFilePicker((v) => !v);
    try {
      const res = await api.listFiles('');
      setWorkspaceFiles(res.items.filter((i) => !i.is_dir));
    } catch {
      setWorkspaceFiles([]);
    }
  };

  const toggleFileRef = (path: string) => {
    setFileRefs((prev) => (prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]));
  };

  const openPreview = async (path: string) => {
    try {
      const res = await api.readFile(path);
      setPreviewFile({ path: res.path, content: res.content });
      setRightOpen(true);
    } catch (err: any) {
      setToast(err?.message || '读取产物失败');
    }
  };

  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || !sessionId || live) return;
    setInput('');
    const refsToSend = [...fileRefs];
    setFileRefs([]);
    setShowFilePicker(false);

    // Optimistic user message
    const tempUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      session_id: sessionId,
      task_id: '',
      run_id: '',
      role: 'user',
      content: prompt,
      refs: refsToSend,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);

    try {
      const started = await api.sendMessage(sessionId, prompt, refsToSend, runner);
      const initialLive: LiveState = {
        runId: started.run_id,
        runner: started.runner,
        status: 'running',
        reasoning: '',
        content: '',
        tools: [],
        confirmations: [],
      };
      setLive(initialLive);

      stopStreamRef.current = streamRunEvents(
        started.run_id,
        (ev: RunEvent) => {
          setLive((prev) => {
            if (!prev) return prev;
            if (ev.type === 'reasoning') {
              return { ...prev, reasoning: prev.reasoning + String(ev.payload.text || '') };
            }
            if (ev.type === 'delta') {
              return { ...prev, content: prev.content + String(ev.payload.text || '') };
            }
            if (ev.type === 'tool') {
              return {
                ...prev,
                tools: [
                  ...prev.tools,
                  {
                    tool: String(ev.payload.tool || 'tool'),
                    phase: String(ev.payload.phase || 'completed'),
                    ok: Boolean(ev.payload.ok),
                    preview: ev.payload.preview ? String(ev.payload.preview) : undefined,
                    args: ev.payload.args,
                  },
                ],
              };
            }
            if (ev.type === 'confirmation') {
              const cid = String(ev.payload.confirmation_id || '');
              const nextStatus = String(ev.payload.status || 'PENDING');
              const exists = prev.confirmations.some((c) => c.confirmation_id === cid);
              const updated = exists
                ? prev.confirmations.map((c) => (c.confirmation_id === cid ? { ...c, status: nextStatus } : c))
                : [
                    ...prev.confirmations,
                    {
                      confirmation_id: cid,
                      status: nextStatus,
                      title: String(ev.payload.title || '高危操作待确认'),
                      reason: String(ev.payload.reason || ''),
                      tool_name: ev.payload.tool_name ? String(ev.payload.tool_name) : undefined,
                      args: ev.payload.args,
                    },
                  ];
              onApprovalsChanged();
              return {
                ...prev,
                status: nextStatus === 'PENDING' ? 'waiting_approval' : 'running',
                confirmations: updated,
              };
            }
            if (ev.type === 'receipt') {
              return {
                ...prev,
                status: String(ev.payload.status || 'succeeded'),
                error: ev.payload.error ? String(ev.payload.error) : undefined,
              };
            }
            return prev;
          });
        },
        async () => {
          setLive(null);
          await loadSession(sessionId);
          onSessionMutated();
          onApprovalsChanged();
        },
        (err) => {
          setToast(err.message);
          setLive(null);
          loadSession(sessionId);
        },
      );
    } catch (err: any) {
      setToast(err?.message || '发送失败');
      loadSession(sessionId);
    }
  };

  const handleStop = async () => {
    if (!live) return;
    try {
      await api.stopRun(live.runId);
    } catch {
      // ignore
    }
  };

  const handleDecision = async (approvalId: string, decision: 'approve' | 'reject') => {
    try {
      await api.decideApproval(approvalId, decision);
      onApprovalsChanged();
      loadSession(sessionId);
    } catch (err: any) {
      setToast(err?.message || '审批操作失败');
    }
  };

  const handlePromoteTask = async () => {
    if (!sessionId) return;
    try {
      const res = await api.promoteSessionToTask(sessionId, session?.title || '对话转入任务', false);
      setToast(`已转为正式任务：${res.task.title}`);
      onPromotedToTask(res.task.id);
    } catch (err: any) {
      setToast(err?.message || '转任务失败');
    }
  };

  const pendingSessionApprovals = approvals.filter((a) => a.status === 'PENDING');

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
      {/* Main Center Conversation Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full bg-surface">
        {/* Top Bar */}
        <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-ink truncate">{session?.title || '我的助理'}</h2>
            <div className="hidden sm:flex items-center bg-panel border border-line rounded-lg p-0.5 text-[11px]">
              <button
                onClick={() => setRunner('hermes')}
                className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                  runner === 'hermes' ? 'bg-surface text-ink font-medium shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                Hermes 内核
              </button>
              <button
                onClick={() => setRunner('direct')}
                className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                  runner === 'direct' ? 'bg-surface text-ink font-medium shadow-2xs' : 'text-muted hover:text-ink'
                }`}
              >
                直连模型
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePromoteTask}
              disabled={!sessionId}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line text-xs text-ink hover:bg-panel transition disabled:opacity-40 cursor-pointer"
              title="将当前对话转为正式任务"
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">转为任务</span>
            </button>
            <button
              onClick={() => setRightOpen((v) => !v)}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                rightOpen ? 'border-accent/30 bg-panel text-ink' : 'border-line text-muted hover:text-ink'
              }`}
              title="切换产物与工作区预览栏"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Banner if Hermes offline when Hermes selected */}
        {runner === 'hermes' && health && !health.hermes.ok && (
          <div className="px-4 md:px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
            <span>
              当前未检测到运行中的 Hermes 容器（{health.hermes.detail}）。你可以执行 <code className="px-1 py-0.5 bg-black/5 dark:bg-white/10 rounded">make hermes</code> 启动，或临时切换为「直连模型」立即体验。
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRunner('direct')}
                className="underline font-medium cursor-pointer"
              >
                切到直连模型
              </button>
              <button onClick={onOpenSettings} className="underline cursor-pointer">
                去配置
              </button>
            </div>
          </div>
        )}

        {toast && (
          <div className="px-4 md:px-6 py-2 bg-subtle border-b border-line flex items-center justify-between text-xs text-ink">
            <span>{toast}</span>
            <button onClick={() => setToast('')} className="text-muted hover:text-ink cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.length === 0 && !live && (
              <div className="py-12 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-panel border border-line mx-auto flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-ink" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">你好，今天要一起完成什么任务？</h3>
                  <p className="text-xs text-muted mt-1">
                    支持 `@` 引用工作区文件、流式查看 Hermes 思考与工具轨迹，高危写删动作自动进入人工确认门。
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-left">
                  {[
                    '列出当前工作区目录里的所有文件并做分类摘要',
                    '帮我起草一份本周项目推进计划并保存到 workspace/plan.md',
                    '检查我保存的长期记忆和偏好，给出今天的工作建议',
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => setInput(sample)}
                      className="p-3 rounded-xl bg-panel border border-line hover:border-accent/40 text-xs text-ink leading-relaxed transition text-left cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                {m.role === 'user' ? (
                  <div className="max-w-[85%] bg-accent text-surface rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed">
                    {m.refs && m.refs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {m.refs.map((r) => (
                          <span key={r} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-white/15">
                            <FileText className="w-3 h-3" />
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.content}
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    {m.reasoning && (
                      <details className="bg-panel border border-line rounded-xl px-3.5 py-2 text-xs text-muted">
                        <summary className="cursor-pointer font-medium text-ink/80 select-none">
                          思考过程（点击展开）
                        </summary>
                        <div className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
                          {m.reasoning}
                        </div>
                      </details>
                    )}
                    <div className="bg-panel/60 border border-line rounded-2xl px-4 py-3 text-sm text-ink whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Persisted Pending Approvals not yet shown in live state */}
            {!live &&
              pendingSessionApprovals.map((apr) => (
                <div
                  key={apr.id}
                  className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ink">安全确认门 · {apr.title}</div>
                      <p className="text-xs text-muted mt-0.5">{apr.reason}</p>
                      <pre className="mt-2 p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                        {JSON.stringify(apr.args, null, 2)}
                      </pre>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleDecision(apr.id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-500" />
                      拒绝中止
                    </button>
                    <button
                      onClick={() => handleDecision(apr.id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      批准放行
                    </button>
                  </div>
                </div>
              ))}

            {/* Live Streaming Turn */}
            {live && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-ink" />
                  <span>
                    {live.status === 'waiting_approval'
                      ? '已命中高危规则，等待人工审批确认...'
                      : `正在通过 ${live.runner === 'hermes' ? 'Hermes 内核' : '直连模型'} 实时执行...`}
                  </span>
                </div>

                {live.reasoning && (
                  <div className="bg-panel border border-line rounded-xl overflow-hidden">
                    <button
                      onClick={() => setShowReasoning((v) => !v)}
                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-muted hover:text-ink cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5" />
                        思考过程
                      </span>
                      {showReasoning ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {showReasoning && (
                      <div className="px-3.5 pb-3 text-[11px] font-mono text-muted whitespace-pre-wrap leading-relaxed">
                        {live.reasoning}
                      </div>
                    )}
                  </div>
                )}

                {live.tools.length > 0 && (
                  <div className="bg-panel border border-line rounded-xl overflow-hidden">
                    <button
                      onClick={() => setShowTools((v) => !v)}
                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-muted hover:text-ink cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5" />
                        工具调用轨迹（{live.tools.length} 步）
                      </span>
                      {showTools ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    {showTools && (
                      <div className="px-3.5 pb-3 space-y-1.5">
                        {live.tools.map((t, idx) => (
                          <div key={idx} className="text-[11px] bg-surface border border-line rounded-lg px-2.5 py-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-medium text-ink">{t.tool}</span>
                              <span className={t.ok ? 'text-emerald-600' : 'text-red-500'}>
                                {t.phase === 'started' ? '执行中' : t.ok ? '成功' : '失败'}
                              </span>
                            </div>
                            {t.preview && (
                              <div className="mt-1 text-muted truncate font-mono">{t.preview}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {live.confirmations.map((c) => (
                  <div
                    key={c.confirmation_id}
                    className="border border-amber-500/40 bg-amber-500/5 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">安全确认门 · {c.title}</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              c.status === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : c.status === 'APPROVED'
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-500/20 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {c.status === 'PENDING' ? '待审批' : c.status === 'APPROVED' ? '已批准' : '已拒绝'}
                          </span>
                        </div>
                        {c.reason && <p className="text-xs text-muted mt-0.5">{c.reason}</p>}
                        {c.args && (
                          <pre className="mt-2 p-2.5 rounded-lg bg-surface border border-line text-[11px] font-mono overflow-x-auto text-ink">
                            {JSON.stringify(c.args, null, 2)}
                          </pre>
                        )}
                      </div>
                    </div>
                    {c.status === 'PENDING' && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'reject')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-xs text-ink hover:bg-subtle cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5 text-red-500" />
                          拒绝中止
                        </button>
                        <button
                          onClick={() => handleDecision(c.confirmation_id, 'approve')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          批准放行
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {live.content && (
                  <div className="bg-panel/60 border border-line rounded-2xl px-4 py-3 text-sm text-ink whitespace-pre-wrap leading-relaxed">
                    {live.content}
                  </div>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="p-3 md:p-4 border-t border-line bg-surface shrink-0">
          <div className="max-w-3xl mx-auto">
            {fileRefs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {fileRefs.map((ref) => (
                  <span
                    key={ref}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-panel border border-line text-xs text-ink"
                  >
                    <FileText className="w-3 h-3 text-muted" />
                    <span>{ref}</span>
                    <button onClick={() => toggleFileRef(ref)} className="text-muted hover:text-ink cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showFilePicker && (
              <div className="mb-2 p-2.5 bg-panel border border-line rounded-xl max-h-40 overflow-y-auto">
                <div className="text-[11px] font-medium text-muted mb-1.5">选择要 `@引用` 的工作区文件</div>
                {workspaceFiles.length === 0 ? (
                  <div className="text-xs text-muted py-2">工作区暂无文件，可在「第二大脑」上传或新建。</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {workspaceFiles.map((f) => {
                      const checked = fileRefs.includes(f.path);
                      return (
                        <button
                          key={f.path}
                          onClick={() => toggleFileRef(f.path)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                            checked
                              ? 'bg-accent text-surface border-accent'
                              : 'bg-surface text-ink border-line hover:border-accent/40'
                          }`}
                        >
                          {f.path}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-end gap-2 bg-panel border border-line rounded-2xl p-2 focus-within:ring-2 focus-within:ring-accent/15">
              <button
                onClick={openFilePicker}
                className="p-2 rounded-xl text-muted hover:text-ink hover:bg-subtle transition cursor-pointer shrink-0"
                title="引用工作区文件 (@文件)"
              >
                <AtSign className="w-4 h-4" />
              </button>
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="输入指令（Enter 发送，Shift+Enter 换行，点 @ 引用工作区文件）..."
                className="flex-1 bg-transparent text-sm text-ink placeholder:text-muted resize-none py-1.5 focus:outline-none max-h-40"
              />
              {live ? (
                <button
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  停止
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || !sessionId}
                  className="p-2 rounded-xl bg-accent text-surface hover:opacity-90 disabled:opacity-40 transition cursor-pointer shrink-0"
                  title="发送"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Artifacts & Preview Pane */}
      {rightOpen && (
        <aside className="hidden lg:flex w-80 xl:w-96 border-l border-line bg-panel flex-col shrink-0">
          <div className="h-14 px-4 border-b border-line flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-muted" />
              会话产物与预览
            </span>
            {previewFile && (
              <button
                onClick={() => setPreviewFile(null)}
                className="text-xs text-muted hover:text-ink cursor-pointer"
              >
                返回列表
              </button>
            )}
          </div>

          {previewFile ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-2 border-b border-line flex items-center justify-between bg-surface">
                <span className="text-xs font-mono text-ink truncate">{previewFile.path}</span>
                <a
                  href={downloadFileUrl(previewFile.path)}
                  className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  下载
                </a>
              </div>
              <pre className="flex-1 overflow-auto p-4 text-xs font-mono text-ink whitespace-pre-wrap leading-relaxed">
                {previewFile.content}
              </pre>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {artifacts.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted px-4">
                  每次执行完成后，生成的报告与落盘产物会自动归档到这里，支持一键预览与下载。
                </div>
              ) : (
                artifacts.map((art) => (
                  <div
                    key={art.id}
                    className="p-3 rounded-xl bg-surface border border-line hover:border-accent/40 transition space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-ink truncate">{art.name}</div>
                        <div className="text-[11px] font-mono text-muted truncate">{art.path}</div>
                      </div>
                      <span className="text-[10px] text-muted shrink-0">{art.size} B</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => openPreview(art.path)}
                        className="flex-1 py-1 text-xs rounded-lg bg-panel hover:bg-subtle text-ink transition cursor-pointer"
                      >
                        在线预览
                      </button>
                      <a
                        href={downloadFileUrl(art.path)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-line text-muted hover:text-ink"
                      >
                        <Download className="w-3 h-3" />
                        下载
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
