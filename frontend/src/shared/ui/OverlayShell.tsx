import { OverlayTestIds, actionIds, shellPrefix } from './shellTestIds';
import { SelectPlaceholder } from './Select';
import { createPortal } from 'react-dom';
import './overlay.css';
import { App, Button, Empty, Flex, Tag, theme } from 'antd';
import {
  createContext,
  useContext,
  useState,
  useLayoutEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import { DetailDrawer, type DetailDrawerProps } from './DetailDrawer';
import { AppModal, type AppModalProps } from './AppModal';
import { canCloseMask, formSnapshot } from './overlayGuard';
import { useHistoryGuard } from './OverlayHistory';
import { confirmDanger } from './feedbackService';

export function useDirtyFormGuard(
  dirty: boolean | (() => boolean),
  busy: boolean,
  leave: () => void,
  watchHistory = true,
) {
  const { modal } = App.useApp();
  const leaving = useRef(false);
  const changed = () => (typeof dirty === 'function' ? dirty() : dirty);
  useHistoryGuard(() => watchHistory && !leaving.current && changed(), watchHistory && busy);
  return () => {
    if (busy) return;
    if (!changed()) return leave();
    modal.confirm({
      ...confirmDanger('放弃未保存的修改？', '放弃修改'),
      cancelText: '继续编辑',
      okButtonProps: { danger: true },
      onOk: () => {
        leaving.current = true;
        leave();
      },
      afterClose: () => {
        leaving.current = false;
      },
    });
  };
}

type Editor = { changed: () => boolean; busy: boolean; cancel?: () => void };
const FooterContext = createContext<{
  host: HTMLDivElement | null;
  register: (editor: Editor | null) => void;
  cancel: () => void;
} | null>(null);

export function OverlayActions({
  children,
  values,
  formId,
  dirty,
  busy,
  onCancel,
}: {
  children: ReactNode;
  values?: unknown;
  formId?: string;
  dirty?: boolean;
  busy: boolean;
  onCancel?: () => void;
}) {
  const ids = useContext(OverlayTestIds);
  const context = useContext(FooterContext);
  const register = context?.register;
  const latest = useRef(onCancel);
  const read = () => {
    if (!formId) return formSnapshot(values);
    const form = document.getElementById(formId);
    return form instanceof HTMLFormElement ? formSnapshot([...new FormData(form)]) : '';
  };
  const initial = useRef<string | undefined>(undefined);
  const changed = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    latest.current = onCancel;
    initial.current ??= read();
    changed.current = () => dirty ?? initial.current !== read();
  });
  const hasCancel = !!onCancel;
  const [modified, setModified] = useState(false);
  useLayoutEffect(() => {
    setModified(changed.current());
  });
  useLayoutEffect(() => {
    if (!formId) return;
    const form = document.getElementById(formId);
    const check = () => setModified(changed.current());
    form?.addEventListener('input', check);
    form?.addEventListener('change', check);
    return () => {
      form?.removeEventListener('input', check);
      form?.removeEventListener('change', check);
    };
  }, [formId]);
  useLayoutEffect(() => {
    register?.({
      changed: () => changed.current(),
      busy,
      cancel: hasCancel ? () => latest.current?.() : undefined,
    });
  }, [register, busy, hasCancel, modified]);
  useLayoutEffect(() => () => register?.(null), [register]);
  const actions = (
    <Flex gap={8} justify="end" align="center" wrap>
      <Button data-testid={ids?.cancel} disabled={busy} onClick={context?.cancel ?? onCancel}>
        取消
      </Button>
      {actionIds(children, ids)}
    </Flex>
  );
  return context ? context.host && createPortal(actions, context.host) : actions;
}

