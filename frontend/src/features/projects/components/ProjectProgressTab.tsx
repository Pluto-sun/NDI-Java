import { projectStageLabel } from '../../../shared/projects/stageMeta';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Form,
  Input,
  Row,
  Space,
  Timeline,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { businessDate, dateTime } from '../../../shared/ui/format';
import type { ProgressDraft } from '../hooks/useProjectDetail';
import type {
  ProjectMilestone,
  ProjectProgress,
  ReferenceData,
} from '../../../shared/projects/types';

function toDayjs(value: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dayjs(value, 'YYYY-MM-DD') : null;
}

export function ProjectProgressTab({
  reference,
  terminated,
  canProgress,
  progress,
  milestones,
  draft,
  correcting,
  saving,
  onChangeDraft,
  onAppend,
  onStartCorrect,
  onCancelCorrect,
}: {
  reference: ReferenceData;
  terminated: boolean;
  canProgress: boolean;
  progress: ProjectProgress[];
  milestones: ProjectMilestone[];
  draft: ProgressDraft;
  correcting: ProjectProgress | null;
  saving: boolean;
  onChangeDraft: (next: ProgressDraft) => void;
  onAppend: () => void;
  onStartCorrect: (item: ProjectProgress, fallbackDate: string) => void;
  onCancelCorrect: () => void;
}) {
  const stageLabel = (code: string) => projectStageLabel(code, reference.stages);

  return (
    <Row gutter={[12, 12]}>
      <Col span={14}>
        <Card
          size="small"
          variant="outlined"
          title={<span style={{ fontSize: 14, fontWeight: 600 }}>项目进展</span>}
          style={{ borderColor: '#EAECEF' }}
        >
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            {canProgress && (
              <Form layout="vertical" size="small" onFinish={onAppend}>
                {correcting && (
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 10 }}
                    title={`正在更正 ${dateTime(correcting.occurredAt)} 的进展。原记录保留，新记录会关联原记录。`}
                    action={
                      <Button size="small" type="link" onClick={onCancelCorrect}>
                        取消更正
                      </Button>
                    }
                  />
                )}
                <Form.Item label="进展内容" required style={{ marginBottom: 8 }}>
                  <Input.TextArea
                    rows={3}
                    value={draft.content}
                    onChange={(event) => onChangeDraft({ ...draft, content: event.target.value })}
                  />
                </Form.Item>
                <Form.Item label="下一步动作" required style={{ marginBottom: 8 }}>
                  <Input.TextArea
                    rows={2}
                    value={draft.nextAction}
                    onChange={(event) =>
                      onChangeDraft({ ...draft, nextAction: event.target.value })
                    }
                  />
                </Form.Item>
                <Row gutter={8}>
                  <Col span={8}>
                    <Form.Item label="进展发生日期（选填）" style={{ marginBottom: 8 }}>
                      <DatePicker
                        style={{ width: '100%' }}
                        value={toDayjs(draft.progressDate)}
                        onChange={(val) =>
                          onChangeDraft({
                            ...draft,
                            progressDate: val ? val.format('YYYY-MM-DD') : '',
                          })
                        }
                      />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item label="负责人（选填）" style={{ marginBottom: 8 }}>
                      <Input
                        maxLength={100}
                        value={draft.ownerName}
                        onChange={(event) =>
                          onChangeDraft({ ...draft, ownerName: event.target.value })
                        }
                      />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item label="计划完成日期（选填）" style={{ marginBottom: 8 }}>
                      <DatePicker
                        style={{ width: '100%' }}
                        value={toDayjs(draft.dueDate)}
                        onChange={(val) =>
                          onChangeDraft({
                            ...draft,
                            dueDate: val ? val.format('YYYY-MM-DD') : '',
                          })
                        }
                      />
                    </Form.Item>
                  </Col>
                </Row>
                <Typography.Text
                  type="secondary"
                  style={{ display: 'block', fontSize: 12, marginBottom: 8 }}
                >
                  发生日期不填则按提交当天记录；记录写入时间另行保留。
                </Typography.Text>
                <Button type="primary" htmlType="submit" loading={saving} disabled={saving}>
                  {saving ? '保存中…' : correcting ? '提交更正' : '追加进展'}
                </Button>
              </Form>
            )}

            {terminated && <Alert type="info" showIcon title="项目已终止，历史进展只读。" />}

            {progress.length > 0 ? (
              <Timeline
                items={progress.map((item) => ({
                  key: item.id,
                  content: (
                    <Space orientation="vertical" size={2} style={{ width: '100%' }}>
                      <Space orientation="horizontal" size={8} wrap>
                        <Typography.Text strong className="tabular-nums">
                          进展日期：{item.progressDate ?? businessDate(item.occurredAt)}
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          记录于 {dateTime(item.occurredAt)}
                        </Typography.Text>
                        {canProgress && (
                          <Button
                            type="link"
                            size="small"
                            style={{ paddingInline: 0 }}
                            onClick={() => onStartCorrect(item, businessDate(item.occurredAt))}
                          >
                            更正此条
                          </Button>
                        )}
                      </Space>
                      <Typography.Paragraph style={{ marginBottom: 2 }}>
                        {item.progressContent}
                      </Typography.Paragraph>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        下一步：{item.nextAction}
                      </Typography.Text>
                      {(item.ownerName || item.dueDate) && (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {item.ownerName && `负责人：${item.ownerName}`}
                          {item.ownerName && item.dueDate && ' · '}
                          {item.dueDate && `计划完成：${item.dueDate}`}
                        </Typography.Text>
                      )}
                      {item.correctsProgressId && (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          更正记录，关联原进展 {item.correctsProgressId}
                        </Typography.Text>
                      )}
                    </Space>
                  ),
                }))}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无进展" />
            )}
          </Space>
        </Card>
      </Col>

      <Col span={10}>
        <Card
          size="small"
          variant="outlined"
          title={<span style={{ fontSize: 14, fontWeight: 600 }}>阶段里程碑</span>}
          style={{ borderColor: '#EAECEF' }}
        >
          {milestones.length > 0 ? (
            <Timeline
              items={milestones.map((item) => ({
                key: item.id,
                content: (
                  <Space orientation="vertical" size={2}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {dateTime(item.occurredAt)}
                    </Typography.Text>
                    <Typography.Text strong>{stageLabel(item.stageCode)}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {item.descriptionText || '阶段记录'}
                    </Typography.Text>
                  </Space>
                ),
              }))}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无里程碑" />
          )}
        </Card>
      </Col>
    </Row>
  );
}
