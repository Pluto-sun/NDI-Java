import { PROJECT_STAGE_TAG_COLORS, projectStageLabel } from '../../../shared/projects/stageMeta';
import { Tag, Typography } from 'antd';
import { useMemo } from 'react';
import type { BusinessColumn } from '../../../shared/list-columns/PersonalizedTable';
import { amount } from '../../../shared/ui/format';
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

export function useProjectColumns(reference: ReferenceData): BusinessColumn<ProjectSummary>[] {
  return useMemo<BusinessColumn<ProjectSummary>[]>(() => {
    const stageLabel = (code: string) => projectStageLabel(code, reference.stages);
    const provinceMap = new Map(reference.provinces.map((item) => [item.id, item.name]));
    const cityMap = new Map(reference.cities.map((item) => [item.id, item.name]));

    return [
      {
        id: 'name',
        label: '项目名称',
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
          <Tag
            color={PROJECT_STAGE_TAG_COLORS[project.currentStageCode] ?? 'default'}
            style={{ marginInlineEnd: 0 }}
          >
            {stageLabel(project.currentStageCode)}
          </Tag>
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
        id: 'co-creation-benchmark',
        label: '是否共创标杆',
        width: 110,
        cell: (project) => (project.coCreationBenchmark ? '是' : '否'),
      },
    ];
  }, [reference.cities, reference.industries, reference.provinces, reference.stages]);
}
