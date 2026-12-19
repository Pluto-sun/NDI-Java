export const deviceFields = [
  '接入设备名称',
  '当月新增接入设备数量',
  '设备厂商名称',
  '设备是否可直接连网',
  '设备连网方式',
  '接入协议（平台侧）',
  '接入协议（设备侧）',
  '协议插件',
  '日均数据采集量（条）',
  '使用物模型名称',
  '物模型 TDL',
  '所属工厂',
  '所属车间',
  '所属产线',
  '主要工艺',
];
export const required = new Set([
  '接入设备名称',
  '当月新增接入设备数量',
  '设备是否可直接连网',
  '设备连网方式',
  '接入协议（平台侧）',
  '接入协议（设备侧）',
  '日均数据采集量（条）',
  '使用物模型名称',
]);
export const counts = new Set(['当月新增接入设备数量', '日均数据采集量（条）']);
export interface Device {
  id: string;
  month: string;
  fields: Record<string, string>;
  version: number;
}
export interface Listing {
  items: Device[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  canMaintain: boolean;
  canDelete: boolean;
}
