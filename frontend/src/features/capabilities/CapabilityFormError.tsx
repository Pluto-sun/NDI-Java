import { useEffect, useRef } from 'react';
/** 保留表单输入，并将失败说明带入键盘焦点，便于修正后重试。 */
export function CapabilityFormError({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  return message ? (
    <div ref={ref} tabIndex={-1} role="alert" className="feedback feedback-error">
      {message}
    </div>
  ) : null;
}
