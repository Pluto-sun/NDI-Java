import { Alert, Button, Space, Spin } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Feedback({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'error' | 'success';
}) {
  if (tone === 'success') return <SuccessNotice>{children}</SuccessNotice>;
  return (
    <div
      className={`ndi-antd-scope feedback feedback-${tone}`}
      role={tone === 'error' ? undefined : 'status'}
      style={{ marginBlock: 4 }}
    >
      <Alert type={tone === 'error' ? 'error' : 'info'} showIcon title={children} />
    </div>
  );
}

export function Loading({ tip = '正在加载…' }: { tip?: string } = {}) {
  return (
    <div
      className="ndi-antd-scope"
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '16px 0',
        color: '#5A606D',
      }}
    >
      <Spin size="small" />
      <span>{tip}</span>
    </div>
  );
}

/** 结果提示独立计时，持续性错误和加载状态仍由 Feedback 保留。 */
function SuccessNotice({ children }: { children: ReactNode }) {
  const [remaining, setRemaining] = useState(5_000);
  const paused = useRef({ hover: false, focus: false });
  const message = children;
  useEffect(() => {
    setRemaining(5_000);
  }, [message]);
  const visible = remaining > 0;
  useEffect(() => {
    if (!visible) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - previous;
      previous = now;
      if (!paused.current.hover && !paused.current.focus) {
        setRemaining((value) => Math.max(0, value - elapsed));
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [visible]);

  if (remaining <= 0) return null;

  return (
    <div
      className="ndi-antd-scope feedback feedback-success transient-notice"
      role="status"
      style={{ marginBlock: 4 }}
      onMouseEnter={() => {
        paused.current.hover = true;
      }}
      onMouseLeave={() => {
        paused.current.hover = false;
      }}
      onFocusCapture={() => {
        paused.current.focus = true;
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) paused.current.focus = false;
      }}
    >
      <Alert
        type="success"
        showIcon
        title={
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span>{children}</span>
            <Space orientation="horizontal" size={6}>
              <span
                className="tabular-nums"
                aria-hidden="true"
                style={{ fontSize: 12, color: '#5A606D' }}
              >
                {Math.ceil(remaining / 1000)}s
              </span>
              <Button
                type="link"
                size="small"
                aria-label="关闭成功提示"
                onClick={() => setRemaining(0)}
                style={{ paddingInline: 4 }}
              >
                关闭
              </Button>
            </Space>
          </div>
        }
      />
    </div>
  );
}
