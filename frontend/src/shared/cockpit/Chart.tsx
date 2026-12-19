import { useContext, useEffect, useRef, type RefObject } from 'react';
import { init, type ECharts, type EChartsOption } from './echarts';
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
  const ref = useChart(option, events);
  return (
    <div ref={ref} role="img" aria-label={label} style={{ height, width: '100%', minWidth: 0 }} />
  );
}
export function provinceAxis(names: string[]): EChartsOption {
  return {
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText' },
    grid: { bottom: 115, left: 70, right: 38 },
    xAxis: { type: 'category', data: names, axisLabel: { rotate: 40, hideOverlap: true } },
    dataZoom: [
      { type: 'inside', startValue: 0, endValue: Math.min(9, names.length - 1) },
      { type: 'slider', bottom: 6, height: 22 },
    ],
  };
}
