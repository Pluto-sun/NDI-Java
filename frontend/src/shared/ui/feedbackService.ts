import { App } from 'antd';
import { createElement, type ReactNode } from 'react';
import type { AppModalProps } from './AppModal';

export function useFeedback() {
  const { message, notification } = App.useApp();
  return {
    success(content: ReactNode) {
      void message.success(createElement('span', { role: 'status' }, content));
    },
    notify(
      title: string,
      options: { detail?: ReactNode; actions?: ReactNode; error?: boolean } = {},
    ) {
      const { detail, actions, error } = options;
      notification.open({
        title,
        description: detail,
        actions,
        type: error ? 'error' : 'info',
        ...((error && detail != null) || actions != null ? { duration: 0 } : {}),
      });
    },
  };
}

export function confirmDanger(title: string, okText = '确认删除') {
  return {
    title,
    okText,
    okDanger: true,
    cancelText: '取消',
    width: 440,
  } satisfies Partial<AppModalProps>;
}
