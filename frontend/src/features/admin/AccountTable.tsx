import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { StatusTag, EmptyState } from '../../shared/ui/OverlayShell';
import { TableActionCell } from '../../shared/ui/TableActionCell';
import { type AdminAccount, type AdminConfiguration } from './api';

export type Action =
  { type: 'edit'; user: AdminAccount | null } | { type: 'reset'; user: AdminAccount };

export function AccountTable({
  resetEmpty,
  items,
  configuration,
  busy,
  begin,
  myId,
  changeStatus,
}: {
  resetEmpty?: () => void;
  items: AdminAccount[];
  configuration: AdminConfiguration | null;
  busy: boolean;
  begin: (next: Action) => void;
  myId: string;
  changeStatus: (user: AdminAccount) => Promise<void>;
}) {
  return (
    <ManagementTable
      scope="AccountTable"
      sticky
      aria-label="账号列表"
      size="small"
      style={{ fontVariantNumeric: 'tabular-nums' }}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: <EmptyState onReset={resetEmpty} /> }}
      rowKey={(user) => user.id}
      dataSource={items}
      columns={[
        {
          title: '账号与姓名',
          key: '账号与姓名',
          render: (_, user) => (
            <>
              <strong>{user.displayName}</strong>
              <br />
              {user.loginName}
              <br />
              <span className="subtle">{user.email ?? '未填写邮箱'}</span>
            </>
          ),
        },
        {
          title: '角色与归属',
          key: '角色与归属',
          render: (_, user) => (
            <>
              {user.roleCodes
                .map(
                  (role) => configuration?.roles.find((item) => item.code === role)?.label ?? role,
                )
                .join('、')}
              <br />
              <span className="subtle">
                {user.roleCodes.includes('INTERFACE_REVIEWER')
                  ? user.reviewerProvinceIds
                      .map(
                        (id) =>
                          configuration?.provinces.find((province) => province.id === id)?.name ??
                          '省分不可用',
                      )
                      .join('、') || '未配置负责范围'
                  : user.provinceId
                    ? (configuration?.provinces.find((province) => province.id === user.provinceId)
                        ?.name ?? '归属省分不可用')
                    : user.roleCodes.includes('INTERFACE_REVIEWER')
                      ? '未配置负责范围'
                      : '全国'}
                {user.cityId
                  ? ` / ${configuration?.cities.find((city) => city.id === user.cityId)?.name ?? '归属地市不可用'}`
                  : ''}
              </span>
            </>
          ),
        },
        {
          title: '状态',
          key: '状态',
          render: (_, user) => (
            <>
              <StatusTag tone={user.enabled ? 'success' : 'default'}>
                {user.enabled ? '已启用' : '已停用'}
              </StatusTag>
              {!user.passwordInitialized && (
                <>
                  <br />
                  <span className="subtle">尚未设置密码</span>
                </>
              )}
            </>
          ),
        },
        {
          title: '操作',
          key: '操作',
          width: 148,
          fixed: 'right',
          render: (_, user) => (
            <TableActionCell
              maxPrimary={1}
              items={[
                {
                  key: 'edit',
                  label: '编辑账号',
                  disabled: busy,
                  onClick: () => begin({ type: 'edit', user }),
                },
                {
                  key: 'status',
                  label: (
                    <span title={user.id === myId ? '不能停用自己' : undefined}>
                      {user.enabled ? '停用账号' : '启用账号'}
                    </span>
                  ),
                  disabled: busy || user.id === myId,
                  danger: user.enabled,
                  onClick: () => changeStatus(user),
                  confirm: {
                    title: user.enabled ? '确认停用账号' : '确认启用账号',
                    description: (
                      <>
                        {' '}
                        {user.displayName}（{user.loginName}）<br />
                        {user.enabled
                          ? '停用将立即撤销该账号的全部会话，不能再登录或参与业务操作。'
                          : '启用不会恢复已经撤销的会话，账号本人需要重新登录。'}
                      </>
                    ),
                    okText: '确认变更',
                    cancelText: '取消变更',
                  },
                },
                {
                  key: 'reset',
                  label: '重置密码',
                  disabled: busy,
                  onClick: () => begin({ type: 'reset', user }),
                },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
