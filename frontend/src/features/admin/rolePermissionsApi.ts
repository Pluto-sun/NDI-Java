import { requestAt } from '../../shared/api/http';
import type { RoleDefinition, RolePermissionRecord } from '../../shared/auth/permissions';

const apiRoot = '/api/v1/admin';
const catalogPath = '/role-permissions';
const rolePath = (code: string) => `${catalogPath}/${encodeURIComponent(code)}`;

type RolePermissionCatalog = {
  roles: RoleDefinition[];
  records: Record<string, RolePermissionRecord>;
};

export function listRolePermissions(signal: AbortSignal) {
  return requestAt<RolePermissionCatalog>(apiRoot, catalogPath, { signal });
}

export function getRolePermission(code: string) {
  return requestAt<RolePermissionRecord>(apiRoot, rolePath(code));
}

export function saveRolePermission(code: string, version: number, permissions: string[]) {
  return requestAt<RolePermissionRecord>(apiRoot, rolePath(code), {
    method: 'PUT',
    body: JSON.stringify({ version, permissions }),
  });
}

export function resetRolePermission(code: string, version: number) {
  return requestAt<RolePermissionRecord>(apiRoot, `${rolePath(code)}/reset`, {
    method: 'POST',
    body: JSON.stringify({ version }),
  });
}
