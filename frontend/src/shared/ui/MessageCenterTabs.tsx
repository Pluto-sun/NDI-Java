import { Button, Space } from 'antd';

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
    <Space
      orientation="horizontal"
      size={8}
      wrap
      className="ndi-antd-scope"
      role="group"
      aria-label={label}
      style={{ width: '100%', marginBottom: 12 }}
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <Button
            key={option.value}
            type={active ? 'primary' : 'default'}
            ghost={active}
            aria-label={option.label}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            style={{
              height: 'auto',
              padding: '8px 14px',
              textAlign: 'left',
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: 2,
              backgroundColor: active ? '#FFF1F0' : '#FFFFFF',
              borderColor: active ? '#D61F26' : '#EAECEF',
              color: active ? '#D61F26' : '#1F2329',
            }}
          >
            <strong style={{ fontSize: 13, lineHeight: 1.4 }}>{option.label}</strong>
            <span
              style={{
                fontSize: 12,
                fontWeight: 400,
                color: active ? '#D61F26' : '#5A606D',
                opacity: active ? 0.85 : 1,
              }}
            >
              {option.description}
            </span>
          </Button>
        );
      })}
    </Space>
  );
}
