import { Descriptions, Table, type TableColumnsType } from 'antd';
import { useMemo } from 'react';
import { StatusTag } from '../../../shared/ui/OverlayShell';
import { TableActionCell } from '../../../shared/ui/TableActionCell';
import { actions, modules, results, type LogDetail, type LogRow } from './types';

const formatTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
});
const fields: [string, number, (row: LogRow) => string | null][] = [
  ['操作时间', 175, (row) => formatTime.format(new Date(row.occurredAt))],
  [
    '操作人',
    230,
    (row) => [row.actorName, row.actorLogin, row.actorRoles].filter(Boolean).join(' · '),
  ],
  ['所属模块', 135, (row) => modules[row.module]],
  ['操作类型', 100, (row) => actions[row.actionType]],
  ['目标对象 / 业务编号', 230, (row) => row.targetLabel],
  ['操作结果', 95, (row) => results[row.result]],
  ['操作摘要', 300, (row) => row.summary],
  ['客户端 IP', 165, (row) => row.clientIp],
];
export function LogTable({
  rows,
  loading,
  onView,
}: {
  rows: LogRow[];
  loading: boolean;
  onView: (id: string) => void;
}) {
  const columns = useMemo<TableColumnsType<LogRow>>(
    () => [
      ...fields.map(([title, width, value]) => ({
        key: title,
        title,
        width,
        ellipsis: true,
        render: (_: unknown, row: LogRow) =>
          title === '操作结果' ? (
            <StatusTag tone={row.result === 'SUCCESS' ? 'success' : 'error'}>
              {value(row)}
            </StatusTag>
          ) : (
            value(row) || '—'
          ),
      })),
      {
        key: 'actions',
        title: '操作',
        width: 100,
        fixed: 'right',
        render: (_, row) => (
          <TableActionCell
            items={[
              {
                key: 'view',
                label: '查看详情',
                'data-testid': 'operation-logs-view-btn',
                onClick: () => onView(row.id),
              },
            ]}
          />
        ),
      },
    ],
    [onView],
  );
  return (
    <div style={{ minHeight: 320 }} data-testid="operation-logs-table-region">
      <Table<LogRow>
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={false}
        scroll={{ x: 'max-content' }}
        onRow={(row) => ({
          'data-testid': 'operation-logs-row-' + row.id,
          'aria-label': row.summary,
        })}
      />
    </div>
  );
}

export function LogDetails({ data }: { data: LogDetail }) {
  const metadata = [
    ...fields.map(([title, , value]) => [title, value(data)]),
    ['事件 ID', data.id],
    ['请求 ID', data.requestId],
    ['原始事件码', data.eventType],
    ['资源类型', data.resourceType],
    ['资源标识', data.resourceId],
    ['操作人 ID', data.actorId],
  ];
  return (
    <>
      <Descriptions
        bordered
        size="small"
        column={1}
        styles={{ label: { width: 150 }, content: { overflowWrap: 'anywhere' } }}
        items={metadata.map(([label, value]) => ({
          key: label ?? '',
          label,
          children: value || '—',
        }))}
      />
      <h3>脱敏参数与变更摘要</h3>
      <pre
        data-testid="operation-logs-detail-json"
        style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
      >
        {JSON.stringify(data.detail, null, 2)}
      </pre>
    </>
  );
}
