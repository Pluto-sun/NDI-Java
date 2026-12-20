import { useLedgerDrill } from '../../shared/cockpit/useLedgerDrill';
import { RegionMap } from '../../shared/cockpit/RegionMap';
import { number, type WangwuOverview } from './api';

export function WangwuMap({ regions }: { regions: WangwuOverview['regions'] }) {
  const drill = useLedgerDrill('wangwu');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <RegionMap
        onSelect={
          drill
            ? (id) => {
                const region = regions.find((r) => r.id === id);
                if (region) void drill(region.name);
              }
            : undefined
        }
        code="100000"
        label="省分累计 Token 地图"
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
