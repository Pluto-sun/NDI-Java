import { canonical } from './provinces.ts';
const ledgerPaths = {
  revenue: '/revenue',
  scheduling: '/scheduling',
  live: '/capability/agents-live',
  token: '/capability/agents-live',
  development: '/capability/agents-development',
  deployment: '/capability/wangwu',
};
export type LedgerKind = keyof typeof ledgerPaths;
export function ledgerDrillUrl(
  kind: LedgerKind,
  name: string,
  provinces: readonly { id: string; name: string }[],
  year?: number,
  currentMonth = 12,
): string | null {
  const params = new URLSearchParams();
  if (!name && (kind === 'revenue' || kind === 'scheduling')) return null;
  if (name) {
    const matches = provinces.filter((p) => canonical(p.name) === canonical(name));
    if (matches.length !== 1) return null;
    params.set(kind === 'revenue' ? 'province' : 'provinceId', matches[0].id);
  }
  if (kind === 'deployment') params.set('progress', '已部署');
  else if (kind === 'live' || kind === 'token' || kind === 'development') {
    if (!year) return null;
    params.set('year', String(year));
    params.set('yearBasis', kind);
  } else if (year) {
    for (let month = 1; month <= currentMonth; month++)
      params.append('month', `${year}-${String(month).padStart(2, '0')}`);
  }
  return ledgerPaths[kind] + '?' + params;
}
