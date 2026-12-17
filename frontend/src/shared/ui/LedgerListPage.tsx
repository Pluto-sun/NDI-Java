import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** 根据标题栏的实际位置分配列表高度，使筛选、分页和表格共享视口。 */
export function LedgerListPage({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const page = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = page.current;
    if (!element) return;
    const measure = () =>
      element.style.setProperty(
        '--ledger-list-top',
        element.getBoundingClientRect().top + window.scrollY + 'px',
      );
    const observer = new ResizeObserver(measure);
    if (element.parentElement) observer.observe(element.parentElement);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return (
    <section ref={page} className={`ledger-list-page ${className}`}>
      {children}
    </section>
  );
}
