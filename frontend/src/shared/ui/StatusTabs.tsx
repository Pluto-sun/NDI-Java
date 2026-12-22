import { Tabs, type TabsProps } from 'antd';
export function StatusTabs({ label, ...props }: TabsProps & { label: string }) {
  return (
    <div className="ndi-status-tabs" role="group" aria-label={label}>
      <Tabs size="small" {...props} />
    </div>
  );
}
