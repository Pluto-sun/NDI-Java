import { Indicators } from '../../shared/cockpit/Cockpit';
import { AmountMap, Board, Panel, Loading } from '../../shared/cockpit/Panels';
import { Alert, Collapse } from 'antd';
import { useEffect } from 'react';
import { revenueAmount, revenueCardAmount } from './format';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { RevenueTrend } from './RevenueTrend';
import { RevenueDetails, RevenueRanking } from './RevenueTables';
import { NationalRevenueBarChart } from './NationalRevenueBarChart';
import { loadAnnualOverview, type AnnualOverview } from './annualOverview';

const mapPalette = [
  { below: 120000, label: '< 120,000', color: '#f8d3d6' },
  { below: 250000, label: '120,000–250,000', color: '#f3aab1' },
  { below: 450000, label: '250,000–450,000', color: '#e17685' },
  { below: 700000, label: '450,000–700,000', color: '#d44358' },
  { below: Infinity, label: '≥ 700,000', color: '#b92034' },
];

const count = (value: number) => value.toLocaleString('zh-CN');
const scope = { NATIONAL: '全国', PROVINCE: '可见省分', CITY: '本账号地市' };

function Metrics({ data }: { data: AnnualOverview }) {
  const metrics = [
    {
      label: (data.nationalRevenue ? '全国' : '可见范围') + '三化累计计收金额',

      value: revenueCardAmount(data.total.total),
    },
    { label: '网络化累计计收金额', value: revenueCardAmount(data.total.network) },
    { label: '数字化累计计收金额', value: revenueCardAmount(data.total.digital) },
    {
      label: '智能化累计计收金额',
      value: revenueCardAmount(data.total.intelligent),
    },
    {
      label: '本月计收金额',
      value: revenueCardAmount(
        data.months.find((m) => m.month === data.currentMonth)?.money.total ?? '0',
      ),
    },
    { label: '覆盖省份数', value: count(data.coveredProvinces), unit: '个' },
  ];

  return (
    <section aria-label="年度计收指标">
      <Indicators
        items={metrics.map(({ label, value, unit = '千万元' }) => ({
          label,
          values: [{ title: '', value, suffix: unit, hint: value + ' ' + unit }],
        }))}
      />
    </section>
  );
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
  return (
    <Board
      id="revenue-board"
      title="工业三化计收驾驶舱"
      controls={data && <strong>统计年度 {data.year} 年 · 费用账期</strong>}
    >
      {data ? (
        <>
          <Metrics data={data} />
          <Panel title="各省三化累计计收金额分布" note="累计计收金额 · 万元">
            <AmountMap
              unit="万元"
              label="三化累计计收省分地图"
              bands={mapPalette}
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
          </Panel>
          <Panel title="1–12 月三化计收趋势" note="万元">
            <RevenueTrend months={data.months} />
          </Panel>
          <Panel title="全国各省计收金额" note="单位：万元">
            <NationalRevenueBarChart data={data} />
          </Panel>
          <Panel title="累计计收金额 TOP 10" note="万元">
            <RevenueRanking regions={data.regions} />
          </Panel>
          <Panel title="各省各月份计收及格物差距明细">
            <RevenueDetails data={data} />
          </Panel>
          <footer>
            按费用账期与生效认定统计　计收范围 {data.nationalRevenue ? '全国' : '当前可见范围'}
            　格物项目范围 {scope[data.projectScope]}
            {error && <Alert type="warning" title={error} />}
            {data.conflicts.length > 0 && (
              <Collapse
                items={[
                  {
                    key: 'conflicts',
                    label: '集成归属冲突 ' + data.conflicts.length + ' 个合同',
                    children: (
                      <>
                        <p>冲突合同的签约数据在主归属省分统计一次。</p>
                        {data.conflicts.map((item) => (
                          <p key={item.contract}>
                            {item.contract} · {item.regions.join('、')}
                          </p>
                        ))}
                      </>
                    ),
                  },
                ]}
              />
            )}
          </footer>
        </>
      ) : (
        <Loading error={error} retry={refresh} busy={busy} />
      )}
    </Board>
  );
}
