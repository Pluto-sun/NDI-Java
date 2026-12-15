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
  // TODO(API): 后端按当前角色动态权限（approvals:view / notifications:view）过滤待审批与未读消息计数接口
  const { counts, failed } = useNotificationCounts(actorId);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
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
    <div className="topbar-message-center" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`topbar-message-trigger${open ? ' topbar-message-trigger-open' : ''}`}
        aria-label={summaryLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={summaryLabel}
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          className="topbar-message-icon"
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span
          className={`topbar-message-badge${failed ? ' topbar-message-badge-error' : ''}${totalCount === 0 ? ' topbar-message-badge-zero' : ''}`}
          aria-hidden="true"
        >
          {totalBadge}
        </span>
      </button>

      {open && (
        <div
          id={menuId}
          className="topbar-message-dropdown"
          role="menu"
          aria-label="消息与审批入口"
        >
          <div className="topbar-message-dropdown-head">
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
                className="topbar-message-item"
                onClick={() => setOpen(false)}
              >
                <div className="topbar-message-item-text">
                  <strong>审批待办</strong>
                  <small>查看待我处理的阶段推进、变更、计收与评审单据</small>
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
                className="topbar-message-item"
                onClick={() => setOpen(false)}
              >
                <div className="topbar-message-item-text">
                  <strong>消息通知</strong>
                  <small>审批结果通知与项目督办提醒</small>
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
      )}
    </div>
  );
}
