import { precisionError } from '../../../shared/revenue/format';
import { Alert, Col, Form, Input, Row, Select, Space, Typography } from 'antd';
import { useEffect, useId, useRef, useState } from 'react';
import { refreshNotificationCounts } from '../../../shared/events/notificationEvents';
import { FormModalShell, FormFooter, useDirtyFormGuard } from '../../../shared/ui/OverlayShell';
import { money, revenueApi, type Entry, type Reference } from '../api';
import { revenueProjectStatuses } from '../sourceOptions';

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : '操作失败，请稍后重试';

export function RecognitionFormModal({
  entry,
  reference,
  onSaved,
  onClose,
}: {
  entry: Entry;
  reference: Reference;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState({
    amount: String(entry.recognition?.amount ?? ''),
    reportedProjectName: entry.recognition?.reportedProjectName ?? '',
    projectStatus: entry.recognition?.projectStatus ?? '',
    integratedTarget:
      entry.recognition?.integratedOrganization ?? entry.recognition?.integratedProvinceId ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [approvers, setApprovers] = useState<{ id: string; displayName: string }[] | null>(null);
  const [approverId, setApproverId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const inFlight = useRef(false);

  const initial = useRef(value);
  const formId = useId();
  const cancel = useDirtyFormGuard(
    !!approverId || JSON.stringify(initial.current) !== JSON.stringify(value),
    busy,
    onClose,
  );
  useEffect(() => {
    let active = true;
    revenueApi
      .approvers(entry.id, entry.version)
      .then((users) => {
        if (active) setApprovers(users);
      })
      .catch((failure) => {
        if (active) setError(errorMessage(failure));
      });
    return () => {
      active = false;
    };
  }, [entry.id, entry.version]);

  async function save() {
    if (!approverId || !approvers?.some((user) => user.id === approverId)) {
      setError('请选择审核人');
      return;
    }
    const amount = value.amount.trim().replaceAll(',', '');
    const invalid = precisionError({ 认定金额: amount });
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(amount) || !/[1-9]/.test(amount)) {
      setError('认定金额须大于零');
      return;
    }
    if (!value.reportedProjectName.trim()) {
      setError('请填写通报项目名称');
      return;
    }
    setError('');
    if (!confirming) {
      setConfirming(true);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const { integratedTarget, ...recognition } = value;
      const isOrganization = reference.integratedOrganizations.includes(integratedTarget);
      await revenueApi.recognize(
        entry,
        {
          ...recognition,
          amount,
          integratedProvinceId: isOrganization ? null : integratedTarget || null,
          integratedOrganization: isOrganization ? integratedTarget : null,
        },
        approverId,
      );
      refreshNotificationCounts();
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      setConfirming(false);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const approverName = approvers?.find(({ id }) => id === approverId)?.displayName ?? '';

  return (
    <FormModalShell
      maskClosable={!approverId && JSON.stringify(initial.current) === JSON.stringify(value)}
      open
      title={entry.recognition ? '修改认定' : '首次认定'}
      width={680}
      footer={
        <FormFooter
          form={formId}
          busy={busy}
          disabled={!approverId || !approvers?.length}
          cancel={confirming ? '返回修改' : '取消'}
          onCancel={confirming ? () => setConfirming(false) : cancel}
          submit={busy ? '提交中…' : confirming ? '确认提交' : '提交认定申请'}
        />
      }
      submitting={busy}
      onCancel={cancel}
      data-testid="revenue-recognition-modal"
    >
      <Form id={formId} layout="vertical" onFinish={() => void save()} aria-busy={busy}>
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          {error && <Alert type="error" showIcon title={error} />}
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            条款金额{' '}
            <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
              {money(entry.clauseAmount)}
            </span>{' '}
            元；来源本月计收{' '}
            <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
              {money(entry.sourceAmount)}
            </span>{' '}
            元。指定审核人，审核通过前保留当前认定结果。
          </Typography.Paragraph>
          {approvers?.length === 0 && (
            <Alert type="error" showIcon title="当前没有可选的审核人。" />
          )}

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="审核人" required style={{ marginBottom: 12 }}>
                <Select
                  aria-label="审核人"
                  showSearch
                  optionFilterProp="label"
                  placeholder="请选择审核人"
                  disabled={confirming || !approvers?.length}
                  value={approverId || undefined}
                  options={(approvers ?? []).map((user) => ({
                    value: user.id,
                    label: user.displayName,
                  }))}
                  onChange={(next) => setApproverId(next ?? '')}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                validateStatus={error === '认定金额须大于零' ? 'error' : undefined}
                help={error === '认定金额须大于零' ? error : undefined}
                label="认定金额（元）"
                required
                style={{ marginBottom: 12 }}
              >
                <Input
                  aria-label="认定金额（元）"
                  required
                  disabled={confirming}
                  className="tabular-nums"
                  placeholder="请输入认定金额"
                  inputMode="decimal"
                  value={value.amount}
                  onChange={(event) => setValue({ ...value, amount: event.target.value })}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                validateStatus={error === '请填写通报项目名称' ? 'error' : undefined}
                help={error === '请填写通报项目名称' ? error : undefined}
                label="通报项目名称"
                required
                style={{ marginBottom: 12 }}
              >
                <Input
                  aria-label="通报项目名称"
                  required
                  disabled={confirming}
                  maxLength={300}
                  value={value.reportedProjectName}
                  placeholder="请输入通报项目名称"
                  onChange={(event) =>
                    setValue({ ...value, reportedProjectName: event.target.value })
                  }
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="项目状态" style={{ marginBottom: 12 }}>
                <Select
                  aria-label="项目状态"
                  allowClear
                  disabled={confirming}
                  placeholder="请选择"
                  value={value.projectStatus || undefined}
                  options={revenueProjectStatuses.map((status) => ({
                    value: status,
                    label: status,
                  }))}
                  onChange={(next) => setValue({ ...value, projectStatus: next ?? '' })}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="对应省分（集成）" style={{ marginBottom: 12 }}>
                <Select
                  aria-label="对应省分（集成）"
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  disabled={confirming}
                  placeholder="请选择"
                  value={value.integratedTarget || undefined}
                  options={[
                    ...reference.provinces.map((p) => ({ value: p.id, label: p.name })),
                    ...reference.integratedOrganizations.map((name) => ({
                      value: name,
                      label: name,
                    })),
                  ]}
                  onChange={(next) => setValue({ ...value, integratedTarget: next ?? '' })}
                />
              </Form.Item>
            </Col>
          </Row>

          {confirming && (
            <Alert
              type="info"
              showIcon
              role="status"
              title={`确认将 ${money(value.amount)} 元的认定申请提交给 ${approverName} 审核？`}
            />
          )}
        </Space>
      </Form>
    </FormModalShell>
  );
}
