import { useState, useContext, useEffect, useRef, type RefObject } from 'react';
import { init, type ECharts, type EChartsOption } from './echarts';
import { DarkMode } from './Cockpit';
import { COCKPIT_PALETTE, DARK_AXIS_COMMON, DARK_TOOLTIP_STYLE } from './CockpitShell';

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
    const handleResize = () => chart.resize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(node);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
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
    chart.getDom().querySelector('svg')?.setAttribute('aria-hidden', 'true');
  }, [option, dark, api]);
  useEffect(() => {
    const chart = instance.current;
    if (!chart || !events) return;
    const listeners = Object.entries(events).map(([key, handler]) => {
      // Hit the category's plot band, including a zero-height bar. Keep one
      // listener so populated bars and empty bands cannot navigate twice.
      if (key === 'plotclick') {
        const listener = (e: { offsetX: number; offsetY: number }) => {
          const pixel = [e.offsetX, e.offsetY];
          if (!chart.containPixel({ gridIndex: 0 }, pixel)) return;
          const index = chart.convertFromPixel({ xAxisIndex: 0 }, e.offsetX);
          const axes = chart.getOption().xAxis as { data?: string[] }[] | undefined;
          const name = typeof index === 'number' ? axes?.[0]?.data?.[Math.round(index)] : undefined;
          if (typeof name === 'string') handler({ name });
        };
        chart.getZr().on('click', listener);
        return () => chart.getZr().off('click', listener);
      }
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
  height = '100%',
  events,
}: {
  option: EChartsOption;
  label: string;
  height?: number | string;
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
      style={{
        height,
        width: '100%',
        minWidth: 0,
        minHeight: height === '100%' ? 0 : undefined,
        flex: height === '100%' ? '1 1 auto' : undefined,
      }}
    />
  );
}

/** 全量 31 省无滚动坐标轴（移除 dataZoom，45° 倾斜省名一次性完整展示） */
export function provinceAxis(names: string[]): EChartsOption {
  return {
    tooltip: { trigger: 'axis', confine: true, ...DARK_TOOLTIP_STYLE },
    grid: { top: 34, bottom: 42, left: 52, right: 16 },
    xAxis: {
      type: 'category',
      data: names,
      ...DARK_AXIS_COMMON,
      axisLabel: {
        color: COCKPIT_PALETTE.textSecondary,
        fontSize: 11.5,
        rotate: 45,
        interval: 0,
      },
    },
  };
}

// 视觉隐藏读数按钮，保留键盘与无障碍读数语义，避免 31 省裸按钮撑爆大屏高度。
export function CategoryChart({
  onSelect,
  label,
  option,
  items,
  height = '100%',
}: {
  onSelect?: (name: string) => void;
  label: string;
  option: EChartsOption;
  items: { name: string; detail: string }[];
  height?: number | string;
}) {
  const [active, setActive] = useState<string>();
  const detail = items.find((i) => i.name === active)?.detail;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%' }}>
      <Chart
        label={label}
        option={option}
        height={height}
        events={onSelect ? { plotclick: (e) => onSelect(e.name) } : undefined}
      />
      <div className="ndi-ck-sr-only" aria-label="图表读数">
        {items.map(({ name }) => (
          <button
            type="button"
            key={name}
            data-testid="chart-category"
            onFocus={() => setActive(name)}
            onClick={() => {
              setActive(name);
              onSelect?.(name);
            }}
          >
            {name}
          </button>
        ))}
        <div aria-live="polite">{detail ? `${active} · ${detail}` : ''}</div>
      </div>
    </div>
  );
}
