import { requestAt } from '../../shared/api/http';

import { type CapabilityFile } from './CapabilityAttachments';

export const canReadAgentReviews = (roles: string[]) =>
  roles.some((role) =>
    [
      'SYSTEM_ADMIN',
      'DS_INTELLIGENCE',
      'INTERFACE_REVIEWER',
      'PROVINCE_REPORTER',
      'PROVINCE_DIGITAL_LEADER',
      'PROVINCE_INTELLIGENT_LEADER',
    ].includes(role),
  );
export const root = '/api/v1/capability/agent-reviews',
  base = '/capability/agent-reviews';
export const appFields = [
  '接口人',
  '合同编号',
  '智能体应用项目名称',
  '最终客户名称',
  '项目状态',
  '申请认定金额（万元）',
];
export const resultFields = ['是否通过评阅', '智能体状态', '评审说明', '认定金额（万元）'];
export const states: Record<string, string> = {
  DRAFT: '草稿',
  PENDING_REVIEW: '待评审',
  RETURNED: '退回修改',
  WITHDRAWN: '已撤销',
  REVIEWED: '已评审',
};
export function checkAmount(value: string, label: string) {
  value = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(value)) throw new Error(label + '金额格式无效');
  const [integer, fraction = ''] = value.split('.');
  const amount = BigInt(integer) * 1000000n + BigInt((fraction + '000000').slice(0, 6));
  if (amount <= 0n || integer.replace(/^0+(?=\d)/, '').length > 16)
    throw new Error(label + '须大于0且最多16位整数，小数超过6位自动截断');
  return amount;
}
export interface Entry {
  id: string;
  provinceId: string | null;
  fields: Record<string, string>;
  result: Record<string, string>;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  historicalImport: boolean;
  materialSubmitted: boolean;
  canDeleteDraft: boolean;
}
export interface Reference {
  provinces: { id: string; name: string }[];
  canCreate: boolean;
  canImport: boolean;
  options: Record<string, string[]>;
}
export interface View {
  entry: Entry;
  materialSubmitted: boolean;
  canEdit: boolean;
  canReview: boolean;
  materials: CapabilityFile[];
  history: { action: string; detail: unknown; created_at: string }[];
}
export const api = <T>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
export const timestamp = (v: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(v));
export const referenceLoad = (signal: AbortSignal) => api<Reference>('/reference-data', { signal });
export const importReferenceLoad = (signal: AbortSignal) =>
  api<Reference>('/reference-data?purpose=import', { signal });
