import { jsonBody, requestAt, type Page } from '../../shared/api/http';
import type { BenchmarkAuditLog, BenchmarkRow, BenchmarkTarget } from './types';

const root = '/api/v1/benchmarks';
export const benchmarksApi = {
  list: (query: URLSearchParams, signal: AbortSignal) =>
    requestAt<Page<BenchmarkRow>>(root, '?' + query, { signal }),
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
