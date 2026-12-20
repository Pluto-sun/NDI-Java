import { trendSeries } from './trendSeries';
import { CategoryChart } from '../../shared/cockpit/Chart';
import { DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE } from '../../shared/cockpit/CockpitShell';
import { revenueAmount } from './format';
import type { Month } from './annualOverview';

const seriesMeta = [
  ['网络化', 'network'],
  ['数字化', 'digital'],
  ['智能化', 'intelligent'],
] as const;

const SERIES_COLORS = ['#00E5FF', '#38BDF8', '#A78BFA', '#F59E0B'];

export function RevenueTrend({ months }: { months: Month[] }) {
  const items = months.map((r) => ({
    name: r.month + '月',
    detail: r.occurred
      ? seriesMeta.map(([label, key]) => label + ' ' + revenueAmount(r.money[key])).join(' · ') +
        ' · 合计 ' +
        revenueAmount(r.money.total) +
        ' 万元'
      : '未发生',
  }));

  const styledSeries = trendSeries(months).map((s, idx) =>
    s.type === 'line'
      ? {
          ...s,
          smooth: true,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2.2, color: '#F59E0B', shadowBlur: 8, shadowColor: '#F59E0B' },
          itemStyle: { color: '#FDE047', borderColor: '#050D1F', borderWidth: 1.5 },
        }
      : {
          ...s,
          barMaxWidth: 18,
          itemStyle: {
            color: SERIES_COLORS[idx % 3],
            borderRadius: idx === 2 ? [3, 3, 0, 0] : [0, 0, 0, 0],
          },
        },
  );

  return (
    <CategoryChart
      label="三化计收堆叠柱与合计折线图"
      height="100%"
      items={items}
      option={{
        color: SERIES_COLORS,
        legend: {
          top: 0,
          right: 8,
          itemGap: 16,
          textStyle: { color: '#CBD5E1', fontSize: 12 },
          itemWidth: 10,
          itemHeight: 8,
        },
        grid: { top: 28, left: 54, right: 16, bottom: 24 },
        tooltip: {
          trigger: 'axis',
          confine: true,
          ...DARK_TOOLTIP_STYLE,
          formatter: (p) => {
            const first = Array.isArray(p) ? p[0] : p;
            const item = items[first.dataIndex];
            return `<div style="font-weight:600;color:#00E5FF">${item.name}</div><div>${item.detail}</div>`;
          },
        },
        xAxis: { type: 'category', data: items.map((i) => i.name), ...DARK_AXIS_COMMON },
        yAxis: {
          type: 'value',
          name: '万元',
          nameTextStyle: { color: '#94A3B8', fontSize: 11 },
          ...DARK_AXIS_COMMON,
        },
        series: styledSeries,
      }}
    />
  );
}
