import { Tooltip } from 'antd';
import { useLayoutEffect, useRef, useState } from 'react';

export function FeedbackSummary({ content }: { content: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setOverflow(el.scrollWidth > el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [content]);
  return (
    <Tooltip
      trigger={['hover', 'focus']}
      styles={{ container: { maxHeight: '60vh', overflowY: 'auto' } }}
      title={
        overflow ? (
          <span style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{content}</span>
        ) : null
      }
    >
      <span
        data-testid="feedback-summary-text"
        ref={ref}
        tabIndex={overflow ? 0 : undefined}
        style={{
          display: 'block',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
        }}
      >
        {content}
      </span>
    </Tooltip>
  );
}
