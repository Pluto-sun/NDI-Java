import { EditOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  Row,
  Select,
  Typography,
} from 'antd';
import { useEffect, useId, useState } from 'react';
import { AppModal } from '../../shared/ui/AppModal';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { projectsApi } from '../../shared/projects/api';
import { DEFAULT_PROJECT_INDUSTRY_CODE, resolveProjectIndustries } from './projectIndustryOptions';
import type { ProjectDetail, ReferenceData } from '../../shared/projects/types';

export function ProjectProfileForm({
  project,
  reference,
  onSaved,
}: {
  project: ProjectDetail;
  reference: ReferenceData;
  onSaved: (project: ProjectDetail) => void;
}) {
  const { message } = App.useApp();
  const projectIndustries = resolveProjectIndustries(reference.industries);
  const initialIndustry = projectIndustries.some((item) => item.code === project.industryCode)
    ? project.industryCode
    : DEFAULT_PROJECT_INDUSTRY_CODE;

  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState(project.customerName);
  const [industryCode, setIndustryCode] = useState(initialIndustry);
  const [coCreationBenchmark, setCoCreationBenchmark] = useState(
    Boolean(project.coCreationBenchmark),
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setCustomerName(project.customerName);
    setIndustryCode(
      projectIndustries.some((item) => item.code === project.industryCode)
        ? project.industryCode
        : DEFAULT_PROJECT_INDUSTRY_CODE,
    );
    setCoCreationBenchmark(Boolean(project.coCreationBenchmark));
    setCustomerNeed(project.customerNeed);
    setRemark(project.remark ?? '');
    setPlannedBidMonth(project.plannedBidMonth?.slice(0, 7) ?? '');
    setApplicationScenarioCodes(project.applicationScenarioCodes ?? []);
  }, [project]);

  async function save() {
    if (!customerNeed.trim()) {
      setError('请填写客户需求。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await projectsApi.updateProfile(project.id, {
        expectedVersion: project.versionNo,
        customerName: customerName.trim(),
        industryCode,
        coCreationBenchmark,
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
      setOpen(false);
      message.success('普通信息已保存');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请刷新项目后重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      size="small"
      variant="outlined"
      title={<span style={{ fontSize: 14, fontWeight: 600 }}>普通信息维护</span>}
      extra={
        <Button size="small" icon={<EditOutlined />} onClick={() => setOpen((prev) => !prev)}>
          {open ? '收起' : '编辑'}
        </Button>
      }
      style={{ borderColor: '#EAECEF' }}
    >
      <Typography.Text type="secondary">
        名称、金额、回退及终止需另走重大变更申请。普通信息保存后即时生效。
      </Typography.Text>

      <AppModal
        open={open}
        title="编辑项目普通信息"
        width={680}
        okText={busy ? '保存中…' : '保存普通信息'}
        cancelText="取消"
        submitting={busy}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
      >
        <Form layout="vertical" size="small">
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item label="客户名称">
                <Input
                  maxLength={200}
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="所属行业" required>
                <Select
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
            <Col span={12}>
              <Form.Item label="是否共创标杆" required>
                <Select
                  value={coCreationBenchmark ? 'true' : 'false'}
                  options={[
                    { value: 'false', label: '否' },
                    { value: 'true', label: '是' },
                  ]}
                  onChange={(val) => setCoCreationBenchmark(val === 'true')}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="拟招标月份（选填）">
                <MonthPicker
                  aria-label="拟招标月份"
                  value={plannedBidMonth}
                  onChange={setPlannedBidMonth}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="客户需求" required>
                <Input.TextArea
                  rows={4}
                  maxLength={10000}
                  value={customerNeed}
                  onChange={(event) => setCustomerNeed(event.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="备注（选填）" htmlFor={remarkId}>
                <Input.TextArea
                  id={remarkId}
                  rows={3}
                  maxLength={10000}
                  value={remark}
                  onChange={(event) => setRemark(event.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="应用场景（可多选）" style={{ marginBottom: 0 }}>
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
          </Row>
        </Form>
      </AppModal>
    </Card>
  );
}
