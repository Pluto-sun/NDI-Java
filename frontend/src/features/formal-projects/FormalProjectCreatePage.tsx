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
} from 'antd';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AppModal } from '../../shared/ui/AppModal';
import { FormSection } from '../../shared/ui/FormSection';
import { amount } from '../../shared/ui/format';
import {
  FORMAL_PROJECT_INDUSTRIES,
  FORMAL_PROJECT_PROVINCES,
  formalProjectsMockApi,
  sumFourProducts,
  type FormalProjectItem,
  type RefType,
} from './formalProjectsMockApi';

interface FormalProjectFormValues {
  refType: RefType;
  refNo: string;
  sourceOrg: string;
  sourceProvince: string;
  province: string;
  city?: string;
  unifiedName: string;
  customerName?: string;
  owner?: string;
  industry?: string;
  scenario?: string;
  contractName?: string;
  signEntity?: string;
  signDate?: string;
  contractAmount: number;
  net5g: number;
  gewu: number;
  bigData: number;
  wangwu: number;
}

export function FormalProjectCreatePage({ isBypass }: { isBypass: boolean }) {
  const [form] = Form.useForm<FormalProjectFormValues>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const { message } = App.useApp();

  const [conflict, setConflict] = useState<{
    existing: FormalProjectItem;
    incoming: FormalProjectFormValues;
  } | null>(null);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    formalProjectsMockApi.detail(editId).then((item) => {
      if (!active || !item) return;
      form.setFieldsValue({
        refType: item.refType,
        refNo: item.refNo,
        sourceOrg: item.sourceOrg,
        sourceProvince: item.sourceProvince,
        province: item.province,
        city: item.city,
        unifiedName: item.unifiedName,
        customerName: item.customerName,
        owner: item.owner,
        industry: item.industry,
        scenario: item.scenario,
        contractName: item.contractName,
        signEntity: item.signEntity,
        signDate: item.signDate,
        contractAmount: item.contractAmount,
        net5g: item.products.net5g,
        gewu: item.products.gewu,
        bigData: item.products.bigData,
        wangwu: item.products.wangwu,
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
    navigate({ pathname: '/projects', search: qs ? `?${qs}` : '' });
  };

  const buildPayload = (v: FormalProjectFormValues) => ({
    refType: v.refType,
    refNo: v.refNo.trim(),
    sourceOrg: v.sourceOrg.trim(),
    sourceProvince: v.sourceProvince,
    province: v.province,
    city: v.city?.trim() ?? '',
    unifiedName: v.unifiedName.trim(),
    customerName: v.customerName?.trim() ?? '',
    owner: v.owner?.trim() ?? '',
    industry: v.industry ?? '',
    scenario: v.scenario?.trim() ?? '',
    contractName: v.contractName?.trim() ?? '',
    signEntity: v.signEntity?.trim() ?? '',
    signDate: v.signDate?.trim() || '2026-12-23',
    reportName: '',
    revenueName: '',
    opportunityName: '',
    opportunityId: '',
    contractAmount: Number(v.contractAmount),
    products: {
      net5g: Number(v.net5g || 0),
      gewu: Number(v.gewu || 0),
      bigData: Number(v.bigData || 0),
      wangwu: Number(v.wangwu || 0),
    },
  });

  const handleFinish = async (values: FormalProjectFormValues) => {
    const fourTotal =
      Number(values.net5g || 0) +
      Number(values.gewu || 0) +
      Number(values.bigData || 0) +
      Number(values.wangwu || 0);
    if (fourTotal <= 0) {
      message.error('四类产品签约金额合计必须大于 0');
      return;
    }
    if (fourTotal > Number(values.contractAmount)) {
      message.error('四类产品签约金额合计不能超过合同签约总金额');
      return;
    }

    // TODO(DEV): 调用后端唯一性校验接口；命中同 (refType, refNo) 时弹出并排对比弹窗（覆盖不累加 / 跳过）
    const existing = formalProjectsMockApi.findConflict(values.refType, values.refNo.trim());
    if (existing) {
      setConflict({ existing, incoming: values });
      return;
    }

    await formalProjectsMockApi.save(buildPayload(values));
    message.success(
      isBypass ? '正式项目已免审直通创建并记审计' : '已提交至审批中心第 6 组（正式项目审批）',
    );
    closeToList();
  };

  const handleOverwrite = async () => {
    if (!conflict) return;
    // TODO(DEV): 覆盖已有正式项目，绝不累加签约额
    await formalProjectsMockApi.save(buildPayload(conflict.incoming), conflict.existing.id);
    setConflict(null);
    message.success('已覆盖已有正式项目（签约额未累加）');
    closeToList();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Alert
        type="info"
        showIcon
        title="直接新增正式项目不反向建商机、不产生实际计收；表单不含「是否标杆项目」与「行业版产品」写入控件。输入已有编号（如 CT-2026-0081）可触发防双算对比弹窗。"
      />

      <Form<FormalProjectFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          refType: 'CONTRACT',
          refNo: 'CT-2026-0081',
          sourceOrg: '广东联通佛山分公司',
          sourceProvince: '广东',
          province: '广东',
          city: '佛山市',
          unifiedName: '佛山智慧家电5G全连接工厂一期（合同更新）',
          customerName: '广东美的智能制造有限公司',
          industry: 'P03 电子信息',
          contractAmount: 1360,
          net5g: 500,
          gewu: 560,
          bigData: 180,
          wangwu: 0,
        }}
        onFinish={(v) => void handleFinish(v)}
      >
        <FormSection title="唯一编号与双归属">
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="refType"
                label="编号类型（单项目互斥其一）"
                rules={[{ required: true, message: '请选择编号类型' }]}
              >
                <Select
                  options={[
                    { value: 'CONTRACT', label: '合同编号 (CONTRACT · 数字化/智能化必填)' },
                    { value: 'BIZ', label: '业务编号 (BIZ · 网络化必填)' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="refNo"
                label="合同编号 / 业务编号"
                rules={[{ required: true, message: '请输入编号' }]}
              >
                <Input placeholder="输入 CT-2026-0081 可触发重复编号对比" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sourceOrg"
                label="签约项目来源组织（收入追溯）"
                rules={[{ required: true, message: '请输入来源组织' }]}
              >
                <Input placeholder="例如：广东联通佛山分公司" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sourceProvince"
                label="签约项目来源省分（对应计收省分）"
                rules={[{ required: true, message: '请选择来源省分' }]}
              >
                <Select options={FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="province"
                label="签约计收归属省分"
                rules={[{ required: true, message: '请选择归属省分' }]}
              >
                <Select options={FORMAL_PROJECT_PROVINCES.map((p) => ({ value: p, label: p }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="city" label="归属地市（选填）">
                <Input placeholder="例如：佛山市" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="unifiedName"
                label="统一项目名称"
                rules={[{ required: true, message: '请输入统一项目名称' }]}
              >
                <Input placeholder="请输入正式项目统一名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customerName" label="客户名称">
                <Input placeholder="选填" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="industry" label="客户所属行业（P01~P09）">
                <Select
                  allowClear
                  options={FORMAL_PROJECT_INDUSTRIES.map((i) => ({ value: i, label: i }))}
                />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>

        <FormSection title="签约金额校验（万元 · 四类合计 > 0 且 ≤ 合同总金额）">
          <Row gutter={12}>
            <Col span={24}>
              <Form.Item
                name="contractAmount"
                label="合同签约总金额（万元）"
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
          </Row>
        </FormSection>

        <Space style={{ width: '100%', justifyContent: 'flex-end', marginTop: 8 }}>
          <Button onClick={closeToList}>取消</Button>
          <Button type="primary" htmlType="submit">
            {isBypass ? '保存并直接生效（免审直通）' : '提交第 6 组正式项目审批'}
          </Button>
        </Space>
      </Form>

      <AppModal
        open={Boolean(conflict)}
        width={820}
        title="命中已有正式项目编号（防双算对比确认）"
        onCancel={() => setConflict(null)}
        footer={
          <Space>
            <Button
              onClick={() => {
                setConflict(null);
                message.info('已跳过重复编号，保留系统已有记录');
                closeToList();
              }}
            >
              跳过（保留已有）
            </Button>
            <Button type="primary" onClick={() => void handleOverwrite()}>
              覆盖已有项目（不累加签约额）
            </Button>
          </Space>
        }
      >
        {conflict && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <Alert
              type="error"
              showIcon
              title={`编号 ${conflict.existing.refNo} 已存在正式项目记录。为防止双算签约额，仅允许选择「覆盖」或「跳过」，绝不累加签约额。`}
            />
            <Row gutter={12}>
              <Col span={12}>
                <Descriptions
                  title={`系统已有数据 (${conflict.existing.id})`}
                  bordered
                  size="small"
                  column={1}
                >
                  <Descriptions.Item label="统一项目名称">
                    {conflict.existing.unifiedName}
                  </Descriptions.Item>
                  <Descriptions.Item label="编号">{conflict.existing.refNo}</Descriptions.Item>
                  <Descriptions.Item label="来源省分 / 归属省分">
                    {conflict.existing.sourceProvince} / {conflict.existing.province}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同总金额">
                    {amount(conflict.existing.contractAmount)} 万元
                  </Descriptions.Item>
                  <Descriptions.Item label="四类产品合计">
                    {amount(sumFourProducts(conflict.existing.products))} 万元
                  </Descriptions.Item>
                </Descriptions>
              </Col>
              <Col span={12}>
                <Descriptions title="本次提交数据（拟覆盖值）" bordered size="small" column={1}>
                  <Descriptions.Item label="统一项目名称">
                    <span style={{ color: '#D61F26', fontWeight: 600 }}>
                      {conflict.incoming.unifiedName}
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item label="编号">{conflict.incoming.refNo}</Descriptions.Item>
                  <Descriptions.Item label="来源省分 / 归属省分">
                    {conflict.incoming.sourceProvince} / {conflict.incoming.province}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同总金额">
                    <span style={{ color: '#D61F26', fontWeight: 600 }}>
                      {amount(conflict.incoming.contractAmount)} 万元
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item label="四类产品合计">
                    <span style={{ color: '#D61F26', fontWeight: 600 }}>
                      {amount(
                        conflict.incoming.net5g +
                          conflict.incoming.gewu +
                          conflict.incoming.bigData +
                          conflict.incoming.wangwu,
                      )}{' '}
                      万元
                    </span>
                  </Descriptions.Item>
                </Descriptions>
              </Col>
            </Row>
          </Space>
        )}
      </AppModal>
    </div>
  );
}
