import { Card, Col, Descriptions, Row, Space, Statistic, Typography } from 'antd';
import { amount, dateTime } from '../../../shared/ui/format';
import { ProjectPeoplePanel } from '../ProjectPeoplePanel';
import { ProjectProfileForm } from '../ProjectProfileForm';
import { resolveIndustryLabel } from '../projectIndustryOptions';
import type { ProjectDetail, ReferenceData } from '../../../shared/projects/types';

export function ProjectOverviewTab({
  detail,
  reference,
  canEditProfile,
  canProgress,
  onDetailUpdated,
}: {
  detail: ProjectDetail;
  reference: ReferenceData;
  canEditProfile: boolean;
  canProgress: boolean;
  onDetailUpdated: (project: ProjectDetail) => void;
}) {
  const assignedProvince = reference.provinces.find((item) => item.id === detail.provinceId);
  const assignedCity = reference.cities.find((item) => item.id === detail.cityId);

  const scenariosText =
    detail.applicationScenarioCodes
      ?.map(
        (code) => reference.applicationScenarios.find((item) => item.code === code)?.label ?? code,
      )
      .join('、') || '-';

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <ProjectPeoplePanel project={detail} editable={canProgress} onSaved={onDetailUpdated} />

      <Card
        size="small"
        variant="outlined"
        title={<span style={{ fontSize: 14, fontWeight: 600 }}>项目主档</span>}
        extra={
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            版本 {detail.versionNo} · 更新于 {dateTime(detail.updatedAt)}
          </Typography.Text>
        }
        style={{ borderColor: '#EAECEF' }}
      >
        <Descriptions
          size="small"
          column={3}
          bordered
          items={[
            { key: 'customer', label: '客户名称', children: detail.customerName || '-' },
            {
              key: 'date',
              label: '项目日期',
              children: detail.opportunityDate
                ? dateTime(detail.opportunityDate, 'Asia/Shanghai')
                : '旧日期待核对，未纳入日期范围查询',
            },
            {
              key: 'industry',
              label: '所属行业',
              children: resolveIndustryLabel(detail.industryCode, reference.industries) || '-',
            },
            {
              key: 'benchmark',
              label: '是否共创标杆',
              children: detail.coCreationBenchmark ? '是' : '否',
            },
            {
              key: 'city',
              label: assignedProvince?.municipality ? '归属区县' : '归属地市',
              children: assignedCity?.legacyMunicipalityCity
                ? '未细分区县'
                : (assignedCity?.name ?? '-'),
            },
            {
              key: 'collab',
              label: '协作省份',
              children: detail.collaborationProvinceName ?? '-',
            },
            {
              key: 'total',
              label: '项目总金额',
              children: (
                <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                  {amount(detail.totalAmount)} 万元
                </span>
              ),
            },
            {
              key: 'month',
              label: '项目所属月份',
              children: (
                <span className="tabular-nums">{detail.attributionMonth?.slice(0, 7) ?? '-'}</span>
              ),
            },
            {
              key: 'plannedBid',
              label: '拟招标月份',
              children: (
                <span className="tabular-nums">{detail.plannedBidMonth?.slice(0, 7) ?? '-'}</span>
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
              children: detail.contractNo ?? '-',
            },
            {
              key: 'signedAmount',
              label: '签约金额',
              span: 3,
              children:
                detail.signedAmount == null ? (
                  '-'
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
              children: detail.customerNeed || '-',
            },
            {
              key: 'remark',
              label: '备注',
              span: 3,
              children: detail.remark || '-',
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
                <Card
                  size="small"
                  variant="outlined"
                  style={{ borderColor: '#EAECEF', backgroundColor: '#FAFAFB' }}
                  styles={{ body: { padding: '8px 12px' } }}
                >
                  <Statistic
                    title={
                      <span style={{ fontSize: 12 }}>
                        {reference.categories.find(
                          (category) => category.code === item.categoryCode,
                        )?.label ?? item.categoryCode}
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
                </Card>
              </Col>
            ))}
          </Row>
        </section>
      </Card>

      {canEditProfile && (
        <ProjectProfileForm project={detail} reference={reference} onSaved={onDetailUpdated} />
      )}
    </Space>
  );
}
