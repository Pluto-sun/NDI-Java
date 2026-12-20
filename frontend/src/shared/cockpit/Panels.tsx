import type { ReactNode } from 'react';
import { Alert, Button, Card, Flex, Spin, Typography, Badge } from 'antd';
import { Cockpit } from './Cockpit';
import { RegionMap, type RegionValue } from './RegionMap';

export function Board({
  id,
  title,
  controls,
  children,
}: {
  id: string;
  title: string;
  controls: ReactNode;
  children: ReactNode;
}) {
  return (
    <main data-testid={id} aria-label={title}>
      <Cockpit>
        <Flex align="center" justify="space-between" wrap gap={12}>
          <Typography.Title level={1} style={{ fontSize: 24, margin: 0 }}>
            {title}
          </Typography.Title>
          {controls}
        </Flex>
        {children}
      </Cockpit>
    </main>
  );
}
export function Panel({
  title,
  note,
  children,
  id,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} aria-label={title} style={{ minWidth: 0 }}>
      <Card size="small" title={title} extra={note}>
        {children}
      </Card>
    </section>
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
    <Spin />
  );
}
export function AmountMap({
  rows,
  label,
  bands,
  unit,
}: {
  rows: RegionValue[];
  label: string;
  bands: { below: number; label: string; color: string }[];
  unit: string;
}) {
  const palette = rows.some((r) => r.value < 0)
    ? [{ below: 0, label: '负值（冲减）', color: '#7195bc' }, ...bands]
    : bands;
  const missing = rows.filter((r) => !r.adcode);
  return (
    <>
      <RegionMap
        code="100000"
        label={label}
        unit={unit}
        rows={rows
          .filter((r) => r.adcode)
          .map((r) => ({ ...r, color: palette.find((b) => r.value < b.below)?.color }))}
      />
      <Flex gap={16} wrap>
        累计计收金额（{unit}）
        {palette.map((b) => (
          <Badge key={b.label} color={b.color} text={b.label} />
        ))}
      </Flex>
      {missing.length > 0 && (
        <div>未上图归属：{missing.map((r) => r.name + ' ' + r.detail).join('、')}</div>
      )}
    </>
  );
}
