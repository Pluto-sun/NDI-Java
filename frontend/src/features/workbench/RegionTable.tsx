import { Button, Empty } from 'antd';
import { Details } from '../../shared/cockpit/Cockpit';
import { formatWan as amount } from '../../shared/cockpit/moneyFormat';
import type { DashboardRegion } from './dashboardApi';
import { DashboardShare } from './DashboardShare';
export function RegionTable({
  title,
  rows,
  select,
  metric,
}: {
  title: string;
  rows: (DashboardRegion & { value: number })[];
  select?: (id: string) => void;
  metric: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <section aria-label={title} data-testid="dashboard-ranking">
      <h2>{title}</h2>
      <Details
        locale={{ emptyText: <Empty description="此筛选条件下暂无商机" /> }}
        rowKey="id"
        dataSource={rows}
        columns={[
          {
            title: select ? '省份' : '地市',
            render: (_, r) =>
              select ? (
                <Button type="link" onClick={() => select(r.id)}>
                  {r.name}
                </Button>
              ) : (
                r.name
              ),
          },
          { title: '商机数（个）', render: (_, r) => r.summary.projectCount },
          { title: '商机金额（万元）', render: (_, r) => amount(r.summary.totalAmount) },
          {
            title: (metric === 'amount' ? '金额' : '数量') + '占比',
            render: (_, r) => <DashboardShare value={r.value} total={total} />,
          },
        ]}
      />
    </section>
  );
}
