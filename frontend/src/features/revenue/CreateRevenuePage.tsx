import { UploadOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { revenueApi, type Reference } from './api';
import { CreationApproverField } from './components/CreationApproverField';
import { RevenueFieldsForm } from './RevenueFieldsForm';
import { revenueProjectStatuses } from './sourceOptions';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

export function CreateRevenuePage() {
  const { message: antdMessage } = App.useApp();
  const { hasPermission } = usePermissions();
  const canImport = hasPermission('revenue:import');
  const canRecognizeDirectly = hasPermission('revenue:direct_recognize');
  const navigate = useNavigate();

  const [reference, setReference] = useState<Reference | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [recognition, setRecognition] = useState<Record<string, string>>({});
  const [approverId, setApproverId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;
    revenueApi
      .reference()
      .then((ref) => {
        if (active) setReference(ref);
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, []);

  const hasRecognitionAmount = Boolean(recognition['认定金额']?.trim());

  async function submit() {
    if (inFlight.current) return;
    if (hasRecognitionAmount && !canRecognizeDirectly && !approverId) {
      setError('请选择审核人');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const area = recognition['对应省分（集成）'] || '';
      const provinceId = reference?.provinces.find((p) => p.name === area)?.id ?? null;
      const entry = await revenueApi.create(
        values,
        hasRecognitionAmount
          ? {
              amount: recognition['认定金额'],
              reportedProjectName: recognition['通报项目名称'] || '',
              projectStatus: recognition['项目状态'] || '',
              integratedProvinceId: provinceId,
              integratedOrganization: provinceId ? null : area || null,
            }
          : null,
        approverId || undefined,
      );
      antdMessage.success('计收明细已创建');
      void navigate(`/revenue/${entry.id}`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      className="ndi-antd-scope"
      data-testid="create-revenue-page"
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <LedgerDetailActions>
        {canImport && (
          <Link
            to="/revenue/import"
            className="ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <UploadOutlined />
            计收导入
          </Link>
        )}
      </LedgerDetailActions>

      {error && <Alert type="error" showIcon title={error} />}

      {reference?.canCreate ? (
        <Form
          layout="vertical"
          onFinish={() => void submit()}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <Card
            size="small"
            variant="outlined"
            title="来源信息"
            style={{ backgroundColor: '#FFFFFF', borderColor: '#EAECEF' }}
          >
            <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
              新增支持数字化、智能化；网络化仅管理员和集团可导入且不参与重复校验。填写认定金额时须补齐其余认定信息；未填金额保存为未认定。
            </Typography.Paragraph>
            <RevenueFieldsForm
              reference={reference}
              values={values}
              onChange={(key, val) => setValues((old) => ({ ...old, [key]: val }))}
            />
          </Card>

          <Card
            size="small"
            variant="outlined"
            title="认定信息（选填）"
            style={{ backgroundColor: '#FFFFFF', borderColor: '#EAECEF' }}
          >
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label="认定金额" style={{ marginBottom: 12 }}>
                  <Input
                    aria-label="认定金额"
                    inputMode="decimal"
                    value={recognition['认定金额'] ?? ''}
                    placeholder="未填则保存为未认定"
                    onChange={(event) =>
                      setRecognition((old) => ({ ...old, 认定金额: event.target.value }))
                    }
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="通报项目名称"
                  required={hasRecognitionAmount}
                  style={{ marginBottom: 12 }}
                >
                  <Input
                    aria-label="通报项目名称"
                    required={hasRecognitionAmount}
                    value={recognition['通报项目名称'] ?? ''}
                    onChange={(event) =>
                      setRecognition((old) => ({ ...old, 通报项目名称: event.target.value }))
                    }
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="项目状态"
                  required={hasRecognitionAmount}
                  style={{ marginBottom: 12 }}
                >
                  <Select
                    aria-label="项目状态"
                    allowClear
                    placeholder="请选择"
                    value={recognition['项目状态'] || undefined}
                    options={revenueProjectStatuses.map((status) => ({
                      value: status,
                      label: status,
                    }))}
                    onChange={(next) => setRecognition((old) => ({ ...old, 项目状态: next ?? '' }))}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="对应省分（集成）"
                  required={hasRecognitionAmount}
                  style={{ marginBottom: 12 }}
                >
                  <Select
                    aria-label="对应省分（集成）"
                    showSearch
                    allowClear
                    optionFilterProp="label"
                    placeholder="请选择"
                    value={recognition['对应省分（集成）'] || undefined}
                    options={[
                      ...reference.provinces.map((p) => ({ value: p.name, label: p.name })),
                      ...reference.integratedOrganizations.map((name) => ({
                        value: name,
                        label: name,
                      })),
                    ]}
                    onChange={(next) =>
                      setRecognition((old) => ({ ...old, '对应省分（集成）': next ?? '' }))
                    }
                  />
                </Form.Item>
              </Col>
            </Row>

            {!canRecognizeDirectly && hasRecognitionAmount && (
              <CreationApproverField value={approverId} onChange={setApproverId} />
            )}

            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {canRecognizeDirectly
                ? '完整有效的认定信息保存后直接生效。'
                : '认定信息由指定审核人审核通过后生效。'}
            </Typography.Text>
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
              <Link
                to="/revenue"
                className="ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined"
                style={{ display: 'inline-flex', alignItems: 'center' }}
              >
                取消
              </Link>
              <Button type="primary" htmlType="submit" loading={busy} disabled={busy}>
                {busy ? '保存中…' : '创建计收明细'}
              </Button>
            </Space>
          </div>
        </Form>
      ) : reference ? (
        <Alert type="error" showIcon title="当前账号不能创建或导入计收。" />
      ) : (
        !error && (
          <div style={{ textAlign: 'center', padding: 32 }}>
            <Spin />
          </div>
        )
      )}
    </section>
  );
}
