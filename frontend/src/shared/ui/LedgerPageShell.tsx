import { Alert, Button, Card, Space, Typography } from 'antd';
import type { ReactNode } from 'react';

export interface LedgerSelectionAlert {
  count: number;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  onClear?: () => void;
  'data-testid'?: string;
}

export interface LedgerPageShellProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  headerExtra?: ReactNode;
  kpis?: ReactNode;
  filters?: ReactNode;
  selectionAlert?: LedgerSelectionAlert | null;
  toolbar?: ReactNode;
  feedback?: ReactNode;
  children: ReactNode;
  pagination?: ReactNode;
  overlays?: ReactNode;
  className?: string;
  'data-testid'?: string;
  'aria-label'?: string;
}

const CARD_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#EAECEF',
} as const;

export function LedgerPageShell({
  title,
  subtitle,
  headerExtra,
  kpis,
  filters,
  selectionAlert,
  toolbar,
  feedback,
  children,
  pagination,
  overlays,
  className,
  'data-testid': testId,
  'aria-label': ariaLabel,
}: LedgerPageShellProps) {
  const showHeader = Boolean(title || subtitle || headerExtra);
  const showSelection = Boolean(selectionAlert && selectionAlert.count > 0);

  return (
    <section
      className={['ndi-antd-scope', className].filter(Boolean).join(' ')}
      data-testid={testId}
      aria-label={ariaLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        minWidth: 0,
      }}
    >
      {showHeader && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            minWidth: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title &&
              (typeof title === 'string' ? (
                <Typography.Title level={4} style={{ margin: 0, fontSize: 18, lineHeight: 1.35 }}>
                  {title}
                </Typography.Title>
              ) : (
                title
              ))}
            {subtitle && (
              <Typography.Text type="secondary" style={{ display: 'block', marginTop: 2 }}>
                {subtitle}
              </Typography.Text>
            )}
          </div>
          {headerExtra && (
            <Space orientation="horizontal" size={8} wrap>
              {headerExtra}
            </Space>
          )}
        </div>
      )}

      {kpis && <div style={{ minWidth: 0 }}>{kpis}</div>}

      {filters && (
        <Card
          size="small"
          variant="outlined"
          style={CARD_STYLE}
          styles={{ body: { padding: '12px 16px 4px' } }}
        >
          {filters}
        </Card>
      )}

      {feedback && <div style={{ minWidth: 0 }}>{feedback}</div>}

      {showSelection && selectionAlert && (
        <Alert
          type="info"
          showIcon
          data-testid={selectionAlert['data-testid']}
          title={
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span>
                {selectionAlert.title ?? (
                  <>
                    已选择 <strong className="tabular-nums">{selectionAlert.count}</strong> 项
                  </>
                )}
              </span>
              <Space orientation="horizontal" size={8}>
                {selectionAlert.actions}
                {selectionAlert.onClear && (
                  <Button type="link" size="small" onClick={selectionAlert.onClear}>
                    取消选择
                  </Button>
                )}
              </Space>
            </div>
          }
          description={selectionAlert.description}
        />
      )}

      <Card
        size="small"
        variant="outlined"
        style={CARD_STYLE}
        styles={{ body: { padding: 0, minWidth: 0 } }}
      >
        {toolbar && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              padding: '10px 16px',
              borderBottom: '1px solid #EAECEF',
            }}
          >
            {toolbar}
          </div>
        )}
        <div style={{ minWidth: 0 }}>{children}</div>
        {pagination && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              padding: '10px 16px',
              borderTop: '1px solid #EAECEF',
            }}
          >
            {pagination}
          </div>
        )}
      </Card>

      {overlays}
    </section>
  );
}
