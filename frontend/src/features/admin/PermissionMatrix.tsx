import { Card, Checkbox, Table, Tree } from 'antd';
import {
  LOCKED_ADMIN_PAGES,
  PERMISSION_ACTION_COLUMNS,
  PERMISSION_MODULE_GROUPS,
  type PermissionPageItem,
} from '../../shared/auth/permissions';
import type { usePermissionDraft } from './usePermissionDraft';
export function PermissionMatrix({ model }: { model: ReturnType<typeof usePermissionDraft> }) {
  const { selectedRole, draft, handleToggleModuleViewAll, handleTogglePageAction } = model;
  if (!selectedRole) return null;
  return (
    <section className="panel permission-section" aria-labelledby="page-permission-heading">
      <div className="panel-top">
        <div>
          <h2 id="page-permission-heading">一、页面访问与操作权限</h2>
          <p className="subtle">
            取消某页「页面访问」将自动取消并禁用该页下属全部操作权限；删除操作均为逻辑软删除，且自动拦截存在待审批单据的记录。
          </p>
        </div>
      </div>

      {PERMISSION_MODULE_GROUPS.map((group) => (
        <Card
          key={group.id}
          size="small"
          title={group.title}

          extra={
            group.items.length > 1 && (
              <Checkbox
                checked={group.items.every(
                  (item) => !item.actions.view || draft.has(item.actions.view),
                )}
                onChange={(e) => handleToggleModuleViewAll(group.items, e.target.checked)}
              >
                全选本组页面访问
              </Checkbox>
            )
          }
        >
          <p>{group.description}</p>
          <Table<PermissionPageItem>
            aria-label={group.title + '权限矩阵'}
            dataSource={group.items}
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 760 }}
            tableLayout="fixed"
            sticky
            columns={[
              {
                title: '页面 / 模块',
                key: 'page',
                width: '32%',
                fixed: 'left',
                render: (_, item) => (
                  <>
                    {item.label}
                    {item.note && <small style={{ display: 'block' }}>{item.note}</small>}
                  </>
                ),
              },
              ...PERMISSION_ACTION_COLUMNS.map((col) => ({
                key: col.key,
                align: 'center' as const,
                title: col.label,
                render: (_: unknown, item: PermissionPageItem) => {
                  const key = item.actions[col.key];
                  if (!key) return <span aria-label="不适用">—</span>;
                  const disabled =
                    col.key !== 'view' && !!item.actions.view && !draft.has(item.actions.view);
                  return (
                    <Checkbox
                      aria-label={item.label + ' - ' + col.label}
                      disabled={disabled}
                      checked={!disabled && draft.has(key)}
                      onChange={(e) => handleTogglePageAction(item, col.key, e.target.checked)}
                    />
                  );
                },
              })),
            ]}
          />
        </Card>
      ))}
      {selectedRole.lockedAdmin && (
        <Card title="系统管理（固定锁定）" extra="防锁死保护">
          <p>系统管理分组全部页面仅「系统管理员」可见且不可取消，不会出现在普通角色可配项中。</p>
          <Tree
            selectable={false}
            checkable
            checkedKeys={LOCKED_ADMIN_PAGES.map((page) => page.route)}
            treeData={LOCKED_ADMIN_PAGES.map((page) => ({
              key: page.route,
              title: page.label + ' ' + page.route,
              disabled: true,
            }))}
          />
        </Card>
      )}
    </section>
  );
}
