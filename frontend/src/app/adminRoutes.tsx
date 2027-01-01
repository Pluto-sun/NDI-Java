import { FeedbackPage } from '../features/feedback/FeedbackPage';
import { AccountImportPage } from '../features/admin/AccountImportPage';
import type { ReactNode } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { HistoricalSnapshotsPage } from '../features/admin/HistoricalSnapshotsPage';
import { HistoricalSnapshotWizard } from '../features/admin/HistoricalSnapshotWizard';
import ReminderRecipientsPage from '../features/admin/ReminderRecipientsPage';
import { AccountSettingsPage } from '../features/auth/AccountSettingsPage';
import type { AccountProfile, AuthenticationMode } from '../features/auth/api';
import { projectsApi } from '../shared/projects/api';
import type { CurrentProjectUser } from '../shared/types';
import {
  AccountsPage,
  ApprovalPoliciesPage,
  BackupsPage,
  InactivityAdministrationPage,
  OperationLogsPage,
  ListColumnAdministrationPage,
  ReviewerProvincesPage,
  RolePermissionsPage,
} from './lazyPages';

export interface AdminRouteOptions {
  me: CurrentProjectUser;
  profile: AccountProfile | null;
  mode: AuthenticationMode | null;
  isAdmin: boolean;
  fallbackRoute: string;
  onReferenceChanged: () => Promise<void>;
  onProfileUpdated: (user: AccountProfile) => void;
  onClearAccount: (notice?: string) => void;
}

export function renderAdminAndAccountRoutes({
  me,
  profile,
  mode,
  isAdmin,
  fallbackRoute,
  onReferenceChanged,
  onProfileUpdated,
  onClearAccount,
}: AdminRouteOptions): ReactNode[] {
  const guard = (allowed: boolean, element: ReactNode, to = fallbackRoute) =>
    allowed ? element : <Navigate to={to} replace />;

  const routes: ReactNode[] = [];

  if (isAdmin) {
    routes.push(
      <Route
        key="admin-historical-snapshots"
        path="/admin/historical-snapshots"
        element={<HistoricalSnapshotsPage accountId={me.id} />}
      />,
      <Route
        key="admin-historical-snapshots-import"
        path="/admin/historical-snapshots/import"
        element={<HistoricalSnapshotWizard loadReference={projectsApi.adminReferenceData} />}
      />,
    );
  }

  routes.push(
    <Route
      key="admin-reminder-recipients"
      path="/admin/reminder-recipients"
      element={guard(isAdmin, <ReminderRecipientsPage accountId={me.id} />)}
    />,
    <Route
      key="admin-list-columns"
      path="/admin/list-columns"
      element={guard(isAdmin, <ListColumnAdministrationPage />)}
    />,
    <Route
      key="admin-operation-logs"
      path="/admin/operation-logs"
      element={guard(isAdmin, <OperationLogsPage key={me.id} />)}
    />,
    <Route
      key="admin-feedback"
      path="/admin/feedback"
      element={guard(isAdmin, <FeedbackPage key={me.id} />)}
    />,
    <Route
      key="admin-backups"
      path="/admin/backups"
      element={guard(
        isAdmin,
        <BackupsPage accountId={me.id} localDevelopment={mode === 'LOCAL_ACTOR'} />,
      )}
    />,
    <Route
      key="admin-inactivity"
      path="/admin/inactivity"
      element={guard(isAdmin, <InactivityAdministrationPage accountId={me.id} />)}
    />,
    <Route
      key="admin-reviewer-provinces"
      path="/admin/reviewer-provinces"
      element={guard(isAdmin, <ReviewerProvincesPage accountId={me.id} />)}
    />,
    <Route
      key="admin-permissions"
      path="/admin/permissions"
      element={guard(isAdmin, <RolePermissionsPage />)}
    />,
    <Route
      key="admin-approval-policies"
      path="/admin/approval-policies"
      element={guard(isAdmin, <ApprovalPoliciesPage />)}
    />,
    <Route
      key="admin-accounts-import"
      path="/admin/accounts/import"
      element={guard(isAdmin, <AccountImportPage />)}
    />,
    <Route
      key="admin-accounts"
      path="/admin/accounts"
      element={guard(
        isAdmin,
        <AccountsPage myId={me.id} onReferenceChanged={onReferenceChanged} />,
      )}
    />,
  );

  if (profile) {
    routes.push(
      <Route
        key="account"
        path="/account"
        element={
          <AccountSettingsPage
            profile={profile}
            onUpdated={onProfileUpdated}
            onPasswordChanged={() => onClearAccount('密码已修改，请重新登录。')}
            onLoginNameChanged={() => onClearAccount('登录账号已修改，请用新账号登录。')}
          />
        }
      />,
    );
  }

  return routes;
}
