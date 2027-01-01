import { isLiveField } from '../liveAgentFields';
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

function currentTemplate(config: ImportTemplateConfig) {
  return config.templateKey === 'AGENTS_LIVE'
    ? {
        ...config,
        fields: config.fields.filter((f) => isLiveField(f.fieldKey) && isLiveField(f.label)),
      }
    : config;
}
export const importTemplatesApi = {
  listAdmin: (signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig[]>('/api/v1/admin/import-templates', '', { signal }).then(
      (list) => list.map(currentTemplate),
    ),
  getAdmin: (templateKey: ImportTemplateKey, signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig>('/api/v1/admin/import-templates', '/' + templateKey, {
      signal,
    }).then(currentTemplate),
  save: (templateKey: ImportTemplateKey, fields: ImportTemplateFieldConfig[], version: number) =>
    requestAt<ImportTemplateConfig>('/api/v1/admin/import-templates', '/' + templateKey, {
      method: 'PUT',
      ...jsonBody(buildImportTemplateSavePayload(fields, version, templateKey)),
    }).then(currentTemplate),
  resetDefault: (templateKey: ImportTemplateKey, version?: number) =>
    requestAt<ImportTemplateConfig>(
      '/api/v1/admin/import-templates',
      '/' + templateKey + '/reset-default',
      {
        method: 'POST',
        ...jsonBody(version === undefined ? {} : { version }),
      },
    ).then(currentTemplate),
  readActive: (templateKey: ImportTemplateKey, signal?: AbortSignal) =>
    requestAt<ImportTemplateConfig>('/api/v1/import-templates', '/' + templateKey, { signal }).then(
      currentTemplate,
    ),
};
