import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BadgeCheck,
  Bot,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  FileText,
  HardHat,
  Loader2,
  Package,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  TriangleAlert,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { DemoDeliverable, DemoSku, PackDemoState, WorkOrder } from './api';
import { attention, isOrder, money, priority, recommended, recordId, units, type BusinessData } from './demoData';
import { dateTime } from './ui';

type Row = DemoSku | WorkOrder;
type Props = {
  demo: PackDemoState;
  data: BusinessData;
  scope: string;
  tab: string;
  query: string;
  onSelect: (id: string) => void;
  onTask: (id: string) => void;
  onDraft: (workflow: string, source: string) => void;
  onWorkflow: (source: string) => void;
  onClear: () => void;
};
export const actionStyle =
  'rounded-lg bg-accent text-surface inline-flex gap-1.5 items-center justify-center text-xs font-medium px-3.5 py-2 hover:opacity-90 transition';
const linkStyle = 'text-brand text-xs font-medium hover:underline';
const frame = 'bg-surface rounded-lg border border-line min-w-0 overflow-hidden';
const status = {
  low_stock: '库存偏低',
  sales_drop: '销量下滑',
  high_refund: '退款偏高',
  insufficient_data: '待核对',
  healthy: '正常',
  材料未齐: '材料未齐',
  待验收: '待验收',
  施工中: '施工中',
  已验收: '已验收',
};
const tones = {
  error: 'bg-red-500/8 text-red-700 dark:text-red-300 border border-red-500/20',
  warn: 'bg-amber-500/8 text-amber-700 dark:text-amber-300 border border-amber-500/20',
  success: 'bg-emerald-500/8 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20',
  info: 'text-muted bg-subtle border border-line',
};
const actions: Record<string, string> = {
  'engineering-material': '起草催料单',
  'engineering-progress': '起草进度简报',
  'engineering-order': '起草工单',
  'engineering-acceptance': '起草验收申请',
  'engineering-archive': '起草归档清单',
  'sku-replenishment': '起草补货申请',
  sales_drop_diagnosis: '诊断与营销方案',
  short_video_pack: '生成 3 版短视频脚本',
};
const pending = (d: DemoDeliverable) => d.status === 'WAITING_APPROVAL' || (d.status === 'REJECTED' && d.can_revise);
const taskNames = { WAITING_APPROVAL: '待审批', REJECTED: '已驳回', APPROVED: '已批准', INVALIDATED: '已失效' };
const tableTitles: Record<string, string> = {
  projects: '项目与合同',
  drawings: '图纸与预算',
  materials: '材料与采购',
  acceptance: '质量验收',
  settlement: '已验收工程量核对',
  stock: '库存与补货',
  marketing: '内容与素材',
  library: '关联资料',
  assistant: '业务对象',
};

function Kpis({ data, engineering, open }: { data: BusinessData; engineering: boolean; open: (id: string) => void }) {
  const destinations: Record<string, string> = {
    net_sales: 'orders',
    margin: 'finance',
    refund_rate: 'orders',
    alert_skus: 'stock',
    orders: 'construction',
    accepted: 'acceptance',
    pending: 'acceptance',
    blocked: 'materials',
  };
  const icons = engineering
    ? [ClipboardList, BadgeCheck, ScanLine, TriangleAlert]
    : [ChartNoAxesCombined, Wallet, RotateCcw, TriangleAlert];
  return (
    <section className={frame + ' grid grid-cols-2 lg:grid-cols-4'} aria-label="关键指标">
      {data.kpis.map((k, i) => {
        const Icon = icons[i] || ChartNoAxesCombined;
        return (
          <button
            key={k.id}
            onClick={() => open(destinations[k.id])}
            className={
              'text-left hover:bg-panel/70 px-4 py-3.5 sm:px-5 sm:py-4 space-y-1 transition lg:border-l border-line first:border-none ' +
              (i % 2 ? 'border-l' : '') + (i >= 2 ? ' border-t lg:border-t-0' : '')
            }
          >
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <Icon size={13} className="text-muted shrink-0" />
              <span>{k.label}</span>
            </div>
            <p className="text-xl lg:text-2xl font-semibold tracking-tight tabular-nums text-ink">{k.value}</p>
            <p className="text-[11px] text-muted">{k.sub}</p>
          </button>
        );
      })}
    </section>
  );
}

