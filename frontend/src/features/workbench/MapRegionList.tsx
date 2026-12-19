import { Button, Checkbox } from 'antd';
import { Link } from 'react-router-dom';
import type { ProjectMapView } from '../../shared/types';
import { amount } from '../../shared/ui/format';
import { metricText, type MapMetric, type MapRegion } from './mapMetrics';

export function MapRegionList({
  map,
  authorized,
  visible,
  selected,
  metric,
  onSelectionChange,
  onOpen,
  readOnly = false,
}: {
  map: ProjectMapView;
  authorized: MapRegion[];
  visible: MapRegion[];
  selected: Set<string>;
  metric: MapMetric;
  onSelectionChange: (ids: string[]) => void;
  onOpen: (region: MapRegion) => void;
  readOnly?: boolean;
}) {
  function toggle(id: string) {
    onSelectionChange(
      selected.has(id)
        ? [...selected].filter((selectedId) => selectedId !== id)
        : [...selected, id],
    );
  }

  return (
    <div data-testid="map-regions">
      <h3>{map.level === 'NATIONAL' ? '省分' : '地市'}统计</h3>
      <details>
        <summary>
          筛选区域（{selected.size}/{authorized.length}）
        </summary>
        <div>
          <Button onClick={() => onSelectionChange(authorized.map((item) => item.id))}>全选</Button>
          <Button onClick={() => onSelectionChange([])}>清空</Button>
        </div>
        <div>
          {authorized.map((region) => (
            <Checkbox
              key={region.id}
              checked={selected.has(region.id)}
              onChange={() => toggle(region.id)}
            >
              {region.name}
            </Checkbox>
          ))}
        </div>
      </details>
      {visible.length === 0 ? (
        <p>请选择至少一个区域。</p>
      ) : (
        <ol>
          {visible.map((region) => (
            <li key={region.id}>
              {readOnly ? (
                <div>
                  <span>{region.name}</span>
                  <strong>{metricText(region, metric)}</strong>
                </div>
              ) : map.level === 'NATIONAL' ? (
                <Button onClick={() => onOpen(region)}>
                  <span>{region.name}</span>
                  <strong>{metricText(region, metric)}</strong>
                </Button>
              ) : map.month || map.attributionFrom ? (
                <div>
                  <span>{region.name}</span>
                  <strong>{metricText(region, metric)}</strong>
                </div>
              ) : (
                <Link to={`/projects?cityId=${encodeURIComponent(region.id)}`}>
                  <span>{region.name}</span>
                  <strong>{metricText(region, metric)}</strong>
                </Link>
              )}
              <small>
                {region.projectCount} 个项目 · 总金额 {amount(region.expectedAmount)} 万元
              </small>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
