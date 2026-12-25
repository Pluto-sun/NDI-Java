import { StatusTag, statusTone } from '../../../shared/ui/OverlayShell';
import { Typography } from 'antd';
import { useMemo } from 'react';
import type { BusinessColumn } from '../../../shared/list-columns/PersonalizedTable';
import { money, stateLabels, type Entry, type Reference } from '../api';
import { revenueText } from '../../../shared/revenue/format';
import { integratedAreaName } from '../sourceOptions';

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
    <Typography.Text
      strong={strong}
      className="tabular-nums"
      style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
    >
      {value == null || value === '' ? '—' : money(value)}
    </Typography.Text>
  );
}

function sourceTextColumn(
  id: string,
  label: string,
  sourceKey: string,
  width = 140,
): BusinessColumn<Entry> {
  return {
    id,
    label,
    width,
    cell: (entry) => <EllipsisCell text={revenueText(entry.source[sourceKey])} />,
  };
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
        id: 'month',
        label: '月账期',
        width: 96,
        cell: (entry) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {revenueText(entry.month || entry.source['月账期'])}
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
      sourceTextColumn('system-category', '系统分类', '系统分类', 120),
      sourceTextColumn('business-no', '业务号码/项目编号', '业务号码/项目编号', 170),
      {
        id: 'source-project',
        label: '来源项目',
        width: 240,
        cell: (entry) => <EllipsisCell text={revenueText(entry.source['项目名称'])} />,
      },
      sourceTextColumn('product-line', '产品线', '产品线', 110),
      sourceTextColumn('product-line-name', '产品线名称', '产品线名称', 140),
      sourceTextColumn('manager-id', '项目经理ID', '项目经理ID', 120),
      sourceTextColumn('manager-name', '项目经理', '项目经理', 110),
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
      sourceTextColumn('natural-customer-id', '自然客户id', '自然客户id', 130),
      sourceTextColumn('natural-customer-name', '自然客户名称', '自然客户名称', 160),
      sourceTextColumn('product-code', '产品编码', '产品编码', 120),
      sourceTextColumn('product-name', '产品名称', '产品名称', 150),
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
      sourceTextColumn('contract-name', '合同名称', '合同名称', 180),
      sourceTextColumn('signature-date', '审签日期', '审签日期', 116),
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
      sourceTextColumn('industry-l1-code', '一级行业编码', '一级行业编码', 120),
      sourceTextColumn('industry-l1-name', '一级行业名称', '一级行业名称', 140),
      sourceTextColumn('industry-l2-code', '二级行业编码', '二级行业编码', 120),
      sourceTextColumn('industry-l2-name', '二级行业名称', '二级行业名称', 140),
      sourceTextColumn('industry-l3-code', '三级行业编码', '三级行业编码', 120),
      sourceTextColumn('industry-l3-name', '三级行业名称', '三级行业名称', 140),
      sourceTextColumn('industry-l4-code', '四级行业编码', '四级行业编码', 120),
      sourceTextColumn('industry-l4-name', '四级行业名称', '四级行业名称', 140),
      sourceTextColumn('is-industrial', '是否工业', '是否工业', 92),
      sourceTextColumn('tax-rate', '税率', '税率', 84),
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
        id: 'recognized-project-status',
        label: '认定项目状态',
        width: 120,
        cell: (entry) => <EllipsisCell text={revenueText(entry.recognition?.projectStatus)} />,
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
          <StatusTag tone={statusTone(entry.state)}>
            {stateLabels[entry.state] ?? entry.state}
          </StatusTag>
        ),
      },
    ],
    [reference],
  );
}
