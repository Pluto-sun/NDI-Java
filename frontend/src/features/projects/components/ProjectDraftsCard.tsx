import { Button, Card, Empty, Popconfirm, Space, Typography } from 'antd';
import type { Page } from '../../../shared/api/http';
import { dateTime } from '../../../shared/ui/format';
import { ListPagination } from '../../../shared/ui/ListPagination';
import type { ProjectDraft } from '../../../shared/projects/types';

export function ProjectDraftsCard({
  drafts,
  draftPage,
  draftBusy,
  onPageChange,
  onRestore,
  onDelete,
}: {
  drafts: Page<ProjectDraft> | null;
  draftPage: number;
  draftBusy: boolean;
  onPageChange: (page: number) => void;
  onRestore: (draft: ProjectDraft) => void;
  onDelete: (draft: ProjectDraft) => void;
}) {
  const items = drafts?.items ?? [];
  return (
    <Card
      size="small"
      variant="outlined"
      aria-labelledby="project-drafts-title"
      title={
        <span id="project-drafts-title" style={{ fontSize: 14, fontWeight: 600 }}>
          我的项目草稿
        </span>
      }
      extra={
        <Typography.Text type="secondary" className="tabular-nums">
          {drafts?.totalElements ?? 0} 条
        </Typography.Text>
      }
      style={{ borderColor: '#EAECEF' }}
    >
      {items.length > 0 ? (
        <Space orientation="vertical" size={8} style={{ width: '100%' }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            草稿仅本人可见。载入草稿前会提示替换当前表单。
          </Typography.Text>
          {items.map((draft) => (
            <div
              key={draft.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '8px 10px',
                border: '1px solid #EAECEF',
                borderRadius: 6,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <Typography.Text strong style={{ display: 'block' }} ellipsis={{ tooltip: true }}>
                  {draft.title}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {dateTime(draft.updatedAt)}
                </Typography.Text>
              </div>
              <Space orientation="horizontal" size={6}>
                <Popconfirm
                  title={`载入草稿“${draft.title}”？`}
                  description="当前未保存内容会被替换。"
                  okText="确认载入"
                  cancelText="取消"
                  onConfirm={() => onRestore(draft)}
                >
                  <Button size="small" disabled={draftBusy}>
                    继续填写
                  </Button>
                </Popconfirm>
                <Popconfirm
                  title={`删除草稿“${draft.title}”？`}
                  description="此操作不能恢复。"
                  okText="确认删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => onDelete(draft)}
                >
                  <Button size="small" danger disabled={draftBusy}>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            </div>
          ))}
          {(drafts?.totalPages ?? 0) > 1 && (
            <ListPagination
              label="项目草稿"
              page={draftPage}
              totalPages={drafts?.totalPages ?? 0}
              totalElements={drafts?.totalElements ?? 0}
              onPageChange={onPageChange}
            />
          )}
        </Space>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无草稿。填写过程中可随时保存。"
          style={{ marginBlock: 8 }}
        />
      )}
    </Card>
  );
}
