import { Button, Modal as AntdModal, Space } from 'antd';
import type { ReactNode } from 'react';

/**
 * 过渡兼容对话框包装器（底层切至 Antd 6 Modal）：
 * 保留既有 Props 契约以兼容包 2/3 未迁移页面及 LedgerRouteModal，
 * 新页面请直接使用 AppModal 或 DetailDrawer。
 */
export function Modal({
  title,
  className,
  children,
  renderHeading,
  renderActions,
  onClose,
  busy = false,
}: {
  title: string;
  className?: string;
  children: ReactNode;
  renderHeading?: (busy: boolean) => ReactNode;
  renderActions?: (busy: boolean) => ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const isRouteModal = className?.includes('ledger-route-modal');

  return (
    <AntdModal
      open
      centered
      closable={false}
      mask={{ closable: false }}
      keyboard={!busy}
      footer={null}
      destroyOnHidden
      width={isRouteModal ? 'min(1120px, 94vw)' : 720}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onClose();
      }}
      className={className}
      rootClassName="ndi-antd-scope"
      styles={{
        header: {
          marginBottom: 12,
          paddingBottom: 10,
          borderBottom: '1px solid #EAECEF',
        },
        body: {
          maxHeight: '76vh',
          overflowY: 'auto',
        },
      }}
      title={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            width: '100%',
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            {renderHeading ? renderHeading(busy) : <strong>{title}</strong>}
          </div>
          <Space orientation="horizontal" size={8} style={{ flexShrink: 0 }}>
            {renderActions?.(busy)}
            <Button
              type="text"
              size="small"
              aria-label={`关闭${title}`}
              disabled={busy}
              onClick={() => {
                if (!busy) onClose();
              }}
            >
              关闭 ×
            </Button>
          </Space>
        </div>
      }
    >
      <div
        className="modal-content"
        aria-label={title}
        style={isRouteModal ? { overflow: 'visible' } : undefined}
      >
        {children}
      </div>
    </AntdModal>
  );
}
