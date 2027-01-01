import { useCockpitRefresh } from '../../shared/api/useCockpitRefresh';
import { projectStageLabel, OPPORTUNITY_COCKPIT_TABS } from '../../shared/projects/stageMeta';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Checkbox, Popover } from 'antd';
import {
  ApartmentOutlined,
  BarChartOutlined,
  CalendarOutlined,
  ClusterOutlined,
  CompassOutlined,
  LineChartOutlined,
  PieChartOutlined,
  ReloadOutlined,
  RobotOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import type { ReferenceData } from '../../shared/types';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { formatWan as amount } from '../../shared/cockpit/moneyFormat';
import { businessDate, dateTime } from '../../shared/ui/format';

import {
  CockpitScreen,
  CockpitSelect,
  KpiGrid,
  RankBarList,
  TechPanel,
  useCockpitProvinceScope,
  type KpiItem,
} from '../../shared/cockpit/CockpitShell';
import { RegionMap, canonical } from '../../shared/cockpit/RegionMap';
import { NON_INTERACTIVE_ADCODES } from '../../shared/cockpit/mapGeometry';
import {
  dashboardApi,
  dashboardCategories,
  dashboardProducts,
  percent,
  type DashboardFilter,
  type DashboardRegion,
} from './dashboardApi';
import { StageTrendChart } from './StageTrendChart';
import { type ClassificationFilter } from './DashboardFilters';
import { DashboardActivities } from './DashboardActivities';
import { StageDistributionOverview } from './StageDistributionOverview';
import { StageTables } from './StageTables';

export function WorkbenchPage({ reference }: { reference: ReferenceData }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const stage = OPPORTUNITY_COCKPIT_TABS.some((item) => item.code === searchParams.get('stage'))
    ? searchParams.get('stage')!
    : '';
  const stageLabel = stage
    ? `（${OPPORTUNITY_COCKPIT_TABS.find((item) => item.code === stage)?.label}阶段）`
    : '';

  useEffect(() => {
    const prev = document.title;
    document.title = '商机驾驶舱 · 联通格物';
    return () => {
      document.title = prev;
    };
  }, []);

  const currentMonth = businessDate(new Date().toISOString()).slice(0, 7);
  const [from, setFrom] = useState(`${currentMonth.slice(0, 4)}-01`);
  const [to, setTo] = useState(currentMonth);
  const [range, setRange] = useState({ from, to });
  const [includeTerminatedPreference, setIncludeTerminatedPreference] = useState(false);
  const includeTerminated = stage === 'TERMINATED' || includeTerminatedPreference;
  const [dateOpen, setDateOpen] = useState(false);

  const [regionFilter, setRegionFilter] = useState<ClassificationFilter>({
    category: '',
    product: '',
  });
  const [trendProduct, setTrendProduct] =
    useState<(typeof dashboardProducts)[number]['code']>('GEWU');
  const [regionMetric, setRegionMetric] = useState<'amount' | 'count'>('amount');
  const [trendMetric, setTrendMetric] = useState<'amount' | 'count'>('amount');

  // 整屏统一受顶栏时间筛选器控制（含经营总览、区域分布、趋势分析与近期商机变动）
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
      dashboardApi.view({ ...filter, ...regionFilter, part: 'REGIONS' }, signal),
    [filter, regionFilter],
  );
  const loadTrend = useCallback(
    (signal: AbortSignal) =>
      dashboardApi.view({ ...filter, product: trendProduct, part: 'TREND' }, signal),
    [filter, trendProduct],
  );

  const main = useLiveQuery(load, '驾驶舱加载失败');
  const regions = useLiveQuery(loadRegions, '区域分布加载失败');
  const trend = useLiveQuery(loadTrend, '趋势分析加载失败');
  // TODO(DEV): 后端 /api/v1/projects/workbench/* 支持 province 查询参数与 authorizedProvinces 返回后，
  // 将 selectedProvince 纳入 DashboardFilter 透传至主览/区域/趋势/变动接口（刷新保持当前省分）。
  const { provinceScope } = useCockpitProvinceScope({
    disabled: main.busy || regions.busy || trend.busy,
  });
  const activitiesRefresh = useRef<(() => void) | null>(null);
  const refreshAll = () => {
    if (main.busy || regions.busy || trend.busy) return;
    void main.refresh();
    void regions.refresh();
    void trend.refresh();
    activitiesRefresh.current?.();
  };
  useCockpitRefresh(refreshAll);

  const data = main.data;

  const stageName = (code: string) => projectStageLabel(code, reference.stages);

  function setStage(code: string) {
    const next = new URLSearchParams(searchParams);
    if (code) next.set('stage', code);
    else next.delete('stage');
    setSearchParams(next, { replace: true });
  }

  const regionRows = useMemo(() => {
    if (!regions.data) return [];
    const read = (row: DashboardRegion) =>
      regionMetric === 'amount' ? row.summary.totalAmount : row.summary.projectCount;
    return regions.data.provinces
      .filter(
        (r) =>
          !NON_INTERACTIVE_ADCODES.has(r.adcode ?? '') &&
          !['香港', '澳门', '台湾'].includes(canonical(r.name)),
      )
      .map((r) => ({ ...r, value: read(r) }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  }, [regions.data, regionMetric]);

  const regionUnit = regionMetric === 'amount' ? '万元' : '个';

  const availableProducts = dashboardProducts.filter(
    (item) =>
      !regionFilter.category ||
      (regionFilter.category === 'NETWORK' && item.code === 'NETWORK') ||
      (regionFilter.category === 'DIGITAL' && item.code === 'GEWU') ||
      (regionFilter.category === 'INTELLIGENT' && ['BIG_DATA', 'WANGWU'].includes(item.code)),
  );

  const kpiItems: KpiItem[] = data
    ? [
        {
          label: '全国商机数及总金额',
          value: data.current.projectCount.toLocaleString('zh-CN'),
          unit: '个',
          secondaryValue: amount(data.current.totalAmount),
          secondaryUnit: '万元',
          subText: `覆盖 ${data.current.provinceCount} 个省分`,
          tone: 'cyan',
          icon: <BarChartOutlined />,
        },
        ...dashboardCategories.map((item, idx) => {
          const itemData = data.current[item.key];
          const share =
            data.current.totalAmount > 0
              ? percent(itemData.amount, data.current.totalAmount)
              : percent(itemData.count, data.current.projectCount);
          return {
            label: `${item.label}商机数及总金额`,
            badge: `占比 ${share}`,
            value: itemData.count.toLocaleString('zh-CN'),
            unit: '个',
            secondaryValue: amount(itemData.amount),
            secondaryUnit: '万元',
            subText: item.product,
            tone: (['blue', 'emerald', 'purple'] as const)[idx],
            icon: [<ApartmentOutlined />, <ClusterOutlined />, <RobotOutlined />][idx],
          };
        }),
      ]
    : [];

  const trendStages = stage
    ? [stage]
    : OPPORTUNITY_COCKPIT_TABS.filter((item) => item.code).map((item) => item.code);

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

  const datePopover = (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 230 }}
      aria-label="经营总览时间筛选"
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.target as HTMLElement).closest('.ant-picker')) {
          event.preventDefault();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (from && to && from <= to) {
          setRange({ from, to });
          setDateOpen(false);
        }
      }}
    >
      <div>
        <div style={{ fontSize: 12, marginBottom: 4, color: '#CBD5E1' }}>所属月份起始</div>
        <MonthPicker
          aria-label="所属月份起始"
          value={from}
          max={to}
          min="1000-01"
          required
          onChange={setFrom}
        />
      </div>
      <div>
        <div style={{ fontSize: 12, marginBottom: 4, color: '#CBD5E1' }}>所属月份结束</div>
        <MonthPicker aria-label="所属月份结束" value={to} min={from} required onChange={setTo} />
      </div>
      <Checkbox
        data-testid="opportunity-include-terminated"
        disabled={stage === 'TERMINATED'}
        checked={includeTerminated}
        onChange={(event) => setIncludeTerminatedPreference(event.target.checked)}
      >
        含已终止商机
      </Checkbox>
      <Button htmlType="submit" type="primary" size="small" disabled={main.busy}>
        应用月份范围
      </Button>
    </form>
  );

  const headerControls = (
    <>
      <div className="ndi-ck-pill-group" role="tablist" aria-label="商机阶段切换">
        {OPPORTUNITY_COCKPIT_TABS.map((tab) => (
          <button
            key={tab.code || 'ALL'}
            data-testid={`opportunity-stage-${tab.code.toLowerCase().replaceAll('_', '-') || 'all'}`}
            type="button"
            role="tab"
            aria-selected={stage === tab.code}
            className={`ndi-ck-pill${stage === tab.code ? ' is-active' : ''}`}
            onClick={() => setStage(tab.code)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <Popover
        trigger="click"
        open={dateOpen}
        onOpenChange={setDateOpen}
        content={datePopover}
        placement="bottomRight"
      >
        <button type="button" className="ndi-ck-icon-btn" title="切换全局统计月份区间">
          <CalendarOutlined aria-hidden="true" />
          <span className="ndi-ck-num">
            {range.from} 至 {range.to}
          </span>
        </button>
      </Popover>
      <button
        type="button"
        className="ndi-ck-icon-btn"
        disabled={main.busy || regions.busy || trend.busy}
        title="刷新驾驶舱"
        aria-label="刷新驾驶舱"
        onClick={refreshAll}
        data-testid="workbench-cockpit-refresh"
      >
        <ReloadOutlined spin={main.busy || regions.busy || trend.busy} aria-hidden="true" />
      </button>
    </>
  );

  return (
    <CockpitScreen
      id="project-dashboard"
      title={`商机驾驶舱${stageLabel}`}
      subtitle="OPPORTUNITY COCKPIT"
      controls={headerControls}
      provinceScope={provinceScope}
      footer={
        <>
          <span>
            统计区间 {range.from} 至 {range.to} · 商机唯一所属月份不重复累计 · 每 30 分钟自动刷新
          </span>
          <span>{main.updatedAt ? `更新于 ${dateTime(main.updatedAt)}` : ''}</span>
        </>
      }
    >
      {main.accessDenied || regions.accessDenied || trend.accessDenied ? (
        <Feedback tone="error">{main.error || regions.error || trend.error}</Feedback>
      ) : (
        <>
          {main.error && (
            <Feedback tone="error">
              {main.error}
              {data && '，当前保留上次成功数据。'}
            </Feedback>
          )}

          {data ? (
            <KpiGrid items={kpiItems} ariaLabel="全国与三化商机核心指标" />
          ) : (
            !main.error && <Loading />
          )}

          {/* 主体左 6 : 中 12 : 右 6 */}
          <div className="ndi-ck-grid-workbench">
            {/* 左列：上 46% 阶段分布概览 + 下 54% 近期商机变动 */}
            <div className="ndi-ck-workbench-left">
              <TechPanel
                title={`阶段分布概览${stageLabel}`}
                icon={<PieChartOutlined />}
                note={stage ? '单阶段分布' : '商机数 / 金额'}
              >
                {!data ? (
                  <Loading />
                ) : stage ? (
                  <StageDistributionOverview summary={data.current} stageLabel={stageLabel} />
                ) : (
                  <StageTables data={data} stageName={stageName} />
                )}
              </TechPanel>

              <DashboardActivities
                refreshRef={activitiesRefresh}
                filter={filter}
                stageLabel={stageLabel}
              />
            </div>

            {/* 中列：上 64% 区域经营分布（固定全国地图，取消下钻） + 下 36% 趋势分析 */}
            <div className="ndi-ck-workbench-center">
              <TechPanel
                title={`区域经营分布${stageLabel}`}
                icon={<CompassOutlined />}
                extra={
                  <>
                    <CockpitSelect
                      aria-label="三化类别"
                      value={regionFilter.category}
                      style={{ width: 92 }}
                      onChange={(value) => setRegionFilter({ category: value, product: '' })}
                      options={[
                        { value: '', label: '全部三化' },
                        { value: 'NETWORK', label: '网络化' },
                        { value: 'DIGITAL', label: '数字化' },
                        { value: 'INTELLIGENT', label: '智能化' },
                      ]}
                    />
                    <CockpitSelect
                      aria-label="产品"
                      value={regionFilter.product}
                      style={{ width: 124 }}
                      onChange={(value) => setRegionFilter({ ...regionFilter, product: value })}
                      options={[
                        { value: '', label: '全部产品' },
                        ...availableProducts.map((item) => ({
                          value: item.code,
                          label: item.label,
                        })),
                      ]}
                    />
                    <CockpitSelect<'amount' | 'count'>
                      aria-label="指标维度"
                      value={regionMetric}
                      style={{ width: 98 }}
                      onChange={(value) => setRegionMetric(value)}
                      options={[
                        { value: 'amount', label: '商机金额(万元)' },
                        { value: 'count', label: '商机数(个)' },
                      ]}
                    />
                  </>
                }
              >
                {regions.error && <Feedback tone="error">{regions.error}</Feedback>}
                {regions.busy && !regions.data ? (
                  <Loading />
                ) : (
                  <RegionMap code="100000" rows={regionRows} unit={regionUnit} />
                )}
              </TechPanel>

              <TechPanel
                title={`趋势分析${stageLabel}`}
                icon={<LineChartOutlined />}
                testId="dashboard-trend"
                extra={
                  <>
                    <CockpitSelect<typeof trendProduct>
                      aria-label="产品类别"
                      value={trendProduct}
                      style={{ width: 136 }}
                      onChange={(value) => setTrendProduct(value)}
                      options={dashboardProducts.map((item) => ({
                        value: item.code,
                        label: item.label,
                      }))}
                    />
                    <CockpitSelect<'amount' | 'count'>
                      aria-label="指标"
                      value={trendMetric}
                      style={{ width: 92 }}
                      onChange={(value) => setTrendMetric(value)}
                      options={[
                        { value: 'amount', label: '商机金额' },
                        { value: 'count', label: '商机数量' },
                      ]}
                    />
                  </>
                }
              >
                {trend.error && <Feedback tone="error">{trend.error}</Feedback>}
                {trend.busy && !trendPoints ? (
                  <Loading />
                ) : (
                  trendPoints && (
                    <StageTrendChart
                      key={stage}
                      points={trendPoints}
                      stages={trendStages}
                      stageName={stageName}
                      metric={trendMetric === 'amount' ? 'totalExpectedAmount' : 'projectCount'}
                      metricLabel={trendMetric === 'amount' ? '万元' : '个'}
                      monthSources={monthSources}
                      interactive
                    />
                  )
                )}
              </TechPanel>
            </div>

            {/* 右列：省分分布排行（全量展示全部省分） */}
            <TechPanel title="省分分布排行" icon={<TrophyOutlined />} note="全部省分">
              <RankBarList
                emptyText="此筛选条件下暂无区域商机"
                items={regionRows.map((r) => ({
                  id: r.id,
                  name: canonical(r.name),
                  value: r.value,
                  displayValue:
                    regionMetric === 'amount'
                      ? `${amount(r.summary.totalAmount)}万元`
                      : `${r.summary.projectCount}个`,
                  subText:
                    regionMetric === 'amount'
                      ? `${r.summary.projectCount}个`
                      : `${amount(r.summary.totalAmount)}万元`,
                  hint: `${r.name}：${r.summary.projectCount} 个 / ${amount(r.summary.totalAmount)} 万元`,
                }))}
              />
            </TechPanel>
          </div>
        </>
      )}
    </CockpitScreen>
  );
}
