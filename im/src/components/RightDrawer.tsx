import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BellOff,
  ClipboardList,
  ExternalLink,
  FileText,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { imApi, type AuthMe } from '../lib/imApi';
import { UserAvatar } from './UserAvatar';
import { BotRoleAvatar } from './BotRoleAvatar';

export const RightDrawer: React.FC<{
  me: AuthMe;
  channel: any | null;
  activeTab: 'tasks' | 'settings';
  refreshTick: number;
  onChangeTab: (t: 'tasks' | 'settings') => void;
  onClose: () => void;
  onLocateMessage: (mid: string) => void;
  onChannelUpdated: () => Promise<void>;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({
  me,
  channel,
  activeTab,
  refreshTick,
  onChangeTab,
  onClose,
  onLocateMessage,
  onChannelUpdated,
  onToast,
}) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [extChannel, setExtChannel] = useState('微信');
  const [extName, setExtName] = useState('');
  const [extHow, setExtHow] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [autoCardOnMention, setAutoCardOnMention] = useState(false);
  const [relayMaxRounds, setRelayMaxRounds] = useState(3);
  const [savingP2, setSavingP2] = useState(false);
  const activeChannelIdRef = useRef(channel?.id || '');
  activeChannelIdRef.current = channel?.id || '';
  const loadSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const load = async (cidOverride?: string) => {
    const cid = cidOverride || channel?.id;
    if (!cid) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const seq = ++loadSeqRef.current;
    try {
      const [tRes, mRes, fRes, p2Res] = await Promise.all([
        imApi.listChannelTasks(cid, ctrl.signal),
        imApi.listMembers(cid, ctrl.signal),
        imApi.listChannelFiles(cid, ctrl.signal),
        imApi.getChannelP2Settings(cid, ctrl.signal).catch(() => ({ auto_card_on_mention: false, relay_max_rounds: 3 })),
      ]);
      if (activeChannelIdRef.current !== cid || seq !== loadSeqRef.current) return;
      setTasks(tRes.items || []);
      setMembers(mRes.items || []);
      setFiles(fRes.items || []);
      setAutoCardOnMention(Boolean(p2Res.auto_card_on_mention));
      setRelayMaxRounds(typeof p2Res.relay_max_rounds === 'number' ? p2Res.relay_max_rounds : 3);
      setAnnouncement(channel?.announcement || '');
      setExtChannel(channel?.external_notice?.channel || '微信');
      setExtName(channel?.external_notice?.name || '');
      setExtHow(channel?.external_notice?.how || '');
    } catch {
      // ignore (including AbortError)
    }
  };

  useEffect(() => {
    abortRef.current?.abort();
    setTasks([]);
    setMembers([]);
    setFiles([]);
    if (channel?.id) void load(channel.id);
    return () => {
      abortRef.current?.abort();
    };
  }, [channel?.id]);

  useEffect(() => {
    if (refreshTick > 0 && channel?.id) void load(channel.id);
  }, [refreshTick]);

  if (!channel) return null;

  const isMgr = channel.owner_user_id === me.user_id || channel.created_by === me.subject || me.role_id === 'super_admin' || me.role_id === 'tenant_admin';

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const extObj = extName.trim() ? { channel: extChannel, name: extName.trim(), how: extHow.trim() } : {};
      await imApi.updateChannel(channel.id, {
        announcement: announcement.trim(),
        external_notice: extObj,
      });
      await onChannelUpdated();
      onToast('群公告与双轨通知入口已保存');
    } catch (err: any) {
      onToast(err?.message || '保存设置失败', false);
    }
  };

  const handleQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setCreatingTask(true);
    try {
      await imApi.createChannelTask(channel.id, {
        title: newTaskTitle.trim(),
        assignee_bot_handle: channel.peer_bot?.handle || 'argi',
        run_immediately: false,
      });
      setNewTaskTitle('');
      onToast('已交办新工作并插入任务卡');
      await load();
      await onChannelUpdated();
    } catch (err: any) {
      onToast(err?.message || '交办失败', false);
    } finally {
      setCreatingTask(false);
    }
  };

  const stageGroups = [
    { key: 'unknown', title: '待人工核对', color: 'text-red-500' },
    { key: 'waiting_approval', title: '待你确认', color: 'text-amber-600' },
    { key: 'running', title: '执行中', color: 'text-brand' },
    { key: 'assigned', title: '已交办', color: 'text-ink' },
    { key: 'delivered', title: '已交付', color: 'text-emerald-600' },
  ];

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await imApi.reconcileChannelTasks(channel.id);
      await load();
      await onChannelUpdated();
      onToast(`回执对账完成：核查 ${res.checked} 项，更新 ${res.updated} 项${res.unknown_count ? `，${res.unknown_count} 项待人工核对` : ''}`);
    } catch (err: any) {
      onToast(err?.message || '对账失败', false);
    } finally {
      setReconciling(false);
    }
  };

  const handleSaveP2 = async (nextAutoCard: boolean, nextRounds: number) => {
    setSavingP2(true);
    try {
      const res = await imApi.updateChannelP2Settings(channel.id, {
        auto_card_on_mention: nextAutoCard,
        relay_max_rounds: nextRounds,
      });
      setAutoCardOnMention(res.auto_card_on_mention);
      setRelayMaxRounds(res.relay_max_rounds);
      onToast('群协作与防死循环熔断策略已保存');
    } catch (err: any) {
      onToast(err?.message || '保存失败', false);
    } finally {
      setSavingP2(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/35 lg:hidden" onClick={onClose} />
      <aside className="w-72 xl:w-80 border-l border-line bg-panel lg:bg-panel/60 flex flex-col h-full shrink-0 fixed lg:static inset-y-0 right-0 z-40 shadow-2xl lg:shadow-none">
      <div className="h-14 px-3.5 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center bg-surface border border-line rounded-xl p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onChangeTab('tasks')}
            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
              activeTab === 'tasks' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" /> 任务 ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('settings')}
            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
              activeTab === 'settings' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" /> 设置与文件
          </button>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted hover:text-ink cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeTab === 'tasks' ? (
          <>
            <form onSubmit={handleQuickTask} className="flex gap-1.5">
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="快速交办一项工作..."
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={creatingTask || !newTaskTitle.trim()}
                className="px-2.5 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                title="交办工作"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={reconciling}
                onClick={handleReconcile}
                className="px-2 py-1.5 rounded-xl bg-surface border border-line text-muted hover:text-brand hover:border-brand text-xs cursor-pointer disabled:opacity-40"
                title="任务回执幂等对账（RECONCILE）"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
              </button>
            </form>

            {tasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted">
                本会话暂无交办工作。悬停任意消息点击「转为工作」或在上方直接交办。
              </div>
            ) : (
              stageGroups.map((g) => {
                const list = tasks.filter((t) => (g.key === 'delivered' ? t.stage === 'delivered' || t.stage === 'failed' : t.stage === g.key));
                if (list.length === 0) return null;
                return (
                  <div key={g.key} className="space-y-2">
                    <div className={`text-[11px] font-bold ${g.color}`}>
                      {g.title} ({list.length})
                    </div>
                    {list.map((t) => (
                      <div
                        key={t.task_id}
                        onClick={() => t.card_message_id && onLocateMessage(t.card_message_id)}
                        className="p-3 rounded-xl bg-surface border border-line hover:border-brand transition cursor-pointer space-y-1.5"
                      >
                        <div className="text-xs font-semibold text-ink line-clamp-2">{t.title}</div>
                        <div className="flex items-center justify-between text-[10px] text-muted">
                          <span>@{t.assignee_bot || 'argi'} · {t.stage_label}</span>
                          {t.stage === 'assigned' && (
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await imApi.runTask(t.task_id, channel.id, t.card_message_id);
                                onToast('任务已开始执行');
                                await load();
                              }}
                              className="inline-flex items-center gap-0.5 text-brand font-semibold hover:underline cursor-pointer"
                            >
                              <Play className="w-2.5 h-2.5" /> 执行
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })
            )}

            <a
              href="/workbench/?tab=tasks"
              className="w-full py-2 rounded-xl border border-line bg-surface text-xs font-medium text-brand hover:border-brand flex items-center justify-center gap-1"
            >
              打开工作台完整任务中心 <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </>
        ) : (
          <>
            {/* Quick Switches */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await imApi.setMute(channel.id, !channel.muted);
                  await onChannelUpdated();
                  onToast(channel.muted ? '已恢复消息提醒' : '已开启消息免打扰');
                }}
                className="flex-1 py-2 px-2.5 rounded-xl bg-surface border border-line text-xs text-ink hover:border-brand inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {channel.muted ? <Bell className="w-3.5 h-3.5 text-brand" /> : <BellOff className="w-3.5 h-3.5" />}
                {channel.muted ? '恢复提醒' : '免打扰'}
              </button>
              {isMgr && (
                <button
                  type="button"
                  onClick={async () => {
                    await imApi.updateChannel(channel.id, { pinned: !channel.pinned });
                    await onChannelUpdated();
                    onToast(channel.pinned ? '已取消置顶会话' : '已置顶会话');
                  }}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-surface border border-line text-xs text-ink hover:border-brand inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5" />
                  {channel.pinned ? '取消置顶' : '置顶会话'}
                </button>
              )}
            </div>

            {/* Announcement & Dual-Track External Notice Group */}
            {channel.kind === 'group' && (
              <form onSubmit={handleSaveSettings} className="p-3 rounded-2xl bg-surface border border-line space-y-2.5 text-xs">
                <div className="font-bold text-ink">群公告</div>
                <textarea
                  rows={2}
                  disabled={!isMgr}
                  value={announcement}
                  onChange={(e) => setAnnouncement(e.target.value)}
                  placeholder="发布群公告（展示在聊天顶部）..."
                  className="w-full px-2.5 py-1.5 rounded-xl bg-panel border border-line text-ink disabled:opacity-60"
                />

                <div className="pt-2 border-t border-line font-bold text-ink flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-brand" /> 外部通知群入口（可选）
                </div>
                <p className="text-[10px] text-muted">
                  仅存放微信/飞书轻通知群说明入口，严禁搬运外部聊天记录正文。
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    disabled={!isMgr}
                    value={extChannel}
                    onChange={(e) => setExtChannel(e.target.value)}
                    className="px-2 py-1.5 rounded-lg bg-panel border border-line text-ink"
                  >
                    <option value="微信">微信</option>
                    <option value="飞书">飞书</option>
                    <option value="企业微信">企业微信</option>
                  </select>
                  <input
                    disabled={!isMgr}
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    placeholder="外部通知群名"
                    className="col-span-2 px-2.5 py-1.5 rounded-lg bg-panel border border-line text-ink"
                  />
                </div>
                <input
                  disabled={!isMgr}
                  value={extHow}
                  onChange={(e) => setExtHow(e.target.value)}
                  placeholder="入群指引或邀请链接说明（选填）"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-panel border border-line text-ink"
                />
                {isMgr && (
                  <button type="submit" className="w-full py-1.5 rounded-xl bg-brand text-white font-semibold cursor-pointer">
                    保存群公告与入口
                  </button>
                )}
              </form>
            )}

            {/* P2 Group Collaboration & Anti-Loop Fuse */}
            {channel.kind === 'group' && (
              <div className="p-3 rounded-2xl bg-surface border border-line space-y-2.5 text-xs">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-brand" /> 微群协作与防循环熔断（P2）
                </div>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-muted">可选 `@` 自动成卡（默认关）</span>
                  <input
                    type="checkbox"
                    disabled={!isMgr || savingP2}
                    checked={autoCardOnMention}
                    onChange={(e) => handleSaveP2(e.target.checked, relayMaxRounds)}
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">数字员工连续接力上限</span>
                  <select
                    disabled={!isMgr || savingP2}
                    value={relayMaxRounds}
                    onChange={(e) => handleSaveP2(autoCardOnMention, Number(e.target.value))}
                    className="px-2 py-1 rounded-lg bg-panel border border-line text-ink"
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n} 轮{n === 3 ? '（默认）' : n === 0 ? '（禁用）' : ''}</option>
                    ))}
                  </select>
                </div>
                <p className="text-[10px] text-muted">
                  超过上限自动触发熔断并要求真人介入确认；建议微群保持 2–9 位真人 + 1–3 位数字员工。
                </p>
              </div>
            )}

            {/* Members */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-brand" /> 会话成员 ({members.length})
              </div>
              <div className="space-y-1.5">
                {members.map((m) => (
                  <div key={m.id} className="px-2.5 py-2 rounded-xl bg-surface border border-line flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {m.member_type === 'bot' ? (
                        <BotRoleAvatar handle={m.member_id} name={m.name} color={m.avatar_color} size={26} />
                      ) : (
                        <UserAvatar name={m.name} avatarUrl={m.avatar_url} avatarColor={m.avatar_color} size={26} />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{m.name}</div>
                        <div className="text-[10px] text-muted truncate">
                          {m.member_type === 'bot' ? '数字员工' : m.role === 'owner' ? '群主' : '成员'}
                          {m.agent_seat ? ` · ${({ host: '主持位', executor: '执行位', reviewer: '复核位' } as Record<string, string>)[m.agent_seat] || m.agent_seat}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isMgr && channel.kind === 'group' && (
                        <select
                          value={m.agent_seat || ''}
                          onChange={async (e) => {
                            const val = e.target.value as '' | 'host' | 'executor' | 'reviewer';
                            await imApi.setMemberSeat(channel.id, m.member_type, m.member_id, val);
                            await load();
                            onToast(`已更新 ${m.name} 的群角色位`);
                          }}
                          className="px-1.5 py-0.5 rounded-lg bg-panel border border-line text-[10px] text-ink"
                          title="分配群角色位（主持/执行/复核）"
                        >
                          <option value="">无角色位</option>
                          <option value="host">主持</option>
                          <option value="executor">执行</option>
                          <option value="reviewer">复核</option>
                        </select>
                      )}
                      {isMgr && channel.kind === 'group' && m.member_id !== me.user_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await imApi.removeMember(channel.id, m.member_type, m.member_id);
                            await load();
                            await onChannelUpdated();
                            onToast(`已移除 ${m.name}`);
                          }}
                          className="p-1 rounded text-muted hover:text-red-500 cursor-pointer"
                          title="移出群聊"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Shared Files */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand" /> 群共享文件 ({files.length})
              </div>
              {files.length === 0 ? (
                <div className="text-[11px] text-muted">暂无共享文件，可在输入框左侧回形针引用工作区文件。</div>
              ) : (
                <div className="space-y-1.5">
                  {files.map((f) => (
                    <div key={f.id} className="px-2.5 py-2 rounded-xl bg-surface border border-line text-xs flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-brand shrink-0" />
                      <span className="truncate text-ink">{f.meta?.file_name || f.content}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
    </>
  );
};
