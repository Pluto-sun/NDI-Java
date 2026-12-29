export type ImportTemplateKey =
  | 'ACCOUNTS'
  | 'FORMAL_PROJECTS'
  | 'OPPORTUNITIES'
  | 'HISTORICAL_SNAPSHOTS'
  | 'PRODUCTION'
  | 'REVENUE'
  | 'GEWU_DEPLOYMENTS'
  | 'GEWU_DEVICES'
  | 'WANGWU'
  | 'AGENTS_LIVE'
  | 'AGENTS_DEVELOPMENT'
  | 'AGENT_REVIEWS';

export type ImportTemplateRequirement = 'REQUIRED' | 'CONDITIONAL' | 'OPTIONAL';

export interface ImportTemplateFieldConfig {
  fieldKey: string;
  configuredRequired?: boolean | null;
  label: string;
  requirement: ImportTemplateRequirement;
  enabled: boolean;
  /** 系统必填字段锁定，不可隐藏 */
  locked: boolean;
  customNote: string;
}

export interface ImportTemplateConfig {
  templateKey: ImportTemplateKey;
  title: string;
  routeHint: string;
  version: number;
  fields: ImportTemplateFieldConfig[];
}

export interface ImportTemplateFieldSaveItem {
  fieldKey: string;
  configuredRequired?: boolean | null;
  enabled: boolean;
  customNote: string;
}

export interface ImportTemplateSavePayload {
  fields: ImportTemplateFieldSaveItem[];
  version: number;
}

export interface ImportTemplateNoteItem {
  label: string;
  requirement: ImportTemplateRequirement;
  customNote: string;
}

export function buildImportTemplateSavePayload(
  fields: ImportTemplateFieldConfig[],
  version: number,
  key?: ImportTemplateKey,
): ImportTemplateSavePayload {
  return {
    version,
    fields: fields.map((field) => ({
      fieldKey: field.fieldKey,
      ...(key === 'ACCOUNTS' && field.fieldKey === 'email'
        ? { configuredRequired: !!field.configuredRequired }
        : {}),
      enabled: field.locked ? true : field.enabled,
      customNote: field.customNote.trim(),
    })),
  };
}

export function headerLevel(key: ImportTemplateKey, field: ImportTemplateFieldConfig) {
  if (key !== 'ACCOUNTS' || field.requirement === 'REQUIRED') return field.requirement;
  return field.fieldKey === 'email' && field.configuredRequired ? 'CONDITIONAL' : 'OPTIONAL';
}
export function toTemplateFieldNotes(
  config: ImportTemplateConfig | null | undefined,
): ImportTemplateNoteItem[] {
  if (!config?.fields?.length) return [];
  return config.fields
    .filter((field) => field.enabled && field.customNote.trim().length > 0)
    .map((field) => ({
      label: field.label,
      requirement: headerLevel(config.templateKey, field),
      customNote: field.customNote.trim(),
    }));
}
