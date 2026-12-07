import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAnchoredPanel } from '../ui/useAnchoredPanel';
import type { Field, Fixed, ListId } from './api';

export function ListSortingControl({
  fields,
  config,
  list,
}: {
  fields: Field[];
  config: Fixed;
  list: ListId;
}) {
  const [params, setParams] = useSearchParams();
  const applied = params.get('sortField') ?? '';
  const direction = params.get('sortDirection') ?? 'DESC';
  const allowed = fields.filter(({ id }) => config.sortableFields?.includes(id));
  const revoked = !!applied && !allowed.some(({ id }) => id === applied);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useAnchoredPanel(open, trigger, panel, close, 320, 440);
  useEffect(() => {
    if (open) panel.current?.querySelector('input')?.focus();
  }, [open]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [ascending, setAscending] = useState(false);
  useEffect(() => {
    if (!revoked) return;
    const next = new URLSearchParams(params);
    next.delete('sortField');
    next.delete('sortDirection');
    next.delete('page');
    setParams(next, { replace: true });
  }, [revoked, params, setParams]);
  const [removed, setRemoved] = useState(false);
  useEffect(() => {
    if (revoked) setRemoved(true);
  }, [revoked]);
  const selected = allowed.find(({ id }) => id === applied);
  const defaults: Record<ListId, string> = {
    AGENT_REVIEWS: '更新时间 ↓',
    PROJECTS: '创建时间 ↓',
    REVENUE: '月账期 ↓',
    PRODUCTION: '排产月份 ↓',
    GEWU_DEVICE: '统计月份 ↓',
    GEWU: '更新时间 ↓',
    WANGWU: '更新时间 ↓',
    AGENTS_LIVE: '更新时间 ↓',
    AGENTS_DEVELOPMENT: '更新时间 ↓',
  };
  function apply(field: string) {
    const next = new URLSearchParams(params);
    next.delete('sortField');
    next.delete('sortDirection');
    next.delete('page');
    if (field) {
      next.set('sortField', field);
      next.set('sortDirection', ascending ? 'ASC' : 'DESC');
    }
    setParams(next);
    setRemoved(false);
    setOpen(false);
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="secondary-button compact-button"
        disabled={!allowed.length}
        aria-expanded={open}
        title={!allowed.length ? '管理员尚未开放可排序字段' : undefined}
        onClick={() => {
          setDraft(selected?.id ?? '');
          setAscending(direction === 'ASC');
          setSearch('');
          setOpen(true);
        }}
      >
        排序：{selected ? selected.label + (direction === 'ASC' ? ' ↑' : ' ↓') : defaults[list]}
      </button>
      {!allowed.length && <span className="subtle">暂无可排序字段</span>}
      {removed && <span role="status">排序资格已变更，已恢复默认排序。</span>}
      {open && (
        <div
          ref={panel}
          popover="manual"
          className="list-sorting-panel"
          role="dialog"
          aria-label="列表排序"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              apply(draft);
            }}
          >
            <label>
              搜索排序字段
              <input value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <button
              type="button"
              className="text-button"
              disabled={!search}
              onClick={() => setSearch('')}
            >
              清空搜索
            </button>
            <fieldset className="sort-field-choices">
              <legend>排序字段</legend>
              <label>
                <input
                  type="radio"
                  name="sortField"
                  checked={!draft}
                  onChange={() => setDraft('')}
                />
                默认排序
              </label>
              {allowed
                .filter(({ id, label }) => id === draft || label.includes(search.trim()))
                .map(({ id, label }) => (
                  <label key={id}>
                    <input
                      type="radio"
                      name="sortField"
                      checked={draft === id}
                      onChange={() => setDraft(id)}
                    />
                    {label}
                  </label>
                ))}
            </fieldset>
            <fieldset>
              <legend>排序方向</legend>
              <label>
                <input
                  type="radio"
                  name="direction"
                  checked={ascending}
                  onChange={() => setAscending(true)}
                />
                正序 ↑
              </label>
              <label>
                <input
                  type="radio"
                  name="direction"
                  checked={!ascending}
                  onChange={() => setAscending(false)}
                />
                倒序 ↓
              </label>
            </fieldset>
            <div className="dialog-actions">
              <button type="button" className="secondary-button" onClick={() => apply('')}>
                重置排序
              </button>
              <button type="submit" className="primary-button">
                应用排序
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
