import { Alert, Card, Empty, Skeleton, Tag, theme } from 'antd';

export interface KpiMetricItem {
  label: string;
  value: string;
  unit?: string;
  secondary?: string;
  highlight?: boolean;
  badge?: string;
  breakdown?: string;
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
            paddingInline: 14,
            borderInlineStart: i ? '1px solid ' + token.colorBorderSecondary : undefined,
            minWidth: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              color: token.colorTextSecondary,
              fontSize: token.fontSizeSM,
              marginBottom: 2,
            }}
          >
            <span>{item.label}</span>
            {item.badge && (
              <Tag
                color="blue"
                variant="outlined"
                style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '16px', paddingInline: 5 }}
              >
                {item.badge}
              </Tag>
            )}
          </div>
          <div
            className="tabular-nums"
            style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              alignItems: 'baseline',
              fontSize: 20,
              lineHeight: 1.3,
              fontWeight: 700,
              color: item.highlight ? token.colorPrimary : token.colorText,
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
              <span style={{ whiteSpace: 'nowrap', fontSize: 15, fontWeight: 600 }}>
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
          {item.breakdown && (
            <div
              title={item.breakdown}
              style={{
                marginTop: 3,
                fontSize: 11,
                color: token.colorTextTertiary,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {item.breakdown}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
