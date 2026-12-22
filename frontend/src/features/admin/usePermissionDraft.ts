import { useFeedback } from '../../shared/ui/feedbackService';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import {
  ALL_BUSINESS_VIEW_ROUTES,
  APPROVAL_RULE_ITEMS,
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
import {
  getRolePermission,
  listRolePermissions,
  resetRolePermission,
  saveRolePermission,
} from './rolePermissionsApi';

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

export const scopeLabels: Record<string, string> = {
  NATIONAL: '全国范围',
  PROVINCE: '本省范围',
  CITY: '本地市范围',
  REVIEWER: '所负责省分',
};

export function usePermissionDraft() {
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
  const { success } = useFeedback();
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
      setConfirmReset(false);
      success(
        `已将「${selectedRole.label}」恢复为系统初始默认权限；在线用户重新登录后更新菜单，后端接口校验即时生效`,
      );
    } catch (cause) {
      await showChangeError(cause, selectedRole.code, '恢复默认权限失败，请重试');
    } finally {
      setResetting(false);
    }
  }

  return {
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
    handleToggleModuleViewAll,
    handleTogglePageAction,
    handleToggleApproval,
    confirmReset,
    handleConfirmReset,
    pendingSwitchRole,
    setPendingSwitchRole,
    applyRoleSelection,
  };
}
