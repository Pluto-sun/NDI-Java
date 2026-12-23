import { TableActionCell } from '../../../shared/ui/TableActionCell';
import type { ProjectSummary } from '../../../shared/projects/types';

export function OpportunityActions({
  project,
  canEdit,
  canConvert,
  openDetail,
  setConverting,
}: {
  project: ProjectSummary;
  canEdit: boolean;
  canConvert: boolean;
  openDetail: (id: string, edit?: boolean) => void;
  setConverting: (project: ProjectSummary) => void;
}) {
  return (
    <TableActionCell
      data-testid={`project-actions-${project.id}`}
      items={[
        {
          key: 'detail',
          label: '详情',
          'data-testid': `project-detail-${project.id}`,
          onClick: () => openDetail(project.id),
        },
        {
          key: 'edit',
          label: '编辑商机',
          hidden: !canEdit,
          disabled: project.currentStageCode === 'TERMINATED',
          onClick: () => openDetail(project.id, true),
        },
        {
          key: 'convert',
          label: '转正式项目',
          hidden: !canConvert,
          disabled: project.currentStageCode === 'TERMINATED',
          onClick: () => setConverting(project),
        },
      ]}
    />
  );
}
