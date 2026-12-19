import { SortAscendingOutlined } from '@ant-design/icons';
import { Button, Input, Popover, Radio, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Field, Fixed, ListId } from './api';

const DEFAULT_SORT_LABELS: Record<ListId, string> = {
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
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [ascending, setAscending] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    if (!revoked) return;
    const next = new URLSearchParams(params);
    next.delete('sortField');
    next.delete('sortDirection');
    next.delete('page');
    setParams(next, { replace: true });
    setRemoved(true);
  }, [revoked, params, setParams]);

  const selected = allowed.find(({ id }) => id === applied);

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

  const filteredAllowed = allowed.filter(
    ({ id, label }) => id === draft || label.includes(search.trim()),
  );

  const content = (
    <div
      className="ndi-antd-scope"
      role="dialog"
      aria-label="列表排序"
      style={{ width: 280, display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <Input
        size="small"
        allowClear
        placeholder="搜索排序字段"
        aria-label="搜索排序字段"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12 }}>
          排序字段
        </Typography.Text>
        <div style={{ maxHeight: 180, overflowY: 'auto' }}>
          <Radio.Group
            value={draft}
            onChange={(event) => setDraft(String(event.target.value))}
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <Radio value="">默认排序</Radio>
            {filteredAllowed.map(({ id, label }) => (
              <Radio key={id} value={id}>
                {label}
              </Radio>
            ))}
          </Radio.Group>
        </div>
      </div>
      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12 }}>
          排序方向
        </Typography.Text>
        <Radio.Group
          value={ascending ? 'ASC' : 'DESC'}
          onChange={(event) => setAscending(event.target.value === 'ASC')}
        >
          <Radio value="ASC">正序 ↑</Radio>
          <Radio value="DESC">倒序 ↓</Radio>
        </Radio.Group>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          paddingTop: 8,
          borderTop: '1px solid #EAECEF',
        }}
      >
        <Button size="small" onClick={() => apply('')}>
          重置排序
        </Button>
        <Button type="primary" size="small" onClick={() => apply(draft)}>
          应用排序
        </Button>
      </div>
    </div>
  );

  return (
    <Space orientation="horizontal" size={6} className="ndi-antd-scope">
      <Popover
        title="列表排序"
        trigger="click"
        placement="bottomRight"
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            setDraft(selected?.id ?? '');
            setAscending(direction === 'ASC');
            setSearch('');
          }
          setOpen(nextOpen);
        }}
        content={content}
      >
        <Button
          size="small"
          icon={<SortAscendingOutlined />}
          disabled={!allowed.length}
          title={!allowed.length ? '管理员尚未开放可排序字段' : undefined}
        >
          排序：
          {selected
            ? selected.label + (direction === 'ASC' ? ' ↑' : ' ↓')
            : DEFAULT_SORT_LABELS[list]}
        </Button>
      </Popover>
      {!allowed.length && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          暂无可排序字段
        </Typography.Text>
      )}
      {removed && (
        <Typography.Text role="status" type="secondary" style={{ fontSize: 12 }}>
          排序资格已变更，已恢复默认排序。
        </Typography.Text>
      )}
    </Space>
  );
}
