import type { CodeLabel } from '../../shared/projects/types';

export const PROJECT_STANDARD_INDUSTRIES: CodeLabel[] = [
  { code: 'P01', label: '能源' },
  { code: 'P02', label: '化工' },
  { code: 'P03', label: '电子' },
  { code: 'P04', label: '轻工' },
  { code: 'P05', label: '矿山' },
  { code: 'P06', label: '汽车' },
  { code: 'P07', label: '装备' },
  { code: 'P08', label: '钢铁' },
  { code: 'P09', label: '其他' },
];

export const DEFAULT_PROJECT_INDUSTRY_CODE = 'P09';

/** 采用后端有效字典；静态代码仅用于默认值与标签兜底。 */
export function resolveProjectIndustries(industries: CodeLabel[]): CodeLabel[] {
  return industries;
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
