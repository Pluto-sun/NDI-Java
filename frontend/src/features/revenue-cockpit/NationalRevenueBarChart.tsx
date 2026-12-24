import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { CategoryChart, provinceAxis } from '../../shared/cockpit/Chart';
import { DARK_AXIS_COMMON } from '../../shared/cockpit/CockpitShell';
import { canonical, nationalRows } from '../../shared/cockpit/provinces';
import type { AnnualOverview } from './annualOverview';
import { revenueAmount } from './format';

export function NationalRevenueBarChart({ data }: { data: AnnualOverview }) {
  const drill = useLedgerDrill('revenue', data.year);
  const rows = nationalRows(data);
  return (
    <CategoryChart
      onSelect={
        drill
          ? (name) => {
              void drill(name);
            }
          : undefined
      }
      label="全国各省计收金额柱状图"
      height="100%"
      items={rows.map((r) => ({ name: r.name, detail: revenueAmount(r.recognized) + ' 万元' }))}
      option={{
        ...provinceAxis(rows.map((r) => canonical(r.name))),
        grid: { top: 26, bottom: 42, left: 54, right: 14 },
        yAxis: {
          type: 'value',
          name: '万元',
          nameTextStyle: { color: '#94A3B8', fontSize: 11 },
          ...DARK_AXIS_COMMON,
        },
        series: [
          {
            name: '累计计收',
            tooltip: {
              valueFormatter: (_, index) => revenueAmount(rows[index].recognized) + ' 万元',
            },
            type: 'bar',
            barMaxWidth: 14,
            itemStyle: {
              borderRadius: [3, 3, 0, 0],
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: '#00E5FF' },
                  { offset: 1, color: '#0369A1' },
                ],
              },
            },
            data: rows.map((r) => Number(r.recognized)),
          },
        ],
      }}
    />
  );
}
