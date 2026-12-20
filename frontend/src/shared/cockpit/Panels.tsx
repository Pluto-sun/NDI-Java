import type { ReactNode } from 'react';
import { Alert, Button, Spin } from 'antd';
import { CockpitScreen, TechPanel } from './CockpitShell';
import { RegionMap, type RegionValue } from './RegionMap';

export function Board({
  id,
  title,
  subtitle = 'INDUSTRIAL OPERATIONS COCKPIT',
  controls,
  footer,
  singleScreen,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  controls: ReactNode;
  footer?: ReactNode;
  singleScreen?: boolean;
  children: ReactNode;
}) {
  return (
    <CockpitScreen
      id={id}
      title={title}
      subtitle={subtitle}
      controls={controls}
      footer={footer}
      singleScreen={singleScreen}
    >
      {children}
    </CockpitScreen>
  );
}

export function Panel({
  title,
  note,
  extra,
  icon,
  children,
  id,
  noPad,
  className,
}: {
  title: string;
  note?: string;
  extra?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  id?: string;
  noPad?: boolean;
  className?: string;
}) {
  return (
    <TechPanel
      id={id}
      title={title}
      note={note}
      extra={extra}
      icon={icon}
      noPad={noPad}
      className={className}
    >
      {children}
    </TechPanel>
  );
}

export function Loading({
  error,
  retry,
  label = '重试',
  busy,
}: {
  error?: string;
  retry: () => void;
  label?: string;
  busy?: boolean;
}) {
  return error ? (
    <Alert
      role="alert"
      type="error"
      title={error}
      action={
        <Button loading={busy} onClick={retry}>
          {label}
        </Button>
      }
    />
  ) : (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 280 }}
    >
      <Spin size="large" />
    </div>
  );
}

export function AmountMap({
  onSelect,
  onSelectName,
  rows,
  label,
  unit,
  height,
}: {
  onSelect?: (id: string) => void;
  onSelectName?: (name: string) => void;
  rows: RegionValue[];
  label: string;
  bands?: { below: number; label: string; color: string }[];
  unit: string;
  height?: number | string;
  legendTitle?: string;
}) {
  const missing = rows.filter((r) => !r.adcode);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <RegionMap
        onSelect={onSelect}
        onSelectName={onSelectName}
        code="100000"
        label={label}
        unit={unit}
        height={height}
        rows={rows.filter((r) => r.adcode)}
      />
      {missing.length > 0 && (
        <div style={{ fontSize: 12, color: '#94A3B8', padding: '4px 8px 0' }}>
          未上图归属：{missing.map((r) => r.name + ' ' + r.detail).join('、')}
        </div>
      )}
    </div>
  );
}
