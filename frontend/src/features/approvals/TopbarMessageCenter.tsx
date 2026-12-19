import { BellOutlined } from '@ant-design/icons';
import { Button, Popover, Tag } from 'antd';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotificationCounts } from './useNotificationCounts';

function formatBadgeCount(value: number | undefined, failed: boolean): string {
  if (failed) return '!';
  if (value === undefined) return '…';
  if (value > 99) return '99+';
  return String(value);
}

export function TopbarMessageCenter({
  actorId,
  canViewApprovals,
  canViewNotifications,
}: {
  actorId: string;
  canViewApprovals: boolean;
  canViewNotifications: boolean;
}) {
  // 两页均无访问权限时，完全隐藏顶栏消息入口
  if (!canViewApprovals && !canViewNotifications) {
    return null;
  }

  return (
    <TopbarMessageCenterInner
      key={actorId}
      actorId={actorId}
      canViewApprovals={canViewApprovals}
      canViewNotifications={canViewNotifications}
    />
  );
}

function TopbarMessageCenterInner({
  actorId,
  canViewApprovals,
  canViewNotifications,
}: {
  actorId: string;
  canViewApprovals: boolean;
  canViewNotifications: boolean;
}) {
  const { counts, failed } = useNotificationCounts(actorId);
  const [open, setOpen] = useState(false);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  const approvalCount = counts?.pendingApprovalCount;
  const unreadCount = counts?.count;
  const totalCount =
    counts !== null
      ? (canViewApprovals ? counts.pendingApprovalCount : 0) +
        (canViewNotifications ? counts.count : 0)
      : undefined;

  const totalBadge = formatBadgeCount(totalCount, failed);
  const summaryLabel = failed
    ? '消息与审批数量加载失败'
    : totalCount === undefined
      ? '消息与审批数量加载中'
      : `消息与审批，共 ${totalCount} 项待处理或未读`;

  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      destroyOnHidden
      placement="bottomRight"
      content={
        <div
          id={menuId}
          className="topbar-message-dropdown"
          role="menu"
          aria-label="消息与审批入口"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>消息与审批</strong>
            <span>
              {failed ? '加载异常' : totalCount === undefined ? '加载中…' : `共 ${totalCount} 项`}
            </span>
          </div>

          <div className="topbar-message-items">
            {canViewApprovals && (
              <Link
                to="/approvals"
                role="menuitem"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 24,
                  paddingBlock: 10,
                }}
                onClick={() => setOpen(false)}
              >
                <div className="topbar-message-item-text">
                  <strong>审批待办</strong>
                  <small style={{ display: 'block', color: '#5A606D' }}>
                    查看待我处理的阶段推进、变更、计收与评审单据
                  </small>
                </div>
                <span
                  className={`nav-count topbar-item-count${approvalCount === 0 ? ' topbar-item-count-zero' : ''}`}
                >
                  {formatBadgeCount(approvalCount, failed)}
                </span>
              </Link>
            )}

            {canViewNotifications && (
              <Link
                to="/notifications"
                role="menuitem"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 24,
                  paddingBlock: 10,
                }}
                onClick={() => setOpen(false)}
              >
                <div className="topbar-message-item-text">
                  <strong>消息通知</strong>
                  <small style={{ display: 'block', color: '#5A606D' }}>
                    审批结果通知与项目督办提醒
                  </small>
                </div>
                <span
                  className={`nav-count topbar-item-count${unreadCount === 0 ? ' topbar-item-count-zero' : ''}`}
                >
                  {formatBadgeCount(unreadCount, failed)}
                </span>
              </Link>
            )}
          </div>

          {failed && (
            <div
              className="topbar-message-dropdown-foot topbar-message-dropdown-error"
              role="alert"
            >
              数量暂不可用，请稍后刷新重试。
            </div>
          )}

          {!failed && totalCount === 0 && (
            <div className="topbar-message-dropdown-foot" role="status">
              当前暂无待办审批与未读消息。
            </div>
          )}
        </div>
      }
    >
      <Button
        type="text"
        ref={buttonRef}
        icon={<BellOutlined />}
        aria-label={summaryLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={summaryLabel}
      >
        <Tag color={failed ? 'error' : totalCount ? 'red' : 'default'} data-testid="message-count">
          {totalBadge}
        </Tag>
      </Button>
    </Popover>
  );
}
