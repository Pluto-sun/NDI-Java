import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import type { AdminAccount, AdminConfiguration } from './api';
export function ReviewerTable({
  items,
  configuration,
  open,
}: {
  items: AdminAccount[];
  configuration: AdminConfiguration | null;
  open: (user: AdminAccount, transfer?: boolean) => void;
}) {
  return (
    <ManagementTable
      scope="ReviewerTable"
      sticky
      size="small"
      style={{ fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: '暂无数据' }}
      rowKey={(user) => user.id}
      dataSource={items}
      columns={[
        {
          title: '姓名 / 登录名',
          key: '姓名 / 登录名',
          render: (_, user) => (
            <>
              {user.displayName}
              <br />
              <small>{user.loginName}</small>
            </>
          ),
        },
        {
          title: '负责省份',
          key: '负责省份',
          render: (_, user) => (
            <>
              {user.reviewerProvinceIds
                .map((id) => configuration?.provinces.find((p) => p.id === id)?.name)
                .join('、') || '未分配'}
            </>
          ),
        },
        {
          title: '账号状态',
          key: '账号状态',
          render: (_, user) => <>{user.enabled ? '已启用' : '已停用'}</>,
        },
        {
          title: '操作',
          key: '操作',
          width: 116,
          fixed: 'right',
          render: (_, user) => (
            <TableActionCell
              items={[
                {
                  key: 'configure',
                  label: '配置',
                  disabled: !user.enabled,
                  onClick: () => open(user),
                },
                {
                  key: 'handover',
                  label: '交接',
                  disabled: !user.reviewerProvinceIds.length,
                  onClick: () => open(user, true),
                },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
