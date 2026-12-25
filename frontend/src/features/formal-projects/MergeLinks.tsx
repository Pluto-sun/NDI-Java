import { Space, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MergeEntry, MergePreview } from '../../shared/types/formalMerge';
import { cleanNumber } from '../../shared/contractNumber';
import { FormSection } from '../../shared/ui/FormSection';
import { decimal } from './amounts';
const revenueColumns: ColumnsType<MergeEntry> = [
  { title: '计收单号', dataIndex: 'entryId', width: 145 },
  { title: '账期', dataIndex: 'feeMonth', width: 90 },
  { title: '三化分类', dataIndex: 'category', width: 85 },
  {
    title: '匹配编号',
    render: (_, r) => cleanNumber(r.contractNo) || cleanNumber(r.businessNo) || '—',
    width: 150,
    ellipsis: true,
  },
  { title: '归属省分', dataIndex: 'province', width: 90 },
  {
    title: '认定金额（元）',
    dataIndex: 'recognizedAmountYuan',
    width: 130,
    align: 'right',
    render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
  },
];

export function MergeLinks({ preview }: { preview: MergePreview }) {
  return (
    <FormSection
      title={`三、将迁移的关联商机（${preview.migratedOpportunities.length}）与纳入重算的计收明细（${preview.recalculatedRevenues.length}）`}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Table
          size="small"
          rowKey="opportunityId"
          pagination={false}
          dataSource={preview.migratedOpportunities}
          columns={[
            { title: '商机编号', dataIndex: 'opportunityId', width: 140 },
            { title: '商机名称（将迁移至主保留项目）', dataIndex: 'name', ellipsis: true },
            {
              title: '原项目编号',
              dataIndex: 'projectId',
              render: (id: string) =>
                preview.sources.find((s) => s.id === id)?.refNo ?? preview.target.refNo,
            },
          ]}
        />
        <Table
          size="small"
          rowKey="entryId"
          pagination={{ pageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
          columns={revenueColumns}
          dataSource={preview.recalculatedRevenues}
          scroll={{ x: 'max-content' }}
        />
      </Space>
    </FormSection>
  );
}
