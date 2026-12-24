import { STAGE_CHART_COLORS } from '../../shared/projects/stageMeta';
import { formatWan } from '../../shared/cockpit/moneyFormat';
import { Empty } from 'antd';
import { Chart } from '../../shared/cockpit/Chart';
import { useState } from 'react';
import type { StageTrendPoint } from '../../shared/types';
import { DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE } from '../../shared/cockpit/CockpitShell';

export type StageTrendMetric =
  'projectCount' | 'totalExpectedAmount' | 'network' | 'gewu' | 'bigData' | 'wangwu';

function value(point: StageTrendPoint, metric: StageTrendMetric) {
  if (metric === 'projectCount') return point.projectCount;
  if (metric === 'totalExpectedAmount') return point.totalExpectedAmount;
  return point.categoryTotals[metric];
}

export function StageTrendChart({
  points,
  stages,
  stageName,
  metric,
  metricLabel,
  interactive = false,
  monthSources = {},
}: {
  points: StageTrendPoint[];
  stages: string[];
  stageName: (code: string) => string;
  metric: StageTrendMetric;
  metricLabel: string;
  caption?: string;
  interactive?: boolean;
  monthSources?: Record<string, string>;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  if (!points.length || !stages.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无趋势数据" />;
  }
  const months = [...new Set(points.map((point) => point.month))];
  const indexed = new Map(points.map((point) => [`${point.month}/${point.stageCode}`, point]));
  const metricAt = (month: string, stage: string) => {
    const point = indexed.get(`${month}/${stage}`);
    return point ? value(point, metric) : 0;
  };
  const missing = (month: string) => monthSources[month]?.startsWith('缺快照');
  const visible = stages.filter((stage) => !interactive || !hidden.includes(stage));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: 4 }}>
      <div
        data-testid="stage-trend-legend"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}
      >
        {stages.map((stage) => {
          const color = STAGE_CHART_COLORS[stage];
          const active = visible.includes(stage);
          return interactive ? (
            <button
              type="button"
              key={stage}
              aria-pressed={active}
              onClick={() =>
                setHidden(
                  hidden.includes(stage) ? hidden.filter((s) => s !== stage) : [...hidden, stage],
                )
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 24,
                padding: '0 9px',
                borderRadius: 3,
                border: `1px solid ${active ? color : 'rgba(100,130,168,0.35)'}`,
                background: active ? 'rgba(0, 229, 255, 0.12)' : 'transparent',
                color: active ? '#F1F7FF' : '#94A3B8',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: color,
                  opacity: active ? 1 : 0.35,
                }}
              />
              {stageName(stage)}
            </button>
          ) : (
            <span key={stage} style={{ color, fontSize: 11 }}>
              {stageName(stage)}
            </span>
          );
        })}
      </div>

      <Chart
        label={metricLabel + '趋势'}
        height="100%"
        option={{
          tooltip: {
            trigger: 'axis',
            confine: true,
            ...DARK_TOOLTIP_STYLE,
            valueFormatter: (v) =>
              typeof v !== 'number'
                ? '—'
                : metric === 'projectCount'
                  ? v + ' 个'
                  : formatWan(v) + ' 万元',
          },
          grid: { top: 24, left: 48, right: 16, bottom: 24 },
          xAxis: {
            type: 'category',
            boundaryGap: false,
            data: months.map((m) => (m.length >= 7 ? `${Number(m.slice(5, 7))}月` : m)),
            ...DARK_AXIS_COMMON,
          },
          yAxis: {
            type: 'value',
            name: metricLabel,
            nameTextStyle: { color: '#6482A8', fontSize: 10, padding: [0, 0, 0, 12] },
            minInterval: metric === 'projectCount' ? 1 : undefined,
            ...DARK_AXIS_COMMON,
          },
          series: visible.map((stage) => {
            const color = STAGE_CHART_COLORS[stage];
            return {
              name: stageName(stage),
              type: 'line',
              smooth: true,
              symbol: 'circle',
              symbolSize: 6,
              lineStyle: { width: 2.2, color, shadowBlur: 10, shadowColor: color },
              itemStyle: { color, borderColor: '#050D1F', borderWidth: 1.5 },
              areaStyle: {
                color: {
                  type: 'linear',
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: `${color}40` },
                    { offset: 1, color: `${color}02` },
                  ],
                },
              },
              data: months.map((m) => (missing(m) ? null : metricAt(m, stage))),
            };
          }),
        }}
      />
    </div>
  );
}
