import { useEffect, useLayoutEffect, useRef } from 'react';
import { scheduleRefresh } from './refreshPolicy';
export function useCockpitRefresh(refresh: () => void) {
  const latest = useRef(refresh);
  useLayoutEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    return scheduleRefresh('cockpit', () => latest.current());
  }, []);
}
