import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { precisionError } from '../../shared/revenue/format';
import { FormSection, OverlayActions } from '../../shared/ui/OverlayShell';
import { UploadOutlined } from '@ant-design/icons';
import { Alert, App, Button, Col, Form, Input, Row, Select, Spin, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { LedgerDetailActions } from '../../shared/ui/LedgerRouteModal';
import { revenueApi, type Reference } from './api';
import { CreationApproverField } from './components/CreationApproverField';
import { RevenueFieldsForm } from './RevenueFieldsForm';
import { cleanRevenueNumbers, revenueNumberError, revenueProjectStatuses } from './sourceOptions';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

export function CreateRevenuePage() {
  const { message: antdMessage } = App.useApp();
  const { hasPermission } = usePermissions();
  const canImport = hasPermission('revenue:import');
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const { search } = useLocation();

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
  const network = values['三化分类'] === '网络化';
  const recognitionRequired = network || hasRecognitionAmount;
  const canRecognizeDirectly = reference?.directRecognition === true;
  const showApprover = !canRecognizeDirectly && hasRecognitionAmount;

  async function submit() {
    if (revenueNumberError(values)) return;
    const invalid = precisionError({ ...values, ...recognition });
    if (invalid) {
      setError(invalid);
      return;
    }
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
        cleanRevenueNumbers(values),
        hasRecognitionAmount
          ? {
              amount: recognition['认定金额'].trim().replaceAll(',', ''),
              reportedProjectName: recognition['通报项目名称'] || '',
              projectStatus: recognition['项目状态'] || '',
              integratedProvinceId: provinceId,
              integratedOrganization: provinceId ? null : area || null,
            }
          : null,
        approverId || undefined,
      );
      antdMessage.success('计收明细已创建');
      ledgerSaved();
      void navigate({ pathname: `/revenue/${entry.id}`, search }, { replace: true });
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
          id="create-revenue-page"
          layout="vertical"
          onFinish={() => void submit()}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <FormSection
            title="来源信息"
            description="合同编号与业务号码/项目编号至少填写一项，同时填写优先合同编号。条款编号可留空，纯数字条款编号会去除前导零。"
          >
            <RevenueFieldsForm
              allowNetwork={canRecognizeDirectly}
              reference={reference}
              values={values}
              onChange={(key, val) => setValues((old) => ({ ...old, [key]: val }))}
            />
          </FormSection>

          <FormSection
            title="认定信息"
            description={
              network
                ? '网络化须填写正数认定金额、通报项目名称和对应省分（集成）。'
                : '认定金额留空时保存为未认定。填写金额后，请补齐其余认定信息。'
            }
          >
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label="认定金额" required={network}>
                  <Input
                    aria-label="认定金额"
                    required={network}
                    inputMode="decimal"
                    value={recognition['认定金额'] ?? ''}
                    placeholder="最多15位小数"
                    onChange={(event) =>
                      setRecognition((old) => ({ ...old, 认定金额: event.target.value }))
                    }
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="通报项目名称" required={recognitionRequired}>
                  <Input
                    aria-label="通报项目名称"
                    placeholder="请输入通报项目名称"
                    required={recognitionRequired}
                    value={recognition['通报项目名称'] ?? ''}
                    onChange={(event) =>
                      setRecognition((old) => ({ ...old, 通报项目名称: event.target.value }))
                    }
                  />
                </Form.Item>
              </Col>
              <Col span={showApprover ? 8 : 12}>
                <Form.Item label="项目状态" required={!network && hasRecognitionAmount}>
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
              <Col span={showApprover ? 8 : 12}>
                <Form.Item label="对应省分（集成）" required={recognitionRequired}>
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
              {showApprover && (
                <Col span={8} className="overlay-approver">
                  <CreationApproverField value={approverId} onChange={setApproverId} />
                </Col>
              )}
            </Row>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {canRecognizeDirectly
                ? '完整有效的认定信息保存后直接生效。'
                : '认定信息由指定审核人审核通过后生效。'}
            </Typography.Text>
          </FormSection>

          <OverlayActions values={[values, recognition, approverId]} busy={busy}>
            <Button
              type="primary"
              form="create-revenue-page"
              data-testid="revenue-create-submit"
              htmlType="submit"
              loading={busy}
              disabled={busy}
            >
              {busy ? '保存中…' : '创建计收明细'}
            </Button>
          </OverlayActions>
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
