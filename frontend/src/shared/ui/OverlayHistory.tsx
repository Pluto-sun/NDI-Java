import { App } from 'antd';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useBlocker } from 'react-router-dom';
import { confirmDanger } from './feedbackService';
import { shouldBlockHistory } from './overlayGuard';

type Guard = { dirty: () => boolean; busy: boolean };
const HistoryGuards = createContext<Set<Guard> | null>(null);

export function useHistoryGuard(dirty: () => boolean, busy: boolean) {
  const guards = useContext(HistoryGuards);
  useLayoutEffect(() => {
    const guard = { dirty, busy };
    guards?.add(guard);
    return () => {
      guards?.delete(guard);
    };
  }, [guards, dirty, busy]);
}

// React Router supports one blocker per router. Nested editors share the same POP decision.
export function OverlayHistory({ children }: { children: ReactNode }) {
  const [guards] = useState(() => new Set<Guard>());
  const { modal } = App.useApp();
  const blocker = useBlocker(({ historyAction }) =>
    shouldBlockHistory(
      historyAction,
      Array.from(guards, (g) => () => g.busy || g.dirty()),
    ),
  );
  const latest = useRef(blocker);
  const prompting = useRef(false);
  useLayoutEffect(() => {
    latest.current = blocker;
  }, [blocker]);
  useEffect(() => {
    if (blocker.state !== 'blocked' || prompting.current) return;
    const busy = () => Array.from(guards).some((g) => g.busy);
    if (busy()) {
      blocker.reset();
      return;
    }
    prompting.current = true;
    modal.confirm({
      ...confirmDanger('放弃未保存的修改？', '放弃修改'),
      okButtonProps: { danger: true },
      cancelText: '继续编辑',
      onOk: () => {
        if (busy()) latest.current.reset?.();
        else latest.current.proceed?.();
      },
      onCancel: () => latest.current.reset?.(),
      afterClose: () => {
        prompting.current = false;
      },
    });
  }, [blocker, guards, modal]);
  return <HistoryGuards.Provider value={guards}>{children}</HistoryGuards.Provider>;
}
