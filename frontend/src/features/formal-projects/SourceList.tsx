import { Table } from 'antd';
import { sourceNumbers, type MergeProject } from '../../shared/types/formalMerge';
import { decimal, signedAmount } from './amounts';
const columns = [
  { title: '项目', dataIndex: 'name', width: 160 },
  { title: '合同编号与传递别名', dataIndex: 'refs', width: 180 },
  { title: '归属', dataIndex: 'area' },
  { title: '签约额（万元）', dataIndex: 'contractAmount', render: signedAmount },
  { title: '计收（万元）', dataIndex: 'revenueTotal', render: decimal },
  { title: '计收状态', dataIndex: 'revenueStatus' },
  { title: '标杆', dataIndex: 'benchmark', render: (v: boolean) => (v ? '是' : '否') },
];
export function SourceList({
  sources,
  snapshot = false,
}: {
  sources: MergeProject[];
  snapshot?: boolean;
}) {
  return (
    <Table
      size="small"
      data-testid="formal-merge-source-list"
      pagination={false}
      rowKey="key"
      scroll={{ x: 900 }}
      columns={columns}
      dataSource={sources.map((s, i) => {
        const role = snapshot
          ? i === 0
            ? '主项目'
            : i === sources.length - 1
              ? '合并结果'
              : '源项目'
          : '源项目';
        return {
          ...s,
          key: role + s.id,
          name: role + ' · ' + s.unifiedName + (s.nameLocked ? '（已锁名）' : ''),
          refs: sourceNumbers(s) + (s.bizNoFallback ? '（业务编号兜底）' : ''),
          area: [s.province, s.city].filter(Boolean).join(' / '),
        };
      })}
    />
  );
}
