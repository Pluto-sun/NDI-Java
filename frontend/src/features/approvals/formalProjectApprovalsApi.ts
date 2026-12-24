import type { MergePreview, MergeProject } from '../../shared/types/formalMerge';
import { requestAt, jsonBody, type Page } from '../../shared/api/http';
export type Group6Status = 'PENDING' | 'APPROVED' | 'REJECTED';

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
  const { target: t, source: s, mergedPreview: m } = p;
  const ref = (v: MergeProject) => (v.refType === 'BIZ' ? '业务编号 ' : '合同编号 ') + v.refNo;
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
    targetRef: ref(t),
    sourceName: s.unifiedName,
    sourceRef: ref(s),
    province: m.province,
    mergeReason: item.mergeReason ?? item.summary,
    aliasRouteDesc: m.aliasRoute.refNo + ' → ' + m.refNo + '（旧编号锁定并自动路由）',
    contractRuleDesc:
      m.contractAmountRule === 'INHERIT_SOURCE'
        ? '继承被合并方签约额及四类产品金额'
        : '仅保留主方签约额及四类产品金额，不相加',
    revenueBefore: t.revenueTotal + ' / ' + s.revenueTotal + ' 万元',
    revenueAfter: m.revenueTotal + ' 万元',
    statusTransition: t.revenueStatus + ' → ' + m.revenueStatus,
    migratedOpportunityCount: p.migratedOpportunities.length,
    linkedRevenueCount: p.recalculatedRevenues.length,
    fieldDiffs: fields.map((key, i) => ({
      field: names[i],
      targetVal: t[key] ?? '—',
      sourceVal: s[key] ?? '—',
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
