import { LockOutlined } from '@ant-design/icons';
import { Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { amount, dateTime } from '../../shared/ui/format';
import { ConflictTag, RevenueTag } from './FormalRevenue';
import { completion, decimal, signedTotal } from './amounts';
import type { FormalProjectItem, RevenueStatus } from './types';

export type FormalColumn = ColumnsType<FormalProjectItem>[number] & {
  key: string;
  titleText: string;
};

function productDecimal(value: string | null | undefined): string {
  return value == null || value === '' ? '—' : decimal(value);
}

export function useFormalProjectColumns({
  canSubmit,
  onDetail,
  onEdit,
}: {
  canSubmit: boolean;
  onDetail: (record: FormalProjectItem) => void;
  onEdit: (record: FormalProjectItem) => void;
}): FormalColumn[] {
  return useMemo<FormalColumn[]>(
    () => [
      {
        key: 'unifiedName',
        titleText: '统一项目名称',
        title: '统一项目名称',
        dataIndex: 'unifiedName',
        width: 260,
        ellipsis: true,
        render: (_: unknown, record: FormalProjectItem) => (
          <Space size={6} style={{ maxWidth: '100%' }}>
            <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: 195 }}>
              {record.unifiedName}
            </Typography.Text>
            {record.nameLocked && (
              <Tag
                color="gold"
                style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '16px', paddingInline: 4 }}
                icon={<LockOutlined />}
              >
                已锁
              </Tag>
            )}
            {record.pendingApproval && (
              <Tag
                color="orange"
                style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '16px', paddingInline: 4 }}
              >
                待审
              </Tag>
            )}
          </Space>
        ),
      },
      {
        key: 'contractNo',
        titleText: '合同编号',
        title: '合同编号',
        width: 230,
        render: (_: unknown, r: FormalProjectItem) => (
          <Space wrap size={4}>
            <Typography.Text copyable={{ text: r.refNo }} style={{ overflowWrap: 'anywhere' }}>
              {r.refNo}
            </Typography.Text>
            {r.bizNoFallback && (
              <Tag color="orange" data-testid="formal-number-fallback-tag">
                业务编号兜底
              </Tag>
            )}
          </Space>
        ),
      },
      {
        key: 'bizNoFallback',
        titleText: '编号状态',
        title: '编号状态',
        dataIndex: 'bizNoFallback',
        width: 118,
        render: (val: boolean) =>
          val ? (
            <Tag color="orange" style={{ marginInlineEnd: 0 }}>
              业务编号兜底
            </Tag>
          ) : (
            <Tag color="default" style={{ marginInlineEnd: 0 }}>
              正式合同号
            </Tag>
          ),
      },
      {
        key: 'provinceCity',
        titleText: '归属省分/地市',
        title: '归属省分/地市',
        width: 125,
        render: (_: unknown, r: FormalProjectItem) => (
          <Space wrap>
            {[r.province, r.city].filter(Boolean).join(' / ')}
            <ConflictTag conflict={r.attributionConflict} />
          </Space>
        ),
      },
      {
        key: 'sourceOrg',
        titleText: '签约项目来源组织',
        title: '签约项目来源组织',
        dataIndex: 'sourceOrg',
        width: 155,
        ellipsis: true,
      },
      {
        key: 'sourceProvince',
        titleText: '签约项目来源省分',
        title: '签约项目来源省分',
        dataIndex: 'sourceProvince',
        width: 120,
      },
      {
        key: 'customerName',
        titleText: '客户名称',
        title: '客户名称',
        dataIndex: 'customerName',
        width: 165,
        ellipsis: true,
      },
      {
        key: 'industry',
        titleText: '客户所属行业',
        title: '客户所属行业',
        dataIndex: 'industry',
        width: 140,
        ellipsis: true,
        render: (v: string) => v || '—',
      },
      {
        key: 'owner',
        titleText: '负责人',
        title: '负责人',
        dataIndex: 'owner',
        width: 110,
        ellipsis: true,
        render: (v: string) => v || '—',
      },
      {
        key: 'scenario',
        titleText: '应用场景',
        title: '应用场景',
        dataIndex: 'scenario',
        width: 180,
        ellipsis: true,
        render: (v: string) => v || '—',
      },
      {
        key: 'signEntity',
        titleText: '签约主体',
        title: '签约主体',
        dataIndex: 'signEntity',
        width: 115,
        render: (v: string) => v || '—',
      },
      {
        key: 'signDate',
        titleText: '签约日期',
        title: '签约日期',
        dataIndex: 'signDate',
        width: 112,
        render: (v: string) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {v || '—'}
          </span>
        ),
      },
      {
        key: 'contractAmount',
        titleText: '合同总额(万)',
        title: '合同总额(万)',
        dataIndex: 'contractAmount',
        width: 110,
        align: 'right' as const,
        render: (v: number | null) => <span className="tabular-nums">{amount(v)}</span>,
      },
      {
        key: 'fourProducts',
        titleText: '四类产品(万)',
        title: '四类产品(万)',
        width: 110,
        align: 'right' as const,
        render: (_: unknown, r: FormalProjectItem) => (
          <span className="tabular-nums">{signedTotal(r.products)}</span>
        ),
      },
      {
        key: 'net5g',
        titleText: '5G(万)',
        title: '5G(万)',
        width: 100,
        align: 'right' as const,
        render: (_: unknown, r: FormalProjectItem) => (
          <span className="tabular-nums">{productDecimal(r.products?.net5g)}</span>
        ),
      },
      {
        key: 'gewu',
        titleText: '格物(万)',
        title: '格物(万)',
        width: 100,
        align: 'right' as const,
        render: (_: unknown, r: FormalProjectItem) => (
          <span className="tabular-nums">{productDecimal(r.products?.gewu)}</span>
        ),
      },
      {
        key: 'bigData',
        titleText: '工业大数据(万)',
        title: '工业大数据(万)',
        width: 120,
        align: 'right' as const,
        render: (_: unknown, r: FormalProjectItem) => (
          <span className="tabular-nums">{productDecimal(r.products?.bigData)}</span>
        ),
      },
      {
        key: 'wangwu',
        titleText: '万悟(万)',
        title: '万悟(万)',
        width: 100,
        align: 'right' as const,
        render: (_: unknown, r: FormalProjectItem) => (
          <span className="tabular-nums">{productDecimal(r.products?.wangwu)}</span>
        ),
      },
      {
        key: 'revenueTotal',
        titleText: '累计计收(万)',
        title: '累计计收(万)',
        dataIndex: 'revenueTotal',
        align: 'right' as const,
        render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
      },
      {
        key: 'pendingRevenue',
        titleText: '待计收额(万)',
        title: '待计收额(万)',
        dataIndex: 'pendingRevenue',
        align: 'right' as const,
        render: (v: number | null) => <span className="tabular-nums">{amount(v)}</span>,
      },
      {
        key: 'completionRate',
        titleText: '完成率',
        title: '完成率',
        dataIndex: 'completionRate',
        align: 'right' as const,
        render: (v: number | null) => <span className="tabular-nums">{completion(v)}</span>,
      },
      {
        key: 'revenueStatus',
        titleText: '计收状态',
        title: '计收状态',
        dataIndex: 'revenueStatus',
        render: (status: RevenueStatus) => <RevenueTag status={status} />,
      },
      {
        key: 'benchmark',
        titleText: '标杆项目',
        title: '标杆项目',
        dataIndex: 'benchmark',
        width: 82,
        render: (val: boolean) =>
          val ? (
            <Tag color="red" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
              标杆
            </Tag>
          ) : (
            <Tag color="default" style={{ marginInlineEnd: 0, borderRadius: 10, paddingInline: 8 }}>
              否
            </Tag>
          ),
      },
      {
        key: 'attributionConflict',
        titleText: '归属冲突',
        title: '归属冲突',
        dataIndex: 'attributionConflict',
        width: 90,
        render: (val: boolean) =>
          val ? (
            <Tag color="orange" style={{ marginInlineEnd: 0 }}>
              是
            </Tag>
          ) : (
            '否'
          ),
      },
      {
        key: 'autoCreated',
        titleText: '自动建项',
        title: '自动建项',
        dataIndex: 'autoCreated',
        width: 90,
        render: (val: boolean) => (val ? '是' : '否'),
      },
      {
        key: 'updatedAt',
        titleText: '更新时间',
        title: '更新时间',
        dataIndex: 'updatedAt',
        width: 164,
        render: (v: string | null | undefined) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {dateTime(v, 'Asia/Shanghai')}
          </span>
        ),
      },
      {
        key: 'actions',
        titleText: '操作',
        title: '操作',
        width: 116,
        fixed: 'right' as const,
        render: (_: unknown, record: FormalProjectItem) => (
          <TableActionCell
            items={[
              {
                key: 'detail',
                label: '详情',
                onClick: () => onDetail(record),
              },
              {
                key: 'edit',
                label: '编辑',
                disabled: !canSubmit || !record.canEdit || record.pendingApproval,
                onClick: () => onEdit(record),
              },
            ]}
          />
        ),
      },
    ],
    [canSubmit, onDetail, onEdit],
  );
}
