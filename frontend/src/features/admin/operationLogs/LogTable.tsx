import { Button, Descriptions, Table, type TableColumnsType } from 'antd';
import { useMemo } from 'react';
import { StatusTag } from '../../../shared/ui/OverlayShell';
import { TableActionCell } from '../../../shared/ui/TableActionCell';
import { actions, modules, results, type LogDetail, type LogRow } from './types';
import { historyText } from './history';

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
  ['资源类型', 160, (row) => row.resourceLabel || row.resourceType],
  ['目标对象 / 业务编号', 230, (row) => row.targetLabel],
  ['操作结果', 95, (row) => results[row.result]],
  ['操作摘要', 300, (row) => row.displaySummary || row.summary || row.eventType],
  ['事件 ID', 320, (row) => row.id],
  ['业务记录 ID', 320, (row) => row.resourceId],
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
            value(row) || '未记录'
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
                label: '查询',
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
          'aria-label': row.displaySummary || row.summary || row.eventType,
        })}
      />
    </div>
  );
}

const jsonStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const;

export function LogDetails({ data, onRetry }: { data: LogDetail; onRetry: () => void }) {
  const metadata = [
    ...fields.map(([title, , value]) => [title, value(data)] as const),
    ['请求 ID', data.requestId],
    ['原始事件码', data.eventType],
    ['资源类型码', data.resourceType],
    ['操作人 ID', data.actorId],
  ] as const;
  return (
    <>
      <section data-testid="operation-logs-history">
        <h3>本次操作记录</h3>
        <Descriptions
          bordered
          size="small"
          column={1}
          styles={{ label: { width: 150 }, content: { overflowWrap: 'anywhere' } }}
          items={metadata.map(([label, value]) => ({
            key: label,
            label,
            children: value || '未记录',
          }))}
        />
        <h4>脱敏参数与变更摘要</h4>
        <p>仅展示操作当时记录的信息，缺失的历史值标为“未记录”。</p>
        <pre data-testid="operation-logs-detail-json" style={jsonStyle}>
          {historyText(data.detail)}
        </pre>
      </section>
      <section data-testid="operation-logs-current">
        <h3>当前业务详情</h3>
        {data.lookupFailed ? (
          <p role="alert">
            当前业务详情加载失败。{' '}
            <Button data-testid="operation-logs-retry-btn" onClick={onRetry}>
              重试
            </Button>
          </p>
        ) : (
          data.currentRecords.length === 0 && <p>当前业务详情不可用</p>
        )}
        {data.currentRecords.length > 0 && <p>仅展示查询时有权查看的最新数据。</p>}
        {data.currentRecords.map((record) => (
          <article
            key={record.resourceType + ':' + record.resourceId}
            data-testid="operation-logs-current-record"
          >
            <h4>
              {record.resourceType === data.resourceType ? data.resourceLabel : record.resourceType}{' '}
              · 业务记录 ID {record.resourceId}
            </h4>
            <pre style={jsonStyle}>{JSON.stringify(record.data, null, 2)}</pre>
          </article>
        ))}
      </section>
    </>
  );
}
