import { Steps } from 'antd';
import type { ReactNode } from 'react';

export function ImportStepsShell({
  step,
  completed,
  children,
}: {
  step: number;
  completed: boolean;
  children: ReactNode;
}) {
  // 服务端步骤 2（映射）与 3（预检）均属于校验修正，结果只在确认完成后展示。
  return (
    <div className="tabular-nums" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Steps
        size="small"
        aria-label="导入步骤"
        current={completed ? 2 : step > 1 ? 1 : 0}
        items={['上传文件', '校验修正', '导入结果'].map((title) => ({ title }))}
      />
      {children}
    </div>
  );
}
