import { useLedgerRevision } from '../../../shared/ui/ledgerRefresh';
import { PROJECT_STAGE_TAG_COLORS, projectStageLabel } from '../../../shared/projects/stageMeta';
import { Progress, Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { useEffect, useLayoutEffect, useState } from 'react';
import { requestAt } from '../../../shared/api/http';
import { formatWan } from '../../../shared/ui/format';
import { KpiStrip, KpiStatusView } from '../../../shared/ui/KpiStrip';

interface CountAmount {
  count: number;
  amount: number;
}

interface ProjectSummaryBlock {
  projectCount: number;
  totalAmount: number;
  digital: CountAmount;
  intelligent: CountAmount;
  network: CountAmount;
  gewu: CountAmount;
  bigData: CountAmount;
  wangwu: CountAmount;
}

interface ProjectStageRow {
  stageCode: string;
  summary: ProjectSummaryBlock;
}

interface ProjectNationalOverview {
  current: ProjectSummaryBlock;
  stages: ProjectStageRow[];
}

interface StageTableRow {
  stageCode: string;
  stageLabel: string;
  count: number;
  amount: number;
  pct: number;
}

const PRODUCT_META = [
  { key: 'network', label: '5G工业专网' },
  { key: 'gewu', label: '格物工业互联网平台' },
  { key: 'bigData', label: '工业大数据平台' },
  { key: 'wangwu', label: '万悟工业智能体平台' },
] as const;

const STAGE_COLUMNS: TableColumnsType<StageTableRow> = [
  {
    title: '阶段',
    dataIndex: 'stageLabel',
    key: 'stageLabel',
    render: (label: string, row: StageTableRow) => (
      <Tag
        color={PROJECT_STAGE_TAG_COLORS[row.stageCode] ?? 'default'}
        style={{ marginInlineEnd: 0 }}
      >
        {label}
      </Tag>
    ),
  },
  {
    title: '商机数',
    dataIndex: 'count',
    key: 'count',
    align: 'right',
    render: (val: number) => <span className="tabular-nums">{val}</span>,
  },
  {
    title: '金额（万元）',
    dataIndex: 'amount',
    key: 'amount',
    align: 'right',
    render: (val: number) => <span className="tabular-nums">{formatWan(val)}</span>,
  },
  {
    title: '占比',
    dataIndex: 'pct',
    key: 'pct',
    width: 96,
    render: (pct: number) => (
      <div className="stage-pct">
        <Progress
          percent={Math.max(0, Math.min(100, pct))}
          showInfo={false}
          size="small"
          strokeColor="#D61F26"
          style={{ width: 36, minWidth: 36, margin: 0 }}
        />
        <span className="tabular-nums stage-pct-value" style={{ minWidth: 34 }}>
          {pct.toFixed(1)}%
        </span>
      </div>
    ),
  },
];

export interface ProjectNationalKpisProps {
  stages?: { code: string; label: string }[];
  id?: string;
  showStages: boolean;
  revision?: number;
  onReady?: () => void;
  'data-testid'?: string;
}

export function ProjectNationalKpis({
  stages = [],
  id,
  showStages,
  revision = 0,
  onReady,
  'data-testid': testId,
}: ProjectNationalKpisProps) {
  const [data, setData] = useState<ProjectNationalOverview | null>(null);
  const ledgerRevision = useLedgerRevision();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    requestAt<ProjectNationalOverview>('/api/v1/opportunities', '/national-summary')
      .then((res) => {
        if (!active) return;
        if (!res?.current) throw new Error('全国指标响应缺少汇总数据');
        setData(res);
        setError('');
      })
      .catch(() => {
        if (active) setError('全国指标加载失败，请刷新页面重试。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ledgerRevision, revision]);

  useLayoutEffect(() => {
    if (data) onReady?.();
  }, [data, onReady]);

  if (!data) {
    return <KpiStatusView loading={loading} error={error} empty={!loading && !error} />;
  }

  const stageLabel = (code: string) => projectStageLabel(code, stages);

  const cards = [
    {
      label: '当年全国商机数及预计总金额',
      count: data.current.projectCount,
      total: data.current.totalAmount,
    },
    {
      label: '网络化商机数及预计总金额',
      count: data.current.network.count,
      total: data.current.network.amount,
    },
    {
      label: '数字化商机数及预计总金额',
      count: data.current.digital.count,
      total: data.current.digital.amount,
    },
    {
      label: '智能化商机数及预计总金额',
      count: data.current.intelligent.count,
      total: data.current.intelligent.amount,
    },
  ];

  return (
    <section
      id={id}
      className="ndi-antd-scope"
      aria-label="当年全国商机指标与阶段分布"
      data-testid={testId}
      style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', minWidth: 0 }}
    >
      <KpiStrip
        ariaLabel="当年全国商机指标"
        items={cards.map((card) => ({
          label: card.label,
          value: card.count.toLocaleString('zh-CN'),
          unit: '个',
          secondary: formatWan(card.total),
        }))}
      />
      {showStages && (
        <div className="project-stage-grid" aria-label="阶段分布概览（商机数／金额）">
          {PRODUCT_META.map((product) => {
            const productTotal = data.current[product.key].amount || 0;
            const tableRows: StageTableRow[] = data.stages.map((row) => {
              const cell = row.summary[product.key];
              const pct = productTotal > 0 ? (cell.amount / productTotal) * 100 : 0;
              return {
                stageCode: row.stageCode,
                stageLabel: stageLabel(row.stageCode),
                count: cell.count,
                amount: cell.amount,
                pct,
              };
            });
            return (
              <section key={product.key} style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>{product.label}</h3>
                <Table<StageTableRow>
                  size="small"
                  rowKey="stageCode"
                  columns={STAGE_COLUMNS}
                  dataSource={tableRows}
                  pagination={false}
                  aria-label={`${product.label}阶段分布`}
                />
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