function useOverlay(
  open: boolean,
  busy: boolean,
  leave: () => void,
  values?: unknown,
  externalDirty = false,
) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const snapshot = formSnapshot(values);
  const initial = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (!open) initial.current = undefined;
    else if (values !== undefined) initial.current ??= snapshot;
  }, [open, values, snapshot]);
  const register = useCallback((next: Editor | null) => setEditor(next), []);
  const submitting = busy || !!editor?.busy;
  const cancel = useDirtyFormGuard(
    () =>
      open &&
      (externalDirty ||
        (editor?.changed() ?? (initial.current !== undefined && initial.current !== snapshot))),
    open && submitting,
    editor?.cancel ?? leave,
  );
  const wrap = (children: ReactNode) => (
    <FooterContext.Provider value={{ host, register, cancel }}>
      <SelectPlaceholder.Provider value="请选择">
        <div
          className="ndi-overlay-content"
          onSubmitCapture={(event) => {
            if (
              submitting &&
              (event.target as Element).closest('.ndi-overlay-content') === event.currentTarget
            ) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          {children}
        </div>
      </SelectPlaceholder.Provider>
    </FooterContext.Provider>
  );
  const dirty =
    externalDirty ||
    (editor?.changed() ?? (initial.current !== undefined && initial.current !== snapshot));
  return {
    maskClosable: canCloseMask(dirty, submitting),
    cancel,
    wrap,
    active: !!editor,
    footer: <div ref={setHost} />,
  };
}

export function DetailDrawerShell({
  dirty,
  submitting,
  testIdPrefix,
  ...props
}: Omit<DetailDrawerProps, 'onClose'> & {
  dirty?: boolean;
  submitting?: boolean;
  testIdPrefix?: string;
  onClose?: () => void;
}) {
  const { token } = theme.useToken();
  const shell = useOverlay(props.open, !!submitting, () => props.onClose?.(), undefined, dirty);
  const prefix = shellPrefix(testIdPrefix, 'drawer');
  const ids = {
    edit: prefix + '-edit-btn',
    submit: prefix + '-save-btn',
    cancel: prefix + '-cancel-btn',
  };
  return (
    <OverlayTestIds.Provider value={ids}>
      <DetailDrawer
        {...props}
        data-testid={props['data-testid'] ?? shellPrefix(testIdPrefix, 'detail') + '-drawer'}
        extra={actionIds(props.extra, ids)}
        className="ndi-overlay"
        onClose={shell.cancel}
        footer={
          actionIds(props.footer, ids) ?? (
            <>
              {!shell.active && (
                <Button data-testid={ids.cancel} onClick={shell.cancel}>
                  关闭
                </Button>
              )}
              {shell.footer}
            </>
          )
        }
        maskClosable={props.maskClosable !== false && shell.maskClosable}
        styles={{
          header: { borderColor: token.colorBorderSecondary },
          body: {
            padding: '12px 24px 24px',
            overscrollBehavior: 'contain',
            overflowWrap: 'anywhere',
          },
          footer: { borderColor: token.colorBorderSecondary },
        }}
      >
        {shell.wrap(props.children)}
      </DetailDrawer>
    </OverlayTestIds.Provider>
  );
}
export function FormModalShell({
  dirty,
  testIdPrefix,
  values,
  ...props
}: Omit<AppModalProps, 'onCancel'> & {
  dirty?: boolean;
  testIdPrefix?: string;
  values?: unknown;
  onCancel?: () => void;
}) {
  const { token } = theme.useToken();
  const shell = useOverlay(props.open, !!props.submitting, () => props.onCancel?.(), values, dirty);
  const border = '1px solid ' + token.colorBorderSecondary;
  const prefix = shellPrefix(testIdPrefix, 'modal');
  const ids = { submit: prefix + '-submit-btn', cancel: prefix + '-cancel-btn' };
  return (
    <OverlayTestIds.Provider value={ids}>
      <AppModal
        width={680}
        {...props}
        data-testid={props['data-testid'] ?? shellPrefix(testIdPrefix, 'form') + '-modal'}
        actionTestIds={ids}
        className={['ndi-overlay', props.className].filter(Boolean).join(' ')}
        onCancel={shell.cancel}
        footer={
          props.footer === null
            ? shell.footer
            : typeof props.footer === 'function'
              ? props.footer
              : actionIds(props.footer, ids)
        }
        maskClosable={props.maskClosable !== false && shell.maskClosable}
        styles={{
          header: { borderBottom: border, paddingBottom: 12, marginBottom: 12 },
          body: {
            maxHeight: 'calc(100dvh - 184px)',
            overscrollBehavior: 'contain',
            paddingInline: 8,
            marginInline: -8,
          },
          footer: { borderTop: border, paddingTop: 12, marginTop: 12 },
        }}
      >
        {shell.wrap(props.children)}
      </AppModal>
    </OverlayTestIds.Provider>
  );
}
export function FormFooter({
  form,
  busy,
  onCancel,
  submit,
  cancel = '取消',
  disabled,
}: {
  form: string;
  busy: boolean;
  onCancel: () => void;
  submit: string;
  cancel?: string;
  disabled?: boolean;
}) {
  const ids = useContext(OverlayTestIds);
  return (
    <Flex justify="end" gap={8}>
      <Button data-testid={ids?.cancel} disabled={busy} onClick={onCancel}>
        {cancel}
      </Button>
      <Button
        type="primary"
        data-testid={ids?.submit}
        form={form}
        htmlType="submit"
        loading={busy}
        disabled={busy || disabled}
      >
        {submit}
      </Button>
    </Flex>
  );
}
export { FormSection as FieldGroup, FormSection } from './FormSection';
type StatusTone = 'success' | 'processing' | 'warning' | 'error' | 'default';
const statusPalette: Record<string, StatusTone> = {
  CONVERTED: 'success',
  LEGACY_SIGNED: 'warning',
  SIGNED: 'success',
  RECOGNIZED: 'success',
  APPROVED: 'success',
  REVIEWED: 'success',
  PENDING: 'warning',
  CHANGE_PENDING: 'warning',
  PENDING_REVIEW: 'warning',
  COLLECTION: 'warning',
  REJECTED: 'error',
  RETURNED: 'error',
  CONFLICT: 'error',
  BIDDING: 'warning',
  SOLUTION_EXCHANGE: 'processing',
  SOLUTION: 'processing',
};
export function statusTone(state: string): StatusTone {
  return statusPalette[state] ?? 'default';
}
export function StatusTag({ children, tone }: { children: ReactNode; tone: StatusTone }) {
  return (
    <Tag color={tone} style={{ borderRadius: 999, paddingInline: 10, marginInlineEnd: 0 }}>
      {children}
    </Tag>
  );
}
export function EmptyState({ onReset }: { onReset?: () => void }) {
  return (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={onReset ? '当前筛选无匹配' : '暂无数据'}
    >
      {onReset && <Button onClick={onReset}>重置筛选</Button>}
    </Empty>
  );
}
