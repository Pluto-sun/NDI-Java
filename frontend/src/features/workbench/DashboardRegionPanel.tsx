import { Button, Card, Flex } from 'antd';
import { useMemo, useState } from 'react';
import { RegionMap, canonical } from '../../shared/cockpit/RegionMap';
import { NON_INTERACTIVE_ADCODES } from '../../shared/cockpit/mapGeometry';
import { Chart, provinceAxis } from '../../shared/cockpit/Chart';
import { formatWan } from '../../shared/cockpit/moneyFormat';
import { amount } from '../../shared/ui/format';
import type { Dashboard, DashboardRegion } from './dashboardApi';
import { RegionTable } from './RegionTable';

export function DashboardRegionPanel({
  data,
  metric,
  stageLabel,
}: {
  data: Dashboard;
  metric: 'amount' | 'count';
  stageLabel: string;
}) {
  const [id, open] = useState<string | null>(null);
  const province = data.provinces.find((r) => r.id === id);
  const unit = metric === 'amount' ? '万元' : '个';
  const title = (province ? '地市分布' : '省分分布') + stageLabel;
  const rows = useMemo(() => {
    const read = (row: DashboardRegion) =>
      metric === 'amount' ? row.summary.totalAmount : row.summary.projectCount;
    return (province?.cities ?? data.provinces)
      .filter(
        (r) =>
          !NON_INTERACTIVE_ADCODES.has(r.adcode ?? '') &&
          !['香港', '澳门', '台湾'].includes(canonical(r.name)),
      )
      .map((r) => ({ ...r, value: read(r) }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  }, [data, province, metric]);
  const code = province ? (province.adcode ?? '') : '100000';
  const select = province ? undefined : open;
  const bars = useMemo(() => provinceAxis(rows.map((r) => r.name)), [rows]);
  return (
    <Card size="small">
      <Flex vertical gap={16}>
        {province && (
          <Flex align="center" gap={12}>
            <Button onClick={() => open(null)}>返回全国</Button>
            {province.name}
          </Flex>
        )}
        <RegionMap key={code} code={code} rows={rows} unit={unit} onSelect={select} />
        <span>
          商机{metric === 'amount' ? '金额（万元）' : '数（个）'} ·
          颜色越深数值越高，灰色表示无数据或无权限。
        </span>
        {rows.length > 0 && (
          <Chart
            label={title + '柱状图'}
            height={340}
            option={{
              ...bars,
              yAxis: { type: 'value', name: unit, axisLabel: { formatter: (v) => amount(v) } },
              series: [
                {
                  name: metric === 'amount' ? '商机金额（万元）' : '商机数（个）',
                  type: 'bar',
                  tooltip: {
                    valueFormatter: (_, index) =>
                      (metric === 'amount'
                        ? formatWan(rows[index].value)
                        : amount(rows[index].value)) +
                      ' ' +
                      unit,
                  },
                  data: rows.map((r) => r.value),
                  barMaxWidth: 38,
                },
              ],
            }}
            events={{
              click: (e) => {
                const row = rows.find((r) => r.name === e.name);
                if (row) select?.(row.id);
              },
            }}
          />
        )}
        <RegionTable title={title} rows={rows} select={select} metric={metric} />
      </Flex>
    </Card>
  );
}
