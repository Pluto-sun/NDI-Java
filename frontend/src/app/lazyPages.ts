import { lazy } from 'react';

export const ListColumnAdministrationPage = lazy(
  () => import('../features/admin/ListColumnAdministrationPage'),
);
export const GewuDeploymentDetailPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((m) => ({
    default: m.GewuDeploymentDetailPage,
  })),
);
export const GewuDeploymentsPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((m) => ({
    default: m.GewuDeploymentsPage,
  })),
);
export const ImportGewuDeploymentsPage = lazy(() =>
  import('../features/capabilities/GewuDeployments').then((m) => ({
    default: m.ImportGewuDeploymentsPage,
  })),
);
export const ProductionListPage = lazy(() =>
  import('../features/production/ProductionListPage').then((m) => ({
    default: m.ProductionListPage,
  })),
);
export const NewProductionPage = lazy(() =>
  import('../features/production/CreateProductionPage').then((m) => ({
    default: m.CreateProductionPage,
  })),
);
export const ImportProductionPage = lazy(() =>
  import('../features/production/ImportProductionPage').then((m) => ({
    default: m.ImportProductionPage,
  })),
);
export const ProductionDetailPage = lazy(() =>
  import('../features/production/ProductionDetailPage').then((m) => ({
    default: m.ProductionDetailPage,
  })),
);
export const WangwuCockpit = lazy(() => import('../features/wangwu-cockpit/WangwuCockpit'));
export const RevenueCockpit = lazy(() => import('../features/revenue-cockpit/RevenueCockpit'));
export const SchedulingCockpit = lazy(
  () => import('../features/scheduling-cockpit/SchedulingCockpit'),
);
export const WorkbenchPage = lazy(() =>
  import('../features/workbench/WorkbenchPage').then((m) => ({
    default: m.WorkbenchPage,
  })),
);
export const FormalProjectsPage = lazy(() =>
  import('../features/formal-projects/FormalProjectsPage').then((m) => ({
    default: m.FormalProjectsPage,
  })),
);
export const FormalProjectCreatePage = lazy(() =>
  import('../features/formal-projects/FormalProjectCreatePage').then((m) => ({
    default: m.FormalProjectCreatePage,
  })),
);
export const FormalProjectImportPage = lazy(() =>
  import('../features/formal-projects/FormalProjectImportPage').then((m) => ({
    default: m.FormalProjectImportPage,
  })),
);
export const FormalProjectDetailPage = lazy(() =>
  import('../features/formal-projects/FormalProjectDetailPage').then((m) => ({
    default: m.FormalProjectDetailPage,
  })),
);
export const OpportunitiesPage = lazy(() =>
  import('../features/opportunities/OpportunitiesPage').then((m) => ({
    default: m.OpportunitiesPage,
  })),
);
export const OpportunityCreatePage = lazy(() =>
  import('../features/opportunities/OpportunityCreatePage').then((m) => ({
    default: m.OpportunityCreatePage,
  })),
);
export const OpportunityImportPage = lazy(() =>
  import('../features/opportunities/OpportunityImportPage').then((m) => ({
    default: m.OpportunityImportPage,
  })),
);
export const OpportunityDetailPage = lazy(() =>
  import('../features/opportunities/OpportunityDetailPage').then((m) => ({
    default: m.OpportunityDetailPage,
  })),
);
export const BenchmarksPage = lazy(() =>
  import('../features/benchmarks/BenchmarksPage').then((m) => ({
    default: m.BenchmarksPage,
  })),
);
export const DigitalProductMappingsPage = lazy(() =>
  import('../features/digital-mappings/DigitalProductMappingsPage').then((m) => ({
    default: m.DigitalProductMappingsPage,
  })),
);
export const ProjectsPage = lazy(() =>
  import('../features/projects/ProjectsPage').then((m) => ({
    default: m.ProjectsPage,
  })),
);
export const CreateProjectPage = lazy(() =>
  import('../features/projects/CreateProjectPage').then((m) => ({
    default: m.CreateProjectPage,
  })),
);
export const ImportProjectsPage = lazy(() =>
  import('../features/projects/ImportProjectsPage').then((m) => ({
    default: m.ImportProjectsPage,
  })),
);
export const ProjectDetailPage = lazy(() =>
  import('../features/projects/ProjectDetailPage').then((m) => ({
    default: m.ProjectDetailPage,
  })),
);
export const RevenueOrganizationsPage = lazy(() =>
  import('../features/revenue/RevenueOrganizationsPage').then((m) => ({
    default: m.RevenueOrganizationsPage,
  })),
);
export const RevenueListPage = lazy(() =>
  import('../features/revenue/RevenueListPage').then((m) => ({
    default: m.RevenueListPage,
  })),
);
export const NewRevenuePage = lazy(() =>
  import('../features/revenue/CreateRevenuePage').then((m) => ({
    default: m.CreateRevenuePage,
  })),
);
export const ImportRevenuePage = lazy(() =>
  import('../features/revenue/ImportRevenuePage').then((m) => ({
    default: m.ImportRevenuePage,
  })),
);
export const RevenueDetailPage = lazy(() =>
  import('../features/revenue/RevenueDetailPage').then((m) => ({
    default: m.RevenueDetailPage,
  })),
);
export const ApprovalsPage = lazy(() =>
  import('../features/approvals/ApprovalsPage').then((m) => ({
    default: m.ApprovalsPage,
  })),
);
export const ApprovalDetailPage = lazy(() =>
  import('../features/approvals/ApprovalDetailPage').then((m) => ({
    default: m.ApprovalDetailPage,
  })),
);
export const NotificationsPage = lazy(() =>
  import('../features/approvals/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
export const AccountsPage = lazy(() =>
  import('../features/admin/AccountsPage').then((m) => ({
    default: m.AccountsPage,
  })),
);
export const RolePermissionsPage = lazy(() =>
  import('../features/admin/RolePermissionsPage').then((m) => ({
    default: m.RolePermissionsPage,
  })),
);
export const BackupsPage = lazy(() =>
  import('../features/admin/BackupsPage').then((m) => ({
    default: m.BackupsPage,
  })),
);
export const InactivityAdministrationPage = lazy(() =>
  import('../features/admin/InactivityAdministrationPage').then((m) => ({
    default: m.InactivityAdministrationPage,
  })),
);
export const ReviewerProvincesPage = lazy(() =>
  import('../features/admin/ReviewerProvincesPage').then((m) => ({
    default: m.ReviewerProvincesPage,
  })),
);
