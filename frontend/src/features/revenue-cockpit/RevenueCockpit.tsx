import { useCockpitRefresh } from '../../shared/api/useCockpitRefresh';
import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { Alert, Collapse } from 'antd';
import {
  ApartmentOutlined,
  BarChartOutlined,
  CalendarOutlined,
  ClusterOutlined,
  CompassOutlined,
  DollarOutlined,
  EnvironmentOutlined,
  LineChartOutlined,
  ReloadOutlined,
  RobotOutlined,
  TableOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { AmountMap, Loading } from '../../shared/cockpit/Panels';
import {
  CockpitScreen,
  KpiGrid,
  TechPanel,
  useCockpitProvinceScope,
  type KpiItem,
} from '../../shared/cockpit/CockpitShell';
import './revenueAmounts.css';
import { revenueSmartMoney, revenueAmount } from './format';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { RevenueTrend } from './RevenueTrend';
import { RevenueDetails, RevenueRanking } from './RevenueTables';
import {
  NationalRevenueBarChart,
  REVENUE_PRODUCT_OPTIONS,
  type RevenueProductBucket,
} from './NationalRevenueBarChart';
import { loadAnnualOverview, type AnnualOverview } from './annualOverview';

const count = (value: number) => value.toLocaleString('zh-CN');
const scope = { NATIONAL: '全国', PROVINCE: '可见省分', CITY: '本账号地市' };

function Metrics({ data }: { data: AnnualOverview }) {
  const totalSmart = revenueSmartMoney(data.total.total);
  const networkSmart = revenueSmartMoney(data.total.network);
  const digitalSmart = revenueSmartMoney(data.total.digital);
  const intelligentSmart = revenueSmartMoney(data.total.intelligent);
  const monthSmart = revenueSmartMoney(
    data.months.find((m) => m.month === data.currentMonth)?.money.total ?? '0',
  );

  const items: KpiItem[] = [
    {
      label: (data.nationalRevenue ? '全国' : '可见范围') + '三化累计计收金额',
      value: totalSmart.value,
      unit: totalSmart.unit,
      hint: totalSmart.wanText,
      tone: 'cyan',
      icon: <DollarOutlined />,
    },
    {
      label: '网络化累计计收金额',
      value: networkSmart.value,
      unit: networkSmart.unit,
      hint: networkSmart.wanText,
      tone: 'blue',
      icon: <ApartmentOutlined />,
    },
    {
      label: '数字化累计计收金额',
      value: digitalSmart.value,
      unit: digitalSmart.unit,
      hint: digitalSmart.wanText,
      tone: 'emerald',
      icon: <ClusterOutlined />,
    },
    {
      label: '智能化累计计收金额',
      value: intelligentSmart.value,
      unit: intelligentSmart.unit,
      hint: intelligentSmart.wanText,
      tone: 'purple',
      icon: <RobotOutlined />,
    },
    {
      label: '本月计收金额',
      value: monthSmart.value,
      unit: monthSmart.unit,
      hint: monthSmart.wanText,
      tone: 'amber',
      icon: <CalendarOutlined />,
    },
    {
      label: '覆盖省份数',
      value: count(data.coveredProvinces),
      unit: '个',
      tone: 'blue',
      icon: <EnvironmentOutlined />,
    },
  ];

  return <KpiGrid items={items} ariaLabel="年度计收指标" compact />;
}

export default function RevenueCockpit() {
  useEffect(() => {
    const previous = document.title;
    document.title = '工业三化计收驾驶舱 · 联通格物';
    return () => {
      document.title = previous;
    };
  }, []);

  const [productBucket, setProductBucket] = useState<RevenueProductBucket>('ALL');
  const { data, error, busy, refresh } = useLiveQuery(
    loadAnnualOverview,
    '工业三化计收驾驶舱数据加载失败。',
  );
  // TODO(DEV): 后端计收驾驶舱接口支持 province 查询参数与 authorizedProvinces 返回后，
  // 将 selectedProvince 传入 loadAnnualOverview 并在切换省分时触发全舱联动刷新（30 分钟自动刷新与手动刷新保持当前省分）。
  const { selectedProvince, provinceScope } = useCockpitProvinceScope({
    scope: data ? (data.nationalRevenue ? 'NATIONAL' : data.projectScope) : undefined,
    lockedProvinceName: data?.regions.find((r) => r.geographic)?.name,
    disabled: busy,
  });

  useCockpitRefresh(() => {
    if (!busy) void refresh();
  });
  const drill = useLedgerDrill('revenue', data?.year);
  return (
    <CockpitScreen
      id="revenue-board"
      title="工业三化计收驾驶舱"
      subtitle="INDUSTRIAL REVENUE COCKPIT"
      provinceScope={provinceScope}
      controls={
        <>
          {data && (
            <span className="ndi-ck-panel-note ndi-ck-num">统计年度 {data.year} 年 · 费用账期</span>
          )}
          <button
            type="button"
            className="ndi-ck-icon-btn"
            disabled={busy}
            title="刷新数据"
            data-testid="revenue-cockpit-refresh"
            aria-label="刷新数据"
            onClick={() => void refresh()}
          >
            <ReloadOutlined spin={busy} aria-hidden="true" />
          </button>
        </>
      }
      footer={
        data && (
          <>
            <span>
              按费用账期与生效认定统计 · 计收范围 {data.nationalRevenue ? '全国' : '当前可见范围'} ·
              格物差距按当年签约且格物签约额大于零的正式项目统计 · {scope[data.projectScope]}
            </span>
            {error && <Alert type="warning" title={error} />}
          </>
        )
      }
    >
      {data ? (
        <>
          <Metrics data={data} />

          {/* 100vh 比例化网格：上行 1.38fr（扩大中国地图）/ 下行 1fr 贴底铺满 */}
          <div className="ndi-ck-grid-revenue">
            <div className="ndi-ck-grid-revenue-top">
              <TechPanel
                title="各省三化累计计收金额分布"
                icon={<CompassOutlined />}
                note="累计计收 · 万元"
              >
                <AmountMap
                  onSelectName={drill}
                  unit="万元"
                  label="三化累计计收省分地图"
                  rows={data.regions
                    .filter((r) => r.geographic)
                    .map((r) => ({
                      id: r.key,
                      adcode: r.adcode,
                      name: r.name,
                      value: Number(r.total.total),
                      detail: '累计计收 ' + revenueAmount(r.total.total) + ' 万元',
                    }))}
                />
              </TechPanel>

              <div className="ndi-ck-revenue-right-stack">
                <TechPanel
                  title="1–12 月三化计收趋势"
                  icon={<LineChartOutlined />}
                  note="单位：万元"
                >
                  <RevenueTrend months={data.months} />
                </TechPanel>
                <TechPanel
                  title="全国各省计收金额"
                  icon={<BarChartOutlined />}
                  note={selectedProvince ? '万元 · 当前省分' : '万元 · 31 省'}
                  extra={
                    <div
                      className="ndi-ck-pill-group is-compact"
                      role="radiogroup"
                      aria-label="计收产品维度切换"
                      data-testid="revenue-national-product-switch"
                    >
                      {REVENUE_PRODUCT_OPTIONS.map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          role="radio"
                          aria-checked={productBucket === item.code}
                          data-testid={item.testId}
                          className={`ndi-ck-pill${productBucket === item.code ? ' is-active' : ''}`}
                          onClick={() => setProductBucket(item.code)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <NationalRevenueBarChart
                    data={data}
                    product={productBucket}
                    selectedProvince={selectedProvince}
                  />
                </TechPanel>
              </div>
            </div>

            <div className="ndi-ck-grid-revenue-bottom">
              <TechPanel title="累计计收金额 TOP 10" icon={<TrophyOutlined />} note="万元">
                <RevenueRanking regions={data.regions} />
              </TechPanel>

              <TechPanel title="各省各月份计收及格物差距明细" icon={<TableOutlined />} note="万元">
                <RevenueDetails data={data} />
              </TechPanel>
            </div>
          </div>

          {data.conflicts.length > 0 && (
            <Collapse
              size="small"
              items={[
                {
                  key: 'conflicts',
                  label: '集成归属冲突 ' + data.conflicts.length + ' 个合同',
                  children: (
                    <div style={{ fontSize: 12, color: '#CBD5E1' }}>
                      <p style={{ margin: '0 0 6px' }}>
                        冲突合同的签约和有效认定计收数据仅在正式项目主归属省分统计一次。
                      </p>
                      {data.conflicts.map((item) => (
                        <div key={item.contract}>
                          {item.contract} · {item.regions.join('、')}
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </>
      ) : (
        <Loading error={error} retry={refresh} busy={busy} />
      )}
    </CockpitScreen>
  );
}
