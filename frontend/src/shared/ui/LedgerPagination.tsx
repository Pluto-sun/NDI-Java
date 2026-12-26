import { LedgerPrefix, shellPrefix } from './shellTestIds';
import { cloneElement, isValidElement, useContext } from 'react';
import { Pagination, Select, Typography } from 'antd';

interface LedgerPaginationProps {
  testIdPrefix?: string;
  'data-testid'?: string;
  label: string;
  page: number;
  pageSize: number;
  totalElements: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
}

export function LedgerPagination({
  testIdPrefix,
  'data-testid': testId,
  label,
  page,
  pageSize,
  totalElements,
  disabled = false,
  onPageChange,
  onSizeChange,
}: LedgerPaginationProps) {
  const inherited = useContext(LedgerPrefix);
  const prefix = shellPrefix(
    testId ?? shellPrefix(testIdPrefix ?? inherited, 'ledger') + '-pagination',
    'ledger-pagination',
  );
  return (
    <nav
      data-testid={testId ?? shellPrefix(testIdPrefix ?? inherited, 'ledger') + '-pagination'}
      className="ndi-antd-scope ndi-ledger-pagination"
      aria-label={label + '分页'}
    >
      <Typography.Text type="secondary" className="tabular-nums">
        共 {totalElements} 条
      </Typography.Text>
      <Select
        data-testid={prefix + '-size'}
        size="small"
        aria-label="每页条数"
        value={pageSize}
        disabled={disabled}
        style={{ width: 110 }}
        options={[20, 50, 100].map((value) => ({ value, label: value + ' 条/页' }))}
        onChange={onSizeChange}
      />
      <Pagination
        itemRender={(number, type, element) =>
          isValidElement<{ 'data-testid'?: string }>(element)
            ? cloneElement(element, {
                'data-testid': prefix + '-' + (type === 'page' ? 'page-' + number : type),
              })
            : element
        }
        size="small"
        current={page + 1}
        pageSize={pageSize}
        total={totalElements}
        disabled={disabled}
        showSizeChanger={false}
        showQuickJumper
        onChange={(next) => onPageChange(next - 1)}
      />
    </nav>
  );
}

export function ledgerSizeProps(
  params: URLSearchParams,
  change: (params: URLSearchParams) => void,
) {
  const size = Number(params.get('size'));
  return {
    pageSize: [20, 50, 100].includes(size) ? size : 20,
    onSizeChange: (value: number) => {
      const next = new URLSearchParams(params);
      next.set('size', String(value));
      next.delete('page');
      change(next);
    },
  };
}

export function localLedgerPage<T>(
  label: string,
  items: T[],
  ledger: {
    params: URLSearchParams;
    pageSize: number;
    setPageSize: (size: number) => void;
    set: (key: string, value: number) => void;
  },
) {
  const { pageSize } = ledger;
  const page = Math.min(
    Number(ledger.params.get('page') ?? 0),
    Math.max(0, Math.ceil(items.length / pageSize) - 1),
  );
  return {
    rows: items.slice(page * pageSize, (page + 1) * pageSize),
    pagination: (
      <LedgerPagination
        label={label}
        page={page}
        pageSize={pageSize}
        onSizeChange={ledger.setPageSize}
        totalElements={items.length}
        onPageChange={(value) => ledger.set('page', value)}
      />
    ),
  };
}
