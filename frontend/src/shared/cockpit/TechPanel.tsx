import { useRef, useContext, useState, useEffect, type ReactNode, type CSSProperties } from 'react';
import { App } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { DarkMode } from './Cockpit';
import { chartPng, panelCharts } from './chartExport';

export function TechPanel({
  id,
  title,
  icon,
  note,
  extra,
  noPad = false,
  className = '',
  style,
  testId,
  children,
}: {
  id?: string;
  title: string;
  icon?: ReactNode;
  note?: string;
  extra?: ReactNode;
  noPad?: boolean;
  className?: string;
  style?: CSSProperties;
  testId?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const dark = useContext(DarkMode);
  const { message } = App.useApp();
  const [exportable, setExportable] = useState(false);
  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    const update = () => setExportable(panelCharts(node).length > 0);
    update();
    const observer = new MutationObserver(update);
    observer.observe(node, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const exportPng = () => {
    if (!panel.current) return;
    try {
      panelCharts(panel.current).forEach((chart, index) => {
        const anchor = document.createElement('a');
        anchor.href = chartPng(chart, dark);
        anchor.download = title + (index ? '-' + (index + 1) : '') + '.png';
        anchor.click();
      });
    } catch {
      void message.error('图表导出失败，请重试');
    }
  };
  return (
    <section
      ref={panel}
      id={id}
      aria-label={title}
      data-testid={testId}
      className={`ndi-ck-panel ${className}`.trim()}
      style={style}
    >
      <span className="ndi-ck-corner tl" aria-hidden="true" />
      <span className="ndi-ck-corner tr" aria-hidden="true" />
      <span className="ndi-ck-corner bl" aria-hidden="true" />
      <span className="ndi-ck-corner br" aria-hidden="true" />
      <div className="ndi-ck-panel-head">
        <div className="ndi-ck-panel-title-wrap">
          <span className="ndi-ck-panel-accent" aria-hidden="true" />
          {icon && (
            <span className="ndi-ck-panel-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          <h2 className="ndi-ck-panel-title">{title}</h2>
          <span className="ndi-ck-panel-slashes" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </div>
        {(note || extra || exportable) && (
          <div className="ndi-ck-panel-extra">
            {extra}
            {exportable && (
              <button
                className="ndi-ck-icon-btn"
                type="button"
                aria-label={title + '导出高清 PNG'}
                title="导出高清 PNG"
                onClick={exportPng}
              >
                <DownloadOutlined />
              </button>
            )}
            {note && <span className="ndi-ck-panel-note">{note}</span>}
          </div>
        )}
      </div>
      <div className={`ndi-ck-panel-body${noPad ? ' no-pad' : ''}`}>{children}</div>
    </section>
  );
}
