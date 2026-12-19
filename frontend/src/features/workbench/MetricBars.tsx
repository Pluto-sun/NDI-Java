import { Empty, Progress } from 'antd';
import { amount } from '../../shared/ui/format';

interface MetricItem {
  key: string;
  label: string;
  count: number;
  expectedAmount: number;
}

/** 可视长度仅用于比较，数值和单位始终以文字呈现。 */
export function MetricBars({ items }: { items: MetricItem[] }) {
  if (items.length === 0) return <Empty description="暂无统计数据" />;
  const maximum = Math.max(1, ...items.map((item) => item.count));
  return (
    <ol>
      {items.map((item) => (
        <li key={item.key}>
          <div>
            <span>{item.label}</span>
            <strong>{item.count} 个</strong>
          </div>
          <Progress showInfo={false} percent={(item.count / maximum) * 100} />
          <small>{amount(item.expectedAmount)} 万元</small>
        </li>
      ))}
    </ol>
  );
}
