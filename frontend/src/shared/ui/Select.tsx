import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPanel } from './useAnchoredPanel';

export function searchSelectOptions(
  options: HTMLOptionElement[],
  search: string,
  excludeHidden: boolean,
) {
  const term = search.trim().toLocaleLowerCase();
  return options
    .map((option, index) => ({ option, index }))
    .filter(
      ({ option }) =>
        (!excludeHidden || !option.hidden) && option.label.toLocaleLowerCase().includes(term),
    );
}

/** 搜索仅过滤目录选项，实际值仍通过原生控件提交，保留表单必填与变更事件。 */
export function Select({
  initialSearch,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { initialSearch?: string }) {
  const control = useRef<HTMLSelectElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<HTMLOptionElement[]>([]);
  const expanded = open && !props.disabled;
  useAnchoredPanel(expanded, control, panel, () => setOpen(false), 220);
  useEffect(() => {
    if (props.disabled) setOpen(false);
  }, [props.disabled]);
  useLayoutEffect(() => {
    if (expanded && control.current) setOptions(Array.from(control.current.options));
  }, [expanded, props.children]);
  useEffect(() => {
    if (expanded) searchInput.current?.focus({ preventScroll: true });
    else setSearch('');
  }, [expanded]);
  const excludeHidden = initialSearch !== undefined;
  const visible = searchSelectOptions(options, search, excludeHidden);
  const activeId = visible.some(({ index }) => index === active) ? `${id}-${active}` : undefined;
  const close = () => {
    setOpen(false);
    control.current?.focus();
  };
  function show() {
    if (props.disabled || !control.current) return;
    const choices = Array.from(control.current.options);
    setOptions(choices);
    if (initialSearch) changeSearch(initialSearch, choices);
    else {
      setActive(control.current.selectedIndex);
      setSearch('');
    }
    setOpen(true);
  }
  function choose(index: number) {
    const element = control.current;
    if (!element || element.disabled || !element.options[index] || element.options[index].disabled)
      return;
    element.value = element.options[index].value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  }
  function changeSearch(value: string, choices = options) {
    setSearch(value);
    const first = searchSelectOptions(choices, value, excludeHidden).find(
      ({ option }) => !option.disabled,
    );
    setActive(first?.index ?? -1);
  }
  function move(key: string) {
    const enabled = visible.filter(({ option }) => !option.disabled).map(({ index }) => index);
    if (!enabled.length) return;
    const current = enabled.indexOf(active);
    setActive(
      key === 'Home'
        ? enabled[0]
        : key === 'End'
          ? enabled.at(-1)!
          : enabled[
              Math.max(0, Math.min(enabled.length - 1, current + (key === 'ArrowDown' ? 1 : -1)))
            ],
    );
  }
  useLayoutEffect(() => {
    if (expanded)
      panel.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, expanded]);
  return (
    <>
      <select
        {...props}
        ref={control}
        className={`themed-select ${props.className ?? ''}`}
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onPointerDown={(event) => {
          props.onPointerDown?.(event);
          if (!event.defaultPrevented && event.pointerType === 'touch') {
            event.preventDefault();
            if (open) close();
            else show();
          }
        }}
        onMouseDown={(event) => {
          props.onMouseDown?.(event);
          if (!event.defaultPrevented) {
            event.preventDefault();
            if (open) close();
            else show();
          }
        }}
        onKeyDown={(event) => {
          props.onKeyDown?.(event);
          if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229)
            return;
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            close();
          } else if (event.key === 'Tab') setOpen(false);
          else if (['ArrowDown', 'ArrowUp', 'Home', 'End', ' ', 'Enter'].includes(event.key)) {
            event.preventDefault();
            if (!open) show();
            else if (event.key === 'Enter' || event.key === ' ') choose(active);
            else move(event.key);
          } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            if (!open) show();
            changeSearch(event.key);
          }
        }}
        onChange={(event) => {
          props.onChange?.(event);
          setOpen(false);
        }}
      />
      {expanded &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label="选择选项"
            popover="manual"
            className="select-options searchable-select-panel"
            onMouseDown={(event) => {
              if (!(event.target instanceof Element && event.target.closest('.select-search')))
                event.preventDefault();
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              event.preventDefault();
              const current = control.current;
              const scope = current?.closest('dialog') ?? current?.form ?? document;
              const controls = Array.from(
                scope.querySelectorAll<HTMLElement>(
                  'input,select,textarea,button,a[href],[tabindex]',
                ),
              ).filter(
                (item) =>
                  item.tabIndex >= 0 &&
                  !item.matches(':disabled') &&
                  item.getClientRects().length > 0 &&
                  !panel.current?.contains(item),
              );
              const index = current ? controls.indexOf(current) : -1;
              setOpen(false);
              (event.shiftKey ? current : (controls[index + 1] ?? current))?.focus();
            }}
            onBlur={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                !event.currentTarget.contains(event.relatedTarget) &&
                event.relatedTarget !== control.current
              )
                setOpen(false);
            }}
          >
            <div className="select-search">
              <input
                ref={searchInput}
                aria-label="搜索选项"
                name="optionSearch"
                autoComplete="off"
                placeholder="输入文字筛选…"
                value={search}
                aria-controls={id}
                aria-activedescendant={activeId}
                onChange={(event) => changeSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    if (activeId) choose(active);
                  } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
                    event.preventDefault();
                    move(event.key);
                  }
                }}
              />
              {search && (
                <button
                  type="button"
                  className="text-button"
                  aria-label="清空搜索文字"
                  onClick={() => {
                    changeSearch('');
                    searchInput.current?.focus();
                  }}
                >
                  清空
                </button>
              )}
            </div>
            <div id={id} role="listbox" aria-label="可选项" className="select-option-list">
              {visible.map(({ option, index }) => (
                <div
                  key={`${option.value}:${index}`}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={control.current?.value === option.value}
                  aria-disabled={option.disabled}
                  data-active={active === index}
                  className="select-option"
                  onPointerMove={() => {
                    if (!option.disabled) setActive(index);
                  }}
                  onClick={() => choose(index)}
                >
                  <span>{option.label}</span>
                  <span aria-hidden="true">
                    {control.current?.value === option.value ? '✓' : ''}
                  </span>
                </div>
              ))}
              {!visible.length && (
                <p className="subtle select-empty" role="status">
                  没有匹配选项，请调整搜索文字。
                </p>
              )}
            </div>
          </div>,
          control.current?.closest('dialog') ?? document.body,
        )}
    </>
  );
}
