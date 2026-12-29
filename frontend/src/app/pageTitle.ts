import { matchPath } from 'react-router-dom';
import { intelligenceTitles } from '../features/capabilities/IntelligencePages';

const pageTitles: Record<string, string> = {
  '/external/gewu/': '格物能力指标驾驶舱',
  '/workbench': '商机驾驶舱',
  '/workbench/revenue': '工业三化计收驾驶舱',
  '/workbench/scheduling': '工业三化排产驾驶舱',
  '/workbench/wangwu': '万悟能力指标驾驶舱',
  '/projects': '项目列表',
  '/projects/merges': '合并记录',
  '/projects/governance': '异常计收治理',
  '/projects/new': '新建项目',
  '/projects/import': '项目导入',
  '/projects/:id': '项目详情',
  '/opportunities': '商机列表',
  '/opportunities/new': '新建商机',
  '/opportunities/import': '商机导入',
  '/opportunities/:id': '商机详情',
  '/benchmarks': '标杆项目分配',
  '/admin/digital-product-mappings': '数字化产品映射字典',
  '/revenue': '计收列表',
  '/revenue/organizations': '组织归属省份',
  '/revenue/new': '新增计收',
  '/revenue/import': '计收导入',
  '/revenue/:id': '计收详情',
  '/scheduling': '排产计划',
  '/scheduling/new': '新增排产',
  '/scheduling/:id': '排产详情',
  '/scheduling/import': '排产导入',
  '/capability/agent-reviews': '智能体评审结果',
  '/capability/agent-reviews/import': '评审结果导入',
  '/capability/agent-reviews/:id': '智能体评审详情',
  '/capability/gewu-devices': '已部署格物项目明细',
  '/capability/gewu-devices/import': '设备明细导入',
  '/capability/gewu-devices/:id': '设备明细详情',
  '/capability/gewu': '已部署格物项目清单',
  '/capability/gewu/:id': '格物部署详情',
  '/capability/gewu/import': '格物部署导入',
  '/approvals': '审批待办',
  '/approvals/:id': '申请详情',
  '/notifications': '消息通知',
  '/account': '个人设置',
  '/admin/accounts/import': '账号导入',
  '/admin/accounts': '账号与组织',
  '/admin/permissions': '角色权限配置',
  '/admin/approval-policies': '审批规则配置',
  '/admin/list-columns': '列表列配置',
  '/admin/feedback': '意见收集',
  '/admin/backups': '备份管理',
  '/admin/inactivity': '督办管理',
  '/admin/reminder-recipients': '督办接收人配置',
  '/admin/reviewer-provinces': '接口人范围',
  '/admin/historical-snapshots': '历史快照导入',
  '/admin/historical-snapshots/import': '历史快照导入',
};

for (const [kind, title] of Object.entries(intelligenceTitles)) {
  pageTitles[`/capability/${kind}`] = title;
  pageTitles[`/capability/${kind}/import`] = `${title}导入`;
  pageTitles[`/capability/${kind}/:id`] = `${title}详情`;
}

export function pageTitle(pathname: string) {
  return (
    pageTitles[pathname] ??
    Object.entries(pageTitles).find(
      ([pattern]) => pattern.includes(':') && matchPath(pattern, pathname),
    )?.[1]
  );
}
