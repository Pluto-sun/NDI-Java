import { Checkbox, Table } from 'antd';

export interface Row {
  key: string;
  sourceRow: number;
  province: string;
  agent: string;
  month: string;
  amount: string;
  screenshot: boolean;
  status: 'READY' | 'FAILED' | 'SKIPPED';
  message: string;
  warning: string;
}
export const labels = { READY: '通过', FAILED: '失败', SKIPPED: '跳过' };
export function TokenPreviewTable({
  rows,
  busy,
  selected,
  setSelected,
}: {
  rows: Row[];
  busy: boolean;
  selected: string[];
  setSelected: (keys: string[]) => void;
}) {
  return (
    <Table<Row>
      aria-label="月度 Token 预检结果"
      size="small"
      pagination={false}
      rowKey="key"
      dataSource={rows}
      tableLayout="fixed"
      columns={[
        {
          title: '选中',
          key: 'select',
          render: (_, row) => (
            <Checkbox
              aria-label={`第 ${row.sourceRow} 行 ${row.month}`}
              disabled={busy || row.status !== 'READY'}
              checked={selected.includes(row.key)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, row.key]
                    : selected.filter((key) => key !== row.key),
                )
              }
            />
          ),
        },
        { title: 'Excel 行', dataIndex: 'sourceRow' },
        {
          title: '省分 / 智能体',
          key: 'agent',
          render: (_, row) => [row.province, row.agent].filter(Boolean).join(' / ') || '—',
        },
        { title: '月份', dataIndex: 'month' },
        { title: '用量（万）', dataIndex: 'amount', render: (v) => v || '—' },
        { title: '截图', dataIndex: 'screenshot', render: (v) => (v ? '有' : '—') },
        {
          title: '预检结果',
          key: 'status',
          render: (_, row) => (
            <>
              {labels[row.status]} · {row.message}
              {row.warning && <div>{row.warning}</div>}
            </>
          ),
        },
      ]}
    />
  );
}
