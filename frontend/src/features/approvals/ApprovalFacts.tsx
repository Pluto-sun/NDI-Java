import { Button } from 'antd';

import { Link } from 'react-router-dom';
import type { ApprovalSummary, ProjectDocument } from '../../shared/types';
import { amount, dateTime } from '../../shared/ui/format';

import { Descriptions, Timeline } from 'antd';
export function ApprovalFacts({
  item,
  evidence,
  openEvidence,
  status,
}: {
  item: ApprovalSummary;
  evidence: ProjectDocument | null;
  openEvidence: () => Promise<void>;
  status: string;
}) {
  return (
    <>
      <Descriptions column={2} bordered size="small">
        <Descriptions.Item label="项目">
          <Link className="secondary-button compact-button" to={`/opportunities/${item.projectId}`}>
            {item.originalProjectName}
          </Link>
        </Descriptions.Item>
        <Descriptions.Item label="提交时间 / 截止时间">
          {dateTime(item.submittedAt)} / {dateTime(item.dueAt)}
        </Descriptions.Item>
        {item.proposedProjectName && !item.fieldChanges?.length && (
          <Descriptions.Item label="新名称">{item.proposedProjectName}</Descriptions.Item>
        )}
        {item.proposedTotalAmount != null && !item.fieldChanges?.length && (
          <Descriptions.Item label="调整后总金额">
            {amount(item.proposedTotalAmount)} 万元
          </Descriptions.Item>
        )}
        {item.proposedContractNo && (
          <Descriptions.Item label="合同编号">{item.proposedContractNo}</Descriptions.Item>
        )}
        {item.proposedSignedAmount != null && (
          <Descriptions.Item label="签约金额">
            {amount(item.proposedSignedAmount)} 万元
          </Descriptions.Item>
        )}
        {item.proposedPlannedBidMonth && (
          <Descriptions.Item label="拟招标月份">
            {item.proposedPlannedBidMonth.slice(0, 7)}
          </Descriptions.Item>
        )}
        {item.stageOccurredAt && (
          <Descriptions.Item label="阶段发生日期">
            {new Date(item.stageOccurredAt).toLocaleDateString('zh-CN', {
              timeZone: 'Asia/Shanghai',
            })}
          </Descriptions.Item>
        )}
        {item.evidenceDocumentId && (
          <Descriptions.Item label="阶段材料">
            {evidence ? (
              <Button htmlType="button" type="link" onClick={() => void openEvidence()}>
                {evidence.originalName}（查看）
              </Button>
            ) : (
              '材料暂不可用'
            )}
          </Descriptions.Item>
        )}
        {item.changeReason && (
          <Descriptions.Item label="变更原因">{item.changeReason}</Descriptions.Item>
        )}
        {item.reviewOpinion && (
          <Descriptions.Item label="审核意见">{item.reviewOpinion}</Descriptions.Item>
        )}
      </Descriptions>
      <Timeline
        style={{ marginTop: 20 }}
        items={[
          { content: '提交申请 · ' + dateTime(item.submittedAt) },
          {
            content: status + (item.status === 'PENDING' ? ' · 截止 ' + dateTime(item.dueAt) : ''),
          },
        ]}
      />
    </>
  );
}
