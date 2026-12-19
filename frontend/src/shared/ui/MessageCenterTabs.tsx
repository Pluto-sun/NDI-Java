import { Tabs } from 'antd';
/** 消息及审批按业务分类展示，避免多个独立列表连续堆叠。 */
export function MessageCenterTabs({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; description: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <Tabs
        activeKey={value}
        onChange={onChange}
        items={options.map((option) => ({
          key: option.value,
          label: <span title={option.description}>{option.label}</span>,
        }))}
      />
    </div>
  );
}
