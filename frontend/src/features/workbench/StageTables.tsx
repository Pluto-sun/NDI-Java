import { Card } from 'antd';
import { Details } from '../../shared/cockpit/Cockpit';
import { amount } from '../../shared/ui/format';
import { dashboardProducts, type Dashboard } from './dashboardApi';
import { DashboardShare } from './DashboardShare';
export function StageTables({
  data,
  stageName,
}: {
  data: Dashboard;
  stageName: (code: string) => string;
}) {
  return (
    <section data-testid="dashboard-stage-distribution">
      <h2>阶段分布概览（项目数／金额）</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}>
        {dashboardProducts.map((item) => (
          <Card key={item.code} size="small" title={item.label} style={{ minWidth: 0 }}>
            <Details
              aria-label={item.label + '阶段分布'}
              rowKey="stageCode"
              dataSource={data.stages}
              columns={[
                { title: '阶段', width: 100, render: (_, r) => stageName(r.stageCode) },
                { title: '项目数', render: (_, r) => r.summary[item.key].count },
                { title: '金额（万元）', render: (_, r) => amount(r.summary[item.key].amount) },
                {
                  title: '金额占比',
                  render: (_, r) => (
                    <DashboardShare
                      value={r.summary[item.key].amount}
                      total={data.current[item.key].amount}
                    />
                  ),
                },
              ]}
            />
          </Card>
        ))}
      </div>
    </section>
  );
}
