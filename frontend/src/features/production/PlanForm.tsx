import { Alert, Button, Card, Col, Form, Input, Row, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { MonthPicker } from '../../shared/ui/MonthPicker';
import { expandScientificAmount, parseAmountUnits, plainAmount } from './amounts';
import { categories, type PlanValues, type Reference } from './api';
import { PlanAmountsCard } from './components/PlanAmountsCard';

const empty: PlanValues = {
  reviewerName: '',
  planMonth: new Date().toLocaleDateString('sv-SE').slice(0, 7),
  provinceId: '',
  cityId: '',
  projectName: '',
  customerName: '',
  networkOrderAmount: null,
  gewuOrderAmount: null,
  gewuRevenueAmount: null,
  bigDataOrderAmount: null,
  bigDataRevenueAmount: null,
  wangwuOrderAmount: null,
  wangwuRevenueAmount: null,
  projectStatus: '',
  remark: '',
  productIntroduction: '',
};

/** 手工新增与编辑共用金额表单，清空保留为空。 */
export function PlanForm({
  reference,
  initial,
  onSave,
  onCancel,
}: {
  reference: Reference;
  initial?: PlanValues;
  onSave: (values: PlanValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<PlanValues>(() =>
    initial
      ? {
          ...initial,
          ...Object.fromEntries(
            categories.flatMap((product) =>
              product.fields.map((key) => [
                key,
                initial[key] === null ? null : plainAmount(initial[key]!),
              ]),
            ),
          ),
        }
      : {
          ...empty,
          provinceId: reference.provinces.length === 1 ? reference.provinces[0].id : '',
          cityId: reference.cities.length === 1 ? reference.cities[0].id : '',
        },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function field<K extends keyof PlanValues>(key: K, value: PlanValues[K]) {
    setValues((old) => ({ ...old, [key]: value }));
  }

  async function submit() {
    setError('');
    if (!values.reviewerName.trim()) {
      setError('请填写接口人');
      return;
    }
    if (!values.planMonth) {
      setError('请选择排产月份');
      return;
    }
    if (!values.provinceId) {
      setError('请选择省份');
      return;
    }
    if (reference.cityRequired && !values.cityId) {
      setError('请选择地市');
      return;
    }
    if (!values.projectName.trim()) {
      setError('请填写项目名称');
      return;
    }
    const amounts = categories
      .flatMap((product) => product.fields.map((key) => values[key]))
      .filter((value) => value !== null)
      .map((value) => parseAmountUnits(expandScientificAmount(value)));
    if (amounts.some((value) => value === null)) {
      setError('排产金额须为非负数，最多四位小数，整数部分最多十六位');
      return;
    }
    if (!amounts.some((value) => value !== null && value > 0n)) {
      setError('至少填写一项大于 0 的排产金额');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...values,
        cityId: values.cityId || null,
        ...Object.fromEntries(
          categories.flatMap((product) =>
            product.fields.map((key) => [
              key,
              values[key] === null ? null : expandScientificAmount(values[key]!),
            ]),
          ),
        ),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }

  const cityOptions = reference.cities
    .filter((city) => city.provinceId === values.provinceId)
    .map((city) => ({ value: city.id, label: city.name }));

  return (
    <Form
      layout="vertical"
      className="ndi-antd-scope"
      aria-busy={busy}
      onFinish={() => void submit()}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {error && <Alert type="error" showIcon title={error} />}
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        带 * 为必填。金额单位为万元；接口人为文本信息，不影响数据权限。
      </Typography.Text>

      <Card
        size="small"
        variant="outlined"
        title="基本信息"
        style={{ backgroundColor: '#FFFFFF', borderColor: '#EAECEF' }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item label="接口人" required style={{ marginBottom: 12 }}>
              <Input
                aria-label="接口人"
                required
                disabled={busy}
                maxLength={100}
                value={values.reviewerName}
                onChange={(event) => field('reviewerName', event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="排产月份" required style={{ marginBottom: 12 }}>
              <MonthPicker
                aria-label="排产月份"
                required
                min="1900-01"
                value={values.planMonth}
                onChange={(next) => field('planMonth', next)}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="省份" required style={{ marginBottom: 12 }}>
              <Select
                aria-label="省份"
                showSearch
                optionFilterProp="label"
                disabled={busy}
                placeholder="请选择省份"
                value={values.provinceId || undefined}
                options={reference.provinces.map((p) => ({ value: p.id, label: p.name }))}
                onChange={(next) =>
                  setValues((old) => ({ ...old, provinceId: next ?? '', cityId: '' }))
                }
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={reference.cityRequired ? '地市' : '地市（选填）'}
              required={reference.cityRequired}
              style={{ marginBottom: 12 }}
            >
              <Select
                aria-label="地市"
                showSearch
                allowClear={!reference.cityRequired}
                optionFilterProp="label"
                disabled={busy}
                placeholder="请选择地市"
                value={values.cityId || undefined}
                options={cityOptions}
                onChange={(next) => field('cityId', next ?? '')}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="项目名称" required style={{ marginBottom: 12 }}>
              <Input
                aria-label="项目名称"
                required
                disabled={busy}
                maxLength={300}
                value={values.projectName}
                onChange={(event) => field('projectName', event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="客户名称" style={{ marginBottom: 12 }}>
              <Input
                aria-label="客户名称"
                disabled={busy}
                maxLength={300}
                value={values.customerName}
                onChange={(event) => field('customerName', event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item label="项目状态（选填）" style={{ marginBottom: 0 }}>
              <Input
                aria-label="项目状态（选填）"
                disabled={busy}
                maxLength={200}
                value={values.projectStatus ?? ''}
                onChange={(event) => field('projectStatus', event.target.value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <PlanAmountsCard values={values} busy={busy} onChange={field} />

      <Card
        size="small"
        variant="outlined"
        title="补充说明"
        style={{ backgroundColor: '#FFFFFF', borderColor: '#EAECEF' }}
      >
        <Form.Item label="产品简介（选填）" style={{ marginBottom: 12 }}>
          <Input.TextArea
            aria-label="产品简介（选填）"
            disabled={busy}
            maxLength={2000}
            rows={3}
            value={values.productIntroduction ?? ''}
            onChange={(event) => field('productIntroduction', event.target.value)}
          />
        </Form.Item>
        <Form.Item label="备注（选填）" style={{ marginBottom: 0 }}>
          <Input.TextArea
            aria-label="备注（选填）"
            disabled={busy}
            maxLength={2000}
            rows={3}
            value={values.remark ?? ''}
            onChange={(event) => field('remark', event.target.value)}
          />
        </Form.Item>
      </Card>

      <div
        style={{
          position: 'sticky',
          bottom: 0,
          zIndex: 10,
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #EAECEF',
          padding: '10px 0 2px',
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        <Space orientation="horizontal" size={8}>
          <Button disabled={busy} onClick={onCancel}>
            取消
          </Button>
          <Button type="primary" htmlType="submit" loading={busy} disabled={busy}>
            {busy ? '保存中…' : '保存排产'}
          </Button>
        </Space>
      </div>
    </Form>
  );
}
