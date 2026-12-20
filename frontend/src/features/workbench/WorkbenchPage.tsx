import { MonthPicker } from '../../shared/ui/MonthPicker';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReferenceData } from '../../shared/types';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { amount, businessDate, dateTime } from '../../shared/ui/format';
import { PROJECT_STAGE_TABS } from '../../shared/ui/ProjectStageTabs';
import {
  dashboardApi,
  dashboardCategories,
  dashboardProducts,
  type DashboardFilter,
} from './dashboardApi';
import { StageTrendChart } from './StageTrendChart';
import { Select } from '../../shared/ui/Select';
import { DashboardMonthRange } from './DashboardMonthRange';
import { DashboardFilters, type ClassificationFilter } from './DashboardFilters';
import { DashboardRegionPanel } from './DashboardRegionPanel';
import { DashboardActivities } from './DashboardActivities';

import { StageDistributionOverview } from './StageDistributionOverview';
import { Cockpit, Indicators } from '../../shared/cockpit/Cockpit';
import { StageTables } from './StageTables';
import { Button, Checkbox, Flex, Card } from 'antd';

export function WorkbenchPage({ reference }: { reference: ReferenceData }) {
  const [searchParams] = useSearchParams();
  const stage = PROJECT_STAGE_TABS.some((item) => item.code === searchParams.get('stage'))
    ? searchParams.get('stage')!
    : '';
  const stageLabel = stage
    ? `（${PROJECT_STAGE_TABS.find((item) => item.code === stage)?.label}阶段）`
    : '';
  const currentMonth = businessDate(new Date().toISOString()).slice(0, 7);
  const [from, setFrom] = useState(`${currentMonth.slice(0, 4)}-01`),
    [to, setTo] = useState(currentMonth);
  const [range, setRange] = useState({ from, to });
  const [regionRange, setRegionRange] = useState({ from, to });
  const [trendRange, setTrendRange] = useState({ from, to });
  const [includeTerminated, setIncludeTerminated] = useState(false);
  const activityFilter = useMemo(
    () => ({ from: `${currentMonth.slice(0, 4)}-01`, to: currentMonth, stage, includeTerminated }),
    [currentMonth, stage, includeTerminated],
  );
  const [regionFilter, setRegionFilter] = useState<ClassificationFilter>({
    category: '',
    product: '',
  });
  const [trendProduct, setTrendProduct] =
    useState<(typeof dashboardProducts)[number]['code']>('GEWU');
  const [regionMetric, setRegionMetric] = useState<'amount' | 'count'>('amount');
  const [trendMetric, setTrendMetric] = useState<'amount' | 'count'>('amount');
  const filter = useMemo<DashboardFilter>(
    () => ({ ...range, stage, includeTerminated }),
    [range, stage, includeTerminated],
  );
  const load = useCallback(
    (signal: AbortSignal) => dashboardApi.view({ ...filter, part: 'OVERVIEW' }, signal),
    [filter],
  );
  const loadRegions = useCallback(
    (signal: AbortSignal) =>
      dashboardApi.view(
        { ...regionRange, stage, includeTerminated, ...regionFilter, part: 'REGIONS' },
        signal,
      ),
    [regionRange, stage, includeTerminated, regionFilter],
  );
  const loadTrend = useCallback(
    (signal: AbortSignal) =>
      dashboardApi.view(
        { ...trendRange, stage, includeTerminated, product: trendProduct, part: 'TREND' },
        signal,
      ),
    [trendRange, stage, includeTerminated, trendProduct],
  );
  const main = useLiveQuery(load, '驾驶舱加载失败');
  const regions = useLiveQuery(loadRegions, '区域分布加载失败');
  const trend = useLiveQuery(loadTrend, '趋势分析加载失败');
  const data = main.data;
  const stageName = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  if (main.accessDenied || regions.accessDenied || trend.accessDenied) {
    return (
      <section data-testid="project-dashboard">
        <Feedback tone="error">{main.error || regions.error || trend.error}</Feedback>
      </section>
    );
  }
  const cards = data
    ? [
        {
          label: '全国项目数及总金额',
          count: data.current.projectCount,
          total: data.current.totalAmount,
        },
        ...dashboardCategories.map((item) => ({
          label: `${item.label}项目数及总金额`,
          count: data.current[item.key].count,
          total: data.current[item.key].amount,
        })),
      ]
    : [];
  const trendStages = stage
    ? [stage]
    : PROJECT_STAGE_TABS.filter((item) => item.code).map((item) => item.code);
  const monthSources = Object.fromEntries(
    (trend.data?.trend ?? []).map((month) => [
      month.month,
      month.source === 'LIVE'
        ? '当月实时'
        : month.source === 'PARTIAL'
          ? '缺快照（真实快照未完整）'
          : month.source === 'IMPORTED'
            ? '补录导入'
            : month.source === 'MISSING'
              ? '缺快照'
              : '',
    ]),
  );
  const trendPoints = trend.data?.trend.flatMap((month) =>
    trendStages.map((stageCode) => {
      const product = month.productStages?.find((item) => item.stageCode === stageCode);
      return {
        month: month.month,
        stageCode,
        projectCount: product?.count ?? 0,
        totalExpectedAmount: product?.amount ?? 0,
        categoryTotals: { network: 0, gewu: 0, bigData: 0, wangwu: 0 },
      };
    }),
  );
  return (
    <Cockpit>
      <section aria-label="经营总览">
        <Flex wrap gap={12} align="end">
          <form
            style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}
            aria-label="经营总览时间筛选"
            onSubmit={(event) => {
              event.preventDefault();
              if (from && to && from <= to) setRange({ from, to });
            }}
          >
            <div style={{ width: 165 }}>
              所属月份起始
              <MonthPicker
                aria-label="所属月份起始"
                value={from}
                max={to}
                min="1000-01"
                required
                onChange={(selectedMonth) => setFrom(selectedMonth)}
              />
            </div>
            <div style={{ width: 165 }}>
              所属月份结束
              <MonthPicker
                aria-label="所属月份结束"
                value={to}
                min={from}
                required
                onChange={(selectedMonth) => setTo(selectedMonth)}
              />
            </div>
            <Button htmlType="submit" type="primary" disabled={main.busy}>
              应用月份
            </Button>
            <Checkbox
              checked={includeTerminated}
              onChange={(event) => setIncludeTerminated(event.target.checked)}
            >
              含已终止项目
            </Checkbox>
          </form>
          <Button
            disabled={main.busy || regions.busy || trend.busy}
            onClick={() => {
              void main.refresh();
              void regions.refresh();
              void trend.refresh();
            }}
          >
            刷新驾驶舱
          </Button>
        </Flex>
        <p>
          {range.from} 至 {range.to} ·
          项目唯一所属月份，区间不重复累计；本时间范围仅控制经营总览。每 30 秒刷新。
          {main.updatedAt && ` 更新于 ${dateTime(main.updatedAt)}`}
        </p>
        {main.error && (
          <Feedback tone="error">
            {main.error}
            {data && '，当前保留上次成功数据。'}
          </Feedback>
        )}
        {!data ? (
          !main.error && <Loading />
        ) : (
          <>
            <Indicators
              items={cards.map((card) => ({
                label: card.label,
                values: [
                  { title: '项目数（个）', value: card.count },
                  { title: '项目总金额（万元）', value: amount(card.total) },
                ],
              }))}
            />
            {stage ? (
              <StageDistributionOverview summary={data.current} stageLabel={stageLabel} />
            ) : (
              <StageTables data={data} stageName={stageName} />
            )}
          </>
        )}
      </section>
      <Flex align="center" wrap gap={12} data-testid="dashboard-section-toolbar">
        <h2>区域经营分布{stageLabel}</h2>
        <DashboardMonthRange
          label="区域"
          value={regionRange}
          onApply={setRegionRange}
          busy={regions.busy}
        />
        <DashboardFilters
          value={regionFilter}
          onChange={setRegionFilter}
          metric={regionMetric}
          onMetricChange={setRegionMetric}
        />
      </Flex>
      {regions.error && <Feedback tone="error">{regions.error}</Feedback>}
      {regions.busy && !regions.data && <Loading />}
      {regions.data && (
        <DashboardRegionPanel data={regions.data} metric={regionMetric} stageLabel={stageLabel} />
      )}
      <Card size="small" data-testid="dashboard-trend">
        <Flex wrap gap={12} align="center">
          <h2>趋势分析{stageLabel}</h2>
          <DashboardMonthRange
            label="趋势"
            value={trendRange}
            onApply={setTrendRange}
            busy={trend.busy}
          />
          <Flex gap={12}>
            <label>
              产品类别
              <Select
                style={{ width: 200 }}
                aria-label="产品类别"
                value={trendProduct}
                onChange={(event) => setTrendProduct(event.target.value as typeof trendProduct)}
              >
                {dashboardProducts.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              指标
              <Select
                style={{ width: 135 }}
                aria-label="指标"
                value={trendMetric}
                onChange={(event) => setTrendMetric(event.target.value as typeof trendMetric)}
              >
                <option value="amount">项目金额</option>
                <option value="count">项目数量</option>
              </Select>
            </label>
          </Flex>
        </Flex>
        {trend.error && <Feedback tone="error">{trend.error}</Feedback>}
        {trend.busy && !trendPoints && <Loading />}
        {trendPoints && (
          <StageTrendChart
            key={stage}
            points={trendPoints}
            stages={trendStages}
            stageName={stageName}
            metric={trendMetric === 'amount' ? 'totalExpectedAmount' : 'projectCount'}
            metricLabel={trendMetric === 'amount' ? '项目金额（万元）' : '项目数量（个）'}
            caption="月末快照趋势"
            monthSources={monthSources}
            interactive
          />
        )}
      </Card>
      <DashboardActivities filter={activityFilter} stageLabel={stageLabel} />
    </Cockpit>
  );
}
