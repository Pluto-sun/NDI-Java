import { Form } from 'antd';
import { useEffect, useMemo } from 'react';
import { FilterForm, type FilterFieldItem } from '../../../shared/ui/FilterForm';
import { MultiMonthPicker } from '../../../shared/ui/MonthPicker';
import { stateLabels, type Reference } from '../api';

export type RevenueFilterValues = {
  months: string[];
  category: string[];
  province: string[];
  organization: string;
  state: string[];
  search: string;
};

export function RevenueFilterBar({
  reference,
  values,
  loading,
  onSearch,
  onReset,
}: {
  reference: Reference | null;
  values: RevenueFilterValues;
  loading: boolean;
  onSearch: (next: RevenueFilterValues) => void;
  onReset: () => void;
}) {
  const [form] = Form.useForm<RevenueFilterValues>();
  const watchedMonths = Form.useWatch('months', form);

  useEffect(() => {
    form.setFieldsValue(values);
  }, [form, values]);

  const provinceOptions = useMemo(
    () => [
      ...(reference?.filterProvinces ?? reference?.provinces ?? []).map(({ id, name }) => ({
        value: id,
        label: name,
      })),
      ...(reference?.specialSources === false
        ? []
        : [
            { value: 'ORGANIZATION', label: '具体组织' },
            { value: 'DS_TECH', label: '数科' },
            { value: 'UNASSIGNED', label: '未归属' },
          ]),
    ],
    [reference],
  );

  const items: FilterFieldItem[] = useMemo(
    () => [
      {
        name: 'months',
        label: '费用账期',
        type: 'custom',
        render: () => (
          <MultiMonthPicker
            label="费用账期"
            values={watchedMonths ?? values.months}
            onChange={(next) => form.setFieldValue('months', next)}
          />
        ),
      },
      {
        name: 'category',
        label: '三化分类',
        type: 'select',
        multiple: true,
        placeholder: '全部分类',
        options: ['网络化', '数字化', '智能化'].map((label) => ({ value: label, label })),
      },
      {
        name: 'province',
        label: '省份／具体组织',
        type: 'select',
        multiple: true,
        placeholder: '全部省份／组织',
        options: provinceOptions,
      },
      {
        name: 'state',
        label: '办理状态',
        type: 'select',
        multiple: true,
        placeholder: '全部状态',
        options: Object.entries(stateLabels).map(([value, label]) => ({ value, label })),
      },
      {
        name: 'organization',
        label: '地市／组织',
        type: 'input',
        placeholder: '输入地市或组织名称',
      },
      {
        name: 'search',
        label: '项目／客户／合同',
        type: 'input',
        placeholder: '输入项目、客户、合同或条款关键词',
        colSpan: 12,
      },
    ],
    [form, provinceOptions, values.months, watchedMonths],
  );

  return (
    <FilterForm<RevenueFilterValues>
      form={form}
      items={items}
      loading={loading}
      defaultVisibleCount={4}
      aria-label="计收筛选"
      data-testid="revenue-filter-form"
      onSearch={(raw) => {
        const merged = { ...form.getFieldsValue(true), ...raw };
        onSearch({
          months: merged.months ?? [],
          category: merged.category ?? [],
          province: merged.province ?? [],
          organization: merged.organization ?? '',
          state: merged.state ?? [],
          search: merged.search ?? '',
        });
      }}
      onReset={onReset}
    />
  );
}
