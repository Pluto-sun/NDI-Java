import type { ComponentProps, ReactNode } from 'react';
import { Suspense, createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loading } from '../../shared/ui/Feedback';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { LedgerRouteModal, useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';
const Actions = createContext<HTMLDivElement | null>(null);
export function CapabilityActions({ children }: { children: ReactNode }) {
  const host = useContext(Actions);
  return host ? createPortal(children, host) : null;
}

function CapabilityDetail({ title, children }: { title: string; children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const close = useLedgerRouteClose();
  return (
    <DetailDrawer
      footer={<div ref={setHost} style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }} />}
      open
      size="min(1120px, 92vw)"
      title={title}
      onClose={close ?? undefined}
      data-testid="capability-detail"
    >
      <Actions.Provider value={host}>
        {/* 懒加载只挂起详情内容，避免中断抽屉的入场动画和焦点初始化。 */}
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </Actions.Provider>
    </DetailDrawer>
  );
}

export function CapabilityRoute({
  children,
  ...route
}: ComponentProps<typeof LedgerRouteModal> & { isImport?: boolean }) {
  const { isImport, ...props } = route;
  return (
    <LedgerRouteModal {...props} contentOwnsModal>
      {isImport ? children : <CapabilityDetail title={props.title}>{children}</CapabilityDetail>}
    </LedgerRouteModal>
  );
}
