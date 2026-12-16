import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import '../../features/scheduling-cockpit/scheduling-cockpit.css';

export function CockpitBoard({
  label,
  testId,
  height,
  className = '',
  children,
}: {
  label: string;
  testId: string;
  height: number;
  className?: string;
  children: ReactNode;
}) {
  const viewport = useRef<HTMLElement>(null);
  const [layout, setLayout] = useState({ zoom: 1, viewportHeight: height });
  useLayoutEffect(() => {
    const element = viewport.current!;
    const resize = () =>
      setLayout({
        zoom: element.clientWidth / 1680,
        viewportHeight: element.clientHeight,
      });
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [height]);

  const scaledHeight = Math.ceil(height * layout.zoom);
  const topOffset =
    scaledHeight < layout.viewportHeight
      ? Math.floor((layout.viewportHeight - scaledHeight) / 2)
      : 0;

  return (
    <main ref={viewport} className="sc-viewport" aria-label={label}>
      <div
        className="sc-board-stage"
        style={{ height: Math.max(layout.viewportHeight, scaledHeight) }}
      >
        <div
          className={'sc-board ' + className}
          data-testid={testId}
          style={{
            height,
            top: topOffset,
            transform: `scale(${layout.zoom})`,
          }}
        >
          {children}
        </div>
      </div>
    </main>
  );
}

export function Panel({
  title,
  note,
  children,
  className = '',
}: {
  title: string;
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'sc-panel ' + className} aria-label={title}>
      <header>
        <h2>{title}</h2>
        {note && <span>{note}</span>}
      </header>
      {children}
    </section>
  );
}
