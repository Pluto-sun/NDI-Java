import { formatWan } from './moneyFormat';
import { nationalLabels } from './mapLabels';
import { SelectedProvince } from './useProvinceScope';
import { provinceEnabled } from './provincePolicy';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App, Alert, Button, Spin } from 'antd';
import { registerMap, type ECharts, type EChartsOption } from './echarts';
import { projectsApi } from './api';
import { useChart } from './Chart';
import { canDrill, latestBoundary, type Boundary } from './boundary';
import { canonical } from './provinces';
import { DARK_TOOLTIP_STYLE } from './CockpitShell';

export { canonical };

export interface RegionValue {
  name: string;
  adcode: string | null;
  value: number;
  id: string;
  detail?: string;
  color?: string;
}

type FeatureItem = Boundary['features'][number] & {
  properties: {
    name: string;
    adcode: number | string;
  };
};

function ringMaxLat(ring: unknown): number {
  if (!Array.isArray(ring)) return -90;
  let maxLat = -90;
  for (const pt of ring) {
    if (Array.isArray(pt) && typeof pt[1] === 'number' && pt[1] > maxLat) {
      maxLat = pt[1];
    }
  }
  return maxLat;
}

/**
 * 过滤全国地图中纬度 < 18° 的南海散点与十段线，避免挤压中国大陆主体；
 * 南海诸岛由右下角标准小框独立呈现。
 */
function filterChinaMainland(boundary: Boundary): Boundary {
  const features: Boundary['features'] = [];
  for (const raw of boundary.features) {
    const adcode = String(raw.properties.adcode ?? '');
    const name = raw.properties.name ?? '';
    if (!name || adcode === '100000_JD' || name.includes('南海')) continue;

    const { type, coordinates } = raw.geometry;
    if (type === 'MultiPolygon' && Array.isArray(coordinates)) {
      const kept = coordinates.filter((poly) => Array.isArray(poly) && ringMaxLat(poly[0]) >= 18);
      if (!kept.length) continue;
      features.push({
        ...raw,
        geometry: { ...raw.geometry, coordinates: kept },
      });
    } else if (type === 'Polygon' && Array.isArray(coordinates)) {
      if (ringMaxLat(coordinates[0]) < 18) continue;
      features.push(raw);
    } else {
      features.push(raw);
    }
  }
  return { type: 'FeatureCollection', features };
}

function describe(row: RegionValue, unit: string) {
  if (!row.detail && unit === '万元') return formatWan(row.value) + ' 万元';
  return row.detail ?? row.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' ' + unit;
}

function MapCompassBackdrop() {
  return (
    <svg
      className="ndi-ck-map-compass"
      viewBox="0 0 800 520"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ndi-map-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#0284C7" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#040B1B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="400" cy="264" rx="340" ry="230" fill="url(#ndi-map-halo)" />
      <circle
        cx="400"
        cy="264"
        r="225"
        fill="none"
        stroke="rgba(56, 189, 248, 0.16)"
        strokeWidth="1"
        strokeDasharray="6 6"
      />
      <circle
        cx="400"
        cy="264"
        r="185"
        fill="none"
        stroke="rgba(0, 229, 255, 0.14)"
        strokeWidth="1"
      />
      <circle
        cx="400"
        cy="264"
        r="142"
        fill="none"
        stroke="rgba(56, 189, 248, 0.12)"
        strokeWidth="1"
        strokeDasharray="2 8"
      />
      <line x1="145" y1="264" x2="655" y2="264" stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
      <line x1="400" y1="24" x2="400" y2="504" stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
      <g fill="rgba(186,230,253,0.48)" fontSize="11.5" fontWeight="600" textAnchor="middle">
        <text x="400" y="34">
          N
        </text>
        <text x="400" y="502">
          S
        </text>
        <text x="155" y="268">
          W
        </text>
        <text x="645" y="268">
          E
        </text>
      </g>
    </svg>
  );
}

