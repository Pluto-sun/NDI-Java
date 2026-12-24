import { DashboardDonut } from './DashboardDonut';
import { dashboardCategories, dashboardProducts, type DashboardSummary } from './dashboardApi';

export function StageDistributionOverview({
  summary,
  stageLabel,
}: {
  summary: DashboardSummary;
  stageLabel: string;
}) {
  return (
    <div data-testid="dashboard-distribution-grid" className="ndi-ck-donut-grid">
      <div className="ndi-ck-donut-card">
        <div className="ndi-ck-donut-card-title">
          <span className="ndi-ck-stage-dot" style={{ background: '#00E5FF' }} />
          三化分类分布{stageLabel}
        </div>
        <DashboardDonut
          label="总商机数"
          total={summary.projectCount}
          unit="个"
          items={dashboardCategories.map(({ label, key }) => ({
            label,
            value: summary[key].count,
          }))}
        />
      </div>
      <div className="ndi-ck-donut-card">
        <div className="ndi-ck-donut-card-title">
          <span className="ndi-ck-stage-dot" style={{ background: '#38BDF8' }} />
          产品金额分布{stageLabel}
        </div>
        <DashboardDonut
          label="分类总金额"
          total={dashboardProducts.reduce((sum, { key }) => sum + summary[key].amount, 0)}
          unit="万元"
          items={dashboardProducts.map(({ label, key }) => ({
            label,
            value: summary[key].amount,
          }))}
        />
      </div>
    </div>
  );
}
