import { displayImportedProjectStage } from '../../shared/ui/ProjectStageTabs';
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
    是否共创标杆: ['是', '否'],
    省分: provinces,
    协作省份: provinces,
    客户所属行业: reference.industries.map(({ label }) => label),
    项目阶段: reference.stages.map(({ label }) => label),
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
        manualSelectionAfterRepair: true,
        displayCell: (field, value) =>
          field === '项目阶段' ? displayImportedProjectStage(value) : value,
        fieldOptions,
        multipleFieldOptions: (field) =>
          field === '应用场景' ? reference.applicationScenarios : undefined,
        title: '项目',
        province: {
          field: '省分',
          secondaryField: '协作省份',
          names: provinces,
          cityField: '地市',
        },
        backTo: '/projects',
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
              '是否共创标杆',
              '项目阶段',
              '签约主体',
              '项目负责人',
              '拟招标月份',
              '应用场景',
            ],
          },
          {
            title: '金额与合同',
            fields: [
              '项目总金额（万）',
              '5G工业专网预计金额（万）',
              '格物工业互联网平台预计金额（万）',
              '工业大数据平台预计金额（万）',
              '万悟工业智能体平台预计金额（万）',
              '合同编号',
              '签约金额（万）',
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
