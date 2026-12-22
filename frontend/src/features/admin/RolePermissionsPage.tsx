import './rolePermissions.css';
import { Button, Empty, Input, theme, Skeleton } from 'antd';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { Modal } from '../../shared/ui/Modal';
import { PermissionMatrix } from './PermissionMatrix';
import { scopeLabels, usePermissionDraft } from './usePermissionDraft';
export function RolePermissionsPage() {
  const { token } = theme.useToken();
  const model = usePermissionDraft();
  const {
    loading,
    selectedRole,
    currentRecord,
    saving,
    resetting,
    promotionSelected,
    handleSelectPromotion,
    setError,
    setConfirmReset,
    isDirty,
    handleSave,
    error,
    notice,
    roles,
    roleSearch,
    setRoleSearch,
    filteredRoles,
    selectedRoleCode,
    draft,
    records,
    handleSelectRole,
    hasAnyBusinessPage,
    hasApprovalWithoutInbox,
    confirmReset,
    handleConfirmReset,
    pendingSwitchRole,
    setPendingSwitchRole,
    applyRoleSelection,
  } = model;
  return (
    <LedgerPageShell compact className="role-permissions-page" aria-label="角色权限配置">
      <div
        className="role-permissions-heading"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
      >
        <h2>角色权限配置</h2>
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          <InfoTooltip
            content="按角色配置页面访问、业务操作与审批流转权限；多角色账号按并集生效，数据范围自动继承角色固有组织范围。"
            label="角色权限生效规则"
            align="right"
          />
          <Button
            htmlType="button"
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
          </Button>
          <Button
            htmlType="button"
            disabled={!selectedRole || saving || resetting}
            onClick={() => {
              setError('');
              setConfirmReset(true);
            }}
          >
            恢复默认
          </Button>
          <Button
            htmlType="button"
            color="primary"
            variant="outlined"
            disabled={!selectedRole || saving || resetting || !isDirty}
            onClick={() => void handleSave()}
          >
            {saving ? '保存中…' : '保存配置'}
          </Button>
        </div>
      </div>

      {loading && (
        <div role="status" aria-label="正在加载角色权限配置">
          <Skeleton active />
        </div>
      )}
      {selectedRole && promotionSelected && (
        <p className="subtle" role="status">
          开发中转已上线所需四项权限已全部勾选
        </p>
      )}
      {error && <Feedback tone="error">{error}</Feedback>}
      {notice && <Feedback tone="success">{notice}</Feedback>}

      <div style={{ display: 'grid', gridTemplateColumns: '230px minmax(0,1fr)', gap: 12 }}>
        <aside
          style={{
            borderInlineEnd: '1px solid ' + token.colorBorderSecondary,
            paddingInlineEnd: 12,
          }}
          className="panel role-selector-panel"
          aria-label="角色列表"
        >
          <div className="role-selector-head">
            <h2>系统角色（{roles.length}）</h2>
            <Input
              type="search"
              value={roleSearch}
              onChange={(event) => setRoleSearch(event.target.value)}
              placeholder="筛选角色名称、编码或范围"
              aria-label="筛选角色"
            />
          </div>
          {!loading && filteredRoles.length === 0 ? (
            <Empty description={<span role="status">未找到匹配的角色</span>}>
              <Button htmlType="button" type="link" onClick={() => setRoleSearch('')}>
                清空筛选条件
              </Button>
            </Empty>
          ) : (
            <ul
              style={{ listStyle: 'none', padding: 0 }}
              role="listbox"
              aria-label="选择要配置的角色"
            >
              {filteredRoles.map((role) => {
                const active = role.code === selectedRoleCode;
                const count = active ? draft.size : (records[role.code]?.permissions.length ?? 0);
                return (
                  <li key={role.code}>
                    <Button
                      htmlType="button"
                      role="option"
                      aria-selected={active}
                      style={{
                        width: '100%',
                        height: 'auto',
                        marginBottom: 6,
                        textAlign: 'left',
                        display: 'block',
                        borderColor: active ? token.colorPrimary : 'transparent',
                        background: active ? token.colorPrimaryBg : undefined,
                        boxShadow: 'none',
                        padding: '6px 10px',
                      }}
                      onClick={() => handleSelectRole(role.code)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{role.label}</strong>
                        {active && isDirty && <span className="role-dirty-badge">未保存</span>}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="role-scope-tag">
                          {scopeLabels[role.scope] ?? role.scope}
                        </span>
                        <span className="role-count-text">{count} 项权限</span>
                      </div>
                      <code className="role-code-text" title={role.code}>
                        {role.code}
                      </code>
                    </Button>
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
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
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
                <dl style={{ display: 'flex', gap: 20 }}>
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
                <div style={{ background: '#fffbe6', padding: 10, marginBlock: 10 }} role="alert">
                  <strong>落地页提醒：</strong>
                  当前角色未勾选任何业务页面访问权；若仅拥有此角色，用户登录后将自动跳转至「个人设置」（/account）。
                </div>
              )}
              {hasApprovalWithoutInbox && (
                <div style={{ background: '#fffbe6', padding: 10, marginBlock: 10 }} role="alert">
                  <strong>配置校验提示：</strong>
                  已为当前角色勾选审批处理权限，但未开启「消息与审批 -
                  审批待办」页面访问权，建议同时勾选以便从顶栏消息入口进入待办箱处理。
                </div>
              )}
              <PermissionMatrix model={model} />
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
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              marginBlock: 12,
            }}
          >
            <Button htmlType="button" disabled={resetting} onClick={() => setConfirmReset(false)}>
              取消
            </Button>
            <Button
              htmlType="button"
              type="primary"
              disabled={resetting}
              onClick={() => void handleConfirmReset()}
            >
              {resetting ? '正在恢复…' : '确认恢复默认'}
            </Button>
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
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              marginBlock: 12,
            }}
          >
            <Button htmlType="button" onClick={() => setPendingSwitchRole(null)}>
              留在当前角色
            </Button>
            <Button
              htmlType="button"
              type="primary"
              onClick={() => applyRoleSelection(pendingSwitchRole)}
            >
              放弃修改并切换
            </Button>
          </div>
        </Modal>
      )}
    </LedgerPageShell>
  );
}

export default RolePermissionsPage;
