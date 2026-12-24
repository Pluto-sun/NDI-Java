import { requestAt, jsonBody, type Page } from '../../shared/api/http';
export type Group6Status = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Group6MergeApprovalPreview {
  mergeNo: string;
  targetName: string;
  targetRef: string;
  sourceName: string;
  sourceRef: string;
  province: string;
  mergeReason: string;
  aliasRouteDesc: string;
  contractRuleDesc: string;
  revenueBefore: string;
  revenueAfter: string;
  statusTransition: string;
  migratedOpportunityCount: number;
  linkedRevenueCount: number;
  fieldDiffs: { field: string; targetVal: string; sourceVal: string; mergedVal: string }[];
}

export interface Group6ApprovalItem {
  id: string;
  version: number;
  canDecide: boolean;
  type: '单条新增' | '单条编辑' | '项目合并' | '批量导入（批次单）' | '批量软删（批次单）';
  title: string;
  refLabel: string;
  province: string;
  applicant: string;
  submittedAt: string;
  status: Group6Status;
  summary: string;
  isBatch: boolean;
  detailRows?: { field: string; before: string; after: string }[];
  batchItems?: { ref: string; name: string; action: string; amount: number }[];
  mergePreview?: Group6MergeApprovalPreview;
}

const labels = {
  CREATE: '单条新增',
  EDIT: '单条编辑',
  MERGE: '项目合并',
  IMPORT: '批量导入（批次单）',
  DELETE: '批量软删（批次单）',
} as const;
type Approval = Omit<Group6ApprovalItem, 'type'> & { type: keyof typeof labels };
const root = '/api/v1/approvals/formal-projects';
const display = (item: Approval): Group6ApprovalItem => ({
  ...item,
  type: labels[item.type],
  submittedAt: new Date(item.submittedAt).toLocaleString('zh-CN'),
});
export const formalApprovals = {
  async list(view: string, page: number) {
    const result = await requestAt<Page<Approval>>(
      root,
      '?' + new URLSearchParams({ view, page: String(page), size: '20' }),
    );
    return { ...result, items: result.items.map(display) };
  },
  detail: async (id: string) => display(await requestAt<Approval>(root, '/' + id)),
  decide: (item: Group6ApprovalItem, decision: 'APPROVED' | 'REJECTED', opinion: string) =>
    requestAt(root, '/' + item.id + '/decision', {
      method: 'POST',
      ...jsonBody({ version: item.version, decision, opinion }),
    }),
};
