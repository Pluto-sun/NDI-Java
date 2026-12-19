import { Progress, Button, Checkbox } from 'antd';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { Select } from '../../shared/ui/Select';
import { useState } from 'react';
import { projectsApi } from '../../shared/cockpit/api';
import type { MonthlyWorkbench, ReferenceData, StageTrendPoint } from '../../shared/types';
import { Feedback } from '../../shared/ui/Feedback';
import { amount, previousBusinessMonth } from '../../shared/ui/format';
import { MetricBars } from './MetricBars';
import { StageTrendChart, type StageTrendMetric } from './StageTrendChart';
export function SnapshotPanel({ reference }: { reference: ReferenceData }) {
  const [month, setMonth] = useState(previousBusinessMonth);
  const [fromMonth, setFromMonth] = useState(month);
  const [includeTerminated, setIncludeTerminated] = useState(false);
  const [selectedStages, setSelectedStages] = useState<string[]>(['SOLUTION_EXCHANGE']);
  const [trendMetric, setTrendMetric] = useState<StageTrendMetric>('projectCount');
  const [history, setHistory] = useState<MonthlyWorkbench | null>(null);
  const [trend, setTrend] = useState<StageTrendPoint[]>([]);
  const [loadedTrend, setLoadedTrend] = useState<{
    from: string;
    to: string;
    stages: string[];
  } | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [trendError, setTrendError] = useState('');
  const [historyBusy, setHistoryBusy] = useState(false);
  async function loadHistory() {
    setHistoryBusy(true);
    setHistoryError('');
    setTrendError('');
    setHistory(null);
    setTrend([]);
    setLoadedTrend(null);
    if (!selectedStages.length || fromMonth > month) {
      setHistoryError('请选择至少一个阶段，且起始月份不得晚于报表月份。');
      setHistoryBusy(false);
      return;
    }
    try {
      const snapshot = await projectsApi.monthly(month, includeTerminated);
      setHistory(snapshot);
      try {
        setTrend(await projectsApi.stageTrend(fromMonth, month, includeTerminated, selectedStages));
        setLoadedTrend({ from: fromMonth, to: month, stages: [...selectedStages] });
      } catch (cause) {
        setTrendError(cause instanceof Error ? cause.message : '阶段趋势加载失败');
      }
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : '历史月报加载失败');
    } finally {
      setHistoryBusy(false);
    }
  }
  const stage = (code: string) =>
    reference.stages.find((item) => item.code === code)?.label ?? code;
  const trendMetrics: { value: StageTrendMetric; label: string }[] = [
    { value: 'projectCount', label: '项目数量' },
    { value: 'totalExpectedAmount', label: '项目总金额' },
    { value: 'network', label: '5G工业专网金额' },
    { value: 'gewu', label: '格物工业互联网平台金额' },
    { value: 'bigData', label: '工业大数据平台金额' },
    { value: 'wangwu', label: '万悟工业智能体平台金额' },
  ];
  const categoryAmounts = history
    ? [
        { code: 'NETWORK', value: history.categoryTotals.network },
        { code: 'GEWU', value: history.categoryTotals.gewu },
        { code: 'BIG_DATA', value: history.categoryTotals.bigData },
        { code: 'WANGWU', value: history.categoryTotals.wangwu },
      ]
    : [];
  const historyGroups = history
    ? [
        { label: '网络化', value: history.categoryTotals.network },
        { label: '数字化', value: history.categoryTotals.gewu },
        { label: '智能化', value: history.categoryTotals.bigData + history.categoryTotals.wangwu },
      ]
    : [];
  const largestCategory = Math.max(1, ...categoryAmounts.map((item) => item.value));
  return (
    <div>
      <h2>历史月报与趋势</h2>
      <p>
        每月 1 日生成上个月月末快照；趋势中的每个月都是当月月末状态，不跨月累加项目金额。
        跨月审批通过后，会修订对应历史月份。
      </p>
      <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ width: 165 }}>
          趋势起始月份
          <MonthPicker
            aria-label="趋势起始月份"
            value={fromMonth}
            max={month}
            onChange={(selectedMonth) => setFromMonth(selectedMonth)}
          />
        </div>
        <div style={{ width: 165 }}>
          报表／趋势结束月份
          <MonthPicker
            aria-label="报表／趋势结束月份"
            value={month}
            min={fromMonth}
            onChange={(selectedMonth) => setMonth(selectedMonth)}
          />
        </div>
        <Checkbox
          checked={includeTerminated}
          onChange={(event) => {
            setIncludeTerminated(event.target.checked);
            if (!event.target.checked) {
              setSelectedStages((items) => items.filter((item) => item !== 'TERMINATED'));
            }
          }}
        >
          含已终止项目
        </Checkbox>
        <Button disabled={!month || !fromMonth || historyBusy} onClick={() => void loadHistory()}>
          {historyBusy ? '加载中…' : '查看月报与趋势'}
        </Button>
      </div>
      <div>
        <fieldset>
          <legend>趋势阶段</legend>
          {reference.stages
            .filter((item) => includeTerminated || item.code !== 'TERMINATED')
            .map((item) => (
              <Button
                key={item.code}

                aria-pressed={selectedStages.includes(item.code)}
                onClick={() =>
                  setSelectedStages((items) =>
                    items.includes(item.code)
                      ? items.filter((code) => code !== item.code)
                      : [...items, item.code],
                  )
                }
              >
                {item.label}
              </Button>
            ))}
        </fieldset>
        <label>
          趋势指标
          <Select
            aria-label="趋势指标"
            style={{ width: 190 }}
            value={trendMetric}
            onChange={(event) => setTrendMetric(event.target.value as StageTrendMetric)}
          >
            {trendMetrics.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p>修改月份、阶段或终止口径后，请点击“查看月报与趋势”；指标切换会直接更新已加载图表。</p>
      {historyError && <Feedback tone="error">{historyError}</Feedback>}
      {trendError && <Feedback tone="error">趋势暂不可用：{trendError}</Feedback>}
      {history && (
        <>
          <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
            <div data-testid="snapshot-kpi">
              <span>{history.month} 项目数</span>
              <strong>{history.projectCount}</strong>
              <small>个项目</small>
            </div>
            <div data-testid="snapshot-kpi">
              <span>预计总金额</span>
              <strong>{amount(history.totalExpectedAmount)}</strong>
              <small>万元</small>
            </div>
          </div>
          <div>
            <h3>当月三化分类预计金额</h3>
            <p>
              历史月份沿用当前三化分类，数字化包含格物工业互联网平台，智能化包含工业大数据平台和万悟工业智能体平台。
            </p>
            <dl>
              {historyGroups.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{amount(item.value)} 万元</dd>
                </div>
              ))}
            </dl>
            <ol>
              {categoryAmounts.map((item) => (
                <li key={item.code}>
                  <span>
                    {reference.categories.find((category) => category.code === item.code)?.label ??
                      item.code}
                  </span>
                  <Progress showInfo={false} percent={(item.value / largestCategory) * 100} />
                  <strong>{amount(item.value)} 万元</strong>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div>
              <h3>当月阶段分布</h3>
              <MetricBars
                items={history.stages.map((item) => ({
                  key: item.stageCode,
                  label: stage(item.stageCode),
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
            <div>
              <h3>当月地市分布</h3>
              <MetricBars
                items={history.cities.map((item) => ({
                  key: item.cityId ?? 'province-only',
                  label: item.cityName,
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
            <div>
              <h3>当月行业分布</h3>
              <MetricBars
                items={history.industries.map((item) => ({
                  key: item.industryCode,
                  label: item.industryName,
                  count: item.projectCount,
                  expectedAmount: item.expectedAmount,
                }))}
              />
            </div>
          </div>
          <h3>月度阶段趋势</h3>
          {loadedTrend && (
            <p>
              已加载 {loadedTrend.from} 至 {loadedTrend.to} 的月末状态。
            </p>
          )}
          <StageTrendChart
            points={trend}
            stages={loadedTrend?.stages ?? []}
            stageName={stage}
            metric={trendMetric}
            metricLabel={
              trendMetrics.find((item) => item.value === trendMetric)?.label ?? trendMetric
            }
          />
        </>
      )}
    </div>
  );
}
