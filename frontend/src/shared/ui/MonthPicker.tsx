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
      className="ndi-antd-scope"
      style={{ width: '100%' }}
    />
  );
}
