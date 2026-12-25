import { cleanNumber, numberError, stripNumber } from '../../shared/contractNumber';
import { jsonBody, requestAt } from '../../shared/api/http';
import type { MergeProject, MergeEntry } from '../../shared/types/formalMerge';
const root = '/api/v1/formal-projects/governance';
export type GovernanceCategory =
  'INVALID_BIZ_NO' | 'MISSING_PROVINCE' | 'ATTRIBUTION_CONFLICT' | 'NEGATIVE_NET';
interface Issue {
  project: MergeProject;
  entries: MergeEntry[];
}
interface Backfill {
  status: string;
  startedAt: string;
  finishedAt?: string;
  scannedCount: number;
  syncedProjectCount: number;
  skippedCount: number;
}
interface Overview {
  counts: Record<
    'invalidBizNo' | 'missingProvince' | 'attributionConflict' | 'negativeNet',
    number
  >;
  invalidBizNo: MergeEntry[];
  missingProvince: MergeEntry[];
  attributionConflict: Issue[];
  negativeNet: Issue[];
  lastBackfill?: Backfill;
}
interface Sync {
  entryId?: string;
  project?: MergeProject;
  cleared: boolean;
}
function skipped(entry: MergeEntry) {
  return {
    ...entry,
    id: entry.entryId,
    revenueEntryId: entry.entryId,
    rawBizNo: entry.businessNo ?? '',
    refNo: cleanNumber(entry.contractNo) || cleanNumber(entry.businessNo) || '—',
    issueReason: entry.reasonMessage,
    skippedReason: entry.reasonMessage,
  };
}
function issue({ project: p, entries }: Issue) {
  return {
    ...p,
    projectId: p.id,
    projectName: p.unifiedName,
    currentProvince: p.province,
    currentProvinceId: p.provinceId,
    distinctProvinces: Array.from(
      new Set(entries.flatMap((e) => (e.province ? [e.province] : []))),
    ),
    entries,
  };
}
function report(r: Backfill) {
  return {
    status: r.status,
    executedAt: new Date(r.finishedAt ?? r.startedAt).toLocaleString('zh-CN'),
    summary: `扫描 ${r.scannedCount} 条，同步 ${r.syncedProjectCount} 个项目，跳过 ${r.skippedCount} 条`,
  };
}
export type InvalidBizNoItem = ReturnType<typeof skipped>;
export type MissingProvinceItem = InvalidBizNoItem;
export type AttributionConflictItem = ReturnType<typeof issue>;
export type NegativeNetItem = AttributionConflictItem;
export type GovernanceOverviewResponse = Awaited<
  ReturnType<typeof governanceApi.getGovernanceOverview>
>;
function sync(path: string, body?: Record<string, string>) {
  return requestAt<Sync>(root, path, { method: 'POST', ...(body ? jsonBody(body) : {}) });
}
export const governanceApi = {
  async getGovernanceOverview({ keyword, province }: { keyword: string; province: string }) {
    const params = new URLSearchParams();
    if (stripNumber(keyword)) params.set('keyword', stripNumber(keyword));
    if (province) params.set('province', province);
    const r = await requestAt<Overview>(root, '/overview?' + params);
    return {
      counts: {
        INVALID_BIZ_NO: r.counts.invalidBizNo,
        MISSING_PROVINCE: r.counts.missingProvince,
        ATTRIBUTION_CONFLICT: r.counts.attributionConflict,
        NEGATIVE_NET: r.counts.negativeNet,
      },
      invalidBizNos: r.invalidBizNo.map(skipped),
      missingProvinces: r.missingProvince.map(skipped),
      attributionConflicts: r.attributionConflict.map(issue),
      negativeNets: r.negativeNet.map(issue),
      lastBackfill: r.lastBackfill ? report(r.lastBackfill) : undefined,
    };
  },
  fixInvalidBizNo(id: string, contract: string, business: string) {
    const contractNo = cleanNumber(contract),
      businessNo = cleanNumber(business);
    const error = numberError(contractNo, businessNo);
    if (error) throw new Error(error);
    return sync('/invalid-biz-no/' + encodeURIComponent(id) + '/fix', { contractNo, businessNo });
  },
  fixMissingProvince: (id: string, provinceId: string) =>
    sync('/missing-province/' + encodeURIComponent(id) + '/fix', { provinceId }),
  resolveAttributionConflict: (id: string, provinceId: string) =>
    sync('/attribution-conflict/' + encodeURIComponent(id) + '/resolve', { provinceId }),
  recalculateNegativeNet: (id: string) =>
    sync('/negative-net/' + encodeURIComponent(id) + '/recalculate'),
  triggerFullBackfill: async () =>
    report(await requestAt<Backfill>(root, '/backfill', { method: 'POST' })),
};
