import { useMemo } from 'react';
import { Empty, Progress, type TableColumnsType } from 'antd';
import { Details } from '../../shared/cockpit/Cockpit';
import { revenueAmount } from './format';
import type { AnnualOverview, Region } from './annualOverview';

const dimension = { title: '省分 / 组织', dataIndex: 'name', rowScope: 'row' as const };
function amount(value: string) {
  const display = revenueAmount(value);
  return <span title={display + ' 万元'}>{display}</span>;
}
export function RevenueRanking({ regions }: { regions: Region[] }) {
  const ranked = regions
    .filter((r) => r.hasRevenue && (r.geographic || r.organization))
    .slice(0, 10);
  const max = Math.max(1, ...ranked.map((r) => Math.abs(Number(r.total.total))));
  const columns = useMemo<TableColumnsType<Region>>(
    () => [
      dimension,
      { title: '排名', render: (_, r, i) => i + 1 },
      {
        title: '累计计收金额',
        render: (_, r) => (
          <>
            {amount(r.total.total)}
            <Progress
              showInfo={false}
              percent={(100 * Math.abs(Number(r.total.total))) / max}
              status={Number(r.total.total) < 0 ? 'exception' : 'normal'}
            />
          </>
        ),
      },
    ],
    [max],
  );
  return (
    <Details
      columns={columns}
      rowKey="key"
      dataSource={ranked}
      locale={{ emptyText: <Empty description="本年度暂无可排名的计收数据" /> }}
    />
  );
}
const metrics = [
  ['签约数', 'signedCount'],
  ['计收数', 'recognizedCount'],
  ['数量差距', 'countGap'],
  ['签约金额', 'signedAmount'],
  ['计收金额', 'recognizedAmount'],
  ['金额差距', 'amountGap'],
] as const;
export function RevenueDetails({ data }: { data: AnnualOverview }) {
  const columns = useMemo<TableColumnsType<Region>>(
    () => [
      dimension,
      {
        title: '三化计收（万元）',
        children: [
          ...data.months.map(({ month }) => ({
            title: month + '月',
            key: month,
            render: (_: unknown, r: Region) => {
              const entry = r.months.find((m) => m.month === month);
              return entry?.occurred ? amount(entry.money.total) : <span title="未发生">—</span>;
            },
          })),
          { title: '累计', dataIndex: ['total', 'total'], render: amount },
        ],
      },
      {
        title: '格物签约与计收差距（个 / 万元）',
        children: metrics.map(([title, key]) => ({
          title,
          key,
          render: (_: unknown, r: Region) => {
            const value = r.gewu?.[key];
            return typeof value === 'string' ? amount(value) : (value ?? '');
          },
        })),
      },
    ],
    [data.months],
  );
  return (
    <section aria-label="计收明细滚动区域" tabIndex={0}>
      <Details
        sticky
        columns={columns}
        rowKey="key"
        dataSource={data.regions}
        locale={{ emptyText: <Empty description="当前可见范围内暂无年度数据" /> }}
      />
    </section>
  );
}
