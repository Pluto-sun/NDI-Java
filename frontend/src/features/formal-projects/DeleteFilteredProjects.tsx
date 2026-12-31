import { Alert, Button, Input, Space, Tooltip } from 'antd';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import type { FilterFieldItem } from '../../shared/ui/FilterForm';
import { FormModalShell } from '../../shared/ui/OverlayShell';
import { formalApi } from './api';
import { deletionQuery, previewState, takeConfirmation } from './deletion';
import type { FormalProjectFilter, FormalDeletionPreview } from './types';

const prefix = 'formal-projects-delete-filtered';
const expiredMessage = '预检已失效或命中记录有变化，请重新预检';

export function DeleteFilteredProjects({
  filter,
  fields,
  disabled,
  onDeleted,
}: {
  filter: FormalProjectFilter;
  fields: FilterFieldItem[];
  disabled: boolean;
  onDeleted: (count: number) => void;
}) {
  const query = deletionQuery(filter);
  const [preview, setPreview] = useState<FormalDeletionPreview>();
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const used = useRef(false);
  // The parent keys this component by account and applied URL.
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  function reset(reason = '') {
    setPreview(undefined);
    setConfirmation('');
    setError(reason);
  }

  useEffect(() => {
    if (!preview?.expiresAt || busy) return;
    const timer = window.setTimeout(
      () => reset(expiredMessage),
      Math.max(0, Date.parse(preview.expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [preview, busy]);

  async function run() {
    if (disabled || !query || pending.current || !active.current) return;
    if (preview && previewState(preview, Date.now()) === 'expired') return reset(expiredMessage);
    const token = preview && takeConfirmation(preview, confirmation, used, Date.now());
    if (preview && !token) return;
    pending.current = true;
    setBusy(true);
    try {
      if (token) {
        const result = await formalApi.deleteFilteredFormalProjects(query, token, confirmation);
        if (!active.current) return;
        reset();
        onDeleted(result.deleted);
      } else {
        const result = await formalApi.previewFormalProjectDeletion(query);
        if (!active.current) return;
        used.current = false;
        reset();
        setPreview(result);
      }
    } catch (e) {
      if (!active.current) return;
      const detail = e instanceof Error ? e.message : '操作失败';
      reset(
        e instanceof ApiError && e.status === 409 && e.code === 'FORMAL_PREVIEW_EXPIRED'
          ? expiredMessage
          : detail + '，请重新预检',
      );
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }

  const state = preview && previewState(preview, Date.now());
  const retry = !!error || state === 'expired';
  return (
    <>
      <Tooltip title={!query ? '请至少应用一个有效筛选条件' : undefined}>
        <span>
          <Button
            danger
            data-testid="formal-projects-delete-filtered-action"
            disabled={!query || disabled || !!preview || !!error}
            loading={busy && !preview && !error}
            onClick={run}
          >
            删除筛选结果
          </Button>
        </span>
      </Tooltip>
      <FormModalShell
        values={confirmation}
        open={!!preview || !!error}
        title="删除筛选结果"
        testIdPrefix={prefix}
        data-testid="formal-projects-delete-filtered-modal"
        submitting={busy}
        okDanger={!retry}
        okText={retry ? '重新预检' : '确认删除'}
        okDisabled={disabled || (!retry && (state !== 'ready' || confirmation !== '确认删除'))}
        onOk={run}
        onCancel={() => reset()}
        footer={
          state === 'empty' ? (
            <Button data-testid={prefix + '-close'} onClick={() => reset()}>
              关闭
            </Button>
          ) : undefined
        }
      >
        {retry ? (
          <Alert type="error" showIcon title={error || expiredMessage} />
        ) : state === 'empty' ? (
          '当前筛选条件未命中可删除的正式项目'
        ) : (
          preview && (
            <Space orientation="vertical" style={{ width: '100%' }}>
              <strong>已应用的筛选条件跨页共命中 {preview.total} 条正式项目</strong>
              <div style={{ overflowWrap: 'anywhere' }}>
                {Object.entries(filter).map(([key, value]) => {
                  const field = fields.find((item) => item.name === key);
                  if (!field || !value?.length) return null;
                  const values = Array.isArray(value) ? value : [value];
                  return (
                    <div key={key}>
                      {field.label}：
                      {values
                        .map((v) => field.options?.find((option) => option.value === v)?.label ?? v)
                        .join('、')}
                    </div>
                  );
                })}
              </div>
              {state === 'blocked' ? (
                <Alert
                  type="error"
                  showIcon
                  title="整批不可删除"
                  description={`计收完成 ${preview.completed} 条，在途审批 ${preview.pending} 条。同一项目可能同时计入两类。`}
                />
              ) : (
                <>
                  <Alert
                    showIcon
                    type="warning"
                    title="将逻辑软删全部命中项目，保留原记录。预检有效期为 5 分钟。"
                  />
                  <Input
                    aria-label="输入确认删除"
                    data-testid={prefix + '-confirmation'}
                    placeholder="请输入“确认删除”"
                    value={confirmation}
                    disabled={busy}
                    onChange={(event) => setConfirmation(event.target.value)}
                  />
                </>
              )}
            </Space>
          )
        )}
      </FormModalShell>
    </>
  );
}
