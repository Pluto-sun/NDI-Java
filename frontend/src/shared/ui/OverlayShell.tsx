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
import { confirmDanger } from './feedbackService';

// TODO(DEV): 在路由壳统一接入浏览器返回拦截，导入向导继续旁路。
export function useDirtyFormGuard(dirty: boolean, busy: boolean, leave: () => void) {
  const { modal } = App.useApp();
  return () => {
    if (busy) return;
    if (!dirty) return leave();
    modal.confirm({
      ...confirmDanger('放弃未保存的修改？', '放弃修改'),
      cancelText: '继续编辑',
      onOk: leave,
    });
  };
}

type Editor = { busy: boolean; cancel?: () => void };
const FooterContext = createContext<{
  host: HTMLDivElement | null;
  register: (editor: Editor | null) => void;
  cancel: () => void;
} | null>(null);

export function OverlayActions({
  children,
  busy,
  onCancel,
}: {
  children: ReactNode;
  busy: boolean;
  onCancel?: () => void;
}) {
  const context = useContext(FooterContext);
  const register = context?.register;
  const latest = useRef(onCancel);
  useLayoutEffect(() => {
    latest.current = onCancel;
  });
  const hasCancel = !!onCancel;
  useLayoutEffect(() => {
    register?.({ busy, cancel: hasCancel ? () => latest.current?.() : undefined });
  }, [register, busy, hasCancel]);
  useLayoutEffect(() => () => register?.(null), [register]);
  const actions = (
    <Flex gap={8} justify="end" align="center" wrap>
      <Button disabled={busy} onClick={context?.cancel ?? onCancel}>
        取消
      </Button>
      {children}
    </Flex>
  );
  return context ? context.host && createPortal(actions, context.host) : actions;
}

// 下拉选项可能挂在 body，只由最近的输入层记录修改。
// TODO(DEV): 自定义选择器和草稿恢复补齐值级比较，避免改回原值时仍提示。
const handledClicks = new WeakSet<Event>();
function useOverlay(open: boolean, busy: boolean, leave: () => void, managed: boolean) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [dirty, setDirty] = useState(false);
  const register = useCallback((next: Editor | null) => {
    setEditor(next);
    if (!next) setDirty(false);
  }, []);
  useLayoutEffect(() => {
    if (!open) setDirty(false);
  }, [open]);
  const cancel = useDirtyFormGuard(
    !managed && dirty,
    busy || !!editor?.busy,
    editor?.cancel ?? leave,
  );
  const wrap = (children: ReactNode) => (
    <FooterContext.Provider value={{ host, register, cancel }}>
      <SelectPlaceholder.Provider value="请选择">
        <div
          className="ndi-overlay-content"
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              event.target instanceof Element &&
              event.target.closest('.ant-select-open,.ant-picker-focused') &&
              event.target.closest('.ndi-overlay-content') === event.currentTarget
            )
              setDirty(true);
          }}
          onChangeCapture={(event) => {
            if (
              event.target instanceof Element &&
              !event.target.closest('[data-search]') &&
              event.target.closest('.ndi-overlay-content') === event.currentTarget
            )
              setDirty(true);
          }}
          onClick={(event) => {
            if (!(event.target instanceof Element)) return;
            if (handledClicks.has(event.nativeEvent)) return;
            handledClicks.add(event.nativeEvent);
            const scope = event.target.closest('.ndi-overlay-content');
            if (scope && scope !== event.currentTarget) return;
            if (
              event.target.closest(
                '.ant-select-item-option,.ant-select-clear,.ant-select-selection-item-remove,.ant-picker-cell-inner,.ant-picker-clear,.ant-switch,[data-dirty]',
              )
            )
              setDirty(true);
          }}
        >
          {children}
        </div>
      </SelectPlaceholder.Provider>
    </FooterContext.Provider>
  );
  return { cancel, wrap, active: !!editor, footer: <div ref={setHost} /> };
}

export function DetailDrawerShell(
  props: Omit<DetailDrawerProps, 'onClose'> & { onClose?: () => void },
) {
  const { token } = theme.useToken();
  const shell = useOverlay(props.open, false, () => props.onClose?.(), props.footer !== undefined);
  return (
    <DetailDrawer
      {...props}
      className="ndi-overlay"
      onClose={shell.cancel}
      footer={
        props.footer ?? (
          <>
            {!shell.active && <Button onClick={shell.cancel}>关闭</Button>}
            {shell.footer}
          </>
        )
      }
      maskClosable={false}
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
  );
}
export function FormModalShell(props: Omit<AppModalProps, 'onCancel'> & { onCancel?: () => void }) {
  const { token } = theme.useToken();
  const shell = useOverlay(
    props.open,
    !!props.submitting,
    () => props.onCancel?.(),
    props.footer != null,
  );
  const border = '1px solid ' + token.colorBorderSecondary;
  return (
    <AppModal
      width={680}
      {...props}
      className={['ndi-overlay', props.className].filter(Boolean).join(' ')}
      onCancel={shell.cancel}
      footer={props.footer === null ? shell.footer : props.footer}
      maskClosable={false}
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
  return (
    <Flex justify="end" gap={8}>
      <Button disabled={busy} onClick={onCancel}>
        {cancel}
      </Button>
      <Button
        type="primary"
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
  BIDDING: 'processing',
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
