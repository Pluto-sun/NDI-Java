import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';

export function MonthPicker({
  value,
  onChange,
  min,
  max,
  required = false,
  'aria-label': label,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  portal?: boolean;
  'aria-label': string;
}) {
  const parsed = value && /^\d{4}-\d{2}$/.test(value) ? dayjs(`${value}-01`, 'YYYY-MM-DD') : null;
  const minMonth = min && /^\d{4}-\d{2}$/.test(min) ? dayjs(`${min}-01`, 'YYYY-MM-DD') : null;
  const maxMonth = max && /^\d{4}-\d{2}$/.test(max) ? dayjs(`${max}-01`, 'YYYY-MM-DD') : null;

  const disabledDate = (current: Dayjs) => {
    if (minMonth && current.isBefore(minMonth, 'month')) return true;
    if (maxMonth && current.isAfter(maxMonth, 'month')) return true;
    return false;
  };

  return (
    <DatePicker
      picker="month"
      format="YYYY-MM"
      value={parsed}
      allowClear={!required}
      aria-label={label}
      placeholder="请选择月份"
      disabledDate={minMonth || maxMonth ? disabledDate : undefined}
      onChange={(next) => onChange(next ? next.format('YYYY-MM') : '')}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.preventDefault();
      }}
      className="ndi-antd-scope"
      style={{ width: '100%' }}
    />
  );
}

// 账期和排产月份均允许多选，保留原数组顺序与可检索年份范围。
export function MultiMonthPicker({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <DatePicker
      multiple
      picker="month"
      format="YYYY-MM"
      allowClear
      order={false}
      maxTagCount="responsive"
      aria-label={label}
      placeholder="请选择月份"
      style={{ width: '100%' }}
      minDate={dayjs('1900-01-01')}
      maxDate={dayjs('9999-12-31')}
      value={values.map((v) => dayjs(v.replace(/^(\d{4})(\d{2})$/, '$1-$2') + '-01'))}
      onChange={(dates) => onChange((dates ?? []).map((date) => date.format('YYYY-MM')))}
    />
  );
}
