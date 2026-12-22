import type { PropsWithChildren } from 'react';
export function TableToolbar({ children }: PropsWithChildren) {
  return (
    <div className="ndi-table-toolbar" role="group" aria-label="列表视图工具">
      {children}
    </div>
  );
}
