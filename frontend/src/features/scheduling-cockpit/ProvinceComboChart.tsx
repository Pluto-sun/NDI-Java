import { useState } from 'react';
import { formatMoney, formatRate, type OverviewProvince } from './overview';

const MAINLAND_PROVINCES = [
  '北京',
  '天津',
  '河北',
  '山西',
  '内蒙古',
  '辽宁',
  '吉林',
  '黑龙江',
  '上海',
  '江苏',
  '浙江',
  '安徽',
  '福建',
  '江西',
  '山东',
  '河南',
  '湖北',
  '湖南',
  '广东',
  '广西',
  '海南',
  '重庆',
  '四川',
  '贵州',
  '云南',
  '西藏',
  '陕西',
  '甘肃',
  '青海',
  '宁夏',
  '新疆',
] as const;

const shortProvince = (name: string) =>
  name.replace(/(?:维吾尔|壮族|回族)?自治区$|特别行政区$|[省市]$/g, '');

function niceMax(value: number, floor: number) {
  if (value <= floor) return floor;
  const pow = Math.pow(10, Math.floor(Math.log10(value)));
  const scaled = value / pow;
  if (scaled <= 1.2) return 1.2 * pow;
  if (scaled <= 1.5) return 1.5 * pow;
  if (scaled <= 2) return 2 * pow;
  if (scaled <= 3) return 3 * pow;
  if (scaled <= 5) return 5 * pow;
  return 10 * pow;
}

function formatRateTick(value: number) {
  return `${Math.round(value).toLocaleString('zh-CN')}%`;
}

