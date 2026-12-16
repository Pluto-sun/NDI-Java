import { useEffect, useMemo, useRef, useState } from 'react';
import { projectsApi } from '../projects/api';
import { Feedback } from '../../shared/ui/Feedback';
import { amount } from '../../shared/ui/format';
import { chinaMapBoundaries, mapShapes, NON_INTERACTIVE_ADCODES } from './mapGeometry';
import type { Dashboard } from './dashboardApi';
import { DashboardShare } from './DashboardShare';
import { mapLabels } from './mapLabels';

const canonical = (name: string) =>
  name.replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/, '');
export function DashboardRegionPanel({
  data,
  metric,
  stageLabel,
}: {
  data: Dashboard;
  metric: 'amount' | 'count';
  stageLabel: string;
}) {
  const [provinceId] = useState<string | null>(null);
  const province = data.provinces.find((region) => region.id === provinceId);
  const boundaryCode = province ? province.adcode : '100000';
  const distributionLabel = province ? '地市分布' : '省分分布';
  // 暂停地域钻取，保留组件状态和省级数据能力便于以后恢复。
  const openProvince = (id: string | null) => {
    setActiveCode(data.provinces.find((item) => item.id === id)?.adcode ?? null);
  };
  const [geoJson, setGeoJson] = useState<unknown>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const dragged = useRef(false);
  useEffect(() => {
    let active = true;
    setError('');
    setGeoJson(null);
    if (!boundaryCode) return;
    projectsApi
      .mapBoundary(boundaryCode)
      .then(async (boundary) => {
        const parsed: unknown = JSON.parse(await boundary.text());
        if (active) setGeoJson(parsed);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '地图边界读取失败');
      });
    return () => {
      active = false;
    };
  }, [retry, boundaryCode]);
  const { shapes, islands } = useMemo(() => {
    if (!province) {
      const split = chinaMapBoundaries(geoJson);
      return { shapes: split.main, islands: split.islands };
    }
    return { shapes: mapShapes(geoJson, false), islands: [] };
  }, [geoJson, province]);
  const labels = useMemo(() => mapLabels(shapes), [shapes]);
  const value = (region: Dashboard['provinces'][number]) =>
    metric === 'amount' ? region.summary.totalAmount : region.summary.projectCount;
  const rows = (
    province?.cities ??
    data.provinces.filter(
      (item) =>
        !['710000', '810000', '820000'].includes(item.adcode ?? '') &&
        !['台湾', '香港', '澳门'].includes(canonical(item.name)),
    )
  )
    .slice()
    .sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  const total = rows.reduce((sum, row) => sum + value(row), 0);
  const maximum = Math.max(1, ...rows.map(value));
  const byName = new Map(rows.map((row) => [canonical(row.name), row]));
  const byCode = new Map(rows.map((row) => [row.adcode, row]));
  const rowFor = (shape: (typeof shapes)[number]) =>
    byCode.get(shape.adcode) ?? byName.get(canonical(shape.name));
  const activeShape = shapes.find((shape) => shape.adcode === activeCode);
  const activeRow = activeShape ? rowFor(activeShape) : undefined;
  const activeValue = activeRow
    ? `${amount(value(activeRow))} ${metric === 'amount' ? '万元' : '个'}`
    : '无数据或不在授权范围';
  return (
    <div className="dashboard-region-grid">
      <section className="panel dashboard-map" aria-label={`驾驶舱项目区域分布${stageLabel}`}>
        <div className="dashboard-map-heading">
          <h2>项目区域分布{province ? `（${province.name}）` : stageLabel}</h2>
          <span>{metric === 'amount' ? '项目金额（万元）' : '项目数（个）'}</span>
        </div>
        <div className="action-row" aria-label="驾驶舱地图操作">
          {province && (
            <button type="button" className="secondary-button" onClick={() => openProvince(null)}>
              返回全国
            </button>
          )}
          <button
            type="button"
            className="text-button"
            disabled={zoom >= 3}
            onClick={() => setZoom((value) => Math.min(3, value + 0.25))}
          >
            放大地图
          </button>
          <button
            type="button"
            className="text-button"
            disabled={zoom <= 1}
            onClick={() => setZoom((value) => Math.max(1, value - 0.25))}
          >
            缩小地图
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setActiveCode(null);
            }}
          >
            重置地图
          </button>
          <small className="subtle">{Math.round(zoom * 100)}% · 放大后可拖动或使用方向键移动</small>
        </div>
        {error && (
          <Feedback>
            图形暂不可用：{error}。右侧分布列表仍可使用。
            <button className="text-button" onClick={() => setRetry((current) => current + 1)}>
              重试地图
            </button>
          </Feedback>
        )}
        <div className="dashboard-map-canvas">
          <div className="dashboard-map-readout" role="status">
            {activeShape ? (
              <>
                <strong>{activeShape.name}</strong>
                <span>{activeValue}</span>
              </>
            ) : (
              <span>{province ? '选择地市查看数据' : '选择省份查看省级数据'}</span>
            )}
          </div>
          <div
            className="dashboard-map-scroll"
            tabIndex={0}
            role="region"
            aria-label="省分地图，可横向滚动"
          >
            <svg
              style={{
                touchAction: zoom > 1 ? 'none' : 'pan-y',
                cursor: zoom > 1 ? 'grab' : 'default',
              }}
              viewBox={`${340 - 340 / zoom + pan.x} ${220 - 220 / zoom + pan.y} ${680 / zoom} ${440 / zoom}`}
              role="group"
              aria-label={province ? '地市项目分布地图' : '省分项目分布地图'}
              tabIndex={0}
              onKeyDown={(event) => {
                const step = 25 / zoom;
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                  event.preventDefault();
                  setPan((value) => ({
                    x:
                      value.x +
                      (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0),
                    y:
                      value.y +
                      (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0),
                  }));
                }
              }}
              onPointerDown={(event) => {
                dragged.current = false;
                if (zoom <= 1 || event.button !== 0) return;
                drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
              }}
              onPointerMove={(event) => {
                if (!drag.current) return;
                if (!dragged.current) {
                  if (
                    Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) < 5
                  )
                    return;
                  dragged.current = true;
                  event.currentTarget.setPointerCapture(event.pointerId);
                }
                const scale = 680 / event.currentTarget.getBoundingClientRect().width / zoom;
                setPan({
                  x: drag.current.panX - (event.clientX - drag.current.x) * scale,
                  y: drag.current.panY - (event.clientY - drag.current.y) * scale,
                });
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              {shapes.map((shape) => {
                const isStatic = !province && NON_INTERACTIVE_ADCODES.has(shape.adcode);
                const row = isStatic ? undefined : rowFor(shape);
                const ratio = row ? value(row) / maximum : 0;
                return (
                  <g
                    key={shape.adcode}
                    className={`dashboard-map-province ${isStatic ? 'is-static' : ''} ${!isStatic && activeCode === shape.adcode ? 'is-active' : ''}`}
                    onPointerEnter={
                      isStatic
                        ? undefined
                        : () => {
                            if (!drag.current) setActiveCode(shape.adcode);
                          }
                    }
                    role={!isStatic && !province && row ? 'button' : undefined}
                    tabIndex={!isStatic && !province && row ? 0 : undefined}
                    aria-label={!isStatic && !province && row ? `${row.name}省级数据` : undefined}
                    aria-hidden={isStatic ? true : undefined}
                    onClick={
                      isStatic
                        ? undefined
                        : () => {
                            if (dragged.current) return;
                            if (!province && row) setActiveCode(shape.adcode);
                            else setActiveCode(shape.adcode);
                          }
                    }
                    onKeyDown={
                      isStatic
                        ? undefined
                        : (event) => {
                            if (!province && row && (event.key === 'Enter' || event.key === ' ')) {
                              event.preventDefault();
                              openProvince(row.id);
                            }
                          }
                    }
                  >
                    <path
                      d={shape.path}
                      fill={
                        isStatic
                          ? '#ebe7e9'
                          : ratio > 0.67
                            ? 'var(--red)'
                            : ratio > 0.33
                              ? '#df6b76'
                              : ratio > 0
                                ? '#efb6bd'
                                : '#ebe7e9'
                      }
                      stroke="white"
                      strokeWidth="1"
                      vectorEffect="non-scaling-stroke"
                    >
                      {!isStatic && (
                        <title>
                          {shape.name}：
                          {row
                            ? `${amount(value(row))} ${metric === 'amount' ? '万元' : '个'}`
                            : '无数据或不在授权范围'}
                        </title>
                      )}
                    </path>
                  </g>
                );
              })}
              <g className="dashboard-map-labels" aria-hidden="true">
                {labels.map((label) => {
                  const isStatic = !province && NON_INTERACTIVE_ADCODES.has(label.adcode);
                  const shape = shapes.find((item) => item.adcode === label.adcode);
                  const row = !isStatic && !province && shape ? rowFor(shape) : undefined;
                  return (
                    <g key={label.adcode}>
                      {label.origin && (
                        <line
                          x1={label.origin[0]}
                          y1={label.origin[1]}
                          x2={label.x}
                          y2={label.y}
                          className="dashboard-map-callout"
                        />
                      )}
                      <text
                        onClick={
                          row
                            ? () => {
                                if (!dragged.current) openProvince(row.id);
                              }
                            : undefined
                        }
                        style={row ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}
                        x={label.x}
                        y={label.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className={`dashboard-map-label ${!isStatic && activeCode === label.adcode ? 'is-active' : ''}`}
                      >
                        {label.name}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          {!province && islands.length > 0 && (
            <div className="dashboard-map-islands" aria-hidden="true">
              <svg viewBox="0 0 680 440">
                {islands.map((shape) => (
                  <path key={shape.adcode} d={shape.path} fillRule="evenodd" />
                ))}
              </svg>
              <span>南海诸岛</span>
            </div>
          )}
        </div>
        <div className="dashboard-map-scale" aria-label="地图颜色图例">
          <span>
            <i className="map-no-data" />
            无数据或无权限
          </span>
          <span>
            低 <i className="map-scale-light" />
            <i className="map-scale-medium" />
            <i className="map-scale-dark" /> 高
          </span>
        </div>
        <p className="subtle">
          {metric === 'amount' ? '项目金额（万元）' : '项目数（个）'} · 颜色越深数值越高。
        </p>
      </section>
      <section className="panel dashboard-ranking" aria-label={`${distributionLabel}${stageLabel}`}>
        <h2>
          {distributionLabel}
          {stageLabel}
        </h2>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label={`${distributionLabel}表格`}
        >
          <table>
            <colgroup>
              {[25, 16, 25, 34].map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th>{province ? '地市' : '省份'}</th>
                <th>项目数（个）</th>
                <th>项目金额（万元）</th>
                <th>{metric === 'amount' ? '金额' : '数量'}占比</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    {province ? (
                      row.name
                    ) : (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setActiveCode(row.adcode ?? null)}
                      >
                        {row.name}
                      </button>
                    )}
                  </th>
                  <td>{row.summary.projectCount}</td>
                  <td>{amount(row.summary.totalAmount)}</td>
                  <td>
                    <DashboardShare value={value(row)} total={total} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="empty-state">此筛选条件下暂无项目</p>}
      </section>
    </div>
  );
}
