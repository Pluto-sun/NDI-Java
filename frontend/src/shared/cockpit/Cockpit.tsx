import { createContext, useState, type ReactNode } from 'react';
import {
  App,
  Card,
  ConfigProvider,
  Flex,
  Segmented,
  Statistic,
  Table,
  theme,
  type TableProps,
} from 'antd';

export const DarkMode = createContext(false);
export function Cockpit({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  return (
    <DarkMode.Provider value={dark}>
      <ConfigProvider
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorBgLayout: dark ? '#101722' : '#F5F6F8',
            colorBgContainer: dark ? '#192435' : '#FFFFFF',
            colorBorderSecondary: dark ? '#344056' : '#EAECEF',
          },
        }}
      >
        <App className="ndi-antd-scope">
          <Flex
            vertical
            gap={16}
            data-testid="cockpit"
            data-theme={dark ? 'dark' : 'light'}
            style={{
              minWidth: 0,
              padding: 16,
              background: dark ? '#101722' : '#F5F6F8',
              color: dark ? '#eef3fa' : '#232936',
            }}
          >
            <Flex justify="end">
              <Segmented
                options={['浅色办公', '深色大屏']}
                value={dark ? '深色大屏' : '浅色办公'}
                onChange={(v) => setDark(v === '深色大屏')}
              />
            </Flex>
            {children}
          </Flex>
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
    <Flex wrap gap={12} aria-label="当前经营指标">
      {items.map(({ label, values, action, href }) => (
        <Card
          size="small"
          style={{ flex: '1 1 145px' }}
          key={label}
          title={
            <span role="heading" aria-level={2}>
              {href ? <a href={href}>{label}</a> : label}
            </span>
          }
          extra={action}
          data-testid="dashboard-kpi"
        >
          <Flex justify="space-between" wrap gap={8}>
            {values.map((v) => (
              <Statistic
                key={v.title}
                value={v.value}
                title={v.title}
                suffix={v.suffix}
                formatter={(value) => (
                  <strong title={v.hint} data-testid="reading">
                    {value}
                  </strong>
                )}
                styles={{
                  content: {
                    fontSize: 19,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  },
                }}
              />
            ))}
          </Flex>
        </Card>
      ))}
    </Flex>
  );
}
export function Details<T extends object>({ columns, ...props }: TableProps<T>) {
  return (
    <Table<T>
      style={{ minHeight: 200, fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      {...props}
      size="small"
      scroll={{ x: 'max-content' }}
      columns={columns?.map((col, i) => (i === 0 ? { width: 140, ...col, fixed: 'left' } : col))}
    />
  );
}
