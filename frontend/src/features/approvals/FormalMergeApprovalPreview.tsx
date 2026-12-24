import { NodeIndexOutlined } from '@ant-design/icons';
import { Alert, Card, Col, Descriptions, Row, Space, Table, Tag, Typography } from 'antd';
import type { Group6MergeApprovalPreview } from './formalProjectApprovalsApi';

export function FormalMergeApprovalPreview({ preview }: { preview: Group6MergeApprovalPreview }) {
  return (
    <Space
      orientation="vertical"
      size={12}
      style={{ width: '100%' }}
      data-testid="formal-approval-merge-preview"
    >
      <Row gutter={12}>
        <Col span={12}>
          <Card
            size="small"
            variant="outlined"
            style={{ borderColor: '#D61F26', background: '#FFFBFB' }}
            styles={{ body: { padding: '8px 12px' } }}
          >
            <Tag color="red" style={{ marginBottom: 4 }}>
              主保留项目（Target）
            </Tag>
            <div>
              <Typography.Text strong>{preview.targetName}</Typography.Text>
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {preview.targetRef}
            </Typography.Text>
          </Card>
        </Col>
        <Col span={12}>
          <Card
            size="small"
            variant="outlined"
            style={{ borderColor: '#EAECEF', background: '#FAFAFA' }}
            styles={{ body: { padding: '8px 12px' } }}
          >
            <Tag style={{ marginBottom: 4 }}>被合并项目（Source · 通过后软删）</Tag>
            <div>
              <Typography.Text strong>{preview.sourceName}</Typography.Text>
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {preview.sourceRef}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      <Alert
        type="info"
        showIcon
        icon={<NodeIndexOutlined />}
        title="生效别号自动路由与防双算规则"
        description={
          <Space orientation="vertical" size={2}>
            <span>{preview.aliasRouteDesc}</span>
            <span>{preview.contractRuleDesc}</span>
          </Space>
        }
      />

      <Descriptions bordered size="small" column={2}>
        <Descriptions.Item label="审批单号">{preview.approvalId}</Descriptions.Item>
        <Descriptions.Item label="归属省分">{preview.province}</Descriptions.Item>
        <Descriptions.Item label="合并前计收">{preview.revenueBefore}</Descriptions.Item>
        <Descriptions.Item label="预计合并后计收">
          <Typography.Text strong style={{ color: '#D61F26' }}>
            {preview.revenueAfter}
          </Typography.Text>
        </Descriptions.Item>
        <Descriptions.Item label="计收五态变化" span={2}>
          {preview.statusTransition}
        </Descriptions.Item>
        <Descriptions.Item label="迁移商机 / 纳入计收">
          {preview.migratedOpportunityCount} 个商机 / {preview.linkedRevenueCount} 笔有效计收
        </Descriptions.Item>
        <Descriptions.Item label="合并原因">{preview.mergeReason}</Descriptions.Item>
      </Descriptions>

      <Table
        size="small"
        rowKey="field"
        pagination={false}
        dataSource={preview.fieldDiffs}
        columns={[
          { title: '对比字段', dataIndex: 'field', width: 150 },
          { title: '主保留项目', dataIndex: 'targetVal' },
          { title: '被合并项目', dataIndex: 'sourceVal' },
          {
            title: '合并后预览',
            dataIndex: 'mergedVal',
            render: (v: string) => <strong>{v}</strong>,
          },
        ]}
      />
    </Space>
  );
}
