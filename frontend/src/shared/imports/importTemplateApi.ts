import { jsonBody, requestAt } from '../api/http';
import {
  buildImportTemplateSavePayload,
  toTemplateFieldNotes,
  type ImportTemplateConfig,
  type ImportTemplateFieldConfig,
  type ImportTemplateFieldSaveItem,
  type ImportTemplateKey,
  type ImportTemplateSavePayload,
} from './importTemplateState';

export {
  buildImportTemplateSavePayload,
  toTemplateFieldNotes,
  type ImportTemplateConfig,
  type ImportTemplateFieldConfig,
  type ImportTemplateFieldSaveItem,
  type ImportTemplateKey,
  type ImportTemplateSavePayload,
};

export const importTemplatesApi = {
  listAdmin: (signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig[]>('/api/v1/admin/import-templates', '', { signal }),
  getAdmin: (templateKey: ImportTemplateKey, signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig>('/api/v1/admin/import-templates', '/' + templateKey, {
      signal,
    }),
  save: (templateKey: ImportTemplateKey, fields: ImportTemplateFieldConfig[], version: number) =>
    requestAt<ImportTemplateConfig>('/api/v1/admin/import-templates', '/' + templateKey, {
      method: 'PUT',
      ...jsonBody(buildImportTemplateSavePayload(fields, version, templateKey)),
    }),
  resetDefault: (templateKey: ImportTemplateKey, version?: number) =>
    requestAt<ImportTemplateConfig>(
      '/api/v1/admin/import-templates',
      '/' + templateKey + '/reset-default',
      {
        method: 'POST',
        ...jsonBody(version === undefined ? {} : { version }),
      },
    ),
  readActive: (templateKey: ImportTemplateKey, signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig>('/api/v1/import-templates', '/' + templateKey, { signal }),
};
