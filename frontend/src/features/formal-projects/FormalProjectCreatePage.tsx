import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { listSearch } from '../../shared/ui/ledgerDrawer';
import { ApiError } from '../../shared/api/http';
import { OverlayActions } from '../../shared/ui/OverlayShell';
import { contractRule, stripNumber } from '../../shared/contractNumber';
import { FormalProjectMergeDrawer } from './FormalProjectMergeDrawer';
import dayjs, { type Dayjs } from 'dayjs';
import { useFormalReference } from './useFormalReference';
import {
  Alert,
  App,
  Button,
  Col,
  DatePicker,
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
import { amount, amountToCents } from '../../shared/ui/format';
import { signedCents, signedTotal } from './amounts';
import { type FormalProjectItem } from './types';
import { formalApi } from './api';

interface FormalProjectFormValues {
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
  signDate?: Dayjs;
  contractAmount: number;
  net5g?: string;
  gewu?: string;
  bigData?: string;
  wangwu?: string;
}

export function FormalProjectCreatePage({ isBypass }: { isBypass: boolean }) {
  const [form] = Form.useForm<FormalProjectFormValues>();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const reference = useFormalReference();
  const { message } = App.useApp();

  const province = Form.useWatch('province', form);
  const [original, setOriginal] = useState<FormalProjectItem>();
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<Error>();
  const [merging, setMerging] = useState(false);
  const collision = failure instanceof ApiError ? failure.numberConflict : undefined;
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<{
    existing: FormalProjectItem;
    incoming: FormalProjectFormValues;
  } | null>(null);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    formalApi
      .detail(editId)
      .then((item) => {
        if (!active || !item) return;
        setOriginal(item);
        form.setFieldsValue({
          refNo: item.refNo,
          sourceOrg: item.sourceOrg,
          sourceProvince: item.sourceProvince,
          province: item.provinceId,
          city: item.cityId ?? undefined,
          unifiedName: item.unifiedName,
          customerName: item.customerName,
          owner: item.owner,
          industry: item.industryCode,
          scenario: item.scenario,
          contractName: item.contractName,
          signEntity: item.signEntity,
          signDate: item.signDate ? dayjs(item.signDate) : undefined,
          contractAmount: item.contractAmount ?? undefined,
          net5g: item.products?.net5g,
          gewu: item.products?.gewu,
          bigData: item.products?.bigData,
          wangwu: item.products?.wangwu,
        });
      })
      .catch((e: Error) => {
        if (active) setFailure(e);
      });
    return () => {
      active = false;
    };
  }, [editId, form, message]);

  const closeToList = () => {
    navigate({ pathname: '/projects', search: listSearch('/projects', location.search) });
  };

  const buildPayload = (v: FormalProjectFormValues) => ({
    refType: 'CONTRACT' as const,
    refNo: stripNumber(v.refNo),
    sourceOrg: v.sourceOrg.trim(),
    sourceProvince: v.sourceProvince,
    provinceId: v.province,
    cityId: v.city,
    confirmName: Boolean(original && original.unifiedName !== v.unifiedName.trim()),
    unifiedName: v.unifiedName.trim(),
    customerName: v.customerName?.trim() ?? '',
    owner: v.owner?.trim(),
    industryCode: v.industry,
    scenario: v.scenario?.trim(),
    contractName: v.contractName?.trim(),
    signEntity: v.signEntity?.trim(),
    signDate: v.signDate?.format('YYYY-MM-DD'),
    contractAmount: Number(v.contractAmount),
    products: {
      net5g: v.net5g || '0',
      gewu: v.gewu || '0',
      bigData: v.bigData || '0',
      wangwu: v.wangwu || '0',
    },
  });

  const handleFinish = async (values: FormalProjectFormValues) => {
    if (saving) return;
    const payload = buildPayload(values);
    const fourTotal = signedCents(payload.products);
    const contract = amountToCents(String(values.contractAmount));
    if (fourTotal == null || fourTotal <= 0n) {
      message.error('四类产品签约金额合计必须大于 0');
      return;
    }
    if (contract == null || fourTotal > contract) {
      message.error('四类产品签约金额合计不能超过合同签约总金额');
      return;
    }

    setFailure(undefined);
    setSaving(true);
    try {
      if (editId && (!original || original.id !== editId || !original.canEdit))
        throw new Error('当前项目不可编辑');
      if (!editId) {
        const existing = await formalApi.findConflict(payload.refType, payload.refNo);
        if (existing) {
          setConflict({ existing, incoming: values });
          return;
        }
      }
      const result =
        editId && original
          ? await formalApi.edit(editId, original.version, payload)
          : await formalApi.save(payload, 'CREATE');
      message.success(result.status === 'PENDING' ? '已提交正式项目审批' : '正式项目已保存');
      if (result.status !== 'SKIPPED') ledgerSaved();
      closeToList();
    } catch (e) {
      setFailure(e as Error);
      setConflict(null);
    } finally {
      setSaving(false);
    }
  };

  const resolveConflict = async (action: 'OVERWRITE' | 'SKIP') => {
    if (!conflict) return;
    setFailure(undefined);
    setSaving(true);
    try {
      const data = buildPayload(conflict.incoming);
      const result = await formalApi.save(
        { ...data, contractName: data.contractName || data.unifiedName },
        action,
        conflict.existing,
      );
      message.success(
        result.status === 'PENDING'
          ? '已提交覆盖审批'
          : result.status === 'SKIPPED'
            ? '已跳过重复编号，保留系统已有记录'
            : '已覆盖已有正式项目（签约额未累加）',
      );
      setConflict(null);
      if (result.status !== 'SKIPPED') ledgerSaved();
      closeToList();
    } catch (e) {
      setFailure(e as Error);
      setConflict(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Alert
        type="info"
        showIcon
        title="直接新增正式项目不反向建商机、不产生实际计收；表单不含「是否标杆项目」与「行业版产品」写入控件。输入已有编号可触发防双算对比弹窗。"
      />

      <Form<FormalProjectFormValues>
        form={form}
        layout="vertical"
        disabled={saving || (!!editId && !original?.canEdit)}
        id="formal-project-editor"
        onValuesChange={() => {
          setDirty(true);
          setFailure(undefined);
        }}
        onFinish={(v) => void handleFinish(v)}
      >
        <FormSection title="唯一编号与双归属">
          {original?.canEditNumber && (
            <Alert
              showIcon
              type={original.bizNoFallback ? 'warning' : 'info'}
              title={
                original.bizNoFallback
                  ? '业务编号兜底 · 补录真实合同编号后，原占位业务编号将自动写入别名路由并重算计收'
                  : '管理员更正合同编号后，旧合同编号将自动写入别名路由并重算计收'
              }
            />
          )}
          {failure && (
            <Alert
              data-testid="formal-number-error"
              type="error"
              showIcon
              title={
                collision
                  ? '合同编号已存在：' +
                    collision.target.unifiedName +
                    '（' +
                    collision.target.refNo +
                    '）' +
                    (collision.canMerge ? '' : '，请联系管理员处理')
                  : failure.message
              }
              action={
                collision?.canMerge &&
                original?.canEditNumber && (
                  <Button data-testid="formal-number-merge-btn" onClick={() => setMerging(true)}>
                    去项目合并
                  </Button>
                )
              }
            />
          )}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="refNo" label="合同编号" required rules={[contractRule]}>
                <Input
                  data-testid="formal-number-input"
                  disabled={!!editId && !original?.canEditNumber}
                  placeholder="请输入合同编号"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sourceOrg"
                label="签约项目来源组织（收入追溯）"
                rules={[{ required: true, message: '请输入来源组织' }]}
              >
                <Input placeholder="请输入签约项目来源组织" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sourceProvince"
                label="签约项目来源省分（对应计收省分）"
                rules={[{ required: true, message: '请选择来源省分' }]}
              >
                <Select
                  options={reference.provinces.map((p) => ({ value: p.name, label: p.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="province"
                label="签约计收归属省分"
                rules={[{ required: true, message: '请选择归属省分' }]}
              >
                <Select
                  onChange={() => form.setFieldValue('city', undefined)}
                  options={reference.provinces.map((p) => ({ value: p.id, label: p.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="city" label="归属地市（选填）">
                <Select
                  allowClear
                  options={reference.cities
                    .filter((c) => c.provinceId === province)
                    .map((c) => ({ value: c.id, label: c.name }))}
                />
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
                  options={Object.entries(reference.industries).map(([value, label]) => ({
                    value,
                    label: value + ' ' + label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="owner" label="项目负责人">
                <Input maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="scenario" label="应用场景">
                <Input maxLength={10000} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contractName" label="合同名称">
                <Input maxLength={200} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signEntity" label="签约主体">
                <Input maxLength={200} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signDate" label="签约日期">
                <DatePicker />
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
                <InputNumber
                  data-testid="formal-project-contract-amount"
                  min={0.01}
                  precision={2}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="net5g" label="5G工业专网签约额（万元）">
                <InputNumber
                  stringMode
                  data-testid="formal-project-net5g-amount"
                  min={0}
                  precision={2}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="gewu" label="格物工业互联网平台签约额（万元）">
                <InputNumber
                  stringMode
                  data-testid="formal-project-gewu-amount"
                  min={0}
                  precision={2}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="bigData" label="工业大数据平台签约额（万元）">
                <InputNumber
                  stringMode
                  data-testid="formal-project-bigdata-amount"
                  min={0}
                  precision={2}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="wangwu" label="万悟工业智能体平台签约额（万元）">
                <InputNumber
                  stringMode
                  data-testid="formal-project-wangwu-amount"
                  min={0}
                  precision={2}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>

        <OverlayActions dirty={dirty} busy={saving} onCancel={closeToList}>
          <Button
            loading={saving}
            disabled={!!editId && !original?.canEdit}
            type="primary"
            data-testid="formal-project-submit-btn"
            form="formal-project-editor"
            htmlType="submit"
          >
            {isBypass ? '保存并直接生效（免审直通）' : '提交第 6 组正式项目审批'}
          </Button>
        </OverlayActions>
      </Form>
      {merging && collision?.canMerge && original && (
        <FormalProjectMergeDrawer
          open
          isBypass={isBypass}
          initialTarget={collision.target}
          initialSources={[original]}
          onClose={() => setMerging(false)}
          onSubmitted={() => {
            ledgerSaved();
            closeToList();
          }}
        />
      )}

      <AppModal
        open={Boolean(conflict)}
        width={820}
        title="命中已有正式项目编号（防双算对比确认）"
        onCancel={() => setConflict(null)}
        footer={
          <Space>
            <Button disabled={saving} onClick={() => void resolveConflict('SKIP')}>
              跳过（保留已有）
            </Button>
            <Button
              type="primary"
              disabled={!conflict?.existing.canEdit}
              loading={saving}
              onClick={() => void resolveConflict('OVERWRITE')}
            >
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
                  <Descriptions.Item label="签约项目来源组织">
                    {conflict.existing.sourceOrg}
                  </Descriptions.Item>
                  <Descriptions.Item label="来源省分 / 归属省分">
                    {conflict.existing.sourceProvince} / {conflict.existing.province}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同总金额">
                    {conflict.existing.contractAmount == null
                      ? '—'
                      : amount(conflict.existing.contractAmount) + ' 万元'}
                  </Descriptions.Item>
                  <Descriptions.Item label="四类产品合计">
                    {conflict.existing.products
                      ? signedTotal(conflict.existing.products) + ' 万元'
                      : '—'}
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
                  <Descriptions.Item label="签约项目来源组织">
                    {conflict.incoming.sourceOrg}
                  </Descriptions.Item>
                  <Descriptions.Item label="来源省分 / 归属省分">
                    {conflict.incoming.sourceProvince} /{' '}
                    {reference.provinces.find((p) => p.id === conflict.incoming.province)?.name}
                  </Descriptions.Item>
                  <Descriptions.Item label="合同总金额">
                    <span style={{ color: '#D61F26', fontWeight: 600 }}>
                      {amount(conflict.incoming.contractAmount)} 万元
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item label="四类产品合计">
                    <span style={{ color: '#D61F26', fontWeight: 600 }}>
                      {signedTotal(buildPayload(conflict.incoming).products)} 万元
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
