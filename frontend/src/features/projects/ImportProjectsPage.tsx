import { industryProducts } from '../../shared/projects/industryProduct';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { projectsApi } from '../../shared/projects/api';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';

export function ImportProjectsPage() {
  const { data: reference, error } = useLiveQuery(projectsApi.importReference, '导入字典加载失败');
  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!reference) return <Loading />;
  const provinces = reference.provinces.map(({ name }) => name);
  const options: Record<string, string[]> = {
    行业版产品: industryProducts,
    省分: provinces,
    协作省份: provinces,
    客户所属行业: reference.industries.map(({ label }) => label),
    项目阶段: ['方案交流', '招投标', '已终止'],
    签约主体: ['省分签约', '数科签约'],
  };
  const fieldOptions = (field: string, values: Record<string, string>) => {
    if (field !== '地市') return options[field] ? ['', ...options[field]] : undefined;
    const province = reference.provinces.find(({ name }) => name === values['省分']);
    return [
      '',
      ...reference.cities
        .filter(
          ({ provinceId, legacyMunicipalityCity }) =>
            provinceId === province?.id && !legacyMunicipalityCity,
        )
        .map(({ name }) => name),
    ];
  };

  return (
    <ImportWizardPage
      config={{
        api: projectsApi,
        templateKey: 'OPPORTUNITIES',
        manualSelectionAfterRepair: true,
        fieldOptions,
        multipleFieldOptions: (field) =>
          field === '应用场景' ? reference.applicationScenarios : undefined,
        title: '商机',
        province: {
          field: '省分',
          secondaryField: '协作省份',
          names: provinces,
          cityField: '地市',
        },
        backTo: '/opportunities',
        backLabel: '返回商机列表',
        amountFields: ['项目总金额（万）'],
        multilineFields: ['客户需求', '首条项目进展', '下一步动作', '备注'],
        rowFieldGroups: [
          {
            title: '基础与归属',
            fields: [
              '省分',
              '地市',
              '协作省份',
              '项目名称',
              '客户名称',
              '客户所属行业',
              '行业版产品',
              '项目阶段',
              '签约主体',
              '项目负责人',
              '拟招标月份',
              '应用场景',
            ],
          },
          {
            title: '预计金额',
            fields: [
              '项目总金额（万）',
              '5G工业专网预计金额（万）',
              '格物工业互联网平台预计金额（万）',
              '工业大数据平台预计金额（万）',
              '万悟工业智能体平台预计金额（万）',
            ],
          },
          {
            title: '需求与进展',
            fields: ['客户需求', '首条项目进展', '下一步动作', '备注'],
          },
        ],
        noDuplicateMessage: '未发现相似项目',
        uploadHint:
          '直辖市的省分填写市名，地市填写区县。项目负责人可用分号分隔；三化类别按预计金额自动识别，有值（含 0）即包含该类别，至少填写一项。',
        previewHint:
          '同省同地市内比对项目名称。文件内完全同名仅保留首条；库内同名及高度相似须差异说明，其他相似项目需确认。',
      }}
    />
  );
}
