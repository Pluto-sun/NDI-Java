import { Button, Card, Descriptions, Empty, Space, Tag, Timeline, Typography } from 'antd';
import { dateTime } from '../../../shared/ui/format';
import {
  money,
  statusLabels,
  type Approval,
  type History,
  type Recognition,
  type Reference,
} from '../api';
import { revenueText } from '../../../shared/revenue/format';
import { SourceChange } from '../RevenueSourceForm';
import { integratedAreaName } from '../sourceOptions';

export function detailText(value: string | number | null | undefined) {
  const text = revenueText(value);
  return text === '--' ? '-' : text;
}

export function detailMoney(value: string | number | null | undefined) {
  const text = money(value);
  return text === '--' ? '-' : text;
}

const REQUEST_STATUS_COLORS: Record<string, string> = {
  PENDING: 'processing',
  APPROVED: 'success',
  REJECTED: 'error',
  WITHDRAWN: 'default',
};

export function RecognitionDescriptions({
  value,
  reference,
}: {
  value: Recognition | null;
  reference: Reference;
}) {
  if (!value) {
    return <Typography.Text type="secondary">尚无生效认定</Typography.Text>;
  }
  return (
    <Descriptions
      size="small"
      bordered
      column={2}
      items={[
        {
          key: 'amount',
          label: '认定金额（元）',
          children: (
            <Typography.Text strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
              {detailMoney(value.amount)}
            </Typography.Text>
          ),
        },
        {
          key: 'reportedProjectName',
          label: '通报项目名称',
          children: detailText(value.reportedProjectName),
        },
        {
          key: 'projectStatus',
          label: '项目状态',
          children: detailText(value.projectStatus),
        },
        {
          key: 'integratedProvince',
          label: '对应省分（集成）',
          children: detailText(integratedAreaName(value, reference)),
        },
      ]}
    />
  );
}

export function RevenueRequestsSection({
  requests,
  reference,
  currentUserId,
  canApprove,
  onOpenDecision,
}: {
  requests: Approval[];
  reference: Reference;
  currentUserId: string;
  canApprove: boolean;
  onOpenDecision: (request: Approval, kind: string) => void;
}) {
  if (requests.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无审核申请" />;
  }

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      {requests.map((request) => (
        <Card
          key={request.id}
          size="small"
          variant="outlined"
          title={
            <Space orientation="horizontal" size={8} wrap>
              <Typography.Text strong>
                {request.requestType === 'SOURCE_CHANGE' ? '来源修改' : '认定'}
              </Typography.Text>
              <Tag
                color={REQUEST_STATUS_COLORS[request.status] ?? 'default'}
                style={{ marginInlineEnd: 0 }}
              >
                {statusLabels[request.status] ?? request.status}
              </Tag>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {request.initiatorName} → {request.approverName}
              </Typography.Text>
            </Space>
          }
          extra={
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              提交时间 {dateTime(request.createdAt)}
            </Typography.Text>
          }
        >
          <Space orientation="vertical" size={10} style={{ width: '100%' }}>
            {request.requestType === 'SOURCE_CHANGE' ? (
              <SourceChange
                before={request.beforeSource ?? {}}
                after={request.proposedSource ?? {}}
              />
            ) : (
              <RecognitionDescriptions value={request.proposed} reference={reference} />
            )}
            {request.opinion && (
              <Typography.Paragraph style={{ margin: 0 }}>
                <Typography.Text type="secondary">审核意见：</Typography.Text>
                {request.opinion}
              </Typography.Paragraph>
            )}
            {request.status === 'PENDING' && (
              <Space orientation="horizontal" size={8}>
                {request.initiatorId === currentUserId && (
                  <Button size="small" onClick={() => onOpenDecision(request, 'WITHDRAWN')}>
                    撤销申请
                  </Button>
                )}
                {request.approverId === currentUserId && canApprove && (
                  <>
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => onOpenDecision(request, 'APPROVED')}
                    >
                      通过
                    </Button>
                    <Button size="small" danger onClick={() => onOpenDecision(request, 'REJECTED')}>
                      驳回
                    </Button>
                  </>
                )}
              </Space>
            )}
          </Space>
        </Card>
      ))}
    </Space>
  );
}

export function RevenueHistorySection({
  history,
  reference,
}: {
  history: History[];
  reference: Reference;
}) {
  if (history.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无生效历史" />;
  }

  return (
    <Timeline
      items={history.map((item) => ({
        key: item.id,
        color: '#D61F26',
        children: (
          <Card
            size="small"
            variant="outlined"
            title={
              <Space orientation="horizontal" size={8}>
                <Typography.Text strong>{item.actorName}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {dateTime(item.occurredAt)}
                </Typography.Text>
              </Space>
            }
          >
            <Space orientation="vertical" size={8} style={{ width: '100%' }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                修改前
              </Typography.Text>
              <RecognitionDescriptions value={item.beforeValue} reference={reference} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                生效后
              </Typography.Text>
              <RecognitionDescriptions value={item.afterValue} reference={reference} />
            </Space>
          </Card>
        ),
      }))}
    />
  );
}
