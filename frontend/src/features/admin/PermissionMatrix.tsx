import { shellPrefix } from '../../shared/ui/shellTestIds';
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
    <section
      data-testid="permission-matrix-root"
      className="panel permission-section"
      aria-labelledby="page-permission-heading"
    >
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
          data-testid={'permission-group-' + shellPrefix(group.id, 'module')}
          size="small"
          title={group.title}

          extra={
            group.items.length > 1 && (
              <Checkbox
                data-testid="permission-group-select-all"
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
                      data-testid={
                        'permission-' +
                        shellPrefix(item.id, 'page') +
                        '-' +
                        shellPrefix(col.key, 'action')
                      }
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
      <Card
        size="small"
        data-testid="permission-matrix-locked-admin-pages"
        title="仅系统管理员专属页（锁定，不可向其他角色开放）"
        extra={
          selectedRole.lockedAdmin
            ? `防锁死保护 · 共 ${LOCKED_ADMIN_PAGES.length} 项`
            : `仅系统管理员可见 · 共 ${LOCKED_ADMIN_PAGES.length} 项`
        }
      >
        <p>
          以下 {LOCKED_ADMIN_PAGES.length}{' '}
          个纯系统配置页固定归属「系统管理员（SYSTEM_ADMIN）」，不可取消授权，亦不可向其他角色开放配置。
        </p>
        <Tree
          selectable={false}
          checkable
          checkedKeys={selectedRole.lockedAdmin ? LOCKED_ADMIN_PAGES.map((page) => page.route) : []}
          treeData={LOCKED_ADMIN_PAGES.map((page) => ({
            key: page.route,
            title: `${page.label}（${page.route}）`,
            disabled: true,
          }))}
        />
      </Card>
    </section>
  );
}
