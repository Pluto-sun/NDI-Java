import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { RegionMap } from '../../shared/cockpit/RegionMap';
import { number, type WangwuOverview } from './api';

export function WangwuMap({ regions, year }: { year: number; regions: WangwuOverview['regions'] }) {
  const drill = useLedgerDrill('token', year);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <RegionMap
        onSelectName={drill}
        code="100000"
        label="省分年度 Token 地图"
        unit="万 Token"
        rows={regions.map((r) => ({
          ...r,
          name: r.name.trim(),
          value: Number(r.amount) || 0,
          detail: number(r.amount) + ' 万 Token' + (r.tokenRecords ? '' : '（尚无用量登记）'),
        }))}
      />
    </div>
  );
}
