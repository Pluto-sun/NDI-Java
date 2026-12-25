import { requestAt, jsonBody, type Page } from '../../shared/api/http';
import type {
  MergePreview,
  MergeProject,
  MergeEntry,
  MergeOpportunity,
} from '../../shared/types/formalMerge';
const root = '/api/v1/formal-projects';
interface Pair {
  targetId: string;
  sourceIds: string[];
  adoptSourceName: boolean;
}
type Submitted = { status: 'APPLIED'; mergeNo: string } | { status: 'PENDING'; approvalId: string };
export type MergeStatus = 'MERGED' | 'ROLLED_BACK';
export interface MergeListFilter {
  keyword?: string;
  status?: MergeStatus;
  province?: string;
  rollbackable?: 'true' | 'false';
}
interface Image {
  target: MergeProject;
  sources: MergeProject[];
  opportunities: MergeOpportunity[];
  revenues: MergeEntry[];
}
interface History {
  id: string;
  mergeNo: string;
  target: MergeProject;
  sources: MergeProject[];
  mergeReason: string;
  operator: string;
  reviewer?: string;
  appliedAt: string;
  status: MergeStatus;
  rolledBackAt?: string;
  rolledBackBy?: string;
  rollbackReason?: string;
  sourceCount: number;
  newAliasEntryCount: number;
  aliasActive: boolean;
  aliasRoutedEntryCount: number;
  rollbackable: boolean;
  rollbackBlockCode?: 'SUBSEQUENT_MERGE' | 'TARGET_MANUALLY_EDITED';
  rollbackBlockReason?: string;
  snapshot: { before: Image; after: Image };
}
function historyRow(row: History) {
  const {
    target: t,
    sources,
    snapshot: { before, after },
  } = row;
  return {
    ...row,
    rollbackBlockReason:
      row.rollbackBlockCode === 'SUBSEQUENT_MERGE'
        ? row.rollbackBlockReason || '主项目已参与后续合并，请按逆序撤销'
        : row.rollbackBlockCode === 'TARGET_MANUALLY_EDITED'
          ? row.rollbackBlockReason || '主项目已被人工编辑，不能撤销合并'
          : undefined,
    targetProjectId: t.id,
    targetProjectName: t.unifiedName,
    targetRefType: t.refType,
    targetRefNo: t.refNo,
    sourceProjectName: sources.map((s) => s.unifiedName).join('、'),
    sourceRefNo: sources.map((s) => s.refNo).join('、'),
    province: t.province,
    operatorName: row.operator,
    approverName: row.reviewer || '免审直通',
    bypassedApproval: !row.reviewer,
    effectiveAt: new Date(row.appliedAt).toLocaleString('zh-CN'),
    snapshot: {
      targetBefore: before.target,
      sourcesBefore: before.sources,
      mergedResult: after.target,
      migratedOpportunities: before.opportunities.filter((o) =>
        before.sources.some((s) => s.id === o.projectId),
      ),
      linkedRevenueIds: before.revenues.map((e) => e.entryId),
    },
  };
}
export type FormalProjectMergeRecord = ReturnType<typeof historyRow>;
async function listMerges(filter: MergeListFilter, page: number, size: number) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  for (const [k, v] of Object.entries(filter)) if (v) params.set(k, v);
  const result = await requestAt<Page<History>>(root, '/merges?' + params);
  return { ...result, items: result.items.map(historyRow) };
}
export const mergeApi = {
  listMerges,
  async currentMerge(id: string, mergeNo: string) {
    const result = await listMerges({ keyword: mergeNo }, 0, 20);
    const row = result.items.find((r) => r.id === id);
    if (row?.status !== 'MERGED') throw new Error('合并记录已变更或无权访问，请刷新后重试');
    return row;
  },
  rollbackMerge: (id: string, reason: string) =>
    requestAt<{
      status: 'ROLLED_BACK';
      target: MergeProject;
      sources: MergeProject[];
      returnedEntryCount: number;
    }>(root, '/merges/' + encodeURIComponent(id) + '/rollback', {
      method: 'POST',
      ...jsonBody({ reason }),
    }),
  previewMerge: (pair: Pair) =>
    requestAt<MergePreview>(root, '/merges/preview', { method: 'POST', ...jsonBody(pair) }),
  submitMerge: (request: Pair & { mergeReason: string }) =>
    requestAt<Submitted>(root, '/merges', { method: 'POST', ...jsonBody(request) }),
};
