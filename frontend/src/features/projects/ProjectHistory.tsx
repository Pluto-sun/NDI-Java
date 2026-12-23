import { projectStageLabel } from '../../shared/projects/stageMeta';
import { Alert, Button, Card, Empty, Space, Table, Tag, Timeline, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Page } from '../../shared/api/http';
import { dateTime, previousBusinessMonth } from '../../shared/ui/format';
import { ListPagination } from '../../shared/ui/ListPagination';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { projectsApi } from '../../shared/projects/api';
import type {
  ApprovalSummary,
  MonthlyRevision,
  ProjectUser,
  ReferenceData,
} from '../../shared/projects/types';

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: '待审批', color: 'processing' },
  APPROVED: { label: '已通过', color: 'success' },
  REJECTED: { label: '已驳回', color: 'error' },
  WITHDRAWN: { label: '已撤销', color: 'default' },
  CONFLICT: { label: '数据冲突', color: 'warning' },
};

const CATEGORY_KEYS = ['network', 'gewu', 'bigData', 'wangwu'] as const;
const CATEGORY_LABELS: Record<(typeof CATEGORY_KEYS)[number], string> = {
  network: '网络化',
  gewu: '格物',
  bigData: '大数据',
  wangwu: '万悟',
};

function hasCategoryChanges(item: MonthlyRevision) {
  return (
    !!item.beforeCategories &&
    !!item.afterCategories &&
    CATEGORY_KEYS.some((key) => item.beforeCategories![key] !== item.afterCategories![key])
  );
}

export function ProjectHistory({
  projectId,
  me,
  reference,
}: {
  projectId: string;
  me: ProjectUser;
  reference: ReferenceData;
}) {
  const [page, setPage] = useState(0);
  const [approvals, setApprovals] = useState<Page<ApprovalSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(previousBusinessMonth);
  const [revisions, setRevisions] = useState<MonthlyRevision[] | null>(null);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionError, setRevisionError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    projectsApi
      .projectApprovals(projectId, page)
      .then((requests) => {
        if (active) {
          setApprovals(requests);
          setError('');
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '历史记录加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, page]);

  const stageLabel = (code: string | null) => projectStageLabel(code, reference.stages);

  async function loadRevisions() {
    setRevisionError('');
    setRevisions(null);
    setRevisionLoading(true);
    try {
      setRevisions(await projectsApi.monthlyRevisions(projectId, month));
    } catch (cause) {
      setRevisionError(cause instanceof Error ? cause.message : '快照修订加载失败');
    } finally {
      setRevisionLoading(false);
    }
  }

  const approvalColumns: TableColumnsType<ApprovalSummary> = [
    {
      title: '申请',
      key: 'requestType',
      render: (_val, item) => (
        <div>
          <div>
            {String(item.requestType) === 'CONVERSION'
              ? '转正式项目'
              : item.requestType === 'STAGE_ADVANCEMENT'
                ? '阶段推进'
                : '重大变更'}
          </div>
          {item.changeReason && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {item.changeReason}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: '阶段',
      key: 'stage',
      width: 180,
      render: (_val, item) => (
        <>
          {stageLabel(item.fromStageCode)}
          {item.targetStageCode && ` → ${stageLabel(item.targetStageCode)}`}
        </>
      ),
    },
    {
      title: '状态',
      key: 'status',
      width: 140,
      render: (_val, item) => {
        const meta = STATUS_META[item.status] ?? { label: item.status, color: 'default' };
        return (
          <div>
            <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
              {meta.label}
            </Tag>
            {item.reviewOpinion && (
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {item.reviewOpinion}
                </Typography.Text>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: '发起时间',
      dataIndex: 'submittedAt',
      key: 'submittedAt',
      width: 168,
      render: (value: string) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {dateTime(value)}
        </span>
      ),
    },
    {
      title: '详情',
      key: 'action',
      width: 96,
      render: (_val, item) =>
        [item.initiatorId, item.approverId].includes(me.id) ? (
          <Link to={`/approvals/${item.id}`}>查看申请</Link>
        ) : (
          '-'
        ),
    },
  ];

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>审批申请</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 10 }} />}
        <Table<ApprovalSummary>
          size="small"
          rowKey="id"
          loading={loading}
          columns={approvalColumns}
          dataSource={approvals?.items ?? []}
          pagination={false}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无审批申请" />,
          }}
        />
        {(approvals?.totalPages ?? 0) > 1 && (
          <ListPagination
            label="项目历史"
            page={page}
            totalPages={approvals?.totalPages ?? 0}
            totalElements={approvals?.totalElements ?? 0}
            onPageChange={setPage}
          />
        )}
      </Card>

      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>月末快照修订</span>}
        style={{ borderColor: '#EAECEF' }}
      >
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          <Typography.Text type="secondary">
            历史月份仅在快照生成后可查询。审批跨月通过时，相关项目的历史数字可能被修订。
          </Typography.Text>
          <Space orientation="horizontal" size={8} wrap>
            <span>月份：</span>
            <div style={{ width: 160 }}>
              <MonthPicker aria-label="月份" value={month} onChange={setMonth} />
            </div>
            <Button
              disabled={!month}
              loading={revisionLoading}
              onClick={() => void loadRevisions()}
            >
              查询修订
            </Button>
          </Space>
          {revisionError && <Alert type="error" showIcon title={revisionError} />}
          {revisions &&
            (revisions.length > 0 ? (
              <Timeline
                items={revisions.map((item) => ({
                  key: item.revisionNo,
                  content: (
                    <Space orientation="vertical" size={4} style={{ width: '100%' }}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {dateTime(item.revisedAt)} · 第 {item.revisionNo} 次修订
                      </Typography.Text>
                      <Typography.Text strong>{item.reason}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {item.beforeStageCode &&
                          item.afterStageCode &&
                          `阶段：${stageLabel(item.beforeStageCode)} → ${stageLabel(item.afterStageCode)}；`}
                        {item.beforeIndustryCode &&
                          item.afterIndustryCode &&
                          `行业：${item.beforeIndustryCode} → ${item.afterIndustryCode}；`}
                        {item.beforeTotalAmount != null &&
                          item.afterTotalAmount != null &&
                          `金额：${item.beforeTotalAmount} → ${item.afterTotalAmount} 万元`}
                      </Typography.Text>
                      {hasCategoryChanges(item) && (
                        <Table
                          size="small"
                          pagination={false}
                          aria-label="分类金额修订对照"
                          rowKey="code"
                          dataSource={CATEGORY_KEYS.filter(
                            (code) => item.beforeCategories![code] !== item.afterCategories![code],
                          ).map((code) => ({
                            code,
                            label: CATEGORY_LABELS[code],
                            before: item.beforeCategories![code],
                            after: item.afterCategories![code],
                          }))}
                          columns={[
                            { title: '分类', dataIndex: 'label', key: 'label' },
                            {
                              title: '修订前（万元）',
                              dataIndex: 'before',
                              key: 'before',
                              align: 'right',
                              render: (val: number) => <span className="tabular-nums">{val}</span>,
                            },
                            {
                              title: '修订后（万元）',
                              dataIndex: 'after',
                              key: 'after',
                              align: 'right',
                              render: (val: number) => <span className="tabular-nums">{val}</span>,
                            },
                          ]}
                        />
                      )}
                    </Space>
                  ),
                }))}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="该月份没有修订记录" />
            ))}
        </Space>
      </Card>
    </Space>
  );
}
