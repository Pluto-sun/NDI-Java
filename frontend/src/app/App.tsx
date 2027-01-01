import { TableAccount } from '../shared/list-columns/ResizableTable';
import { Button, Layout } from 'antd';
import { Suspense, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { ActorPicker } from '../features/local-auth/ActorPicker';
import { PermissionProvider } from '../shared/auth/PermissionContext';
import { cockpitTab } from '../shared/cockpit/navigation';
import { firstAccessibleRoute } from '../shared/auth/permissions';
import { BrandLogo } from '../shared/ui/BrandLogo';
import { Feedback, Loading } from '../shared/ui/Feedback';
import { AppHeader } from './AppHeader';
import { revenueCockpitPath, schedulingCockpitPath, wangwuCockpitPath } from './CockpitLink';
import { ModuleNavigation } from './ModuleNavigation';
import { RevenueCockpit, SchedulingCockpit, WangwuCockpit, WorkbenchPage } from './lazyPages';
import { pageTitle } from './pageTitle';
import { AppRoutes } from './routes';
import { useAppSession } from './useAppSession';

import { RouteErrorBoundary } from './RouteErrorBoundary';
import { readCollapsed, writeCollapsed } from './sidebarState';

const { Sider, Content } = Layout;

const ADMIN_WORKSPACE_ROUTES = new Set([
  '/admin/list-columns',
  '/admin/accounts',
  '/admin/permissions',
  '/admin/digital-product-mappings',
  '/admin/reviewer-provinces',
  '/revenue/organizations',
  '/admin/reminder-recipients',
]);

function WorkbenchTab() {
  useEffect(() => {
    if (window.name !== cockpitTab) window.name = 'ndi-workbench-tab';
  }, []);
  return null;
}

export function App() {
  const location = useLocation();
  const session = useAppSession();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return readCollapsed(window.localStorage);
    } catch {
      return false;
    }
  });

  if (session.loading) {
    return (
      <main className="entry">
        <Loading />
      </main>
    );
  }

  if (
    (!session.me || !session.reference) &&
    session.mode === 'SESSION' &&
    location.pathname !== '/login'
  ) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ returnTo: location.pathname + location.search + location.hash }}
      />
    );
  }

  if (!session.me || !session.reference) {
    if (session.mode !== 'LOCAL_ACTOR') {
      return (
        <LoginPage
          message={session.message}
          connectionError={session.error}
          onLogin={session.handleLogin}
        />
      );
    }
    return (
      <ActorPicker
        actors={session.actors}
        error={session.error}
        onSelect={session.loadAccount}
        onRetry={() => window.location.reload()}
      />
    );
  }

  const { me, reference, mode } = session;
  const isAdmin = me.roleCodes.includes('SYSTEM_ADMIN');
  const group = location.pathname.match(
    /^\/(?:projects|opportunities|approvals|scheduling|revenue|capability\/[^/]+)(?=\/|$)/,
  )?.[0];
  const routeKey = JSON.stringify([
    me.id,
    me.permissions,
    me.roleCodes,
    me.provinceId,
    me.cityId,
    me.reviewerProvinceIds,
    group ?? location.pathname + location.search,
  ]);
  const effectivePermissions = new Set(me.permissions);
  const fallbackRoute = firstAccessibleRoute(effectivePermissions);
  const can = (permissionKey: string) => effectivePermissions.has(permissionKey);

  const cockpitPath = location.pathname.replace(/\/$/, '');
  const isStandaloneWorkbench = cockpitPath === '/workbench';
  const standaloneCockpitNode =
    isStandaloneWorkbench && can('cockpit.projects:view') ? (
      <WorkbenchPage reference={reference} />
    ) : cockpitPath === schedulingCockpitPath && can('cockpit.scheduling:view') ? (
      <SchedulingCockpit />
    ) : cockpitPath === revenueCockpitPath && can('cockpit.revenue:view') ? (
      <RevenueCockpit />
    ) : cockpitPath === wangwuCockpitPath && can('cockpit.wangwu:view') ? (
      <WangwuCockpit />
    ) : null;

  if (
    ['/workbench', schedulingCockpitPath, revenueCockpitPath, wangwuCockpitPath].includes(
      cockpitPath,
    ) &&
    !standaloneCockpitNode
  ) {
    return <Navigate to={fallbackRoute} replace />;
  }
  if (standaloneCockpitNode) {
    return (
      <PermissionProvider permissions={effectivePermissions} isAdmin={isAdmin}>
        {/* 商机阶段由查询参数驱动，切换时保留驾驶舱已应用的月份。 */}
        <RouteErrorBoundary key={me.id + cockpitPath}>
          <Suspense fallback={<Loading />}>{standaloneCockpitNode}</Suspense>
        </RouteErrorBoundary>
      </PermissionProvider>
    );
  }

  const canCreate = can('projects:create');
  const canImport = can('projects:import');
  const title =
    location.pathname === '/projects/new' && !canCreate && canImport
      ? '项目创建'
      : pageTitle(location.pathname);

  const fullWidthRoute =
    location.pathname.startsWith('/projects') ||
    location.pathname.startsWith('/opportunities') ||
    location.pathname.startsWith('/benchmarks') ||
    location.pathname.startsWith('/revenue') ||
    location.pathname.startsWith('/scheduling') ||
    location.pathname.startsWith('/capability') ||
    location.pathname.startsWith('/approvals') ||
    location.pathname.startsWith('/notifications');
  const adminWorkspaceRoute = ADMIN_WORKSPACE_ROUTES.has(location.pathname);

  const contentClassName = adminWorkspaceRoute
    ? 'content admin-workspace'
    : fullWidthRoute
      ? 'content full-width-workspace'
      : 'content';

  return (
    <PermissionProvider permissions={effectivePermissions} isAdmin={isAdmin}>
      <TableAccount.Provider value={me.id}>
        <Layout className="app-shell ndi-antd-layout" data-testid="app-shell">
          {!['', '/login', '/external/gewu', '/workbench/capability'].includes(cockpitPath) && (
            <WorkbenchTab />
          )}
          <a className="skip-link" href="#main-content">
            跳到主内容
          </a>
          <Sider
            width={232}
            collapsed={collapsed}
            collapsedWidth={80}
            theme="light"
            className="sidebar ndi-antd-sider ndi-antd-scope"
            data-testid="app-sidebar"
          >
            <Button
              block
              aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
              aria-expanded={!collapsed}
              style={{ marginBottom: collapsed ? 0 : 14 }}
              onClick={() => {
                const next = !collapsed;
                setCollapsed(next);
                try {
                  writeCollapsed(window.localStorage, next);
                } catch {
                  /* Disabled storage */
                }
              }}
            >
              {collapsed ? '展开' : '折叠侧栏'}
            </Button>
            {!collapsed && <BrandLogo />}
            <ModuleNavigation
              collapsed={collapsed}
              canCreate={canCreate}
              canImport={canImport}
              admin={isAdmin}
              reviewAccess={can('capability.agent_reviews:view')}
            />
          </Sider>
          <Layout className="main-shell">
            <AppHeader
              me={me}
              mode={mode}
              title={title}
              canViewApprovals={can('approvals:view')}
              canViewNotifications={can('notifications:view')}
              loggingOut={session.loggingOut}
              confirmLogout={session.confirmLogout}
              logoutError={session.logoutError}
              onOpenLogoutConfirm={() => {
                session.setLogoutError('');
                session.setConfirmLogout(true);
              }}
              onCloseLogoutConfirm={() => session.setConfirmLogout(false)}
              onConfirmLogout={session.handleLogout}
              onSwitchActor={() => session.clearAccount()}
            />
            <Content className={contentClassName} id="main-content">
              {session.error && <Feedback tone="error">{session.error}</Feedback>}
              <RouteErrorBoundary key={routeKey}>
                <Suspense fallback={<Loading />}>
                  <AppRoutes
                    me={me}
                    profile={session.profile}
                    reference={reference}
                    mode={mode}
                    isAdmin={isAdmin}
                    can={can}
                    fallbackRoute={fallbackRoute}
                    loginTarget={session.loginTarget}
                    onReferenceChanged={session.handleReferenceChanged}
                    onProfileUpdated={session.handleProfileUpdated}
                    onClearAccount={session.clearAccount}
                  />
                </Suspense>
              </RouteErrorBoundary>
            </Content>
          </Layout>
        </Layout>
      </TableAccount.Provider>
    </PermissionProvider>
  );
}
