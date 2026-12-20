import { useState, useContext, useEffect, useRef, type RefObject } from 'react';
import { init, type ECharts, type EChartsOption } from './echarts';
import { Button, Flex } from 'antd';
import { DarkMode } from './Cockpit';

type Events = Record<string, (event: { name: string }) => void>;
export function useChart(option: EChartsOption, events?: Events, api?: RefObject<ECharts | null>) {
  const dark = useContext(DarkMode);
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<ECharts | null>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const chart = init(node, dark ? 'dark' : undefined, { renderer: 'svg' });
    instance.current = chart;
    if (api) api.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(node);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
      if (api) api.current = null;
    };
  }, [dark, api]);
  useEffect(() => {
    const chart = instance.current;
    if (!chart) return;
    chart.setOption({ ...option, animation: false, backgroundColor: 'transparent' }, true);
    // The named host exposes the chart; the renderer SVG is decorative.
    chart.getDom().querySelector('svg')?.setAttribute('aria-hidden', 'true');
  }, [option, dark, api]);
  useEffect(() => {
    const chart = instance.current;
    if (!chart || !events) return;
    const listeners = Object.entries(events).map(([key, handler]) => {
      const listener = (e: unknown) => {
        if (e && typeof e === 'object' && 'name' in e && typeof e.name === 'string')
          handler({ name: e.name });
      };
      chart.on(key, listener);
      return () => chart.off(key, listener);
    });
    return () => {
      if (!chart.isDisposed()) listeners.forEach((remove) => remove());
    };
  }, [events, dark, api]);
  return host;
}
export function Chart({
  option,
  label,
  height = 300,
  events,
}: {
  option: EChartsOption;
  label: string;
  height?: number;
  events?: Events;
}) {
  const dark = useContext(DarkMode);
  const ref = useChart(option, events);
  return (
    <div
      data-chart-theme={dark ? 'dark' : 'light'}
      ref={ref}
      role="img"
      aria-label={label}
      style={{ height, width: '100%', minWidth: 0 }}
    />
  );
}
export function provinceAxis(names: string[]): EChartsOption {
  return {
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText' },
    grid: { bottom: 135, left: 70, right: 38 },
    xAxis: { type: 'category', data: names, axisLabel: { rotate: 45, hideOverlap: true } },
    dataZoom: [
      { type: 'inside', startValue: 0, endValue: Math.min(9, names.length - 1) },
      { type: 'slider', bottom: 6, height: 22 },
    ],
  };
}

// Provide the same readings to keyboard users, including categories outside the zoom window.
export function CategoryChart({
  label,
  option,
  items,
}: {
  label: string;
  option: EChartsOption;
  items: { name: string; detail: string }[];
}) {
  const [active, setActive] = useState<string>();
  const detail = items.find((i) => i.name === active)?.detail;
  return (
    <>
      <Chart label={label} option={option} height={400} />
      <Flex wrap gap={4} aria-label="图表读数">
        {items.map(({ name }) => (
          <Button
            size="small"
            type="text"
            key={name}
            data-testid="chart-category"
            onMouseEnter={() => setActive(name)}
            onFocus={() => setActive(name)}
            onClick={() => setActive(name)}
          >
            {name}
          </Button>
        ))}
      </Flex>
      <div style={{ minHeight: 24 }} aria-live="polite">
        {detail ? (
          <span role="tooltip">
            {active} · {detail}
          </span>
        ) : (
          '悬停或聚焦查看明细'
        )}
      </div>
    </>
  );
}
