import {
  GewuDevicesPage,
  GewuDeviceDetailPage,
  ImportGewuDevicesPage,
} from '../features/capabilities/GewuDevicesPage';
import { GewuUnavailablePage } from './GewuUnavailablePage';
import { AgentReviewPages } from '../features/capabilities/AgentReviewPages';
import ReminderRecipientsPage from '../features/admin/ReminderRecipientsPage';
import { resetLoginOrder } from '../shared/list-columns/loginOrder';
import { IntelligencePages, intelligenceTitles } from '../features/capabilities/IntelligencePages';
import {
  HistoricalSnapshotsPage,
  HistoricalSnapshotWizard,
} from '../features/admin/HistoricalSnapshotsPage';
import { BrandLogo } from '../shared/ui/BrandLogo';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { projectsApi } from '../features/projects/api';
import type { CurrentProjectUser, ProjectUser, ReferenceData } from '../features/projects/types';
import { ActorPicker } from '../features/local-auth/ActorPicker';
import { Feedback, Loading } from '../shared/ui/Feedback';
import {
  ApiError,
  configureSessionMode,
  getActorId,
  setActorId,
  SESSION_EXPIRED_EVENT,
} from '../shared/api/http';
import { authApi, type AccountProfile, type AuthenticationMode } from '../features/auth/api';
import { LoginPage } from '../features/auth/LoginPage';
import { AccountSettingsPage } from '../features/auth/AccountSettingsPage';
import { ModuleNavigation } from './ModuleNavigation';
import { TopbarMessageCenter } from '../features/approvals/TopbarMessageCenter';
import { firstAccessibleRoute } from '../shared/auth/permissions';
import { PermissionProvider } from '../shared/auth/PermissionContext';
import { schedulingCockpitPath, revenueCockpitPath, wangwuCockpitPath } from './CockpitLink';
import { pageTitle } from './pageTitle';
import { ProjectStageTabs } from '../shared/ui/ProjectStageTabs';
import { Modal } from '../shared/ui/Modal';
import { LedgerRouteModal } from '../shared/ui/LedgerRouteModal';
import {
  home,
  rememberLogout,
  resumeDestination,
  takeLogoutDestination,
} from './sessionDestination';

const ListColumnAdministrationPage = lazy(
  () => import('../features/admin/ListColumnAdministrationPage'),
);
const GewuDeploymentDetailPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((m) => ({
    default: m.GewuDeploymentDetailPage,
  })),
);
const ProductionDetailPage = lazy(() =>
  import('../features/production/ProductionPages').then((m) => ({
    default: m.ProductionDetailPage,
  })),
);
const GewuDeploymentsPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((module) => ({
    default: module.GewuDeploymentsPage,
  })),
);
const ImportGewuDeploymentsPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((module) => ({
    default: module.ImportGewuDeploymentsPage,
  })),
);
const ProductionListPage = lazy(() =>
  import('../features/production/ProductionPages').then((module) => ({
    default: module.ProductionListPage,
  })),
);
const NewProductionPage = lazy(() =>
  import('../features/production/ProductionPages').then((module) => ({
    default: module.NewProductionPage,
  })),
);
const ImportProductionPage = lazy(() =>
  import('../features/production/ProductionPages').then((module) => ({
    default: module.ImportProductionPage,
  })),
);

