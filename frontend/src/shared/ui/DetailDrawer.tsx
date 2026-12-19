import { Drawer } from 'antd';
import type { DrawerProps } from 'antd';
import type { ReactNode } from 'react';

export interface DetailDrawerProps {
  open: boolean;
  title?: ReactNode;
  extra?: ReactNode;
  footer?: ReactNode;
  size?: DrawerProps['size'];
  placement?: DrawerProps['placement'];
  loading?: boolean;
  destroyOnHidden?: boolean;
  maskClosable?: boolean;
  closable?: boolean;
  onClose?: DrawerProps['onClose'];
  styles?: DrawerProps['styles'];
  className?: string;
  children?: ReactNode;
  'data-testid'?: string;
  'aria-label'?: string;
}

export function DetailDrawer({
  open,
  title,
  extra,
  footer,
  size = 720,
  placement = 'right',
  loading = false,
  destroyOnHidden = true,
  maskClosable = true,
  closable = true,
  onClose,
  styles,
  className,
  children,
  'data-testid': testId,
  'aria-label': ariaLabel,
}: DetailDrawerProps) {
  const mergedStyles: DrawerProps['styles'] =
    typeof styles === 'function'
      ? styles
      : {
          ...styles,
          header: {
            borderBottom: '1px solid #EAECEF',
            padding: '12px 20px',
            ...styles?.header,
          },
          body: {
            padding: 20,
            overflowY: 'auto',
            ...styles?.body,
          },
          footer: {
            borderTop: '1px solid #EAECEF',
            padding: '10px 20px',
            textAlign: 'right',
            ...styles?.footer,
          },
        };

  return (
    <Drawer
      open={open}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? '' : undefined}
      title={title}
      extra={extra}
      footer={footer}
      size={size}
      placement={placement}
      loading={loading}
      destroyOnHidden={destroyOnHidden}
      mask={{ closable: maskClosable }}
      closable={closable}
      onClose={onClose}
      styles={mergedStyles}
      rootClassName={['ndi-antd-scope', className].filter(Boolean).join(' ')}
    >
      <div className="ndi-antd-scope" data-testid={testId} style={{ minWidth: 0 }}>
        {children}
      </div>
    </Drawer>
  );
}
