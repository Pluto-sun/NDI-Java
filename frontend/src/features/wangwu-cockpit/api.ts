import { requestAt } from '../../shared/api/http';
export interface WangwuOverview {
  authorizedProvinces: string[];
  scope: 'NATIONAL' | 'PROVINCE' | 'CITY';
  generatedAt: string;
  agents: number;
  components: number;
  tokenAmount: string;
  customers: number;
  provinces: number;
  statuses: { name: string; count: number }[];
  stages: {
    name: string;
    live: number;
    completed: number;
    developing: number;
    unspecified: number;
  }[];
  regions: {
    id: string;
    name: string;
    adcode: string | null;
    amount: string;
    tokenRecords: number;
  }[];
  customerTokens: {
    name: string;
    count: number;
    amount: string;
    agents: { id: string; name: string; stage: string; amount: string; tokenRecords: number }[];
  }[];
  customerRanking: { name: string; count: number }[];
  quality: {
    missingStatus: number;
    missingStage: number;
    missingCustomer: number;
    pending: number;
    agentsWithoutTokens: number;
  };
}
export const loadOverview = (signal: AbortSignal, province: string) =>
  requestAt<WangwuOverview>(
    '/api/v1/capability/wangwu-cockpit',
    province ? '?' + new URLSearchParams({ province }) : '',
    { signal, cache: 'no-store' },
  );
export const number = (value: number | string) =>
  Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
