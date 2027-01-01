import { industryProductOptions } from '../../../shared/projects/industryProduct';
import { FormSection } from '../../../shared/ui/OverlayShell';
import { Alert, Button, Checkbox, Col, Form, Input, Row, Select, Space, Typography } from 'antd';
import { Link } from 'react-router-dom';
import type {
  CityOption,
  CodeLabel,
  ProjectDuplicateCheck,
  ProvinceOption,
  ReferenceData,
} from '../../../shared/projects/types';

export function CreateProjectBasicsSection({
  reference,
  canSelectProvince,
  provinceId,
  province,
  selectableProvinces,
  cities,
  isCity,
  needsDistrictAssignment,
  cityId,
  collaborationProvinceId,
  projectName,
  customerName,
  industryCode,
  projectIndustries,
  industryProduct,
  totalAmount,
  customerNeed,
  remark,
  candidate,
  checking,
  confirmNew,
  duplicateReason,
  onSelectProvince,
  onSelectCity,
  onChangeCollaborationProvince,
  onChangeProjectName,
  onCheckDuplicate,
  onChangeCustomerName,
  onChangeIndustryCode,
  onChangeIndustryProduct,
  onChangeTotalAmount,
  onChangeCustomerNeed,
  onChangeRemark,
  onChangeConfirmNew,
  onChangeDuplicateReason,
}: {
  reference: ReferenceData;
  canSelectProvince: boolean;
  provinceId: string | null | undefined;
  province: ProvinceOption | undefined;
  selectableProvinces: ProvinceOption[];
  cities: CityOption[];
  isCity: boolean;
  needsDistrictAssignment: boolean;
  cityId: string;
  collaborationProvinceId: string;
  projectName: string;
  customerName: string;
  industryCode: string;
  projectIndustries: CodeLabel[];
  industryProduct: string;
  totalAmount: string;
  customerNeed: string;
  remark: string;
  candidate: ProjectDuplicateCheck | null;
  checking: boolean;
  confirmNew: boolean;
  duplicateReason: string;
  onSelectProvince: (id: string) => void;
  onSelectCity: (id: string) => void;
  onChangeCollaborationProvince: (id: string) => void;
  onChangeProjectName: (value: string) => void;
  onCheckDuplicate: () => void;
  onChangeCustomerName: (value: string) => void;
  onChangeIndustryCode: (value: string) => void;
  onChangeIndustryProduct: (value: string) => void;
  onChangeTotalAmount: (value: string) => void;
  onChangeCustomerNeed: (value: string) => void;
  onChangeRemark: (value: string) => void;
  onChangeConfirmNew: (checked: boolean) => void;
  onChangeDuplicateReason: (value: string) => void;
}) {
  return (
    <FormSection title={<span id="project-basics-title">基本信息</span>}>
      <Row gutter={[16, 4]}>
        <Col span={8}>
          <Form.Item label="归属省分" required={canSelectProvince}>
            {canSelectProvince ? (
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="请选择"
                value={provinceId || undefined}
                options={selectableProvinces.map((item) => ({ value: item.id, label: item.name }))}
                onChange={(val) => onSelectProvince(val ?? '')}
              />
            ) : (
              <Input placeholder="请输入" value={province?.name ?? '未设置'} disabled />
            )}
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label={province?.municipality ? '归属区县' : '归属地市'} required={isCity}>
            <Select
              allowClear={!isCity}
              showSearch
              optionFilterProp="label"
              disabled={isCity}
              placeholder="请选择"
              value={cityId || undefined}
              options={cities.map((item) => ({ value: item.id, label: item.name }))}
              onChange={(val) => onSelectCity(val ?? '')}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="协作省份">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="请选择"
              value={collaborationProvinceId || undefined}
              options={reference.provinces.map((item) => ({ value: item.id, label: item.name }))}
              onChange={(val) => onChangeCollaborationProvince(val ?? '')}
            />
          </Form.Item>
        </Col>
        {needsDistrictAssignment && (
          <Col span={24}>
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              title="当前账号仍归属直辖市全市，请联系管理员配置实际区县后创建商机。"
            />
          </Col>
        )}
        <Col span={12}>
          <Form.Item label="商机名称" required>
            <Space.Compact style={{ width: '100%' }}>
              <Input
                maxLength={200}
                value={projectName}
                placeholder="请输入商机名称（至少 2 个字符）"
                onChange={(event) => onChangeProjectName(event.target.value)}
                onBlur={() => {
                  if (projectName.trim().length >= 2) onCheckDuplicate();
                }}
              />
              <Button
                disabled={!cityId || projectName.trim().length < 2 || checking}
                loading={checking}
                onClick={onCheckDuplicate}
              >
                {checking ? '检查中…' : '检查同地市重名'}
              </Button>
            </Space.Compact>
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="客户名称">
            <Input
              placeholder="请输入"
              maxLength={200}
              value={customerName}
              onChange={(event) => onChangeCustomerName(event.target.value)}
            />
          </Form.Item>
        </Col>
        {candidate?.status === 'NONE' && (
          <Col span={24}>
            <Typography.Text
              type="secondary"
              role="status"
              style={{ display: 'block', marginBottom: 12 }}
            >
              未发现同名或相似项目。
            </Typography.Text>
          </Col>
        )}
        {candidate && candidate.candidates.length > 0 && (
          <Col span={24} style={{ marginBottom: 12 }}>
            <Alert
              type={candidate.status === 'STRONG_DUPLICATE' ? 'error' : 'warning'}
              showIcon
              title={
                candidate.status === 'STRONG_DUPLICATE'
                  ? '存在完全同名项目，不能重复创建'
                  : '发现相似项目，请先核对'
              }
              description={
                <Space orientation="vertical" size={8} style={{ width: '100%' }} role="status">
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {candidate.candidates.map((item) => (
                      <li key={item.projectId}>
                        <Link
                          to={`/opportunities/${item.projectId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {item.projectCode} · {item.projectName}
                        </Link>{' '}
                        <Typography.Text type="secondary" className="tabular-nums">
                          相似度 {item.similarity}%
                        </Typography.Text>
                      </li>
                    ))}
                  </ul>
                  {candidate.status === 'DUPLICATE_CANDIDATE' && (
                    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
                      <Checkbox
                        checked={confirmNew}
                        onChange={(event) => onChangeConfirmNew(event.target.checked)}
                      >
                        确认仍需另建项目
                      </Checkbox>
                      {confirmNew && (
                        <Input.TextArea
                          required
                          maxLength={2000}
                          rows={2}
                          placeholder="请输入另建原因"
                          value={duplicateReason}
                          onChange={(event) => onChangeDuplicateReason(event.target.value)}
                        />
                      )}
                    </Space>
                  )}
                </Space>
              }
            />
          </Col>
        )}
        <Col span={8}>
          <Form.Item label="所属行业" required>
            <Select
              placeholder="请选择"
              showSearch
              optionFilterProp="label"
              value={industryCode}
              options={projectIndustries.map((item) => ({ value: item.code, label: item.label }))}
              onChange={(val) => onChangeIndustryCode(val)}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="行业版产品">
            <Select
              allowClear
              placeholder="请选择"
              data-testid="opportunity-create-industry-product"
              value={industryProduct || undefined}
              options={industryProductOptions}
              onChange={(val) => onChangeIndustryProduct(val ?? '')}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="预计总金额（万元）" required>
            <Input
              placeholder="请输入"
              type="number"
              min="0"
              step="0.01"
              value={totalAmount}
              className="tabular-nums"
              onChange={(event) => onChangeTotalAmount(event.target.value)}
            />
          </Form.Item>
        </Col>
        <Col span={16}>
          <Form.Item label="客户需求" required>
            <Input.TextArea
              placeholder="请输入"
              rows={2}
              value={customerNeed}
              onChange={(event) => onChangeCustomerNeed(event.target.value)}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="备注">
            <Input.TextArea
              placeholder="请输入"
              rows={2}
              maxLength={10000}
              value={remark}
              onChange={(event) => onChangeRemark(event.target.value)}
            />
          </Form.Item>
        </Col>
      </Row>
    </FormSection>
  );
}