function NanhaiInsetBox() {
  return (
    <div className="ndi-ck-nanhai-inset" aria-hidden="true">
      <svg width="68" height="78" viewBox="0 0 68 78" fill="none">
        <ellipse
          cx="18"
          cy="14"
          rx="6"
          ry="4.5"
          fill="#123A70"
          stroke="#38BDF8"
          strokeWidth="0.9"
        />
        <path d="M52 4 L57 12 L52 17 L48 11 Z" fill="#123A70" stroke="#38BDF8" strokeWidth="0.8" />
        <g fill="#00E5FF" opacity="0.85">
          <circle cx="28" cy="24" r="1.2" />
          <circle cx="32" cy="26" r="1" />
          <circle cx="42" cy="30" r="1.2" />
          <circle cx="34" cy="40" r="1.3" />
          <circle cx="28" cy="52" r="1.2" />
          <circle cx="38" cy="56" r="1.1" />
          <circle cx="32" cy="64" r="1.2" />
        </g>
        <path
          d="M12 22 L10 34 L12 48 L18 62 L28 71 L42 68 L52 56 L58 40 L58 24"
          stroke="#38BDF8"
          strokeWidth="1.1"
          strokeDasharray="4 3"
          opacity="0.72"
        />
      </svg>
      <span className="ndi-ck-nanhai-label">南海诸岛</span>
    </div>
  );
}

export function RegionMap(props: {
  code: string;
  rows: RegionValue[];
  unit: string;
  onSelect?: (id: string) => void;
  onSelectName?: (name: string) => void;
  label?: string;
  height?: number | string;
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
    if (code) {
      void load(
        code,
        (data) => {
          if (!active) return;
          const processed = code === '100000' ? filterChinaMainland(data) : data;
          const mapKey = code === '100000' ? '100000_mainland' : code;
          registerMap(mapKey, JSON.stringify(processed));
          setBoundary(processed);
          if (attempt > 0) void message.success('地图边界已重新加载');
        },
        (e) => {
          if (active) setError(e instanceof Error ? e.message : '地图边界读取失败');
        },
      );
    }
    return () => {
      active = false;
    };
  }, [code, attempt, load, message]);

  if (!code) return <p style={{ color: '#CBD5E1', padding: 12 }}>该区域暂无地图边界</p>;
  if (error) {
    return (
      <Alert
        type="error"
        title={error}
        action={
          <Button size="small" onClick={() => retry(attempt + 1)}>
            重试
          </Button>
        }
      />
    );
  }
  return boundary ? (
    <MapView {...props} boundary={boundary} />
  ) : (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <Spin />
    </div>
  );
}

