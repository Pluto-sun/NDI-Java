import {
  currentIndustryProduct,
  industryProductOptions,
} from '../../shared/projects/industryProduct';
import { Alert, App, Checkbox, Col, Form, Input, Row, Select } from 'antd';
import { useLayoutEffect, useImperativeHandle, type Ref, useId, useState } from 'react';
import { FormSection, useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { projectsApi } from '../../shared/projects/api';
import { DEFAULT_PROJECT_INDUSTRY_CODE, resolveProjectIndustries } from './projectIndustryOptions';
import type { ProjectDetail, ReferenceData } from '../../shared/projects/types';

export function ProjectProfileForm({
  project,
  reference,
  onSaved,
  formId,
  busy,
  setBusy,
  cancelRef,
  onDirty,
  onCancel,
}: {
  formId: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onDirty: (value: boolean) => void;
  cancelRef: Ref<() => void>;
  onCancel: () => void;
  project: ProjectDetail;
  reference: ReferenceData;
  onSaved: (project: ProjectDetail) => void;
}) {
  const { message } = App.useApp();
  const projectIndustries = resolveProjectIndustries(reference.industries);
  const initialIndustry = projectIndustries.some((item) => item.code === project.industryCode)
    ? project.industryCode
    : DEFAULT_PROJECT_INDUSTRY_CODE;

  const [customerName, setCustomerName] = useState(project.customerName);
  const [industryCode, setIndustryCode] = useState(initialIndustry);
  const [industryProduct, setIndustryProduct] = useState(
    currentIndustryProduct(project.industryProduct),
  );
  const [customerNeed, setCustomerNeed] = useState(project.customerNeed);
  const remarkId = useId();
  const [remark, setRemark] = useState(project.remark ?? '');
  const [plannedBidMonth, setPlannedBidMonth] = useState(
    project.plannedBidMonth?.slice(0, 7) ?? '',
  );
  const [applicationScenarioCodes, setApplicationScenarioCodes] = useState(
    project.applicationScenarioCodes ?? [],
  );

  const [error, setError] = useState('');

  const dirty =
    customerName !== project.customerName ||
    industryCode !== initialIndustry ||
    industryProduct !== currentIndustryProduct(project.industryProduct) ||
    customerNeed !== project.customerNeed ||
    remark !== (project.remark ?? '') ||
    plannedBidMonth !== (project.plannedBidMonth?.slice(0, 7) ?? '') ||
    JSON.stringify(applicationScenarioCodes) !==
      JSON.stringify(project.applicationScenarioCodes ?? []);
  useLayoutEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [onDirty, dirty]);
  const cancel = useDirtyFormGuard(dirty, busy, onCancel);
  useImperativeHandle(cancelRef, () => cancel);
  const needId = useId();
  async function save() {
    if (busy) return;
    if (!customerNeed.trim()) {
      setError('请填写客户需求。');
      document.getElementById(needId)?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await projectsApi.updateProfile(project.id, {
        expectedVersion: project.versionNo,
        customerName: customerName.trim(),
        industryCode,
        industryProduct,
        customerNeed: customerNeed.trim(),
        constructionContentRaw:
          project.constructionContentRaw === project.customerNeed
            ? ''
            : project.constructionContentRaw,
        productPromotionContent: project.productPromotionContent ?? '',
        remark,
        plannedBidMonth,
        applicationScenarioCodes,
      });
      onSaved(updated);

      message.success('普通信息已保存');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请刷新项目后重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormSection
      title="普通信息"
      description="名称、金额、回退及终止需另走重大变更申请。普通信息保存后即时生效。"
    >
      <Form id={formId} onFinish={() => void save()} disabled={busy} layout="vertical">
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item label="所属行业" required>
              <Select
                placeholder="请选择"
                showSearch
                optionFilterProp="label"
                value={industryCode}
                options={projectIndustries.map((item) => ({
                  value: item.code,
                  label: item.label,
                }))}
                onChange={setIndustryCode}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="行业版产品">
              <Select
                allowClear
                placeholder="请选择"
                data-testid="opportunity-profile-industry-product"
                value={industryProduct || undefined}
                options={industryProductOptions}
                onChange={(val) => setIndustryProduct(val ?? '')}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="拟招标月份">
              <MonthPicker
                aria-label="拟招标月份"
                value={plannedBidMonth}
                onChange={setPlannedBidMonth}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="客户名称">
              <Input
                placeholder="请输入"
                maxLength={200}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="应用场景（可多选）">
              <Checkbox.Group
                value={applicationScenarioCodes}
                options={reference.applicationScenarios.map((scenario) => ({
                  value: scenario.code,
                  label: scenario.label,
                }))}
                onChange={(checked) => setApplicationScenarioCodes(checked.map(String))}
              />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item
              label="客户需求"
              htmlFor={needId}
              required
              validateStatus={error && !customerNeed.trim() ? 'error' : undefined}
              help={error && !customerNeed.trim() ? '请填写客户需求。' : undefined}
            >
              <Input.TextArea
                placeholder="请输入"
                id={needId}
                autoSize={{ minRows: 4 }}
                maxLength={10000}
                value={customerNeed}
                onChange={(event) => setCustomerNeed(event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item label="备注" htmlFor={remarkId}>
              <Input.TextArea
                placeholder="请输入"
                id={remarkId}
                autoSize={{ minRows: 3 }}
                maxLength={10000}
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </FormSection>
  );
}
