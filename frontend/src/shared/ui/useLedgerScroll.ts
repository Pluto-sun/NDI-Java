import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

function tableScroller(region: HTMLDivElement | null) {
  return region?.querySelector<HTMLElement>('.ant-table-body, .ant-table-content') ?? region;
}

/** 列表内容加载后恢复纵向位置及表格横向位置。 */
export function useLedgerScroll(accountId: string, ready: boolean) {
  const { pathname, search } = useLocation();
  const key = `ndi.ledger-scroll:${accountId}:${pathname}${search}`;
  const table = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      const [top, left, innerTop = 0, contentTop = 0] = saved.split(',').map(Number);
      tableScroller(table.current)?.scrollTo(left, innerTop);
      window.scrollTo(0, top);
      document.getElementById('main-content')?.scrollTo(0, contentTop);
      sessionStorage.removeItem(key);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, ready]);

  return {
    table,
    remember: () => {
      const scroller = tableScroller(table.current);
      sessionStorage.setItem(
        key,
        `${window.scrollY},${scroller?.scrollLeft ?? 0},${scroller?.scrollTop ?? 0},${document.getElementById('main-content')?.scrollTop ?? 0}`,
      );
    },
    state: { listSearch: search },
  };
}
