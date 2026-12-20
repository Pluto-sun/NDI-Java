import { createContext, type ReactNode } from 'react';
import { App, ConfigProvider, Table, theme, type TableProps } from 'antd';
import './cockpitDark.css';

export const DarkMode = createContext(true);

export function Cockpit({ children }: { children: ReactNode }) {
  return (
    <DarkMode.Provider value={true}>
      <ConfigProvider
        theme={{
          algorithm: theme.darkAlgorithm,
          token: {
            colorPrimary: '#00B8D9',
            colorBgLayout: '#050D1F',
            colorBgContainer: '#091A3A',
            colorBgElevated: '#0C224A',
            colorBorder: 'rgba(56, 189, 248, 0.28)',
            colorBorderSecondary: 'rgba(56, 189, 248, 0.16)',
            colorText: '#EEF6FF',
            colorTextSecondary: '#93B4D8',
          },
        }}
      >
        <App className="ndi-antd-scope">
          <div className="ndi-cockpit-dark" data-testid="cockpit" data-theme="dark">
            <div className="ndi-ck-body">{children}</div>
          </div>
        </App>
      </ConfigProvider>
    </DarkMode.Provider>
  );
}

export function Indicators({
  items,
}: {
  items: {
    label: string;
    href?: string;
    values: { title: string; value: string | number; hint?: string; suffix?: string }[];
    action?: ReactNode;
  }[];
}) {
  return (
    <div
      className="ndi-ck-kpi-grid"
      style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
      aria-label="当前经营指标"
    >
      {items.map(({ label, values, action, href }) => (
        <div className="ndi-ck-kpi-card" key={label} data-testid="dashboard-kpi">
          <div className="ndi-ck-kpi-content">
            <div className="ndi-ck-kpi-label">
              {href ? <a href={href}>{label}</a> : label}
              {action}
            </div>
            <div className="ndi-ck-kpi-values ndi-ck-num">
              {values.map((v, idx) => (
                <span key={v.title || idx} title={v.hint}>
                  {idx > 0 && <span className="ndi-ck-kpi-sep"> / </span>}
                  <strong className="ndi-ck-kpi-main" data-testid="reading">
                    {v.value}
                    {v.suffix && <span className="ndi-ck-kpi-unit">{v.suffix}</span>}
                  </strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Details<T extends object>({ columns, scroll, ...props }: TableProps<T>) {
  return (
    <Table<T>
      style={{ fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      {...props}
      size="small"
      scroll={{ x: 'max-content', ...scroll }}
      columns={columns?.map((col, i) => (i === 0 ? { width: 130, ...col, fixed: 'left' } : col))}
    />
  );
}
