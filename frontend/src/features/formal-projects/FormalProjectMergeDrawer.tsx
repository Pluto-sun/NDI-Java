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
  Card,
  Checkbox,
  Col,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { FormSection } from '../../shared/ui/FormSection';
import { DetailDrawerShell, StatusTag, useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import { refreshNotificationCounts } from '../../shared/events/notificationEvents';
import { decimal, signedTotal, signedAmount as amount } from './amounts';
import { RevenueTag } from './FormalRevenue';
import { mergeApi } from './mergeApi';
import { formalApi } from './api';
import type { MergeEntry, MergePreview } from '../../shared/types/formalMerge';
import type { FormalProjectItem } from './types';
export interface FormalProjectMergeDrawerProps {
  open: boolean;
  isBypass: boolean;
  initialTarget: FormalProjectItem | null;
  initialSource?: FormalProjectItem | null;
  onClose: () => void;
  onSubmitted?: () => void;
}

const PRODUCT_ROWS = [
  ['net5g', '5G工业专网'],
  ['gewu', '格物工业互联网平台'],
  ['bigData', '工业大数据平台'],
  ['wangwu', '万悟工业智能体平台'],
] as const;

export function FormalProjectMergeDrawer({
  open,
  isBypass,
  initialTarget,
  initialSource = null,
  onClose,
  onSubmitted,
}: FormalProjectMergeDrawerProps) {
  const { message } = App.useApp();
  const [target, setTarget] = useState<FormalProjectItem | null>(initialTarget);
  const [source, setSource] = useState<FormalProjectItem | null>(initialSource);
  const [keyword, setKeyword] = useState('');
  const [candidates, setCandidates] = useState<FormalProjectItem[]>([]);
  const [adoptSourceName, setAdoptSourceName] = useState(false);
  const [mergeReason, setMergeReason] = useState('');
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setKeyword('');
    setCandidates([]);
    setTarget(initialTarget);
    setSource(initialSource);
    setAdoptSourceName(false);
    setMergeReason('');
    setError('');
  }, [open, initialTarget, initialSource]);

  useEffect(() => {
    if (!open || !target || source) return;
    let active = true;
    setCandidates([]);
    const timer = window.setTimeout(() => {
      void formalApi
        .list({ keyword: keyword.trim() }, 0, 50)
        .then(({ items }) => {
          if (active) {
            setCandidates(
              items.filter((c) => c.id !== target.id && c.canEdit && !c.pendingApproval),
            );
            setError('');
          }
        })
        .catch((e: Error) => {
          if (active) setError(e.message);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, target, source, keyword]);
  useEffect(() => {
    setPreview(null);
    if (!open || !target || !source) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    void mergeApi
      .previewMerge({ targetId: target.id, sourceId: source.id, adoptSourceName })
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
  }, [open, target, source, adoptSourceName]);
  const merged = preview?.mergedPreview;
  const canSubmit = !!merged && !preview?.blockingErrors.length && !loading && !submitting;
  const dirty = Boolean(mergeReason.trim() || adoptSourceName);
  const guardedClose = useDirtyFormGuard(dirty, submitting, onClose, false);

  const handleSwap = () => {
    if (!target || !source) return;
    setTarget(source);
    setSource(target);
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
        sourceId: preview.source.id,
        adoptSourceName,
        mergeReason: mergeReason.trim(),
      });
      refreshNotificationCounts();
      message.success(
        res.status === 'APPLIED'
          ? `合并已生效（${res.mergeNo}），已建立旧编号别号路由并持久化快照`
          : `已提交第 6 组正式项目合并审批（${res.approvalId}），待审期间双方项目已锁定`,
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

  const baseCompareRows = useMemo(() => {
    if (!preview?.mergedPreview) return [];
    const { target: t, source: s, mergedPreview: m } = preview;
    return [
      {
        key: 'unifiedName',
        field: '统一项目名称',
        targetVal: `${t.unifiedName}${t.nameLocked ? '（已锁定）' : ''}`,
        sourceVal: `${s.unifiedName}${s.nameLocked ? '（已锁定）' : ''}`,
        mergedVal: `${m.unifiedName}${m.nameLocked ? '（已锁定）' : ''}`,
        diff: t.unifiedName !== s.unifiedName,
      },
      {
        key: 'refNo',
        field: '唯一编号与别号路由',
        targetVal: `${t.refType === 'CONTRACT' ? '合同编号' : '业务编号'} ${t.refNo}`,
        sourceVal: `${s.refType === 'CONTRACT' ? '合同编号' : '业务编号'} ${s.refNo}`,
        mergedVal: `主保留 ${t.refNo}；旧编号 ${s.refNo} 写入生效别号路由`,
        diff: true,
      },
      {
        key: 'provinceCity',
        field: '归属省分 / 地市',
        targetVal: [t.province, t.city].filter(Boolean).join(' / '),
        sourceVal: [s.province, s.city].filter(Boolean).join(' / '),
        mergedVal: [m.province, m.city].filter(Boolean).join(' / '),
        diff: t.province !== s.province || t.city !== s.city,
      },
      {
        key: 'auxNames',
        field: '辅名自动补全（通报/计收/合同/商机）',
        targetVal: [t.reportName, t.revenueName, t.contractName].filter(Boolean).join(' · ') || '—',
        sourceVal: [s.reportName, s.revenueName, s.contractName].filter(Boolean).join(' · ') || '—',
        mergedVal: [m.reportName, m.revenueName, m.contractName].filter(Boolean).join(' · ') || '—',
        diff: Boolean(!t.contractName && s.contractName),
      },
      {
        key: 'benchmark',
        field: '标杆项目属性（逻辑或）',
        targetVal: t.benchmark ? '是（标杆）' : '否',
        sourceVal: s.benchmark ? '是（标杆）' : '否',
        mergedVal: m.benchmark ? '是（标杆）' : '否',
        diff: t.benchmark !== s.benchmark,
      },
    ];
  }, [preview]);

  const revenueColumns: ColumnsType<MergeEntry> = [
    { title: '计收单号', dataIndex: 'entryId', width: 145 },
    { title: '账期', dataIndex: 'feeMonth', width: 90 },
    { title: '三化分类', dataIndex: 'category', width: 85 },
    {
      title: '合同 / 业务编号',
      render: (_, r) => r.businessNo || r.contractNo || '—',
      width: 150,
      ellipsis: true,
    },
    { title: '归属省分', dataIndex: 'province', width: 90 },
    {
      title: '认定金额（元）',
      dataIndex: 'recognizedAmountYuan',
      width: 130,
      align: 'right',
      render: (v: string) => <span className="tabular-nums">{decimal(v)}</span>,
    },
  ];

  return (
    <DetailDrawerShell
      testIdPrefix="formal-merge"
      data-testid="formal-project-merge-drawer"
      open={open}
      size={960}
      loading={loading}
      title="正式项目可视化合并对比"
      onClose={guardedClose}
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isBypass
              ? '权限态：GROUP_REVIEWER / SYSTEM_ADMIN 免审直通（单事务生效并落库不可变快照）'
              : '权限态：需提交第 6 组正式项目审批（待审期间主、被合并双方项目锁定防并发）'}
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
        {error && <Alert type="error" showIcon title={error} />}

        <Row gutter={12} align="middle">
          <Col span={10}>
            <Card
              size="small"
              variant="outlined"
              style={{ borderColor: '#D61F26', background: '#FFFBFB' }}
              styles={{ body: { padding: '10px 14px' } }}
            >
              <Space orientation="vertical" size={4} style={{ width: '100%' }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Tag color="red" style={{ marginInlineEnd: 0 }}>
                    主保留项目（Target）
                  </Tag>
                  {target && <RevenueTag status={target.revenueStatus} />}
                </Space>
                <Typography.Text strong ellipsis={{ tooltip: true }}>
                  {target?.unifiedName ?? '未选择'}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {target
                    ? `${target.refType === 'CONTRACT' ? '合同' : '业务'}编号：${target.refNo} · ${target.province}`
                    : '请选择主保留项目'}
                </Typography.Text>
              </Space>
            </Card>
          </Col>

          <Col span={4} style={{ textAlign: 'center' }}>
            <Button
              data-testid="formal-merge-swap-btn"
              icon={<SwapOutlined />}
              disabled={!target || !source || submitting}
              onClick={handleSwap}
            >
              一键互换
            </Button>
          </Col>

          <Col span={10}>
            <Card
              size="small"
              variant="outlined"
              style={{ borderColor: '#EAECEF', background: '#FAFAFA' }}
              styles={{ body: { padding: '10px 14px' } }}
            >
              <Space orientation="vertical" size={4} style={{ width: '100%' }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Tag color="default" style={{ marginInlineEnd: 0 }}>
                    被合并项目（Source · 合并后软删）
                  </Tag>
                  {source && <RevenueTag status={source.revenueStatus} />}
                </Space>
                {source ? (
                  <>
                    <Typography.Text strong ellipsis={{ tooltip: true }}>
                      {source.unifiedName}
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {`${source.refType === 'CONTRACT' ? '合同' : '业务'}编号：${source.refNo} · ${source.province}`}
                    </Typography.Text>
                  </>
                ) : (
                  <Select
                    showSearch={{ filterOption: false, onSearch: setKeyword }}
                    allowClear
                    style={{ width: '100%' }}
                    placeholder="检索并选择要合并的另一正式项目（名称 / 编号）"
                    data-testid="formal-merge-source-select"
                    options={candidates.map((c) => ({
                      value: c.id,
                      label: `${c.unifiedName}（${c.refNo}）`,
                    }))}
                    onChange={(val) => {
                      const picked = candidates.find((c) => c.id === val) ?? null;
                      setSource(picked);
                    }}
                  />
                )}
              </Space>
            </Card>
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
              title={`生效别号自动路由预览：(${merged.aliasRoute.refType === 'CONTRACT' ? '合同编号' : '业务编号'} ${merged.aliasRoute.refNo}) → 主项目「${merged.unifiedName}」`}
              description="合并生效后，后续导入/新增/修改命中该旧编号的有效计收将自动归并至主保留项目并实时重算，绝不重复自动建项；撤销合并后该别号路由自动失效。"
            />

            <FormSection
              title="一、基础字段、名称锁定与归属对比"
              extra={
                preview.canAdoptSourceName ? (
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
                    守住 province_id NOT NULL 与名称锁定规则
                  </Tag>
                )
              }
            >
              <Table
                size="small"
                rowKey="key"
                pagination={false}
                dataSource={baseCompareRows}
                columns={[
                  { title: '对比项', dataIndex: 'field', width: 170 },
                  { title: '主保留项目（Target）', dataIndex: 'targetVal', width: 220 },
                  { title: '被合并项目（Source）', dataIndex: 'sourceVal', width: 220 },
                  {
                    title: '合并后保留结果预览',
                    dataIndex: 'mergedVal',
                    render: (v: string, r: { diff: boolean }) => (
                      <Typography.Text strong={r.diff} type={r.diff ? 'danger' : undefined}>
                        {v}
                      </Typography.Text>
                    ),
                  },
                ]}
              />
            </FormSection>

            <FormSection
              title="二、签约额、四类产品与预计计收重算预览（万元）"
              extra={
                <Space size={6}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    五态变化：
                  </Typography.Text>
                  <RevenueTag status={preview.target.revenueStatus} />
                  <span>→</span>
                  <RevenueTag status={merged.revenueStatus} />
                  {merged.attributionConflict && (
                    <StatusTag tone="warning">预计存在跨省归属冲突</StatusTag>
                  )}
                </Space>
              }
              description={
                merged.contractAmountRule === 'INHERIT_SOURCE'
                  ? '主项目为自动建项（无签约额），合并后自动继承被合并方合同签约额与四类产品金额。'
                  : preview.target.contractAmount != null && preview.source.contractAmount != null
                    ? '防双算规则：双方均有签约额时仅保留主项目签约额与四类产品金额（不自动相加），计收按无损 DECIMAL(35,19) 合并重算。'
                    : '防双算规则：保留主项目合同签约额与四类产品金额，合并汇总双方有效已生效计收。'
              }
            >
              <Table
                size="small"
                rowKey="key"
                pagination={false}
                dataSource={[
                  {
                    key: 'contractTotal',
                    label: '合同签约总金额',
                    targetSigned: amount(preview.target.contractAmount),
                    sourceSigned: amount(preview.source.contractAmount),
                    mergedSigned: amount(merged.contractAmount),
                    mergedRevenue: decimal(merged.revenueTotal),
                    exactRevenue: merged.revenueTotal,
                  },
                  {
                    key: 'fourProducts',
                    label: '四类产品签约合计',
                    targetSigned: signedTotal(preview.target.products),
                    sourceSigned: signedTotal(preview.source.products),
                    mergedSigned: signedTotal(merged.products),
                    mergedRevenue: decimal(merged.revenueTotal),
                    exactRevenue: merged.revenueTotal,
                  },
                  ...PRODUCT_ROWS.map(([key, name]) => ({
                    key,
                    label: name,
                    targetSigned: preview.target.products
                      ? decimal(preview.target.products[key])
                      : '—',
                    sourceSigned: preview.source.products
                      ? decimal(preview.source.products[key])
                      : '—',
                    mergedSigned: merged.products ? decimal(merged.products[key]) : '—',
                    mergedRevenue: decimal(merged.revenueProducts[key]),
                    exactRevenue: merged.revenueProducts[key],
                  })),
                ]}
                columns={[
                  { title: '金额口径', dataIndex: 'label', width: 170 },
                  {
                    title: '主项目签约(万)',
                    dataIndex: 'targetSigned',
                    align: 'right',
                    className: 'tabular-nums',
                  },
                  {
                    title: '源项目签约(万)',
                    dataIndex: 'sourceSigned',
                    align: 'right',
                    className: 'tabular-nums',
                  },
                  {
                    title: '合并后签约(万)',
                    dataIndex: 'mergedSigned',
                    align: 'right',
                    className: 'tabular-nums',
                    render: (v: string) => <strong>{v}</strong>,
                  },
                  {
                    title: '合并后预计累计计收(万)',
                    dataIndex: 'mergedRevenue',
                    align: 'right',
                    className: 'tabular-nums',
                    render: (v: string, r) => (
                      <Tooltip title={`DECIMAL(35,19) 无损精确值：${r.exactRevenue} 万元`}>
                        <Typography.Text strong style={{ color: '#D61F26', cursor: 'help' }}>
                          {v}
                        </Typography.Text>
                      </Tooltip>
                    ),
                  },
                ]}
              />
            </FormSection>

            <FormSection
              title={`三、将迁移的关联商机（${preview.migratedOpportunities.length}）与纳入重算的计收明细（${preview.recalculatedRevenues.length}）`}
            >
              <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                <Table
                  size="small"
                  rowKey="opportunityId"
                  pagination={false}
                  dataSource={preview.migratedOpportunities}
                  columns={[
                    { title: '商机编号', dataIndex: 'opportunityId', width: 140 },
                    { title: '商机名称（将迁移至主保留项目）', dataIndex: 'name', ellipsis: true },
                    {
                      title: '原项目编号',
                      dataIndex: 'projectId',
                      render: (id: string) =>
                        id === preview.source.id ? preview.source.refNo : preview.target.refNo,
                    },
                  ]}
                />
                <Table
                  size="small"
                  rowKey="entryId"
                  pagination={{ pageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
                  columns={revenueColumns}
                  dataSource={preview.recalculatedRevenues}
                  scroll={{ x: 'max-content' }}
                />
              </Space>
            </FormSection>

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
                    第 6 组审批（锁定双方）
                  </Tag>
                )
              }
            >
              <Input.TextArea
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
