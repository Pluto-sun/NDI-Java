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
import { useEffect } from 'react';
import { AmountMap, Loading } from '../../shared/cockpit/Panels';
import { CockpitScreen, KpiGrid, TechPanel, type KpiItem } from '../../shared/cockpit/CockpitShell';
import { formatSmartMoney } from '../../shared/cockpit/moneyFormat';
import { revenueAmount } from './format';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { RevenueTrend } from './RevenueTrend';
import { RevenueDetails, RevenueRanking } from './RevenueTables';
import { NationalRevenueBarChart } from './NationalRevenueBarChart';
import { loadAnnualOverview, type AnnualOverview } from './annualOverview';

const count = (value: number) => value.toLocaleString('zh-CN');
const scope = { NATIONAL: '全国', PROVINCE: '可见省分', CITY: '本账号地市' };

function Metrics({ data }: { data: AnnualOverview }) {
  const totalSmart = formatSmartMoney(data.total.total);
  const networkSmart = formatSmartMoney(data.total.network);
  const digitalSmart = formatSmartMoney(data.total.digital);
  const intelligentSmart = formatSmartMoney(data.total.intelligent);
  const monthSmart = formatSmartMoney(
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

  const { data, error, busy, refresh } = useLiveQuery(
    loadAnnualOverview,
    '工业三化计收驾驶舱数据加载失败。',
  );

  const drill = useLedgerDrill('revenue', data?.year);
  return (
    <CockpitScreen
      id="revenue-board"
      title="工业三化计收驾驶舱"
      subtitle="INDUSTRIAL REVENUE COCKPIT"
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
              格物项目范围 {scope[data.projectScope]}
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
                  onSelect={
                    drill
                      ? (id) => {
                          const region = data.regions.find((r) => r.key === id);
                          if (region) void drill(region.name);
                        }
                      : undefined
                  }
                  unit="万元"
                  label="三化累计计收省分地图"
                  rows={data.regions
                    .filter((r) => r.geographic && r.hasRevenue)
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
                  note="单位：万元 · 全量 31 省"
                >
                  <NationalRevenueBarChart data={data} />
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
                      <p style={{ margin: '0 0 6px' }}>冲突合同的签约数据在主归属省分统计一次。</p>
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
