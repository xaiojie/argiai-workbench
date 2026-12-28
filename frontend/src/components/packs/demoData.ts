import {
  BadgeCheck,
  Boxes,
  ClipboardList,
  DraftingCompass,
  FileCheck2,
  Files,
  FolderKanban,
  LayoutDashboard,
  Megaphone,
  Package,
  Plug,
  ReceiptText,
  Sparkles,
  Wallet,
  Warehouse,
  Workflow,
} from 'lucide-react';
import type { DemoSku, PackDemoState, WorkOrder } from './api';
import type { MenuGroup } from './IndustryLayout';

export function businessMenu(engineering: boolean, count: number): MenuGroup[] {
  return [
    {
      items: [
        { id: 'overview', label: '工作首页', icon: LayoutDashboard },
        { id: 'approvals', label: '任务与审批', icon: FileCheck2, count },
        { id: 'assistant', label: '行业助手', icon: Sparkles },
      ],
    },
    engineering
      ? {
          title: '工程业务',
          items: [
            { id: 'projects', label: '项目与合同', icon: FolderKanban },
            { id: 'drawings', label: '图纸与预算', icon: DraftingCompass },
            { id: 'construction', label: '施工工单', icon: ClipboardList },
            { id: 'materials', label: '材料与采购', icon: Boxes },
            { id: 'acceptance', label: '质量验收', icon: BadgeCheck },
            { id: 'settlement', label: '工程结算', icon: Wallet },
          ],
        }
      : {
          title: '电商业务',
          items: [
            { id: 'facts', label: '商品档案', icon: Package },
            { id: 'orders', label: '订单与售后', icon: ReceiptText },
            { id: 'stock', label: '库存与补货', icon: Warehouse },
            { id: 'marketing', label: '营销与内容', icon: Megaphone },
            { id: 'finance', label: '经营财务', icon: Wallet },
          ],
        },
    {
      title: '协作与工具',
      items: [
        { id: 'workflows', label: '流程中心', icon: Workflow },
        { id: 'library', label: '业务资料库', icon: Files },
        { id: 'connect', label: '应用与连接', icon: Plug },
      ],
    },
  ];
}

export const money = (n?: number | null) => (n == null ? '数据不足' : '¥' + n.toLocaleString('zh-CN'));
export const units = (n?: number | null, unit = '件') => (n == null ? '数据不足' : n.toLocaleString('zh-CN') + ' ' + unit);
export const isOrder = (row: DemoSku | WorkOrder): row is WorkOrder => 'project_id' in row;
export const recordId = (row: DemoSku | WorkOrder) => (isOrder(row) ? row.id : row.sku_id);
export const attention = (row: DemoSku | WorkOrder) =>
  isOrder(row) ? ['材料未齐', '待验收'].includes(row.status) : row.status !== 'healthy' || !!row.missing.length;
export const priority = (row: DemoSku | WorkOrder) => (isOrder(row) ? row.status === '材料未齐' : row.status === 'low_stock');
export const recommended = (row: DemoSku | WorkOrder) =>
  isOrder(row) ? row.workflow_id : priority(row) ? 'sku-replenishment' : 'sales_drop_diagnosis';

export function scopeOptions(demo: PackDemoState) {
  return new Map<string, string>(
    demo.work_orders
      ? demo.work_orders.map((o) => [o.project_id, o.project_name])
      : demo.recent_orders.map((o) => [o.channel, o.channel])
  );
}

type Order = PackDemoState['recent_orders'][number];
function total(orders: Order[], key: 'qty' | 'net_cny' | 'margin_cny' | 'refund_cny') {
  if (!orders.length || orders.some((o) => !Number.isFinite(o[key]))) return null;
  return orders.reduce((n, o) => n + Number(o[key]), 0);
}
const percent = (value: number | null, net: number | null) =>
  value == null || net == null || net <= 0 ? '数据不足' : ((100 * value) / net).toFixed(1) + '%';

// A shop has its own order totals. Stock and the previous period's baseline are only available across shops.
export function scopedData(demo: PackDemoState, scope: string) {
  const work = (demo.work_orders || []).filter((w) => !scope || w.project_id === scope);
  const orders = demo.recent_orders.filter((o) => !scope || o.channel === scope);
  const products = demo.skus.filter((s) => !scope || orders.some((o) => o.sku_id === s.sku_id));
  const rows = demo.work_orders ? work : products;
  const orderTotals = (sku: DemoSku) => {
    const subset = orders.filter((o) => o.sku_id === sku.sku_id);
    return {
      qty: total(subset, 'qty'),
      net: total(subset, 'net_cny'),
      margin: total(subset, 'margin_cny'),
      refund: total(subset, 'refund_cny'),
    };
  };
  const net = total(orders, 'net_cny');
  const margin = total(orders, 'margin_cny');
  const refund = total(orders, 'refund_cny');
  const missing = products.filter((s) => s.missing.length).length;
  const alertCount = products.filter((s) => s.alerts.length).length;
  const counts = {
    orders: work.length,
    accepted: work.filter((w) => w.status === '已验收').length,
    pending: work.filter((w) => w.status === '待验收').length,
    blocked: work.filter((w) => w.status === '材料未齐').length,
  };
  const kpis = demo.kpis.map((kpi) => {
    if (demo.work_orders)
      return scope && kpi.id in counts
        ? { ...kpi, value: counts[kpi.id as keyof typeof counts] + ' 单', sub: kpi.id === 'orders' ? '当前项目工单' : kpi.sub }
        : kpi;
    if (kpi.id === 'alert_skus')
      return {
        ...kpi,
        label: scope ? '需关注商品 · 全店口径' : '需关注商品',
        value: missing && !alertCount ? '待核对' : products.filter(attention).length + ' 个',
        sub: missing && !alertCount ? missing + ' 个商品数据不全' : alertCount + ' 个预警 · ' + missing + ' 个待核对',
      };
    if (!scope) return kpi;
    if (kpi.id === 'net_sales')
      return { ...kpi, value: money(net), sub: orders.length + ' 笔订单 · ' + units(total(orders, 'qty')) };
    if (kpi.id === 'margin') return { ...kpi, value: money(margin), sub: '毛利率 ' + percent(margin, net) };
    return { ...kpi, label: '店铺退款率', value: percent(refund, net), sub: '退款额 ' + money(refund) };
  });
  const tasks = demo.deliverables.filter(
    (d) => !scope || (d.workflow_id !== 'daily_morning_brief' && rows.some((r) => recordId(r) === d.sku_id))
  );
  return { work, products, rows, kpis, orders, orderTotals, tasks, missing };
}

export type BusinessData = ReturnType<typeof scopedData>;
