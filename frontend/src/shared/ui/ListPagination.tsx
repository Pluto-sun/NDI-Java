import { useEffect, useState } from 'react';
import './ListPagination.css';

/** 列表分页统一靠右排列，并在窄屏中按完整控件换行。 */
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
  const last = Math.max(1, totalPages);
  const [target, setTarget] = useState(String(page + 1));
  useEffect(() => setTarget(String(page + 1)), [page]);
  const valid = /^\d+$/.test(target) && Number(target) >= 1 && Number(target) <= last;
  const jump = () => {
    if (valid && !disabled) onPageChange(Number(target) - 1);
  };
  return (
    <nav className="list-pagination" aria-label={`${label}分页`}>
      <span>共 {totalElements} 条</span>
      <div className="list-pagination-controls">
        <button
          type="button"
          className="secondary-button"
          disabled={disabled || page === 0}
          onClick={() => onPageChange(0)}
        >
          首页
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={disabled || page === 0}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </button>
        <span>
          第 {page + 1} / {Math.max(1, totalPages)} 页
        </span>
        <button
          type="button"
          className="secondary-button"
          disabled={disabled || page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={disabled || page + 1 >= totalPages}
          onClick={() => onPageChange(last - 1)}
        >
          末页
        </button>
        <label className="list-pagination-jump">
          跳至
          <input
            aria-label={`${label}跳转页码`}
            name="pageJump"
            title={`输入1至${last}之间的页码`}
            aria-invalid={!valid}
            autoComplete="off"
            inputMode="numeric"
            value={target}
            disabled={disabled || totalElements === 0}
            onChange={(e) => setTarget(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                jump();
              }
            }}
          />
          页
        </label>
        <button
          type="button"
          className="secondary-button"
          disabled={disabled || !valid || totalElements === 0}
          onClick={jump}
        >
          跳转
        </button>
      </div>
    </nav>
  );
}
