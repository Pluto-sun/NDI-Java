import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import {
  getRolePermission,
  listRolePermissions,
  resetRolePermission,
  saveRolePermission,
} from './rolePermissionsApi';
import { Feedback } from '../../shared/ui/Feedback';
import { Modal } from '../../shared/ui/Modal';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import {
  ALL_BUSINESS_VIEW_ROUTES,
  APPROVAL_RULE_ITEMS,
  LOCKED_ADMIN_PAGES,
  PERMISSION_ACTION_COLUMNS,
  PERMISSION_MODULE_GROUPS,
  togglePagePermission,
  type PermissionAction,
  type PermissionPageItem,
  type RoleDefinition,
  type RolePermissionRecord,
} from '../../shared/auth/permissions';
import {
  AGENT_PROMOTION_PERMISSION_KEYS,
  selectAgentPromotionPermissions,
} from './agentPromotionPermissions';
import './RolePermissionsPage.css';

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

const scopeLabels: Record<string, string> = {
  NATIONAL: '全国范围',
  PROVINCE: '本省范围',
  CITY: '本地市范围',
  REVIEWER: '所负责省分',
};

export function RolePermissionsPage() {
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [records, setRecords] = useState<Record<string, RolePermissionRecord>>({});
  const [selectedRoleCode, setSelectedRoleCode] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [draft, setDraft] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingSwitchRole, setPendingSwitchRole] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const selectedRole = useMemo(
    () => roles.find((role) => role.code === selectedRoleCode) ?? null,
    [roles, selectedRoleCode],
  );
  const currentRecord = selectedRole ? records[selectedRole.code] : undefined;
  const savedSet = useMemo(() => new Set(currentRecord?.permissions ?? []), [currentRecord]);
  const isDirty = useMemo(() => !setsEqual(draft, savedSet), [draft, savedSet]);

  const promotionSelected = AGENT_PROMOTION_PERMISSION_KEYS.every((key) => draft.has(key));

  const filteredRoles = useMemo(() => {
    const keyword = roleSearch.trim().toLowerCase();
    if (!keyword) return roles;
    return roles.filter(
      (role) =>
        role.label.toLowerCase().includes(keyword) ||
        role.code.toLowerCase().includes(keyword) ||
        (scopeLabels[role.scope] ?? role.scope).toLowerCase().includes(keyword),
    );
  }, [roles, roleSearch]);

  const hasAnyBusinessPage = useMemo(
    () => ALL_BUSINESS_VIEW_ROUTES.some((entry) => draft.has(entry.key)),
    [draft],
  );

  const hasApprovalWithoutInbox = useMemo(() => {
    const hasApproveRule = APPROVAL_RULE_ITEMS.some((rule) => draft.has(rule.approveKey));
    return hasApproveRule && !draft.has('approvals:view');
  }, [draft]);

  useEffect(() => {
    const abort = new AbortController();
    listRolePermissions(abort.signal)
      .then((catalog) => {
        if (abort.signal.aborted) return;
        const role = catalog.roles[0]?.code ?? '';
        setRoles(catalog.roles);
        setRecords(catalog.records);
        setSelectedRoleCode(role);
        setDraft(new Set(catalog.records[role]?.permissions ?? []));
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted)
          setError(cause instanceof Error ? cause.message : '加载角色权限配置失败，请重试');
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, []);

  function applyRoleSelection(roleCode: string) {
    setSelectedRoleCode(roleCode);
    setDraft(new Set(records[roleCode]?.permissions ?? []));
    setNotice('');
    setError('');
    setPendingSwitchRole(null);
  }

  function handleSelectRole(roleCode: string) {
    if (saving || resetting || roleCode === selectedRoleCode) return;
    if (isDirty) {
      setPendingSwitchRole(roleCode);
      return;
    }
    applyRoleSelection(roleCode);
  }

  function handleTogglePageAction(
    item: PermissionPageItem,
    action: PermissionAction,
    checked: boolean,
  ) {
    if (saving || resetting) return;
    setNotice('');
    setError('');
    setDraft((current) => togglePagePermission(current, item, action, checked));
  }

  function handleSelectPromotion() {
    if (!selectedRole || !currentRecord || loading || saving || resetting || promotionSelected)
      return;
    setDraft(selectAgentPromotionPermissions);
    setError('');
    setNotice('已勾选开发中转已上线所需的四项权限，请点击「保存配置」生效');
  }

  function handleToggleApproval(key: string, checked: boolean) {
    if (saving || resetting) return;
    setNotice('');
    setError('');
    setDraft((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function handleToggleModuleViewAll(groupItems: PermissionPageItem[], checked: boolean) {
    if (saving || resetting) return;
    setNotice('');
    setError('');
    setDraft((current) => {
      let next = new Set(current);
      for (const item of groupItems) {
        next = togglePagePermission(next, item, 'view', checked);
      }
      return next;
    });
  }

  async function showChangeError(cause: unknown, role: string, fallback: string) {
    if (cause instanceof ApiError && cause.code === 'ROLE_PERMISSION_VERSION_CONFLICT') {
      try {
        const latest = await getRolePermission(role);
        setRecords((previous) => ({ ...previous, [role]: latest }));
      } catch (refreshError) {
        setError(refreshError instanceof Error ? refreshError.message : '读取最新权限失败，请重试');
        return;
      }
    }
    setError(cause instanceof Error ? cause.message : fallback);
  }

  async function handleSave() {
    if (!selectedRole || !currentRecord || saving || resetting) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await saveRolePermission(
        selectedRole.code,
        currentRecord.version,
        [...draft].sort(),
      );
      setRecords((previous) => ({ ...previous, [updated.roleCode]: updated }));
      setDraft(new Set(updated.permissions));
      setNotice('已保存；在线用户重新登录后更新菜单，后端接口校验即时生效');
    } catch (cause) {
      await showChangeError(cause, selectedRole.code, '保存角色权限配置失败，请重试');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmReset() {
    if (!selectedRole || !currentRecord || saving || resetting) return;
    setResetting(true);
    setError('');
    setNotice('');
    try {
      const updated = await resetRolePermission(selectedRole.code, currentRecord.version);
      setRecords((previous) => ({ ...previous, [updated.roleCode]: updated }));
      setDraft(new Set(updated.permissions));
      setNotice(
        `已将「${selectedRole.label}」恢复为系统初始默认权限；在线用户重新登录后更新菜单，后端接口校验即时生效`,
      );
    } catch (cause) {
      await showChangeError(cause, selectedRole.code, '恢复默认权限失败，请重试');
    } finally {
      setConfirmReset(false);
      setResetting(false);
    }
  }

  return (
    <section className="role-permissions-page" aria-label="角色权限配置">
      {loading && <p role="status">正在加载角色权限配置…</p>}
      <div className="page-heading role-permissions-heading" style={{ justifyContent: 'flex-end' }}>
        <div className="inline-actions">
          <InfoTooltip
            content="按角色配置页面访问、业务操作与审批流转权限；多角色账号按并集生效，数据范围自动继承角色固有组织范围。"
            label="角色权限生效规则"
            align="right"
          />
          <button
            type="button"
            className="secondary-button"
            disabled={
              !selectedRole || !currentRecord || loading || saving || resetting || promotionSelected
            }
            onClick={handleSelectPromotion}
            title={
              promotionSelected
                ? '所需四项权限已全部勾选；未保存修改仍需保存配置'
                : '仅修改当前角色草稿，保存配置后生效'
            }
          >
            快捷勾选：开发中转已上线
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={!selectedRole || saving || resetting}
            onClick={() => {
              setError('');
              setConfirmReset(true);
            }}
          >
            恢复默认
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={!selectedRole || saving || resetting || !isDirty}
            onClick={() => void handleSave()}
          >
            {saving ? '保存中…' : '保存配置'}
          </button>
        </div>
      </div>

      {selectedRole && promotionSelected && (
        <p className="subtle" role="status">
          开发中转已上线所需四项权限已全部勾选
        </p>
      )}
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <div className="role-permissions-layout">
        <aside className="panel role-selector-panel" aria-label="角色列表">
          <div className="role-selector-head">
            <h2>系统角色（{roles.length}）</h2>
            <input
              type="search"
              value={roleSearch}
              onChange={(event) => setRoleSearch(event.target.value)}
              placeholder="筛选角色名称、编码或范围"
              aria-label="筛选角色"
            />
          </div>
          {!loading && filteredRoles.length === 0 ? (
            <div className="role-empty-state" role="status">
              <p>未找到匹配的角色</p>
              <button type="button" className="text-button" onClick={() => setRoleSearch('')}>
                清空筛选条件
              </button>
            </div>
          ) : (
            <ul className="role-list" role="listbox" aria-label="选择要配置的角色">
              {filteredRoles.map((role) => {
                const active = role.code === selectedRoleCode;
                const count = active ? draft.size : (records[role.code]?.permissions.length ?? 0);
                return (
                  <li key={role.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`role-option${active ? ' role-option-active' : ''}`}
                      onClick={() => handleSelectRole(role.code)}
                    >
                      <div className="role-option-top">
                        <strong>{role.label}</strong>
                        {active && isDirty && <span className="role-dirty-badge">未保存</span>}
                      </div>
                      <div className="role-option-meta">
                        <span className="role-scope-tag">
                          {scopeLabels[role.scope] ?? role.scope}
                        </span>
                        <span className="role-count-text">{count} 项权限</span>
                      </div>
                      <code className="role-code-text">{role.code}</code>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <div className="role-matrix-workspace">
          {!selectedRole ? (
            <section className="panel role-empty-workspace">
              <h2>请选择角色</h2>
              <p>从左侧选择系统角色以查看并配置其页面访问、操作及审批权限。</p>
            </section>
          ) : (
            <>
              <section className="panel role-summary-bar" aria-label="当前角色概览">
                <div className="role-summary-main">
                  <div className="role-summary-title">
                    <h2>{selectedRole.label}</h2>
                    <span className="role-scope-pill">
                      {scopeLabels[selectedRole.scope] ?? selectedRole.scope}
                    </span>
                    {selectedRole.lockedAdmin && (
                      <span className="role-lock-pill">系统管理权限固定锁定</span>
                    )}
                    {isDirty && <span className="role-dirty-pill">存在未保存修改</span>}
                  </div>
                  <p className="role-summary-desc">{selectedRole.description}</p>
                </div>
                <dl className="role-summary-stats">
                  <div>
                    <dt>已勾选权限</dt>
                    <dd>{draft.size} 项</dd>
                  </div>
                  <div>
                    <dt>最近更新</dt>
                    <dd>
                      {currentRecord
                        ? new Date(currentRecord.updatedAt).toLocaleString('zh-CN')
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </section>

              {!hasAnyBusinessPage && (
                <div className="permission-validation-banner" role="alert">
                  <strong>落地页提醒：</strong>
                  当前角色未勾选任何业务页面访问权；若仅拥有此角色，用户登录后将自动跳转至「个人设置」（/account）。
                </div>
              )}

              {hasApprovalWithoutInbox && (
                <div className="permission-validation-banner" role="alert">
                  <strong>配置校验提示：</strong>
                  已为当前角色勾选审批处理权限，但未开启「消息与审批 -
                  审批待办」页面访问权，建议同时勾选以便从顶栏消息入口进入待办箱处理。
                </div>
              )}

              <section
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

                <div className="permission-groups">
                  {PERMISSION_MODULE_GROUPS.map((group) => {
                    const allViewChecked = group.items.every(
                      (item) => !item.actions.view || draft.has(item.actions.view),
                    );
                    return (
                      <div key={group.id} className="permission-group-card">
                        <div className="permission-group-header">
                          <div>
                            <h3>{group.title}</h3>
                            <span>{group.description}</span>
                          </div>
                          {group.items.length > 1 && (
                            <label className="group-toggle-all">
                              <input
                                type="checkbox"
                                checked={allViewChecked}
                                onChange={(event) =>
                                  handleToggleModuleViewAll(group.items, event.target.checked)
                                }
                              />
                              全选本组页面访问
                            </label>
                          )}
                        </div>
                        <table
                          className="permission-matrix-table"
                          aria-label={`${group.title}权限矩阵`}
                        >
                          <thead>
                            <tr>
                              <th scope="col" className="col-page">
                                页面 / 模块
                              </th>
                              {PERMISSION_ACTION_COLUMNS.map((col) => (
                                <th key={col.key} scope="col" className="col-action">
                                  {col.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {group.items.map((item) => {
                              const viewKey = item.actions.view;
                              const viewChecked = viewKey ? draft.has(viewKey) : true;
                              return (
                                <tr
                                  key={item.id}
                                  className={!viewChecked ? 'permission-row-muted' : undefined}
                                >
                                  <th scope="row" className="col-page">
                                    <span className="page-name">{item.label}</span>
                                    {item.note && <small className="page-note">{item.note}</small>}
                                  </th>
                                  {PERMISSION_ACTION_COLUMNS.map((col) => {
                                    const key = item.actions[col.key];
                                    if (!key) {
                                      return (
                                        <td key={col.key} className="col-action cell-na">
                                          <span aria-hidden="true">—</span>
                                          <span className="sr-only">不适用</span>
                                        </td>
                                      );
                                    }
                                    const isView = col.key === 'view';
                                    const disabled = !isView && !viewChecked;
                                    const checked = !disabled && draft.has(key);
                                    return (
                                      <td key={col.key} className="col-action">
                                        <label
                                          className={`matrix-checkbox${disabled ? ' matrix-checkbox-disabled' : ''}`}
                                          title={
                                            disabled
                                              ? `请先开启「${item.label}」页面访问权`
                                              : `${item.label} - ${col.label}`
                                          }
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={disabled}
                                            aria-label={`${item.label} - ${col.label}`}
                                            onChange={(event) =>
                                              handleTogglePageAction(
                                                item,
                                                col.key,
                                                event.target.checked,
                                              )
                                            }
                                          />
                                        </label>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}

                  {selectedRole.lockedAdmin && (
                    <div className="permission-group-card permission-group-locked">
                      <div className="permission-group-header">
                        <div>
                          <h3>系统管理（固定锁定）</h3>
                          <span>
                            系统管理分组全部页面仅「系统管理员」可见且不可取消，不会出现在普通角色可配项中。
                          </span>
                        </div>
                        <span className="role-lock-pill">防锁死保护</span>
                      </div>
                      <div className="locked-pages-grid">
                        {LOCKED_ADMIN_PAGES.map((page) => (
                          <label key={page.route} className="locked-page-chip">
                            <input type="checkbox" checked disabled readOnly />
                            <span>{page.label}</span>
                            <code>{page.route}</code>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section
                className="panel permission-section"
                aria-labelledby="approval-permission-heading"
              >
                <div className="panel-top">
                  <div>
                    <h2 id="approval-permission-heading">二、审批流转权限</h2>
                    <p className="subtle">
                      控制 5
                      组业务审批的发起与审批人资格；审批人候选列表与待办箱实时联动。项目与计收审批在满足既有发起业务资格、同时具备发起与审批权限且组织范围合法时可选择本人。
                    </p>
                  </div>
                </div>
                <table
                  className="permission-matrix-table approval-matrix-table"
                  aria-label="审批流转权限"
                >
                  <thead>
                    <tr>
                      <th scope="col" className="col-approval-rule">
                        审批规则
                      </th>
                      <th scope="col" className="col-approval-action">
                        允许发起
                      </th>
                      <th scope="col" className="col-approval-action">
                        允许审批
                      </th>
                      <th scope="col" className="col-approval-hint">
                        范围与流转说明
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {APPROVAL_RULE_ITEMS.map((rule) => (
                      <tr key={rule.id}>
                        <th scope="row" className="col-approval-rule">
                          <span className="page-name">{rule.label}</span>
                        </th>
                        <td className="col-approval-action">
                          <label className="matrix-checkbox">
                            <input
                              type="checkbox"
                              checked={draft.has(rule.initiateKey)}
                              aria-label={`${rule.label} - 允许发起`}
                              onChange={(event) =>
                                handleToggleApproval(rule.initiateKey, event.target.checked)
                              }
                            />
                          </label>
                        </td>
                        <td className="col-approval-action">
                          <label className="matrix-checkbox">
                            <input
                              type="checkbox"
                              checked={draft.has(rule.approveKey)}
                              aria-label={`${rule.label} - 允许审批`}
                              onChange={(event) =>
                                handleToggleApproval(rule.approveKey, event.target.checked)
                              }
                            />
                          </label>
                        </td>
                        <td className="col-approval-hint">{rule.scopeHint}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
        </div>
      </div>

      {confirmReset && selectedRole && (
        <Modal title="确认恢复默认权限" busy={resetting} onClose={() => setConfirmReset(false)}>
          <h2 tabIndex={-1}>将「{selectedRole.label}」恢复为系统初始默认权限？</h2>
          <p>
            恢复后将覆盖该角色当前的页面访问、操作及审批流转配置，并记录系统审计日志。在线用户重新登录后更新菜单，后端接口校验即时生效。
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={resetting}
              onClick={() => setConfirmReset(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={resetting}
              onClick={() => void handleConfirmReset()}
            >
              {resetting ? '正在恢复…' : '确认恢复默认'}
            </button>
          </div>
        </Modal>
      )}

      {pendingSwitchRole && (
        <Modal title="未保存的权限变更" onClose={() => setPendingSwitchRole(null)}>
          <h2 tabIndex={-1}>当前角色有尚未保存的修改，是否放弃并切换？</h2>
          <p>
            你已修改「{selectedRole?.label}
            」的权限勾选但尚未点击「保存配置」。继续切换将放弃本次未保存改动。
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setPendingSwitchRole(null)}
            >
              留在当前角色
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => applyRoleSelection(pendingSwitchRole)}
            >
              放弃修改并切换
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

export default RolePermissionsPage;
