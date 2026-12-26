import { useContext } from 'react';
import { LedgerPrefix, shellPrefix } from './shellTestIds';
import type { PropsWithChildren } from 'react';
export function TableToolbar({ children }: PropsWithChildren) {
  const prefix = shellPrefix(useContext(LedgerPrefix), 'ledger');
  return (
    <div
      data-testid={prefix + '-table-toolbar'}
      className="ndi-table-toolbar"
      role="group"
      aria-label="列表视图工具"
    >
      {children}
    </div>
  );
}
