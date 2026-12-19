import { Alert, Card, Col, Empty, Row, Skeleton, Statistic } from 'antd';

export interface KpiMetricItem {
  label: string;
  value: string;
  unit?: string;
}

const CARD_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#EAECEF',
  boxShadow: 'none',
  height: '100%',
} as const;

export function KpiStatusView({
  loading,
  error,
  empty,
  loadingText = '正在加载全国指标…',
}: {
  loading: boolean;
  error: string;
  empty?: boolean;
  loadingText?: string;
}) {
  if (error) {
    return (
      <div className="ndi-antd-scope" role="status">
        <Alert type="error" showIcon title={error} />
      </div>
    );
  }
  if (loading) {
    return (
      <div className="ndi-antd-scope" role="status" aria-label={loadingText}>
        <Card
          size="small"
          variant="outlined"
          style={CARD_STYLE}
          styles={{ body: { padding: '12px 16px' } }}
        >
          <Skeleton active title={false} paragraph={{ rows: 2 }} />
        </Card>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="ndi-antd-scope" role="status">
        <Card size="small" variant="outlined" style={CARD_STYLE}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无全国指标数据" />
        </Card>
      </div>
    );
  }
  return null;
}

export function ListNationalKpiStrip({
  ariaLabel,
  items,
  'data-testid': testId,
}: {
  ariaLabel: string;
  items: KpiMetricItem[];
  'data-testid'?: string;
}) {
  return (
    <section
      className="ndi-antd-scope"
      aria-label={ariaLabel}
      data-testid={testId}
      style={{ width: '100%', minWidth: 0 }}
    >
      <Row gutter={[12, 12]}>
        {items.map((item) => (
          <Col key={item.label} xs={12} sm={8} lg={4} style={{ minWidth: 0 }}>
            <Card
              size="small"
              variant="outlined"
              style={CARD_STYLE}
              styles={{ body: { padding: '12px 14px' } }}
            >
              <Statistic
                title={
                  <span
                    style={{
                      display: 'block',
                      fontSize: 12,
                      color: '#5A606D',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                }
                value={item.value}
                suffix={
                  item.unit ? (
                    <span style={{ fontSize: 12, color: '#86909C', fontWeight: 400 }}>
                      {item.unit}
                    </span>
                  ) : undefined
                }
                styles={{
                  content: {
                    fontSize: 20,
                    fontWeight: 600,
                    color: '#1F2329',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  },
                }}
              />
            </Card>
          </Col>
        ))}
      </Row>
    </section>
  );
}
