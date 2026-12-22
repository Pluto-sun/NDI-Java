import { useState } from 'react';
import { cockpitTab, openCockpit } from '../shared/cockpit/navigation';
import { createPortal } from 'react-dom';

export const schedulingCockpitPath = '/workbench/scheduling';
export const gewuCockpitPath = '/external/gewu/';
export const revenueCockpitPath = '/workbench/revenue';
export const wangwuCockpitPath = '/workbench/wangwu';

export function CockpitLink({ path, label }: { path: string; label: string }) {
  const [blocked, setBlocked] = useState(false);
  return (
    <>
      <a
        href={path}
        target={cockpitTab}
        onClick={(event) => {
          event.preventDefault();
          setBlocked(!openCockpit(path));
        }}
      >
        {label}
      </a>
      {blocked &&
        createPortal(
          <div className="nav-popup-fallback" role="status">
            浏览器阻止了新标签页。
            <a href={path} target={cockpitTab} aria-label={`打开${label}`}>
              打开驾驶舱
            </a>
          </div>,
          document.body,
        )}
    </>
  );
}
