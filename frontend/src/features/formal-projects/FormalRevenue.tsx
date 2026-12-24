import { Descriptions, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { FormSection } from '../../shared/ui/FormSection';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { amount, dateTime } from '../../shared/ui/format';
import { decimal, completion, signedTotal } from './amounts';
import type { FormalProjectDetail, LinkedRevenueEntry, RevenueStatus } from './types';

const tones = {
  未计收: 'warning',
  部分计收: 'processing',
  计收完成: 'success',
  '已计收（无签约额）': 'processing',
  计收异常: 'error',
} as const;
export function RevenueTag({ status }: { status: RevenueStatus }) {
  return <StatusTag tone={tones[status]}>{status}</StatusTag>;
}
export function ConflictTag({ conflict }: { conflict: boolean }) {
  return conflict === true ? (
    <StatusTag tone="warning">
      <span data-testid="formal-project-attribution-conflict">归属冲突</span>
    </StatusTag>
  ) : null;
}

const columns: ColumnsType<LinkedRevenueEntry> = [
  { title: '账期', dataIndex: 'feeMonth' },
  { title: '三化分类', dataIndex: 'category' },
  { title: '产品名称', dataIndex: 'productName', render: (name: string | null) => name || '—' },
  { title: '映射平台', dataIndex: 'mappedPlatform' },
  { title: '归属省分', dataIndex: 'attributionProvinceName' },
  {
    title: '认定金额（元）',
    dataIndex: 'recognizedAmountYuan',
    align: 'right',
    render: (value: string) => (
      <Typography.Text className="tabular-nums" type={value.startsWith('-') ? 'danger' : undefined}>
        {decimal(value)}
      </Typography.Text>
    ),
  },
  {
    title: '认定时间',
    dataIndex: 'recognizedAt',
    render: (value: string) => dateTime(value, 'Asia/Shanghai'),
  },
];
const products = [
  ['net5g', '5G工业专网'],
  ['gewu', '格物工业互联网平台'],
  ['bigData', '工业大数据平台'],
  ['wangwu', '万悟工业智能体平台'],
] as const;

export function FormalRevenue({ item }: { item: FormalProjectDetail }) {
  const summary = item.linkedRevenueSummary;
  return (
    <>
      <FormSection
        title="签约与计收汇总（万元）"
        extra={<RevenueTag status={item.revenueStatus} />}
      >
        <Descriptions bordered size="small" column={2} className="tabular-nums">
          <Descriptions.Item label="合同签约总金额">
            {amount(item.contractAmount)}
          </Descriptions.Item>
          <Descriptions.Item label="四类产品签约合计">
            {signedTotal(item.products)}
          </Descriptions.Item>
          <Descriptions.Item label="累计计收">{decimal(item.revenueTotal)}</Descriptions.Item>
          <Descriptions.Item label="待计收额">{amount(item.pendingRevenue)}</Descriptions.Item>
          <Descriptions.Item label="完成率">{completion(item.completionRate)}</Descriptions.Item>
          <Descriptions.Item label="计收年份">
            {item.revenueYears.join('、') || '—'}
          </Descriptions.Item>
        </Descriptions>
        <Table
          size="small"
          rowKey="key"
          pagination={false}
          scroll={{ x: 'max-content' }}
          dataSource={products.map(([key, name]) => ({
            key,
            name,
            signed: item.products ? decimal(item.products[key]) : '—',
            revenue: decimal(item.revenueProducts[key]),
          }))}
          columns={[
            { title: '产品', dataIndex: 'name' },
            { title: '签约额', dataIndex: 'signed', align: 'right', className: 'tabular-nums' },
            {
              title: '累计计收额',
              dataIndex: 'revenue',
              align: 'right',
              className: 'tabular-nums',
            },
          ]}
        />
      </FormSection>
      <FormSection
        title="关联有效计收明细"
        extra={
          <StatusTag tone={summary.hasNegativeOffset ? 'warning' : 'default'}>
            {summary.hasNegativeOffset ? '含负向冲销' : '无负向冲销'}
          </StatusTag>
        }
      >
        <div data-testid="formal-project-linked-revenue">
          <Space wrap>
            <strong>共 {summary.effectiveEntryCount} 条</strong>
            <span>归属省分：{summary.distinctProvinces.join('、') || '—'}</span>
          </Space>
          {summary.entries.length > 0 && (
            <Table
              size="small"
              rowKey="entryId"
              columns={columns}
              dataSource={summary.entries}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            />
          )}
        </div>
      </FormSection>
    </>
  );
}
