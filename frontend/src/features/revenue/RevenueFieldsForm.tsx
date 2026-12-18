import { changeSourceField, sourceFieldOptions } from './sourceOptions';
import { Select } from '../../shared/ui/Select';
import type { Reference } from './api';

const longFields = new Set(['项目名称', '合同名称', '产品名称', '客户名称', '自然客户名称']);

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
  const fieldInput = (field: string) => {
    const options =
      field === '三化分类'
        ? ['', ...(allowNetwork ? ['网络化'] : []), '数字化', '智能化']
        : sourceFieldOptions(field, values, reference);
    const isRequired =
      reference.required.includes(field) ||
      (field === '合同编号' && values['三化分类'] !== '网络化');
    return (
      <label
        key={field}
        className={longFields.has(field) ? 'facts-form-item facts-span-full' : 'facts-form-item'}
      >
        <span className="facts-form-label">
          {field}
          {isRequired ? ' *' : '（选填）'}
        </span>
        <span className="facts-form-control">
          {options ? (
            <Select
              required={isRequired}
              value={values[field] || options[0] || ''}
              onChange={(e) => {
                const next = changeSourceField(values, field, e.target.value, reference);
                Object.entries(next)
                  .filter(([key, value]) => value !== values[key])
                  .forEach(([key, value]) => onChange(key, value));
              }}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {value || '--'}
                </option>
              ))}
            </Select>
          ) : (
            <input
              value={values[field] ?? ''}
              required={
                isRequired || (field === '地市/组织名称' && values['省份名称'] === '具体组织')
              }
              type={['月账期', '费用账期'].includes(field) ? 'month' : 'text'}
              inputMode={
                field === '条款金额' || field === '产品本月计收不含税额/标品含税收入'
                  ? 'decimal'
                  : undefined
              }
              placeholder={
                field === '条款编号'
                  ? '留空或 -- 均表示未填；纯数字去除前导零'
                  : field === '审签日期'
                    ? '日期、日期时间或 --（无日期）'
                    : '--'
              }
              maxLength={2000}
              onChange={(e) => onChange(field, e.target.value)}
            />
          )}
        </span>
      </label>
    );
  };
  return (
    <>
      <div className="facts-form facts-form-wide-label">
        {reference.fields.filter((f) => primary.has(f)).map(fieldInput)}
      </div>
      <details className="revenue-optional">
        <summary>其他来源字段（选填）</summary>
        <div className="facts-form facts-form-wide-label">
          {reference.fields.filter((f) => !primary.has(f)).map(fieldInput)}
        </div>
      </details>
    </>
  );
}
