import { useEffect, useState } from 'react';
import { adminApi, type SolutionRequest } from '../lib/adminApi';
import { Badge, Card, formatTime, SectionHeader } from './UiKit';

const labels = { pending: '待受理', processing: '处理中', completed: '已完成', withdrawn: '已撤回' };
const fields = {
  name: '称呼或提供方', contact: '联系方式', source: '预约来源', title: '方案名称', description: '需求或方案介绍',
  budget: '预算范围', industry: '应用行业', material: '资料链接', models: '使用的模型和工具', how: '提交方式',
};
const button = 'inline-flex items-center justify-center px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ';
const primary = button + 'bg-brand text-white dark:bg-violet-600';
const secondary = button + 'border border-line bg-surface hover:bg-subtle';

function RequestCard({ item, busy, onUpdate }: {
  item: SolutionRequest;
  busy: boolean;
  onUpdate: (item: SolutionRequest, reply: string) => void;
}) {
  const [reply, setReply] = useState('');
  return (
    <Card title={item.kind === 'consult' ? '方案咨询' : '方案合作'}
      subtitle={`提交于 ${formatTime(item.created_at)} · 更新于 ${formatTime(item.updated_at)}`}
      right={<Badge tone={item.status === 'pending' ? 'amber' : 'default'}>{labels[item.status]}</Badge>}>
      <p className="text-muted break-all">受理单号 {item.id} · 租户 {item.tenant_id}</p>
      {item.status !== 'withdrawn' && (
        <dl className="grid grid-cols-[7rem_1fr] gap-y-2 pt-4">
          {Object.entries(fields).map(([k, label]) => item.details[k] ? (
            <div className="contents" key={k}>
              <dt className="text-muted">{label}</dt>
              <dd data-no-i18n="true" translate="no" className="whitespace-pre-wrap break-all">{item.details[k]}</dd>
            </div>
          ) : null)}
        </dl>
      )}
      {item.reply && <p className="pt-3 whitespace-pre-wrap break-all">处理结果　<span data-no-i18n="true">{item.reply}</span></p>}
      {item.status === 'pending' && (
        <button className={primary + ' mt-4'} disabled={busy} onClick={() => onUpdate(item, '')}>开始处理</button>
      )}
      {item.status === 'processing' && (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); onUpdate(item, reply.trim()); }}>
          <label>
            处理结果（提交人可见）
            <textarea required maxLength={1000} rows={3} value={reply} disabled={busy}
              onChange={(e) => setReply(e.target.value)}
              placeholder="说明处理结果或后续安排，请勿填写内部备注"
              className="block w-full p-3 mt-2 mb-3 border border-line bg-panel rounded-xl" />
          </label>
          <button type="submit" className={primary} disabled={busy || !reply.trim()}>回复并完成</button>
        </form>
      )}
    </Card>
  );
}

export function SolutionRequestsSection() {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<{ items: SolutionRequest[]; has_more: boolean }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setData(undefined);
    setError('');
    adminApi.solutionRequests(page * 20, controller.signal)
      .then((res) => {
        if (!Array.isArray(res.items)) throw new Error('受理数据格式异常，请重试');
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message || '读取失败，请重试'); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [page, revision]);

  async function update(item: SolutionRequest, reply: string) {
    const status = item.status === 'pending' ? 'processing' : 'completed';
    setBusy(true);
    setError('');
    try {
      const result = await adminApi.handleSolutionRequest(item.id, status, reply);
      if (result.item?.status !== status || result.item.id !== item.id) throw new Error('状态更新未确认，请刷新核对');
      setData((current) => current && {
        ...current, items: current.items.map((row) => row.id === item.id ? result.item : row),
      });
    } catch (err: any) {
      if (err.status === 409 || err.status === 404) setData(undefined);
      setError(err.message || '处理失败，请刷新后重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="text-xs text-ink">
      <SectionHeader title="方案受理" subtitle="按提交时间倒序排列。联系方式和材料只用于处理本次请求。"
        actions={<button className={secondary} disabled={busy} onClick={() => setRevision((n) => n + 1)}>刷新</button>} />
      {error && <p role="alert" className="mb-4 text-red-700 dark:text-red-300">{error}</p>}
      {!data && busy && <p role="status">加载中…</p>}
      {data?.items.length === 0 && <Card>当前范围暂无受理记录。</Card>}
      <div className="grid gap-4">
        {data?.items.map((item) => <RequestCard key={item.id} item={item} busy={busy} onUpdate={update} />)}
      </div>
      {(page > 0 || data?.has_more) && (
        <div className="mt-4 flex items-center gap-2">
          <button className={secondary} disabled={busy || page === 0} onClick={() => setPage(page - 1)}>上一页</button>
          <button className={secondary} disabled={busy || !data?.has_more} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      )}
    </section>
  );
}
