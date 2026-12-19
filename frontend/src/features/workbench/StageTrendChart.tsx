import { Button, Flex, Empty } from 'antd';
import { Chart } from '../../shared/cockpit/Chart';
import { Details } from '../../shared/cockpit/Cockpit';
import { useState } from 'react';
import type { StageTrendPoint } from '../../shared/types';
import { amount } from '../../shared/ui/format';

export type StageTrendMetric =
  'projectCount' | 'totalExpectedAmount' | 'network' | 'gewu' | 'bigData' | 'wangwu';

function value(point: StageTrendPoint, metric: StageTrendMetric) {
  if (metric === 'projectCount') return point.projectCount;
  if (metric === 'totalExpectedAmount') return point.totalExpectedAmount;
  return point.categoryTotals[metric];
}

/** 图形用于观察走势，表格始终提供完整的月份、阶段与数值。 */
export function StageTrendChart({
  points,
  stages,
  stageName,
  metric,
  metricLabel,
  interactive = false,
  monthSources = {},
  caption = '各月月末项目阶段指标明细',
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
  if (!points.length || !stages.length) return <Empty description="暂无趋势数据" />;
  const months = [...new Set(points.map((point) => point.month))];
  const indexed = new Map(points.map((point) => [`${point.month}/${point.stageCode}`, point]));
  const metricAt = (month: string, stage: string) => {
    const point = indexed.get(`${month}/${stage}`);
    return point ? value(point, metric) : 0;
  };
  const missing = (month: string) => monthSources[month]?.startsWith('缺快照');
  const visible = stages.filter((stage) => !interactive || !hidden.includes(stage));

  const colors = ['#3985df', '#22a58a', '#e09834', '#9f77dd', '#e35b6b'];
  return (
    <>
      <Flex wrap gap={8} data-testid="stage-trend-legend">
        {stages.map((stage, i) =>
          interactive ? (
            <Button
              key={stage}
              aria-pressed={visible.includes(stage)}
              style={{
                borderColor: visible.includes(stage) ? colors[i] : undefined,
                opacity: visible.includes(stage) ? 1 : 0.6,
              }}
              onClick={() =>
                setHidden(
                  hidden.includes(stage) ? hidden.filter((s) => s !== stage) : [...hidden, stage],
                )
              }
            >
              {stageName(stage)}
            </Button>
          ) : (
            <span key={stage} style={{ color: colors[i] }}>
              {stageName(stage)}
            </span>
          ),
        )}
      </Flex>
      <Chart
        label={metricLabel + '趋势'}
        option={{
          tooltip: { trigger: 'axis', confine: true },
          xAxis: { type: 'category', data: months },
          yAxis: {
            type: 'value',
            name: metricLabel,
            minInterval: metric === 'projectCount' ? 1 : undefined,
          },
          series: visible.map((stage) => ({
            name: stageName(stage),
            type: 'line',
            itemStyle: { color: colors[stages.indexOf(stage)] },
            data: months.map((m) => (missing(m) ? null : metricAt(m, stage))),
          })),
        }}
      />
      <Details
        aria-label={caption + '：' + metricLabel}
        rowKey="month"
        dataSource={months.map((month) => ({ month }))}
        columns={[
          {
            title: '月份',
            rowScope: 'row',
            width: 200,
            render: (_, r) => r.month + ' ' + (monthSources[r.month] ?? ''),
          },
          ...stages.map((stage) => ({
            title: stageName(stage),
            key: stage,
            render: (_: unknown, { month }: { month: string }) =>
              missing(month)
                ? '—'
                : metric === 'projectCount'
                  ? metricAt(month, stage) + ' 个'
                  : amount(metricAt(month, stage)) + ' 万元',
          })),
        ]}
      />
    </>
  );
}