function TaskTable({
  items,
  open,
  all,
  heading,
}: {
  heading: string;
  items: DemoDeliverable[];
  open: (id: string) => void;
  all: () => void;
}) {
  return (
    <section className={frame}>
      <div className="flex justify-between p-4 items-center gap-2">
        <h2 className="font-semibold text-sm">
          {heading} <span className="text-muted text-xs font-normal">{items.length} 项</span>
        </h2>
        <button className={linkStyle} onClick={all}>
          全部任务 →
        </button>
      </div>
      <table className="industry-table">
        <thead>
          <tr>
            <th>任务名称</th>
            <th className="hidden sm:table-cell">关联对象</th>
            <th className="hidden md:table-cell">更新时间</th>
            <th>状态</th>
            <th className="row-action">操作</th>
          </tr>
        </thead>
        <tbody>
          {(heading === '待办事项' ? items.slice(0, 5) : items).map((d) => (
            <tr key={d.id} className="cursor-pointer" onClick={() => open(d.id)}>
              <td>
                <strong className="font-medium">{d.title.replace('【体验样例】', '')}</strong>
                <small>
                  {d.id} · v{d.revision}
                </small>
              </td>
              <td className="hidden sm:table-cell max-w-56">{d.sku_name}</td>
              <td className="hidden md:table-cell">{dateTime(d.updated_at)}</td>
              <td>
                <span className={'status ' + (d.status === 'APPROVED' ? tones.success : tones.warn)}>
                  {taskNames[d.status]}
                </span>
              </td>
              <td className="row-action">
                <button className={linkStyle} aria-label={'查看任务 ' + d.title}>
                  查看
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <p className="text-muted text-center py-5 text-xs">当前范围暂无记录</p>}
    </section>
  );
}

function DataDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="industry-drawer ml-auto! right-0 left-auto w-[min(480px,100vw)]"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="min-h-full">
        <div className="sticky top-0 z-10 flex justify-between items-center p-5 bg-surface border-b border-line">
          <h2 className="font-semibold">{title}</h2>
          <button aria-label="关闭详情" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <div className="p-5 space-y-5">{children}</div>
      </div>
    </dialog>
  );
}

