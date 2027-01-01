import { Form } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { FilterForm, type FilterFieldItem } from '../../../shared/ui/FilterForm';
import { actions, modules, results } from './types';
import type { Filters } from './query';

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));
const items: FilterFieldItem[] = [
  { name: 'from', type: 'date', label: '开始日期' },
  { name: 'to', type: 'date', label: '结束日期' },
  { name: 'actor', type: 'input', label: '操作人', placeholder: '姓名或账号' },
  {
    name: 'keyword',
    type: 'input',
    label: '关键字',
    placeholder: '目标、编号、业务记录 ID、资源、动作、摘要或 IP',
  },
  { name: 'module', type: 'select', label: '所属模块', options: options(modules) },
  {
    name: 'actionType',
    type: 'select',
    label: '操作类型',
    options: options(actions),
    'data-testid': 'operation-logs-field-action-type',
  },
  { name: 'result', type: 'select', label: '操作结果', options: options(results) },
];
type Values = Omit<Filters, 'from' | 'to'> & { from?: Dayjs; to?: Dayjs };
export function LogFilters({
  filters,
  loading,
  onApply,
  onReset,
}: {
  filters: Filters;
  loading: boolean;
  onApply: (values: Filters) => void;
  onReset: () => void;
}) {
  const [form] = Form.useForm<Values>();
  return (
    <FilterForm<Values>
      testIdPrefix="operation-logs"
      form={form}
      loading={loading}
      items={items}
      defaultVisibleCount={4}
      initialValues={{
        ...filters,
        from: filters.from ? dayjs(filters.from) : undefined,
        to: filters.to ? dayjs(filters.to) : undefined,
      }}
      onReset={onReset}
      onSearch={() => {
        // 收起后保留已填写的下拉条件。
        const { from, to, ...rest } = form.getFieldsValue(true);
        onApply({ ...rest, from: from?.format('YYYY-MM-DD'), to: to?.format('YYYY-MM-DD') });
      }}
    />
  );
}