const WangwuCockpit = lazy(() => import('../features/wangwu-cockpit/WangwuCockpit'));
const RevenueCockpit = lazy(() => import('../features/revenue-cockpit/RevenueCockpit'));
const SchedulingCockpit = lazy(() => import('../features/scheduling-cockpit/SchedulingCockpit'));
const WorkbenchPage = lazy(() =>
  import('../features/workbench/WorkbenchPage').then((module) => ({
    default: module.WorkbenchPage,
  })),
);
const ProjectsPage = lazy(() =>
  import('../features/projects/ProjectsPage').then((module) => ({ default: module.ProjectsPage })),
);
const CreateProjectPage = lazy(() =>
  import('../features/projects/CreateProjectPage').then((module) => ({
    default: module.CreateProjectPage,
  })),
);
const ImportProjectsPage = lazy(() =>
  import('../features/projects/ImportProjectsPage').then((module) => ({
    default: module.ImportProjectsPage,
  })),
);
const ProjectDetailPage = lazy(() =>
  import('../features/projects/ProjectDetailPage').then((module) => ({
    default: module.ProjectDetailPage,
  })),
);
const RevenueOrganizationsPage = lazy(() =>
  import('../features/revenue/RevenueOrganizationsPage').then((m) => ({
    default: m.RevenueOrganizationsPage,
  })),
);
const RevenueListPage = lazy(() =>
  import('../features/revenue/RevenuePages').then((m) => ({ default: m.RevenueListPage })),
);
const NewRevenuePage = lazy(() =>
  import('../features/revenue/RevenuePages').then((m) => ({ default: m.NewRevenuePage })),
);
const ImportRevenuePage = lazy(() =>
  import('../features/revenue/RevenuePages').then((m) => ({ default: m.ImportRevenuePage })),
);
const RevenueDetailPage = lazy(() =>
  import('../features/revenue/RevenuePages').then((m) => ({ default: m.RevenueDetailPage })),
);
const ApprovalsPage = lazy(() =>
  import('../features/approvals/ApprovalsPage').then((module) => ({
    default: module.ApprovalsPage,
  })),
);
const ApprovalDetailPage = lazy(() =>
  import('../features/approvals/ApprovalsPage').then((module) => ({
    default: module.ApprovalDetailPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('../features/approvals/NotificationsPage').then((module) => ({
    default: module.NotificationsPage,
  })),
);
const AccountsPage = lazy(() =>
  import('../features/admin/AccountsPage').then((module) => ({ default: module.AccountsPage })),
);
const RolePermissionsPage = lazy(() =>
  import('../features/admin/RolePermissionsPage').then((module) => ({
    default: module.RolePermissionsPage,
  })),
);
const BackupsPage = lazy(() =>
  import('../features/admin/BackupsPage').then((module) => ({ default: module.BackupsPage })),
);
const InactivityAdministrationPage = lazy(() =>
  import('../features/admin/InactivityAdministrationPage').then((module) => ({
    default: module.InactivityAdministrationPage,
  })),
);
const ReviewerProvincesPage = lazy(() =>
  import('../features/admin/ReviewerProvincesPage').then((module) => ({
    default: module.ReviewerProvincesPage,
  })),
);

const emptyReference: ReferenceData = {
  readableProvinceIds: [],
  readableCityIds: [],
  provinces: [],
  cities: [],
  industries: [],
  categories: [],
  stages: [],
  applicationScenarios: [],
};

function verifyCurrentAccount(user: CurrentProjectUser) {
  if (
    !Array.isArray(user.permissions) ||
    !user.permissions.every((key) => typeof key === 'string')
  ) {
    throw new Error('未取得当前角色权限，请重新登录。');
  }
  return user;
}

async function accountReference(user: CurrentProjectUser, signal?: AbortSignal) {
  try {
    if (user.roleCodes.includes('SYSTEM_ADMIN'))
      return await projectsApi.adminReferenceData(signal);
    if (user.permissions.includes('projects:view')) return await projectsApi.referenceData(signal);
    if (user.permissions.includes('cockpit.projects:view'))
      return await projectsApi.cockpitReferenceData(signal);
    return emptyReference;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 403) return emptyReference;
    throw cause;
  }
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [actors, setActors] = useState<ProjectUser[]>([]);
  const [me, setMe] = useState<CurrentProjectUser | null>(null);
  const actorLoad = useRef<AbortController | null>(null);
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<AuthenticationMode | null>(null);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [message, setMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loginTarget, setLoginTarget] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState('');

  function clearAccount(notice = '') {
    actorLoad.current?.abort();
    resetLoginOrder();
    setActorId(null);
    setMe(null);
    setProfile(null);
    setReference(null);
    setMessage(notice);
  }

  async function loadSession(onAuthenticated?: (user: CurrentProjectUser) => Promise<void>) {
    const user = verifyCurrentAccount(await authApi.me());
    const dictionaries = await accountReference(user);
    await onAuthenticated?.(user);
    setProfile(user);
    setMe(user);
    setReference(dictionaries);
    setError('');
  }

  const loadAccount = useCallback(async (id: string) => {
    actorLoad.current?.abort();
    const abort = new AbortController();
    actorLoad.current = abort;
    setMe(null);
    setProfile(null);
    setReference(null);
    setActorId(id);
    setError('');
    try {
      const user = verifyCurrentAccount(await projectsApi.me(abort.signal));
      const dictionaries = await accountReference(user, abort.signal);
      if (abort.signal.aborted) return;
      setMe(user);
      setReference(dictionaries);
      setProfile(user);
    } catch (cause) {
      if (!abort.signal.aborted) {
        setActorId(null);
        setError(cause instanceof Error ? cause.message : '账号加载失败');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    authApi
      .mode()
      .then(async ({ mode: selectedMode }) => {
        if (!active) return;
        configureSessionMode(selectedMode === 'SESSION');
        setMode(selectedMode);
        if (selectedMode === 'SESSION') {
          try {
            await loadSession();
          } catch (cause) {
            if (!(cause instanceof ApiError && cause.status === 401)) throw cause;
          }
          return;
        }
        const users = await projectsApi.localActors();
        if (!active) return;
        setActors(users);
        const id = getActorId();
        if (id && users.some((user) => user.id === id)) await loadAccount(id);
        else setActorId(null);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '账号列表加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      actorLoad.current?.abort();
    };
  }, [loadAccount]);

  useEffect(() => {
    const expired = () => {
      clearAccount('登录已失效，请重新登录。');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }, []);

  if (loading)
    return (
      <main className="entry">
        <Loading />
      </main>
    );
  if ((!me || !reference) && mode === 'SESSION' && location.pathname !== '/login') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ returnTo: location.pathname + location.search + location.hash }}
      />
    );
  }
  if (!me || !reference)
    if (mode !== 'LOCAL_ACTOR')
      return (
        <LoginPage
          message={message}
          connectionError={error}
          onLogin={async (login, password) => {
            await authApi.login(login, password);
            resetLoginOrder();
            await loadSession(async (user) => {
              const saved = takeLogoutDestination();
              if (saved)
                setLoginTarget(
                  saved.userId === user.id ? await resumeDestination(user, saved.path) : home,
                );
              else setLoginTarget(location.state?.returnTo ?? home);
            });
            setMessage('');
          }}
        />
      );
  if (!me || !reference)
    return (
      <ActorPicker
        actors={actors}
        error={error}
        onSelect={loadAccount}
        onRetry={() => window.location.reload()}
      />
    );

  const isAdmin = me.roleCodes.includes('SYSTEM_ADMIN');
  const effectivePermissions = new Set(me.permissions);
  const fallbackRoute = firstAccessibleRoute(effectivePermissions);
  const can = (permissionKey: string) => effectivePermissions.has(permissionKey);

  const cockpitPath = location.pathname.replace(/\/$/, '');
  const Cockpit =
    cockpitPath === schedulingCockpitPath && can('cockpit.scheduling:view')
      ? SchedulingCockpit
      : cockpitPath === revenueCockpitPath && can('cockpit.revenue:view')
        ? RevenueCockpit
        : cockpitPath === wangwuCockpitPath && can('cockpit.wangwu:view')
          ? WangwuCockpit
          : null;
  if (
    [schedulingCockpitPath, revenueCockpitPath, wangwuCockpitPath].includes(cockpitPath) &&
    !Cockpit
  ) {
    return <Navigate to={fallbackRoute} replace />;
  }
  if (Cockpit) {
    return (
      <Suspense fallback={<Loading />}>
        <Cockpit />
      </Suspense>
    );
  }

  const canCreate = can('projects:create');
  const canImport = can('projects:import');
  async function logout() {
    if (!me || loggingOut) return;
    setLoggingOut(true);
    setLogoutError('');
    try {
      await authApi.logout();
      rememberLogout(me.id, location.pathname + location.search + location.hash);
      setConfirmLogout(false);
      setLoginTarget(null);
      clearAccount('已退出登录。');
      navigate('/login', { replace: true, state: null });
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : '退出失败，请重试');
    } finally {
      setLoggingOut(false);
    }
  }
  const title =
    location.pathname === '/projects/new' && !canCreate && canImport
      ? '项目创建'
      : pageTitle(location.pathname);
  const revenueListRoute = location.pathname === '/revenue' || location.pathname === '/revenue/';
  const hasStages = location.pathname === '/workbench';
  const stage = new URLSearchParams(location.search).get('stage') ?? '';
  const fullWidthRoute =
    location.pathname.startsWith('/projects') ||
    location.pathname.startsWith('/revenue') ||
    location.pathname.startsWith('/scheduling') ||
    location.pathname.startsWith('/capability') ||
    location.pathname.startsWith('/approvals') ||
    location.pathname.startsWith('/notifications');
  const adminWorkspaceRoute = [
    '/admin/list-columns',
    '/admin/accounts',
    '/admin/permissions',
    '/admin/reviewer-provinces',
    '/revenue/organizations',
    '/admin/reminder-recipients',
  ].includes(location.pathname);

  const revenueListBg = can('revenue:view') ? (
    <RevenueListPage accountId={me.id} admin={can('revenue:delete')} />
  ) : null;
  const productionListBg = can('production:view') ? (
    <ProductionListPage accountId={me.id} admin={can('production:delete')} />
  ) : null;
  const projectsListBg = can('projects:view') ? (
    <ProjectsPage reference={reference} userId={me.id} admin={can('projects:delete')} />
  ) : null;
  const gewuListBg = can('capability.gewu:view') ? (
    <GewuDeploymentsPage accountId={me.id} admin={can('capability.gewu:delete')} />
  ) : null;
  const gewuDevicesListBg = can('capability.gewu_devices:view') ? (
    <GewuDevicesPage accountId={me.id} />
  ) : null;
  const agentReviewsListBg = can('capability.agent_reviews:view') ? (
    <AgentReviewPages mode="list" accountId={me.id} />
  ) : null;
  const approvalsListBg = can('approvals:view') ? (
    <ApprovalsPage reviewAccess={can('capability.agent_reviews:view')} reference={reference} />
  ) : null;

  return (
    <PermissionProvider permissions={effectivePermissions} isAdmin={isAdmin}>
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          跳到主内容
        </a>
        <aside className="sidebar">
          <BrandLogo />
          <ModuleNavigation
            canCreate={canCreate}
            canImport={canImport}
            admin={isAdmin}
            reviewAccess={can('capability.agent_reviews:view')}
          />
        </aside>
        <div className="main-shell">
          <header className={revenueListRoute ? 'topbar revenue-list-topbar' : 'topbar'}>
            <div className="topbar-main">
              <div className="topbar-breadcrumb">
                <span className="topbar-title">工业三化运营管理平台</span>
                {title && (
                  <>
                    <span aria-hidden="true">/</span>
                    <h1>{title}</h1>
                  </>
                )}
              </div>
              {hasStages && (
                <ProjectStageTabs
                  value={stage}
                  onChange={(value) => {
                    const params = new URLSearchParams(location.search);
                    if (value) params.set('stage', value);
                    else params.delete('stage');
                    params.delete('page');
                    navigate({ pathname: location.pathname, search: params.toString() });
                  }}
                />
              )}
            </div>
            <div className="account">
              <TopbarMessageCenter
                actorId={me.id}
                canViewApprovals={can('approvals:view')}
                canViewNotifications={can('notifications:view')}
              />
              <span className="account-display-name" title={me.displayName}>
                {me.displayName}
              </span>
              <button
                type="button"
                className="text-button"
                disabled={loggingOut}
                onClick={() => {
                  if (mode === 'LOCAL_ACTOR') clearAccount();
                  else {
                    setLogoutError('');
                    setConfirmLogout(true);
                  }
                }}
              >
                {mode === 'LOCAL_ACTOR' ? '切换测试账号' : loggingOut ? '正在退出…' : '退出登录'}
              </button>
            </div>
          </header>
          {confirmLogout && (
            <Modal title="确认退出登录" busy={loggingOut} onClose={() => setConfirmLogout(false)}>
              <h2 tabIndex={-1}>退出当前账号？</h2>
              {logoutError && <Feedback tone="error">{logoutError}</Feedback>}
              <div className="form-actions">
                <button
                  className="secondary-button"
                  disabled={loggingOut}
                  onClick={() => setConfirmLogout(false)}
                >
                  取消
                </button>
                <button
                  className="primary-button"
                  disabled={loggingOut}
                  onClick={() => void logout()}
                >
                  {loggingOut ? '正在退出…' : '确认退出'}
                </button>
              </div>
            </Modal>
          )}
          <main
            className={
              adminWorkspaceRoute
                ? 'content admin-workspace'
                : fullWidthRoute
                  ? 'content full-width-workspace'
                  : 'content'
            }
            id="main-content"
          >
            {error && <Feedback tone="error">{error}</Feedback>}
            <Suspense fallback={<Loading />}>
              <Routes>
                {me.roleCodes.includes('SYSTEM_ADMIN') && (
                  <>
                    <Route
                      path="/admin/historical-snapshots"
                      element={<HistoricalSnapshotsPage />}
                    />
                    <Route
                      path="/admin/historical-snapshots/import"
                      element={
                        <HistoricalSnapshotWizard loadReference={projectsApi.adminReferenceData} />
                      }
                    />
                  </>
                )}
                <Route
                  path="/admin/reminder-recipients"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <ReminderRecipientsPage />
                    ) : (
                      <Navigate to="/workbench" replace />
                    )
                  }
                />
                <Route
                  path="/admin/list-columns"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <ListColumnAdministrationPage />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/admin/backups"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <BackupsPage localDevelopment={mode === 'LOCAL_ACTOR'} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/admin/inactivity"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <InactivityAdministrationPage />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/admin/reviewer-provinces"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <ReviewerProvincesPage />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/admin/permissions"
                  element={
                    isAdmin ? <RolePermissionsPage /> : <Navigate to={fallbackRoute} replace />
                  }
                />
                <Route
                  path="/admin/accounts"
                  element={
                    isAdmin ? (
                      <AccountsPage
                        myId={me.id}
                        onReferenceChanged={async () => {
                          setReference(await accountReference(me));
                          if (mode === 'SESSION') {
                            const updated = await authApi.me();
                            setMe(updated);
                            setProfile(updated);
                          }
                        }}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                {profile && (
                  <Route
                    path="/account"
                    element={
                      <AccountSettingsPage
                        profile={profile}
                        reference={reference}
                        onUpdated={(user) => {
                          setMe((current) => (current ? { ...current, ...user } : current));
                          setProfile(user);
                        }}
                        onPasswordChanged={() => clearAccount('密码已修改，请重新登录。')}
                        onLoginNameChanged={() => clearAccount('登录账号已修改，请用新账号登录。')}
                      />
                    }
                  />
                )}
                <Route path="/" element={<Navigate to={fallbackRoute} replace />} />
                <Route
                  path="/workbench"
                  element={
                    can('cockpit.projects:view') ? (
                      <WorkbenchPage reference={reference} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/workbench/capability"
                  element={<Navigate to={fallbackRoute} replace />}
                />
                <Route
                  path="/revenue"
                  element={
                    can('revenue:view') ? (
                      <RevenueListPage accountId={me.id} admin={can('revenue:delete')} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/revenue/organizations"
                  element={
                    me.roleCodes.includes('SYSTEM_ADMIN') ? (
                      <RevenueOrganizationsPage />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/revenue/new"
                  element={
                    can('revenue:create') ? (
                      <LedgerRouteModal
                        title="新增计收"
                        fallbackPath="/revenue"
                        background={revenueListBg}
                      >
                        <NewRevenuePage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/revenue/import"
                  element={
                    can('revenue:import') ? (
                      <LedgerRouteModal
                        contentOwnsModal
                        title="计收导入"
                        fallbackPath="/revenue"
                        background={revenueListBg}
                      >
                        <ImportRevenuePage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/revenue/:id"
                  element={
                    can('revenue:view') ? (
                      <LedgerRouteModal
                        title="计收详情"
                        fallbackPath="/revenue"
                        background={revenueListBg}
                      >
                        <RevenueDetailPage me={me} />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/scheduling"
                  element={
                    can('production:view') ? (
                      <ProductionListPage accountId={me.id} admin={can('production:delete')} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/scheduling/new"
                  element={
                    can('production:create') ? (
                      <LedgerRouteModal
                        title="新增排产"
                        fallbackPath="/scheduling"
                        background={productionListBg}
                      >
                        <NewProductionPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/scheduling/import"
                  element={
                    can('production:import') ? (
                      <LedgerRouteModal
                        contentOwnsModal
                        title="排产导入"
                        fallbackPath="/scheduling"
                        background={productionListBg}
                      >
                        <ImportProductionPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/scheduling/:id"
                  element={
                    can('production:view') ? (
                      <LedgerRouteModal
                        title="排产详情"
                        fallbackPath="/scheduling"
                        background={productionListBg}
                      >
                        <ProductionDetailPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                {['list', 'import', 'detail'].map((mode) => (
                  <Route
                    key={'review-' + mode}
                    path={
                      '/capability/agent-reviews' +
                      (mode === 'list' ? '' : mode === 'import' ? '/import' : '/:id')
                    }
                    element={
                      can(
                        mode === 'import'
                          ? 'capability.agent_reviews:import'
                          : 'capability.agent_reviews:view',
                      ) ? (
                        mode === 'list' ? (
                          <AgentReviewPages mode="list" accountId={me.id} />
                        ) : (
                          <LedgerRouteModal
                            title={mode === 'import' ? '评审结果导入' : '智能体评审详情'}
                            fallbackPath="/capability/agent-reviews"
                            background={agentReviewsListBg}
                          >
                            <AgentReviewPages
                              key={mode}
                              mode={mode as 'import' | 'detail'}
                              accountId={me.id}
                            />
                          </LedgerRouteModal>
                        )
                      ) : (
                        <Navigate to={fallbackRoute} replace />
                      )
                    }
                  />
                ))}
                <Route
                  path="/external/gewu/"
                  element={
                    can('cockpit.gewu:view') ? (
                      <GewuUnavailablePage />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route path="/capability" element={<Navigate replace to="/capability/gewu" />} />
                <Route
                  path="/capability/gewu"
                  element={
                    can('capability.gewu:view') ? (
                      <GewuDeploymentsPage
                        accountId={me.id}
                        admin={can('capability.gewu:delete')}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/capability/gewu-devices"
                  element={
                    can('capability.gewu_devices:view') ? (
                      <GewuDevicesPage accountId={me.id} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/capability/gewu-devices/import"
                  element={
                    can('capability.gewu_devices:import') ? (
                      <LedgerRouteModal
                        contentOwnsModal
                        title="设备明细导入"
                        fallbackPath="/capability/gewu-devices"
                        background={gewuDevicesListBg}
                      >
                        <ImportGewuDevicesPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/capability/gewu-devices/:id"
                  element={
                    can('capability.gewu_devices:view') ? (
                      <LedgerRouteModal
                        title="设备明细详情"
                        fallbackPath="/capability/gewu-devices"
                        background={gewuDevicesListBg}
                      >
                        <GewuDeviceDetailPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/capability/gewu/import"
                  element={
                    can('capability.gewu:import') ? (
                      <LedgerRouteModal
                        contentOwnsModal
                        title="格物部署导入"
                        fallbackPath="/capability/gewu"
                        background={gewuListBg}
                      >
                        <ImportGewuDeploymentsPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/capability/gewu/:id"
                  element={
                    can('capability.gewu:view') ? (
                      <LedgerRouteModal
                        title="格物部署详情"
                        fallbackPath="/capability/gewu"
                        background={gewuListBg}
                      >
                        <GewuDeploymentDetailPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                {(Object.keys(intelligenceTitles) as (keyof typeof intelligenceTitles)[]).flatMap(
                  (kind) => {
                    const permPrefix =
                      kind === 'wangwu'
                        ? 'capability.wangwu'
                        : kind === 'agents-live'
                          ? 'capability.agents_live'
                          : 'capability.agents_development';
                    const intelligenceBg = can(`${permPrefix}:view`) ? (
                      <IntelligencePages
                        key={kind + '-bg'}
                        kind={kind}
                        mode="list"
                        accountId={me.id}
                        admin={can(`${permPrefix}:delete`)}
                      />
                    ) : null;
                    return [
                      <Route
                        key={kind}
                        path={`/capability/${kind}`}
                        element={
                          can(`${permPrefix}:view`) ? (
                            <IntelligencePages
                              key={kind}
                              kind={kind}
                              mode="list"
                              accountId={me.id}
                              admin={can(`${permPrefix}:delete`)}
                            />
                          ) : (
                            <Navigate to={fallbackRoute} replace />
                          )
                        }
                      />,
                      <Route
                        key={kind + '-import'}
                        path={`/capability/${kind}/import`}
                        element={
                          can(`${permPrefix}:import`) ? (
                            <LedgerRouteModal
                              title={`${intelligenceTitles[kind]}导入`}
                              fallbackPath={`/capability/${kind}`}
                              background={intelligenceBg}
                            >
                              <IntelligencePages key={kind + '-import'} kind={kind} mode="import" />
                            </LedgerRouteModal>
                          ) : (
                            <Navigate to={fallbackRoute} replace />
                          )
                        }
                      />,
                      <Route
                        key={kind + '-detail'}
                        path={`/capability/${kind}/:id`}
                        element={
                          can(`${permPrefix}:view`) ? (
                            <LedgerRouteModal
                              title={`${intelligenceTitles[kind]}详情`}
                              fallbackPath={`/capability/${kind}`}
                              background={intelligenceBg}
                            >
                              <IntelligencePages key={kind + '-detail'} kind={kind} mode="detail" />
                            </LedgerRouteModal>
                          ) : (
                            <Navigate to={fallbackRoute} replace />
                          )
                        }
                      />,
                    ];
                  },
                )}
                <Route
                  path="/projects"
                  element={
                    can('projects:view') ? (
                      <ProjectsPage
                        reference={reference}
                        userId={me.id}
                        admin={can('projects:delete')}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/projects/new"
                  element={
                    canCreate ? (
                      <LedgerRouteModal
                        title="新建项目"
                        fallbackPath="/projects"
                        background={projectsListBg}
                      >
                        <CreateProjectPage me={me} reference={reference} />
                      </LedgerRouteModal>
                    ) : canImport ? (
                      <LedgerRouteModal
                        title="项目创建"
                        fallbackPath="/projects"
                        background={projectsListBg}
                      >
                        <section className="form-page project-create-page">
                          <p className="subtle">请通过项目导入入口批量导入项目。</p>
                        </section>
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/projects/import"
                  element={
                    canImport ? (
                      <LedgerRouteModal
                        contentOwnsModal
                        title="项目导入"
                        fallbackPath="/projects"
                        background={projectsListBg}
                      >
                        <ImportProjectsPage />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/projects/:id"
                  element={
                    can('projects:view') ? (
                      <LedgerRouteModal
                        title="项目详情"
                        fallbackPath="/projects"
                        background={projectsListBg}
                        renderHeading={() => (
                          <div id="project-detail-title" className="project-detail-title" />
                        )}
                      >
                        <ProjectDetailPage reference={reference} me={me} />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/login"
                  element={
                    <Navigate
                      to={loginTarget ?? location.state?.returnTo ?? fallbackRoute}
                      replace
                    />
                  }
                />
                <Route
                  path="/approvals"
                  element={
                    can('approvals:view') ? (
                      <ApprovalsPage
                        reviewAccess={can('capability.agent_reviews:view')}
                        reference={reference}
                      />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    can('notifications:view') ? (
                      <NotificationsPage reviewAccess={can('capability.agent_reviews:view')} />
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="/approvals/:id"
                  element={
                    can('approvals:view') ? (
                      <LedgerRouteModal
                        title="审批详情"
                        fallbackPath="/approvals"
                        background={approvalsListBg}
                      >
                        <ApprovalDetailPage me={me} reference={reference} />
                      </LedgerRouteModal>
                    ) : (
                      <Navigate to={fallbackRoute} replace />
                    )
                  }
                />
                <Route
                  path="*"
                  element={<Feedback tone="error">页面不存在，请从左侧导航重新进入。</Feedback>}
                />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </PermissionProvider>
  );
}
