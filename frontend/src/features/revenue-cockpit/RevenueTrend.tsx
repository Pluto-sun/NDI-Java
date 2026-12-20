import { trendSeries } from './trendSeries';
import { CategoryChart } from '../../shared/cockpit/Chart';
import { revenueAmount } from './format';
import type { Month } from './annualOverview';
const series = [
  ['网络化', 'network'],
  ['数字化', 'digital'],
  ['智能化', 'intelligent'],
] as const;
export function RevenueTrend({ months }: { months: Month[] }) {
  const items = months.map((r) => ({
    name: r.month + '月',
    detail: r.occurred
      ? series.map(([label, key]) => label + ' ' + revenueAmount(r.money[key])).join(' · ') +
        ' · 合计 ' +
        revenueAmount(r.money.total) +
        ' 万元'
      : '未发生',
  }));
  return (
    <CategoryChart
      label="三化计收堆叠柱与合计折线图"
      items={items}
      option={{
        legend: {},
        tooltip: {
          trigger: 'axis',
          confine: true,
          renderMode: 'richText',
          formatter: (p) => {
            const item = items[(Array.isArray(p) ? p[0] : p).dataIndex];
            return item.name + ' · ' + item.detail;
          },
        },
        xAxis: { type: 'category', data: items.map((i) => i.name) },
        yAxis: { type: 'value', name: '万元' },
        series: trendSeries(months),
      }}
    />
  );
}
