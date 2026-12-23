import { jsonBody, requestAt, type Page } from '../../shared/api/http';
import type { BenchmarkAuditLog, BenchmarkPage, BenchmarkTarget } from './types';

const root = '/api/v1/benchmarks';
export const benchmarksApi = {
  list: async (query: URLSearchParams, signal: AbortSignal) => {
    const page = await requestAt<BenchmarkPage>(root, '?' + query, { signal });
    return {
      ...page,
      provinceOptions: (page.provinces ?? []).map(({ id, name }) => ({ value: id, label: name })),
    };
  },
  audit: (query: URLSearchParams, signal: AbortSignal) =>
    requestAt<Page<BenchmarkAuditLog>>(root, '/audit-logs?' + query, { signal }),
  assign: (rows: BenchmarkTarget[], benchmark: boolean) => {
    const targets = rows.map(({ entityType, id, version }) => ({ entityType, id, version }));
    return requestAt<{ affected: number; skipped: number }>(root, '/assign', {
      method: 'POST',
      ...jsonBody({ targets, benchmark }),
    });
  },
};
