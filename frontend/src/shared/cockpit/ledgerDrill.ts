import { canonical } from './provinces.ts';
export type LedgerKind = 'revenue' | 'scheduling' | 'wangwu';
export function ledgerDrillUrl(
  kind: LedgerKind,
  name: string,
  provinces: readonly { id: string; name: string }[],
  year?: number,
): string | null {
  const matches = provinces.filter((p) => canonical(p.name) === canonical(name));
  if (matches.length !== 1) return null;
  const params = new URLSearchParams({
    [kind === 'revenue' ? 'province' : 'provinceId']: matches[0].id,
  });
  if (year)
    for (let month = 1; month <= 12; month++)
      params.append('month', `${year}-${String(month).padStart(2, '0')}`);
  return `${kind === 'revenue' ? '/revenue' : kind === 'scheduling' ? '/scheduling' : '/capability/agents-live'}?${params}`;
}
