import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { Button } from 'antd';
import type { Configuration } from './ReminderRecipientsPage';
export function RecipientsTable({
  data,
  label,
  edit,
}: {
  data: (Configuration & { title: string })[];
  label: string;
  edit: (item: Configuration) => void;
}) {
  return (
    <ManagementTable
      scope="RecipientsTable"
      sticky
      aria-label={label}
      size="small"
      style={{ fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: '暂无数据' }}
      rowKey={(item) => item.key}
      dataSource={data}
      columns={[
        { title: '范围', key: '范围', render: (_, item) => <>{item.title}</> },
        {
          title: '已配置接收人及状态',
          key: '已配置接收人及状态',
          render: (_, item) => (
            <>
              {item.recipients.length
                ? item.recipients.map((user) => (
                    <div key={user.id}>
                      {user.name}（{user.loginName}）{!user.valid && <strong> · 已失效</strong>}
                    </div>
                  ))
                : '未配置'}
            </>
          ),
        },
        {
          title: '操作',
          key: '操作',
          fixed: 'right',
          render: (_, item) => (
            <>
              <Button htmlType="button" onClick={() => edit(item)}>
                配置
              </Button>
            </>
          ),
        },
      ]}
    />
  );
}
