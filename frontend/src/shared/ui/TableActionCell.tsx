import { shellPrefix } from './shellTestIds';
import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Popconfirm, Space } from 'antd';
import type { MenuProps } from 'antd';
import type { ReactNode } from 'react';

export interface TableActionConfirm {
  title: ReactNode;
  description?: ReactNode;
  okText?: string;
  cancelText?: string;
}

export interface TableActionItem {
  key: string;
  label: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  hidden?: boolean;
  confirm?: TableActionConfirm;
  'data-testid'?: string;
}

export interface TableActionCellProps {
  items: TableActionItem[];
  maxPrimary?: number;
  moreAriaLabel?: string;
  'data-testid'?: string;
}

export function TableActionCell({
  items,
  maxPrimary = 2,
  moreAriaLabel = '更多操作',
  'data-testid': testId,
}: TableActionCellProps) {
  const { modal } = App.useApp();
  const visible = items.filter((item) => !item.hidden);
  if (visible.length === 0) return null;

  const primaryLimit = Math.max(0, Math.min(2, maxPrimary));
  const primary = visible.slice(0, primaryLimit);
  const overflow = visible.slice(primaryLimit);

  const actionId = (item: TableActionItem) =>
    item['data-testid'] ?? 'table-action-' + shellPrefix(item.key, 'item');
  const menuItems: MenuProps['items'] = overflow.map((item) => ({
    key: item.key,
    'data-testid': actionId(item),
    label: item.label,
    danger: item.danger,
    disabled: item.disabled || item.loading,
    onClick: () => {
      if (item.disabled || item.loading) return;
      if (item.confirm) {
        modal.confirm({
          title: item.confirm.title,
          content: item.confirm.description,
          okText: item.confirm.okText ?? '确认',
          cancelText: item.confirm.cancelText ?? '取消',
          okButtonProps: item.danger ? { danger: true } : undefined,
          onOk: () => item.onClick?.(),
        });
      } else {
        item.onClick?.();
      }
    },
  }));

  return (
    <Space
      orientation="horizontal"
      size={8}
      className="ndi-antd-scope"
      data-testid={testId ?? 'table-action-cell'}
      style={{ whiteSpace: 'nowrap', flexWrap: 'nowrap' }}
    >
      {primary.map((item) => {
        const button = (
          <Button
            key={item.key}
            type="link"
            size="small"
            danger={item.danger}
            disabled={item.disabled}
            loading={item.loading}
            data-testid={actionId(item)}
            onClick={item.confirm ? undefined : item.onClick}
            style={{ paddingInline: 0, border: 0, boxShadow: 'none', whiteSpace: 'nowrap' }}
          >
            {item.label}
          </Button>
        );

        if (item.confirm && !item.disabled) {
          return (
            <Popconfirm
              key={item.key}
              title={item.confirm.title}
              description={item.confirm.description}
              okText={item.confirm.okText ?? '确认'}
              cancelText={item.confirm.cancelText ?? '取消'}
              okButtonProps={item.danger ? { danger: true } : undefined}
              onConfirm={() => item.onClick?.()}
            >
              {button}
            </Popconfirm>
          );
        }

        return button;
      })}

      {overflow.length > 0 && (
        <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
          <Button
            type="link"
            size="small"
            icon={<MoreOutlined />}
            aria-label={moreAriaLabel}
            data-testid="table-action-more"
            style={{ paddingInline: 0, width: 16, border: 0 }}
          />
        </Dropdown>
      )}
    </Space>
  );
}
