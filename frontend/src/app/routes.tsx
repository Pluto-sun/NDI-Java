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
  BenchmarksPage,
  DigitalProductMappingsPage,
  FormalProjectCreatePage,
  FormalProjectDetailPage,
  FormalProjectImportPage,
  FormalProjectMergesPage,
  FormalProjectsPage,
  RevenueGovernancePage,
  ImportProductionPage,
  ImportRevenuePage,
  NewProductionPage,
  NewRevenuePage,
  NotificationsPage,
  ProjectsPage,
  CreateProjectPage,
  ProjectDetailPage,
  ImportProjectsPage,
  ProductionDetailPage,
  ProductionListPage,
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
  const editing = new URLSearchParams(location.search).has('edit');

  const canImport = can('projects:import');
  const isBypass = isAdmin || me.roleCodes.includes('GROUP_REVIEWER');
  const canCreate =
    (editing ? can('projects:edit') : can('projects:create')) &&
    (isBypass || can('approvals:view'));
  const guard = (allowed: boolean, element: ReactNode, to = fallbackRoute) =>
    allowed ? element : <Navigate to={to} replace />;

  const revenueListBg = can('revenue:view') ? (
    <RevenueListPage accountId={me.id} admin={can('revenue:delete')} />
  ) : null;
  const productionListBg = can('production:view') ? (
    <ProductionListPage accountId={me.id} admin={can('production:delete')} />
  ) : null;
  const formalProjectsListBg = can('projects:view') ? (
    <FormalProjectsPage isAdmin={isAdmin} userId={me.id} isBypass={isBypass} />
  ) : null;
  const opportunitiesListBg = can('opportunities:view') ? (
    <ProjectsPage userId={me.id} reference={reference} admin={can('opportunities:delete')} />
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
          <FormalProjectsPage isAdmin={isAdmin} userId={me.id} isBypass={isBypass} />,
        )}
      />
      <Route
        path="/projects/new"
        element={guard(
          canCreate,
          <LedgerRouteModal
            title={editing ? '编辑正式项目' : '新建正式项目'}
            fallbackPath="/projects"
            background={formalProjectsListBg}
          >
            <FormalProjectCreatePage isBypass={isBypass} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/projects/import"
        element={guard(
          canImport,
          <LedgerRouteModal
            contentOwnsModal
            title="正式项目导入"
            fallbackPath="/projects"
            background={formalProjectsListBg}
          >
            <FormalProjectImportPage isBypass={isBypass} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/projects/merges"
        element={guard(
          can('projects.merges:view'),
          <FormalProjectMergesPage userId={me.id} isBypass={isBypass} />,
        )}
      />
      <Route
        path="/projects/governance"
        element={guard(
          can('projects.governance:view'),
          <RevenueGovernancePage isBypass={isBypass} userId={me.id} isAdmin={isAdmin} />,
        )}
      />
      <Route
        path="/projects/:id"
        element={guard(
          can('projects:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="正式项目详情"
            fallbackPath="/projects"
            background={formalProjectsListBg}
          >
            <FormalProjectDetailPage isBypass={isBypass} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/opportunities"
        element={guard(
          can('opportunities:view'),
          <ProjectsPage userId={me.id} reference={reference} admin={can('opportunities:delete')} />,
        )}
      />
      <Route
        path="/opportunities/new"
        element={guard(
          can('opportunities:create'),
          <LedgerRouteModal
            title="新建商机"
            fallbackPath="/opportunities"
            background={opportunitiesListBg}
          >
            <CreateProjectPage me={me} reference={reference} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/opportunities/import"
        element={guard(
          can('opportunities:import'),
          <LedgerRouteModal
            contentOwnsModal
            title="商机导入"
            fallbackPath="/opportunities"
            background={opportunitiesListBg}
          >
            <ImportProjectsPage />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/opportunities/:id"
        element={guard(
          can('opportunities:view'),
          <LedgerRouteModal
            contentOwnsModal
            title="商机详情"
            fallbackPath="/opportunities"
            background={opportunitiesListBg}
          >
            <ProjectDetailPage me={me} reference={reference} />
          </LedgerRouteModal>,
        )}
      />
      <Route
        path="/benchmarks"
        element={guard(can('benchmarks:view'), <BenchmarksPage accountId={me.id} />)}
      />
      <Route
        path="/admin/digital-product-mappings"
        element={guard(can('digital_mappings:view'), <DigitalProductMappingsPage />)}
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
