import { StatusTag, statusTone } from '../../../shared/ui/OverlayShell';
import { projectStageLabel } from '../../../shared/projects/stageMeta';
import { Tag, Typography } from 'antd';
import { useMemo } from 'react';
import type { BusinessColumn } from '../../../shared/list-columns/PersonalizedTable';
import { amount, dateTime } from '../../../shared/ui/format';
import { resolveIndustryLabel } from '../projectIndustryOptions';
import type { ProjectSummary, ReferenceData } from '../../../shared/projects/types';

const PRODUCT_SHORT_NAMES: Record<string, string> = {
  NETWORK: '5G',
  GEWU: '格物',
  WANGWU: '万悟',
  BIG_DATA: '大数据',
};

function EllipsisCell({ text }: { text: string }) {
  return (
    <Typography.Text ellipsis={{ tooltip: true }} style={{ maxWidth: '100%' }}>
      {text}
    </Typography.Text>
  );
}

function categoryAmountValue(project: ProjectSummary, code: string): number | null {
  const found = project.categoryAmounts.find((item) => item.categoryCode === code);
  return found ? found.expectedAmount : null;
}

export function useProjectColumns(reference: ReferenceData): BusinessColumn<ProjectSummary>[] {
  return useMemo<BusinessColumn<ProjectSummary>[]>(() => {
    const stageLabel = (code: string) => projectStageLabel(code, reference.stages);
    const provinceMap = new Map(reference.provinces.map((item) => [item.id, item.name]));
    const cityMap = new Map(reference.cities.map((item) => [item.id, item.name]));

    return [
      {
        id: 'name',
        label: '商机名称',
        width: 280,
        cell: (project) => (
          <div style={{ display: 'grid', minWidth: 0 }}>
            <EllipsisCell text={project.projectName} />
            {project.projectCode && (
              <Typography.Text
                type="secondary"
                style={{ fontSize: 12 }}
                ellipsis={{ tooltip: true }}
                copyable={{ text: project.projectCode }}
              >
                {project.projectCode}
              </Typography.Text>
            )}
          </div>
        ),
      },
      {
        id: 'projectCode',
        label: '项目编号',
        width: 150,
        cell: (project) => (
          <Typography.Text
            copyable={project.projectCode ? { text: project.projectCode } : false}
            ellipsis={{ tooltip: true }}
            style={{ maxWidth: '100%' }}
          >
            {project.projectCode || '—'}
          </Typography.Text>
        ),
      },
      {
        id: 'location',
        label: '归属',
        width: 190,
        cell: (project) => (
          <EllipsisCell
            text={
              [
                provinceMap.get(project.provinceId),
                project.cityId ? cityMap.get(project.cityId) : undefined,
              ]
                .filter(Boolean)
                .join(' / ') || '-'
            }
          />
        ),
      },
      {
        id: 'customer',
        label: '客户',
        width: 170,
        cell: (project) => <EllipsisCell text={project.customerName || '未填写'} />,
      },
      {
        id: 'stage',
        label: '阶段',
        width: 100,
        cell: (project) => (
          <StatusTag tone={statusTone(project.currentStageCode)}>
            {stageLabel(project.currentStageCode)}
          </StatusTag>
        ),
      },
      {
        id: 'category',
        label: '类别',
        width: 140,
        cell: (project) => (
          <EllipsisCell
            text={
              project.categoryAmounts
                .map(({ categoryCode }) => PRODUCT_SHORT_NAMES[categoryCode] ?? categoryCode)
                .join('、') || '-'
            }
          />
        ),
      },
      {
        id: 'signing-subject',
        label: '签约主体',
        width: 110,
        cell: (project) => (project.signingSubjectCode === 'DS_SIGN' ? '数科签约' : '省分签约'),
      },
      {
        id: 'total',
        label: '预计总金额（万元）',
        width: 144,
        className: 'numeric',
        align: 'right',
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {amount(project.totalAmount)}
          </span>
        ),
      },
      {
        id: 'networkAmount',
        label: '5G工业专网金额',
        width: 144,
        className: 'numeric',
        align: 'right',
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {amount(categoryAmountValue(project, 'NETWORK'))}
          </span>
        ),
      },
      {
        id: 'gewuAmount',
        label: '格物工业互联网平台金额',
        width: 176,
        className: 'numeric',
        align: 'right',
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {amount(categoryAmountValue(project, 'GEWU'))}
          </span>
        ),
      },
      {
        id: 'bigDataAmount',
        label: '工业大数据平台金额',
        width: 160,
        className: 'numeric',
        align: 'right',
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {amount(categoryAmountValue(project, 'BIG_DATA'))}
          </span>
        ),
      },
      {
        id: 'wangwuAmount',
        label: '万悟工业智能体平台金额',
        width: 176,
        className: 'numeric',
        align: 'right',
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {amount(categoryAmountValue(project, 'WANGWU'))}
          </span>
        ),
      },
      {
        id: 'owners',
        label: '项目负责人',
        width: 175,
        cell: (project) => (
          <EllipsisCell
            text={project.responsiblePersons?.map((person) => person.name).join('；') || '-'}
          />
        ),
      },
      {
        id: 'provinceLeader',
        label: '省分负责人',
        width: 120,
        cell: (project) => <EllipsisCell text={project.provinceLeaderName || '—'} />,
      },
      {
        id: 'cityAccountManager',
        label: '地市客户经理',
        width: 130,
        cell: (project) => <EllipsisCell text={project.cityAccountManagerName || '—'} />,
      },
      {
        id: 'supportExperts',
        label: '产品单位支撑专家',
        width: 175,
        cell: (project) => (
          <EllipsisCell text={project.productSupportExpertNames?.join('；') || '—'} />
        ),
      },
      {
        id: 'month',
        label: '项目所属月份',
        width: 120,
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {project.attributionMonth?.slice(0, 7) ?? '-'}
          </span>
        ),
      },
      {
        id: 'industry',
        label: '行业',
        width: 120,
        cell: (project) => (
          <EllipsisCell text={resolveIndustryLabel(project.industryCode, reference.industries)} />
        ),
      },
      {
        id: 'industry-product',
        label: '行业版产品',
        width: 124,
        cell: (project) => project.industryProduct || '—',
      },
      {
        id: 'co-creation-benchmark',
        label: '是否标杆项目',
        width: 110,
        cell: (project) => (
          <Tag color={project.coCreationBenchmark ? 'red' : undefined}>
            {project.coCreationBenchmark ? '是' : '否'}
          </Tag>
        ),
      },
      {
        id: 'createdAt',
        label: '创建时间',
        width: 164,
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {dateTime(project.createdAt, 'Asia/Shanghai')}
          </span>
        ),
      },
      {
        id: 'updatedAt',
        label: '更新时间',
        width: 164,
        cell: (project) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {dateTime(project.updatedAt, 'Asia/Shanghai')}
          </span>
        ),
      },
    ];
  }, [reference.cities, reference.industries, reference.provinces, reference.stages]);
}
