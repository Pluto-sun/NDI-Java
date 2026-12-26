import { Modal, Spin } from 'antd';
import { type KeyboardEvent, type MouseEvent, useLayoutEffect, useRef, useState } from 'react';

function focusBlockingDialog(status: HTMLParagraphElement | null) {
  const dialog = status?.closest<HTMLElement>('[role="dialog"]');
  if (!dialog) return;
  const previous = document.activeElement;
  // Portal 在布局阶段挂入文档，绘制前就要接管焦点，不能等入场动画结束。
  queueMicrotask(() => {
    if (dialog.isConnected) dialog.focus({ preventScroll: true });
  });
  return () => {
    queueMicrotask(() => {
      if (
        document.activeElement === document.body &&
        previous instanceof HTMLElement &&
        previous.isConnected
      ) {
        previous.focus({ preventScroll: true });
      }
    });
  };
}

function BlockingOverlay({ message }: { message: string }) {
  return (
    <Modal
      open
      title="正在处理"
      centered
      closable={false}
      mask={{ closable: false }}
      keyboard={false}
      footer={null}
      width={320}
      destroyOnHidden
      rootClassName="ndi-antd-scope"
      wrapProps={{
        'data-testid': 'shared-blocking-overlay',
        onMouseDownCapture: (event: MouseEvent) => event.preventDefault(),
        onKeyDown: (event: KeyboardEvent) => {
          // 只读进度框没有可切换的控件，避免 Tab 离开或按键冒泡到外层表单。
          if (event.key === 'Tab') event.preventDefault();
          event.stopPropagation();
        },
      }}
      styles={{
        wrapper: { userSelect: 'none' },
        body: {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          padding: '24px 16px',
          textAlign: 'center',
        },
      }}
    >
      <Spin size="large" />
      <p
        ref={focusBlockingDialog}
        role="status"
        aria-live="polite"
        style={{ margin: 0, color: '#1F2329' }}
      >
        {message}
      </p>
    </Modal>
  );
}

/** 用独立的 Antd Modal 阻塞层盖住当前页面或对话框，并阻止重复提交。 */
export function useBlockingOperation() {
  const controller = useRef<AbortController | null>(null);
  const [message, setMessage] = useState('');

  useLayoutEffect(() => () => controller.current?.abort(), []);

  async function run(label: string, work: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const operation = new AbortController();
    controller.current = operation;
    setMessage(label);
    const timeout = window.setTimeout(
      () =>
        operation.abort(
          new DOMException('请求超时，请刷新任务或列表核对处理结果。', 'TimeoutError'),
        ),
      10 * 60_000,
    );
    try {
      await work(operation.signal);
    } finally {
      window.clearTimeout(timeout);
      controller.current = null;
      if (operation.signal.reason?.name !== 'AbortError') setMessage('');
    }
  }

  return { run, overlay: message ? <BlockingOverlay message={message} /> : null };
}
