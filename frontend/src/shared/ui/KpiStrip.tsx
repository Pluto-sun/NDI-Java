import { Alert, Card, Empty, Skeleton, theme } from 'antd';

export interface KpiMetricItem {
  label: string;
  value: string;
  unit?: string;
  secondary?: string;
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

export function KpiStrip({
  ariaLabel,
  items,
  'data-testid': testId,
}: {
  ariaLabel: string;
  items: KpiMetricItem[];
  'data-testid'?: string;
}) {
  const { token } = theme.useToken();
  return (
    <section
      className="ndi-antd-scope"
      aria-label={ariaLabel}
      data-testid={testId}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(' + items.length + ',minmax(0,1fr))',
        paddingBlock: 8,
        background: token.colorBgContainer,
        border: '1px solid ' + token.colorBorderSecondary,
        borderRadius: token.borderRadius,
      }}
    >
      {items.map((item, i) => (
        <div
          key={item.label}
          style={{
            paddingInline: 12,
            borderInlineStart: i ? '1px solid ' + token.colorBorderSecondary : undefined,
          }}
        >
          <div style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM }}>
            {item.label}
          </div>
          <div
            className="tabular-nums"
            style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
              alignItems: 'baseline',
              fontSize: token.fontSizeLG,
              fontWeight: 600,
            }}
          >
            <span style={{ whiteSpace: 'nowrap' }}>
              {item.value}{' '}
              <span
                style={{
                  fontSize: token.fontSizeSM,
                  color: token.colorTextSecondary,
                  fontWeight: 400,
                }}
              >
                {item.unit}
              </span>
            </span>
            {item.secondary && (
              <span style={{ whiteSpace: 'nowrap' }}>
                {item.secondary}{' '}
                <span
                  style={{
                    fontSize: token.fontSizeSM,
                    color: token.colorTextSecondary,
                    fontWeight: 400,
                  }}
                >
                  万元
                </span>
              </span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
