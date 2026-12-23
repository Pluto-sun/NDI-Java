import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Alert, Button, Checkbox, Col, Form, Input, Row, Select, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { projectsApi } from '../../shared/projects/api';
import { changeFieldLabels } from '../../shared/projects/majorChangeFields';
import type {
  InitiatorLevel,
  ProjectChangeField,
  ProjectDetail,
  ProjectUser,
  ReferenceData,
} from '../../shared/projects/types';

const STAGE_ORDER = ['SOLUTION_EXCHANGE', 'BIDDING', 'CONVERTED', 'LEGACY_SIGNED'];
const CATEGORY_CODES: Partial<Record<ProjectChangeField, string>> = {
  NETWORK_AMOUNT: 'NETWORK',
  GEWU_AMOUNT: 'GEWU',
  BIG_DATA_AMOUNT: 'BIG_DATA',
  WANGWU_AMOUNT: 'WANGWU',
};

export function MajorChangeForm({
  project,
  level,
  approvers,
  reference,
  busy,
  disabled,
  triggerContainer,
  onBusyChange,
  onSubmitted,
}: {
  project: ProjectDetail;
  level: InitiatorLevel;
  approvers: ProjectUser[];
  reference: ReferenceData;
  busy: boolean;
  disabled: boolean;
  triggerContainer: HTMLDivElement | null;
  onBusyChange: (value: boolean) => void;
  onSubmitted: (id: string) => void;
}) {
  const [selected, setSelected] = useState<ProjectChangeField[]>(['PROJECT_NAME']);
  const [values, setValues] = useState<Partial<Record<ProjectChangeField, string>>>({});
  const [approverId, setApproverId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setApproverId('');
  }, [level, project.id]);

  function currentValue(field: ProjectChangeField) {
    if (field === 'PROJECT_NAME') return project.projectName;
    if (field === 'TOTAL_AMOUNT') return `${project.totalAmount} 万元`;
    if (field === 'STAGE') {
      return (
        reference.stages.find((stage) => stage.code === project.currentStageCode)?.label ??
        project.currentStageCode
      );
    }
    const value = project.categoryAmounts.find(
      (item) => item.categoryCode === CATEGORY_CODES[field],
    );
    return value ? `${value.expectedAmount} 万元` : '未选择';
  }

  async function submit() {
    if (!approverId) {
      setError('请选择重大变更审批人。');
      return;
    }
    if (!reason.trim()) {
      setError('请填写变更原因。');
      return;
    }
    if (selected.some((field) => !(values[field]?.trim() ?? ''))) {
      setError('请完整填写所有已勾选字段的调整后内容。');
      return;
    }
    setError('');
    onBusyChange(true);
    try {
      const result = await projectsApi.submitMajorChange(project.id, {
        changeType: 'FIELD_CHANGES',
        initiatorLevel: level,
        approverId,
        reason: reason.trim(),
        items: selected.map((fieldCode) => ({
          fieldCode,
          newValue: values[fieldCode]?.trim() ?? '',
        })),
      });
      onSubmitted(result.id);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '重大变更申请失败');
    } finally {
      onBusyChange(false);
    }
  }

  const trigger = (
    <Button
      size="small"
      disabled={disabled}
      onClick={() => {
        setError('');
        setSelected(['PROJECT_NAME']);
        setValues({});
        setApproverId('');
        setReason('');
        setOpen(true);
      }}
    >
      发起重大变更
    </Button>
  );

  const stageOptions = reference.stages
    .filter(
      (stage) =>
        stage.code === 'TERMINATED' ||
        (STAGE_ORDER.indexOf(stage.code) >= 0 &&
          STAGE_ORDER.indexOf(stage.code) < 2 &&
          STAGE_ORDER.indexOf(stage.code) < STAGE_ORDER.indexOf(project.currentStageCode)),
    )
    .map((stage) => ({ value: stage.code, label: stage.label }));

  return (
    <>
      {triggerContainer ? createPortal(trigger, triggerContainer) : trigger}
      <FormModalShell
        open={open}
        title="重大变更申请"
        width={680}
        footer={null}
        submitting={busy}
        onCancel={() => setOpen(false)}
      >
        <Form
          id="major-change-form"
          layout="vertical"
          size="small"
          aria-label="重大变更申请"
          onFinish={() => void submit()}
        >
          <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
            支持一份申请修改多个字段。勾选的金额必须填写，分类金额合计不得超过变更后的项目总金额；未勾选字段保持当前值。
          </Typography.Paragraph>
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}

          <Form.Item label="选择变更字段">
            <Row gutter={[8, 8]}>
              {(Object.keys(changeFieldLabels) as ProjectChangeField[]).map((field) => (
                <Col key={field} span={8}>
                  <Checkbox
                    disabled={busy || disabled}
                    checked={selected.includes(field)}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? [...current, field]
                          : current.filter((item) => item !== field),
                      )
                    }
                  >
                    变更{changeFieldLabels[field]}
                  </Checkbox>
                </Col>
              ))}
            </Row>
          </Form.Item>

          <Row gutter={12}>
            {selected.map((field) => (
              <Col key={field} span={12}>
                <Form.Item
                  label={`调整后${changeFieldLabels[field]}${field !== 'PROJECT_NAME' && field !== 'STAGE' ? '（万元）' : ''}`}
                  extra={`当前：${currentValue(field)}`}
                  required
                >
                  {field === 'STAGE' ? (
                    <Select
                      disabled={busy || disabled}
                      placeholder="请选择前序阶段或已终止"
                      value={values[field] || undefined}
                      options={stageOptions}
                      onChange={(val) => setValues({ ...values, [field]: val ?? '' })}
                    />
                  ) : (
                    <Input
                      disabled={busy || disabled}
                      type={field === 'PROJECT_NAME' ? 'text' : 'number'}
                      min={field === 'PROJECT_NAME' ? undefined : '0'}
                      step={field === 'PROJECT_NAME' ? undefined : '0.01'}
                      maxLength={field === 'PROJECT_NAME' ? 200 : undefined}
                      className={field === 'PROJECT_NAME' ? undefined : 'tabular-nums'}
                      value={values[field] ?? ''}
                      onChange={(event) => setValues({ ...values, [field]: event.target.value })}
                    />
                  )}
                </Form.Item>
              </Col>
            ))}

            <Col span={12}>
              <Form.Item label="重大变更审批人" required>
                <Select
                  aria-label="重大变更审批人"
                  disabled={busy || disabled}
                  showSearch
                  optionFilterProp="label"
                  placeholder="请选择审批人"
                  value={approverId || undefined}
                  options={approvers.map((user) => ({ value: user.id, label: user.displayName }))}
                  onChange={(val) => setApproverId(val ?? '')}
                />
              </Form.Item>
            </Col>

            <Col span={24}>
              <Form.Item label="变更原因" required>
                <Input.TextArea
                  disabled={busy || disabled}
                  rows={3}
                  maxLength={2000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>

          {values.STAGE === 'TERMINATED' && selected.includes('STAGE') && (
            <Alert
              type="warning"
              showIcon
              title="终止后项目只读，已有合同等字段保留。"
              style={{ marginBottom: 12 }}
            />
          )}

          <OverlayActions
            values={[selected, values, approverId, reason]}
            busy={busy}
            onCancel={() => setOpen(false)}
          >
            <Button
              type="primary"
              form="major-change-form"
              htmlType="submit"
              loading={busy}
              disabled={busy || disabled || !approvers.length || !selected.length}
            >
              {busy ? '提交中…' : '提交重大变更申请'}
            </Button>
          </OverlayActions>
        </Form>
      </FormModalShell>
    </>
  );
}
