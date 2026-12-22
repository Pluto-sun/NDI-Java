import { Steps } from 'antd';
import type { ReactNode } from 'react';

export function ImportStepsShell({
  step,
  completed,
  mapping,
  children,
}: {
  step: number;
  completed: boolean;
  mapping?: boolean;
  children: ReactNode;
}) {
  const labels = mapping
    ? ['上传文件', '字段映射', completed ? '导入结果' : '预检与导入']
    : ['上传文件', '校验修正', '导入结果'];
  return (
    <div className="tabular-nums" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Steps
        size="small"
        aria-label="导入步骤"
        current={completed ? 2 : step - 1}
        items={labels.map((title) => ({ title }))}
      />
      {children}
    </div>
  );
}
