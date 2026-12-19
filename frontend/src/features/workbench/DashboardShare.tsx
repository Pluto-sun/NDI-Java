import { Progress } from 'antd';
import { percent } from './dashboardApi';

/** 数值与轨道分列，填充宽度始终相对于完整轨道计算。 */
export function DashboardShare({ value, total }: { value: number; total: number }) {
  const ratio = total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 130 }}>
      <Progress percent={ratio} showInfo={false} size="small" status="normal" />
      {percent(value, total)}
    </div>
  );
}
