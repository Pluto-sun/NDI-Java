import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { Input as AntInput, Form, Button } from 'antd';
import { useState } from 'react';
import { AppModal } from '../../shared/ui/AppModal';
import { actionBar } from './actionBar';
import { CapabilityFormError } from './CapabilityFormError';

import { Select } from '../../shared/ui/Select';

import { api, checkAmount, Entry } from './reviewModel';
export function DecisionForm({
  requestedAmount,
  action,
  close,
  save,
}: {
  requestedAmount: string;
  action: 'review' | 'return';
  close: () => void;
  save: (v: Record<string, unknown>) => Promise<void>;
}) {
  const [passed, setPassed] = useState(''),
    [agentStatus, setStatus] = useState(''),
    [explanation, setExplanation] = useState(''),
    [amount, setAmount] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <FormModalShell
      open
      footer={null}
      width={960}
      title={action === 'review' ? '完成评审' : '退回修改'}
      submitting={busy}
      onCancel={close}
    >
      <form
        id="review-decision"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            if (
              action === 'review' &&
              passed === '是' &&
              checkAmount(amount, '认定金额') > checkAmount(requestedAmount, '申请认定金额')
            )
              throw new Error('认定金额不能超过申请认定金额');
            await save(
              action === 'return'
                ? { reason: explanation }
                : {
                    conclusion: {
                      passed,
                      agentStatus,
                      explanation,
                      amount: amount.trim() || null,
                    },
                  },
            );
          } catch (e) {
            setError(e instanceof Error ? e.message : '办理失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <CapabilityFormError message={error} />
        <div className={action === 'review' && passed === '是' ? 'overlay-fields' : 'overlay-pair'}>
          {action === 'review' && (
            <>
              <Form.Item layout="vertical" required label="是否通过评阅">
                <Select
                  aria-label="是否通过评阅"
                  required
                  value={passed}
                  onChange={(e) => {
                    setPassed(e.target.value);
                    if (e.target.value === '否') setAmount('');
                  }}
                >
                  <option value="">请选择</option>
                  <option>是</option>
                  <option>否</option>
                </Select>
              </Form.Item>
              <Form.Item layout="vertical" required label="智能体状态">
                <Select
                  aria-label="智能体状态"
                  required
                  value={agentStatus}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">请选择</option>
                  {['待开发', '开发中', '已上线'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              </Form.Item>
            </>
          )}
          {action === 'review' && passed === '是' && (
            <Form.Item layout="vertical" required label="认定金额（万元）">
              <AntInput
                autoComplete="off"
                required
                aria-label="认定金额（万元）"
                placeholder="请输入金额，最多6位小数，超出自动截断"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Form.Item>
          )}
          <Form.Item
            layout="vertical"
            required={action === 'return'}
            label={action === 'return' ? '退回意见' : '评审说明'}
          >
            <AntInput.TextArea
              aria-label={action === 'return' ? '退回意见' : '评审说明'}
              placeholder="请输入意见"
              required={action === 'return'}
              maxLength={2000}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </Form.Item>
        </div>
        <OverlayActions busy={busy} onCancel={close}>
          <Button form="review-decision" htmlType="submit" type="primary" disabled={busy}>
            {busy ? '提交中…' : action === 'review' ? '确认完成评审' : '确认退回'}
          </Button>
        </OverlayActions>
      </form>
    </FormModalShell>
  );
}

export function DraftDeleteDialog({
  entry,
  close,
  deleted,
}: {
  entry: Entry;
  close: () => void;
  deleted: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <AppModal
      open
      footer={null}
      width={960}
      title="确认删除草稿"
      submitting={busy}
      onCancel={close}
    >
      <p>
        确认删除“{entry.fields['智能体应用项目名称'] || '未命名申请'}
        ”？删除后将从草稿列表移除，合同编号可重新使用。
      </p>
      <CapabilityFormError message={error} />
      <div style={actionBar}>
        <Button htmlType="button" disabled={busy} onClick={close}>
          取消
        </Button>
        <Button
          htmlType="button"
          type="primary"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError('');
            try {
              await api('/' + entry.id + '?version=' + entry.version, { method: 'DELETE' });
              await deleted();
            } catch (e) {
              setError(e instanceof Error ? e.message : '删除失败，请重试');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? '删除中…' : '确认删除'}
        </Button>
      </div>
    </AppModal>
  );
}
