import { Space, Typography, Table, Tooltip } from 'antd';
import { FormSection } from '../../shared/ui/FormSection';
import { StatusTag } from '../../shared/ui/OverlayShell';
import { amountRule, type MergePreview, type MergeProject } from '../../shared/types/formalMerge';
import { RevenueTag } from './FormalRevenue';
import { decimal, signedAmount as amount, signedTotal } from './amounts';
const PRODUCT_ROWS = [
  ['net5g', '5G工业专网'],
  ['gewu', '格物工业互联网平台'],
  ['bigData', '工业大数据平台'],
  ['wangwu', '万悟工业智能体平台'],
] as const;

export function MergeAmounts({ preview }: { preview: MergePreview }) {
  const merged = preview.mergedPreview;
  if (!merged) return null;
  const sourceValues = (value: (source: MergeProject) => string) =>
    preview.sources.map((s) => (
      <Tooltip key={s.id} title={s.unifiedName + '（' + s.refNo + '）'}>
        <div>{value(s)}</div>
      </Tooltip>
    ));
  return (
    <FormSection
      title="二、签约额、四类产品与预计计收重算预览（万元）"
      extra={
        <Space size={6}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            五态变化：
          </Typography.Text>
          <RevenueTag status={preview.target.revenueStatus} />
          <span>→</span>
          <RevenueTag status={merged.revenueStatus} />
          {merged.attributionConflict && <StatusTag tone="warning">预计存在跨省归属冲突</StatusTag>}
        </Space>
      }
      description={amountRule(preview)}
    >
      <Table
        size="small"
        rowKey="key"
        pagination={false}
        dataSource={[
          {
            key: 'contractTotal',
            label: '合同签约总金额',
            targetSigned: amount(preview.target.contractAmount),
            sourceSigned: sourceValues((s) => amount(s.contractAmount)),
            mergedSigned: amount(merged.contractAmount),
            mergedRevenue: decimal(merged.revenueTotal),
            exactRevenue: merged.revenueTotal,
          },
          {
            key: 'fourProducts',
            label: '四类产品签约合计',
            targetSigned: signedTotal(preview.target.products),
            sourceSigned: sourceValues((s) => signedTotal(s.products)),
            mergedSigned: signedTotal(merged.products),
            mergedRevenue: decimal(merged.revenueTotal),
            exactRevenue: merged.revenueTotal,
          },
          ...PRODUCT_ROWS.map(([key, name]) => ({
            key,
            label: name,
            targetSigned: preview.target.products ? decimal(preview.target.products[key]) : '—',
            sourceSigned: sourceValues((s) => (s.products ? decimal(s.products[key]) : '—')),
            mergedSigned: merged.products ? decimal(merged.products[key]) : '—',
            mergedRevenue: decimal(merged.revenueProducts[key]),
            exactRevenue: merged.revenueProducts[key],
          })),
        ]}
        columns={[
          { title: '金额口径', dataIndex: 'label', width: 170 },
          {
            title: '主项目签约(万)',
            dataIndex: 'targetSigned',
            align: 'right',
            className: 'tabular-nums',
          },
          {
            title: '源项目签约(万)',
            dataIndex: 'sourceSigned',
            align: 'right',
            className: 'tabular-nums',
          },
          {
            title: '合并后签约(万)',
            dataIndex: 'mergedSigned',
            align: 'right',
            className: 'tabular-nums',
            render: (v: string) => <strong>{v}</strong>,
          },
          {
            title: '合并后预计累计计收(万)',
            dataIndex: 'mergedRevenue',
            align: 'right',
            className: 'tabular-nums',
            render: (v: string, r) => (
              <Tooltip title={`DECIMAL(35,19) 无损精确值：${r.exactRevenue} 万元`}>
                <Typography.Text strong style={{ color: '#D61F26', cursor: 'help' }}>
                  {v}
                </Typography.Text>
              </Tooltip>
            ),
          },
        ]}
      />
    </FormSection>
  );
}
