import { Alert, Button, Card, Empty, Space, Table, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useEffect, useState } from 'react';
import type { Page } from '../../shared/api/http';
import { dateTime } from '../../shared/ui/format';
import { ListPagination } from '../../shared/ui/ListPagination';
import { projectsApi } from '../../shared/projects/api';
import type { ProjectOperationAudit } from '../../shared/projects/types';

const COLUMNS: TableColumnsType<ProjectOperationAudit> = [
  {
    title: '时间',
    dataIndex: 'occurredAt',
    key: 'occurredAt',
    width: 170,
    render: (value: string) => (
      <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
        {dateTime(value)}
      </span>
    ),
  },
  {
    title: '操作',
    dataIndex: 'summary',
    key: 'summary',
  },
  {
    title: '操作人',
    dataIndex: 'operatorName',
    key: 'operatorName',
    width: 120,
  },
];

/** 与待办、正式变更和督办链路分别展示，避免把待审操作误读成主档生效。 */
export function ProjectOperationAuditPanel({
  projectId,
  revision,
}: {
  projectId: string;
  revision: number;
}) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Page<ProjectOperationAudit> | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    projectsApi
      .operationAudit(projectId, page)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '操作审计加载失败');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, page, revision, retry]);

  return (
    <Card
      size="small"
      variant="outlined"
      aria-label="项目操作审计"
      title={<span style={{ fontSize: 14, fontWeight: 600 }}>项目操作审计</span>}
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="vertical" size={10} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          记录创建、进展、资料维护及审批操作；提交申请、驳回和撤销不代表正式项目变更。
        </Typography.Text>
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button size="small" onClick={() => setRetry((value) => value + 1)}>
                重试操作审计
              </Button>
            }
          />
        )}
        <Table<ProjectOperationAudit>
          size="small"
          rowKey="id"
          loading={busy}
          columns={COLUMNS}
          dataSource={result?.items ?? []}
          pagination={false}
          aria-label="项目操作记录"
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无操作审计记录" />
            ),
          }}
        />
        {(result?.totalPages ?? 0) > 1 && (
          <ListPagination
            label="操作审计"
            page={page}
            totalPages={result?.totalPages ?? 0}
            totalElements={result?.totalElements ?? 0}
            onPageChange={setPage}
          />
        )}
      </Space>
    </Card>
  );
}
