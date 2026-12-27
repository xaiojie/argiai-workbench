import React, { useEffect, useState } from 'react';
import {
  Bot,
  BookOpen,
  MessageSquare,
  Plus,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { imApi, type AuthMe } from '../lib/imApi';
import { BotRoleAvatar } from './BotRoleAvatar';

const CAP_TOOL_OPTIONS = [
  { id: 'kb_rag', label: '三层知识库召回' },
  { id: 'task_card', label: '群内交办任务卡' },
  { id: 'mail_draft', label: '邮件草拟（外发必审）' },
  { id: 'odoo_read', label: 'ERP 只读查数（写回必审）' },
];

export const DigitalEmployeesPane: React.FC<{
  me: AuthMe;
  onOpenChannel: (ch: any) => void;
  onBotsChanged?: () => void;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onOpenChannel, onBotsChanged, onToast }) => {
  const [bots, setBots] = useState<any[]>([]);
  const [quota, setQuota] = useState<any>(null);
  const [kbSpaces, setKbSpaces] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  // 5-Section Digital Employee Config State
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [avatarColor, setAvatarColor] = useState('#7C3AED');
  const [visibility, setVisibility] = useState<'private' | 'tenant' | 'public'>('private');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [forbiddenRules, setForbiddenRules] = useState('');
  const [kbSpaceIds, setKbSpaceIds] = useState<string[]>([]);
  const [memoryMode, setMemoryMode] = useState<'isolated' | 'shared'>('isolated');
  const [allowedTools, setAllowedTools] = useState<string[]>(['kb_rag', 'task_card']);
  const [approvalRedlines, setApprovalRedlines] = useState('任何对外发信、公开外发或业务系统写回操作均必须人工确认。');
  const [allowFriendRequest, setAllowFriendRequest] = useState(false);
  const [strangerTurns, setStrangerTurns] = useState(5);
  const [evolutionNotes, setEvolutionNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [bRes, kbRes] = await Promise.all([imApi.listBots(), imApi.listKbSpaces()]);
      setBots(bRes.items || []);
      setQuota(bRes.quota || null);
      setKbSpaces(kbRes.items || []);
    } catch (err: any) {
      onToast(err?.message || '加载数字员工列表失败', false);
    }
  };

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setHandle('');
    setName('');
    setRoleTitle('');
    setAvatarColor('#7C3AED');
    setVisibility('private');
    setSystemPrompt('');
    setForbiddenRules('不编造未核实的数据与报价；不越权向外部发送消息。');
    setKbSpaceIds([]);
    setMemoryMode('isolated');
    setAllowedTools(['kb_rag', 'task_card']);
    setApprovalRedlines('任何对外发信、公开外发或业务系统写回操作均必须人工确认。');
    setAllowFriendRequest(false);
    setStrangerTurns(5);
    setEvolutionNotes('');
    setModalOpen(true);
  };

  const openEdit = (b: any) => {
    setEditing(b);
    setHandle(b.handle || '');
    setName(b.name || '');
    setRoleTitle(b.role_title || '');
    setAvatarColor(b.avatar_color || '#7C3AED');
    setVisibility(b.visibility || 'private');
    setSystemPrompt(b.system_prompt || '');
    setForbiddenRules(b.capabilities?.forbidden_rules || '');
    setKbSpaceIds(Array.isArray(b.kb_space_ids) ? b.kb_space_ids : []);
    setMemoryMode(b.capabilities?.memory_mode || 'isolated');
    setAllowedTools(Array.isArray(b.capabilities?.allowed_tools) ? b.capabilities.allowed_tools : ['kb_rag', 'task_card']);
    setApprovalRedlines(b.capabilities?.approval_redlines || '');
    setAllowFriendRequest(Boolean(b.allow_friend_request));
    setStrangerTurns(Number(b.stranger_daily_free_turns ?? 5));
    setEvolutionNotes(b.capabilities?.evolution_notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      handle: handle.trim(),
      name: name.trim(),
      role_title: roleTitle.trim() || '个人数字员工',
      avatar_color: avatarColor,
      scope: editing ? editing.scope : 'personal',
      visibility,
      system_prompt: systemPrompt.trim(),
      allow_friend_request: allowFriendRequest,
      stranger_daily_free_turns: strangerTurns,
      kb_space_ids: kbSpaceIds,
      capabilities: {
        forbidden_rules: forbiddenRules.trim(),
        memory_mode: memoryMode,
        allowed_tools: allowedTools,
        approval_redlines: approvalRedlines.trim(),
        evolution_notes: evolutionNotes.trim(),
      },
    };
    try {
      if (editing) {
        await imApi.updateBot(editing.id, payload);
        onToast(`已更新数字员工「${payload.name}」5 段式设定`);
      } else {
        await imApi.createBot(payload);
        onToast(`已创建个人数字员工「${payload.name}」(@${payload.handle})`);
      }
      setModalOpen(false);
      await load();
      onBotsChanged?.();
    } catch (err: any) {
      onToast(err?.message || '保存数字员工失败', false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      <header className="h-14 px-5 border-b border-line flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-ink truncate">数字员工设定台</h2>
          <p className="text-[11px] text-muted truncate">
            自助创建专属数字员工，按岗位配置职责禁区、知识库边界与审批红线
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> 创建数字员工
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {quota && (
          <div className="p-3.5 rounded-2xl bg-panel border border-line flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-ink">我的个人数字员工配额：</span>
              <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand font-bold">
                {quota.owned_personal_count} / {quota.max_bots_per_user}
              </span>
              <span className="text-muted">今日已建 {quota.created_today_count} / {quota.daily_user_limit}（防脚本刷号限频）</span>
            </div>
            <span className="text-[11px] text-muted">数字员工加外部好友需本人开启授权开关并经对方主人双确认</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bots.map((b) => {
            const isMine = Boolean(b.owner_user_id) && b.owner_user_id === me.user_id;
            const isAdmin = me.role_id === 'super_admin' || me.role_id === 'tenant_admin';
            const canEdit = !b.is_system && (isMine || isAdmin);
            const scopeLabel = b.is_system
              ? '系统内置'
              : b.scope === 'personal'
                ? isMine
                  ? '我的个人'
                  : '个人创建'
                : '企业共享';
            return (
              <div key={b.id} className="p-4 rounded-2xl bg-panel border border-line flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={42} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-ink">{b.name}</span>
                          <span className="text-[11px] font-mono text-brand">@{b.handle}</span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-surface border border-line text-muted">
                            {scopeLabel}
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-brand-soft text-brand">
                            {b.visibility === 'public' ? '公开可体验' : b.visibility === 'tenant' ? '企业内可见' : '仅自己私密'}
                          </span>
                          {!b.enabled && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-amber-500/15 text-amber-600">已停用</span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted truncate mt-0.5">{b.role_title || '数字员工'}</div>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                    {b.system_prompt || '暂未填写详细岗位说明书'}
                  </p>

                  {/* 统一身份与多端入口标识（工作台 / Argi IM / 微信·企微·飞书） */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] text-muted">共享入口：</span>
                    {(Array.isArray(b.unified_channels) && b.unified_channels.length > 0
                      ? b.unified_channels
                      : ['工作台', 'Argi IM']
                    ).map((ch: string) => (
                      <span
                        key={ch}
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface border border-line text-ink/85"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>

                  {b.capabilities?.forbidden_rules && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-red-500/8 border border-red-500/15 text-[11px] text-red-600 dark:text-red-400 line-clamp-1">
                      禁区：{b.capabilities.forbidden_rules}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 text-[10px] text-muted">
                    <span className="px-2 py-0.5 rounded-md bg-surface border border-line">
                      知识库：{b.kb_space_ids?.length ? `${b.kb_space_ids.length} 个指定库` : '默认三层安全召回'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-surface border border-line">
                      {b.allow_friend_request ? '允许双确认加好友' : '禁止外部加好友'}
                    </span>
                    {b.visibility === 'public' && (
                      <span className="px-2 py-0.5 rounded-md bg-surface border border-line">
                        陌生人免费 {b.stranger_daily_free_turns ?? 5} 轮/日
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await imApi.openDm('bot', b.id);
                      onOpenChannel(res.item);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> 发起 1v1 协作
                  </button>
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await imApi.updateBot(b.id, { enabled: !b.enabled });
                          onToast(b.enabled ? `已停用「${b.name}」` : `已启用「${b.name}」`);
                          await load();
                          onBotsChanged?.();
                        }}
                        className="px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs text-muted hover:text-ink cursor-pointer"
                      >
                        {b.enabled ? '停用' : '启用'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        className="px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink hover:border-brand cursor-pointer"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`确认删除数字员工「${b.name}」？删除后将释放对应名额。`)) return;
                          await imApi.deleteBot(b.id);
                          onToast(`已删除数字员工「${b.name}」`);
                          await load();
                          onBotsChanged?.();
                        }}
                        className="p-1.5 rounded-xl border border-line bg-surface text-muted hover:text-red-500 cursor-pointer"
                        title="删除数字员工"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5-Section Digital Employee Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-brand" />
                <h3 className="text-sm font-bold text-ink">
                  {editing ? `编辑数字员工 · ${editing.name}` : '新建个人数字员工（5 段式设定）'}
                </h3>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Section 1: 岗位名片 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand" /> 1. 岗位名片与可见范围
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-muted mb-1">@标识（英数字）*</label>
                    <input
                      required
                      disabled={Boolean(editing)}
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="sales_ai"
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-line font-mono text-ink disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">数字员工姓名 *</label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="售前方案顾问"
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">岗位头衔</label>
                    <input
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      placeholder="方案与报价整理"
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-muted mb-1">可见范围</label>
                    <select
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                    >
                      <option value="private">仅自己私密</option>
                      <option value="tenant">本企业成员可见</option>
                      <option value="public">对外公开（按免费轮次限制）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-muted mb-1">陌生人每日免费轮次</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={strangerTurns}
                      onChange={(e) => setStrangerTurns(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1">主题色</label>
                    <input
                      type="color"
                      value={avatarColor}
                      onChange={(e) => setAvatarColor(e.target.value)}
                      className="w-full h-9 p-1 rounded-xl bg-surface border border-line cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: 职责与禁区 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-brand" /> 2. 岗位职责与明确禁区
                </div>
                <div>
                  <label className="block text-muted mb-1">岗位职责说明（系统提示词）</label>
                  <textarea
                    rows={3}
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    placeholder="描述该数字员工的核心职责、专业输出风格与交付标准..."
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">明确不做与禁区红线</label>
                  <textarea
                    rows={2}
                    value={forbiddenRules}
                    onChange={(e) => setForbiddenRules(e.target.value)}
                    placeholder="例如：严禁编造价格、严禁泄露内部客户名单..."
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                  />
                </div>
              </div>

              {/* Section 3: 知识与私有记忆 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-brand" /> 3. 显式授权知识库与私有岗位记忆
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kbSpaces.map((sp) => {
                    const on = kbSpaceIds.includes(sp.id);
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setKbSpaceIds((p) => (on ? p.filter((x) => x !== sp.id) : [...p, sp.id]))}
                        className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                          on ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-ink'
                        }`}
                      >
                        {sp.name}
                      </button>
                    );
                  })}
                  {kbSpaces.length === 0 && <span className="text-muted">默认自动遵循个人+企业+整站三层隔离安全召回</span>}
                </div>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-ink">
                    <input type="radio" checked={memoryMode === 'isolated'} onChange={() => setMemoryMode('isolated')} />
                    独立岗位记忆（推荐，与本人私人记忆隔离）
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-ink">
                    <input type="radio" checked={memoryMode === 'shared'} onChange={() => setMemoryMode('shared')} />
                    关联本人第二大脑
                  </label>
                </div>
              </div>

              {/* Section 4: 平台能力白名单与审批红线 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-brand" /> 4. 平台能力白名单、好友授权与审批红线
                </div>
                <div className="flex flex-wrap gap-2">
                  {CAP_TOOL_OPTIONS.map((opt) => {
                    const on = allowedTools.includes(opt.id);
                    return (
                      <label key={opt.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface border border-line cursor-pointer text-ink">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => setAllowedTools((p) => (e.target.checked ? [...p, opt.id] : p.filter((x) => x !== opt.id)))}
                          className="accent-[var(--brand-purple)]"
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowFriendRequest}
                    onChange={(e) => setAllowFriendRequest(e.target.checked)}
                    className="accent-[var(--brand-purple)]"
                  />
                  <UserCheck className="w-3.5 h-3.5 text-brand" />
                  允许经我授权后与外部真人/数字员工双确认加好友
                </label>
                <input
                  value={approvalRedlines}
                  onChange={(e) => setApprovalRedlines(e.target.value)}
                  placeholder="审批红线说明..."
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                />
              </div>

              {/* Section 5: 成长轨迹 */}
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-2">
                <div className="font-bold text-ink flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-brand" /> 5. 成长轨迹与进化说明
                </div>
                <p className="text-[11px] text-muted">
                  后续成长建议将由轻量进化实验室自动复盘生成、经沙箱 A/B 对比并由主人确认采纳生效（随时可回滚）。
                </p>
                <input
                  value={evolutionNotes}
                  onChange={(e) => setEvolutionNotes(e.target.value)}
                  placeholder="记录本阶段迭代目标（选填）..."
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-line text-ink"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-line flex justify-end gap-2 shrink-0 bg-panel">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-1.5 rounded-xl border border-line text-xs text-muted cursor-pointer">
                取消
              </button>
              <button type="submit" disabled={saving} className="px-5 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {saving ? '保存中...' : editing ? '保存设定' : '确认创建'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
