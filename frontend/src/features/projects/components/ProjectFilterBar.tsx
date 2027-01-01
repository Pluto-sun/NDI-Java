import { industryProductOptions } from '../../../shared/projects/industryProduct';
import { Form, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useMemo } from 'react';
import { FilterForm, type FilterFieldItem } from '../../../shared/ui/FilterForm';
import { resolveProjectIndustries } from '../projectIndustryOptions';
import type { ReferenceData } from '../../../shared/projects/types';
import type { ProjectFilterValues } from '../hooks/useProjectQuery';

type FilterFormModel = {
  projectName: string;
  stages: string[];
  signingSubjectCodes: string[];
  provinceIds: string[];
  cityIds: string[];
  productCodes: string[];
  projectCode: string;
  opportunityDateRange: [Dayjs | null, Dayjs | null] | null;
  industryCodes: string[];
  industryProduct: string;
  coCreationBenchmark: string;
  responsiblePersonName: string;
};

function toDayjs(value: string): Dayjs | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dayjs(value, 'YYYY-MM-DD') : null;
}

function toFormValues(values: ProjectFilterValues): FilterFormModel {
  const start = toDayjs(values.opportunityDateStart);
  const end = toDayjs(values.opportunityDateEnd);
  return {
    projectName: values.projectName,
    stages: values.stages,
    signingSubjectCodes: values.signingSubjectCodes,
    provinceIds: values.provinceIds,
    cityIds: values.cityIds,
    productCodes: values.productCodes,
    projectCode: values.projectCode,
    opportunityDateRange: start || end ? [start, end] : null,
    industryCodes: values.industryCodes,
    industryProduct: values.industryProduct,
    coCreationBenchmark: values.coCreationBenchmark,
    responsiblePersonName: values.responsiblePersonName,
  };
}

