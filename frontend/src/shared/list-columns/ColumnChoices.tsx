import { shellPrefix } from '../ui/shellTestIds';
import { HolderOutlined } from '@ant-design/icons';
import { Button, Checkbox, Space, Tag } from 'antd';
import { useState } from 'react';
import type { Field } from './api';
import './listColumns.css';

export function moveColumn(ids: string[], from: string, to: string) {
  const index = ids.indexOf(from);
  const target = ids.indexOf(to);
  if (index < 0 || target < 0 || index === target) return ids;
  const result = [...ids];
  result.splice(index, 1);
  result.splice(target, 0, from);
  return result;
}

export function ColumnChoices({
  fields,
  move,
  selected,
  toggle,
  isLocked,
}: {
  fields: Field[];
  move?: (from: string, to: string) => void;
  selected: (id: string) => boolean;
  toggle?: (id: string) => void;
  isLocked?: (id: string) => boolean;
}) {
  const [dragging, setDragging] = useState('');
  return (
    <ol className="ndi-antd-scope column-choices">
      {fields.map(({ id, label }, index) => (
        <li
          data-testid={'column-choice-' + shellPrefix(id, 'field')}
          key={id}
          className={dragging === id ? 'column-choice-dragging' : undefined}
          onDragOver={(event) => {
            if (move && dragging) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (dragging) move?.(dragging, id);
            setDragging('');
          }}
        >
          {move && (
            <span
              className="column-drag"
              data-testid="column-choice-drag"
              aria-hidden="true"
              draggable
              title="拖动排序"
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', id);
                setDragging(id);
              }}
              onDragEnd={() => setDragging('')}
            >
              <HolderOutlined />
            </span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Checkbox
              data-testid="column-choice-toggle"
              checked={isLocked?.(id) ? true : selected(id)}
              disabled={!toggle || Boolean(isLocked?.(id))}
              onChange={() => {
                if (!isLocked?.(id)) toggle?.(id);
              }}
            >
              {label}
            </Checkbox>
          </div>
          {move ? (
            <Space orientation="horizontal" size={2} className="column-choice-actions">
              <Button
                type="link"
                size="small"
                aria-label={label + '上移'}
                data-testid="column-choice-up"
                onClick={() => move(id, fields[index - 1].id)}
                disabled={index === 0}
                style={{ paddingInline: 4 }}
              >
                上移
              </Button>
              <Button
                type="link"
                size="small"
                aria-label={label + '下移'}
                data-testid="column-choice-down"
                onClick={() => move(id, fields[index + 1].id)}
                disabled={index === fields.length - 1}
                style={{ paddingInline: 4 }}
              >
                下移
              </Button>
            </Space>
          ) : !toggle ? (
            <Tag style={{ marginInlineEnd: 0 }}>管理员固定</Tag>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
