export const modules = {
  AUTH: '登录认证',
  ACCOUNT: '账号管理',
  OPPORTUNITY: '商机',
  FORMAL: '正式项目',
  PRODUCTION: '排产',
  REVENUE: '计收',
  BENCHMARK: '标杆',
  DIGITAL_MAPPING: '数字化产品映射',
  GEWU: '格物设备',
  WANGWU: '万悟',
  AGENT: '智能体',
  APPROVAL: '审批',
  NOTIFICATION: '消息通知',
  ADMIN: '系统管理',
  BACKUP: '备份管理',
  FEEDBACK: '意见收集',
  OTHER: '其他',
};
export const actions = {
  LOGIN: '登录',
  LOGOUT: '登出',
  CREATE: '新建',
  UPDATE: '编辑',
  DELETE: '删除',
  IMPORT: '导入',
  EXPORT: '导出',
  SUBMIT: '提交',
  APPROVE: '审批通过',
  REJECT: '驳回',
  WITHDRAW: '撤回',
  CONVERT: '转换',
  MERGE: '合并',
  ROLLBACK: '回滚',
  CONFIGURE: '配置',
  UPLOAD: '上传',
  DOWNLOAD: '下载',
  OTHER: '其他',
};
export const results = { SUCCESS: '成功', FAILURE: '失败' };
export interface LogRow {
  id: string;
  occurredAt: string;
  actorName: string | null;
  actorLogin: string | null;
  actorRoles: string | null;
  module: keyof typeof modules;
  actionType: keyof typeof actions;
  result: keyof typeof results;
  targetLabel: string | null;
  summary: string;
  displaySummary: string;
  resourceLabel: string;
  eventType: string;
  resourceType: string;
  resourceId: string | null;
  clientIp: string | null;
}
export interface LogDetail extends LogRow {
  requestId: string | null;
  actorId: string | null;
  detail: Record<string, unknown> | null;
  lookupFailed: boolean;
  currentRecords: {
    resourceType: string;
    resourceId: string;
    data: Record<string, unknown>;
  }[];
}
