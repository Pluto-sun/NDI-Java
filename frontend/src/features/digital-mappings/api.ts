import { jsonBody, requestAt, type Page } from '../../shared/api/http';
import type { DigitalProductMapping, MappingFormValues } from './types';

const root = '/api/v1/admin/digital-product-mappings';
export const digitalMappingsApi = {
  list: (query: URLSearchParams, signal: AbortSignal) =>
    requestAt<Page<DigitalProductMapping>>(root, '?' + query, { signal }),
  save: (values: MappingFormValues, editing: DigitalProductMapping | null) =>
    requestAt<DigitalProductMapping>(root, editing ? '/' + editing.id : '', {
      method: editing ? 'PUT' : 'POST',
      ...jsonBody({
        ...values,
        productName: values.productName.trim(),
        enabled: editing?.enabled ?? true,
        version: editing?.version,
      }),
    }),
  toggle: ({ id, version, enabled }: DigitalProductMapping) =>
    requestAt<DigitalProductMapping>(root, '/' + id + '/toggle', {
      method: 'PATCH',
      ...jsonBody({ version, enabled: !enabled }),
    }),
  remove: ({ id, version }: DigitalProductMapping) =>
    requestAt(root, '/' + id + '?version=' + version, { method: 'DELETE' }),
};
