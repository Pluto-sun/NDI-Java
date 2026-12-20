import type { ReactNode } from 'react';
import {
  ClusterOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import { amount } from '../../shared/ui/format';
import { dashboardProducts, type Dashboard } from './dashboardApi';

const PRODUCT_ICONS: Record<string, ReactNode> = {
  NETWORK: <DeploymentUnitOutlined />,
  GEWU: <ClusterOutlined />,
  BIG_DATA: <DatabaseOutlined />,
  WANGWU: <RobotOutlined />,
};

const STAGE_COLORS: Record<string, string> = {
  SOLUTION_EXCHANGE: '#38BDF8',
  BIDDING: '#818CF8',
  SIGNED: '#2DD4BF',
  COLLECTION: '#F59E0B',
  TERMINATED: '#E60012',
};

function compactWan(val: number): string {
  if (!val) return '0万';
  return `${amount(val)}万`;
}

export function StageTables({
  data,
  stageName,
}: {
  data: Dashboard;
  stageName: (code: string) => string;
}) {
  return (
    <div className="ndi-ck-product-cards" data-testid="dashboard-stage-distribution">
      {dashboardProducts.map((item) => {
        const totalCount = data.current[item.key].count;
        const totalAmount = data.current[item.key].amount;
        const stageSum = Math.max(
          1e-6,
          data.stages.reduce((acc, s) => acc + Math.max(0, s.summary[item.key].amount), 0),
        );
        const countSum = Math.max(
          1,
          data.stages.reduce((acc, s) => acc + s.summary[item.key].count, 0),
        );
        const useCountBasis = totalAmount <= 0;

        return (
          <div key={item.code} className="ndi-ck-product-card">
            <div className="ndi-ck-product-head">
              <div className="ndi-ck-product-title">
                <span className="ndi-ck-product-icon" aria-hidden="true">
                  {PRODUCT_ICONS[item.code] ?? <ClusterOutlined />}
                </span>
                <span>{item.label}</span>
              </div>
              <div className="ndi-ck-product-total ndi-ck-num">
                {totalCount}个 / {amount(totalAmount)}万元
              </div>
            </div>

            <div className="ndi-ck-stack-bar" role="presentation">
              {data.stages.map((s) => {
                const metricVal = useCountBasis
                  ? s.summary[item.key].count
                  : Math.max(0, s.summary[item.key].amount);
                const pct = (metricVal / (useCountBasis ? countSum : stageSum)) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={s.stageCode}
                    className="ndi-ck-stack-seg"
                    style={{
                      width: `${pct}%`,
                      background: STAGE_COLORS[s.stageCode] ?? '#38BDF8',
                    }}
                    title={`${stageName(s.stageCode)}：${s.summary[item.key].count}个 / ${amount(s.summary[item.key].amount)}万元`}
                  />
                );
              })}
            </div>

            <div className="ndi-ck-stage-chips ndi-ck-num">
              {data.stages.slice(0, 4).map((s) => (
                <div
                  key={s.stageCode}
                  className="ndi-ck-stage-chip"
                  title={`${stageName(s.stageCode)}：${s.summary[item.key].count}个 / ${amount(s.summary[item.key].amount)}万元`}
                >
                  <div className="ndi-ck-stage-chip-top">
                    <span
                      className="ndi-ck-stage-dot"
                      style={{ background: STAGE_COLORS[s.stageCode] ?? '#38BDF8' }}
                    />
                    <span>{stageName(s.stageCode).slice(0, 3)}</span>
                    <strong>{s.summary[item.key].count}</strong>
                  </div>
                  <div className="ndi-ck-stage-chip-amt">
                    {compactWan(s.summary[item.key].amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
