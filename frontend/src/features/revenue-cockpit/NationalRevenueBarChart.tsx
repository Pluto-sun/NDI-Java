import { CategoryChart, provinceAxis } from '../../shared/cockpit/Chart';
import { nationalRows } from '../../shared/cockpit/provinces';
import type { AnnualOverview } from './annualOverview';
import { revenueAmount } from './format';
export function NationalRevenueBarChart({ data }: { data: AnnualOverview }) {
  const rows = nationalRows(data);
  return (
    <CategoryChart
      label="全国各省计收金额柱状图"
      items={rows.map((r) => ({ name: r.name, detail: revenueAmount(r.recognized) + ' 万元' }))}
      option={{
        ...provinceAxis(rows.map((r) => r.name)),
        yAxis: { type: 'value', name: '万元' },
        series: [
          { name: '累计计收（万元）', type: 'bar', data: rows.map((r) => Number(r.recognized)) },
        ],
      }}
    />
  );
}
