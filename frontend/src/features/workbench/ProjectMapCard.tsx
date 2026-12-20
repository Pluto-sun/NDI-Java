import { Button, Checkbox } from 'antd';
import { RegionMap } from '../../shared/cockpit/RegionMap';
import { NON_INTERACTIVE_ADCODES } from '../../shared/cockpit/mapGeometry';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsApi } from '../../shared/cockpit/api';
import type { ProjectMapView, ReferenceData } from '../../shared/types';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { MAP_METRICS, metricValue, type MapMetric, type MapRegion } from './mapMetrics';
import { MapRegionList } from './MapRegionList';
import { businessDate, previousBusinessMonth } from '../../shared/ui/format';
export function ProjectMapCard({ reference }: { reference: ReferenceData }) {
  const navigate = useNavigate();

  const [provinceId, setProvinceId] = useState<string | null>(null);
  const [stages, setStages] = useState<string[]>([]);
  const [month, setMonth] = useState('');
  const [source, setSource] = useState<'CURRENT' | 'ATTRIBUTION' | 'SNAPSHOT'>('CURRENT');
  const currentMonth = businessDate(new Date().toISOString()).slice(0, 7);
  const [from, setFrom] = useState(`${currentMonth.slice(0, 4)}-01`);
  const [to, setTo] = useState(currentMonth);
  const [metric, setMetric] = useState<MapMetric>('expectedAmount');
  const [includeTerminated, setIncludeTerminated] = useState(false);
  const [selectedRegionIds, setSelectedRegionIds] = useState<string[]>([]);
  const [map, setMap] = useState<ProjectMapView | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMap(null);
    setError('');
    if (source === 'ATTRIBUTION' && (!from || !to || from > to)) {
      setError('请选择有效的地图所属月份区间，起始月份不得晚于结束月份。');
      setLoading(false);
      return;
    }
    void projectsApi
      .map(
        provinceId,
        includeTerminated,
        stages,
        source === 'SNAPSHOT' ? month : '',
        source === 'ATTRIBUTION' ? { from, to } : undefined,
        !provinceId,
      )
      .then((result) => {
        if (active) setMap(result);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '地图统计加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provinceId, includeTerminated, stages, month, source, from, to, refreshKey]);

  useEffect(() => {
    setSelectedRegionIds(
      map?.regions
        .filter((region) => region.authorized && !NON_INTERACTIVE_ADCODES.has(region.adcode ?? ''))
        .map((region) => region.id) ?? [],
    );
  }, [map]);
  const authorized = useMemo(
    () =>
      map?.regions.filter(
        (region) => region.authorized && !NON_INTERACTIVE_ADCODES.has(region.adcode ?? ''),
      ) ?? [],
    [map],
  );
  const selected = useMemo(() => new Set(selectedRegionIds), [selectedRegionIds]);
  const visible = useMemo(
    () =>
      authorized
        .filter((region) => selected.has(region.id))
        .sort(
          (left, right) =>
            metricValue(right, metric) - metricValue(left, metric) ||
            left.name.localeCompare(right.name),
        ),
    [authorized, selected, metric],
  );
  const metricLabel = MAP_METRICS.find((item) => item.value === metric)?.label ?? '项目总金额';

  function openRegion(region: MapRegion) {
    if (!region.authorized || !map) return;
    if (map.level === 'NATIONAL') setProvinceId(region.id);
    else if (!map.month && !map.attributionFrom)
      void navigate(`/projects?cityId=${encodeURIComponent(region.id)}`);
  }

  return (
    <section aria-labelledby="project-map-title">
      <div>
        <div>
          <h2 id="project-map-title">项目区域分布</h2>
          <p>
            {source === 'ATTRIBUTION'
              ? `${from} 至 ${to} · 项目唯一所属月份`
              : source === 'SNAPSHOT'
                ? `${month} 月末快照`
                : '当前项目主档'}{' '}
            · 默认排除已终止项目
          </p>
        </div>
        {provinceId && <Button onClick={() => setProvinceId(null)}>返回全国</Button>}
      </div>
      <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
        <label>
          地图统计口径
          <Select
            aria-label="地图统计口径"
            style={{ width: 190 }}
            value={source}
            onChange={(event) => {
              const next = event.target.value as typeof source;
              setSource(next);
              if (next === 'SNAPSHOT' && !month) setMonth(previousBusinessMonth());
              if (next === 'CURRENT') setMonth('');
            }}
          >
            <option value="CURRENT">当前主档</option>
            <option value="ATTRIBUTION">项目所属月份区间</option>
            <option value="SNAPSHOT">历史月末快照</option>
          </Select>
        </label>
        {source === 'ATTRIBUTION' ? (
          <>
            <div style={{ width: 165 }}>
              地图所属月份起始
              <MonthPicker
                aria-label="地图所属月份起始"
                value={from}
                max={to}
                onChange={(selectedMonth) => setFrom(selectedMonth)}
              />
            </div>
            <div style={{ width: 165 }}>
              地图所属月份结束
              <MonthPicker
                aria-label="地图所属月份结束"
                value={to}
                min={from}
                onChange={(selectedMonth) => setTo(selectedMonth)}
              />
            </div>
          </>
        ) : (
          <>
            <div style={{ width: 165 }}>
              统计月份
              <MonthPicker
                aria-label="统计月份"
                value={month}
                max={previousBusinessMonth()}
                onChange={(selectedMonth) => {
                  setMonth(selectedMonth);
                  setSource(selectedMonth ? 'SNAPSHOT' : 'CURRENT');
                }}
              />
            </div>
            {month && (
              <Button
                onClick={() => {
                  setMonth('');
                  setSource('CURRENT');
                }}
              >
                查看当前主档
              </Button>
            )}
          </>
        )}
        <label>
          着色与排行指标
          <Select
            aria-label="着色与排行指标"
            style={{ width: 190 }}
            value={metric}
            onChange={(event) => setMetric(event.target.value as MapMetric)}
          >
            {MAP_METRICS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </label>
        <Checkbox
          checked={includeTerminated}
          onChange={(event) => {
            setIncludeTerminated(event.target.checked);
            if (!event.target.checked)
              setStages((current) => current.filter((code) => code !== 'TERMINATED'));
          }}
        >
          含已终止项目
        </Checkbox>
      </div>
      <div
        style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}
        role="group"
        aria-label="地图项目阶段"
      >
        <span>项目阶段（可多选，未勾选时统计全部阶段）</span>
        {reference.stages.map((item) => (
          <Checkbox
            key={item.code}
            checked={stages.includes(item.code)}
            onChange={(event) => {
              const checked = event.target.checked;
              setStages((current) =>
                checked ? [...current, item.code] : current.filter((code) => code !== item.code),
              );
              if (checked && item.code === 'TERMINATED') setIncludeTerminated(true);
            }}
          >
            {item.label}
          </Checkbox>
        ))}
      </div>
      {source === 'SNAPSHOT' && month && (
        <p>历史月份仅查询已生成的月末快照；地市历史统计不跳转当前项目清单。</p>
      )}
      {source === 'ATTRIBUTION' && (
        <p>
          按当前唯一所属月份统计，每项目仅计一次；省市下钻保持区间，地市结果不跳转未按月份筛选的当前项目清单。
        </p>
      )}
      {error && (
        <Feedback tone="error">
          {error} <Button onClick={() => setRefreshKey((key) => key + 1)}>重试</Button>
        </Feedback>
      )}
      {loading && <Loading />}
      {map && !error && (
        <>
          <p>
            {map.level === 'NATIONAL' ? '全国' : map.province?.name} ·
            {map.month || map.attributionFrom
              ? '区间及历史地市结果仅展示统计。'
              : '当前地市统计可进入项目清单。'}
          </p>
          <p>颜色越深表示{metricLabel}越高；灰色表示无权限或未勾选，具体数值见区域清单。</p>
          <div>
            <RegionMap
              key={map.mapAdcode}
              code={map.mapAdcode ?? ''}
              rows={visible.map((r) => ({ ...r, value: metricValue(r, metric) }))}
              unit={metric === 'projectCount' ? '个' : '万元'}
              onSelect={(id) => {
                const row = visible.find((r) => r.id === id);
                if (row) openRegion(row);
              }}
            />
            <MapRegionList
              map={map}
              authorized={authorized}
              visible={visible}
              selected={selected}
              metric={metric}
              onSelectionChange={setSelectedRegionIds}
              onOpen={openRegion}
            />
          </div>
        </>
      )}
    </section>
  );
}