export function ProjectFilterBar({
  reference,
  values,
  loading,
  onChangeDraft,
  onSearch,
  onReset,
}: {
  reference: ReferenceData;
  values: ProjectFilterValues;
  loading: boolean;
  onChangeDraft: (next: ProjectFilterValues) => void;
  onSearch: (next: ProjectFilterValues) => void;
  onReset: () => void;
}) {
  const [form] = Form.useForm<FilterFormModel>();
  const watchedProvinces = Form.useWatch('provinceIds', form) ?? values.provinceIds;

  useEffect(() => {
    form.setFieldsValue(toFormValues(values));
  }, [form, values]);

  const projectIndustries = useMemo(
    () => resolveProjectIndustries(reference.industries),
    [reference.industries],
  );
  const provinces = useMemo(
    () => reference.provinces.filter((item) => reference.readableProvinceIds.includes(item.id)),
    [reference.provinces, reference.readableProvinceIds],
  );
  const cities = useMemo(
    () =>
      watchedProvinces.length === 1
        ? reference.cities.filter(
            (item) =>
              item.provinceId === watchedProvinces[0] &&
              reference.readableCityIds.includes(item.id),
          )
        : [],
    [reference.cities, reference.readableCityIds, watchedProvinces],
  );

  function extractValues(raw: FilterFormModel): ProjectFilterValues {
    const provs = raw.provinceIds ?? [];
    const validCities =
      provs.length === 1
        ? (raw.cityIds ?? []).filter((id) =>
            reference.cities.some(
              (c) =>
                c.id === id &&
                c.provinceId === provs[0] &&
                reference.readableCityIds.includes(c.id),
            ),
          )
        : [];
    const range = raw.opportunityDateRange;
    return {
      projectName: raw.projectName ?? '',
      projectCode: raw.projectCode ?? '',
      stages: raw.stages ?? [],
      industryCodes: raw.industryCodes ?? [],
      industryProduct: raw.industryProduct ?? '',
      coCreationBenchmark: raw.coCreationBenchmark ?? '',
      signingSubjectCodes: raw.signingSubjectCodes ?? [],
      productCodes: raw.productCodes ?? [],
      provinceIds: provs,
      cityIds: validCities,
      responsiblePersonName: raw.responsiblePersonName ?? '',
      opportunityDateStart: range?.[0] ? range[0].format('YYYY-MM-DD') : '',
      opportunityDateEnd: range?.[1] ? range[1].format('YYYY-MM-DD') : '',
    };
  }

  const items: FilterFieldItem[] = useMemo(
    () => [
      {
        name: 'projectName',
        label: '商机名称',
        type: 'input',
        placeholder: '输入商机名称',
      },
      {
        name: 'stages',
        label: '当前阶段',
        type: 'select',
        multiple: true,
        options: reference.stages.map(({ code, label }) => ({ value: code, label })),
        placeholder: '默认跟进中',
      },
      {
        name: 'signingSubjectCodes',
        label: '签约主体',
        type: 'select',
        multiple: true,
        options: [
          { value: 'PROVINCE_SIGN', label: '省分签约' },
          { value: 'DS_SIGN', label: '数科签约' },
        ],
        placeholder: '全部主体',
      },
      {
        name: 'provinceIds',
        label: '归属省分',
        type: 'custom',
        render: () => (
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            maxTagCount="responsive"
            placeholder="全部省分"
            options={provinces.map((item) => ({ value: item.id, label: item.name }))}
            style={{ width: '100%' }}
            onChange={(ids: string[]) => {
              const currentCities = form.getFieldValue('cityIds') ?? [];
              const nextCities =
                ids.length === 1
                  ? currentCities.filter((id: string) =>
                      reference.cities.some((c) => c.id === id && c.provinceId === ids[0]),
                    )
                  : [];
              form.setFieldsValue({ provinceIds: ids, cityIds: nextCities });
              onChangeDraft(extractValues(form.getFieldsValue(true)));
            }}
          />
        ),
      },
      {
        name: 'cityIds',
        label: '归属地市',
        type: 'select',
        multiple: true,
        disabled: watchedProvinces.length !== 1,
        placeholder: watchedProvinces.length === 1 ? '全部地市／区县' : '请先单选省分',
        options: cities.map((item) => ({
          value: item.id,
          label: item.legacyMunicipalityCity ? `${item.name}（未细分区县）` : item.name,
        })),
      },
      {
        name: 'productCodes',
        label: '产品类别',
        type: 'select',
        multiple: true,
        options: reference.categories.map(({ code, label }) => ({ value: code, label })),
        placeholder: '全部类别',
      },
      {
        name: 'projectCode',
        label: '商机编号',
        type: 'input',
        placeholder: '输入商机编号',
      },
      {
        name: 'opportunityDateRange',
        label: '商机日期',
        type: 'dateRange',
        placeholder: ['商机日期起', '商机日期止'],
      },
      {
        name: 'industryCodes',
        label: '所属行业',
        type: 'select',
        multiple: true,
        options: projectIndustries.map(({ code, label }) => ({ value: code, label })),
        placeholder: '全部行业',
      },
      {
        name: 'industryProduct',
        'data-testid': 'opportunity-filter-industry-product',
        label: '行业版产品',
        type: 'select',
        options: industryProductOptions,
        placeholder: '全部版本',
      },
      {
        name: 'coCreationBenchmark',
        label: '是否标杆项目',
        type: 'custom',
        render: () => (
          <Select
            aria-label="是否标杆项目"
            allowClear
            placeholder="全部"
            style={{ width: '100%' }}
            options={[
              { value: 'true', label: '是' },
              { value: 'false', label: '否' },
            ]}
          />
        ),
      },
      {
        name: 'responsiblePersonName',
        label: '商机负责人',
        type: 'input',
        placeholder: '按负责人姓名查找',
      },
    ],
    [
      cities,
      form,
      projectIndustries,
      provinces,
      reference.categories,
      reference.cities,
      reference.stages,
      watchedProvinces.length,
    ],
  );

  return (
    <FilterForm<FilterFormModel>
      form={form}
      items={items}
      loading={loading}
      defaultVisibleCount={4}
      resetText="重置筛选"
      aria-label="商机筛选"
      data-testid="projects-filter-form"
      onSearch={(raw) => {
        const next = extractValues({ ...form.getFieldsValue(true), ...raw });
        onSearch(next);
      }}
      onValuesChange={() => onChangeDraft(extractValues(form.getFieldsValue(true)))}
      onReset={onReset}
    />
  );
}
