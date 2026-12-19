import { nationalLabels } from './mapLabels';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App, Alert, Button, Flex, Spin } from 'antd';
import { registerMap, type ECharts, type EChartsOption } from './echarts';
import { DarkMode } from './Cockpit';
import { projectsApi } from './api';
import { useChart } from './Chart';
import { canDrill, latestBoundary, type Boundary } from './boundary';

export interface RegionValue {
  name: string;
  adcode: string | null;
  value: number;
  id: string;
}
export const canonical = (name: string) =>
  name.replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/, '');
export function RegionMap(props: {
  code: string;
  rows: RegionValue[];
  unit: string;
  onSelect?: (id: string) => void;
  label?: string;
}) {
  const { code } = props;
  const { message } = App.useApp();
  const load = useMemo(() => latestBoundary(projectsApi.mapBoundary), []);
  const [boundary, setBoundary] = useState<Boundary>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setBoundary(undefined);
    setError('');
    if (code)
      void load(
        code,
        (data) => {
          if (!active) return;
          // ECharts accepts UTF8 encoded maps as well as plain GeoJSON.
          registerMap(code, JSON.stringify(data));
          setBoundary(data);
          if (attempt > 0) void message.success('地图边界已重新加载');
        },
        (e) => {
          if (active) setError(e instanceof Error ? e.message : '地图边界读取失败');
        },
      );
    return () => {
      active = false;
    };
  }, [code, attempt, load, message]);
  if (!code) return <p>该区域暂无地图边界，详见区域列表</p>;
  if (error)
    return (
      <Alert
        type="error"
        title={error}
        action={<Button onClick={() => retry(attempt + 1)}>重试</Button>}
      />
    );
  return boundary ? <MapView {...props} boundary={boundary} /> : <Spin />;
}

function MapView({
  boundary,
  code,
  rows,
  unit,
  onSelect,
  label,
}: Parameters<typeof RegionMap>[0] & { boundary: Boundary }) {
  const dark = useContext(DarkMode);
  const api = useRef<ECharts | null>(null);
  const [hover, setHover] = useState<string>();
  const regions = useMemo(
    () =>
      boundary.features.map(({ properties: p }) => {
        const adcode = String(p.adcode);
        const name = p.name || '南海诸岛';
        const enabled = canDrill(adcode);
        const row = enabled
          ? (rows.find((r) => r.adcode === adcode) ??
            rows.find((r) => canonical(r.name) === canonical(name)))
          : undefined;
        return { adcode, name, row, enabled, raw: p.name };
      }),
    [boundary, rows],
  );
  const option = useMemo<EChartsOption>(() => {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return {
      tooltip: { trigger: 'item', renderMode: 'richText', confine: true },
      series: [
        {
          type: 'map',
          map: code,
          roam: true,
          scaleLimit: { min: 1, max: 6 },
          selectedMode: false,
          layoutCenter: ['50%', '50%'],
          layoutSize: '96%',
          label: {
            show: true,
            color: dark ? '#f4f6fa' : '#14213a',
            fontSize: 11,
            formatter: (p) => canonical(p.name),
          },
          labelLayout:
            code === '100000'
              ? nationalLabels(regions.map((r) => r.adcode))
              : { hideOverlap: true },
          data: regions.map(({ raw, name, row, enabled }) => ({
            name: raw,
            value: row?.value,
            emphasis: { disabled: !enabled },
            select: { disabled: true },
            tooltip: {
              show: enabled,
              formatter: () =>
                name +
                '  ' +
                (row
                  ? row.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' ' + unit
                  : '无数据或不在授权范围'),
            },
            itemStyle: {
              areaColor: row
                ? (dark ? '#397be4' : '#418af2') +
                  Math.round(48 + (Math.max(0, row.value) / max) * 185).toString(16)
                : dark
                  ? '#364355'
                  : '#e4e9f0',
              borderColor: dark ? '#8191aa' : '#fff',
            },
          })),
        },
      ],
    };
  }, [dark, rows, regions, code, unit]);
  const handle = (name: string, click = false) => {
    const region = regions.find((r) => r.raw === name);
    if (!region?.enabled) return;
    setHover(name);
    if (click && region.row) onSelect?.(region.row.id);
  };
  const ref = useChart(
    option,
    { mouseover: (e) => handle(e.name), click: (e) => handle(e.name, true) },
    api,
  );
  const active = regions.find((r) => r.enabled && r.raw === hover);
  function roam(zoom: number, dx = 0, dy = 0) {
    const chart = api.current;
    if (!chart) return;
    chart.dispatchAction({
      type: 'geoRoam',
      componentType: 'series',
      seriesIndex: 0,
      ...(zoom
        ? { zoom, originX: chart.getWidth() / 2, originY: chart.getHeight() / 2 }
        : { dx, dy }),
    });
  }
  return (
    <div data-testid="dashboard-map">
      <Flex gap={8} align="center" wrap>
        <Button onClick={() => roam(1.3)}>放大地图</Button>
        <Button onClick={() => roam(1 / 1.3)}>缩小地图</Button>
        <Button onClick={() => api.current?.setOption(option, true)}>重置地图</Button>
        <span data-testid="dashboard-map-readout">
          {active ? (
            <>
              <strong>{active.name}</strong>{' '}
              <span>
                {active.row
                  ? active.row.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) +
                    ' ' +
                    unit
                  : '无数据或不在授权范围'}
              </span>
            </>
          ) : (
            '悬停查看区域指标'
          )}
        </span>
      </Flex>
      <div
        ref={ref}
        role="group"
        tabIndex={0}
        aria-label={label ?? (code === '100000' ? '省分项目分布地图' : '地市项目分布地图')}
        style={{ height: 460 }}
        onKeyDown={(e) => {
          const move: Record<string, [number, number]> = {
            ArrowRight: [-25, 0],
            ArrowLeft: [25, 0],
            ArrowUp: [0, 25],
            ArrowDown: [0, -25],
          };
          if (move[e.key]) {
            e.preventDefault();
            roam(0, ...move[e.key]);
          }
        }}
      />
      <Flex wrap gap={4} role="group" aria-label="地图区域">
        {regions.map((r) =>
          r.enabled ? (
            <Button
              size="small"
              type="text"
              key={r.adcode}
              onFocus={() => handle(r.raw)}
              onMouseEnter={() => handle(r.raw)}
              onClick={() => handle(r.raw, true)}
            >
              {r.name}
            </Button>
          ) : (
            <span data-testid="silent-region" key={r.adcode}>
              {r.name}
            </span>
          ),
        )}
      </Flex>
    </div>
  );
}
