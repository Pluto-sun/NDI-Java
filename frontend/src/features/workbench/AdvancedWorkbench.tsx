import { Button } from 'antd';
import { SnapshotPanel } from './SnapshotPanel';
import { Link } from 'react-router-dom';
import { projectsApi } from '../../shared/cockpit/api';
import type { ReferenceData } from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { amount, dateTime } from '../../shared/ui/format';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { MetricBars } from './MetricBars';
import { ProjectMapCard } from './ProjectMapCard';
import { RecentActivitiesCard } from './RecentActivitiesCard';
import { AttributionWorkbenchPanel } from './AttributionWorkbenchPanel';

async function currentOverview(signal: AbortSignal) {
  // 两个请求均结束后才允许下次刷新，避免单项失败时另一请求仍在运行。
  const [overview, breakdown] = await Promise.allSettled([
    projectsApi.overview(signal),
    projectsApi.breakdown(signal),
  ]);
  if (overview.status === 'rejected') throw overview.reason;
  if (breakdown.status === 'rejected') throw breakdown.reason;
  return { overview: overview.value, breakdown: breakdown.value };
}

export function AdvancedWorkbench({ reference }: { reference: ReferenceData }) {
  const { data, busy, error, updatedAt, refresh } = useLiveQuery(currentOverview, '工作台加载失败');
  const overview = data?.overview;
  const breakdown = data?.breakdown;
  const stage = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  return (
    <section>
      <div>
        <div>
          <h2>高级经营分析</h2>
          <p>默认排除已终止项目，展示当前项目经营概览。</p>
        </div>
        <Link to="/projects">查看高级分析项目清单</Link>
      </div>
      <div aria-busy={busy}>
        <p>
          当前概览每 30 秒自动刷新；历史报表仍按手动查询结果展示。
          {updatedAt && <> 最近成功更新：{dateTime(updatedAt)}</>}
        </p>
        <Button disabled={busy} onClick={() => void refresh()}>
          {busy ? '概览刷新中…' : '刷新当前概览'}
        </Button>
      </div>
      {error && (
        <Feedback tone="error">
          {error}
          {data && ' 当前保留上次成功结果，数据未更新。'}
        </Feedback>
      )}
      {!overview || !breakdown ? (
        !error && <Loading />
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
            <div data-testid="snapshot-kpi">
              <span>项目总数</span>
              <strong>{overview.projectCount}</strong>
              <small>个有效项目</small>
            </div>
            <div data-testid="snapshot-kpi">
              <span>预计总金额</span>
              <strong>{amount(overview.totalExpectedAmount)}</strong>
              <small>万元</small>
            </div>
            <div data-testid="snapshot-kpi">
              <span>待我审批</span>
              <strong>{overview.approvals.pendingCount}</strong>
              <small>其中逾期 {overview.approvals.overdueCount} 条</small>
            </div>
          </div>
          <ProjectMapCard reference={reference} />
          <AttributionWorkbenchPanel reference={reference} />
          <div>
            <div>
              <h2>阶段分布</h2>
              <MetricBars
                items={overview.stages.map((item) => ({
                  key: item.stageCode,
                  label: stage(item.stageCode),
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
            <div>
              <h2>行业分布（前八项）</h2>
              <MetricBars
                items={breakdown.industries.slice(0, 8).map((item) => ({
                  key: item.industryCode,
                  label: item.industryName,
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
          </div>
          <div>
            <h2>地市分布</h2>
            <MetricBars
              items={breakdown.cities.map((item) => ({
                key: item.cityId ?? 'province-only',
                label: item.cityName,
                count: item.projectCount,
                expectedAmount: item.expectedAmount,
              }))}
            />
          </div>
          <RecentActivitiesCard />
          <SnapshotPanel reference={reference} />
        </>
      )}
    </section>
  );
}
