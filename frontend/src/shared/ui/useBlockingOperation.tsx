import { Modal, Spin } from 'antd';
import { useLayoutEffect, useRef, useState } from 'react';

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
      styles={{
        body: {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          padding: '24px 16px',
          textAlign: 'center',
          userSelect: 'none',
        },
      }}
    >
      <Spin size="large" />
      <p role="status" aria-live="polite" style={{ margin: 0, color: '#1F2329' }}>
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
