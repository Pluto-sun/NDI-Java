import { NodeIndexOutlined } from '@ant-design/icons';
import { Alert, Card, Col, Descriptions, Row, Space, Table, Tag, Typography } from 'antd';
import type { Group6ApprovalItem, Group6MergeApprovalPreview } from './formalProjectApprovalsApi';

// TODO(API): 后端第 6 组 MERGE 审批单落库后，正式审批单直接返回 mergePreview 字段，移除此预览样例
export const SAMPLE_GROUP6_MERGE_APPROVAL_ITEM: Group6ApprovalItem = {
  id: 'FA-MERGE-PREVIEW-001',
  version: 1,
  canDecide: false,
  type: '项目合并',
  title: '广东联通某汽车集团5G全连接工厂项目 ← 汽车集团5G专网一期（计收自动建项）',
  refLabel: 'MRG-20261224-PENDING',
  province: '广东省',
  applicant: '林浩（广东省分经办）',
  submittedAt: '2026-12-24 11:20:00',
  status: 'PENDING',
  summary:
    '非免审角色发起第 6 组正式项目合并审批：待审期间主、被合并双方项目已锁定，通过后单事务生效并建立旧编号别号路由，驳回后自动解锁。',
  isBatch: false,
  mergePreview: {
    mergeNo: 'MRG-20261224-PENDING',
    targetName: '广东联通某汽车集团5G全连接工厂项目',
    targetRef: '合同编号 HT-2026-GD-0102',
    sourceName: '汽车集团5G专网一期（计收自动建项）',
    sourceRef: '业务编号 BIZ-GD-2026-8841',
    province: '广东省',
    mergeReason: '同一汽车集团5G专网合同，合并先计收自动建项记录至主正式项目，统一计收完成率口径。',
    aliasRouteDesc:
      '生效别号 (BIZ, BIZ-GD-2026-8841) → 主项目 HT-2026-GD-0102，后续导入新计收自动归并重算，不重复建项',
    contractRuleDesc:
      '主项目已有签约额 680.00 万，被合并方为自动建项（无签约额），按防双算规则保留主项目签约额 680.00 万',
    revenueBefore: '主 215.48 万 + 源 84.52 万',
    revenueAfter: '300.00 万（无损精确值 300.000000 万）',
    statusTransition: '部分计收 → 部分计收（完成率 31.7% → 44.1%）',
    migratedOpportunityCount: 1,
    linkedRevenueCount: 9,
    fieldDiffs: [
      {
        field: '统一项目名称',
        targetVal: '广东联通某汽车集团5G全连接工厂项目（已锁）',
        sourceVal: '汽车集团5G专网一期（计收自动建项）',
        mergedVal: '广东联通某汽车集团5G全连接工厂项目（已锁）',
      },
      {
        field: '归属省分 / 地市',
        targetVal: '广东省 / 广州市',
        sourceVal: '广东省 / —',
        mergedVal: '广东省 / 广州市',
      },
      {
        field: '合同签约总额（万元）',
        targetVal: '680.00',
        sourceVal: '—（自动建项）',
        mergedVal: '680.00（防双算保留主项目）',
      },
      {
        field: '标杆项目属性',
        targetVal: '是（标杆）',
        sourceVal: '否',
        mergedVal: '是（逻辑或保留）',
      },
    ],
  },
};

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
        <Descriptions.Item label="合并单号">{preview.mergeNo}</Descriptions.Item>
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
