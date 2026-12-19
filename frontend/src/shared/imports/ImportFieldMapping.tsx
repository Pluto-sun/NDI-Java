import { useMemo } from 'react';
import { Select, Table, Tag, type TableColumnsType } from 'antd';
import { allowedMappingSource, isCategorySlot } from './importWizard';
import { useImportWizard } from './context';
import type { ImportConfiguration, ImportTask } from './types';

type Rule = ImportTask['fieldRules'][number];
export function ImportFieldMapping({
  task,
  configuration,
  onChange,
  disabled,
}: {
  task: ImportTask;
  configuration: ImportConfiguration;
  onChange: (value: ImportConfiguration) => void;
  disabled: boolean;
}) {
  const { fieldLabel } = useImportWizard();
  const columns = useMemo<TableColumnsType<Rule>>(() => {
    const headers =
      task.inspection.sheets
        .find((sheet) => sheet.name === configuration.sheetName)
        ?.headerCandidates.find((row) => row.rowNo === configuration.headerRowNo)?.headers ?? [];
    const mapping = configuration.fieldMapping;
    const label = (name: string) => fieldLabel?.(name) ?? name;
    return [
      { title: '系统字段', dataIndex: 'name', rowScope: 'row', width: 220, render: label },
      {
        title: '填写要求',
        dataIndex: 'requirement',
        width: 100,
        render: (value) =>
          value === 'REQUIRED' ? (
            <Tag color="red">必填</Tag>
          ) : value === 'CONDITIONAL' ? (
            <Tag color="orange">条件必填</Tag>
          ) : (
            <Tag>选填</Tag>
          ),
      },
      {
        title: 'Excel 表头',
        key: 'mapping',
        width: 330,
        render: (_, { name }) => (
          <Select
            aria-label={`映射：${label(name)}`}
            data-import-value={mapping[name] ?? ''}
            style={{ width: '100%' }}
            virtual={false}
            showSearch={{ optionFilterProp: 'label' }}
            disabled={disabled}
            value={mapping[name] ?? ''}
            onChange={(value) =>
              onChange({ ...configuration, fieldMapping: { ...mapping, [name]: value } })
            }
            options={[
              { value: '', label: '不映射' },
              ...(name === '三化类别' && headers.some(isCategorySlot)
                ? [{ value: '__CATEGORY_SLOTS__', label: '合并三化类别一至四' }]
                : []),
              ...headers.map((header) => ({
                label: header,
                value: header,
                disabled:
                  !allowedMappingSource(name, header) ||
                  Object.entries(mapping).some(
                    ([field, value]) => field !== name && value === header,
                  ),
              })),
            ]}
          />
        ),
      },
      { title: '填写说明', dataIndex: 'hint' },
    ];
  }, [task, configuration, onChange, disabled, fieldLabel]);
  return (
    <section aria-label="字段映射设置">
      <h2 tabIndex={-1}>第二步：字段映射</h2>
      <p>
        已根据表头自动匹配，请逐项核对。必填列完成映射后才可开始预检；行内空值仍可在预检中修正。
      </p>
      <div style={{ minHeight: 220 }} aria-label="字段映射表格，可滚动">
        <Table<Rule>
          rowKey="name"
          size="small"
          pagination={false}
          scroll={{ x: 950, y: 'max(240px, 42vh)' }}
          columns={columns}
          dataSource={task.fieldRules}
        />
      </div>
    </section>
  );
}
