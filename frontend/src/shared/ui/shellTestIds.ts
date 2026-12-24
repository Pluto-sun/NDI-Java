import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  type ReactNode,
} from 'react';
import { Button, Flex, Space } from 'antd';

export function shellPrefix(prefix: string | undefined, fallback: string) {
  return (
    prefix
      ?.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || fallback
  );
}

export const LedgerPrefix = createContext<string | undefined>(undefined);
export type OverlayIds = { cancel: string; submit: string; edit?: string };
export const OverlayTestIds = createContext<OverlayIds | undefined>(undefined);

// Only inspect public action slots. Never traverse form fields or business components.
export function actionIds(node: ReactNode, ids?: OverlayIds): ReactNode {
  if (!ids) return node;
  if (Array.isArray(node)) return Children.map(node, (child) => actionIds(child, ids));
  if (
    !isValidElement<{
      children?: ReactNode;
      'data-testid'?: string;
      htmlType?: string;
      type?: string;
    }>(node)
  )
    return node;
  const { children, htmlType, type } = node.props;
  if (
    node.type === Fragment ||
    node.type === Space ||
    node.type === Flex ||
    node.type === 'div' ||
    node.type === 'span'
  ) {
    return cloneElement(node, { children: actionIds(children, ids) });
  }
  if ((node.type !== Button && node.type !== 'button') || node.props['data-testid'] != null)
    return node;
  const label = typeof children === 'string' ? children.trim() : '';
  const id =
    htmlType === 'submit' || type === 'submit' || /^(提交|保存)/.test(label)
      ? ids.submit
      : label === '取消'
        ? ids.cancel
        : label.startsWith('编辑')
          ? ids.edit
          : undefined;
  return id ? cloneElement(node, { 'data-testid': id }) : node;
}
