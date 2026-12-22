import { Tag, Typography } from 'antd';
import { useMemo } from 'react';
import type { BusinessColumn } from '../../../shared/list-columns/PersonalizedTable';
import { money, stateLabels, type Entry, type Reference } from '../api';
import { revenueText } from '../../../shared/revenue/format';
import { integratedAreaName } from '../sourceOptions';

export const REVENUE_STATE_TAG_COLORS: Record<string, string> = {
  UNRECOGNIZED: 'default',
  PENDING: 'processing',
  RECOGNIZED: 'success',
  CHANGE_PENDING: 'warning',
};

function EllipsisCell({ text }: { text: string }) {
  return (
    <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: '100%' }}>
      {text}
    </Typography.Text>
  );
}

function AmountCell({
  value,
  strong = false,
}: {
  value: string | number | null | undefined;
  strong?: boolean;
}) {
  return (
    <Typography.Text strong={strong} className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
      {value == null || value === '' ? '—' : money(value)}
    </Typography.Text>
  );
}

export function useRevenueColumns(reference: Reference | null): BusinessColumn<Entry>[] {
  return useMemo<BusinessColumn<Entry>[]>(
    () => [
      {
        id: 'fee-month',
        label: '费用账期',
        width: 96,
        cell: (entry) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {revenueText(entry.feeMonth)}
          </span>
        ),
      },
      {
        id: 'province',
        label: '省份',
        width: 96,
        title: (entry) => (!entry.source['省份名称'] ? '未归属' : undefined),
        cell: (entry) => <EllipsisCell text={revenueText(entry.source['省份名称'])} />,
      },
      {
        id: 'city',
        label: '地市／组织',
        width: 150,
        cell: (entry) => <EllipsisCell text={revenueText(entry.source['地市/组织名称'])} />,
      },
      {
        id: 'source-project',
        label: '来源项目',
        width: 240,
        cell: (entry) => <EllipsisCell text={revenueText(entry.source['项目名称'])} />,
      },
      {
        id: 'category',
        label: '三化分类',
        width: 92,
        cell: (entry) => <EllipsisCell text={revenueText(entry.source['三化分类'])} />,
      },
      {
        id: 'customer',
        label: '客户',
        width: 160,
        cell: (entry) => (
          <EllipsisCell
            text={revenueText(entry.source['客户名称'] || entry.source['自然客户名称'])}
          />
        ),
      },
      {
        id: 'contract',
        label: '合同编号',
        width: 150,
        cell: (entry) => (
          <Typography.Text
            copyable={entry.contractNo ? { text: entry.contractNo } : false}
            ellipsis={{ tooltip: true }}
            style={{ maxWidth: '100%' }}
          >
            {revenueText(entry.contractNo)}
          </Typography.Text>
        ),
      },
      {
        id: 'clause',
        label: '条款编号',
        width: 80,
        cell: (entry) => <EllipsisCell text={revenueText(entry.clauseNo)} />,
      },
      {
        id: 'clause-amount',
        label: '条款金额（元）',
        width: 160,
        className: 'numeric',
        align: 'right',
        cell: (entry) => <AmountCell value={entry.clauseAmount} />,
      },
      {
        id: 'source-amount',
        label: '来源本月计收（元）',
        width: 170,
        className: 'numeric',
        align: 'right',
        cell: (entry) => <AmountCell value={entry.sourceAmount} />,
      },
      {
        id: 'recognized-amount',
        label: '认定金额（元）',
        width: 160,
        className: 'numeric',
        align: 'right',
        cell: (entry) => <AmountCell value={entry.recognition?.amount} strong />,
      },
      {
        id: 'reported-project',
        label: '通报项目名称',
        width: 220,
        cell: (entry) => (
          <EllipsisCell text={revenueText(entry.recognition?.reportedProjectName)} />
        ),
      },
      {
        id: 'integrated-province',
        label: '对应省分（集成）',
        width: 140,
        cell: (entry) => (
          <EllipsisCell text={revenueText(integratedAreaName(entry.recognition, reference))} />
        ),
      },
      {
        id: 'state',
        label: '办理状态',
        width: 112,
        cell: (entry) => (
          <Tag
            color={REVENUE_STATE_TAG_COLORS[entry.state] ?? 'default'}
            style={{ marginInlineEnd: 0 }}
          >
            {stateLabels[entry.state] ?? entry.state}
          </Tag>
        ),
      },
    ],
    [reference],
  );
}
