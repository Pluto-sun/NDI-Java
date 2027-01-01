import { amountRule, sourceNumbers, type MergePreview } from '../../shared/types/formalMerge';
import { requestAt, jsonBody, type Page } from '../../shared/api/http';
export type Group6Status = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export interface Group6MergeApprovalPreview {
  approvalId: string;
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
type Approval = Omit<Group6ApprovalItem, 'type' | 'mergePreview'> & {
  type: keyof typeof labels;
  mergeReason?: string;
  mergePreview?: MergePreview;
};
const root = '/api/v1/approvals/formal-projects';
function mergeCard(item: Approval): Group6MergeApprovalPreview | undefined {
  const p = item.mergePreview;
  if (!p?.mergedPreview) return;
  const { target: t, sources, mergedPreview: m } = p;
  const fields = [
    'unifiedName',
    'province',
    'city',
    'contractAmount',
    'revenueTotal',
    'contractName',
    'opportunityName',
    'revenueName',
    'reportName',
  ] as const;
  const names = [
    '统一项目名称',
    '归属省分',
    '地市',
    '签约额（万）',
    '计收（万）',
    '合同名称',
    '商机名称',
    '计收名称',
    '通报名称',
  ];
  return {
    approvalId: item.id,
    targetName: t.unifiedName,
    targetRef: '合同编号 ' + t.refNo,
    sourceName: sources.map((s) => s.unifiedName).join('、'),
    sourceRef: sources.map((s) => s.refNo).join('、'),
    province: m.province,
    mergeReason: item.mergeReason ?? item.summary,
    aliasRouteDesc: sources.map(sourceNumbers).join('；') + ' → ' + m.refNo,
    contractRuleDesc: amountRule(p),
    revenueBefore: [t, ...sources].map((v) => v.revenueTotal).join(' / ') + ' 万元',
    revenueAfter: m.revenueTotal + ' 万元',
    statusTransition: t.revenueStatus + ' → ' + m.revenueStatus,
    migratedOpportunityCount: p.migratedOpportunities.length,
    linkedRevenueCount: p.recalculatedRevenues.length,
    fieldDiffs: fields.map((key, i) => ({
      field: names[i],
      targetVal: t[key] ?? '—',
      sourceVal: sources.map((s) => s.refNo + '：' + (s[key] ?? '—')).join('；'),
      mergedVal: m[key] ?? '—',
    })),
  };
}
const display = (item: Approval): Group6ApprovalItem => ({
  ...item,
  mergePreview: mergeCard(item),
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
