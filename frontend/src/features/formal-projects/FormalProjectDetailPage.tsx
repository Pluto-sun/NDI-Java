import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { LockOutlined, MergeCellsOutlined } from '@ant-design/icons';
import { Alert, App, Button, Descriptions, Input, Space, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ConflictTag, FormalRevenue } from './FormalRevenue';
import { FormalProjectMergeDrawer } from './FormalProjectMergeDrawer';
import { FormSection } from '../../shared/ui/FormSection';
import { DetailDrawerShell, StatusTag, useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import type { FormalProjectDetail } from './types';
import { formalApi } from './api';

export function FormalProjectDetailPage({ isBypass = false }: { isBypass?: boolean }) {
  const { hasPermission } = usePermissions();
  const canSubmit = isBypass || hasPermission('approvals:view');
  const canEditProject = hasPermission('projects:edit') && canSubmit;
  const canMerge = hasPermission('projects.merges:edit') && canSubmit;
  const { id } = useParams();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();

  const [item, setItem] = useState<FormalProjectDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [locking, setLocking] = useState(false);
  const nameChanged = editingName && draftName !== (item?.unifiedName ?? '');
  const cancelName = useDirtyFormGuard(
    nameChanged,
    locking,
    () => {
      setEditingName(false);
      setDraftName(item?.unifiedName ?? '');
    },
    false,
  );
  const [mergeOpen, setMergeOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setItem(null);
    setError('');
    formalApi
      .detail(id ?? '')
      .then((res) => {
        if (!active) return;
        setItem(res);
        setDraftName(res?.unifiedName ?? '');
        setLoading(false);
      })
      .catch((e: Error) => {
        if (active) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [id, message]);

  const handleClose = () => navigate({ pathname: '/projects', search: location.search });

  const handleLockName = async () => {
    if (locking || !item || !draftName.trim()) return;
    setLocking(true);
    try {
      const result = await formalApi.lockUnifiedName(item.id, item.version, draftName.trim());
      ledgerSaved();
      setEditingName(false);
      message.success(
        result.status === 'PENDING' ? '已提交名称锁定审批' : '已人工确认并锁定统一项目名称',
      );
      const current = await formalApi.detail(item.id);
      setItem(current);
      setDraftName(current.unifiedName);
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setLocking(false);
    }
  };

  const descStyle = { tableLayout: 'fixed' as const, width: '100%' };
  const descStyles = { label: { width: 112 }, content: { wordBreak: 'break-word' as const } };

  return (
    <DetailDrawerShell
      dirty={nameChanged}
      submitting={locking}
      testIdPrefix="formal-project"
      data-testid="formal-project-detail-drawer"
      open
      size={720}
      loading={loading}
      title={item ? `正式项目详情 · ${item.unifiedName}` : '正式项目详情'}
      onClose={handleClose}
      extra={
        item && canMerge ? (
          <Button
            size="small"
            icon={<MergeCellsOutlined />}
            disabled={!item.canEdit || item.pendingApproval}
            data-testid="formal-project-detail-merge-btn"
            onClick={() => setMergeOpen(true)}
          >
            发起项目合并
          </Button>
        ) : null
      }
    >
      {error && <Alert type="error" showIcon title={error} />}
      {item && (
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          {item.bizNoFallback && (
            <Alert showIcon type="warning" title="业务编号兜底，待补录真实合同编号" />
          )}
          {canEditProject && item.canEditNumber && !item.pendingApproval && (
            <Button
              data-testid="formal-number-edit-btn"
              onClick={() => {
                const params = new URLSearchParams(location.search);
                params.set('edit', item.id);
                navigate('/projects/new?' + params);
              }}
            >
              {item.bizNoFallback ? '补录真实合同编号' : '更正合同编号'}
            </Button>
          )}
          {item.pendingApproval && (
            <Alert
              type="warning"
              showIcon
              title="当前正式项目存在 1 笔第 6 组待审申请，审批完成前禁止重复提交编辑或删除。"
            />
          )}

          <FormSection
            title="多来源名称与统一名称锁定"
            extra={
              editingName ? (
                <Space size={6}>
                  <Button
                    size="small"
                    data-testid="formal-name-cancel"
                    disabled={locking}
                    onClick={cancelName}
                  >
                    取消
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    data-testid="formal-name-save"
                    loading={locking}
                    onClick={() => void handleLockName()}
                  >
                    保存并锁定
                  </Button>
                </Space>
              ) : (
                <Button
                  disabled={!item.canEdit}
                  size="small"
                  icon={<LockOutlined />}
                  data-testid="formal-name-edit"
                  onClick={() => setEditingName(true)}
                >
                  {item.nameLocked ? '修改已锁定名称' : '人工确认并锁定'}
                </Button>
              )
            }
            description="自动取值优先级：通报项目名称 > 计收项目名称 > 合同名称 > 商机项目名称；人工确认后锁定，后续计收不覆盖。"
          >
            {editingName && (
              <Input
                data-testid="formal-name-input"
                disabled={locking}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                style={{ marginBottom: 10 }}
                placeholder="输入新的统一项目名称"
              />
            )}
            <Descriptions bordered size="small" column={2} style={descStyle} styles={descStyles}>
              <Descriptions.Item label="统一项目名称">
                <Space size={6}>
                  <strong>{item.unifiedName}</strong>
                  {item.nameLocked && (
                    <Tag color="gold" icon={<LockOutlined />}>
                      已锁定
                    </Tag>
                  )}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="关联原商机">
                {item.opportunityId ? (
                  <Button
                    type="link"
                    size="small"
                    style={{ paddingInline: 0 }}
                    onClick={() => navigate(`/opportunities/${item.opportunityId}`)}
                  >
                    {item.opportunityName} ({item.opportunityId})
                  </Button>
                ) : item.autoCreated ? (
                  <StatusTag tone="processing">计收自动建项</StatusTag>
                ) : (
                  <Typography.Text type="secondary">直接建项（无关联商机）</Typography.Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="通报项目名称">{item.reportName || '—'}</Descriptions.Item>
              <Descriptions.Item label="计收项目名称">{item.revenueName || '—'}</Descriptions.Item>
              <Descriptions.Item label="合同名称">{item.contractName || '—'}</Descriptions.Item>
              <Descriptions.Item label="商机项目名称">
                {item.opportunityName || '—'}
              </Descriptions.Item>
            </Descriptions>
          </FormSection>

          <FormSection title="唯一编号与双归属信息">
            <Descriptions bordered size="small" column={2} style={descStyle} styles={descStyles}>
              <Descriptions.Item label="合同编号">{item.refNo}</Descriptions.Item>
              <Descriptions.Item label="签约项目来源组织">{item.sourceOrg}</Descriptions.Item>
              <Descriptions.Item label="签约项目来源省分">{item.sourceProvince}</Descriptions.Item>
              <Descriptions.Item label="签约计收归属省分">
                <Space wrap>
                  {[item.province, item.city].filter(Boolean).join(' / ')}
                  <ConflictTag conflict={item.attributionConflict} />
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="客户名称">{item.customerName}</Descriptions.Item>
              <Descriptions.Item label="客户所属行业">{item.industry}</Descriptions.Item>
              <Descriptions.Item label="是否标杆项目">
                <Space size={6}>
                  {item.benchmark ? (
                    <Tag color="red" style={{ borderRadius: 10 }}>
                      标杆
                    </Tag>
                  ) : (
                    <Tag style={{ borderRadius: 10 }}>否</Tag>
                  )}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    只读，请前往「标杆项目分配」页维护
                  </Typography.Text>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="签约主体">{item.signEntity || '—'}</Descriptions.Item>
              <Descriptions.Item label="应用场景">{item.scenario || '—'}</Descriptions.Item>
              <Descriptions.Item label="签约日期">{item.signDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="项目负责人">{item.owner || '—'}</Descriptions.Item>
            </Descriptions>
          </FormSection>

          <FormalRevenue item={item} />
        </Space>
      )}
      <FormalProjectMergeDrawer
        open={mergeOpen}
        isBypass={isBypass}
        initialTarget={item}
        onSubmitted={() => {
          ledgerSaved();
          handleClose();
        }}
        onClose={() => setMergeOpen(false)}
      />
    </DetailDrawerShell>
  );
}
