export interface PackTaskSummary {
  id: string;
  title: string;
  pack_instance_id: string;
  pack_slug?: string;
  pack_name: string;
  workspace_name: string;
  revision: number;
  status: string;
  is_demo_sample?: boolean;
  can_approve: boolean;
  is_initiator: boolean;
}

const statusLabels: Record<string, string> = {
  APPROVED: '已批准', WAITING_APPROVAL: '待审批', SUCCEEDED: '已完成',
  REJECTED: '已驳回', INVALIDATED: '已失效', FAILED: '失败', UNKNOWN_EXTERNAL_RESULT: '待核对外部回执',
};

export function summaryLabel(item: PackTaskSummary) {
  const role = item.can_approve ? '待我审批' : item.is_initiator ? '我发起' : '参与审批';
  return [item.workspace_name, role, statusLabels[item.status] || item.status, 'v' + item.revision].join(' · ');
}

export function openPackTask(item: PackTaskSummary) {
  const detail = item.is_demo_sample
    ? { mode: 'demo', slug: item.pack_slug, taskId: item.id, revision: item.revision }
    : { mode: 'instance', instanceId: item.pack_instance_id, taskId: item.id };
  window.dispatchEvent(new CustomEvent('argiai:open-pack', { detail }));
}