function MapView({
  boundary,
  code,
  rows,
  unit,
  onSelect,
  onSelectName,
  label,
  height,
}: Parameters<typeof RegionMap>[0] & { boundary: Boundary }) {
  const api = useRef<ECharts | null>(null);
  const [hover, setHover] = useState<string>();
  const isNational = code === '100000';
  const selectedProvince = useContext(SelectedProvince);
  const mapKey = isNational ? '100000_mainland' : code;

  // 归一化省份匹配：优先按 adcode 精确匹配，其次按去除省/市/自治区/特别行政区后缀后的标准名匹配
  const regions = useMemo(() => {
    const byAdcode = new Map<string, RegionValue>();
    const byCanonical = new Map<string, RegionValue>();
    for (const r of rows) {
      const codeKey = String(r.adcode ?? '').trim();
      if (codeKey) byAdcode.set(codeKey, r);
      const nameKey = canonical(r.name.trim());
      if (nameKey) byCanonical.set(nameKey, r);
    }
    return (boundary.features as FeatureItem[]).map((feature) => {
      const p = feature.properties;
      const adcode = String(p.adcode ?? '').trim();
      const name = (p.name || '').trim();
      const enabled = canDrill(adcode) && (!isNational || provinceEnabled(selectedProvince, name));
      const row = enabled ? (byAdcode.get(adcode) ?? byCanonical.get(canonical(name))) : undefined;
      return { adcode, name, row, enabled, raw: p.name };
    });
  }, [boundary, rows, isNational, selectedProvince]);

  const option = useMemo<EChartsOption>(() => {
    const positiveValues = regions
      .map((r) => (r.enabled && r.row && Number.isFinite(r.row.value) ? r.row.value : 0))
      .filter((v) => v > 0);
    const max = positiveValues.length > 0 ? Math.max(...positiveValues) : 1;
    const layoutSize = isNational ? '116%' : '92%';
    const mainCenter: [string, string] = isNational ? ['50%', '52%'] : ['50%', '50%'];
    const shadowCenter: [string, string] = isNational ? ['50%', '53.8%'] : ['50%', '51.8%'];

    return {
      tooltip: {
        trigger: 'item',
        confine: true,
        ...DARK_TOOLTIP_STYLE,
      },
      visualMap: {
        type: 'continuous',
        seriesIndex: 0,
        min: 0,
        max,
        left: 12,
        bottom: 10,
        itemWidth: 10,
        itemHeight: 86,
        calculable: false,
        text: ['高', '低'],
        textStyle: { color: '#CBD5E1', fontSize: 11 },
        inRange: {
          color: ['#123A70', '#1D6FD8', '#00B8FF', '#F59E0B'],
        },
      },
      geo: [
        // 底层伪 3D 立体阴影层（固定视口禁止缩放/拖拽）
        {
          map: mapKey,
          roam: false,
          silent: true,
          zlevel: 0,
          layoutCenter: shadowCenter,
          layoutSize,
          itemStyle: {
            areaColor: '#061A3E',
            borderColor: 'rgba(0, 229, 255, 0.25)',
            borderWidth: 1,
            shadowColor: 'rgba(0, 229, 255, 0.34)',
            shadowBlur: 18,
            shadowOffsetY: 9,
          },
        },
        // 顶层发光主图层（固定视口禁止缩放/拖拽）
        {
          map: mapKey,
          roam: false,
          zlevel: 1,
          layoutCenter: mainCenter,
          layoutSize,
          itemStyle: {
            areaColor: '#0B1F3F',
            borderColor: '#38BDF8',
            borderWidth: 1.05,
            shadowColor: 'rgba(0, 229, 255, 0.24)',
            shadowBlur: 6,
          },
          emphasis: {
            label: { show: true, color: '#FFFFFF', fontWeight: 700, fontSize: 12 },
            itemStyle: {
              areaColor: '#38BDF8',
              borderColor: '#FFFFFF',
              borderWidth: 1.8,
              shadowColor: 'rgba(0, 229, 255, 0.72)',
              shadowBlur: 14,
            },
          },
        },
      ],
      series: [
        {
          type: 'map',
          geoIndex: 1,
          roam: false,
          selectedMode: false,
          label: {
            show: true,
            color: '#F1F7FF',
            fontSize: 11.5,
            textShadowColor: 'rgba(4, 11, 27, 0.85)',
            textShadowBlur: 4,
            formatter: (p) => canonical(p.name),
          },
          labelLayout: isNational
            ? nationalLabels(regions.map((r) => r.adcode))
            : { hideOverlap: true },
          data: regions.map(({ raw, name, row, enabled }) => {
            const val = row && Number.isFinite(row.value) ? row.value : 0;
            const hasPositive = enabled && row && val > 0;
            const isNegative = enabled && row && val < 0;
            return {
              name: raw,
              value: val,
              emphasis: { disabled: !enabled },
              select: { disabled: true },
              tooltip: {
                show: enabled,
                formatter: () =>
                  `<div style="font-weight:600;color:#00E5FF;margin-bottom:2px">${name}</div><div>${
                    row ? describe(row, unit) : '无数据或不在授权范围'
                  }</div>`,
              },
              // 有正向数据的省交由动态 visualMap 渐变着色；无数据/0 值省用 #0B1F3F 沉底；负值用警示红
              itemStyle: hasPositive
                ? {
                    borderColor: 'rgba(186, 230, 253, 0.68)',
                    borderWidth: 1.1,
                  }
                : {
                    areaColor: isNegative ? '#E60012' : enabled ? '#0B1F3F' : '#071733',
                    borderColor: isNegative
                      ? 'rgba(255, 120, 130, 0.75)'
                      : 'rgba(56, 189, 248, 0.32)',
                    borderWidth: 0.9,
                  },
            };
          }),
        },
      ],
    };
  }, [mapKey, isNational, regions, unit]);

  const handle = (name: string, click = false) => {
    const region = regions.find((r) => r.raw === name);
    if (!region?.enabled) return;
    setHover(name);
    if (click) {
      onSelectName?.(region.name);
      if (region.row) onSelect?.(region.row.id);
    }
  };

  const ref = useChart(
    option,
    { mouseover: (e) => handle(e.name), click: (e) => handle(e.name, true) },
    api,
  );

  const active = regions.find((r) => r.enabled && r.raw === hover);

  return (
    <div
      className="ndi-ck-map-stage"
      data-testid="dashboard-map"
      data-boundaries={regions.length}
      style={height ? { height } : undefined}
    >
      <MapCompassBackdrop />

      <div className="ndi-ck-map-readout" aria-live="polite" data-testid="dashboard-map-readout">
        {active ? (
          <>
            <strong>{active.name}</strong>
            <span className="ndi-ck-num">
              {active.row ? describe(active.row, unit) : '无数据或不在授权范围'}
            </span>
          </>
        ) : (
          '悬停查看区域指标'
        )}
      </div>

      <div
        ref={ref}
        className="ndi-ck-map-canvas"
        role="group"
        aria-label={label ?? (isNational ? '省分商机分布地图' : '地市商机分布地图')}
      />

      {isNational && <NanhaiInsetBox />}
    </div>
  );
}
