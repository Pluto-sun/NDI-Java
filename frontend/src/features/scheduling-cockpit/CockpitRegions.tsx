import { AmountMap } from '../../shared/cockpit/Panels';
import { Details } from '../../shared/cockpit/Cockpit';
import { amountDescription, formatMoney, formatRate, type OverviewProvince } from './overview';
import type { TableColumnsType } from 'antd';
const bands = [
  { below: 0.2, label: '< 0.20', color: '#f8d3d6' },
  { below: 0.5, label: '0.20–0.49', color: '#f3aab1' },
  { below: 1, label: '0.50–0.99', color: '#e17685' },
  { below: 1.5, label: '1.00–1.49', color: '#d44358' },
  { below: Infinity, label: '≥ 1.50', color: '#b92034' },
];

export function CockpitMap({
  provinces,
  nationwide,
}: {
  provinces: OverviewProvince[];
  nationwide: boolean;
}) {
  return (
    <AmountMap
      bands={bands}
      unit="亿元"
      label={(nationwide ? '全国' : '可见范围') + '省分排产计收地图'}
      rows={provinces.map((r) => ({
        id: r.key,
        name: r.name,
        adcode: r.adcode,
        value: Number(r.total.recognized) / 10000,
        detail: amountDescription(r.total),
      }))}
    />
  );
}
function money(title: string, key: 'planned' | 'recognized' | 'gap') {
  return {
    title,
    dataIndex: ['total', key],
    render: (v: string) => <span title={formatMoney(v, '万') + ' 万元'}>{formatMoney(v)}</span>,
  };
}
const columns: TableColumnsType<OverviewProvince> = [
  { title: '省分', dataIndex: 'name', rowScope: 'row' },
  { title: '排名', render: (_, r, i) => String(i + 1).padStart(2, '0') },
  money('排产', 'planned'),
  money('计收', 'recognized'),
  { title: '兑现率', dataIndex: ['total', 'rate'], render: formatRate },
  money('差额', 'gap'),
];
export function ProvinceRanking({ provinces }: { provinces: OverviewProvince[] }) {
  return (
    <Details
      rowKey="key"
      columns={columns}
      dataSource={provinces.filter((r) => r.province).slice(0, 10)}
      locale={{ emptyText: '区间内暂无省分记录' }}
    />
  );
}
