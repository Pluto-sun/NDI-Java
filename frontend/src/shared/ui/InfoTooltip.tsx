import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** 轻量 ⓘ 规则/来源说明悬浮提示：Portal 定位防止被面板或弹窗裁切。 */
export function InfoTooltip({
  content,
  label = '查看说明',
  align = 'center',
}: {
  content: string;
  label?: string;
  align?: 'left' | 'center' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const hoverCloseTimer = useRef<number | null>(null);

  const clearTimer = () => {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const openTip = () => {
    clearTimer();
    setOpen(true);
  };

  const scheduleClose = () => {
    clearTimer();
    hoverCloseTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = popoverRef.current?.offsetWidth ?? 260;
    const popHeight = popoverRef.current?.offsetHeight ?? 68;
    const gap = 8;
    let left =
      align === 'left'
        ? rect.left
        : align === 'right'
          ? rect.right - popWidth
          : rect.left + rect.width / 2 - popWidth / 2;
    left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, left));
    const preferTop = rect.bottom + gap + popHeight > window.innerHeight - 12;
    const top = preferTop
      ? Math.max(12, rect.top - popHeight - gap)
      : Math.min(window.innerHeight - popHeight - 12, rect.bottom + gap);
    setCoords({ top, left });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const onMove = () => updatePosition();
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (triggerRef.current?.closest('dialog')) event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  useEffect(() => () => clearTimer(), []);

  return (
    <span className="info-tooltip-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="info-tooltip-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={openTip}
        onMouseLeave={scheduleClose}
        onFocus={openTip}
        onBlur={(event) => {
          if (!popoverRef.current?.contains(event.relatedTarget as Node | null)) {
            scheduleClose();
          }
        }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          clearTimer();
          setOpen((prev) => !prev);
        }}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="6.75" fill="none" stroke="currentColor" strokeWidth="1.35" />
          <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
          <path
            d="M8 7.3v4.1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open &&
        createPortal(
          <span
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            className="info-tooltip-popover"
            style={{
              top: coords?.top ?? -9999,
              left: coords?.left ?? -9999,
              visibility: coords ? 'visible' : 'hidden',
            }}
            onMouseEnter={clearTimer}
            onMouseLeave={scheduleClose}
          >
            {content}
          </span>,
          triggerRef.current?.closest('dialog') ?? document.body,
        )}
    </span>
  );
}
