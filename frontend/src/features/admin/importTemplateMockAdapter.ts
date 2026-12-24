import type { TemplateFieldRequirement } from '../../shared/imports/templateHeaderColors';

export type ImportTemplateKey =
  | 'FORMAL_PROJECTS'
  | 'OPPORTUNITIES'
  | 'HISTORICAL_SNAPSHOTS'
  | 'PRODUCTION'
  | 'REVENUE'
  | 'GEWU_DEPLOYMENTS'
  | 'GEWU_DEVICES'
  | 'WANGWU'
  | 'AGENTS_LIVE'
  | 'AGENTS_DEVELOPMENT'
  | 'AGENT_REVIEWS';

export interface ImportTemplateFieldConfig {
  fieldKey: string;
  label: string;
  requirement: TemplateFieldRequirement;
  enabled: boolean;
  /** 系统必填字段锁定，不可隐藏 */
  locked: boolean;
  customNote: string;
}

export interface ImportTemplateConfig {
  templateKey: ImportTemplateKey;
  title: string;
  routeHint: string;
  version: number;
  fields: ImportTemplateFieldConfig[];
}

function f(
  fieldKey: string,
  label: string,
  requirement: TemplateFieldRequirement,
  customNote: string,
  enabled = true,
): ImportTemplateFieldConfig {
  return {
    fieldKey,
    label,
    requirement,
    enabled: requirement === 'REQUIRED' ? true : enabled,
    locked: requirement === 'REQUIRED',
    customNote,
  };
}

/**
 * TODO(API): 接入后端导入模板字段配置接口（GET/PUT /api/v1/admin/import-templates/{templateKey}
 * 及 POST .../reset-default）后，移除本本地 mock 适配层。
 */
