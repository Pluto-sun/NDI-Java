import { Button, Checkbox } from 'antd';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { useEffect, useRef, useState } from 'react';
import { projectsApi } from '../../shared/cockpit/api';
import type { AttributionWorkbench, ReferenceData } from '../../shared/types';
import { amount, businessDate } from '../../shared/ui/format';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { StageTrendChart, type StageTrendMetric } from './StageTrendChart';
import { MetricBars } from './MetricBars';

const metrics: { value: StageTrendMetric; label: string }[] = [
  { value: 'projectCount', label: '项目数量' },
  { value: 'totalExpectedAmount', label: '项目总金额' },
  { value: 'network', label: '5G工业专网金额' },
  { value: 'gewu', label: '格物工业互联网平台金额' },
  { value: 'bigData', label: '工业大数据平台金额' },
  { value: 'wangwu', label: '万悟工业智能体平台金额' },
];

/** 所属月份每项目仅一份；与下方历史月末快照保持独立筛选和结果。 */
export function AttributionWorkbenchPanel({ reference }: { reference: ReferenceData }) {
  const currentMonth = businessDate(new Date().toISOString()).slice(0, 7);
  const [from, setFrom] = useState(`${currentMonth.slice(0, 4)}-01`);
  const [to, setTo] = useState(currentMonth);
  const [includeTerminated, setIncludeTerminated] = useState(false);
  const [stages, setStages] = useState<string[]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [cityId, setCityId] = useState('');
  const [metric, setMetric] = useState<StageTrendMetric>('projectCount');
  const [result, setResult] = useState<AttributionWorkbench | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  async function load() {
    const request = ++generation.current;
    setError('');
    setResult(null);
    if (!from || !to || from > to) {
      setBusy(false);
      setError('请选择有效的所属月份区间，起始月份不得晚于结束月份。');
      return;
    }
    setBusy(true);
    try {
      const data = await projectsApi.attribution({
        from,
        to,
        includeTerminated,
        stages,
        provinceId,
        cityId,
      });
      if (request === generation.current) setResult(data);
    } catch (cause) {
      if (request === generation.current)
        setError(cause instanceof Error ? cause.message : '所属月份统计加载失败');
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, []);
  const stageName = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  const loadedStages = [...new Set(result?.trend.map((point) => point.stageCode) ?? [])];
  const stageTotals = loadedStages.map((code) => ({
    key: code,
    label: stageName(code),
    count: result!.trend
      .filter((point) => point.stageCode === code)
      .reduce((sum, point) => sum + point.projectCount, 0),
    expectedAmount: result!.trend
      .filter((point) => point.stageCode === code)
      .reduce((sum, point) => sum + point.totalExpectedAmount, 0),
  }));
  return (
    <section aria-labelledby="attribution-title">
      <h2 id="attribution-title">项目所属月份区间统计</h2>
      <p>
        每个项目只归属一个月份，区间内不重复累计。阶段推进获批后按发生月份归属，回退或终止获批后归入审批当月；待审、驳回和撤销不移动月份。
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ width: 165 }}>
            所属月份起始
            <MonthPicker
              aria-label="所属月份起始"
              value={from}
              max={to}
              required
              onChange={(selectedMonth) => setFrom(selectedMonth)}
            />
          </div>
          <div style={{ width: 165 }}>
            所属月份结束
            <MonthPicker
              aria-label="所属月份结束"
              value={to}
              min={from}
              required
              onChange={(selectedMonth) => setTo(selectedMonth)}
            />
          </div>
          <label>
            归属省分
            <Select
              aria-label="归属省分"
              style={{ width: 190 }}
              value={provinceId}
              onChange={(event) => {
                setProvinceId(event.target.value);
                setCityId('');
              }}
            >
              <option value="">全部授权省分</option>
              {reference.provinces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            归属地市
            <Select
              aria-label="归属地市"
              style={{ width: 190 }}
              value={cityId}
              onChange={(event) => setCityId(event.target.value)}
            >
              <option value="">全部授权地市</option>
              {reference.cities
                .filter((item) => !provinceId || item.provinceId === provinceId)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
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
            区间统计含已终止项目
          </Checkbox>
          <Button htmlType="submit" disabled={busy}>
            {busy ? '查询中…' : '查询所属月份统计'}
          </Button>
        </div>
        <div
          style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}
          role="group"
          aria-label="所属月份统计阶段"
        >
          <span>阶段组合（未勾选时统计全部阶段）</span>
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
      </form>
      {busy && <Loading />}
      {error && (
        <Feedback tone="error">
          {error}
          <Button onClick={() => void load()}>重试所属月份统计</Button>
        </Feedback>
      )}
      {result && (
        <>
          <p>
            已加载 {result.from} 至 {result.to} · {result.includeTerminated ? '包含' : '排除'}
            已终止项目 · 当前唯一所属月份口径，非月末存量快照
          </p>
          <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
            <div data-testid="snapshot-kpi">
              <span>区间项目数量</span>
              <strong>{result.projectCount}</strong>
              <small>每项目仅计一次</small>
            </div>
            <div data-testid="snapshot-kpi">
              <span>区间项目总金额</span>
              <strong>{amount(result.totalExpectedAmount)}</strong>
              <small>万元</small>
            </div>
            {(['network', 'gewu', 'bigData', 'wangwu'] as const).map((code) => (
              <div data-testid="snapshot-kpi" key={code}>
                <span>{metrics.find((item) => item.value === code)?.label}</span>
                <strong>{amount(result.categoryTotals[code])}</strong>
                <small>万元</small>
              </div>
            ))}
          </div>
          <div>
            <div>
              <h3>区间阶段分布</h3>
              <MetricBars items={stageTotals} />
            </div>
            <div>
              <h3>区间省分分布</h3>
              <MetricBars
                items={result.provinces.map((item) => ({
                  key: item.id,
                  label: item.name,
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
            <div>
              <h3>区间地市分布</h3>
              <MetricBars
                items={result.cities.map((item) => ({
                  key: item.id,
                  label: item.name,
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
          </div>
          <label>
            所属月份趋势指标
            <Select
              aria-label="所属月份趋势指标"
              style={{ width: 190 }}
              value={metric}
              onChange={(event) => setMetric(event.target.value as StageTrendMetric)}
            >
              {metrics.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          <StageTrendChart
            points={result.trend}
            stages={loadedStages}
            stageName={stageName}
            metric={metric}
            metricLabel={metrics.find((item) => item.value === metric)!.label}
            caption="按项目所属月份的阶段指标明细"
          />
        </>
      )}
    </section>
  );
}
