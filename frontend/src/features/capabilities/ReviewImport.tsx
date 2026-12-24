import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';

import { appFields, base, Reference, resultFields, root } from './reviewModel';
export function ReviewImport({ reference }: { reference: Reference }) {
  return (
    <ImportWizardPage
      config={{
        api: tabularImportApi(root),
        templateKey: 'AGENT_REVIEWS',
        title: '智能体评审结果',
        province: { field: '省分', names: reference.provinces.map(({ name }) => name) },
        backTo: base,
        amountFields: ['申请认定金额（万元）', '认定金额（万元）'],
        amountUnit: '万元',
        multilineFields: ['评审说明'],
        rowFieldGroups: [
          { title: '申请信息', fields: ['省分', ...appFields] },
          { title: '评审结果', fields: resultFields },
        ],
        rowTitleFields: ['合同编号', '智能体应用项目名称'],
        rowLocationFields: ['省分'],
        uploadHint:
          '单次最多 2000 行、20 MB。材料状态由实际附件计算，无需映射。接口人导入申请草稿；管理员可导入完整历史结果。',
        previewHint: '导入不会自动提交评审。历史结果不会伪造数智审核记录。',
        noDuplicateMessage: '合同编号全局判重',
        fieldOptions: (f) =>
          f === '省分'
            ? ['', ...reference.provinces.map((p) => p.name)]
            : reference.options[f]
              ? ['', ...reference.options[f]]
              : undefined,
      }}
    />
  );
}
