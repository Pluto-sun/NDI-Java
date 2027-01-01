import type { ApprovalSummary, ReferenceData } from '../../shared/types';
import type { UnifiedApprovalItem, UnifiedApprovalView } from './unifiedApprovalsApi';

export const statusLabels: Record<ApprovalSummary['status'], string> = {
  PENDING: '待审批',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  WITHDRAWN: '已撤销',
  CONFLICT: '数据冲突',
};
export const changeLabels: Record<NonNullable<ApprovalSummary['changeType']>, string> = {
  PROJECT_NAME: '名称变更',
  TOTAL_AMOUNT: '金额变更',
  STAGE_ROLLBACK: '阶段回退',
  TERMINATE: '项目终止',
  FIELD_CHANGES: '重大变更',
};

export function title(request: ApprovalSummary, reference: ReferenceData) {
  if (request.requestType === 'MAJOR_CHANGE')
    return changeLabels[request.changeType!] ?? '重大变更';
  const label = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  return `${label(request.fromStageCode)} → ${label(request.targetStageCode ?? '')}`;
}

export function mayWithdraw(
  view: UnifiedApprovalView,
  item: Pick<UnifiedApprovalItem, 'status' | 'canWithdraw' | 'viewBucket'>,
) {
  return (
    view === 'submitted' &&
    item.viewBucket === view &&
    item.status === 'PENDING' &&
    item.canWithdraw === true
  );
}
