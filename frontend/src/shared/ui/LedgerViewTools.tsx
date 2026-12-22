import { withLedgerSize } from './ledgerFilters';
import { TableToolbar } from './TableToolbar';
import { Alert, Button, Input, Popover, Select, Space, Tag } from 'antd';
import { useEffect, useState } from 'react';
import {
  cleanLedgerQuery,
  readViews,
  viewStorageKey,
  type LedgerRules,
  type LedgerView,
} from './ledgerState';

export function LedgerViewTools({
  accountId,
  route,
  query,
  rules,
  labels,
  onChange,
  onRefresh,
  loading,
}: {
  accountId: string;
  route: string;
  query: string;
  rules: LedgerRules;
  labels: Record<string, string>;
  onChange: (params: URLSearchParams) => void;
  onRefresh: () => void;
  loading: boolean;
}) {
  const key = viewStorageKey(accountId, route);
  const selectionKey = key + ':selected';
  const [views, setViews] = useState<LedgerView[]>([]);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string>();
  const [warning, setWarning] = useState('');
  function selectView(value?: string) {
    setSelected(value);
    try {
      if (value) sessionStorage.setItem(selectionKey, value);
      else sessionStorage.removeItem(selectionKey);
    } catch {
      // Storage may be disabled. Keep the selection in this component.
    }
  }
  useEffect(() => {
    setSelected(undefined);
    try {
      const saved = readViews(localStorage.getItem(key));
      setViews(saved);
      try {
        const last = sessionStorage.getItem(selectionKey);
        setSelected(saved.find((view) => view.name === last)?.name);
      } catch {
        setSelected(undefined);
      }
      setWarning('');
    } catch {
      setViews([]);
      setWarning('保存视图不可用或已损坏，请重新保存；仍可使用筛选。');
    }
  }, [key, selectionKey]);
  const cleaned = cleanLedgerQuery(query, rules);
  function persist(next: LedgerView[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setViews(next);
      setWarning('');
    } catch {
      setWarning('浏览器存储不可用，视图未保存；仍可使用筛选。');
    }
  }
  return (
    <TableToolbar>
      {(warning || cleaned.invalid) && (
        <Alert type="warning" showIcon title={warning || '已忽略未知或非法的筛选参数。'} />
      )}
      <Space size={4} wrap>
        {[...cleaned.params]
          .filter(([k]) => k !== 'page' && k !== 'size')
          .map(([k, v]) => (
            <Tag
              key={`${k}:${v}`}
              closable
              onClose={() => {
                const next = new URLSearchParams(cleaned.params);
                next.delete(k, v);
                next.delete('page');
                if (k === 'provinceId') next.delete('cityId');
                if (k === 'provinceIds') next.delete('cityIds');
                onChange(next);
              }}
            >
              {labels[k] ?? k}：{labels[v] ?? v}
            </Tag>
          ))}
        {[...cleaned.params].some(([k]) => k !== 'page' && k !== 'size') && (
          <Button
            size="small"
            onClick={() => {
              selectView();
              onChange(withLedgerSize(cleaned.params));
            }}
          >
            清空筛选
          </Button>
        )}
        <Select
          size="small"
          aria-label="保存的视图"
          placeholder="保存的视图"
          value={selected}
          onClear={() => selectView()}
          style={{ width: 150 }}
          options={views.map((v) => ({ value: v.name, label: v.name }))}
          onSelect={(value) => {
            selectView(value);
            const view = views.find((v) => v.name === value);
            if (view)
              onChange(withLedgerSize(cleaned.params, cleanLedgerQuery(view.query, rules).params));
          }}
        />
        <Popover
          trigger="click"
          content={
            <Space>
              <Input
                aria-label="视图名称"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button
                disabled={!name.trim()}
                onClick={() => {
                  const params = new URLSearchParams(cleaned.params);
                  params.delete('page');
                  params.delete('size');
                  persist(
                    [
                      ...views.filter((v) => v.name !== name.trim()),
                      { name: name.trim(), query: params.toString() },
                    ].slice(-50),
                  );
                  setName('');
                }}
              >
                保存
              </Button>
            </Space>
          }
        >
          <Button size="small">保存视图</Button>
        </Popover>
        <Button
          size="small"
          danger
          disabled={!selected}
          onClick={() => {
            persist(views.filter((v) => v.name !== selected));
            selectView();
          }}
        >
          删除视图
        </Button>
        <Button size="small" loading={loading} onClick={onRefresh}>
          刷新列表
        </Button>
      </Space>
    </TableToolbar>
  );
}