function OrderTable({ orders, open }: { orders: BusinessData['orders']; open: (id: string) => void }) {
  return (
    <section className={frame}>
      <h2 className="p-4 text-sm font-semibold">近 7 日订单流水 · {orders.length} 笔</h2>
      <div className="overflow-x-auto">
        <table className="industry-table whitespace-nowrap">
          <thead>
            <tr>
              {['订单号', '渠道店铺', 'SKU', '数量', '销售净额', '退款额', '贡献毛利', '内容归因', '状态'].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.order_id}>
                <td>
                  <button className={linkStyle} onClick={() => open(o.sku_id)}>
                    {o.order_id}
                  </button>
                </td>
                <td>{o.channel}</td>
                <td>{o.sku_id}</td>
                <td>{o.qty}</td>
                <td>{money(o.net_cny)}</td>
                <td>{money(o.refund_cny)}</td>
                <td>{money(o.margin_cny)}</td>
                <td>{o.attribution}</td>
                <td>{o.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Column = { title: string; value: (r: Row) => ReactNode; hide?: boolean };
function columns(tab: string, engineering: boolean, data: BusinessData): Column[] {
  if (engineering) {
    const fields: Record<string, [string, (r: WorkOrder) => ReactNode][]> = {
      projects: [
        ['项目名称', (r) => r.project_name],
        ['合同编号', (r) => r.contract],
      ],
      drawings: [
        ['预算', (r) => money(r.budget_cny)],
        ['图纸版本', (r) => r.drawing],
        ['工程量清单', (r) => r.boq],
      ],
      materials: [
        ['材料情况', (r) => r.material],
        ['负责班组', (r) => r.team],
      ],
      acceptance: [
        ['验收量', (r) => units(r.accepted_qty, r.unit)],
        ['已报工', (r) => units(r.reported_qty, r.unit)],
        ['班组', (r) => r.team],
      ],
      settlement: [
        ['验收量', (r) => units(r.accepted_qty, r.unit)],
        ['工单预算', (r) => money(r.budget_cny)],
        ['合同编号', (r) => r.contract],
      ],
      library: [
        ['图纸版本', (r) => r.drawing],
        ['合同编号', (r) => r.contract],
        ['工程量清单', (r) => r.boq],
      ],
    };
    const cols = fields[tab] || [
      ['计划量', (r) => units(r.planned_qty, r.unit)],
      ['班组', (r) => r.team],
      ['已报工', (r) => units(r.reported_qty, r.unit)],
    ];
    return cols.map(([title, get], i) => ({ title, value: (r) => get(r as WorkOrder), hide: i > 0 }));
  }
  const stock = tab === 'stock';
  if (tab === 'library' || tab === 'marketing')
    return [
      { title: '素材清单', value: (r) => (r as DemoSku).fact_card.assets_ready.length + ' 项' },
      { title: '已核实卖点', value: (r) => (r as DemoSku).fact_card.verified_claims.length + ' 条', hide: true },
    ];
  return [
    { title: '销量', value: (r) => units(data.orderTotals(r as DemoSku).qty), hide: true },
    stock
      ? { title: '可售天数', value: (r) => units((r as DemoSku).dos_days, '天') }
      : { title: '净销售额', value: (r) => money(data.orderTotals(r as DemoSku).net) },
    tab === 'finance'
      ? { title: '贡献毛利', value: (r) => money(data.orderTotals(r as DemoSku).margin), hide: true }
      : { title: '库存', value: (r) => units((r as DemoSku).stock_qty), hide: true },
  ];
}

function EngineeringDrawingsUploadCard({ scope }: { scope: string }) {
  const [files, setFiles] = useState<Array<{ name: string; path: string; size?: number; mtime?: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saveToKb, setSaveToKb] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await api.listFiles('engineering_drawings');
      setFiles((res.items || []).filter((f: any) => f.type !== 'dir'));
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleUpload = async (picked: File[]) => {
    const valid = picked.filter(Boolean).slice(0, 6);
    if (!valid.length) return;
    setUploading(true);
    setNotice('');
    try {
      const names: string[] = [];
      for (const f of valid) {
        const res = await api.uploadFile(f, 'engineering_drawings', saveToKb);
        names.push(res.file.name || f.name);
      }
      setNotice(`已提交 ${names.length} 份工程资料（${names.join('、')}）${saveToKb ? '并同步入知识库' : ''}`);
      await refresh();
    } catch (e: any) {
      setNotice(e?.message || '上传资料失败，请重试');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (path: string) => {
    try {
      await api.deleteFile(path);
      await refresh();
    } catch {
      /* ignore */
    }
  };

  const sendToGroupAi = (file: { name: string; path: string }) => {
    window.dispatchEvent(
      new CustomEvent('argi:industry-im-send', {
        detail: {
          text: `请帮我审阅刚提交的工程资料「${file.name}」${scope ? `（范围：${scope}）` : ''}：提取关键工程量、预算/规格要点，指出可能的缺项或风险，并给出下一步执行建议。`,
          fileRefs: [file.path],
        },
      }),
    );
  };

  return (
    <section
      className={frame + ' p-4 sm:p-5 space-y-3.5'}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        if (dropped.length) void handleUpload(dropped);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Upload size={15} className="text-brand" /> 图纸与预算资料提交
          </h2>
          <p className="text-[11px] text-muted mt-0.5">
            支持 PDF / Excel 工程量清单 / Word / 现场图片上传并即时由右侧 AI 协作群解析核对；CAD（.dwg/.dxf）与 BIM（.ifc）支持归档留痕，自动转 BIM 精准算量将在下一阶段接入专业引擎。
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveToKb}
              onChange={(e) => setSaveToKb(e.target.checked)}
              className="accent-brand"
            />
            同步入知识库
          </label>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,.dwg,.dxf,.ifc"
            className="hidden"
            onChange={(e) => {
              const list = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              if (list.length) void handleUpload(list);
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className={actionStyle + ' cursor-pointer disabled:opacity-50'}
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? '正在提交…' : '上传图纸 / 预算资料'}
          </button>
        </div>
      </div>

      {dragging && (
        <div className="rounded-lg border-2 border-dashed border-brand bg-brand-soft/40 py-4 text-center text-xs text-brand font-medium">
          松开鼠标即可上传工程图纸、清单或预算文件
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-brand/25 bg-brand-soft/50 px-3 py-2 text-xs text-brand flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X size={13} />
          </button>
        </div>
      )}

      {loading && files.length === 0 ? (
        <div className="text-xs text-muted py-2 flex items-center gap-1.5">
          <Loader2 size={13} className="animate-spin" /> 正在读取已提交资料…
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-panel/50 px-4 py-3 text-xs text-muted flex items-center justify-between gap-2">
          <span>暂未提交自定义图纸或预算清单，可将文件拖拽到此处或点击右上角按钮提交。</span>
        </div>
      ) : (
        <div className="divide-y divide-line border border-line rounded-lg bg-panel/40">
          {files.map((f) => (
            <div key={f.path} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileText size={14} className="text-brand shrink-0" />
                <span className="font-medium text-ink truncate max-w-[260px] sm:max-w-[360px]" title={f.name}>
                  {f.name}
                </span>
                {typeof f.size === 'number' && (
                  <span className="text-[11px] text-muted tabular-nums shrink-0">
                    {f.size >= 1024 * 1024
                      ? `${(f.size / 1024 / 1024).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => sendToGroupAi(f)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand-soft text-brand font-medium hover:bg-brand hover:text-white transition cursor-pointer"
                >
                  <Sparkles size={12} /> 交给右侧协作群 AI 分析
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(f.path)}
                  title="删除此资料"
                  className="p-1 text-muted hover:text-red-500 cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function DemoDashboard({ demo, data, scope, tab, query, onSelect, onTask, onDraft, onWorkflow, onClear }: Props) {
  const engineering = demo.pack_slug === 'engineering';
  const [focus, setFocus] = useState('');
  const [detail, setDetail] = useState('');
  const [alerts, setAlerts] = useState(false);
  const [sort, setSort] = useState(0);
  const match = (text: string) => text.toLowerCase().includes(query.toLowerCase());
  const orders = data.orders.filter((o) => !query || match(Object.values(o).join(' ')));
  const relevant = data.rows.filter(
    (r) =>
      !query ||
      (isOrder(r)
        ? match(Object.values(r).join(' '))
        : match(r.sku_id + ' ' + r.name) || orders.some((o) => o.sku_id === r.sku_id))
  );
  const rows = relevant.filter((r) => !alerts || attention(r));
  if (sort) rows.sort((a, b) => sort * recordId(a).localeCompare(recordId(b)));
  const preferred =
    tab === 'acceptance'
      ? rows.find((r) => r.status === '待验收')
      : tab === 'settlement'
        ? rows.find((r) => r.status === '已验收')
        : rows.find(priority);
  const target = rows.find((r) => recordId(r) === focus) || preferred || rows.find(attention) || rows[0];
  const current = data.rows.find((r) => recordId(r) === detail);
  const tasks = data.tasks.filter((d) => (query ? match([d.id, d.title, d.sku_name, d.custom_note].join(' ')) : pending(d)));
  const cols = columns(tab, engineering, data);
  const view = (id: string) => {
    setFocus(id);
    setDetail(id);
  };
  const more = engineering ? 'construction' : 'facts';
  const title = tableTitles[tab] || (engineering ? '施工工单' : '商品经营');
  const showOrders = ['orders', 'finance'].includes(tab) || (query && orders.length > 0);
  function assistant(row: Row, compact = false) {
    const itemId = recordId(row);
    const workflow = tab === 'marketing' ? 'short_video_pack' : tab === 'stock' ? 'sku-replenishment' : recommended(row);
    return (
      <aside
        className={
          'min-w-0 rounded-lg p-5 flex flex-col border border-line bg-surface ' +
          (compact ? '' : 'xl:min-h-[340px]')
        }
      >
        <div className="flex items-center gap-2.5 pb-3.5 border-b border-line">
          <span className="w-8 h-8 rounded-md bg-panel border border-line text-ink flex items-center justify-center shrink-0">
            <Bot size={16} />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-sm text-ink">阿吉 · {engineering ? '项目' : '运营'}助理</h2>
            <p className="text-muted text-[11px]">{engineering ? '按项目工单生成建议' : '按全店数据生成建议'}</p>
          </div>
        </div>
        <div className="my-5 space-y-2">
          <h3 className="font-semibold text-sm text-ink">
            {isOrder(row) ? row.alert_title : row.name.split('（')[0] + (priority(row) ? '需要补货' : '')}
          </h3>
          <p className="text-[13px] text-muted leading-6">
            {!isOrder(row) && (priority(row) ? '当前库存 ' + units(row.stock_qty) + '，' : '')}
            {!isOrder(row) && row.alert_title + '。'}
            {row.alert_reason}
          </p>
          {!compact && (
            <button onClick={() => view(itemId)} className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink transition pt-1">
              <FileText size={13} />
              {itemId} · 查看依据
            </button>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-2.5 pt-2">
          {demo.can_run && (
            <button className={actionStyle} onClick={() => onDraft(workflow, itemId)}>
              <FilePenLine size={14} />
              {actions[workflow]}
            </button>
          )}
          <button className="text-xs text-muted hover:text-ink font-medium py-1 transition" onClick={() => onWorkflow(itemId)}>
            更多操作
          </button>
        </div>
      </aside>
    );
  }
  return (
    <div className="space-y-5">
      {['overview', 'finance'].includes(tab) && !query && <Kpis data={data} engineering={engineering} open={onSelect} />}
      {data.missing > 0 && ['overview', 'stock', 'finance'].includes(tab) && (
        <p
          role="status"
          className="rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-800 dark:text-amber-200 text-xs px-4 py-3"
        >
          有 {data.missing} 个商品数据不全。请打开商品详情核对缺项，缺失值不计为零。
        </p>
      )}
      {query && (
        <div className="flex justify-between text-sm bg-surface p-3 rounded-xl border border-line">
          <span>当前范围内搜索 “{query}”</span>
          <button className={linkStyle} onClick={onClear}>
            清除搜索
          </button>
        </div>
      )}
      {tab === 'settlement' && (
        <p className="text-xs text-muted">工单预算仅供参考。结算需按合同与已验收工程量另行核价，未生成财务凭证。</p>
      )}
      {showOrders && <OrderTable orders={orders} open={view} />}
      {tab === 'assistant' && (
        <section className={frame + ' divide-y divide-line'}>
          <h2 className="px-5 py-4 text-sm font-semibold">选择业务对象查看建议与依据</h2>
          {data.rows.map((row) => (
            <button
              key={recordId(row)}
              onClick={() => view(recordId(row))}
              className="w-full flex items-center gap-4 text-left px-5 py-4 hover:bg-panel"
            >
              <Bot size={16} className="text-muted shrink-0" />
              <div className="flex-1">
                <div className="font-medium text-sm">{row.alert_title}</div>
                <div className="mt-1 text-xs text-muted">
                  {row.name} · {actions[recommended(row)]}
                </div>
              </div>
              <ChevronRight size={15} />
            </button>
          ))}
          <button onClick={() => onSelect('workflows')} className={linkStyle + ' px-5 py-4'}>
            查看全部业务流程 →
          </button>
        </section>
      )}
      {tab === 'projects' && (
        <section aria-label="项目汇总" className="grid gap-4 sm:grid-cols-2">
          {Array.from(new Set(data.work.map((r) => r.project_id))).map((id) => {
            const work = data.work.filter((w) => w.project_id === id);
            return (
              <article key={id} className={frame + ' p-5 space-y-2'}>
                <h2 className="font-semibold">{work[0].project_name}</h2>
                <p className="text-xs text-muted">
                  合同 {work[0].contract} · 施工工单 {work.length} 单
                </p>
                <p className="text-sm">工单预算合计 {money(work.reduce((sum, r) => sum + r.budget_cny, 0))}</p>
                {work.map((w) => (
                  <button className="text-xs text-brand block text-left" key={w.id} onClick={() => view(w.id)}>
                    {w.name} · {w.status} →
                  </button>
                ))}
              </article>
            );
          })}
        </section>
      )}
      {engineering && (tab === 'drawings' || tab === 'library') && (
        <EngineeringDrawingsUploadCard scope={scope} />
      )}
      {!['orders', 'assistant', 'projects'].includes(tab) && (
        <div className="grid gap-5 min-[1120px]:grid-cols-[minmax(0,1fr)_clamp(274px,22vw,360px)]">
          <section className={frame + ' flex flex-col'}>
            <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 sm:px-5">
              <h2 className="text-sm font-semibold">{title}</h2>
              <div className="bg-panel rounded-lg text-xs p-1 flex gap-1">
                {['全部 ' + relevant.length, '需关注 ' + relevant.filter(attention).length].map((name, i) => (
                  <button
                    key={i}
                    aria-pressed={alerts === !!i}
                    onClick={() => setAlerts(!!i)}
                    className={
                      'px-2 py-1 rounded-md ' +
                      (alerts === !!i ? 'text-brand bg-surface font-semibold shadow-xs' : 'text-muted')
                    }
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <table className="industry-table">
              <thead>
                <tr>
                  <th aria-sort={sort ? (sort > 0 ? 'ascending' : 'descending') : 'none'}>
                    <button onClick={() => setSort(sort === 1 ? -1 : 1)}>
                      {engineering ? '工单 / 编号' : '商品 / SKU'} {sort ? (sort > 0 ? '↑' : '↓') : '↕'}
                    </button>
                  </th>
                  {cols.map((c) => (
                    <th key={c.title} className={c.hide ? 'hidden sm:table-cell' : ''}>
                      {c.title}
                    </th>
                  ))}
                  <th>{engineering ? '状态' : scope ? '全店状态' : '经营状态'}</th>
                  <th className="row-action">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const id = recordId(r);
                  const Icon = isOrder(r) ? HardHat : Package;
                  const tone = priority(r)
                    ? tones.error
                    : !attention(r)
                      ? tones.success
                      : r.status === '待验收'
                        ? tones.info
                        : tones.warn;
                  return (
                    <tr
                      key={id}
                      className={'cursor-pointer ' + (focus === id ? 'bg-brand-soft/50' : '')}
                      onClick={() => view(id)}
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="hidden md:block bg-panel text-muted rounded-lg p-2">
                            <Icon size={16} />
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium line-clamp-2" title={r.name}>
                              {r.name.split('（')[0]}
                            </p>
                            <small>{id}</small>
                          </div>
                        </div>
                      </td>
                      {cols.map((c) => (
                        <td
                          key={c.title}
                          className={
                            (c.hide ? 'hidden sm:table-cell ' : '') +
                            (engineering && ['drawings', 'materials', 'library'].includes(tab) ? '' : 'number')
                          }
                        >
                          {c.value(r)}
                        </td>
                      ))}
                      <td>
                        <span className={'status ' + tone}>{status[r.status]}</span>
                      </td>
                      <td className="row-action">
                        <button className={linkStyle} aria-label={'查看 ' + id}>
                          查看
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!rows.length && <p className="text-muted text-center p-6 text-sm">当前筛选下暂无记录</p>}
            <div className="mt-auto text-xs p-3.5 sm:px-5 flex justify-between gap-2 text-muted">
              <span>共 {rows.length} 条记录</span>
              {tab !== more && (
                <button className={linkStyle} onClick={() => onSelect(more)}>
                  {engineering ? '查看全部工单' : '查看商品档案'} →
                </button>
              )}
            </div>
          </section>
          {target && assistant(target)}
        </div>
      )}
      {(tab === 'overview' || query || tab === 'library') && (
        <TaskTable
          heading={query ? '相关任务' : tab === 'library' ? '已批准的交付文件' : '待办事项'}
          items={tab === 'library' ? data.tasks.filter((d) => d.status === 'APPROVED') : tasks}
          open={onTask}
          all={() => onSelect('approvals')}
        />
      )}
      {current && (
        <DataDialog title={engineering ? '工单详情' : '商品详情'} close={() => setDetail('')}>
          <h3 className="font-semibold text-base">{current.name}</h3>
          <dl className="text-sm space-y-2">
            {(isOrder(current)
              ? [
                  ['工单编号', current.id],
                  ['项目', current.project_name],
                  ['合同', current.contract],
                  ['图纸', current.drawing],
                  ['预算', money(current.budget_cny)],
                  ['工程量清单', current.boq],
                  ['材料', current.material],
                  ['班组', current.team],
                  ['计划量', units(current.planned_qty, current.unit)],
                  ['报工量', units(current.reported_qty, current.unit)],
                  ['已验收', units(current.accepted_qty, current.unit)],
                  ['状态', current.status],
                ]
              : [
                  ['商品编号', current.sku_id],
                  ['售价', current.price],
                  ['销售范围', scope || '全部店铺'],
                  ['7 日销量', units(data.orderTotals(current).qty)],
                  ['净销售额', money(data.orderTotals(current).net)],
                  ['退款额', money(data.orderTotals(current).refund)],
                  ['贡献毛利', money(data.orderTotals(current).margin)],
                  ['上周全店销量', units(current.prior_7d_qty)],
                  ['全店销量环比', units(current.sales_change_pct, '%')],
                  ['全店毛利率', units(current.margin_pct, '%')],
                  ['全店退款率', units(current.refund_rate_pct, '%')],
                  ['全店库存', units(current.stock_qty)],
                  ['预计可售', units(current.dos_days, '天')],
                  ['素材清单', current.fact_card.assets_ready.join('、') || '未提供'],
                ]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-5 py-1.5 border-b border-line">
                <dt className="text-muted shrink-0">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
          {assistant(current, true)}
          {!isOrder(current) && (
            <>
              <div className="flex gap-4 flex-wrap">
                <button className={linkStyle} onClick={() => onSelect('facts')}>
                  商品事实卡与合规红线
                </button>
                {demo.can_run &&
                  ['sales_drop_diagnosis', 'short_video_pack', 'sku-replenishment']
                    .filter(
                      (w) =>
                        w !==
                        (tab === 'marketing'
                          ? 'short_video_pack'
                          : tab === 'stock'
                            ? 'sku-replenishment'
                            : recommended(current))
                    )
                    .map((w) => (
                      <button className={linkStyle} key={w} onClick={() => onDraft(w, current.sku_id)}>
                        {actions[w]}
                      </button>
                    ))}
              </div>
              <h3 className="text-sm font-semibold">订单来源</h3>
              {data.orders
                .filter((o) => o.sku_id === current.sku_id)
                .map((o) => (
                  <details key={o.order_id} className="text-xs space-y-2">
                    <summary className="cursor-pointer text-brand">
                      {o.order_id} · {o.channel} · {money(o.net_cny)}
                    </summary>
                    <p>
                      {o.status} · {units(o.qty)} · 退款 {money(o.refund_cny)} · 贡献毛利 {money(o.margin_cny)}
                    </p>
                    <p>内容归因 · {o.attribution}</p>
                  </details>
                ))}
            </>
          )}
          {data.tasks
            .filter((t) => t.sku_id === detail)
            .map((t) => (
              <button
                key={t.id}
                className="flex w-full items-center justify-between text-xs text-left text-brand"
                onClick={() => onTask(t.id)}
              >
                {t.title} · {taskNames[t.status]}
                <ChevronRight size={15} />
              </button>
            ))}
        </DataDialog>
      )}
    </div>
  );
}