export function ProvinceComboChart({ provinces }: { provinces: OverviewProvince[] }) {
  const [active, setActive] = useState<{
    name: string;
    plannedYi: number;
    recognizedYi: number;
    rate: number | null;
    plannedWan: string;
    recognizedWan: string;
  } | null>(null);

  const byShort = new Map<string, OverviewProvince>();
  for (const row of provinces) {
    if (!row.province) continue;
    const key = shortProvince(row.name);
    if (!MAINLAND_PROVINCES.includes(key as (typeof MAINLAND_PROVINCES)[number])) continue;
    byShort.set(key, row);
  }

  const items = MAINLAND_PROVINCES.map((short) => {
    const matched = byShort.get(short);
    const plannedWan = matched?.total.planned ?? '0';
    const recognizedWan = matched?.total.recognized ?? '0';
    const plannedYi = Number(plannedWan) / 10000;
    const recognizedYi = Number(recognizedWan) / 10000;
    const rate =
      matched?.total.rate !== null && matched?.total.rate !== undefined
        ? Number(matched.total.rate)
        : plannedYi > 0
          ? (recognizedYi / plannedYi) * 100
          : null;
    return {
      short,
      name: matched?.name ?? short,
      plannedYi,
      recognizedYi,
      plannedWan,
      recognizedWan,
      rate,
    };
  }).sort(
    (a, b) =>
      b.recognizedYi - a.recognizedYi ||
      b.plannedYi - a.plannedYi ||
      a.short.localeCompare(b.short, 'zh-CN'),
  );

  const maxAmount = niceMax(
    Math.max(0, ...items.map((item) => Math.max(item.plannedYi, item.recognizedYi))),
    1.5,
  );
  const maxRate = niceMax(
    Math.max(
      0,
      ...items.map((item) => (item.rate !== null && Number.isFinite(item.rate) ? item.rate : 0)),
    ),
    100,
  );

  const amountMin = Math.min(0, ...items.flatMap((item) => [item.plannedYi, item.recognizedYi]));
  const amountFloor = amountMin < 0 ? -niceMax(-amountMin, 1.5) : 0;
  const rateMin = Math.min(0, ...items.map((item) => item.rate ?? 0));
  const rateFloor = rateMin < 0 ? -niceMax(-rateMin, 100) : 0;
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const amountTickLabels = yTicks.map((ratio) =>
    (amountFloor + (maxAmount - amountFloor) * ratio).toFixed(2),
  );
  const rateTickLabels = yTicks.map((ratio) =>
    formatRateTick(rateFloor + (maxRate - rateFloor) * ratio),
  );
  const maxAmountTickLen = Math.max(...amountTickLabels.map((label) => label.length));
  const maxRateTickLen = Math.max(...rateTickLabels.map((label) => label.length));

  const width = 1600;
  const height = 228;
  const padLeft = Math.max(46, Math.ceil(maxAmountTickLen * 7) + 14);
  const padRight = Math.max(54, Math.ceil(maxRateTickLen * 7) + 16);
  const padTop = 22;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const amountY = (value: number) =>
    padTop + plotH - ((value - amountFloor) / (maxAmount - amountFloor)) * plotH;
  const zeroY = amountY(0);
  const slotW = plotW / items.length;
  const barW = Math.max(10, Math.min(16, slotW * 0.32));
  const barGap = 2;

  const linePoints = items
    .map((item, idx) => {
      if (item.rate === null || !Number.isFinite(item.rate)) return null;
      const cx = padLeft + slotW * (idx + 0.5);
      const y = padTop + plotH - ((item.rate - rateFloor) / (maxRate - rateFloor)) * plotH;
      return { cx, y, rate: item.rate, short: item.short };
    })
    .filter((pt): pt is NonNullable<typeof pt> => pt !== null);

  const polyline = linePoints.map((pt) => `${pt.cx.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

  return (
    <div className="sc-combo-wrap">
      <div className="sc-chart-legend sc-combo-legend" aria-hidden="true">
        <span>
          <i className="sc-series-plan" />
          排产金额
        </span>
        <span>
          <i className="sc-series-revenue" />
          计收金额
        </span>
        <span className="sc-legend-line">
          <b />
          兑现率
        </span>
      </div>
      <div className="sc-chart sc-combo-chart">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="各省排产与计收双柱折线图">
          <text x={padLeft} y={11} textAnchor="start" className="sc-axis-title">
            金额（亿元）
          </text>
          <text x={width - 6} y={11} textAnchor="end" className="sc-axis-title">
            兑现率（%）
          </text>
          {yTicks.map((ratio, idx) => {
            const y = padTop + plotH - ratio * plotH;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className={ratio === 0 ? 'sc-zero-line' : 'sc-gridline'}
                />
                <text x={padLeft - 6} y={y + 3} textAnchor="end">
                  {amountTickLabels[idx]}
                </text>
                <text x={width - padRight + 6} y={y + 3} textAnchor="start">
                  {rateTickLabels[idx]}
                </text>
              </g>
            );
          })}

          {items.map((item, idx) => {
            const cx = padLeft + slotW * (idx + 0.5);
            const planH =
              item.plannedYi !== 0 ? Math.max(2, Math.abs(amountY(item.plannedYi) - zeroY)) : 0;
            const revH =
              item.recognizedYi !== 0
                ? Math.max(2, Math.abs(amountY(item.recognizedYi) - zeroY))
                : 0;
            const planX = cx - barW - barGap / 2;
            const revX = cx + barGap / 2;
            const planY = Math.min(zeroY, amountY(item.plannedYi));
            const revY = Math.min(zeroY, amountY(item.recognizedYi));
            return (
              <g
                key={item.short}
                tabIndex={0}
                aria-label={`${item.name}：排产 ${formatMoney(item.plannedWan)} 亿元，计收 ${formatMoney(item.recognizedWan)} 亿元，兑现率 ${formatRate(item.rate === null ? null : String(item.rate))}`}
                onPointerEnter={() => setActive(item)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(item)}
                onBlur={() => setActive(null)}
              >
                <rect
                  x={cx - slotW / 2}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                  className="sc-chart-hit"
                />
                {planH > 0 && (
                  <rect
                    x={planX}
                    y={planY}
                    width={barW}
                    height={planH}
                    rx={2}
                    className="sc-series-plan"
                  />
                )}
                {revH > 0 && (
                  <rect
                    x={revX}
                    y={revY}
                    width={barW}
                    height={revH}
                    rx={2}
                    className="sc-series-revenue"
                  />
                )}
                {Math.abs(item.plannedYi) >= 0.01 && (
                  <text
                    x={planX + barW / 2}
                    y={
                      item.plannedYi < 0
                        ? amountY(item.plannedYi) + 10
                        : planH > 14
                          ? planY + 10
                          : Math.max(padTop + 8, planY - 3)
                    }
                    textAnchor="middle"
                    className={planH > 14 ? 'sc-bar-label sc-bar-label-light' : 'sc-bar-label'}
                  >
                    {item.plannedYi.toFixed(2)}
                  </text>
                )}
                {Math.abs(item.recognizedYi) >= 0.01 && (
                  <text
                    x={revX + barW / 2}
                    y={
                      item.recognizedYi < 0
                        ? amountY(item.recognizedYi) + 10
                        : revH > 14
                          ? revY + 10
                          : Math.max(padTop + 8, revY - 3)
                    }
                    textAnchor="middle"
                    className="sc-bar-label"
                  >
                    {item.recognizedYi.toFixed(2)}
                  </text>
                )}
                <text
                  x={cx}
                  y={height - 7}
                  textAnchor="middle"
                  className="sc-combo-prov"
                  textLength={item.name.length * 10 > slotW - 4 ? slotW - 4 : undefined}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {item.name}
                </text>
              </g>
            );
          })}

          {linePoints.length > 1 && <polyline points={polyline} className="sc-rate-line" />}
          {linePoints.map((pt) => {
            const labelText = formatRate(String(pt.rate));
            const halfLabelW = (labelText.length * 5.2) / 2;
            const labelX = Math.max(
              padLeft + halfLabelW,
              Math.min(width - padRight - halfLabelW, pt.cx),
            );
            return (
              <g key={pt.short} pointerEvents="none">
                <circle cx={pt.cx} cy={pt.y} r={3.5} className="sc-rate-point" />
                <text
                  x={labelX}
                  y={Math.max(padTop + 6, pt.y - 7)}
                  textAnchor="middle"
                  className="sc-rate-label sc-combo-rate"
                >
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
        {active && (
          <div className="sc-chart-tooltip" role="tooltip">
            {active.name} · 排产 {formatMoney(active.plannedWan)} 亿元（
            {formatMoney(active.plannedWan, '万')} 万元） · 计收 {formatMoney(active.recognizedWan)}{' '}
            亿元（{formatMoney(active.recognizedWan, '万')} 万元） · 兑现率{' '}
            {formatRate(active.rate === null ? null : String(active.rate))}
          </div>
        )}
      </div>
    </div>
  );
}
