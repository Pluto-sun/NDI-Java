import { amount } from '../../shared/ui/format';
import { percent } from './dashboardApi';

import { Chart } from '../../shared/cockpit/Chart';
export function DashboardDonut({
  items,
  label,
  total,
  unit,
}: {
  items: { label: string; value: number }[];
  label: string;
  total: number;
  unit: string;
}) {
  const sum = items.reduce((value, item) => value + item.value, 0);
  return (
    <div data-testid="dashboard-donut">
      <strong>
        {label} {amount(total)} {unit}
      </strong>
      <Chart
        height={200}
        label={label}
        option={{
          tooltip: { trigger: 'item', confine: true },
          series: [
            {
              type: 'pie',
              radius: ['48%', '86%'],
              label: { show: false },
              data: items.map((i) => ({ name: i.label, value: i.value })),
            },
          ],
        }}
      />
      {items.map((i) => (
        <div key={i.label}>
          {i.label} · {amount(i.value)} {unit}（{percent(i.value, sum)}）
        </div>
      ))}
    </div>
  );
}
