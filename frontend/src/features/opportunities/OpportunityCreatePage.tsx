import {
  Alert,
  App,
  Button,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
} from 'antd';
import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FormSection } from '../../shared/ui/FormSection';
import {
  FORMAL_PROJECT_INDUSTRIES,
  FORMAL_PROJECT_PROVINCES,
} from '../formal-projects/formalProjectsMockApi';
import {
  INDUSTRY_PRODUCT_OPTIONS,
  OPPORTUNITY_SCENARIOS,
  opportunitiesMockApi,
  type SigningSubject,
} from './opportunitiesMockApi';

interface OppFormValues {
  name: string;
  customerName: string;
  province: string;
  city?: string;
  collaborationProvince?: string;
  industry: string;
  industryProduct?: string;
  estAmount: number;
  customerNeed: string;
  remark?: string;
  responsibleText: string;
  signingSubject: SigningSubject;
  plannedBidMonth?: string;
  scenarios?: string[];
  net5g?: number;
  gewu?: number;
  bigData?: number;
  wangwu?: number;
  initialProgress?: string;
  nextAction?: string;
}

export function OpportunityCreatePage() {
  const [form] = Form.useForm<OppFormValues>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const { message } = App.useApp();

  useEffect(() => {
    if (!editId) return;
    let active = true;
    opportunitiesMockApi.detail(editId).then((item) => {
      if (!active || !item) return;
      form.setFieldsValue({
        name: item.name,
        customerName: item.customerName,
        province: item.province,
        city: item.city,
        collaborationProvince: item.collaborationProvince || undefined,
        industry: item.industry,
        industryProduct: item.industryProduct || undefined,
        estAmount: item.estAmount,
        customerNeed: item.customerNeed,
        remark: item.remark,
        responsibleText: item.owners.map((p) => p.name).join('；'),
        signingSubject: item.signingSubject,
        plannedBidMonth: item.plannedBidMonth,
        scenarios: item.scenarios,
        net5g: item.estProducts.net5g,
        gewu: item.estProducts.gewu,
        bigData: item.estProducts.bigData,
        wangwu: item.estProducts.wangwu,
      });
    });
    return () => {
      active = false;
    };
  }, [editId, form]);

  const closeToList = () => {
    const next = new URLSearchParams(location.search);
    next.delete('edit');
    const qs = next.toString();
    navigate({ pathname: '/opportunities', search: qs ? `?${qs}` : '' });
  };

  const handleFinish = async (values: OppFormValues) => {
    // TODO(DEV): 对接 POST/PUT /api/v1/opportunities（后端强制忽略/拒绝标杆字段写入）
    await opportunitiesMockApi.save({
      id: editId ?? undefined,
      name: values.name.trim(),
      customerName: values.customerName.trim(),
      province: values.province,
      city: values.city?.trim() ?? '',
      collaborationProvince: values.collaborationProvince ?? '',
      signingSubject: values.signingSubject,
      industry: values.industry,
      industryProduct: values.industryProduct ?? '',
      scenarios: values.scenarios ?? [],
      customerNeed: values.customerNeed.trim(),
      remark: values.remark?.trim() ?? '',
      plannedBidMonth: values.plannedBidMonth?.trim() ?? '',
      responsibleText: values.responsibleText.trim(),
      estAmount: Number(values.estAmount),
      estProducts: {
        net5g: Number(values.net5g || 0),
        gewu: Number(values.gewu || 0),
        bigData: Number(values.bigData || 0),
        wangwu: Number(values.wangwu || 0),
      },
      initialProgress: values.initialProgress?.trim(),
      nextAction: values.nextAction?.trim(),
    });
    message.success(editId ? '商机信息已更新' : '商机已创建（含行业版产品枚举）');
    closeToList();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Alert
        type="info"
        showIcon
        title="完整保留原项目立项字段，已移除「是否标杆项目」写入控件（统一由标杆项目分配页维护）及「待计收」阶段；「行业版产品」为选填静态枚举，转正式项目时不继承。"
      />
      <Form<OppFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          signingSubject: 'PROVINCE_SIGN',
          net5g: 0,
          gewu: 0,
          bigData: 0,
          wangwu: 0,
        }}
        onFinish={(v) => void handleFinish(v)}
      >
        <FormSection title="基本信息">
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item
                name="province"
                label="归属省分"
                rules={[{ required: true, message: '请选择归属省分' }]}
              >
                <Select options={FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p }))} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="city" label="归属地市">
                <Input placeholder="例如：佛山市" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="collaborationProvince" label="协作省份">
                <Select
                  allowClear
                  placeholder="选填"
                  options={FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="name"
                label="商机名称"
                rules={[{ required: true, message: '请输入商机名称' }]}
              >
                <Input placeholder="请输入商机名称（至少 2 个字符）" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="customerName"
                label="客户名称"
                rules={[{ required: true, message: '请输入客户名称' }]}
              >
                <Input placeholder="请输入客户名称" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="industry"
                label="所属行业"
                rules={[{ required: true, message: '请选择所属行业' }]}
              >
                <Select options={FORMAL_PROJECT_INDUSTRIES.map((i) => ({ value: i, label: i }))} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="industryProduct" label="行业版产品（静态枚举 · 选填）">
                <Select
                  allowClear
                  placeholder="请选择行业版产品"
                  options={INDUSTRY_PRODUCT_OPTIONS.map((p) => ({ value: p, label: p }))}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="estAmount"
                label="预计总金额（万元）"
                rules={[{ required: true, message: '请输入预计总金额' }]}
              >
                <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item
                name="customerNeed"
                label="客户需求"
                rules={[{ required: true, message: '请输入客户需求' }]}
              >
                <Input.TextArea rows={2} placeholder="请输入客户核心需求描述" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="remark" label="备注">
                <Input.TextArea rows={2} placeholder="选填" />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>

        <FormSection title="责任与规划信息">
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="responsibleText"
                label="商机负责人"
                rules={[{ required: true, message: '请输入至少一位负责人' }]}
              >
                <Input placeholder="多人以分号分隔，例如：张三；李四" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="signingSubject" label="签约主体">
                <Select
                  options={[
                    { value: 'PROVINCE_SIGN', label: '省分签约' },
                    { value: 'DS_SIGN', label: '数科签约' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="plannedBidMonth" label="拟招标月份">
                <Input placeholder="例如：2026-06" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="scenarios" label="应用场景（可多选）">
                <Checkbox.Group
                  options={OPPORTUNITY_SCENARIOS.map((s) => ({ value: s, label: s }))}
                />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>

        <FormSection title="三化分类预计金额（万元）">
          <Row gutter={12}>
            <Col span={6}>
              <Form.Item name="net5g" label="5G工业专网">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="gewu" label="格物工业互联网平台">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="bigData" label="工业大数据平台">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="wangwu" label="万悟工业智能体平台">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>

        {!editId && (
          <FormSection title="首条进展">
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item
                  name="initialProgress"
                  label="商机进展"
                  rules={[{ required: true, message: '请输入首条商机进展' }]}
                >
                  <Input.TextArea rows={2} placeholder="请输入当前商机推进情况" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="nextAction"
                  label="下一步动作"
                  rules={[{ required: true, message: '请输入下一步动作' }]}
                >
                  <Input.TextArea rows={2} placeholder="请输入下一步跟进计划" />
                </Form.Item>
              </Col>
            </Row>
          </FormSection>
        )}

        <Space style={{ width: '100%', justifyContent: 'flex-end', marginTop: 8 }}>
          <Button onClick={closeToList}>取消</Button>
          <Button type="primary" htmlType="submit">
            {editId ? '保存商机修改' : '创建商机'}
          </Button>
        </Space>
      </Form>
    </div>
  );
}
