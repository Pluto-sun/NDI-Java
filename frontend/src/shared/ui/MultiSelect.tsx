import { Select } from 'antd';
import { useMemo, useState } from 'react';

export type FilterOption = { value: string; label: string };

export function MultiSelect({
  label,
  values,
  options,
  onChange,
  disabledReason,
  optionsForSearch,
  className,
  minWidth = 160,
}: {
  label: string;
  values: string[];
  options: FilterOption[];
  onChange: (values: string[]) => void;
  disabledReason?: string;
  optionsForSearch?: (term: string) => FilterOption[];
  className?: string;
  minWidth?: number;
}) {
  const [search, setSearch] = useState('');

  const displayedOptions = useMemo(() => {
    if (optionsForSearch) return optionsForSearch(search.trim().toLocaleLowerCase());
    return options;
  }, [options, optionsForSearch, search]);

  return (
    <Select<string[]>
      mode="multiple"
      allowClear
      showSearch
      size="small"
      value={values}
      disabled={Boolean(disabledReason)}
      placeholder={disabledReason || `选择${label}`}
      aria-label={label}
      maxTagCount="responsive"
      options={displayedOptions}
      filterOption={
        optionsForSearch
          ? false
          : (input, option) => {
              const term = input.trim().toLocaleLowerCase();
              const optLabel = String(option?.label ?? '').toLocaleLowerCase();
              const optValue = String(option?.value ?? '').toLocaleLowerCase();
              return optLabel.includes(term) || optValue.includes(term);
            }
      }
      onSearch={optionsForSearch ? setSearch : undefined}
      onChange={(next) => onChange(next)}
      className={['ndi-antd-scope', className].filter(Boolean).join(' ')}
      style={{ width: '100%', minWidth }}
    />
  );
}

export function MonthMultiSelect({
  label,
  values,
  onChange,
  className,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  className?: string;
}) {
  const currentYear = Number(
    new Intl.DateTimeFormat('zh-CN', { year: 'numeric', timeZone: 'Asia/Shanghai' })
      .formatToParts(new Date())
      .find(({ type }) => type === 'year')?.value,
  );
  const initialYears = Array.from({ length: 6 }, (_, index) => currentYear + 1 - index);
  const months = (term: string) => {
    const text = term.replace(/^(\d{4})(\d{2})$/, '$1-$2');
    const typed = Number(text.match(/^\d{4}/)?.[0]);
    const years = [
      ...new Set([
        ...(typed >= 1900 && typed <= 9999 ? [typed] : []),
        ...initialYears,
        ...values
          .map((value) => Number(value.slice(0, 4)))
          .filter((year) => year >= 1900 && year <= 9999),
      ]),
    ];
    return years
      .flatMap((year) =>
        Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(12 - index).padStart(2, '0')}`;
          return { value, label: value };
        }),
      )
      .filter(({ value }) => value.includes(text));
  };
  return (
    <MultiSelect
      label={label}
      className={className}
      values={values.map((value) => value.replace(/^(\d{4})(\d{2})$/, '$1-$2'))}
      options={months('')}
      onChange={onChange}
      optionsForSearch={months}
    />
  );
}
