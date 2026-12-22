import { listSearch } from './ledgerDrawer';
import { createContext, Suspense, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loading } from './Feedback';
import { FormModalShell } from './OverlayShell';

const LedgerModalActionsContext = createContext<HTMLDivElement | null>(null);
const LedgerRouteCloseContext = createContext<(() => void) | null>(null);
export function useLedgerRouteClose() {
  return useContext(LedgerRouteCloseContext);
}

/**
 * 业务台账详情页操作区：
 * - 在 LedgerRouteModal 浮窗内时，自动传送至顶部标题栏右侧，与「关闭 ×」同一行对齐；
 * - 独立渲染（无浮窗上下文）时，回退为右上对齐的 `.page-heading.ledger-detail-actions`。
 */
export function LedgerDetailActions({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const host = useContext(LedgerModalActionsContext);
  if (host) {
    return createPortal(className ? <div className={className}>{children}</div> : children, host);
  }
  return (
    <div className={['page-heading', 'ledger-detail-actions', className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}

/**
 * 业务台账详情 / 新增 / 导入路由统一浮窗包装器：
 * - 底层渲染对应列表页（直达 URL 深链接时列表同样可见）
 * - 居中深色半透明遮罩浮窗 + 紧凑字号与表单控件
 * - 关闭时优先返回打开前页面（冷启动无站内历史则回退对应列表页）
 */
export function LedgerRouteModal({
  title,
  fallbackPath,
  background,
  renderHeading,
  contentOwnsModal = false,
  children,
}: {
  title: string;
  fallbackPath: string;
  background: ReactNode;
  renderHeading?: (busy: boolean) => ReactNode;
  contentOwnsModal?: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);

  function handleClose() {
    const historyIdx =
      typeof window.history.state === 'object' &&
      window.history.state !== null &&
      'idx' in window.history.state
        ? Number((window.history.state as { idx?: unknown }).idx)
        : 0;
    if (historyIdx > 0) {
      void navigate(-1);
    } else {
      void navigate(
        { pathname: fallbackPath, search: listSearch(fallbackPath, search) },
        { replace: true },
      );
    }
  }

  return (
    <>
      <div className="ledger-modal-backdrop-list" aria-hidden="true" inert>
        <Suspense fallback={<Loading />}>{background}</Suspense>
      </div>
      {contentOwnsModal ? (
        <LedgerRouteCloseContext.Provider value={handleClose}>
          <Suspense fallback={<Loading />}>{children}</Suspense>
        </LedgerRouteCloseContext.Provider>
      ) : (
        <FormModalShell
          open
          closeLabel={`关闭${title}`}
          width={960}
          footer={null}
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              {renderHeading?.(false) ?? title}
              <div ref={setActionsHost} />
            </div>
          }
          onCancel={handleClose}
        >
          <LedgerModalActionsContext.Provider value={actionsHost}>
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </LedgerModalActionsContext.Provider>
        </FormModalShell>
      )}
    </>
  );
}
