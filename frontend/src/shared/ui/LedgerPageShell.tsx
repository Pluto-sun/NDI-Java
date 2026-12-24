import { LedgerPrefix, shellPrefix } from './shellTestIds';
import { ledgerTheme } from '../../app/antdTheme';
import { ConfigProvider, Alert, Button, theme, Space, Typography } from 'antd';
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
  testIdPrefix?: string;
  compact?: boolean;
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

export function LedgerPageShell({
  testIdPrefix,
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
  const { token } = theme.useToken();
  const surface = {
    minWidth: 0,
    background: token.colorBgContainer,
    border: '1px solid ' + token.colorBorderSecondary,
    borderRadius: token.borderRadius,
  };
  const showHeader = Boolean(title || subtitle || headerExtra);
  const showSelection = Boolean(selectionAlert && selectionAlert.count > 0);

  return (
    <ConfigProvider
      theme={ledgerTheme}
      input={{ allowClear: true }}
      select={{ allowClear: true }}
      datePicker={{ allowClear: true }}
    >
      <section
        className={['ndi-antd-scope ndi-ledger', className].filter(Boolean).join(' ')}
        data-testid={testId}
        aria-label={ariaLabel}
        style={{
          display: 'flex',
          flexDirection: 'column',
          padding: '12px var(--ndi-page-gutter-x)',
          maxWidth: 'none',
          boxSizing: 'border-box',
          gap: 'var(--ndi-section-gap)',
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
              gap: 8,
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                gap: '4px 10px',
                minWidth: 0,
              }}
            >
              {title &&
                (typeof title === 'string' ? (
                  <Typography.Title level={4} style={{ margin: 0, fontSize: 18, lineHeight: 1.35 }}>
                    {title}
                  </Typography.Title>
                ) : (
                  title
                ))}
              {subtitle && (
                <Typography.Text
                  style={{ fontSize: 12, color: token.colorTextTertiary, lineHeight: 1.4 }}
                >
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

        {kpis && (
          <div className="ledger-kpis" style={{ minWidth: 0 }}>
            {kpis}
          </div>
        )}

        {filters && (
          <div className="ledger-filters" style={{ ...surface, padding: '8px 12px 0' }}>
            {filters}
          </div>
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

        <div className="ledger-body" style={surface}>
          {toolbar && (
            <div
              className="ndi-ledger-toolbar"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                padding: '6px 14px',
                borderBottom: '1px solid #EAECEF',
              }}
            >
              {toolbar}
            </div>
          )}
          <LedgerPrefix.Provider value={testIdPrefix}>
            <div
              data-testid={shellPrefix(testIdPrefix, 'ledger') + '-table'}
              style={{ minWidth: 0 }}
            >
              {children}
            </div>
            {pagination}
          </LedgerPrefix.Provider>
        </div>

        {overlays}
      </section>
    </ConfigProvider>
  );
}
