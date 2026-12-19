import { Button, Space } from 'antd';

const pendingCollection = '待计收';

export const PROJECT_STAGE_TABS = [
  { code: '', label: '全部' },
  { code: 'SOLUTION_EXCHANGE', label: '方案交流' },
  { code: 'BIDDING', label: '招投标' },
  { code: 'SIGNED', label: '签约' },
  { code: 'COLLECTION', label: pendingCollection },
] as const;

export function displayImportedProjectStage(value: string) {
  return value === '计收' ? pendingCollection : value;
}

/** 即时应用的阶段筛选，列表和驾驶舱共享稳定代码及交互。 */
export function ProjectStageTabs({
  value,
  onChange,
}: {
  value: string;
  onChange: (stage: string) => void;
}) {
  return (
    <Space
      orientation="horizontal"
      size={6}
      wrap
      className="ndi-antd-scope"
      role="group"
      aria-label="项目阶段快捷筛选"
    >
      {PROJECT_STAGE_TABS.map((item) => {
        const active = value === item.code;
        return (
          <Button
            key={item.code}
            size="small"
            type={active ? 'primary' : 'default'}
            ghost={active}
            aria-pressed={active}
            onClick={() => onChange(item.code)}
            style={
              active
                ? {
                    backgroundColor: '#FFF1F0',
                    borderColor: '#D61F26',
                    color: '#D61F26',
                    fontWeight: 500,
                  }
                : undefined
            }
          >
            {item.label}
          </Button>
        );
      })}
    </Space>
  );
}
