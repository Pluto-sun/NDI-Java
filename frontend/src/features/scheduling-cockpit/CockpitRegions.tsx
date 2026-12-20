import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { Empty } from 'antd';
import { AmountMap } from '../../shared/cockpit/Panels';
import { amountDescription, formatMoney, formatRate, type OverviewProvince } from './overview';

export function CockpitMap({
  provinces,
  nationwide,
}: {
  provinces: OverviewProvince[];
  nationwide: boolean;
}) {
  const drill = useLedgerDrill('scheduling');
  return (
    <AmountMap
      onSelect={
        drill
          ? (id) => {
              const region = provinces.find((r) => r.key === id);
              if (region) void drill(region.name);
            }
          : undefined
      }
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

export function ProvinceRanking({ provinces }: { provinces: OverviewProvince[] }) {
  const rows = provinces.filter((r) => r.province).slice(0, 10);

  if (!rows.length) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="区间内暂无省分记录" />
      </div>
    );
  }

  return (
    <div className="ndi-ck-top10-table" role="table" aria-label="省分排产计收 TOP 10">
      <div className="ndi-ck-top10-head" role="row">
        <span role="columnheader">排名</span>
        <span role="columnheader">省分</span>
        <span role="columnheader" className="is-right">
          排产
        </span>
        <span role="columnheader" className="is-right">
          计收
        </span>
        <span role="columnheader" className="is-right">
          兑现率
        </span>
        <span role="columnheader" className="is-right">
          差额
        </span>
      </div>
      <div className="ndi-ck-top10-body" role="rowgroup">
        {rows.map((r, i) => {
          const rank = i + 1;
          const cls = rank <= 3 ? `rank-${rank}` : 'rank-other';
          const rateNum = r.total.rate ? Number(r.total.rate) : 0;
          const rateColor = rateNum >= 80 ? '#2DD4BF' : rateNum >= 50 ? '#38BDF8' : '#F59E0B';
          return (
            <div key={r.key} className="ndi-ck-top10-row ndi-ck-num" role="row">
              <span role="cell">
                <span
                  className={`ndi-ck-medal ndi-ck-num ${cls}`}
                  style={{ width: 22, height: 24, fontSize: 13.5 }}
                >
                  {rank}
                </span>
              </span>
              <span role="cell" className="ndi-ck-top10-prov" title={r.name}>
                {r.name}
              </span>
              <span
                role="cell"
                className="is-right"
                title={formatMoney(r.total.planned, '万') + ' 万元'}
              >
                {formatMoney(r.total.planned)}
              </span>
              <span
                role="cell"
                className="is-right"
                style={{ color: '#7DD3FC', fontWeight: 600 }}
                title={formatMoney(r.total.recognized, '万') + ' 万元'}
              >
                {formatMoney(r.total.recognized)}
              </span>
              <span role="cell" className="is-right" style={{ color: rateColor, fontWeight: 600 }}>
                {formatRate(r.total.rate)}
              </span>
              <span
                role="cell"
                className="is-right"
                title={formatMoney(r.total.gap, '万') + ' 万元'}
              >
                {formatMoney(r.total.gap)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
