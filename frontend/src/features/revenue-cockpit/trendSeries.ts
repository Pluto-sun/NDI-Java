import type { Month } from './annualOverview';
export function trendSeries(months: Month[]) {
  const series = [
    ['网络化', 'network'],
    ['数字化', 'digital'],
    ['智能化', 'intelligent'],
  ] as const;
  return [
    ...series.map(([name, key]) => ({
      name,
      type: 'bar' as const,
      stack: '三化',
      stackStrategy: 'samesign' as const,
      data: months.map((r) => (r.occurred ? Number(r.money[key]) : null)),
    })),
    {
      name: '合计',
      type: 'line' as const,
      data: months.map((r) => (r.occurred ? Number(r.money.total) : null)),
    },
  ];
}
