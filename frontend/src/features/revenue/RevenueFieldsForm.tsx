import { Col, Collapse, Form, Input, Row, Select } from 'antd';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import type { Reference } from './api';
import { changeSourceField, sourceFieldOptions } from './sourceOptions';

const longFields = new Set(['项目名称', '合同名称', '产品名称', '客户名称', '自然客户名称']);
const monthFields = new Set(['月账期', '费用账期']);
const decimalFields = new Set(['条款金额', '产品本月计收不含税额/标品含税收入']);

/** 来源字段由后端定义，创建表单与导入映射共用一份字段清单。 */
export function RevenueFieldsForm({
  reference,
  allowNetwork = false,
  values,
  onChange,
}: {
  reference: Reference;
  allowNetwork?: boolean;
  values: Record<string, string>;
  onChange: (field: string, value: string) => void;
}) {
  const primary = new Set([
    ...reference.required,
    '费用账期',
    '省份名称',
    '合同编号',
    '条款编号',
    '地市/组织名称',
    '业务号码/项目编号',
    '项目名称',
    '客户名称',
    '自然客户名称',
  ]);

  const renderField = (field: string) => {
    const options =
      field === '三化分类'
        ? ['', ...(allowNetwork ? ['网络化'] : []), '数字化', '智能化']
        : sourceFieldOptions(field, values, reference);
    const isRequired =
      reference.required.includes(field) ||
      (field === '合同编号' && values['三化分类'] !== '网络化') ||
      (field === '地市/组织名称' && values['省份名称'] === '具体组织');
    const span = longFields.has(field) ? 24 : 12;

    const handleSelectChange = (selected: string) => {
      const next = changeSourceField(values, field, selected, reference);
      Object.entries(next)
        .filter(([key, value]) => value !== values[key])
        .forEach(([key, value]) => onChange(key, value));
    };

    const currentSelectValue = values[field] || options?.[0] || '';

    return (
      <Col key={field} span={span}>
        <Form.Item
          label={isRequired ? field : `${field}（选填）`}
          required={isRequired}
          style={{ marginBottom: 12 }}
        >
          {options ? (
            <Select
              aria-label={field}
              showSearch
              allowClear={!isRequired}
              optionFilterProp="label"
              placeholder="--"
              value={currentSelectValue || undefined}
              options={options
                .filter((value) => value !== '')
                .map((value) => ({ value, label: value }))}
              onChange={(next) => handleSelectChange(next ?? '')}
            />
          ) : monthFields.has(field) ? (
            <MonthPicker
              aria-label={field}
              required={isRequired}
              value={values[field] ?? ''}
              onChange={(next) => onChange(field, next)}
            />
          ) : (
            <Input
              aria-label={field}
              value={values[field] ?? ''}
              required={isRequired}
              inputMode={decimalFields.has(field) ? 'decimal' : undefined}
              placeholder={
                field === '条款编号'
                  ? '留空或 -- 均表示未填；纯数字去除前导零'
                  : field === '审签日期'
                    ? '日期、日期时间或 --（无日期）'
                    : '--'
              }
              maxLength={2000}
              onChange={(event) => onChange(field, event.target.value)}
            />
          )}
        </Form.Item>
      </Col>
    );
  };

  const primaryFields = reference.fields.filter((f) => primary.has(f));
  const optionalFields = reference.fields.filter((f) => !primary.has(f));

  return (
    <div className="ndi-antd-scope">
      <Row gutter={16}>{primaryFields.map(renderField)}</Row>
      {optionalFields.length > 0 && (
        <Collapse
          size="small"
          style={{ marginTop: 4 }}
          items={[
            {
              key: 'optional',
              label: `其他来源字段（选填，共 ${optionalFields.length} 项）`,
              children: <Row gutter={16}>{optionalFields.map(renderField)}</Row>,
            },
          ]}
        />
      )}
    </div>
  );
}
