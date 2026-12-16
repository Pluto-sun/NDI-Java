import type { CodeLabel } from './types';

// TODO(API): 后端 Flyway 迁移停用旧 41 项 GB/T 4754 字典并启用新 9 项标准行业后，由 /api/v1/projects/reference-data 直接下发
export const PROJECT_STANDARD_INDUSTRIES: CodeLabel[] = [
  { code: 'ENERGY', label: '能源' },
  { code: 'CHEMICAL', label: '化工' },
  { code: 'ELECTRONICS', label: '电子' },
  { code: 'LIGHT_INDUSTRY', label: '轻工' },
  { code: 'MINING', label: '矿山' },
  { code: 'AUTOMOTIVE', label: '汽车' },
  { code: 'EQUIPMENT', label: '装备' },
  { code: 'STEEL', label: '钢铁' },
  { code: 'OTHER', label: '其他' },
];

export const DEFAULT_PROJECT_INDUSTRY_CODE = 'OTHER';

const STANDARD_LABELS = new Set(PROJECT_STANDARD_INDUSTRIES.map((item) => item.label));

/** 优先采用后端已切换的 9 项标准行业；若后端仍下发旧 41 项，前端原型阶段统一展示新 9 项。 */
export function resolveProjectIndustries(industries: CodeLabel[]): CodeLabel[] {
  if (
    industries.length === PROJECT_STANDARD_INDUSTRIES.length &&
    industries.every((item) => STANDARD_LABELS.has(item.label))
  ) {
    return industries;
  }
  return PROJECT_STANDARD_INDUSTRIES;
}

export function resolveIndustryLabel(
  code: string | null | undefined,
  industries: CodeLabel[],
): string {
  if (!code) return '其他';
  const standard = resolveProjectIndustries(industries);
  return (
    standard.find((item) => item.code === code || item.label === code)?.label ??
    industries.find((item) => item.code === code)?.label ??
    '其他'
  );
}
