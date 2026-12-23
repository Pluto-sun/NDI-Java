import { CopyOutlined, UploadOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Row,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { DetailDrawer } from '../../shared/ui/DetailDrawer';
import { EmptyState, FieldGroup, StatusTag } from '../../shared/ui/OverlayShell';
import { amount } from '../../shared/ui/format';
import { formalProjectsMockApi } from '../formal-projects/formalProjectsMockApi';
import { ConvertToFormalProjectModal } from './ConvertToFormalProjectModal';
import {
  opportunitiesMockApi,
  type OpportunityApprovalItem,
  type OpportunityAuditItem,
  type OpportunityDocumentItem,
  type OpportunityInactivityAuditItem,
  type OpportunityItem,
  type OpportunityStage,
} from './opportunitiesMockApi';

const STAGE_TONE: Record<OpportunityStage, 'processing' | 'warning' | 'success' | 'default'> = {
  方案交流: 'processing',
  招投标: 'warning',
  已转签约: 'success',
  '已签约（旧）': 'warning',
  已终止: 'default',
};

export function OpportunityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();

  const [item, setItem] = useState<OpportunityItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [convertOpen, setConvertOpen] = useState(false);
  const [progressContent, setProgressContent] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    opportunitiesMockApi.detail(id ?? '').then((res) => {
      if (!active) return;
      setItem(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const handleClose = () => navigate({ pathname: '/opportunities', search: location.search });
  const linkedProjects = item
    ? formalProjectsMockApi.getAllSync().filter((p) => item.linkedProjectIds.includes(p.id))
    : [];

  const handleAppendProgress = async () => {
    if (!item || !progressContent.trim() || !nextAction.trim()) {
      message.warning('请填写进展内容与下一步动作');
      return;
    }
    setSavingProgress(true);
    try {
      const updated = await opportunitiesMockApi.appendProgress(item.id, {
        content: progressContent.trim(),
        nextAction: nextAction.trim(),
      });
      if (updated) {
        setItem(updated);
        setProgressContent('');
        setNextAction('');
        message.success('已追加商机进展');
      }
    } finally {
      setSavingProgress(false);
    }
  };

  const drawerTitle = item ? (
    <Space orientation="horizontal" size={8} wrap>
      <Typography.Text
        role="heading"
        aria-level={2}
        strong
        ellipsis={{ tooltip: true }}
        style={{ maxWidth: 420, fontSize: 15 }}
      >
        {item.name}
      </Typography.Text>
      <StatusTag tone={STAGE_TONE[item.stage]}>{item.stage}</StatusTag>
      <Typography.Text
        type="secondary"
        copyable={{ text: item.code, icon: <CopyOutlined /> }}
        style={{ fontSize: 12 }}
      >
        {item.code}
      </Typography.Text>
    </Space>
  ) : (
    '商机详情'
  );

  return (
    <>
      <DetailDrawer
        open
        size={920}
        loading={loading}
        title={drawerTitle}
        onClose={handleClose}
        extra={
          item ? (
            <Space size={8}>
              <Button
                size="small"
                onClick={() =>
                  navigate({
                    pathname: '/opportunities/new',
                    search: `${location.search}${location.search ? '&' : '?'}edit=${item.id}`,
                  })
                }
              >
                编辑商机信息
              </Button>
              <Button
                size="small"
                type="primary"
                disabled={item.stage === '已终止'}
                onClick={() => setConvertOpen(true)}
              >
                转正式项目
              </Button>
            </Space>
          ) : undefined
        }
        footer={
          <Space>
            <Button onClick={handleClose}>关闭</Button>
            {item && (
              <Button
                type="primary"
                disabled={item.stage === '已终止'}
                onClick={() => setConvertOpen(true)}
              >
                发起转正式项目
              </Button>
            )}
          </Space>
        }
      >
        {item && (
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'overview',
                label: '概览与进展',
                children: (
                  <Space orientation="vertical" size={14} style={{ width: '100%' }}>
                    <Card
                      size="small"
                      variant="outlined"
                      title="商机负责人与支撑专家"
                      style={{ borderColor: '#EAECEF' }}
                    >
                      <Space size={[16, 8]} wrap>
                        {item.owners.map((p) => (
                          <span key={p.name}>
                            <strong>{p.name}</strong>{' '}
                            <Tag style={{ marginInlineEnd: 4 }}>{p.role}</Tag>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {p.org}
                              {p.phone ? ` · ${p.phone}` : ''}
                            </Typography.Text>
                          </span>
                        ))}
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          支撑专家：{item.supportExpert || '—'}
                        </Typography.Text>
                      </Space>
                    </Card>

                    <FieldGroup
                      title="商机主档"
                      extra={
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          版本 {item.versionNo} · 更新于 {item.updatedAt}
                        </Typography.Text>
                      }
                    >
                      <Descriptions
                        size="small"
                        column={3}
                        colon={false}
                        styles={{ label: { minWidth: 88 }, content: { overflowWrap: 'anywhere' } }}
                        items={[
                          { key: 'customer', label: '客户名称', children: item.customerName },
                          { key: 'date', label: '商机日期', children: item.opportunityDate },
                          { key: 'industry', label: '所属行业', children: item.industry },
                          {
                            key: 'industryProduct',
                            label: '行业版产品',
                            children: (
                              <Space size={4}>
                                <Tag style={{ marginInlineEnd: 0 }}>
                                  {item.industryProduct || '未填写'}
                                </Tag>
                                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                                  转项不继承
                                </Typography.Text>
                              </Space>
                            ),
                          },
                          {
                            key: 'benchmark',
                            label: '标杆项目',
                            children: (
                              <Space size={4}>
                                {item.benchmark ? (
                                  <Tag color="red" style={{ marginInlineEnd: 0, borderRadius: 10 }}>
                                    标杆
                                  </Tag>
                                ) : (
                                  <Tag style={{ marginInlineEnd: 0, borderRadius: 10 }}>否</Tag>
                                )}
                                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                                  只读
                                </Typography.Text>
                              </Space>
                            ),
                          },
                          {
                            key: 'location',
                            label: '归属省分/地市',
                            children: [item.province, item.city].filter(Boolean).join(' / '),
                          },
                          {
                            key: 'collab',
                            label: '协作省份',
                            children: item.collaborationProvince || '—',
                          },
                          {
                            key: 'total',
                            label: '预计总金额',
                            children: (
                              <strong className="tabular-nums">
                                {amount(item.estAmount)} 万元
                              </strong>
                            ),
                          },
                          {
                            key: 'month',
                            label: '所属月份',
                            children: <span className="tabular-nums">{item.attributionMonth}</span>,
                          },
                          {
                            key: 'plannedBid',
                            label: '拟招标月份',
                            children: (
                              <span className="tabular-nums">{item.plannedBidMonth || '—'}</span>
                            ),
                          },
                          {
                            key: 'signing',
                            label: '签约主体',
                            children: item.signingSubject === 'DS_SIGN' ? '数科签约' : '省分签约',
                          },
                          {
                            key: 'supervision',
                            label: '督办状态',
                            children: item.stopSupervision ? '已停止不活跃督办' : '正常跟进督办',
                          },
                          {
                            key: 'scenarios',
                            label: '应用场景',
                            span: 3,
                            children: item.scenarios.join('、') || '—',
                          },
                          {
                            key: 'customerNeed',
                            label: '客户需求',
                            span: 3,
                            children: item.customerNeed || '—',
                          },
                          {
                            key: 'remark',
                            label: '备注',
                            span: 3,
                            children: item.remark || '—',
                          },
                        ]}
                      />

                      <section aria-label="三化分类金额" style={{ marginTop: 14 }}>
                        <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
                          三化分类预计金额{' '}
                          <Typography.Text
                            type="secondary"
                            style={{ fontWeight: 400, fontSize: 12 }}
                          >
                            万元
                          </Typography.Text>
                        </Typography.Text>
                        <Row gutter={[10, 10]}>
                          {[
                            { label: '5G工业专网', value: item.estProducts.net5g },
                            { label: '格物工业互联网平台', value: item.estProducts.gewu },
                            { label: '工业大数据平台', value: item.estProducts.bigData },
                            { label: '万悟工业智能体平台', value: item.estProducts.wangwu },
                          ].map((prod) => (
                            <Col key={prod.label} span={6}>
                              <Statistic
                                title={<span style={{ fontSize: 12 }}>{prod.label}</span>}
                                value={amount(prod.value)}
                                styles={{
                                  content: {
                                    fontSize: 16,
                                    fontWeight: 600,
                                    fontVariantNumeric: 'tabular-nums',
                                  },
                                }}
                              />
                            </Col>
                          ))}
                        </Row>
                      </section>
                    </FieldGroup>

                    <FieldGroup title="已关联正式项目（支持 1 商机多合同）">
                      {linkedProjects.length > 0 ? (
                        <Space orientation="vertical" size={8} style={{ width: '100%' }}>
                          {linkedProjects.map((p) => (
                            <Alert
                              key={p.id}
                              type="info"
                              title={
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                  }}
                                >
                                  <span>
                                    <strong>{p.unifiedName}</strong>（
                                    {p.refType === 'CONTRACT' ? '合同号 ' : '业务号 '}
                                    {p.refNo} · 签约 {amount(p.contractAmount)} 万元）
                                  </span>
                                  <Button
                                    size="small"
                                    onClick={() => navigate(`/projects/${p.id}`)}
                                  >
                                    查看正式项目
                                  </Button>
                                </div>
                              }
                            />
                          ))}
                        </Space>
                      ) : (
                        <Typography.Text type="secondary">暂未转化为正式项目。</Typography.Text>
                      )}
                    </FieldGroup>

                    <Row gutter={[12, 12]}>
                      <Col span={14}>
                        <Card
                          size="small"
                          variant="outlined"
                          title="商机进展"
                          style={{ borderColor: '#EAECEF' }}
                        >
                          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                            {item.stage === '已终止' ? (
                              <Alert type="info" showIcon title="商机已终止，历史进展只读。" />
                            ) : (
                              <Form
                                layout="vertical"
                                size="small"
                                onFinish={() => void handleAppendProgress()}
                              >
                                <Form.Item label="进展内容" required>
                                  <Input.TextArea
                                    rows={2}
                                    placeholder="请输入最新商机跟进进展"
                                    value={progressContent}
                                    onChange={(e) => setProgressContent(e.target.value)}
                                  />
                                </Form.Item>
                                <Form.Item label="下一步动作" required>
                                  <Input.TextArea
                                    rows={2}
                                    placeholder="请输入下一步跟进计划"
                                    value={nextAction}
                                    onChange={(e) => setNextAction(e.target.value)}
                                  />
                                </Form.Item>
                                <Button
                                  size="small"
                                  type="primary"
                                  htmlType="submit"
                                  loading={savingProgress}
                                >
                                  追加进展
                                </Button>
                              </Form>
                            )}
                            {item.progress.length > 0 ? (
                              <Timeline
                                items={item.progress.map((prg) => ({
                                  key: prg.id,
                                  content: (
                                    <Space orientation="vertical" size={2}>
                                      <Space size={8} wrap>
                                        <Typography.Text strong className="tabular-nums">
                                          进展日期：{prg.progressDate}
                                        </Typography.Text>
                                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                          记录于 {prg.occurredAt}
                                        </Typography.Text>
                                      </Space>
                                      <Typography.Paragraph style={{ marginBottom: 2 }}>
                                        {prg.progressContent}
                                      </Typography.Paragraph>
                                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                        下一步：{prg.nextAction}
                                      </Typography.Text>
                                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                        负责人：{prg.ownerName}
                                        {prg.dueDate ? ` · 计划完成：${prg.dueDate}` : ''}
                                      </Typography.Text>
                                    </Space>
                                  ),
                                }))}
                              />
                            ) : (
                              <EmptyState />
                            )}
                          </Space>
                        </Card>
                      </Col>

                      <Col span={10}>
                        <Card
                          size="small"
                          variant="outlined"
                          title="阶段里程碑"
                          style={{ borderColor: '#EAECEF' }}
                        >
                          {item.milestones.length > 0 ? (
                            <Timeline
                              items={item.milestones.map((ms) => ({
                                key: ms.id,
                                content: (
                                  <Space orientation="vertical" size={2}>
                                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                      {ms.occurredAt}
                                    </Typography.Text>
                                    <Typography.Text strong>{ms.stage}</Typography.Text>
                                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                      {ms.description}
                                    </Typography.Text>
                                  </Space>
                                ),
                              }))}
                            />
                          ) : (
                            <EmptyState />
                          )}
                        </Card>
                      </Col>
                    </Row>
                  </Space>
                ),
              },
              {
                key: 'documents',
                label: `商机资料 (${item.documents.length})`,
                children: (
                  <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        商机方案、招标文件及中标佐证材料（接入 MinIO 预签名上传）
                      </Typography.Text>
                      <Button
                        size="small"
                        icon={<UploadOutlined />}
                        disabled={item.stage === '已终止'}
                        onClick={() => message.info('已触发商机资料上传（待 Dev 接 MinIO）')}
                      >
                        上传资料
                      </Button>
                    </div>
                    <Table<OpportunityDocumentItem>
                      rowKey="id"
                      size="small"
                      pagination={false}
                      dataSource={item.documents}
                      locale={{ emptyText: <EmptyState /> }}
                      columns={[
                        { title: '资料名称', dataIndex: 'fileName', ellipsis: true },
                        { title: '类型', dataIndex: 'docType', width: 120 },
                        { title: '大小', dataIndex: 'sizeLabel', width: 90 },
                        { title: '上传人', dataIndex: 'uploadedBy', width: 90 },
                        { title: '上传时间', dataIndex: 'uploadedAt', width: 145 },
                      ]}
                    />
                  </Space>
                ),
              },
              {
                key: 'approvals',
                label: `审批与意见 (${item.approvals.length})`,
                children: (
                  <Table<OpportunityApprovalItem>
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={item.approvals}
                    locale={{ emptyText: <EmptyState /> }}
                    columns={[
                      { title: '审批事项', dataIndex: 'type', width: 220 },
                      { title: '发起人', dataIndex: 'applicant', width: 90 },
                      { title: '提交时间', dataIndex: 'submittedAt', width: 145 },
                      {
                        title: '状态',
                        dataIndex: 'status',
                        width: 88,
                        render: (st: OpportunityApprovalItem['status']) => (
                          <StatusTag
                            tone={
                              st === '已通过' ? 'success' : st === '待审批' ? 'warning' : 'error'
                            }
                          >
                            {st}
                          </StatusTag>
                        ),
                      },
                      { title: '审批意见', dataIndex: 'comment', ellipsis: true },
                    ]}
                  />
                ),
              },
              {
                key: 'audit',
                label: '审计记录',
                children: (
                  <Space orientation="vertical" size={14} style={{ width: '100%' }}>
                    <FieldGroup title="操作审计记录">
                      <Table<OpportunityAuditItem>
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={item.operationAudits}
                        locale={{ emptyText: <EmptyState /> }}
                        columns={[
                          { title: '时间', dataIndex: 'time', width: 145 },
                          { title: '操作人', dataIndex: 'actor', width: 100 },
                          { title: '动作', dataIndex: 'action', width: 120 },
                          { title: '变更详情', dataIndex: 'detail', ellipsis: true },
                        ]}
                      />
                    </FieldGroup>
                    <FieldGroup title="不活跃督办记录">
                      <Table<OpportunityInactivityAuditItem>
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={item.inactivityAudits}
                        locale={{ emptyText: <EmptyState /> }}
                        columns={[
                          { title: '时间', dataIndex: 'time', width: 145 },
                          { title: '督办级别', dataIndex: 'level', width: 110 },
                          { title: '状态', dataIndex: 'status', width: 90 },
                          { title: '说明', dataIndex: 'note', ellipsis: true },
                        ]}
                      />
                    </FieldGroup>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </DetailDrawer>
      <ConvertToFormalProjectModal
        opportunity={convertOpen ? item : null}
        onClose={() => setConvertOpen(false)}
      />
    </>
  );
}