export const INITIAL_IMPORT_TEMPLATES: ImportTemplateConfig[] = [
  {
    templateKey: 'FORMAL_PROJECTS',
    title: '正式项目导入',
    routeHint: '/projects/import',
    version: 1,
    fields: [
      f('unifiedName', '统一项目名称', 'REQUIRED', '与合同/立项全称保持一致，不含首尾空格'),
      f('refNo', '合同/业务编号', 'REQUIRED', '优先填写正式合同编号；无合同时填业务编号'),
      f('province', '归属省分', 'REQUIRED', '填写标准省分全称，如“广东省”'),
      f('customerName', '客户名称', 'REQUIRED', '填写最终客户全称'),
      f('industry', '客户所属行业', 'CONDITIONAL', '按国标大类填写；已关联商机时可自动继承'),
      f('signYear', '签约年份', 'REQUIRED', '4位年份，如 2026'),
      f('contractAmount', '合同签约总额（万元）', 'REQUIRED', '纯数字，保留最多2位小数'),
      f(
        'net5gAmount',
        '5G工业专网金额（万元）',
        'CONDITIONAL',
        '四类产品金额至少一项大于0，未使用填 0',
      ),
      f('gewuAmount', '格物平台金额（万元）', 'CONDITIONAL', '未使用填 0'),
      f('bigDataAmount', '工业大数据金额（万元）', 'CONDITIONAL', '未使用填 0'),
      f('wangwuAmount', '万悟平台金额（万元）', 'CONDITIONAL', '未使用填 0'),
      f('remark', '备注说明', 'OPTIONAL', '可填写特殊归属或双算说明，最多200字'),
    ],
  },
  {
    templateKey: 'OPPORTUNITIES',
    title: '商机导入',
    routeHint: '/opportunities/import',
    version: 1,
    fields: [
      f('projectName', '商机项目名称', 'REQUIRED', '请勿与既有在途商机重名'),
      f('province', '归属省分', 'REQUIRED', '填写标准省分名称'),
      f('city', '归属地市', 'CONDITIONAL', '省分非总部时必填'),
      f('customerName', '客户名称', 'REQUIRED', '填写客户主体全称'),
      f('industry', '客户行业', 'REQUIRED', '下拉字典标准值'),
      f('stage', '当前阶段', 'REQUIRED', '如：线索收集/方案交流/招投标/签约转化'),
      f('totalAmount', '预计总金额（万元）', 'REQUIRED', '应等于或大于四类产品金额之和'),
      f('expectedSignDate', '预计签约月份', 'CONDITIONAL', '格式 YYYY-MM，招投标阶段必填'),
      f('ownerName', '项目负责人', 'OPTIONAL', '填写联通域账号或姓名'),
    ],
  },
  {
    templateKey: 'HISTORICAL_SNAPSHOTS',
    title: '历史快照导入',
    routeHint: '/admin/historical-snapshots/import',
    version: 1,
    fields: [
      f('snapshotMonth', '快照月份', 'REQUIRED', '格式 YYYY-MM；覆盖已有真实快照月需管理员强确认'),
      f('province', '月末归属省分', 'REQUIRED', '标准省分名称'),
      f('city', '地市', 'CONDITIONAL', '非直辖市/总部时填写'),
      f('industry', '月末客户所属行业', 'REQUIRED', '标准行业分类名称'),
      f('stage', '月末阶段', 'REQUIRED', '支持商机各阶段及“已终止”'),
      f('totalAmount', '月末项目总金额（万元）', 'REQUIRED', '单位：万元，每行计一个项目'),
      f('net5gAmount', '5G专网月末金额（万元）', 'CONDITIONAL', '四项产品金额必填，未使用填 0'),
      f('gewuAmount', '格物月末金额（万元）', 'CONDITIONAL', '未使用填 0'),
      f('bigDataAmount', '工业大数据月末金额（万元）', 'CONDITIONAL', '未使用填 0'),
      f('wangwuAmount', '万悟月末金额（万元）', 'CONDITIONAL', '未使用填 0'),
    ],
  },
  {
    templateKey: 'PRODUCTION',
    title: '排产计划导入',
    routeHint: '/scheduling/import',
    version: 1,
    fields: [
      f('planMonth', '排产月份', 'REQUIRED', '格式 YYYY-MM'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('projectName', '项目名称', 'REQUIRED', '与商机/正式项目名称保持一致'),
      f('contractNo', '合同/业务编号', 'CONDITIONAL', '已签约项目必填'),
      f('plannedAmount', '计划排产金额（万元）', 'REQUIRED', '纯数字，单位：万元'),
      f('productType', '所属三化类别', 'REQUIRED', '网络化 / 数字化 / 智能化'),
      f('remark', '排产说明', 'OPTIONAL', '选填，最多200字'),
    ],
  },
  {
    templateKey: 'REVENUE',
    title: '计收记录导入',
    routeHint: '/revenue/import',
    version: 1,
    fields: [
      f('revenueMonth', '计收月份', 'REQUIRED', '格式 YYYY-MM'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('projectName', '项目名称', 'REQUIRED', '计收对应的项目名称'),
      f('contractNo', '合同编号', 'CONDITIONAL', '合同编号与业务编号至少填一项'),
      f('recognizedAmount', '认定金额（万元）', 'REQUIRED', '支持高精度小数，最多15位小数'),
      f('sourceType', '计收来源', 'CONDITIONAL', '省分上报 / 总部下发'),
      f('remark', '备注', 'OPTIONAL', '选填'),
    ],
  },
  {
    templateKey: 'GEWU_DEPLOYMENTS',
    title: '格物部署导入',
    routeHint: '/capability/gewu/import',
    version: 1,
    fields: [
      f('projectName', '部署项目名称', 'REQUIRED', '填写已部署格物项目全称'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('deployDate', '部署日期', 'REQUIRED', '格式 YYYY-MM-DD'),
      f('thingModelCount', '物模型总数', 'CONDITIONAL', '非负整数'),
      f('deviceCount', '接入设备总数量', 'CONDITIONAL', '非负整数'),
      f('protocolCount', '协议数量', 'OPTIONAL', '非负整数'),
    ],
  },
  {
    templateKey: 'GEWU_DEVICES',
    title: '格物设备明细导入',
    routeHint: '/capability/gewu-devices/import',
    version: 1,
    fields: [
      f('projectName', '所属格物项目', 'REQUIRED', '须匹配已部署格物项目清单'),
      f('reportMonth', '统计月份', 'REQUIRED', '格式 YYYY-MM'),
      f('deviceType', '设备类型', 'REQUIRED', '填写工业设备分类'),
      f('onlineCount', '在线设备数', 'CONDITIONAL', '非负整数'),
      f('totalCount', '累计接入数', 'REQUIRED', '非负整数'),
      f('remark', '补充说明', 'OPTIONAL', '选填'),
    ],
  },
  {
    templateKey: 'WANGWU',
    title: '万悟部署导入',
    routeHint: '/capability/wangwu/import',
    version: 1,
    fields: [
      f('projectName', '部署项目名称', 'REQUIRED', '填写万悟平台部署项目名称'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('deployVersion', '平台版本', 'CONDITIONAL', '如 v2.4'),
      f('deployDate', '上线日期', 'REQUIRED', '格式 YYYY-MM-DD'),
      f('remark', '备注', 'OPTIONAL', '选填'),
    ],
  },
  {
    templateKey: 'AGENTS_LIVE',
    title: '已上线智能体导入（含月度 Token）',
    routeHint: '/capability/agents-live/import',
    version: 1,
    fields: [
      f('agentName', '智能体名称', 'REQUIRED', '填写已上线智能体全称'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('industry', '应用场景行业', 'REQUIRED', '标准行业分类'),
      f('goLiveDate', '上线日期', 'REQUIRED', '格式 YYYY-MM-DD'),
      f('monthlyTokens', '月度 Token 消耗量', 'CONDITIONAL', '导入月度 Token 时必填，非负整数'),
      f('remark', '备注', 'OPTIONAL', '选填'),
    ],
  },
  {
    templateKey: 'AGENTS_DEVELOPMENT',
    title: '开发中智能体导入',
    routeHint: '/capability/agents-development/import',
    version: 1,
    fields: [
      f('agentName', '智能体名称', 'REQUIRED', '填写开发中智能体名称'),
      f('province', '归属省分', 'REQUIRED', '标准省分名称'),
      f('stage', '研发阶段', 'REQUIRED', '需求分析 / 开发联调 / 试运行'),
      f('plannedGoLive', '计划上线月份', 'CONDITIONAL', '格式 YYYY-MM'),
      f('remark', '备注', 'OPTIONAL', '选填'),
    ],
  },
  {
    templateKey: 'AGENT_REVIEWS',
    title: '智能体评审导入',
    routeHint: '/capability/agent-reviews/import',
    version: 1,
    fields: [
      f('agentName', '智能体名称', 'REQUIRED', '评审对象智能体名称'),
      f('province', '申报省分', 'REQUIRED', '标准省分名称'),
      f('reviewDate', '评审日期', 'REQUIRED', '格式 YYYY-MM-DD'),
      f('reviewResult', '评审结论', 'REQUIRED', '通过 / 有条件通过 / 退回'),
      f('score', '综合评分', 'CONDITIONAL', '0-100 数值'),
      f('comments', '专家评审意见', 'OPTIONAL', '选填，最多500字'),
    ],
  },
];

export function cloneTemplates(): ImportTemplateConfig[] {
  return INITIAL_IMPORT_TEMPLATES.map((tpl) => ({
    ...tpl,
    fields: tpl.fields.map((field) => ({ ...field })),
  }));
}

export function getDefaultImportTemplate(key: ImportTemplateKey): ImportTemplateConfig {
  const found = INITIAL_IMPORT_TEMPLATES.find((tpl) => tpl.templateKey === key);
  if (!found) throw new Error(`未知导入模板: ${key}`);
  return {
    ...found,
    fields: found.fields.map((field) => ({ ...field })),
  };
}
