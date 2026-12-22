import { Table } from 'antd';

import { Link, useLocation } from 'react-router-dom';
import type { ApprovalSummary, ApprovalTask, ReferenceData } from '../../shared/types';
import { dateTime } from '../../shared/ui/format';

import { changeLabels, statusLabels } from './approvalLabels';
export function ApprovalTable({
  inbox,
  items,
  summaries,
  reference,
}: {
  inbox: boolean;
  items: ApprovalTask[];
  summaries: ApprovalSummary[];
  reference: ReferenceData;
}) {
  const { search } = useLocation();
  const label = (code: string | null) =>
    reference.stages.find((item) => item.code === code)?.label ?? code ?? '—';
  return inbox ? (
    <Table
      sticky
      size="small"
      style={{ minHeight: 320, fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: '暂无申请' }}
      rowKey={(item) => item.requestId}
      dataSource={items}
      columns={[
        {
          title: '项目与申请',
          key: '项目与申请',
          render: (_, item) => (
            <>
              <strong>{item.projectName}</strong>
              <small className="table-subtitle">
                {item.requestType === 'STAGE_ADVANCEMENT' ? '阶段推进' : '重大变更'}
              </small>
            </>
          ),
        },
        {
          title: '阶段',
          key: '阶段',
          render: (_, item) => (
            <>
              {item.targetStageCode
                ? `${label(item.fromStageCode)} → ${label(item.targetStageCode)}`
                : `${label(item.fromStageCode)}（阶段不变）`}
            </>
          ),
        },
        {
          title: '提交时间',
          key: '提交时间',
          render: (_, item) => <>{dateTime(item.submittedAt)}</>,
        },
        {
          title: '截止时间',
          key: '截止时间',
          render: (_, item) => (
            <>
              {dateTime(item.dueAt)}
              {item.overdue && <span className="overdue">已逾期</span>}
            </>
          ),
        },
        {
          title: '操作',
          key: '操作',
          width: 72,
          fixed: 'right',
          render: (_, item) => (
            <>
              <Link
                className="secondary-button compact-button"
                to={{ pathname: `/approvals/${item.requestId}`, search }}
              >
                查看并处理
              </Link>
            </>
          ),
        },
      ]}
    />
  ) : (
    <Table
      sticky
      size="small"
      style={{ minHeight: 320, fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: '暂无申请' }}
      rowKey={(item) => item.id}
      dataSource={summaries}
      columns={[
        {
          title: '项目与申请',
          key: '项目与申请',
          render: (_, item) => (
            <>
              <Link className="table-link" to={`/projects/${item.projectId}`}>
                {item.originalProjectName}
              </Link>
              <small className="table-subtitle">
                {item.requestType === 'STAGE_ADVANCEMENT'
                  ? '阶段推进'
                  : (changeLabels[item.changeType!] ?? '重大变更')}
              </small>
            </>
          ),
        },
        {
          title: '阶段',
          key: '阶段',
          render: (_, item) => (
            <>
              {item.targetStageCode
                ? `${label(item.fromStageCode)} → ${label(item.targetStageCode)}`
                : label(item.fromStageCode)}
            </>
          ),
        },
        {
          title: '提交时间',
          key: '提交时间',
          render: (_, item) => <>{dateTime(item.submittedAt)}</>,
        },
        {
          title: '状态',
          key: '状态',
          render: (_, item) => (
            <>
              <span className={`message-state message-state-${item.status.toLowerCase()}`}>
                {statusLabels[item.status]}
              </span>
              {item.reviewOpinion && <small className="table-subtitle">{item.reviewOpinion}</small>}
            </>
          ),
        },
        {
          title: '操作',
          key: '操作',
          width: 72,
          fixed: 'right',
          render: (_, item) => (
            <>
              <Link
                className="secondary-button compact-button"
                to={{ pathname: `/approvals/${item.id}`, search }}
              >
                查看申请
              </Link>
            </>
          ),
        },
      ]}
    />
  );
}
