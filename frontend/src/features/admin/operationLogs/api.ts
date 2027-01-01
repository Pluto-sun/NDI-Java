import { requestAt, requestBlobAt, type Page } from '../../../shared/api/http';
import type { LogRow, LogDetail } from './types';
const root = '/api/v1/admin/operation-logs';
export const logsApi = {
  list: (query: string, signal: AbortSignal) =>
    requestAt<Page<LogRow>>(root, '?' + query, { signal, cache: 'no-store' }),
  detail: (id: string, signal: AbortSignal) =>
    requestAt<LogDetail>(root, '/' + encodeURIComponent(id), { signal, cache: 'no-store' }),
  exportCsv: (filters: string, signal: AbortSignal) =>
    requestBlobAt(root, '/export?' + filters, { signal, cache: 'no-store' }),
};
