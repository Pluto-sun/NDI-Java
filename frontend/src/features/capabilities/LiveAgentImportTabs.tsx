import { Tabs } from 'antd';
export function LiveAgentImportTabs({
  monthly,
  disabled,
  onChange,
}: {
  monthly: boolean;
  disabled: boolean;
  onChange: (monthly: boolean) => void;
}) {
  return (
    <Tabs
      aria-label="导入内容"
      activeKey={monthly ? 'monthly' : 'agents'}
      onChange={(key) => onChange(key === 'monthly')}
      items={[
        { key: 'agents', label: 'Excel 已上线智能体指标追踪导入', disabled },
        { key: 'monthly', label: '月度 Token 导入', disabled },
      ]}
    />
  );
}
