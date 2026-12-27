import React, { useEffect, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, FileText, RefreshCw, Users, XCircle } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, SectionHeader } from './UiKit';

type OpsTab = 'circles' | 'events' | 'submissions';

export const CommunityOpsSection: React.FC<{
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ scopeTenant, onToast }) => {
  const [tab, setTab] = useState<OpsTab>('circles');
  const [circles, setCircles] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [cRes, eRes, sRes] = await Promise.all([
        adminApi.listCommunityCircles(),
        adminApi.listCommunityEvents(),
        adminApi.listCommunitySubmissions(),
      ]);
      setCircles(cRes.items || []);
      setEvents(eRes.items || []);
      setSubs(sRes.items || []);
    } catch (e: any) {
      onToast(e?.message || '加载社区运营数据失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeTenant]);

  const handleCircleDecision = async (id: string, decision: 'approve' | 'reject' | 'remove') => {
    setBusyId(id);
    try {
      await adminApi.decideCommunityCircle(id, decision);
      onToast(decision === 'approve' ? '已审核通过并自动拉入 Argi IM 圈子群' : decision === 'reject' ? '已拒绝入圈申请' : '已移出圈子成员');
      await load();
    } catch (e: any) {
      onToast(e?.message || '操作失败', false);
    } finally {
      setBusyId('');
    }
  };

  const handleEventStatus = async (id: string, status: 'checked_in' | 'cancelled') => {
    setBusyId(id);
    try {
      await adminApi.updateCommunityEvent(id, status);
      onToast(status === 'checked_in' ? '已确认签到' : '已取消该活动报名');
      await load();
    } catch (e: any) {
      onToast(e?.message || '操作失败', false);
    } finally {
      setBusyId('');
    }
  };

  const handleSubDecision = async (id: string, decision: 'approve' | 'reject', publishToCms = false) => {
    setBusyId(id);
    try {
      const res = await adminApi.decideCommunitySubmission(id, decision, publishToCms);
      onToast(
        decision === 'approve'
          ? res.published_cms_id
            ? `已通过并自动发布至社区 CMS（${res.published_cms_id}）`
            : '已审核通过'
          : '已驳回该提交',
      );
      await load();
    } catch (e: any) {
      onToast(e?.message || '审核失败', false);
    } finally {
      setBusyId('');
    }
  };

  const pendingCircles = circles.filter((c) => c.status === 'pending').length;
  const activeEvents = events.filter((e) => e.status === 'registered').length;
  const pendingSubs = subs.filter((s) => s.status === 'pending').length;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="社区运营受理（活动 / 圈子 / 投稿）"
        subtitle="阿吉社区真实入库业务队列：圈子审批通过后自动同步拉入 Argi IM 主群，知识投稿支持一键审核发布至公开 CMS"
        actions={
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink hover:border-brand cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('circles')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === 'circles' ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-ink hover:border-brand'
          }`}
        >
          <Users className="w-3.5 h-3.5" /> 圈子成员与审核 ({circles.length}{pendingCircles ? ` · ${pendingCircles} 待审` : ''})
        </button>
        <button
          type="button"
          onClick={() => setTab('events')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === 'events' ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-ink hover:border-brand'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" /> 活动报名与签到 ({events.length}{activeEvents ? ` · ${activeEvents} 待签` : ''})
        </button>
        <button
          type="button"
          onClick={() => setTab('submissions')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === 'submissions' ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-ink hover:border-brand'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> 社区投稿与申请 ({subs.length}{pendingSubs ? ` · ${pendingSubs} 待审` : ''})
        </button>
      </div>

      {tab === 'circles' && (
        <Card title="圈子加入申请与成员台账" subtitle="审核通过自动拉入该圈子对应的 Argi IM 主群并向用户发送站内通知">
          {circles.length === 0 ? (
            <EmptyState text="暂无圈子申请或成员记录：用户在阿吉社区申请或加入圈子后将实时显示在这里" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="py-2 pr-3">成员</th>
                    <th className="py-2 pr-3">圈子</th>
                    <th className="py-2 pr-3">申请说明</th>
                    <th className="py-2 pr-3">状态</th>
                    <th className="py-2 pr-3">更新时间</th>
                    <th className="py-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {circles.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-medium text-ink">{c.display_name || c.username}</td>
                      <td className="py-2.5 pr-3 text-ink">
                        <div>{c.circle_title || c.circle_slug}</div>
                        <div className="text-[10px] text-muted">{c.im_channel_id ? `IM群 ${c.im_channel_id}` : c.im_group_title}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-muted max-w-xs truncate">{c.apply_note || '—'}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={c.status === 'member' ? 'green' : c.status === 'pending' ? 'amber' : 'default'}>
                          {c.status === 'member' ? '正式成员' : c.status === 'pending' ? '待审核' : c.status === 'rejected' ? '已拒绝' : '已退出'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-muted">{formatTime(c.updated_at)}</td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        {c.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => handleCircleDecision(c.id, 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              通过并拉群
                            </button>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => handleCircleDecision(c.id, 'reject')}
                              className="px-2.5 py-1 rounded-lg border border-line text-red-600 cursor-pointer disabled:opacity-50"
                            >
                              拒绝
                            </button>
                          </>
                        )}
                        {c.status === 'member' && (
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => handleCircleDecision(c.id, 'remove')}
                            className="px-2.5 py-1 rounded-lg border border-line text-muted hover:text-red-600 cursor-pointer disabled:opacity-50"
                          >
                            移出
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'events' && (
        <Card title="社区活动报名与票号台账" subtitle="真实持久化报名记录、票号核验与现场签到">
          {events.length === 0 ? (
            <EmptyState text="暂无活动报名记录：用户在社区活动详情提交报名后将自动入库" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="py-2 pr-3">票号</th>
                    <th className="py-2 pr-3">活动</th>
                    <th className="py-2 pr-3">报名人 / 电话</th>
                    <th className="py-2 pr-3">费用</th>
                    <th className="py-2 pr-3">状态</th>
                    <th className="py-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {events.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-brand">{e.ticket_code}</td>
                      <td className="py-2.5 pr-3 text-ink">
                        <div className="font-medium">{e.event_title}</div>
                        <div className="text-[10px] text-muted">{e.event_when} · {e.event_where}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-ink">
                        {e.attendee_name} <span className="text-muted">({e.attendee_phone})</span>
                      </td>
                      <td className="py-2.5 pr-3 text-muted">{e.price_text || '免费'} ({e.payment_status})</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={e.status === 'checked_in' ? 'green' : e.status === 'registered' ? 'blue' : 'default'}>
                          {e.status === 'checked_in' ? '已签到' : e.status === 'registered' ? '已报名' : '已取消'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        {e.status === 'registered' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === e.id}
                              onClick={() => handleEventStatus(e.id, 'checked_in')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" /> 核验签到
                            </button>
                            <button
                              type="button"
                              disabled={busyId === e.id}
                              onClick={() => handleEventStatus(e.id, 'cancelled')}
                              className="px-2.5 py-1 rounded-lg border border-line text-muted hover:text-red-600 cursor-pointer disabled:opacity-50"
                            >
                              取消
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'submissions' && (
        <Card title="社区投稿与各类合作/活动申请" subtitle="支持运营审核与一键发布为社区公开 CMS 文章">
          {subs.length === 0 ? (
            <EmptyState text="暂无社区投稿或申请：用户在社区提交知识投稿、办活动/建圈子/讲师/OPC 申请后将显示在这里" />
          ) : (
            <div className="space-y-3">
              {subs.map((s) => (
                <div key={s.id} className="p-4 rounded-2xl bg-panel border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-muted">{s.id}</span>
                      <Badge tone="blue">{s.category}</Badge>
                      <Badge tone={s.status === 'approved' ? 'green' : s.status === 'pending' ? 'amber' : 'default'}>
                        {s.status === 'approved' ? '已通过' : s.status === 'pending' ? '待审核' : s.status === 'rejected' ? '已驳回' : '已撤回'}
                      </Badge>
                      {s.published_cms_id && <Badge tone="green">CMS {s.published_cms_id}</Badge>}
                    </div>
                    <div className="text-sm font-bold text-ink">{s.title}</div>
                    <div className="text-[11px] text-muted">
                      提交人：{s.username} · 路由：{s.form_route} · {formatTime(s.created_at)}
                    </div>
                  </div>
                  {s.status === 'pending' && (
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleSubDecision(s.id, 'approve', true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> 通过并发布 CMS
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleSubDecision(s.id, 'approve', false)}
                        className="px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs text-ink cursor-pointer disabled:opacity-50"
                      >
                        仅通过
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleSubDecision(s.id, 'reject', false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-line text-xs text-red-600 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> 驳回
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
