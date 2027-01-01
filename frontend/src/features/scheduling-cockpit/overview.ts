import { requestAt } from '../../shared/api/http';
import { formatWan as formatMoney } from '../../shared/cockpit/moneyFormat';
export { formatMoney };

export interface Amounts {
  planned: string;
  recognized: string;
  gap: string;
  rate: string | null;
}

export interface OverviewMonth {
  month: string;
  amounts: Amounts;
  plannedIncrease: string | null;
  recognizedIncrease: string | null;
}

export interface OverviewProvince {
  key: string;
  name: string;
  adcode: string | null;
  province: boolean;
  total: Amounts;
  months: Amounts[];
}

export interface Overview {
  authorizedProvinces: string[];
  plannedProjects: number;
  recognizedProjects: number;
  total: Amounts;
  productionScope: 'NATIONAL' | 'PROVINCE' | 'CITY';
  revenueScope: 'NATIONAL' | 'PROVINCE';
  empty: boolean;
  categories: { name: string; amounts: Amounts }[];
  months: OverviewMonth[];
  provinces: OverviewProvince[];
}

export function fetchOverview(from: string, to: string, signal: AbortSignal, province: string) {
  const query = new URLSearchParams({ from, to });
  if (province) query.set('province', province);
  if (from.slice(0, 4) !== to.slice(0, 4)) throw new Error('请选择同一年份');
  return requestAt<Overview>('/api/v1/production', '/plans/scheduling-overview?' + query, {
    signal,
    cache: 'no-store',
  });
}

export function formatRate(value: string | null) {
  return value === null
    ? '—'
    : Number(value).toLocaleString('zh-CN', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }) + '%';
}

export function monthLabel(month: string, showYear: boolean) {
  return showYear ? month : Number(month.slice(5)) + '月';
}

export function amountDescription(amounts: Omit<Amounts, 'gap'>) {
  return `排产 ${formatMoney(amounts.planned)} 万元 · 计收 ${formatMoney(amounts.recognized)} 万元 · 兑现率 ${formatRate(amounts.rate)}`;
}
