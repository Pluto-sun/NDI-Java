import { App } from 'antd';
import { useRef, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import { ApprovalDecisionDialog } from '../../shared/approval/ApprovalDecisionDialog';
import { withdrawUnifiedApproval, type UnifiedApprovalItem } from './unifiedApprovalsApi';

export function WithdrawApprovalDialog({
  item,
  onClose,
  onRefresh,
}: {
  item: UnifiedApprovalItem;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const { message } = App.useApp();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await withdrawUnifiedApproval(item);
      message.success('申请已撤销');
      onRefresh();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        message.warning('申请状态已变化，正在刷新审批列表');
        onRefresh();
        return;
      }
      setError(
        cause instanceof ApiError && cause.status === 403
          ? '当前账号无权撤回该申请'
          : cause instanceof Error
            ? cause.message
            : '撤回失败，请重试',
      );
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <ApprovalDecisionDialog
      testIdPrefix="approval-withdraw"
      title="撤回申请"
      description={`确认撤回「${item.title}」？撤回后审批人将无法继续审批。`}
      confirmLabel="确认撤回"
      cancelLabel="保留申请"
      busy={busy}
      error={error}
      onClose={onClose}
      onConfirm={confirm}
    />
  );
}
