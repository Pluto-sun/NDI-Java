import { Link } from 'react-router-dom';
import { Tag, Col, Descriptions, Row, Space, Statistic, Typography } from 'antd';
import { amount, dateTime } from '../../../shared/ui/format';
import { ProjectPeoplePanel } from '../ProjectPeoplePanel';
import { FieldGroup } from '../../../shared/ui/OverlayShell';
import { resolveIndustryLabel } from '../projectIndustryOptions';
import type { ProjectDetail, ReferenceData } from '../../../shared/projects/types';

export function ProjectOverviewTab({
  detail,
  reference,

  canProgress,
  onDetailUpdated,
}: {
  detail: ProjectDetail;
  reference: ReferenceData;

  canProgress: boolean;
  onDetailUpdated: (project: ProjectDetail) => void;
}) {
  const linked =
    (
      detail as ProjectDetail & {
        linkedProjects?: {
          id: string;
          unifiedName: string;
          refType: string;
          refNo: string;
          contractAmount: number;
        }[];
      }
    ).linkedProjects ?? [];
  const assignedProvince = reference.provinces.find((item) => item.id === detail.provinceId);
  const assignedCity = reference.cities.find((item) => item.id === detail.cityId);

  const scenariosText =
    detail.applicationScenarioCodes
      ?.map(
        (code) => reference.applicationScenarios.find((item) => item.code === code)?.label ?? code,
      )
      .join('、') || '—';

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <ProjectPeoplePanel project={detail} editable={canProgress} onSaved={onDetailUpdated} />

      <FieldGroup
        title="商机主档"
        extra={
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            版本 {detail.versionNo} · 更新于 {dateTime(detail.updatedAt)}
          </Typography.Text>
        }
      >
        <Descriptions
          size="small"
          column={3}
          colon={false}
          styles={{ label: { minWidth: 88 }, content: { overflowWrap: 'anywhere' } }}
          items={[
            { key: 'customer', label: '客户名称', children: detail.customerName || '—' },
            {
              key: 'date',
              label: '商机日期',
              children: detail.opportunityDate
                ? dateTime(detail.opportunityDate, 'Asia/Shanghai')
                : '旧日期待核对，未纳入日期范围查询',
            },
            {
              key: 'industry',
              label: '所属行业',
              children: resolveIndustryLabel(detail.industryCode, reference.industries) || '—',
            },
            {
              key: 'industryProduct',
              label: '行业版产品',
              children: detail.industryProduct || '—',
            },
            {
              key: 'benchmark',
              label: '是否标杆项目',
              children: (
                <Tag color={detail.coCreationBenchmark ? 'red' : undefined}>
                  {detail.coCreationBenchmark ? '是' : '否'}
                </Tag>
              ),
            },
            {
              key: 'city',
              label: assignedProvince?.municipality ? '归属区县' : '归属地市',
              children: assignedCity?.legacyMunicipalityCity
                ? '未细分区县'
                : (assignedCity?.name ?? '—'),
            },
            {
              key: 'collab',
              label: '协作省份',
              children: detail.collaborationProvinceName ?? '—',
            },
            {
              key: 'total',
              label: '预计总金额',
              children: (
                <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                  {amount(detail.totalAmount)} 万元
                </span>
              ),
            },
            {
              key: 'month',
              label: '所属月份',
              children: (
                <span className="tabular-nums">{detail.attributionMonth?.slice(0, 7) ?? '—'}</span>
              ),
            },
            {
              key: 'plannedBid',
              label: '拟招标月份',
              children: (
                <span className="tabular-nums">{detail.plannedBidMonth?.slice(0, 7) ?? '—'}</span>
              ),
            },
            {
              key: 'scenarios',
              label: '应用场景',
              children: scenariosText,
            },
            {
              key: 'signing',
              label: '签约主体',
              children: detail.signingSubjectCode === 'DS_SIGN' ? '数科签约' : '省分签约',
            },
            {
              key: 'contractNo',
              label: '合同编号',
              children: detail.contractNo ?? '—',
            },
            {
              key: 'signedAmount',
              label: '签约金额',
              span: 'filled',
              children:
                detail.signedAmount == null ? (
                  '—'
                ) : (
                  <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                    {amount(detail.signedAmount)} 万元
                  </span>
                ),
            },
            {
              key: 'customerNeed',
              label: '客户需求',
              span: 3,
              children: detail.customerNeed || '—',
            },
            {
              key: 'remark',
              label: '备注',
              span: 3,
              children: detail.remark || '—',
            },
          ]}
        />

        <Descriptions
          size="small"
          items={[
            {
              key: 'linked',
              label: '已关联正式项目',
              children: linked.length ? (
                <Space orientation="vertical">
                  {linked.map((row) => (
                    <Link key={row.id} to={`/projects/${row.id}`}>
                      {row.unifiedName} · {row.refType === 'BIZ' ? '业务编号' : '合同编号'}{' '}
                      {row.refNo} · {row.contractAmount} 万元
                    </Link>
                  ))}
                </Space>
              ) : (
                '暂无可见关联项目'
              ),
            },
          ]}
        />
        <section aria-label="三化分类金额" style={{ marginTop: 14 }}>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
            三化分类金额{' '}
            <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 12 }}>
              万元
            </Typography.Text>
          </Typography.Text>
          <Row gutter={[10, 10]}>
            {detail.categoryAmounts.map((item) => (
              <Col key={item.categoryCode} span={6}>
                <Statistic
                  title={
                    <span style={{ fontSize: 12 }}>
                      {reference.categories.find((category) => category.code === item.categoryCode)
                        ?.label ?? item.categoryCode}
                    </span>
                  }
                  value={amount(item.expectedAmount)}
                  styles={{
                    content: {
                      fontSize: 16,
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    },
                  }}
                />
              </Col>
            ))}
          </Row>
        </section>
      </FieldGroup>
    </Space>
  );
}
