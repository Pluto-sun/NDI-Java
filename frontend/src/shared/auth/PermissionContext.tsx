import { createContext, useContext, type ReactNode } from 'react';
import { firstAccessibleRoute } from './permissions';

export interface PermissionContextValue {
  permissions: ReadonlySet<string>;
  isAdmin: boolean;
  hasPermission: (key: string) => boolean;
  hasAnyPermission: (...keys: string[]) => boolean;
  fallbackRoute: string;
}

const defaultContext: PermissionContextValue = {
  permissions: new Set<string>(),
  isAdmin: false,
  hasPermission: () => false,
  hasAnyPermission: () => false,
  fallbackRoute: '/account',
};

const PermissionContext = createContext<PermissionContextValue>(defaultContext);

export function PermissionProvider({
  permissions,
  isAdmin,
  children,
}: {
  permissions: ReadonlySet<string>;
  isAdmin: boolean;
  children: ReactNode;
}) {
  const value: PermissionContextValue = {
    permissions,
    isAdmin,
    hasPermission: (key: string) => permissions.has(key),
    hasAnyPermission: (...keys: string[]) => keys.some((key) => permissions.has(key)),
    fallbackRoute: firstAccessibleRoute(permissions),
  };
  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}

export function usePermissions(): PermissionContextValue {
  return useContext(PermissionContext);
}
