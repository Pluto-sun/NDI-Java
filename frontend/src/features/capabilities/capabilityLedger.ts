import type { LedgerRules } from '../../shared/ui/ledgerState';
export const capabilityRules: Record<string, LedgerRules> = {
  gewu: {
    provinceId: 'id',
    cityId: 'id',
    deploymentVersion: 'text',
    connected: ['是', '否'],
    search: 'text',
  },
  'gewu-devices': {
    from: 'month',
    to: 'month',
    provinceId: 'id',
    project: 'text',
    customer: 'text',
  },
  wangwu: { reviewer: 'text', place: 'text', progress: 'text' },
  'agents-live': { reviewer: 'text', provinceId: 'id' },
  'agents-development': { reviewer: 'text', provinceId: 'id' },
  'agent-reviews': {
    search: 'text',
    provinceId: 'id',
    view: ['REVIEWED', 'DRAFT', 'PENDING_REVIEW'],
  },
};
export const capabilityLabels: Record<string, string> = {
  provinceId: '省分',
  cityId: '地市',
  deploymentVersion: '部署版本',
  connected: '上一周期设备接入',
  search: '关键词',
  from: '起始统计月份',
  to: '结束统计月份',
  project: '项目名称',
  customer: '客户名称',
  reviewer: '接口人',
  place: '部署地点',
  progress: '部署进度',
  view: '评审视图',
  REVIEWED: '正式评审结果',
  DRAFT: '草稿／退回',
  PENDING_REVIEW: '待评审',
};
