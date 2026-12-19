import { RegionMap } from '../../shared/cockpit/RegionMap';
import { number, type WangwuOverview } from './api';
export function WangwuMap({ regions }: { regions: WangwuOverview['regions'] }) {
  return (
    <>
      <RegionMap
        code="100000"
        label="省分累计 Token 地图"
        unit="万 Token"
        rows={regions.map((r) => ({
          ...r,
          value: Number(r.amount),
          detail: number(r.amount) + ' 万 Token' + (r.tokenRecords ? '' : '（尚无用量登记）'),
        }))}
      />
      <details>
        <summary>省分数据 · {regions.length} 个</summary>
        {regions.map((r) => (
          <p key={r.id}>
            {r.name}：{number(r.amount)} 万 Token
          </p>
        ))}
      </details>
    </>
  );
}
