import { requestAt } from '../../shared/api/http';

export const root = '/api/v1/capability/gewu-deployments';
export const api = <T>(path: string, init?: RequestInit) => requestAt<T>(root, path, init);
export const title = '已部署格物项目清单';
export const primary = [
  '接口人',
  '省份',
  '地市',
  '客户名称',
  '项目名称',
  '制造类型',
  '国民经济行业分类',
  '所属行业',
  '部署版本',
  '上一周期是否已接设备',
];
export const counters = ['物模型总数', '接入设备总数量', '协议数量', '日均上报数据量'];
export const optional = [...counters, '设备接入日期', '是否最新工具包', '是否可升级工具包', '备注'];
export const columns = [
  '项目名称',
  '客户名称',
  '省份',
  '地市',
  '接口人',
  ...primary.slice(5),
  ...optional,
];

export interface Input {
  provinceId: string;
  cityId: string;
  fields: Record<string, string>;
}
export interface Deployment extends Input {
  canMaintainDevices?: boolean;
  id: string;
  version: number;
}
export interface Reference {
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string }[];
  options: Record<string, string[]>;
}
