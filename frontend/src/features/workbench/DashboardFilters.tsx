import { Select } from '../../shared/ui/Select';
import { dashboardProducts } from './dashboardApi';

export interface ClassificationFilter {
  category: string;
  product: string;
}
export function DashboardFilters({
  value,
  onChange,
  metric,
  onMetricChange,
}: {
  value: ClassificationFilter;
  onChange: (value: ClassificationFilter) => void;
  metric: 'amount' | 'count';
  onMetricChange: (value: 'amount' | 'count') => void;
}) {
  const available = dashboardProducts.filter(
    (item) =>
      !value.category ||
      (value.category === 'NETWORK' && item.code === 'NETWORK') ||
      (value.category === 'DIGITAL' && item.code === 'GEWU') ||
      (value.category === 'INTELLIGENT' && ['BIG_DATA', 'WANGWU'].includes(item.code)),
  );
  return (
    <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
      <label>
        三化类别
        <Select
          aria-label="三化类别"
          style={{ width: 190 }}
          value={value.category}
          onChange={(event) => onChange({ category: event.target.value, product: '' })}
        >
          <option value="">全部</option>
          <option value="NETWORK">网络化</option>
          <option value="DIGITAL">数字化</option>
          <option value="INTELLIGENT">智能化</option>
        </Select>
      </label>
      <label>
        产品
        <Select
          aria-label="产品"
          style={{ width: 190 }}
          value={value.product}
          onChange={(event) => onChange({ ...value, product: event.target.value })}
        >
          <option value="">全部</option>
          {available.map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
            </option>
          ))}
        </Select>
      </label>
      <label>
        指标维度
        <Select
          aria-label="指标维度"
          style={{ width: 190 }}
          value={metric}
          onChange={(event) => onMetricChange(event.target.value as 'amount' | 'count')}
        >
          <option value="amount">商机金额（万元）</option>
          <option value="count">商机数（个）</option>
        </Select>
      </label>
    </div>
  );
}
