import { annualQuery, type AnnualScope } from '../../shared/cockpit/annualScope';
import { requestAt } from '../../shared/api/http';

export interface Money {
  network: string;
  digital: string;
  intelligent: string;
  total: string;
}
/**
 * 4 大类产品计收明细（单位：万元）。
 */
export interface ProductRevenueBreakdown {
  net5g: string;
  gewu: string;
  bigData: string;
  wangwu: string;
}
export interface Month {
  month: number;
  occurred: boolean;
  money: Money;
}
export interface Gewu {
  signedCount: number;
  recognizedCount: number;
  countGap: number;
  signedAmount: string;
  recognizedAmount: string;
  amountGap: string;
  countGapRate: string | null;
  amountGapRate: string | null;
}
export interface Region {
  key: string;
  name: string;
  adcode: string | null;
  geographic: boolean;
  organization: boolean;
  hasRevenue: boolean;
  months: Month[];
  total: Money;

  gewu: Gewu | null;
}
export interface AnnualOverview extends AnnualScope {
  nationalRevenue: boolean;
  projectScope: 'NATIONAL' | 'PROVINCE' | 'CITY';
  coveredProvinces: number;
  total: Money;
  months: Month[];
  regions: Region[];
  nationalProvinces: (Region & { adcode: string; products: ProductRevenueBreakdown })[];
  gewu: Gewu;
  conflicts: { contract: string; regions: string[] }[];
}

export function loadAnnualOverview(signal: AbortSignal, province: string, year: number) {
  return requestAt<AnnualOverview>(
    '/api/v1/revenue/cockpit',
    '/annual-overview' + annualQuery(year, province),
    { signal, cache: 'no-store' },
  );
}
