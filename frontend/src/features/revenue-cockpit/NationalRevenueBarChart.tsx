import { useState } from 'react';
import { revenueAmount } from './format';
import type { AnnualOverview } from './annualOverview';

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

function niceCeiling(max: number) {
  if (max <= 0) return 1000;
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const scaled = max / step;
  if (scaled <= 1.2) return 1.2 * step;
  if (scaled <= 2) return 2 * step;
  if (scaled <= 2.5) return 2.5 * step;
  if (scaled <= 5) return 5 * step;
  return 10 * step;
}

export function NationalRevenueBarChart({ regions }: { regions: AnnualOverview['regions'] }) {
  const [hovered, setHovered] = useState<{ name: string; value: number } | null>(null);

  const valueByShort = new Map<string, { fullName: string; value: number }>();
  for (const row of regions) {
    if (!row.geographic) continue;
    const key = shortProvince(row.name);
    if (!MAINLAND_PROVINCES.includes(key as (typeof MAINLAND_PROVINCES)[number])) continue;
    valueByShort.set(key, {
      fullName: row.name,
      value: Number(row.total.total) || 0,
    });
  }

  const items = MAINLAND_PROVINCES.map((short) => {
    const matched = valueByShort.get(short);
    return {
      short,
      name: matched?.fullName ?? short,
      value: matched?.value ?? 0,
    };
  }).sort((a, b) => b.value - a.value || a.short.localeCompare(b.short, 'zh-CN'));

  const maxRaw = Math.max(0, ...items.map((item) => item.value));
  const ceiling = niceCeiling(maxRaw);
  const minRaw = Math.min(0, ...items.map((item) => item.value));
  const floor = minRaw < 0 ? -niceCeiling(-minRaw) : 0;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
    Math.round(floor + (ceiling - floor) * ratio),
  );

  const width = 1000;
  const height = 148;
  const padLeft = 44;
  const padRight = 8;
  const padTop = 20;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const valueY = (value: number) => padTop + plotH - ((value - floor) / (ceiling - floor)) * plotH;
  const zeroY = valueY(0);
  const slotW = plotW / items.length;
  const barW = Math.max(10, Math.min(18, slotW * 0.58));

  return (
    <div className="rc-national-bar" role="region" aria-label="全国各省计收金额柱状图">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="rc-national-bar-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c81e36" />
            <stop offset="55%" stopColor="#e25266" />
            <stop offset="100%" stopColor="#f4a8b2" />
          </linearGradient>
          <linearGradient id="rc-national-bar-grad-active" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9f1227" />
            <stop offset="100%" stopColor="#e25266" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => {
          const y = valueY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className={tick === 0 ? 'sc-zero-line' : 'sc-gridline'}
              />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="rc-bar-axis">
                {tick.toLocaleString('zh-CN')}
              </text>
            </g>
          );
        })}
        {items.map((item, idx) => {
          const cx = padLeft + slotW * (idx + 0.5);
          const barH = item.value !== 0 ? Math.max(2, Math.abs(valueY(item.value) - zeroY)) : 0;
          const y = Math.min(zeroY, valueY(item.value));
          const isActive = hovered?.name === item.name;
          const valueText =
            item.value >= 1000
              ? item.value.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
              : item.value !== 0
                ? item.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
                : '0';
          return (
            <g
              key={item.short}
              className="rc-bar-group"
              tabIndex={0}
              aria-label={`${item.name}：${revenueAmount(String(item.value))} 万元`}
              onPointerEnter={() => setHovered({ name: item.name, value: item.value })}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered({ name: item.name, value: item.value })}
              onBlur={() => setHovered(null)}
            >
              <rect x={cx - slotW / 2} y={padTop} width={slotW} height={plotH} fill="transparent" />
              {barH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={3}
                  fill={
                    isActive ? 'url(#rc-national-bar-grad-active)' : 'url(#rc-national-bar-grad)'
                  }
                />
              )}
              <text
                x={cx}
                y={item.value < 0 ? valueY(item.value) + 12 : Math.max(10, y - 4)}
                textAnchor="middle"
                className="rc-bar-val"
              >
                {valueText}
              </text>
              <text x={cx} y={height - 7} textAnchor="middle" className="rc-bar-prov">
                {item.short}
              </text>
            </g>
          );
        })}
      </svg>
      {hovered && (
        <div className="sc-chart-tooltip" role="tooltip">
          {hovered.name} · 累计计收 {revenueAmount(String(hovered.value))} 万元
        </div>
      )}
    </div>
  );
}
