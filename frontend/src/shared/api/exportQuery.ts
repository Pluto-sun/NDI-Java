export type ExportFormat = 'csv' | 'xlsx';
export function exportQuery(
  query: string | URLSearchParams,
  fields: string[],
  format: ExportFormat,
) {
  const params = new URLSearchParams(query);
  for (const key of ['page', 'size', 'fields', 'selectedFields', 'format']) params.delete(key);
  params.set('format', format);
  for (const field of fields) params.append('selectedFields', field);
  return params;
}
