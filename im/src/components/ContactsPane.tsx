import React, { useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { imApi, type AuthMe } from '../lib/imApi';
import { UserAvatar } from './UserAvatar';
import { BotRoleAvatar } from './BotRoleAvatar';

export const ContactsPane: React.FC<{
  me: AuthMe;
  onOpenChannel: (ch: any) => void;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, onOpenChannel, onToast }) => {
  const [sub, setSub] = useState<'org' | 'friends' | 'search'>('org');
  const [orgUsers, setOrgUsers] = useState<any[]>([]);
  const [orgBots, setOrgBots] = useState<any[]>([]);
  const [tenantName, setTenantName] = useState('');
  const [allowCross, setAllowCross] = useState(false);
  const [friends, setFriends] = useState<any[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchUsers, setSearchUsers] = useState<any[]>([]);
  const [searchBots, setSearchBots] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  // Create group modal
  const [groupModal, setGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selUsers, setSelUsers] = useState<string[]>([]);
  const [selBots, setSelBots] = useState<string[]>([]);

  const load = async () => {
    try {
      const [org, frd] = await Promise.all([imApi.orgContacts(), imApi.listFriends()]);
      setOrgUsers(org.users || []);
      setOrgBots(org.bots || []);
      setTenantName(org.tenant_name || me.tenant_name);
      setAllowCross(Boolean(org.allow_cross_tenant_social));
      setFriends(frd.items || []);
    } catch (err: any) {
      onToast(err?.message || '加载通讯录失败', false);
    }
  };

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGroupModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenDm = async (targetType: 'user' | 'bot', targetId: string) => {
    try {
      const res = await imApi.openDm(targetType, targetId);
      onOpenChannel(res.item);
    } catch (err: any) {
      onToast(err?.message || '发起私聊失败', false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    setSearching(true);
    try {
      const res = await imApi.searchContacts(searchQ.trim());
      setSearchUsers(res.users || []);
      setSearchBots(res.bots || []);
      setAllowCross(Boolean(res.allow_cross_tenant_social));
    } catch (err: any) {
      onToast(err?.message || '搜索失败', false);
    } finally {
      setSearching(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    try {
      const res = await imApi.createChannel({
        name: groupName.trim(),
        description: groupDesc.trim(),
        member_ids: selUsers,
        bot_ids: selBots,
      });
      setGroupModal(false);
      setGroupName('');
      setGroupDesc('');
      setSelUsers([]);
      setSelBots([]);
      onToast(`已创建协作群「${res.item.name}」`);
      onOpenChannel(res.item);
    } catch (err: any) {
      onToast(err?.message || '建群失败', false);
    }
  };

  const pendingIncoming = friends.filter((f) => f.status === 'pending' && f.can_decide);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      <header className="h-14 px-5 border-b border-line flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-bold text-ink">通讯录与关系边界</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSub('org')}
              className={`px-3 py-1 rounded-full cursor-pointer ${sub === 'org' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted'}`}
            >
              企业通讯录 ({orgUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setSub('friends')}
              className={`px-3 py-1 rounded-full cursor-pointer inline-flex items-center gap-1 ${sub === 'friends' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted'}`}
            >
              好友与申请
              {pendingIncoming.length > 0 && (
                <span className="px-1.5 rounded-full bg-brand text-white text-[10px]">{pendingIncoming.length}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSub('search')}
              className={`px-3 py-1 rounded-full cursor-pointer ${sub === 'search' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted'}`}
            >
              按 Argi ID 找人
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setGroupModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 发起群聊
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {sub === 'org' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-brand" /> {tenantName} · 同企同事（免验证直达私聊）
                </div>
                <span className="text-[11px] text-muted font-mono">我的 Argi ID：{me.argi_id}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {orgUsers.map((u) => (
                  <div key={u.id} className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar name={u.display_name || u.username} avatarUrl={u.avatar_url} avatarColor={u.avatar_color} size={38} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate flex items-center gap-1.5">
                          {u.display_name || u.username}
                          {u.id === me.user_id && <span className="text-[10px] px-1.5 rounded bg-brand-soft text-brand">我</span>}
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          {u.department || u.role_title || '企业成员'} · <span className="font-mono">{u.argi_id}</span>
                        </div>
                      </div>
                    </div>
                    {u.id !== me.user_id && (
                      <button
                        type="button"
                        onClick={() => handleOpenDm('user', u.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-surface border border-line text-xs font-medium text-ink hover:border-brand hover:text-brand inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> 私聊
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-brand" /> 企业与个人数字员工（点击即刻 1v1 协同）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {orgBots.map((b) => (
                  <div key={b.id} className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={38} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">{b.name}</div>
                        <div className="text-[11px] text-muted truncate">
                          @{b.handle} · {b.role_title || '数字员工'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenDm('bot', b.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-brand-soft text-brand text-xs font-semibold hover:bg-brand hover:text-white transition cursor-pointer shrink-0"
                    >
                      对话
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {sub === 'friends' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-panel border border-line text-xs text-muted flex items-center justify-between">
              <span>
                <b className="text-ink">安全双确认边界</b>：跨企加好友及数字员工互联必须由本人或数字员工归属主人明确确认。
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${allowCross ? 'bg-emerald-500/15 text-emerald-600' : 'bg-surface border border-line text-muted'}`}>
                跨企社交：{allowCross ? '已开放' : '默认关闭'}
              </span>
            </div>

            {friends.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted">暂无外部好友或数字员工互联申请记录</div>
            ) : (
              <div className="space-y-2.5">
                {friends.map((f) => {
                  const isRequester = f.initiator_user_id === me.user_id;
                  const other = isRequester ? f.target_info : f.requester_info;
                  return (
                    <div key={f.id} className="p-4 rounded-2xl bg-panel border border-line flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {other?.type === 'bot' ? (
                          <BotRoleAvatar handle={other.id} name={other.name} color={other.avatar_color} size={38} />
                        ) : (
                          <UserAvatar name={other?.name || '联系人'} avatarUrl={other?.avatar_url} avatarColor={other?.avatar_color} size={38} />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink flex items-center gap-2 flex-wrap">
                            <span>{f.requester_info?.name} → {f.target_info?.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                f.status === 'accepted'
                                  ? 'bg-emerald-500/15 text-emerald-600'
                                  : f.status === 'pending'
                                    ? 'bg-amber-500/15 text-amber-600'
                                    : 'bg-surface text-muted'
                              }`}
                            >
                              {f.status === 'accepted' ? '已建立好友/互联' : f.status === 'pending' ? '待双确认' : f.status === 'rejected' ? '已拒绝' : f.status === 'blocked' ? '已拉黑' : '已撤销'}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            {f.note || '申请建立协作联系'} · 已发招呼 {f.greeting_count || 0}/3
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {f.can_decide && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await imApi.decideFriend(f.id, 'accept');
                                onToast('已通过双确认申请');
                                await load();
                              }}
                              className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> 同意
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await imApi.decideFriend(f.id, 'reject');
                                onToast('已拒绝申请');
                                await load();
                              }}
                              className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-muted hover:text-ink cursor-pointer"
                            >
                              拒绝
                            </button>
                          </>
                        )}
                        {f.status === 'accepted' && other && (
                          <button
                            type="button"
                            onClick={() => handleOpenDm(other.type === 'bot' ? 'bot' : 'user', other.id)}
                            className="px-3 py-1.5 rounded-xl bg-brand-soft text-brand text-xs font-semibold cursor-pointer"
                          >
                            发消息
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {sub === 'search' && (
          <div className="max-w-2xl space-y-4">
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="输入精确 Argi ID（如 argi_demo_member）或同企同事姓名"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-panel border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-5 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
              >
                搜索
              </button>
            </form>
            <div className="text-[11px] text-muted flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-brand" />
              {allowCross
                ? '已开启跨企业 Argi ID 发现（默认隐藏对方手机号与组织架构，未加好友最多发 3 条招呼）。'
                : '当前空间默认仅允许搜索本企业成员；如需跨企业加好友，需由管理员在后台开启跨企社交开关。'}
            </div>

            {searchUsers.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted">匹配用户</div>
                {searchUsers.map((u) => (
                  <div key={u.id} className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar name={u.display_name} avatarUrl={u.avatar_url} avatarColor={u.avatar_color} size={36} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink">{u.display_name}</div>
                        <div className="text-[11px] text-muted font-mono">
                          {u.argi_id} · {u.same_tenant ? '同企业' : '外部联系人'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!u.same_tenant && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await imApi.requestFriend({ target_type: 'user', target_id: u.id, note: '通过 Argi ID 添加好友' });
                              onToast('已发送好友申请');
                              await load();
                            } catch (err: any) {
                              onToast(err?.message || '申请失败', false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> 加好友
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenDm('user', u.id)}
                        className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink hover:border-brand cursor-pointer"
                      >
                        {u.same_tenant ? '私聊' : '打招呼'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {searchBots.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted">匹配数字员工</div>
                {searchBots.map((b) => (
                  <div key={b.id} className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={36} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink">{b.name}</div>
                        <div className="text-[11px] text-muted">@{b.handle} · {b.role_title}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.allow_friend_request && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await imApi.requestFriend({ target_type: 'bot', target_id: b.id, note: '申请授权连接数字员工' });
                              onToast('已向该数字员工归属主人发送双确认申请');
                              await load();
                            } catch (err: any) {
                              onToast(err?.message || '申请失败', false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
                        >
                          申请互联
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenDm('bot', b.id)}
                        className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink hover:border-brand cursor-pointer"
                      >
                        体验对话
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: 发起新群聊 */}
      {groupModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateGroup} className="w-full max-w-lg rounded-2xl bg-surface border border-line shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <Users className="w-4 h-4 text-brand" /> 发起人机协作群聊
              </h3>
              <button type="button" onClick={() => setGroupModal(false)} className="text-muted hover:text-ink cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">群聊名称 *</label>
                <input
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="例如：电商双十二项目冲刺群"
                  className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">群简介</label>
                <input
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="说明本群协作目标..."
                  className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">勾选同事加入群聊</label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {orgUsers.filter((u) => u.id !== me.user_id).map((u) => {
                    const on = selUsers.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelUsers((p) => (on ? p.filter((x) => x !== u.id) : [...p, u.id]))}
                        className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                          on ? 'bg-brand text-white border-brand' : 'bg-panel border-line text-ink'
                        }`}
                      >
                        {u.display_name || u.username}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">拉入数字员工（默认全选内置角色）</label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {orgBots.map((b) => {
                    const on = selBots.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelBots((p) => (on ? p.filter((x) => x !== b.id) : [...p, b.id]))}
                        className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                          on ? 'bg-brand text-white border-brand' : 'bg-panel border-line text-ink'
                        }`}
                      >
                        @{b.handle} {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setGroupModal(false)} className="px-3.5 py-1.5 rounded-xl border border-line text-xs text-muted cursor-pointer">
                取消
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer">
                创建群聊
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
