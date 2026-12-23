import { useState } from 'react';
import { Link } from 'react-router-dom';
import { jsonBody, requestAt } from '../../shared/api/http';
import { ConversionFields } from './ConversionFields';
import {
  Alert,
  App,
  Button,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Tag,
} from 'antd';
import { AppModal } from '../../shared/ui/AppModal';
import { FormSection } from '../../shared/ui/FormSection';
import type { ProjectSummary, ReferenceData } from '../../shared/projects/types';

interface ConvertFormValues {
  approverId: string;
  evidenceDocumentId?: string;
  refType: 'CONTRACT' | 'BIZ';
  refNo: string;
  sourceOrg: string;
  sourceProvince: string;
  contractAmount: number;
  net5g: number;
  gewu: number;
  bigData: number;
  wangwu: number;
}

export function ConvertToFormalProjectModal({
  opportunity: source,
  reference,
  onClose,
}: {
  opportunity: ProjectSummary | import('../../shared/projects/types').ProjectDetail | null;
  reference: ReferenceData;
  onClose: () => void;
}) {
  const amount = (code: string) =>
    source?.categoryAmounts.find((item) => item.categoryCode === code)?.expectedAmount ?? 0;
  const opportunity = source && {
    ...source,
    name: source.projectName,
    province: reference.provinces.find((p) => p.id === source.provinceId)?.name ?? '',
    city: reference.cities.find((c) => c.id === source.cityId)?.name ?? '',
    industry: reference.industries.find((i) => i.code === source.industryCode)?.label ?? '—',
    benchmark: source.coCreationBenchmark,
    estAmount: source.totalAmount,
    estProducts: {
      net5g: amount('NETWORK'),
      gewu: amount('GEWU'),
      bigData: amount('BIG_DATA'),
      wangwu: amount('WANGWU'),
    },
  };
  const [form] = Form.useForm<ConvertFormValues>();
  const { message } = App.useApp();

  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState('');
  const close = () => {
    if (!busy) {
      setSubmitted('');
      onClose();
    }
  };
  const handleFinish = async (values: ConvertFormValues) => {
    if (!source || busy || submitted) return;
    const { net5g, gewu, bigData, wangwu, ...signing } = values;
    const products = {
      net5g: net5g ?? 0,
      gewu: gewu ?? 0,
      bigData: bigData ?? 0,
      wangwu: wangwu ?? 0,
    };
    const cents = Object.values(products).reduce(
      (total, value) => total + Math.round(value * 100),
      0,
    );
    if (cents <= 0 || cents > Math.round(values.contractAmount * 100)) {
      message.error('四类产品签约金额合计必须大于 0 且不能超过合同签约总金额');
      return;
    }
    const digital = products.gewu + products.bigData + products.wangwu > 0;
    if (signing.refType !== (digital ? 'CONTRACT' : 'BIZ')) {
      message.error(digital ? '含数字化或智能化产品，请使用合同编号' : '纯网络项目请使用业务编号');
      return;
    }
    setBusy(true);
    try {
      const result = await requestAt<{ approvalId: string }>(
        '/api/v1/opportunities',
        `/${source.id}/convert-to-project`,
        {
          method: 'POST',
          ...jsonBody({
            ...signing,
            products,
            version: 'versionNo' in source ? source.versionNo : source.version,
          }),
        },
      );
      setSubmitted(result.approvalId);
      message.success('转正式项目审批已提交');
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '提交失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      open={Boolean(opportunity)}
      width={820}
      title={opportunity ? `商机转正式项目 · ${opportunity.name}` : '商机转正式项目'}
      onCancel={close}
      footer={
        <Space>
          <Button disabled={busy} onClick={close}>
            {submitted ? '关闭' : '取消'}
          </Button>
          {submitted ? (
            <Link to={`/approvals/${submitted}`} onClick={close}>
              查看申请
            </Link>
          ) : (
            <Button loading={busy} type="primary" onClick={() => form.submit()}>
              提交转正式项目审批
            </Button>
          )}
        </Space>
      }
    >
      {opportunity && (
        <Space orientation="vertical" size={14} style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            title={`支持 1 商机多合同。自动继承基础信息与标杆初始值，不继承「行业版产品（${opportunity.industryProduct || '无'}）」。`}
          />

          <FormSection title="自动继承信息（只读核对）">
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="省分 / 地市">
                {opportunity.province} / {opportunity.city}
              </Descriptions.Item>
              <Descriptions.Item label="客户名称">{opportunity.customerName}</Descriptions.Item>
              <Descriptions.Item label="客户所属行业">{opportunity.industry}</Descriptions.Item>
              <Descriptions.Item label="标杆初始值">
                {opportunity.benchmark ? (
                  <Tag color="red" style={{ borderRadius: 10 }}>
                    标杆（继承初始值，转后独立维护）
                  </Tag>
                ) : (
                  <Tag style={{ borderRadius: 10 }}>否</Tag>
                )}
              </Descriptions.Item>
            </Descriptions>
          </FormSection>

          <Form<ConvertFormValues>
            form={form}
            preserve={false}
            disabled={busy || !!submitted}
            layout="vertical"
            key={opportunity.id}
            initialValues={{
              refType:
                opportunity.estProducts.gewu +
                  opportunity.estProducts.bigData +
                  opportunity.estProducts.wangwu >
                0
                  ? 'CONTRACT'
                  : 'BIZ',
              refNo: '',
              sourceOrg: '',
              sourceProvince: opportunity.province,
              contractAmount: opportunity.estAmount,
              net5g: opportunity.estProducts.net5g,
              gewu: opportunity.estProducts.gewu,
              bigData: opportunity.estProducts.bigData,
              wangwu: opportunity.estProducts.wangwu,
            }}
            onFinish={handleFinish}
          >
            <FormSection title="补录正式项目编号与签约金额（万元）">
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    name="refType"
                    label="编号类型"
                    rules={[{ required: true, message: '请选择编号类型' }]}
                  >
                    <Select
                      options={[
                        { value: 'CONTRACT', label: '合同编号 (CONTRACT)' },
                        { value: 'BIZ', label: '业务编号 (BIZ)' },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="refNo"
                    label="合同编号 / 业务编号"
                    rules={[
                      { required: true, whitespace: true, max: 100, message: '请输入唯一编号' },
                    ]}
                  >
                    <Input placeholder="请输入唯一合同号或业务号" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="sourceOrg"
                    label="签约项目来源组织"
                    rules={[
                      {
                        required: true,
                        whitespace: true,
                        max: 200,
                        message: '请输入签约项目来源组织',
                      },
                    ]}
                  >
                    <Input placeholder="例如：广东联通佛山分公司" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="sourceProvince"
                    label="签约项目来源省分（对应计收省分）"
                    rules={[{ required: true, message: '请选择签约项目来源省分' }]}
                  >
                    <Select
                      options={reference.provinces.map(({ name }) => ({
                        value: name,
                        label: name,
                      }))}
                    />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item
                    name="contractAmount"
                    label="合同签约总金额（万元 · 预填商机预计总金额，可修改）"
                    rules={[{ required: true, message: '请输入合同签约总金额' }]}
                  >
                    <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="net5g" label="5G工业专网签约额（万元）">
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="gewu" label="格物工业互联网平台签约额（万元）">
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="bigData" label="工业大数据平台签约额（万元）">
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="wangwu" label="万悟工业智能体平台签约额（万元）">
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <ConversionFields source={opportunity} />
              </Row>
            </FormSection>
          </Form>
        </Space>
      )}
    </AppModal>
  );
}
