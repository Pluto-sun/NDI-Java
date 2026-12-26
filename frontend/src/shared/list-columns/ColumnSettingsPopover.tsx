import { SettingOutlined } from '@ant-design/icons';
import { Alert, Button, Popover, Space, Typography } from 'antd';
import { useState } from 'react';
import type { Field } from './api';
import { ColumnChoices, moveColumn } from './ColumnChoices';
import { defaultPreferences, orderedIds, type Preferences } from './preferences';

interface ColumnSettingsPopoverProps {
  disabled: boolean;
  ids: string[];
  fixed: string[];
  locked?: string[];
  defaultHidden?: string[];
  movable: string[];
  defaultOrder: string[];
  shown: boolean;
  preferences: Preferences;
  lookup: Map<string, Field>;
  onSave: (next: Preferences) => void;
}

export function ColumnSettingsPopover({
  disabled,
  ids,
  fixed,
  locked = [],
  defaultHidden = [],
  movable,
  defaultOrder,
  shown,
  preferences,
  lookup,
  onSave,
}: ColumnSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Preferences | null>(null);

  const openPopover = () => {
    const effectiveHidden = preferences.hiddenCustomized
      ? preferences.hidden
      : [...new Set([...preferences.hidden, ...defaultHidden])];
    setDraft({
      ...preferences,
      hidden: shown ? effectiveHidden : effectiveHidden.filter((id) => id !== movable[0]),
    });
    setOpen(true);
  };

  const closePopover = () => {
    setOpen(false);
    setDraft(null);
  };

  const lockedSet = new Set(locked);
  const draftOrder = draft
    ? orderedIds(ids, {
        ...draft,
        order: draft.order.length ? draft.order : defaultOrder,
      })
    : [];
  const draftMovable = draftOrder.filter((id) => !fixed.includes(id));
  const canApply =
    fixed.length > 0 ||
    locked.some((id) => ids.includes(id)) ||
    draftMovable.some((id) => !draft?.hidden.includes(id));
  const resolveFields = (keys: string[]) => keys.flatMap((key) => lookup.get(key) ?? []);

  const content = draft ? (
    <div
      className="ndi-antd-scope"
      data-testid="column-settings-popover"
      style={{ width: 340, maxWidth: '80vw', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        调整顺序仅在本次登录有效。恢复默认会按管理员默认顺序恢复默认显示列，并重置列宽。
      </Typography.Text>
      <div style={{ maxHeight: 340, overflowY: 'auto', paddingRight: 2 }}>
        {fixed.length > 0 && (
          <section aria-label="管理员固定列" style={{ marginBottom: 10 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12 }}>
              固定列
            </Typography.Text>
            <ColumnChoices fields={resolveFields(fixed)} selected={() => true} />
          </section>
        )}
        {draftMovable.length > 0 && (
          <section aria-label="个人可调整的列">
            <Typography.Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12 }}>
              个人列
            </Typography.Text>
            <ColumnChoices
              fields={resolveFields(draftMovable)}
              selected={(id) => !draft.hidden.includes(id)}
              isLocked={(id) => lockedSet.has(id)}
              toggle={(id) => {
                if (lockedSet.has(id)) return;
                setDraft({
                  ...draft,
                  hiddenCustomized: true,
                  hidden: draft.hidden.includes(id)
                    ? draft.hidden.filter((field) => field !== id)
                    : [...draft.hidden, id],
                });
              }}
              move={(from, to) => {
                const next = moveColumn(draftMovable, from, to);
                let index = 0;
                setDraft({
                  ...draft,
                  order: draftOrder.map((id) => (fixed.includes(id) ? id : next[index++])),
                });
              }}
            />
          </section>
        )}
      </div>
      {!canApply && <Alert type="error" showIcon title="至少显示一个业务列。" />}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 8,
          borderTop: '1px solid #EAECEF',
        }}
      >
        <Button
          type="link"
          data-testid="column-settings-reset"
          size="small"
          onClick={() =>
            setDraft({
              ...defaultPreferences,
              hidden: [...defaultHidden],
              hiddenCustomized: false,
            })
          }
        >
          恢复默认
        </Button>
        <Space orientation="horizontal" size={8}>
          <Button size="small" onClick={closePopover} data-testid="column-settings-cancel">
            取消
          </Button>
          <Button
            type="primary"
            data-testid="column-settings-apply"
            size="small"
            disabled={!canApply}
            onClick={() => {
              onSave(
                draft.hiddenCustomized === false
                  ? { ...defaultPreferences }
                  : { ...draft, hiddenCustomized: true },
              );
              closePopover();
            }}
          >
            应用
          </Button>
        </Space>
      </div>
    </div>
  ) : null;

  return (
    <Popover
      title="列设置"
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) openPopover();
        else closePopover();
      }}
      content={content}
    >
      <Button
        size="small"
        icon={<SettingOutlined aria-hidden="true" />}
        disabled={disabled}
        data-testid="column-settings-trigger"
      >
        列设置
      </Button>
    </Popover>
  );
}
