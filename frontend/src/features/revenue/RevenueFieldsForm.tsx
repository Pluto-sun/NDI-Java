import type { ReactNode } from 'react';
import { Col, Collapse, Form, Input, Row, Select } from 'antd';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import type { Reference } from './api';
import {
  businessNumberField,
  revenueNumberError,
  changeSourceField,
  sourceFieldOptions,
} from './sourceOptions';

const longFields = new Set(['项目名称', '合同名称', '产品名称', '客户名称', '自然客户名称']);
const monthFields = new Set(['月账期', '费用账期']);
const decimalFields = new Set(['条款金额', '产品本月计收不含税额/标品含税收入']);

/** 来源字段由后端定义，创建表单与导入映射共用一份字段清单。 */
export function RevenueFieldsForm({
  reference,
  allowNetwork = false,
  reviewer,
  values,
  onChange,
}: {
  reference: Reference;
  allowNetwork?: boolean;
  reviewer?: ReactNode;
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
    businessNumberField,
    '项目名称',
    '客户名称',
    '自然客户名称',
  ]);

  const renderField = (field: string, span: number) => {
    const options =
      field === '三化分类'
        ? ['', ...(allowNetwork ? ['网络化'] : []), '数字化', '智能化']
        : sourceFieldOptions(field, values, reference);
    const businessNumber = field === businessNumberField;
    const error = businessNumber ? revenueNumberError(values) : undefined;
    const isRequired =
      reference.required.includes(field) ||
      (field === '地市/组织名称' && values['省份名称'] === '具体组织');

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
          label={field}
          required={isRequired}
          validateStatus={error ? 'error' : undefined}
          help={error && <span role="alert">{error}</span>}
        >
          {options ? (
            <Select
              data-testid={field === '三化分类' ? 'revenue-category-select' : undefined}
              aria-label={field}
              showSearch
              allowClear={!isRequired}
              optionFilterProp="label"
              placeholder={`请选择${field}`}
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
              data-testid={
                businessNumber
                  ? 'revenue-business-number-input'
                  : field === '合同编号'
                    ? 'revenue-contract-number-input'
                    : undefined
              }
              aria-invalid={error ? true : undefined}
              aria-label={field}
              value={values[field] ?? ''}
              required={isRequired}
              inputMode={decimalFields.has(field) ? 'decimal' : undefined}
              placeholder={
                decimalFields.has(field)
                  ? '最多15位小数'
                  : field === '审签日期'
                    ? '请输入日期或日期时间'
                    : `请输入${field}`
              }
              maxLength={2000}
              onChange={(event) => onChange(field, event.target.value)}
            />
          )}
        </Form.Item>
      </Col>
    );
  };

  // Keep names together and balance the last row when the reference changes.
  const renderRows = (fields: string[], extra?: ReactNode) => {
    const short = fields.filter((f) => !longFields.has(f));
    const names = fields.filter((f) => longFields.has(f));
    const offset = extra ? 1 : 0;
    let triples = Math.floor((short.length + offset) / 3);
    if ((fields.length + offset - triples * 3) % 2 && triples) triples--;
    const span = (index: number) => (index < triples * 3 ? 8 : 12);
    const items = [...short, ...names].map((field, index) =>
      renderField(field, span(index >= short.length ? index + offset : index)),
    );
    if (extra)
      items.splice(
        short.length,
        0,
        <Col key="reviewer" span={span(short.length)}>
          {extra}
        </Col>,
      );
    return items;
  };
  const primaryFields = reference.fields.filter((f) => primary.has(f));
  const optionalFields = reference.fields.filter((f) => !primary.has(f));

  return (
    <div className="ndi-antd-scope">
      <Row gutter={16}>{renderRows(primaryFields, reviewer)}</Row>
      {optionalFields.length > 0 && (
        <Collapse
          ghost
          size="small"
          style={{ marginTop: 4 }}
          items={[
            {
              key: 'optional',
              label: `其他来源字段（共 ${optionalFields.length} 项）`,
              children: <Row gutter={16}>{renderRows(optionalFields)}</Row>,
            },
          ]}
        />
      )}
    </div>
  );
}
