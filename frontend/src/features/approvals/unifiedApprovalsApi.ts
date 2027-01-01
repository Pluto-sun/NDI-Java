import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { requestAt, jsonBody } from '../../shared/api/http';
import type { Group6MergeApprovalPreview } from './formalProjectApprovalsApi';

export type ApprovalSourceType =
  | 'PROJECT_STAGE'
  | 'PROJECT_CITY_CHANGE'
  | 'PROJECT_PROVINCE_CHANGE'
  | 'REVENUE_RECOGNITION'
  | 'AGENT_REVIEW'
  | 'FORMAL_PROJECT';

export type UnifiedApprovalView = 'inbox' | 'submitted' | 'processed';
export type UnifiedApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'CONFLICT';

export interface UnifiedApprovalItem {
  id: string;
  sourceType: ApprovalSourceType;
  subTypeLabel: string;
  title: string;
  summary: string;
  provinceName: string;
  applicantName: string;
  assigneeSummary: string;
  status: UnifiedApprovalStatus;
  submittedAt: string;
  decidedAt?: string | null;
  decidedByName?: string | null;
  opinion?: string | null;
  canDecide: boolean;
  canWithdraw: boolean;
  viewBucket: UnifiedApprovalView;
  detailRoute?: string;
  detailFields?: { label: string; value: string }[];
  mergePreview?: Group6MergeApprovalPreview;
}

export interface UnifiedApprovalPage {
  items: UnifiedApprovalItem[];
  totalElements: number;
  page: number;
  size: number;
}

export const APPROVAL_SOURCE_META: Record<
  ApprovalSourceType,
  { label: string; color: string; shortLabel: string }
> = {
  PROJECT_STAGE: { label: '商机阶段推进', shortLabel: '商机阶段推进', color: 'blue' },
  PROJECT_CITY_CHANGE: {
    label: '商机地市级重大变更',
    shortLabel: '地市重大变更',
    color: 'geekblue',
  },
  PROJECT_PROVINCE_CHANGE: {
    label: '商机省分级重大变更',
    shortLabel: '省分重大变更',
    color: 'purple',
  },
  REVENUE_RECOGNITION: { label: '计收认定', shortLabel: '计收认定', color: 'cyan' },
  AGENT_REVIEW: { label: '智能体评审', shortLabel: '智能体评审', color: 'orange' },
  FORMAL_PROJECT: { label: '正式项目审批', shortLabel: '正式项目审批', color: 'red' },
};

export const UNIFIED_STATUS_META: Record<
  UnifiedApprovalStatus,
  { label: string; tone: 'processing' | 'success' | 'error' | 'default' | 'warning' }
> = {
  PENDING: { label: '待审批', tone: 'processing' },
  APPROVED: { label: '已通过', tone: 'success' },
  REJECTED: { label: '已驳回', tone: 'error' },
  WITHDRAWN: { label: '已撤销', tone: 'default' },
  CONFLICT: { label: '数据冲突', tone: 'warning' },
};

export async function listUnifiedApprovals(
  params: {
    view: UnifiedApprovalView;
    sourceType?: ApprovalSourceType | '';
    status?: UnifiedApprovalStatus | '';
    keyword?: string;
    page: number;
    size: number;
  },
  signal?: AbortSignal,
): Promise<UnifiedApprovalPage> {
  const qs = new URLSearchParams();
  qs.set('view', params.view);
  qs.set('page', String(params.page));
  qs.set('size', String(params.size));
  if (params.sourceType) qs.set('sourceType', params.sourceType);
  if (params.status && params.view === 'processed') qs.set('status', params.status);
  if (params.keyword?.trim()) qs.set('keyword', params.keyword.trim());

  return requestAt<UnifiedApprovalPage>('/api/v1', `/approvals/unified?${qs.toString()}`, {
    signal,
  });
}

export async function decideUnifiedApproval(
  item: UnifiedApprovalItem,
  decision: 'APPROVED' | 'REJECTED',
  opinion: string,
): Promise<void> {
  await requestAt<void>('/api/v1', `/approvals/unified/${encodeURIComponent(item.id)}/decision`, {
    method: 'POST',
    ...jsonBody({
      sourceType: item.sourceType,
      decision,
      opinion,
    }),
  });

  refreshNotificationCounts();
}

export async function withdrawUnifiedApproval({ id, sourceType }: UnifiedApprovalItem) {
  await requestAt<void>('/api/v1', `/approvals/unified/${encodeURIComponent(id)}/withdraw`, {
    method: 'POST',
    ...jsonBody({ sourceType }),
  });
  refreshNotificationCounts();
}
