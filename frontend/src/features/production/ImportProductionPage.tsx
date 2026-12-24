import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { expandScientificAmount } from './amounts';
import { productionApi, productionImportApi, type Reference } from './api';
import { useProductionListReturn } from './hooks/useProductionListReturn';

const amountLabels: Record<string, string> = {
  '工业专网排产（万元）': '工业专网产品收入排产',
  '格物平台排产（万元）': '格物工业互联网平台-政企运营平台预计下单金额',
  '格物工业互联网平台-数智业务管理系统预计计收金额':
    '格物工业互联网平台-数智业务管理系统预计计收金额',
  '工业大数据排产（万元）': '工业大数据平台-政企运营平台预计下单金额',
  '工业大数据平台-数智业务管理系统预计计收金额': '工业大数据平台-数智业务管理系统预计计收金额',
  '万悟平台排产（万元）': '万悟工业智能体平台-政企运营平台预计下单金额',
  '万悟工业智能体平台-数智业务管理系统预计计收金额':
    '万悟工业智能体平台-数智业务管理系统预计计收金额',
};

export function ImportProductionPage() {
  const backTo = useProductionListReturn();
  const [reference, setReference] = useState<Reference>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    productionApi
      .importReference()
      .then((result) => {
        if (active) setReference(result);
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!reference) {
    return (
      <>
        <Link className="secondary-button" to={backTo}>
          返回排产计划
        </Link>
        {error ? <Feedback tone="error">{error}</Feedback> : <Loading />}
      </>
    );
  }

  return (
    <ImportWizardPage
      config={{
        api: productionImportApi,
        templateKey: 'PRODUCTION',
        title: '排产',
        province: {
          field: '省分',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市',
        },
        backTo,
        fieldOptions: (field, values) => {
          if (field === '省分') return ['', ...reference.provinces.map((item) => item.name)];
          if (field !== '地市') return undefined;
          const province = reference.provinces.find((item) => item.name === values['省分']);
          return [
            '',
            ...reference.cities
              .filter((city) => city.provinceId === province?.id)
              .map((city) => city.name),
          ];
        },
        entryHint: '从排产计划列表开始导入 Excel。',
        formatAmount: expandScientificAmount,
        hiddenRowFields: ['三化类别'],
        amountFields: Object.keys(amountLabels),
        requireAmountMapping: true,
        multilineFields: ['产品简介', '备注'],
        rowFieldGroups: [
          {
            title: '基础信息',
            fields: ['接口人', '排产月份', '省分', '地市', '项目名称', '客户名称', '项目状态'],
          },
          {
            title: '排产金额（万元）',
            fields: Object.keys(amountLabels),
          },
          {
            title: '补充说明',
            fields: ['产品简介', '备注'],
          },
        ],
        fieldLabel: (field) => amountLabels[field] ?? field,
        noDuplicateMessage: '未发现重复排产',
        uploadHint: '至少填写一项大于 0 的排产金额，三化类别按金额识别。',
        previewHint: '同月份、同省市、同项目与客户只允许一条排产记录。',
      }}
    />
  );
}
