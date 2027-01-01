import { Form, Input, Select, Card } from 'antd';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useImportWizard } from './context';
import { buildImportFieldGroups, changeImportCell, isMultilineImportField } from './importWizard';
type Cells = Record<string, string>;
function CellSelect({
  value,
  options,
  initialSearch,
  onChange,
  label,
  invalid,
}: {
  value: string;
  options: { value: string; label: string }[];
  initialSearch?: string;
  onChange: (value: string) => void;
  label: string;
  invalid: boolean;
}) {
  const [search, setSearch] = useState('');
  return (
    <Select
      aria-label={label}
      data-import-value={value}
      aria-invalid={invalid || undefined}
      style={{ width: '100%' }}
      virtual={false}
      showSearch={{ optionFilterProp: 'label', searchValue: search, onSearch: setSearch }}
      onOpenChange={(open) => setSearch(open ? (initialSearch ?? '') : '')}
      value={value}
      options={options}
      onChange={onChange}
    />
  );
}
export function ImportRowFields({
  fields,
  cells,
  setCells,
  fieldErrors,
}: {
  fields: string[];
  cells: Cells;
  setCells: Dispatch<SetStateAction<Cells>>;
  fieldErrors: Record<string, string[]>;
}) {
  const config = useImportWizard();
  const groups = buildImportFieldGroups(fields, config.rowFieldGroups);
  return (
    <Form component={false} layout="vertical">
      {groups.map((group) => (
        <Card
          key={group.title}
          size="small"
          title={<span data-testid="import-group-title">{group.title}</span>}
          role="group"
          aria-label={group.title}
          style={{ marginBottom: 12 }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3,minmax(0,1fr))',
              columnGap: 16,
            }}
          >
            {group.fields.map((field) => {
              const rawValue = config.displayCell?.(field, cells[field]) ?? cells[field];
              const inputValue = config.emptyValueLabel && !rawValue.trim() ? '' : rawValue;
              const multiple = config.multipleFieldOptions?.(field);
              const selected = multiple
                ? rawValue
                    .split(/[,，、;；\n]+/)
                    .map((item) => item.trim())
                    .filter(Boolean)
                    .map((item) => multiple.find(({ label }) => label === item)?.code ?? item)
                : [];
              const options = config.fieldOptions?.(field, cells);
              const province =
                field === config.province?.field || field === config.province?.secondaryField;
              const change = (value: string) =>
                setCells((current) => changeImportCell(config, current, field, value));
              const originalOnly = Boolean(
                rawValue &&
                (province ||
                  config.province?.cityField === field ||
                  (config.templateKey === 'OPPORTUNITIES' && field === '行业版产品')) &&
                !options?.includes(rawValue),
              );
              const multiline = !multiple && !options && isMultilineImportField(field, config);
              const errs = fieldErrors[field];
              const hasError = Boolean(errs?.length);
              const labelText = config.fieldLabel?.(field) ?? field;

              return (
                <Form.Item
                  key={field}
                  data-testid="import-field"
                  label={labelText}
                  style={{ gridColumn: multiline ? '1/-1' : undefined }}
                  validateStatus={hasError ? 'error' : undefined}
                  extra={
                    hasError ? (
                      <span role="alert" style={{ color: '#D61F26' }}>
                        {errs.join('；')}
                      </span>
                    ) : undefined
                  }
                >
                  {multiple ? (
                    <Select
                      mode="multiple"
                      virtual={false}
                      aria-label={labelText}
                      aria-invalid={hasError || undefined}
                      value={selected}
                      options={[
                        ...selected
                          .filter((item) => !multiple.some(({ code }) => code === item))
                          .map((value) => ({ value, label: value + '（原值）' })),
                        ...multiple.map(({ code, label }) => ({ value: code, label })),
                      ]}
                      onChange={(values) =>
                        setCells((current) => ({ ...current, [field]: values.join('；') }))
                      }
                    />
                  ) : options ? (
                    <CellSelect
                      label={labelText}
                      invalid={hasError}
                      initialSearch={originalOnly && province ? rawValue : undefined}
                      value={rawValue}
                      onChange={change}
                      options={[
                        ...(!originalOnly && !options.includes(rawValue)
                          ? [
                              {
                                value: rawValue,
                                label: rawValue || config.emptyValueLabel || '请选择',
                              },
                            ]
                          : []),
                        ...options.map((value) => ({
                          value,
                          label: value || config.emptyValueLabel || '未填写',
                        })),
                      ]}
                    />
                  ) : multiline ? (
                    <Input.TextArea
                      aria-label={labelText}
                      aria-invalid={hasError || undefined}
                      placeholder={config.emptyValueLabel}
                      rows={3}
                      value={inputValue}
                      maxLength={['首条项目进展', '下一步动作'].includes(field) ? 10000 : 4000}
                      onChange={(event) => change(event.target.value)}
                    />
                  ) : (
                    <Input
                      type="text"
                      aria-label={labelText}
                      aria-invalid={hasError || undefined}
                      placeholder={config.emptyValueLabel}
                      value={inputValue}
                      maxLength={4000}
                      onChange={(event) => change(event.target.value)}
                    />
                  )}
                </Form.Item>
              );
            })}
          </div>
        </Card>
      ))}
    </Form>
  );
}
