import type { OverlayIds } from './shellTestIds';
import { Modal } from 'antd';
import type { ModalProps } from 'antd';
import type { ReactNode } from 'react';

export interface AppModalProps {
  actionTestIds?: OverlayIds;
  open: boolean;
  closeLabel?: string;
  title?: ReactNode;
  width?: ModalProps['width'];
  footer?: ModalProps['footer'];
  okText?: ReactNode;
  cancelText?: ReactNode;
  okDanger?: boolean;
  okDisabled?: boolean;
  submitting?: boolean;
  destroyOnHidden?: boolean;
  maskClosable?: boolean;
  centered?: boolean;
  onOk?: ModalProps['onOk'];
  onCancel?: ModalProps['onCancel'];
  styles?: ModalProps['styles'];
  className?: string;
  children?: ReactNode;
  'data-testid'?: string;
}

export function AppModal({
  actionTestIds,
  open,
  title,
  closeLabel,
  width = 560,
  footer,
  okText = '确定',
  cancelText = '取消',
  okDanger = false,
  okDisabled = false,
  submitting = false,
  destroyOnHidden = true,
  maskClosable = false,
  centered = true,
  onOk,
  onCancel,
  styles,
  className,
  children,
  'data-testid': testId,
}: AppModalProps) {
  const mergedStyles: ModalProps['styles'] =
    typeof styles === 'function'
      ? styles
      : {
          ...styles,
          body: {
            maxHeight: '72vh',
            overflowY: 'auto',
            ...styles?.body,
          },
        };

  return (
    <Modal
      open={open}
      title={title}
      width={width}
      footer={footer}
      okText={okText}
      cancelText={cancelText}
      confirmLoading={submitting}
      okButtonProps={{
        ...(actionTestIds && { 'data-testid': actionTestIds.submit }),
        danger: okDanger,
        disabled: submitting || okDisabled,
      }}
      cancelButtonProps={{
        ...(actionTestIds && { 'data-testid': actionTestIds.cancel }),
        disabled: submitting,
      }}
      closable={submitting ? false : closeLabel ? { 'aria-label': closeLabel } : true}
      mask={{ closable: !submitting && maskClosable }}
      keyboard={!submitting}
      destroyOnHidden={destroyOnHidden}
      centered={centered}
      onOk={onOk}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!submitting) onCancel?.(event);
      }}
      styles={mergedStyles}
      rootClassName={['ndi-antd-scope', className].filter(Boolean).join(' ')}
      modalRender={testId ? (node) => <div data-testid={testId}>{node}</div> : undefined}
    >
      <div className="ndi-antd-scope" style={{ minWidth: 0 }}>
        {children}
      </div>
    </Modal>
  );
}
