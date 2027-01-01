import { retiredLiveFields, isLiveField, liveValues } from '../../shared/liveAgentFields';
import { useSearchParams } from 'react-router-dom';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import type { ImportTemplateKey } from '../../shared/imports/importTemplateApi';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';

import { LiveAgentImportTabs } from './LiveAgentImportTabs';
import { MonthlyTokenImportDialog } from './MonthlyTokenImportDialog';

import { base, intelligenceTitles, Kind, Reference, root } from './intelligenceModel';
const intelligenceTemplateKeys: Record<Kind, ImportTemplateKey> = {
  wangwu: 'WANGWU',
  'agents-live': 'AGENTS_LIVE',
  'agents-development': 'AGENTS_DEVELOPMENT',
};

export function IntelligenceImport({ kind, refData: ref }: { kind: Kind; refData: Reference }) {
  const [params, setParams] = useSearchParams();
  const showMonthlyImport = kind === 'agents-live' && params.get('type') === 'monthly-token';
  const switchImport = (monthly: boolean) =>
    setParams(monthly ? { type: 'monthly-token' } : {}, { replace: true });
  if (showMonthlyImport) return <MonthlyTokenImportDialog onSwitch={switchImport} />;

  const api = tabularImportApi(root(kind));
  if (kind === 'agents-live') {
    const load = api.importTask;
    api.importTask = async () => {
      const task = await load();
      if (!task) return null;
      return {
        ...task,
        inspection: { ...task.inspection, fields: task.inspection.fields.filter(isLiveField) },
        fieldRules: task.fieldRules.filter((rule) => isLiveField(rule.name)),
        configuration: {
          ...task.configuration,
          fieldMapping: liveValues(task.configuration.fieldMapping),
        },
      };
    };
  }
  return (
    <ImportWizardPage
      renderHeading={
        kind === 'agents-live'
          ? (busy) => (
              <LiveAgentImportTabs monthly={false} disabled={busy} onChange={switchImport} />
            )
          : undefined
      }
      config={{
        api,
        hiddenRowFields: kind === 'agents-live' ? retiredLiveFields : undefined,
        templateKey: intelligenceTemplateKeys[kind],
        title: intelligenceTitles[kind],
        province: { field: '省分', names: ref.provinces.map(({ name }) => name) },
        backTo: base(kind),
        amountFields: [],
        multilineFields:
          kind === 'wangwu' ? ['部署地点'] : ['智能体功能简述', '智能体包含组件情况'],
        rowFieldGroups:
          kind === 'wangwu'
            ? [
                {
                  title: '基础与部署信息',
                  fields: [
                    '接口人',
                    '省分',
                    '部署地点',
                    '具体名称',
                    '部署进度',
                    '部署版本',
                    '版本更新日期',
                  ],
                },
              ]
            : kind === 'agents-live'
              ? [
                  {
                    title: '基础与归属',
                    fields: [
                      '接口人',
                      '省分',
                      '省分智能化接口人',
                      '环节',
                      '智能体名称',
                      '应用项目名称',
                      '最终客户名称',
                    ],
                  },
                  {
                    title: '计收与上线',
                    fields: ['是否为三方生态迁移', '上线月份', '计收月份'],
                  },
                  {
                    title: '功能与组件',
                    fields: ['智能体功能简述', '智能体包含组件情况'],
                  },
                ]
              : [
                  {
                    title: '基础与归属',
                    fields: [
                      '接口人',
                      '省分',
                      '省分智能化接口人',
                      '环节',
                      '智能体名称',
                      '应用项目名称',
                      '最终客户名称',
                    ],
                  },
                  {
                    title: '进度与计收',
                    fields: [
                      '状态',
                      '是否为三方生态迁移',
                      '开发进度',
                      '智能体开发开始时间',
                      '是否计收',
                      '计收月份',
                    ],
                  },
                  {
                    title: '功能与组件',
                    fields: ['智能体功能简述', '智能体包含组件情况'],
                  },
                ],
        rowLocationFields: ['省分'],
        rowTitleFields: ['具体名称', '智能体名称', '接口人'],
        uploadHint: '选择 Excel 工作表并核对映射。月份请填写 YYYY-MM。',
        noDuplicateMessage: '字段校验通过',
        previewHint: '确认后导入选中的通过行。',
        fieldOptions: (field) =>
          field === '省分'
            ? ['', ...ref.provinces.map((item) => item.name)]
            : ref.options[field]
              ? ['', ...ref.options[field]]
              : undefined,
      }}
    />
  );
}
