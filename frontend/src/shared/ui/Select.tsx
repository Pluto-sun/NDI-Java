import { Select as AntdSelect } from 'antd';
import {
  Children,
  createContext,
  useContext,
  isValidElement,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';

export const SelectPlaceholder = createContext<string | undefined>(undefined);
interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
  hidden?: boolean;
}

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

function extractOptions(children: ReactNode): ParsedOption[] {
  const result: ParsedOption[] = [];
  Children.forEach(children, (child) => {
    if (
      !isValidElement<{
        value?: string | number;
        disabled?: boolean;
        hidden?: boolean;
        label?: string;
        children?: ReactNode;
      }>(child)
    ) {
      return;
    }
    if (child.type === 'option') {
      const text =
        typeof child.props.label === 'string'
          ? child.props.label
          : typeof child.props.children === 'string' || typeof child.props.children === 'number'
            ? String(child.props.children)
            : Children.toArray(child.props.children)
                .map((part) => (typeof part === 'string' || typeof part === 'number' ? part : ''))
                .join('');
      const value =
        child.props.value !== undefined && child.props.value !== null
          ? String(child.props.value)
          : text;
      result.push({
        value,
        label: text,
        disabled: Boolean(child.props.disabled),
        hidden: Boolean(child.props.hidden),
      });
    } else if (child.props.children) {
      result.push(...extractOptions(child.props.children));
    }
  });
  return result;
}

/**
 * 过渡兼容下拉选择（底层切至 Antd 6 Select）：
 * 保留原生 SelectHTMLAttributes 契约与隐藏 `<select>` 同步，
 * 确保包 2/3 未迁移表单的 FormData、required 与 ChangeEvent 100% 兼容。
 */
export function Select({
  initialSearch,
  className,
  style,
  value,
  defaultValue,
  disabled,
  children,
  onChange,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { initialSearch?: string }) {
  const nativeRef = useRef<HTMLSelectElement>(null);
  const parsed = useMemo(() => extractOptions(children), [children]);
  const excludeHidden = initialSearch !== undefined;
  const visibleOptions = useMemo(
    () => parsed.filter((opt) => !excludeHidden || !opt.hidden),
    [parsed, excludeHidden],
  );

  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : (parsed[0]?.value ?? ''),
  );
  const currentValue = isControlled ? String(value ?? '') : uncontrolledValue;

  const placeholder = useContext(SelectPlaceholder);
  const emptyOption = visibleOptions.find((option) => option.value === '');
  const showPlaceholder =
    placeholder && currentValue === '' && (!emptyOption || emptyOption.label === '请选择');

  function handleSelectChange(nextValue: string) {
    if (!isControlled) setUncontrolledValue(nextValue);
    const element = nativeRef.current;
    if (element) {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(element, nextValue);
      element.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  return (
    <span
      className={['ndi-antd-scope', className].filter(Boolean).join(' ')}
      style={{ position: 'relative', display: 'inline-block', width: '100%', ...style }}
    >
      <select
        ref={nativeRef}
        {...rest}
        value={isControlled ? value : undefined}
        defaultValue={isControlled ? undefined : defaultValue}
        disabled={disabled}
        onChange={onChange}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0,
          pointerEvents: 'none',
          width: '100%',
          height: '100%',
          margin: 0,
        }}
      >
        {children}
      </select>
      <AntdSelect<string>
        data-testid="shared-select-control"
        allowClear={
          !rest.required && visibleOptions.some((option) => option.value === '' && !option.disabled)
            ? undefined
            : false
        }
        showSearch={{ optionFilterProp: 'label' }}
        placeholder={placeholder}
        value={showPlaceholder ? undefined : currentValue}
        disabled={disabled}
        aria-label={rest['aria-label']}
        options={visibleOptions.map((opt) => ({
          value: opt.value,
          label: opt.label,
          disabled: opt.disabled,
        }))}
        onChange={(next) => handleSelectChange(next ?? '')}
        style={{ width: '100%' }}
      />
    </span>
  );
}
