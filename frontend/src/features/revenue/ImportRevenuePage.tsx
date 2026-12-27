import { useEffect, useMemo, useState } from 'react';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { revenueApi, type Reference } from './api';
import { CreationApproverField } from './components/CreationApproverField';
import {
  cleanRevenueNumbers,
  changeSourceField,
  revenueProjectStatuses,
  sourceFieldOptions,
} from './sourceOptions';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

export function ImportRevenuePage() {
  const [approverId, setApproverId] = useState('');
  const importApi = useMemo(() => {
    const api = tabularImportApi('/api/v1/revenue/entries', () => ({
      approverId: approverId || null,
    }));
    const revise: typeof api.reviseImportRow = (id, row, revision, changes, signal) =>
      api.reviseImportRow(id, row, revision, cleanRevenueNumbers(changes), signal);
    return { ...api, reviseImportRow: revise };
  }, [approverId]);

  const [reference, setReference] = useState<Reference | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    revenueApi
      .importReference()
      .then((value) => {
        if (active) setReference(value);
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [revision]);

  if (error) {
    return (
      <Feedback tone="error">
        {error}
        <button className="text-button" onClick={() => setRevision((value) => value + 1)}>
          重新加载导入字典
        </button>
      </Feedback>
    );
  }
  if (!reference) return <Loading />;

  return (
    <ImportWizardPage
      config={{
        api: importApi,
        templateKey: 'REVENUE',
        beforeConfirm: !reference.directRecognition ? (
          <CreationApproverField value={approverId} onChange={setApproverId} optional />
        ) : undefined,
        title: '计收',
        province: {
          field: '省份名称',
          secondaryField: '对应省分（集成）',
          names: reference.provinces.map(({ name }) => name),
          cityField: '地市/组织名称',
        },
        amountUnit: '元',
        emptyValueLabel: '--',
        backTo: '/revenue',
        fieldOptions: (field, values) =>
          field === '对应省分（集成）'
            ? [
                '',
                ...reference.provinces.map((province) => province.name),
                ...reference.integratedOrganizations,
              ]
            : field === '项目状态'
              ? ['', ...revenueProjectStatuses]
              : sourceFieldOptions(field, values, reference, 'import'),
        changeRowField: (values, field, value) =>
          changeSourceField(values, field, value, reference),
        amountFields: ['条款金额', '产品本月计收不含税额/标品含税收入', '认定金额'],
        rowTitleFields: ['项目名称', '自然客户名称', '合同编号', '条款编号'],
        rowLocationFields: ['省份名称', '地市/组织名称'],
        rowFieldGroups: [
          {
            title: '账期与归属',
            fields: [
              '月账期',
              '费用账期',
              '省份名称',
              '地市/组织名称',
              '系统分类',
              '三化分类',
              '是否工业',
            ],
          },
          {
            title: '项目与客户',
            fields: [
              '业务号码/项目编号',
              '项目名称',
              '客户名称',
              '自然客户id',
              '自然客户名称',
              '项目经理ID',
              '项目经理',
            ],
          },
          {
            title: '合同与产品',
            fields: [
              '合同编号',
              '条款编号',
              '合同名称',
              '审签日期',
              '产品线',
              '产品线名称',
              '产品编码',
              '产品名称',
              '一级行业编码',
              '一级行业名称',
              '二级行业编码',
              '二级行业名称',
              '三级行业编码',
              '三级行业名称',
              '四级行业编码',
              '四级行业名称',
            ],
          },
          {
            title: '金额与认定',
            fields: [
              '条款金额',
              '税率',
              '产品本月计收不含税额/标品含税收入',
              '认定金额',
              '通报项目名称',
              '项目状态',
              '对应省分（集成）',
            ],
          },
        ],
        noDuplicateMessage:
          '网络化不参与重复校验；数字化、智能化按费用账期、合同编号、条款编号、业务号码/项目编号、自然客户名称、产品编码、产品名称七字段判重，选填键为空仍参与判重。',
        uploadHint:
          '金额以元填写，最多15位小数，超过15位有效数字请用文本单元格，支持负数冲减。必填费用账期、省份、产品名称和三化分类；合同编号与业务号码/项目编号至少填写一项，同时填写优先合同编号。网络化须有直接认定权限，并填写非零认定金额和对应省分（集成）。填写有效认定金额时，数字化、智能化须同时补齐通报项目名称、项目状态及对应省分（集成）。接口人须选择审核人。',
        previewHint: '金额依次显示条款金额、来源计收金额和认定金额，最多15位小数，超限报错。',
      }}
    />
  );
}
