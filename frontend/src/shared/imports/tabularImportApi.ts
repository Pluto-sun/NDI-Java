import { importTaskBody } from './limits';
import { jsonBody, requestAt, requestBlobAt } from '../api/http';
import type { ImportWizardApi } from './context';
import type { ImportTask, ImportBatch } from './types';

export function tabularImportApi(
  root: string,
  confirmation: () => Record<string, unknown> = () => ({}),
  prefix = '/imports',
): ImportWizardApi {
  const request = <T>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
  return {
    importTask: () => request<ImportTask | null>(`${prefix}/task`),
    uploadImportTask: (file, expectedVersion, expectedTaskId, signal) => {
      const body = new FormData();
      body.append('file', file);
      if (expectedVersion !== undefined) body.append('expectedVersion', String(expectedVersion));
      if (expectedTaskId) body.append('expectedTaskId', expectedTaskId);
      return request<ImportTask>(`${prefix}/task`, { method: 'POST', body, signal });
    },
    saveImportTask: (
      expectedTaskId,
      expectedVersion,
      step,
      configuration,
      selectedRowNumbers,
      signal,
    ) =>
      request<ImportTask>(`${prefix}/task`, {
        method: 'PUT',
        ...importTaskBody(
          { expectedTaskId, expectedVersion, step, configuration, selectedRowNumbers },
          signal,
        ),
      }),
    discardImportTask: (expectedVersion, expectedTaskId) =>
      request<void>(
        `${prefix}/task?expectedVersion=${expectedVersion}&expectedTaskId=${expectedTaskId}`,
        { method: 'DELETE' },
      ),
    importBatch: (id) => request<ImportBatch>(`${prefix}/${id}`),
    reviseImportRow: (id, row, expectedRevision, changes, signal) =>
      request<ImportBatch>(`${prefix}/${id}/rows/${row}`, {
        method: 'PUT',
        signal,
        ...jsonBody({ expectedRevision, changes }),
      }),
    confirmImport: (id, selectedRowNumbers, signal, extraBody) =>
      request<ImportBatch>(`${prefix}/${id}/confirm`, {
        method: 'POST',
        signal,
        ...jsonBody({ selectedRowNumbers, ...confirmation(), ...extraBody }),
      }),
    importTemplate: () => requestBlobAt(root, `${prefix}/template`),
    originalFailedImportRows: (id) => requestBlobAt(root, `${prefix}/${id}/failed-rows/original`),
  };
}
