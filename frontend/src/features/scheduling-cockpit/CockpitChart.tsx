import { CategoryChart, provinceAxis } from '../../shared/cockpit/Chart';
import { formatMoney, formatRate } from './overview';

type Point = { name: string; planned: string; recognized: string; rate: number | null };
export function CockpitChart({ rows }: { rows: Point[] }) {
  const names = rows.map((r) => r.name);
  const items = rows.map((r) => ({
    name: r.name,
    detail:
      '排产 ' +
      formatMoney(r.planned) +
      ' 亿元（' +
      formatMoney(r.planned, '万') +
      ' 万元） · 计收 ' +
      formatMoney(r.recognized) +
      ' 亿元（' +
      formatMoney(r.recognized, '万') +
      ' 万元） · 兑现率 ' +
      formatRate(r.rate === null ? null : String(r.rate)),
  }));
  return (
    <CategoryChart
      label="各省排产与计收双柱折线图"
      items={items}
      option={{
        ...provinceAxis(names),
        legend: {},
        tooltip: {
          trigger: 'axis',
          confine: true,
          renderMode: 'richText',
          formatter: (p) => {
            const item = items[(Array.isArray(p) ? p[0] : p).dataIndex];
            return item.name + '\n' + item.detail;
          },
        },
        yAxis: [
          { type: 'value', name: '亿元' },
          { type: 'value', name: '兑现率', axisLabel: { formatter: '{value}%' } },
        ],
        series: [
          { name: '排产', type: 'bar', data: rows.map((r) => Number(r.planned) / 10000) },
          { name: '计收', type: 'bar', data: rows.map((r) => Number(r.recognized) / 10000) },
          { name: '兑现率', type: 'line', yAxisIndex: 1, data: rows.map((r) => r.rate) },
        ],
      }}
    />
  );
}
