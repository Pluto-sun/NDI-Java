import { Form, Select } from 'antd';
import { useEffect, useMemo } from 'react';
import { FilterForm, type FilterFieldItem } from '../../../shared/ui/FilterForm';
import { MonthMultiSelect } from '../../../shared/ui/MultiSelect';
import { categories, type Reference } from '../api';

export type ProductionFilterValues = {
  month: string[];
  provinceId: string[];
  cityId: string[];
  category: string[];
  search: string;
};

export function ProductionFilterBar({
  reference,
  values,
  loading,
  onSearch,
  onReset,
}: {
  reference: Reference | null;
  values: ProductionFilterValues;
  loading: boolean;
  onSearch: (next: ProductionFilterValues) => void;
  onReset: () => void;
}) {
  const [form] = Form.useForm<ProductionFilterValues>();
  const watchedMonths = Form.useWatch('month', form);
  const watchedProvinces = Form.useWatch('provinceId', form) ?? values.provinceId;

  useEffect(() => {
    form.setFieldsValue(values);
  }, [form, values]);

  const cities = useMemo(() => {
    if (!reference) return [];
    return watchedProvinces.length === 1
      ? reference.cities.filter((city) => city.provinceId === watchedProvinces[0])
      : [];
  }, [reference, watchedProvinces]);

  const items: FilterFieldItem[] = useMemo(
    () => [
      {
        name: 'month',
        label: '排产月份',
        type: 'custom',
        render: () => (
          <MonthMultiSelect
            label="排产月份"
            values={watchedMonths ?? values.month}
            onChange={(next) => form.setFieldValue('month', next)}
          />
        ),
      },
      {
        name: 'provinceId',
        label: '省份',
        type: 'custom',
        render: () => (
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            maxTagCount="responsive"
            placeholder="全部省份"
            aria-label="省份"
            options={(reference?.provinces ?? []).map(({ id, name }) => ({
              value: id,
              label: name,
            }))}
            style={{ width: '100%' }}
            onChange={(ids: string[]) => {
              const currentCities = form.getFieldValue('cityId') ?? [];
              const nextCities =
                ids.length === 1
                  ? currentCities.filter((id: string) =>
                      (reference?.cities ?? []).some(
                        (city) => city.id === id && city.provinceId === ids[0],
                      ),
                    )
                  : [];
              form.setFieldsValue({ provinceId: ids, cityId: nextCities });
            }}
          />
        ),
      },
      {
        name: 'cityId',
        label: '地市',
        type: 'select',
        multiple: true,
        disabled: watchedProvinces.length !== 1,
        placeholder: watchedProvinces.length === 1 ? '全部地市' : '请先单选省份',
        options: cities.map(({ id, name }) => ({ value: id, label: name })),
      },
      {
        name: 'category',
        label: '三化类别',
        type: 'select',
        multiple: true,
        placeholder: '全部类别',
        options: categories.map(({ code, label }) => ({ value: code, label })),
      },
      {
        name: 'search',
        label: '项目 / 客户 / 接口人',
        type: 'input',
        placeholder: '输入关键词',
        colSpan: 12,
      },
    ],
    [
      cities,
      form,
      reference?.cities,
      reference?.provinces,
      values.month,
      watchedMonths,
      watchedProvinces.length,
    ],
  );

  return (
    <FilterForm<ProductionFilterValues>
      form={form}
      items={items}
      loading={loading}
      defaultVisibleCount={4}
      aria-label="排产筛选"
      data-testid="production-filter-form"
      onSearch={(raw) => {
        const merged = { ...form.getFieldsValue(true), ...raw };
        const provinceIds = merged.provinceId ?? [];
        const validCities =
          provinceIds.length === 1
            ? (merged.cityId ?? []).filter((id: string) =>
                (reference?.cities ?? []).some(
                  (city) => city.id === id && city.provinceId === provinceIds[0],
                ),
              )
            : [];
        onSearch({
          month: merged.month ?? [],
          provinceId: provinceIds,
          cityId: validCities,
          category: merged.category ?? [],
          search: merged.search ?? '',
        });
      }}
      onReset={onReset}
    />
  );
}
