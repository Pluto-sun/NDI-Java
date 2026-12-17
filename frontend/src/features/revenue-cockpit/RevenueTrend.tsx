import { useState } from 'react';
import { revenueAmount } from './format';
import type { Month } from './annualOverview';

const series = [
  { code: 'network', label: '网络化', color: '#bb233b' },
  { code: 'digital', label: '数字化', color: '#5898d1' },
  { code: 'intelligent', label: '智能化', color: '#48b6b6' },
] as const;
const lineColor = '#193954';

export function RevenueTrend({ months }: { months: Month[] }) {
  const [active, setActive] = useState<number | null>(null);
  const stacks = months.map((row) => {
    let positive = 0;
    let negative = 0;
    const bars = series.map((item) => {
      const value = Number(row.money[item.code]);
      const from = value < 0 ? negative : positive;
      const to = from + value;
      if (value < 0) negative = to;
      else positive = to;
      return { item, from, to };
    });
    const total = Number(row.money.total);
    return { bars, minimum: Math.min(negative, total), maximum: Math.max(positive, total) };
  });
  const minimum = Math.min(0, ...stacks.map((stack) => stack.minimum));
  const maximum = Math.max(0, ...stacks.map((stack) => stack.maximum));
  const span = maximum - minimum;
  const magnitude = span ? 10 ** Math.floor(Math.log10(span / 5)) : 1000;
  const interval = Math.max(0.01, Math.ceil(span / (5 * magnitude)) * magnitude || magnitude);
  const firstTick = Math.floor(minimum / interval);
  const lastTick = span ? Math.ceil(maximum / interval) : 5;
  const floor = firstTick * interval;
  const ceiling = lastTick * interval;
  const ticks = Array.from({ length: lastTick - firstTick + 1 }, (_, index) => {
    const amount = interval * (firstTick + index);
    return { amount, label: amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) };
  });
  const width = 1002;
  const height = 112;
  const padTop = 18;
  const padBottom = 18;
  const padRight = 12;
  const axisLeft = Math.max(46, ...ticks.map(({ label }) => label.length * 6 + 10));
  const plotRight = width - padRight;
  const yBottom = height - padBottom;
  const plotH = yBottom - padTop;
  const slotW = (plotRight - axisLeft) / months.length;
  const barW = Math.min(32, slotW * 0.42);
  const x = (index: number) => axisLeft + (index + 0.5) * slotW;
  const y = (amount: number) => yBottom - ((amount - floor) / (ceiling - floor)) * plotH;
  const path = months
    .map(({ occurred, money }, index) =>
      occurred
        ? `${index && months[index - 1].occurred ? 'L' : 'M'}${x(index)},${y(Number(money.total))}`
        : '',
    )
    .join(' ');
  const detail = (row: Month) =>
    row.occurred
      ? `${row.month}月 · ${series.map((item) => item.label + ' ' + revenueAmount(row.money[item.code])).join(' · ')} · 合计 ${revenueAmount(row.money.total)} 万元`
      : `${row.month}月 · 未发生`;
  return (
    <>
      <div className="rc-legend">
        {series.map((item) => (
          <span key={item.code}>
            <i style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
        <span>
          <i style={{ background: lineColor }} />
          三化合计
        </span>
      </div>
      <div className="rc-trend sc-chart">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label="三化计收堆叠柱与合计折线图"
        >
          {ticks.map(({ amount, label }) => (
            <g key={amount}>
              <line
                className={amount === 0 ? 'sc-zero-line' : 'sc-gridline'}
                x1={axisLeft}
                x2={plotRight}
                y1={y(amount)}
                y2={y(amount)}
              />
              <text x={axisLeft - 6} y={y(amount) + 3} textAnchor="end">
                {label}
              </text>
            </g>
          ))}
          {months.map((row, index) => (
            <g
              key={row.month}
              tabIndex={0}
              aria-label={detail(row)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
            >
              <rect
                className="sc-chart-hit"
                x={x(index) - slotW / 2}
                y={padTop - 4}
                width={slotW}
                height={height - padTop}
                fill={active === index ? '#e7edf8' : 'transparent'}
              />
              {row.occurred &&
                stacks[index].bars.map(({ item, from, to }) => (
                  <rect
                    key={item.code}
                    data-series={item.code}
                    x={x(index) - barW / 2}
                    width={barW}
                    y={Math.min(y(from), y(to))}
                    height={Math.abs(y(from) - y(to))}
                    fill={item.color}
                    pointerEvents="none"
                  />
                ))}
              <text
                x={x(index)}
                y={height - 5}
                textAnchor="middle"
                className={row.occurred ? '' : 'rc-future'}
              >
                {row.month}月
              </text>
            </g>
          ))}
          <path d={path} className="sc-rate-line rc-total-line" pointerEvents="none" />
          {months.map(
            (row, i) =>
              row.occurred && (
                <g key={row.month} pointerEvents="none">
                  <circle
                    cx={x(i)}
                    cy={y(Number(row.money.total))}
                    r="2.8"
                    className="sc-rate-point rc-total-line"
                  />
                  <text
                    x={x(i)}
                    y={Math.max(10, y(Number(row.money.total)) - 7)}
                    textAnchor="middle"
                    className="rc-total-label"
                  >
                    {revenueAmount(row.money.total)}
                  </text>
                </g>
              ),
          )}
        </svg>
        {active !== null && (
          <div className="sc-chart-tooltip" role="tooltip">
            {detail(months[active])}
          </div>
        )}
      </div>
    </>
  );
}
