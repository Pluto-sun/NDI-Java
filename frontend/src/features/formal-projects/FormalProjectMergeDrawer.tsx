import {
  CheckCircleOutlined,
  LockOutlined,
  NodeIndexOutlined,
  SwapOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Col,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { MergeLinks } from './MergeLinks';
import { useEffect, useState } from 'react';
import { FormSection } from '../../shared/ui/FormSection';
import { DetailDrawerShell, useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';

import { mergeApi } from './mergeApi';
import { formalApi } from './api';
import type { MergePreview } from '../../shared/types/formalMerge';
import { MergeAmounts } from './MergeAmounts';
import { SourceList } from './SourceList';
import { stripNumber } from '../../shared/contractNumber';
import type { FormalProjectItem } from './types';
export interface FormalProjectMergeDrawerProps {
  open: boolean;
  isBypass: boolean;
  initialTarget: Choice | null;
  initialSources?: Choice[];
  onClose: () => void;
  onSubmitted?: () => void;
}

type Choice = Pick<FormalProjectItem, 'id' | 'refNo' | 'unifiedName'>;
const empty: Choice[] = [];
export function FormalProjectMergeDrawer({
  open,
  isBypass,
  initialTarget,
  initialSources = empty,
  onClose,
  onSubmitted,
}: FormalProjectMergeDrawerProps) {
  const { message } = App.useApp();
  const [target, setTarget] = useState<Choice | null>(initialTarget);
  const [sources, setSources] = useState(initialSources);
  const [keyword, setKeyword] = useState('');
  const [candidates, setCandidates] = useState<FormalProjectItem[]>([]);
  const [adoptSourceName, setAdoptSourceName] = useState(false);
  const [mergeReason, setMergeReason] = useState('');
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    if (!open) return;
    setKeyword('');
    setCandidates([]);
    setTarget(initialTarget);
    setSources(initialSources);
    setAdoptSourceName(false);
    setMergeReason('');
    setError('');
  }, [open, initialTarget, initialSources]);

  useEffect(() => {
    if (!open || !target || sources.length >= 20) return;
    let active = true;
    setCandidates([]);
    setSearchError('');
    const timer = window.setTimeout(() => {
      void formalApi
        .list({ keyword: stripNumber(keyword) }, 0, 50)
        .then(({ items }) => {
          if (active) {
            setCandidates(
              items.filter((c) => c.id !== target.id && c.canEdit && !c.pendingApproval),
            );
          }
        })
        .catch((e: Error) => {
          if (active) setSearchError(e.message);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, target, sources, keyword]);
  useEffect(() => {
    setPreview(null);
    if (!open || !target || !sources.length) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    void mergeApi
      .previewMerge({ targetId: target.id, sourceIds: sources.map((s) => s.id), adoptSourceName })
      .then((result) => {
        if (active) setPreview(result);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, target, sources, adoptSourceName]);
  const merged = preview?.mergedPreview;
  const canSubmit = !!merged && !preview?.blockingErrors.length && !loading && !submitting;
  const dirty = Boolean(
    mergeReason.trim() ||
    adoptSourceName ||
    target?.id !== initialTarget?.id ||
    sources.map((s) => s.id).join() !== initialSources.map((s) => s.id).join(),
  );
  const guardedClose = useDirtyFormGuard(dirty, submitting, onClose, false);

  const handleSwap = (next = sources[0]) => {
    if (!target || !sources.length) return;
    setTarget(next);
    setSources(sources.map((s) => (s.id === next.id ? target : s)));
    setAdoptSourceName(false);
  };

  const handleSubmit = async () => {
    if (!preview || !canSubmit) return;
    if (!mergeReason.trim()) {
      setError('请填写合并原因（必填，≤500 字）');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await mergeApi.submitMerge({
        targetId: preview.target.id,
        sourceIds: preview.sources.map((s) => s.id),
        adoptSourceName,
        mergeReason: mergeReason.trim(),
      });
      refreshNotificationCounts();
      message.success(
        res.status === 'APPLIED'
          ? `合并已生效（${res.mergeNo}），已建立旧编号别名路由并持久化快照`
          : `已提交第 6 组正式项目合并审批（${res.approvalId}），待审期间全部项目已锁定`,
      );
      setMergeReason('');
      setAdoptSourceName(false);
      onSubmitted?.();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DetailDrawerShell
      maskClosable={!dirty && !submitting}
      testIdPrefix="formal-merge"
      data-testid="formal-project-merge-drawer"
      open={open}
      size={960}
      title="正式项目可视化合并对比"
      onClose={guardedClose}
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isBypass ? '免审合并后将保存整批快照' : '待审期间，主项目与全部源项目将锁定'}
          </Typography.Text>
          <Space>
            <Button onClick={guardedClose} disabled={submitting}>
              取消
            </Button>
            <Button
              type="primary"
              data-testid="formal-merge-submit-btn"
              loading={submitting}
              disabled={!preview || !canSubmit || !mergeReason.trim()}
              onClick={() => void handleSubmit()}
            >
              {isBypass ? '确认合并（免审直通）' : '提交第 6 组审批'}
            </Button>
          </Space>
        </Space>
      }
    >
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        {(error || searchError) && <Alert type="error" showIcon title={error || searchError} />}

        <Row gutter={12} align="middle">
          <Col span={10}>
            <FormSection title="主保留项目">
              <Select
                data-testid="formal-merge-target-select"
                aria-label="主保留项目"
                style={{ width: '100%' }}
                disabled={submitting || !sources.length}
                value={target?.id}
                options={(target ? [target, ...sources] : []).map((s) => ({
                  value: s.id,
                  label: s.unifiedName + '（' + s.refNo + '）',
                }))}
                onChange={(id) => {
                  const next = sources.find((s) => s.id === id);
                  if (next) handleSwap(next);
                }}
              />
            </FormSection>
          </Col>
          <Col span={2}>
            <Button
              icon={<SwapOutlined />}
              aria-label="与首个源项目交换"
              data-testid="formal-merge-swap-btn"
              disabled={!sources.length || submitting}
              onClick={() => handleSwap()}
            />
          </Col>
          <Col span={12}>
            <FormSection title={`源项目（${sources.length}/20，合并后移出列表）`}>
              <Select
                mode="multiple"
                maxCount={20}
                maxTagCount={3}
                loading={loading}
                style={{ width: '100%' }}
                disabled={submitting}
                placeholder="搜索项目名称或合同编号"
                data-testid="formal-merge-source-select"
                aria-label="源项目"
                showSearch={{ filterOption: false, onSearch: setKeyword }}
                value={sources.map((s) => s.id)}
                options={[
                  ...sources,
                  ...candidates.filter(
                    (c) => !sources.some((s) => s.id === c.id) && c.id !== target?.id,
                  ),
                ].map((s) => ({ value: s.id, label: s.unifiedName + '（' + s.refNo + '）' }))}
                onChange={(ids: string[]) => {
                  const choices = new Map([...sources, ...candidates].map((s) => [s.id, s]));
                  setSources(ids.flatMap((id) => choices.get(id) ?? []));
                  setKeyword('');
                  setAdoptSourceName(false);
                }}
              />
            </FormSection>
          </Col>
        </Row>
        {preview?.blockingErrors.map((msg) => (
          <Alert key={msg} type="error" showIcon title={msg} />
        ))}
        {preview?.warnings.map((msg) => (
          <Alert key={msg} type="warning" showIcon icon={<WarningOutlined />} title={msg} />
        ))}

        {preview && merged && (
          <>
            <Alert
              type="info"
              showIcon
              icon={<NodeIndexOutlined />}
              title={`生效别名自动路由预览：${preview.sources.length} 个源项目及其别名 → ${merged.unifiedName}（${merged.refNo}）`}
              description="旧编号后续计收归入主项目，整批撤销时恢复原有别名归属。"
            />
            <FormSection
              title="一、主项目、源项目与合并结果"
              extra={
                preview.sources.length === 1 && preview.canAdoptSourceName ? (
                  <Checkbox
                    disabled={submitting}
                    checked={adoptSourceName}
                    onChange={(e) => setAdoptSourceName(e.target.checked)}
                    data-testid="formal-merge-adopt-source-name"
                  >
                    主项目为自动建项占位名，改用被合并方正式名称
                  </Checkbox>
                ) : (
                  <Tag icon={<LockOutlined />} color="gold" style={{ marginInlineEnd: 0 }}>
                    保留主项目名称
                  </Tag>
                )
              }
            >
              <SourceList snapshot sources={[preview.target, ...preview.sources, merged]} />
            </FormSection>
            <MergeAmounts preview={preview} />
            <MergeLinks preview={preview} />{' '}
            <FormSection
              title="四、合并原因与审批模式确认"
              extra={
                isBypass ? (
                  <Tag
                    color="success"
                    icon={<CheckCircleOutlined />}
                    style={{ marginInlineEnd: 0 }}
                  >
                    免审直通
                  </Tag>
                ) : (
                  <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                    第 6 组审批（锁定全部）
                  </Tag>
                )
              }
            >
              <Input.TextArea
                disabled={submitting}
                rows={3}
                maxLength={500}
                showCount
                value={mergeReason}
                onChange={(e) => setMergeReason(e.target.value)}
                data-testid="formal-merge-reason-input"
                placeholder="请说明合并原因（如：同一项目先计收自动建项与后续正式合同号重复，合并统一计收口径），必填，≤500 字"
              />
            </FormSection>
          </>
        )}
      </Space>
    </DetailDrawerShell>
  );
}
