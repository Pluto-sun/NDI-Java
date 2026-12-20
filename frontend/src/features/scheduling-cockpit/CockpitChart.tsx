import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { CategoryChart, provinceAxis } from '../../shared/cockpit/Chart';
import { DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE } from '../../shared/cockpit/CockpitShell';
import { canonical } from '../../shared/cockpit/provinces';
import { formatMoney, formatRate } from './overview';

type Point = { name: string; planned: string; recognized: string; rate: number | null };

export function CockpitChart({ rows }: { rows: Point[] }) {
  const drill = useLedgerDrill('scheduling');
  const shortNames = rows.map((r) => canonical(r.name));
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
      onSelect={
        drill
          ? (name) => {
              void drill(name);
            }
          : undefined
      }
      label="各省排产与计收双柱折线图"
      height="100%"
      items={items}
      option={{
        ...provinceAxis(shortNames),
        grid: { top: 38, bottom: 58, left: 52, right: 54 },
        legend: {
          top: 2,
          left: 'center',
          itemGap: 24,
          textStyle: { color: '#CBD5E1', fontSize: 12.5 },
          itemWidth: 12,
          itemHeight: 8,
        },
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
        yAxis: [
          {
            type: 'value',
            name: '亿元',
            nameTextStyle: { color: '#94A3B8', fontSize: 11.5 },
            ...DARK_AXIS_COMMON,
          },
          {
            type: 'value',
            name: '兑现率',
            nameTextStyle: { color: '#94A3B8', fontSize: 11.5 },
            ...DARK_AXIS_COMMON,
            splitLine: { show: false },
            axisLabel: { color: '#CBD5E1', fontSize: 11.5, formatter: '{value}%' },
          },
        ],
        series: [
          {
            name: '排产',
            type: 'bar',
            barMaxWidth: 10,
            barGap: '18%',
            itemStyle: {
              borderRadius: [3, 3, 0, 0],
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: '#38BDF8' },
                  { offset: 1, color: '#0369A1' },
                ],
              },
            },
            data: rows.map((r) => Number(r.planned) / 10000),
          },
          {
            name: '计收',
            type: 'bar',
            barMaxWidth: 10,
            itemStyle: {
              borderRadius: [3, 3, 0, 0],
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: '#FDE047' },
                  { offset: 1, color: '#D97706' },
                ],
              },
            },
            data: rows.map((r) => Number(r.recognized) / 10000),
          },
          {
            name: '兑现率',
            type: 'line',
            yAxisIndex: 1,
            smooth: true,
            symbol: 'circle',
            symbolSize: 5,
            lineStyle: { width: 2.2, color: '#00E5FF', shadowBlur: 8, shadowColor: '#00E5FF' },
            itemStyle: { color: '#00E5FF', borderColor: '#050D1F', borderWidth: 1.5 },
            data: rows.map((r) => r.rate),
          },
        ],
      }}
    />
  );
}
