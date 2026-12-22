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
