import { pageAmount } from '../../shared/ui/ledgerState';
/** Only additive fields from the displayed page; token history is not in the list response. */
export function CapabilitySummary({
  rows,
  fields,
}: {
  rows: { fields: Record<string, string> }[];
  fields: Record<string, string>;
}) {
  if (!rows.length || !Object.keys(fields).length) return null;
  return (
    <span data-testid="capability-page-summary">
      本页合计（当前筛选，本页 {rows.length} 条）
      {Object.entries(fields).map(([field, unit]) => (
        <span key={field} style={{ marginLeft: 16, whiteSpace: 'nowrap' }}>
          {field}：{pageAmount(rows.map((row) => row.fields[field]))} {unit}
        </span>
      ))}
    </span>
  );
}
