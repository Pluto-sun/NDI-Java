import { Pagination, Typography } from 'antd';

/** 列表分页统一靠右排列，基于 Antd 6 Pagination 承接 0 基页码契约。 */
export function ListPagination({
  label,
  page,
  totalPages,
  totalElements,
  onPageChange,
  disabled = false,
}: {
  disabled?: boolean;
  label: string;
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (page: number) => void;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const pageSize = totalElements > 0 ? Math.max(1, Math.ceil(totalElements / safeTotalPages)) : 20;
  const totalForPages = Math.max(totalElements, safeTotalPages * pageSize);

  return (
    <nav
      className="ndi-antd-scope"
      aria-label={`${label}分页`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        width: '100%',
        padding: '8px 0',
      }}
    >
      <Typography.Text type="secondary" className="tabular-nums">
        共 {totalElements} 条
      </Typography.Text>
      <Pagination
        size="small"
        current={page + 1}
        pageSize={pageSize}
        total={totalForPages}
        disabled={disabled}
        showSizeChanger={false}
        showQuickJumper={totalElements > 0}
        onChange={(nextPage) => {
          if (!disabled) onPageChange(Math.max(0, nextPage - 1));
        }}
      />
    </nav>
  );
}
