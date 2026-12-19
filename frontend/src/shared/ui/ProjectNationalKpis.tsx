import { Card, Col, Progress, Row, Statistic, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useEffect, useLayoutEffect, useState } from 'react';
import { request } from '../api/http';
import { amount } from './format';
import { KpiStatusView } from './ListNationalKpiStrip';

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

const STAGE_LABELS: Record<string, string> = {
  SOLUTION_EXCHANGE: '方案交流',
  SOLUTION: '方案交流',
  BIDDING: '招投标',
  SIGNED: '签约',
  COLLECTION: '待计收',
  TERMINATED: '已终止',
};

const STAGE_TAG_COLORS: Record<string, string> = {
  SOLUTION_EXCHANGE: 'blue',
  SOLUTION: 'blue',
  BIDDING: 'geekblue',
  SIGNED: 'purple',
  COLLECTION: 'green',
  TERMINATED: 'default',
};

const CARD_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#EAECEF',
  boxShadow: 'none',
  height: '100%',
} as const;

const STAGE_COLUMNS: TableColumnsType<StageTableRow> = [
  {
    title: '阶段',
    dataIndex: 'stageLabel',
    key: 'stageLabel',
    render: (label: string, row: StageTableRow) => (
      <Tag color={STAGE_TAG_COLORS[row.stageCode] ?? 'default'} style={{ marginInlineEnd: 0 }}>
        {label}
      </Tag>
    ),
  },
  {
    title: '项目数',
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
    render: (val: number) => <span className="tabular-nums">{amount(val)}</span>,
  },
  {
    title: '金额占比',
    dataIndex: 'pct',
    key: 'pct',
    width: 112,
    render: (pct: number) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
        <Progress
          percent={Math.max(0, Math.min(100, pct))}
          showInfo={false}
          size="small"
          strokeColor="#D61F26"
          style={{ flex: 1, margin: 0, minWidth: 44 }}
        />
        <span className="tabular-nums" style={{ fontSize: 12, color: '#5A606D', minWidth: 38 }}>
          {pct.toFixed(1)}%
        </span>
      </div>
    ),
  },
];

export interface ProjectNationalKpisProps {
  stages?: { code: string; label: string }[];
  id?: string;
  onReady?: () => void;
  'data-testid'?: string;
}

export function ProjectNationalKpis({
  stages = [],
  id,
  onReady,
  'data-testid': testId,
}: ProjectNationalKpisProps) {
  const [data, setData] = useState<ProjectNationalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request<ProjectNationalOverview>('/national-summary')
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
  }, []);

  useLayoutEffect(() => {
    if (data) onReady?.();
  }, [data, onReady]);

  if (!data) {
    return <KpiStatusView loading={loading} error={error} empty={!loading && !error} />;
  }

  const stageLabel = (code: string) =>
    stages.find((item) => item.code === code)?.label ?? STAGE_LABELS[code] ?? code;

  const cards = [
    {
      label: '全国项目数及总金额',
      count: data.current.projectCount,
      total: data.current.totalAmount,
    },
    {
      label: '网络化项目数及总金额',
      count: data.current.network.count,
      total: data.current.network.amount,
    },
    {
      label: '数字化项目数及总金额',
      count: data.current.digital.count,
      total: data.current.digital.amount,
    },
    {
      label: '智能化项目数及总金额',
      count: data.current.intelligent.count,
      total: data.current.intelligent.amount,
    },
  ];

  return (
    <section
      id={id}
      className="ndi-antd-scope"
      aria-label="当年全国项目指标与阶段分布"
      data-testid={testId}
      style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', minWidth: 0 }}
    >
      <Row gutter={[12, 12]}>
        {cards.map((card) => (
          <Col key={card.label} xs={24} sm={12} lg={6} style={{ minWidth: 0 }}>
            <Card
              size="small"
              variant="outlined"
              style={CARD_STYLE}
              styles={{ body: { padding: '12px 14px' } }}
            >
              <Typography.Text
                strong
                style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#1F2329' }}
              >
                {card.label}
              </Typography.Text>
              <Row gutter={12}>
                <Col span={10}>
                  <Statistic
                    title={<span style={{ fontSize: 12, color: '#5A606D' }}>项目数（个）</span>}
                    value={card.count}
                    styles={{
                      content: {
                        fontSize: 18,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      },
                    }}
                  />
                </Col>
                <Col span={14}>
                  <Statistic
                    title={
                      <span style={{ fontSize: 12, color: '#5A606D' }}>项目总金额（万元）</span>
                    }
                    value={amount(card.total)}
                    styles={{
                      content: {
                        fontSize: 18,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      },
                    }}
                  />
                </Col>
              </Row>
            </Card>
          </Col>
        ))}
      </Row>

      <Card
        size="small"
        variant="outlined"
        style={CARD_STYLE}
        title={
          <Typography.Title level={5} style={{ margin: 0, fontSize: 14 }}>
            阶段分布概览（项目数／金额）
          </Typography.Title>
        }
        styles={{ body: { padding: 12 } }}
      >
        <Row gutter={[12, 12]}>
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
              <Col key={product.key} xs={24} xl={12} style={{ minWidth: 0 }}>
                <Card
                  size="small"
                  variant="outlined"
                  style={CARD_STYLE}
                  title={
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#1F2329' }}>
                      {product.label}
                    </span>
                  }
                  styles={{ body: { padding: 0 } }}
                >
                  <Table<StageTableRow>
                    size="small"
                    rowKey="stageCode"
                    columns={STAGE_COLUMNS}
                    dataSource={tableRows}
                    pagination={false}
                    aria-label={`${product.label}阶段分布`}
                  />
                </Card>
              </Col>
            );
          })}
        </Row>
      </Card>
    </section>
  );
}
