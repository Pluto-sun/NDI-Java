import { useEffect, useState } from 'react';
import { projectsApi } from '../../shared/cockpit/api';
import { wangwuBoundaries } from './mapBoundaries';
import { number, type WangwuOverview } from './api';

const shifts: Record<string, [number, number]> = {
  '110000': [27, -18],
  '120000': [36, 4],
  '310000': [29, 6],
  '810000': [29, 12],
  '820000': [-18, 18],
};
const colors = ['#12334f', '#155580', '#1a7fa5', '#29a9ca', '#69dded'];
export function WangwuMap({ regions }: { regions: WangwuOverview['regions'] }) {
  const [boundaries, setBoundaries] = useState<ReturnType<typeof wangwuBoundaries>>({
    main: [],
    islands: [],
  });
  const shapes = boundaries.main;
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState('悬停或聚焦省分，查看累计 Token');
  useEffect(() => {
    let current = true;
    projectsApi
      .mapBoundary('100000')
      .then((blob) => blob.text())
      .then((text) => {
        if (!current) return;
        const next = wangwuBoundaries(JSON.parse(text));
        if (!next.main.length) setFailed(true);
        else setBoundaries(next);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, []);
  const byCode = new Map(regions.map((r) => [r.adcode, r]));
  const max = Math.max(1, ...regions.map((r) => Number(r.amount)));
  const describe = (row: WangwuOverview['regions'][number]) =>
    `${row.name}：${number(row.amount)} 万 Token${row.tokenRecords ? '' : '（尚无用量登记）'}`;
  return (
    <div className="ww-geography">
      {shapes.length ? (
        <svg viewBox="10 0 660 450" aria-label="省分累计 Token 地图" role="group">
          {shapes.map((shape) => {
            const row = byCode.get(shape.adcode);
            const amount = Number(row?.amount ?? 0);
            const message = row ? describe(row) : shape.name + '：无可见智能体及已部署记录';
            return (
              <path
                key={shape.adcode}
                d={shape.path}
                fill={
                  row
                    ? colors[amount > 0 ? Math.max(1, Math.ceil((amount / max) * 4)) : 0]
                    : '#0b2035'
                }
                fillRule="evenodd"
                tabIndex={0}
                aria-label={message}
                onFocus={() => setActive(message)}
                onPointerEnter={() => setActive(message)}
              >
                <title>{message}</title>
              </path>
            );
          })}
          {shapes
            .filter((s) => s.labelX && s.labelY)
            .map((shape) => {
              const shift = shifts[shape.adcode];
              const x = shape.labelX + (shift?.[0] ?? 0);
              const y = shape.labelY + (shift?.[1] ?? 0);
              return (
                <g key={shape.adcode} aria-hidden="true">
                  {shift && <line x1={shape.labelX} y1={shape.labelY} x2={x} y2={y - 3} />}
                  <text x={x} y={y}>
                    {shape.name.replace(/(?:维吾尔|壮族|回族)?自治区$|特别行政区$|[省市]$/g, '')}
                  </text>
                </g>
              );
            })}
        </svg>
      ) : (
        <p role="status">{failed ? '省界暂不可用，请展开省分数据查看。' : '正在加载省界…'}</p>
      )}
      {boundaries.islands.length > 0 && (
        <div className="ww-islands">
          <svg viewBox="0 0 680 440" role="img" aria-label="南海诸岛插图">
            {boundaries.islands.map((shape) => (
              <path key={shape.adcode} d={shape.path} fill="#155580" />
            ))}
          </svg>
          <span>南海诸岛</span>
        </div>
      )}
      <div className="ww-map-legend">
        <span>已登记用量（万）</span>
        <i />
        <span>0</span>
        <b />
        <span>{number(max)}</span>
      </div>
      <p className="ww-map-hint" aria-live="polite">
        {active}
      </p>
      <details className="ww-region-data">
        <summary>省分数据 · {regions.length} 个</summary>
        <div>
          {regions.length ? (
            regions.map((r) => <p key={r.id}>{describe(r)}</p>)
          ) : (
            <p>暂无可见省分记录</p>
          )}
        </div>
      </details>
    </div>
  );
}
