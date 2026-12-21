import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { AccountProfile, AuthenticationMode } from '../features/auth/api';
import type { CurrentProjectUser, ReferenceData } from '../shared/types';
import { Feedback } from '../shared/ui/Feedback';
import { LedgerRouteModal } from '../shared/ui/LedgerRouteModal';
import { renderAdminAndAccountRoutes } from './adminRoutes';
import { renderCapabilityRoutes } from './capabilityRoutes';
import {
  ApprovalDetailPage,
  ApprovalsPage,
  CreateProjectPage,
  ImportProductionPage,
  ImportProjectsPage,
  ImportRevenuePage,
  NewProductionPage,
  NewRevenuePage,
  NotificationsPage,
  ProductionDetailPage,
  ProductionListPage,
  ProjectDetailPage,
  ProjectsPage,
  RevenueDetailPage,
  RevenueListPage,
  RevenueOrganizationsPage,
  WorkbenchPage,
} from './lazyPages';

export interface AppRoutesProps {
  me: CurrentProjectUser;
  profile: AccountProfile | null;
  reference: ReferenceData;
  mode: AuthenticationMode | null;
  isAdmin: boolean;
  can: (permissionKey: string) => boolean;
  fallbackRoute: string;
  loginTarget: string | null;
  onReferenceChanged: () => Promise<void>;
  onProfileUpdated: (user: AccountProfile) => void;
  onClearAccount: (notice?: string) => void;
}

export function AppRoutes({
  me,
  profile,
  reference,
  mode,
  isAdmin,
  can,
  fallbackRoute,
  loginTarget,
  onReferenceChanged,
  onProfileUpdated,
  onClearAccount,
}: AppRoutesProps) {
  const location = useLocation();
  const canCreate = can('projects:create');
  const canImport = can('projects:import');
  const guard = (allowed: boolean, element: ReactNode, to = fallbackRoute) =>
    allowed ? element : <Navigate to={to} replace />;

  const revenueListBg = can('revenue:view') ? (
    <RevenueListPage accountId={me.id} admin={can('revenue:delete')} />
  ) : null;
  const productionListBg = can('production:view') ? (
    <ProductionListPage accountId={me.id} admin={can('production:delete')} />
  ) : null;
  const projectsListBg = can('projects:view') ? (
    <ProjectsPage reference={reference} userId={me.id} admin={can('projects:delete')} />
  ) : null;
  const approvalsListBg = can('approvals:view') ? (
    <ApprovalsPage
      accountId={me.id}
      reviewAccess={can('capability.agent_reviews:view')}
      reference={reference}
    />
  ) : null;

  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo;

  return (
    <Routes>
      {renderAdminAndAccountRoutes({
        me,
        profile,
        mode,
        isAdmin,
        fallbackRoute,
        onReferenceChanged,
        onProfileUpdated,
        onClearAccount,
      })}
      <Route path="/" element={<Navigate to={fallbackRoute} replace />} />
      <Route
        path="/workbench"
        element={guard(can('cockpit.projects:view'), <WorkbenchPage reference={reference} />)}
      />
      <Route path="/workbench/capability" element={<Navigate to={fallbackRoute} replace />} />
      <Route
        path="/revenue"
        element={guard(
          can('revenue:view'),
          <RevenueListPage accountId={me.id} admin={can('revenue:delete')} />,
        )}
      />
      <Route
        path="/revenue/organizations"
        element={guard(isAdmin, <RevenueOrganizationsPage accountId={me.id} />)}
      />
      <Route
        path="/revenue/new"
        element={guard(
          can('revenue:create'),
          <LedgerRouteModal title="新增计收" fallbackPath="/revenue" background={revenueListBg}>
            <NewRevenuePage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/revenue/import"
        element={guard(
          can('revenue:import'),
          <LedgerRouteModal
            contentOwnsModal
            title="计收导入"
            fallbackPath="/revenue"
            background={revenueListBg}
          >
            <ImportRevenuePage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/revenue/:id"
        element={guard(
          can('revenue:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="计收详情"
            fallbackPath="/revenue"
            background={revenueListBg}
          >
            <RevenueDetailPage me={me} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/scheduling"
        element={guard(
          can('production:view'),
          <ProductionListPage accountId={me.id} admin={can('production:delete')} />,
        )}
      />
      <Route
        path="/scheduling/new"
        element={guard(
          can('production:create'),
          <LedgerRouteModal
            title="新增排产"
            fallbackPath="/scheduling"
            background={productionListBg}
          >
            <NewProductionPage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/scheduling/import"
        element={guard(
          can('production:import'),
          <LedgerRouteModal
            contentOwnsModal
            title="排产导入"
            fallbackPath="/scheduling"
            background={productionListBg}
          >
            <ImportProductionPage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/scheduling/:id"
        element={guard(
          can('production:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="排产详情"
            fallbackPath="/scheduling"
            background={productionListBg}
          >
            <ProductionDetailPage />
          </LedgerRouteModal>,
        )}
      />
      {renderCapabilityRoutes({ me, can, fallbackRoute })}
      <Route
        path="/projects"
        element={guard(
          can('projects:view'),
          <ProjectsPage reference={reference} userId={me.id} admin={can('projects:delete')} />,
        )}
      />
      <Route
        path="/projects/new"
        element={
          canCreate ? (
            <LedgerRouteModal title="新建项目" fallbackPath="/projects" background={projectsListBg}>
              <CreateProjectPage me={me} reference={reference} />
            </LedgerRouteModal>
          ) : canImport ? (
            <LedgerRouteModal title="项目创建" fallbackPath="/projects" background={projectsListBg}>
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
        element={guard(
          canImport,
          <LedgerRouteModal
            contentOwnsModal
            title="项目导入"
            fallbackPath="/projects"
            background={projectsListBg}
          >
            <ImportProjectsPage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/projects/:id"
        element={guard(
          can('projects:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="项目详情"
            fallbackPath="/projects"
            background={projectsListBg}
          >
            <ProjectDetailPage reference={reference} me={me} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/login"
        element={<Navigate to={loginTarget ?? returnTo ?? fallbackRoute} replace />}
      />
      <Route
        path="/approvals"
        element={guard(
          can('approvals:view'),
          <ApprovalsPage
            accountId={me.id}
            reviewAccess={can('capability.agent_reviews:view')}
            reference={reference}
          />,
        )}
      />
      <Route
        path="/notifications"
        element={guard(
          can('notifications:view'),
          <NotificationsPage
            accountId={me.id}
            reviewAccess={can('capability.agent_reviews:view')}
          />,
        )}
      />
      <Route
        path="/approvals/:id"
        element={guard(
          can('approvals:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="审批详情"
            fallbackPath="/approvals"
            background={approvalsListBg}
          >
            <ApprovalDetailPage me={me} reference={reference} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="*"
        element={<Feedback tone="error">页面不存在，请从左侧导航重新进入。</Feedback>}
      />
    </Routes>
  );
}
