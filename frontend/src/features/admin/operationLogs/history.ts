export function historyText(detail: Record<string, unknown> | null): string {
  if (!detail || Object.keys(detail).length === 0) return '未记录';
  return JSON.stringify(
    detail,
    (_, value: unknown) =>
      value == null || (typeof value === 'string' && !value.trim()) ? '未记录' : value,
    2,
  );
}
