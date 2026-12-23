import { Alert, App, Button, Input, Space, Tooltip } from 'antd';
import { useState } from 'react';
import { AppModal } from '../../../shared/ui/AppModal';
import { revenueApi, stateLabels, type DeletionPreview, type Reference } from '../api';
import type { RevenueFilterValues } from './RevenueFilterBar';

const special: Record<string, string> = {
  ORGANIZATION: '具体组织',
  DS_TECH: '数科',
  UNASSIGNED: '未归属',
};

export function DeleteFilteredRevenue({
  query,
  values,
  reference,
  disabled,
  onDeleted,
}: {
  query: string;
  values: RevenueFilterValues;
  reference: Reference | null;
  disabled: boolean;
  onDeleted: (count: number) => void;
}) {
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const { message } = App.useApp();
  const { category, months, province, state, organization, search } = values;
  const effective =
    months.length ||
    province.length ||
    organization.trim() ||
    search.trim() ||
    (category.length > 0 && category.length < 3) ||
    (state.length > 0 && state.length < 4);
  const provinces = reference?.filterProvinces ?? reference?.provinces;
  const filters = [
    ['费用账期', months.join('、')],
    ['三化分类', category.join('、')],
    [
      '省份／具体组织',
      province
        .map((id) => special[id] ?? provinces?.find((p) => p.id === id)?.name ?? id)
        .join('、'),
    ],
    ['地市／组织', organization],
    ['办理状态', state.map((s) => stateLabels[s]).join('、')],
    ['关键词', search],
  ];
  async function submit() {
    if (busy || disabled || !effective) return;
    setBusy(true);
    try {
      const params = new URLSearchParams(query);
      if (preview) {
        const result = await revenueApi.deleteFiltered(params, preview.token, confirmation);
        setPreview(null);
        onDeleted(result.deleted);
      } else {
        setConfirmation('');
        setPreview(await revenueApi.previewDeletion(params));
      }
    } catch (error) {
      setPreview(null);
      void message.error(error instanceof Error ? error.message : '操作失败，请重新预检');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Tooltip title={!effective ? '请至少应用一个有效筛选条件' : undefined}>
        <span>
          <Button
            danger
            data-testid="revenue-delete-filtered"
            disabled={disabled || !effective}
            loading={busy && !preview}
            onClick={submit}
          >
            删除筛选结果
          </Button>
        </span>
      </Tooltip>
      <AppModal
        open={!!preview}
        title="删除筛选结果"
        data-testid="revenue-delete-preview"
        okDanger
        okText="确认删除"
        okDisabled={disabled || !preview?.total || confirmation !== '确认删除'}
        submitting={busy}
        onOk={submit}
        onCancel={() => {
          if (!busy) setPreview(null);
        }}
      >
        {preview && (
          <Space orientation="vertical" style={{ width: '100%', overflowWrap: 'anywhere' }}>
            <Alert
              type="error"
              showIcon
              title="将永久删除所有页面的命中记录、认定、历史、审批及通知，删除后不可恢复。"
            />
            <strong>已应用条件</strong>
            {filters
              .filter(([, v]) => v)
              .map(([label, v]) => (
                <div key={label}>
                  {label}：{v}
                </div>
              ))}
            <strong>
              共 {preview.total} 条（数字化 {preview.digital} 条，智能化 {preview.intelligent}{' '}
              条，网络化 {preview.network} 条，未分类{' '}
              {preview.total - preview.digital - preview.intelligent - preview.network} 条）
            </strong>
            {preview.total ? (
              <Input
                aria-label="输入确认删除"
                placeholder="请输入“确认删除”"
                value={confirmation}
                disabled={busy}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            ) : (
              '没有符合条件的记录'
            )}
          </Space>
        )}
      </AppModal>
    </>
  );
}
