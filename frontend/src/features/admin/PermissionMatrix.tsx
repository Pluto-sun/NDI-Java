import { Card, Checkbox, Table, Tree } from 'antd';
import {
  APPROVAL_RULE_ITEMS,
  LOCKED_ADMIN_PAGES,
  PERMISSION_ACTION_COLUMNS,
  PERMISSION_MODULE_GROUPS,
  type PermissionPageItem,
} from '../../shared/auth/permissions';
import type { usePermissionDraft } from './usePermissionDraft';
export function PermissionMatrix({ model }: { model: ReturnType<typeof usePermissionDraft> }) {
  const {
    selectedRole,
    draft,
    handleToggleModuleViewAll,
    handleTogglePageAction,
    handleToggleApproval,
  } = model;
  if (!selectedRole) return null;
  return (
    <>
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
      <section className="panel permission-section" aria-labelledby="approval-permission-heading">
        <div className="panel-top">
          <div>
            <h2 id="approval-permission-heading">二、审批流转权限</h2>
            <p className="subtle">
              控制 {APPROVAL_RULE_ITEMS.length}
              组业务审批的发起与审批人资格；审批人候选列表与待办箱实时联动。项目与计收审批在满足既有发起业务资格、同时具备发起与审批权限且组织范围合法时可选择本人。
            </p>
          </div>
        </div>

        <Table
          aria-label="审批流转权限"
          sticky
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={APPROVAL_RULE_ITEMS}
          scroll={{ x: 760 }}
          columns={[
            { title: '审批规则', dataIndex: 'label' },
            {
              title: '允许发起',
              key: 'initiate',
              render: (_, rule) => (
                <Checkbox
                  checked={draft.has(rule.initiateKey)}
                  aria-label={rule.label + ' - 允许发起'}
                  onChange={(e) => handleToggleApproval(rule.initiateKey, e.target.checked)}
                />
              ),
            },
            {
              title: '允许审批',
              key: 'approve',
              render: (_, rule) => (
                <Checkbox
                  checked={draft.has(rule.approveKey)}
                  aria-label={rule.label + ' - 允许审批'}
                  onChange={(e) => handleToggleApproval(rule.approveKey, e.target.checked)}
                />
              ),
            },
            { title: '范围与流转说明', dataIndex: 'scopeHint', width: 370 },
          ]}
        />
      </section>
    </>
  );
}
