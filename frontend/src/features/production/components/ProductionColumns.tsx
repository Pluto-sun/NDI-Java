import { dateTime, groupedAmount } from '../../../shared/ui/format';
import { Space, Tag, Typography } from 'antd';
import { useMemo } from 'react';
import type { BusinessColumn } from '../../../shared/list-columns/PersonalizedTable';
import { plainAmount } from '../amounts';
import { categories, type Plan } from '../api';

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  NETWORK: '5G',
  GEWU: '格物',
  BIG_DATA: '大数据',
  WANGWU: '万悟',
};

function EllipsisCell({ text }: { text: string }) {
  return (
    <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: '100%' }}>
      {text}
    </Typography.Text>
  );
}

export function useProductionColumns(): BusinessColumn<Plan>[] {
  return useMemo<BusinessColumn<Plan>[]>(
    () => [
      {
        id: 'reviewer',
        label: '接口人',
        width: 96,
        cell: (plan) => <EllipsisCell text={plan.reviewerName || '-'} />,
      },
      {
        id: 'month',
        label: '排产月份',
        width: 100,
        cell: (plan) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {plan.planMonth}
          </span>
        ),
      },
      {
        id: 'location',
        label: '省份 / 地市',
        width: 140,
        cell: (plan) => (
          <EllipsisCell text={[plan.provinceName, plan.cityName].filter(Boolean).join(' / ')} />
        ),
      },
      {
        id: 'project',
        label: '项目名称',
        width: 240,
        cell: (plan) => <EllipsisCell text={plan.projectName} />,
      },
      {
        id: 'customer',
        label: '客户名称',
        width: 180,
        cell: (plan) => <EllipsisCell text={plan.customerName || '-'} />,
      },
      {
        id: 'category',
        label: '三化类别',
        width: 150,
        cell: (plan) => (
          <Space orientation="horizontal" size={4} wrap>
            {categories
              .filter((item) => plan.categories.includes(item.code))
              .map((item) => (
                <Tag key={item.code} style={{ marginInlineEnd: 0 }}>
                  {CATEGORY_SHORT_LABELS[item.code] ?? item.label}
                </Tag>
              ))}
          </Space>
        ),
      },
      ...categories.map<BusinessColumn<Plan>>((c) => ({
        id: c.code,
        label: c.label + '（万元）',
        align: 'right',
        width: 190,
        className: 'numeric',
        cell: (plan) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {plan[c.amount] != null ? groupedAmount(plainAmount(plan[c.amount]!)) : '—'}
          </span>
        ),
      })),
      {
        id: 'state',
        label: '项目状态',
        width: 110,
        cell: (plan) => <EllipsisCell text={plan.projectStatus || '-'} />,
      },
      {
        id: 'introduction',
        label: '产品简介',
        width: 220,
        cell: (plan) => <EllipsisCell text={plan.productIntroduction || '-'} />,
      },
      {
        id: 'remark',
        label: '备注',
        width: 200,
        cell: (plan) => <EllipsisCell text={plan.remark || '-'} />,
      },
      {
        id: 'updatedAt',
        label: '更新时间',
        width: 164,
        cell: (plan) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {dateTime(plan.updatedAt, 'Asia/Shanghai')}
          </span>
        ),
      },
    ],
    [],
  );
}
