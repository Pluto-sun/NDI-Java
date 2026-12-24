import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';

import { api, optional, primary, Reference, root } from './deploymentModel';
const importApi = tabularImportApi(root);
const loadImportReference = (signal: AbortSignal) =>
  api<Reference>('/reference-data?purpose=import', { signal });
export function ImportGewuDeploymentsPage() {
  const { data: reference, error } = useLiveQuery(loadImportReference, '组织目录加载失败');
  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!reference) return <Loading />;
  return (
    <ImportWizardPage
      config={{
        api: importApi,
        templateKey: 'GEWU_DEPLOYMENTS',
        title: '格物部署',
        province: {
          field: '省份',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市',
        },
        backTo: '/capability/gewu',
        amountUnit: '',
        amountFields: [],
        multilineFields: ['备注'],
        rowFieldGroups: [
          { title: '基础与归属', fields: primary },
          { title: '设备接入与工具包', fields: optional },
        ],
        rowTitleFields: ['项目名称', '客户名称', '部署版本'],
        rowLocationFields: ['省份', '地市'],
        noDuplicateMessage: '同一项目的多套部署可分别登记。',
        uploadHint: '上传 Excel 后确认字段映射，再预检省市归属及必填信息。',
        previewHint: '确认后仅导入选中的通过行。',
        fieldOptions: (field, values) => {
          if (field === '省份') return ['', ...reference.provinces.map(({ name }) => name)];
          if (field === '地市') {
            const province = reference.provinces.find(({ name }) => name === values['省份']);
            return [
              '',
              ...reference.cities
                .filter(({ provinceId }) => provinceId === province?.id)
                .map(({ name }) => name),
            ];
          }
          const options = reference.options[field];
          return options ? ['', ...options] : undefined;
        },
      }}
    />
  );
}
