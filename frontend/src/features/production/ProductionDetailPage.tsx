import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { useFeedback } from '../../shared/ui/feedbackService';
import { FieldGroup, DetailDrawerShell } from '../../shared/ui/OverlayShell';
import { Alert, Button, Col, Descriptions, Row, Space, Spin, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { usePermissions } from '../../shared/auth/PermissionContext';
import { useLedgerRouteClose } from '../../shared/ui/LedgerRouteModal';
import { plainAmount } from './amounts';
import { categories, productionApi, type Plan } from './api';
import { PlanForm } from './PlanForm';

export function ProductionDetailPage() {
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('production:edit');
  const { id = '' } = useParams();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const routeClose = useLedgerRouteClose();
  const [params, setParams] = useSearchParams();
  const [editSnapshot, setEditSnapshot] = useState<Plan | null>(null);
  const { success } = useFeedback();

  const editMode = params.get('mode') === 'edit';

  const setMode = useCallback(
    (edit: boolean) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (edit) next.set('mode', 'edit');
          else next.delete('mode');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  function endEdit() {
    setEditSnapshot(null);
    setMode(false);
  }

  const load = useCallback((signal: AbortSignal) => productionApi.detail(id, signal), [id]);
  const loadReference = useCallback(() => productionApi.reference(), []);
  const result = useLiveQuery(load, '排产详情加载失败');
  function discardEdit() {
    endEdit();
    void result.refresh();
  }

  // 放弃后仅展示重读成功的详情，避免使用旧版本重新进入编辑。
  const plan = !editMode && (result.busy || result.error) ? null : result.data;
  const editing = canEdit && editMode && plan?.writable ? (editSnapshot ?? plan) : null;
  const reference = useLiveQuery(loadReference, '排产组织目录加载失败', !!editing);

  useEffect(() => {
    if (!editMode) {
      setEditSnapshot(null);
    } else if (plan?.writable) {
      setEditSnapshot((current) => current ?? plan);
    } else if (plan) {
      setMode(false);
    }
  }, [editMode, plan, setMode]);

  const handleClose = () => {
    if (routeClose) routeClose();
    else void navigate('/scheduling', { replace: true });
  };

  const drawerTitle = plan ? (
    <Space orientation="horizontal" size={8} wrap>
      <Typography.Text strong ellipsis={{ tooltip: true }} style={{ maxWidth: 420, fontSize: 15 }}>
        {plan.projectName}
      </Typography.Text>
      <Typography.Text type="secondary" className="tabular-nums" style={{ fontSize: 12 }}>
        {plan.planMonth}
      </Typography.Text>
    </Space>
  ) : (
    '排产详情'
  );

  const drawerExtra =
    canEdit && plan?.writable && !editing ? (
      <Button
        size="small"
        type="primary"
        onClick={() => {
          setEditSnapshot(plan);
          setMode(true);
        }}
      >
        编辑
      </Button>
    ) : undefined;

  return (
    <DetailDrawerShell
      open
      size={860}
      title={drawerTitle}
      extra={drawerExtra}
      loading={!plan && result.busy}
      onClose={editing ? discardEdit : handleClose}
      footer={editing && reference.error ? <Button onClick={discardEdit}>取消</Button> : undefined}
      data-testid="production-detail-drawer"
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        {result.error && <Alert type="error" showIcon title={result.error} />}

        {plan &&
          (editing ? (
            reference.error ? (
              <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                <Alert type="error" showIcon title={reference.error} />
              </Space>
            ) : reference.data ? (
              <PlanForm
                reference={reference.data}
                initial={editing}
                onCancel={discardEdit}
                onSave={async (values) => {
                  await productionApi.update(editing, values);
                  ledgerSaved();
                  await result.refresh();
                  endEdit();
                  success('排产记录已更新');
                }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 32 }}>
                <Spin />
              </div>
            )
          ) : (
            <>
              <FieldGroup title="基本信息">
                <Descriptions
                  size="small"
                  column={2}
                  items={[
                    { key: 'reviewer', label: '接口人', children: plan.reviewerName || '—' },
                    {
                      key: 'planMonth',
                      label: '排产月份',
                      children: (
                        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                          {plan.planMonth || '—'}
                        </span>
                      ),
                    },
                    { key: 'province', label: '省份', children: plan.provinceName || '—' },
                    { key: 'city', label: '地市', children: plan.cityName || '—' },
                    {
                      key: 'project',
                      label: '项目名称',
                      children: plan.projectName || '—',
                      span: 2,
                    },
                    { key: 'customer', label: '客户名称', children: plan.customerName || '—' },
                    { key: 'status', label: '项目状态', children: plan.projectStatus || '—' },
                  ]}
                />
              </FieldGroup>

              <FieldGroup title="产品金额（万元）">
                <Row gutter={[12, 12]}>
                  {categories.map((product) => (
                    <Col key={product.code} span={12}>
                      <FieldGroup title={product.label}>
                        <Descriptions
                          size="small"
                          column={1}
                          items={[
                            ...product.fields.map((key) => ({
                              key,
                              label: key.endsWith('OrderAmount')
                                ? '政企运营平台预计下单金额'
                                : '数智业务管理系统预计计收金额',
                              children: (
                                <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                                  {plan[key] !== null ? plainAmount(plan[key]!) : '—'}
                                </span>
                              ),
                            })),
                            {
                              key: 'total',
                              label: '总排产金额',
                              children: (
                                <Typography.Text
                                  strong
                                  className="tabular-nums"
                                  style={{ whiteSpace: 'nowrap' }}
                                >
                                  {plan[product.amount] !== null
                                    ? plainAmount(plan[product.amount]!)
                                    : '—'}
                                </Typography.Text>
                              ),
                            },
                          ]}
                        />
                      </FieldGroup>
                    </Col>
                  ))}
                </Row>
              </FieldGroup>

              <FieldGroup title="补充说明">
                <Descriptions
                  size="small"
                  column={1}
                  items={[
                    {
                      key: 'intro',
                      label: '产品简介',
                      children: plan.productIntroduction || '—',
                    },
                    { key: 'remark', label: '备注', children: plan.remark || '—' },
                  ]}
                />
              </FieldGroup>
            </>
          ))}
      </Space>
    </DetailDrawerShell>
  );
}
