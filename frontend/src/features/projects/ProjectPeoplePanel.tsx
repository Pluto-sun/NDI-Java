import { FormModalShell } from '../../shared/ui/OverlayShell';
import { PlusOutlined, SearchOutlined, TeamOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { projectsApi } from '../../shared/projects/api';
import type {
  ProjectDetail,
  ProjectResponsiblePerson,
  ProjectUser,
} from '../../shared/projects/types';

export const responsibilityLabels: Record<string, string> = {
  PROVINCE_LEADER: '省分负责人',
  CITY_MANAGER: '地市客户经理',
  SOLUTION_SUPPORT: '解决方案支撑',
  SUPPORT_EXPERT: '产品单位支撑专家',
};

/** 职责与账号关联是项目责任信息，不参与权限授予。 */
export function ProjectPeoplePanel({
  project,
  editable,
  onSaved,
}: {
  project: ProjectDetail;
  editable: boolean;
  onSaved: (project: ProjectDetail) => void;
}) {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ProjectResponsiblePerson[]>([]);
  const [accounts, setAccounts] = useState<ProjectUser[]>([]);
  const [leaders, setLeaders] = useState<ProjectUser[]>([]);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      projectsApi.peopleAccounts(project.id, search, false),
      projectsApi.peopleAccounts(project.id, search, true),
    ])
      .then(([all, province]) => {
        if (active) {
          setAccounts(all);
          setLeaders(province);
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '账号目录加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, project.id, search]);

  function change(index: number, patch: Partial<ProjectResponsiblePerson>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function save() {
    if (busy) return;
    if (rows.some((row) => !row.name.trim())) {
      setError('请填写每位负责人的姓名。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSaved(await projectsApi.configurePeople(project.id, project.versionNo, rows));
      setOpen(false);
      message.success('人员配置已保存');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '人员配置保存失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      size="small"
      variant="outlined"
      aria-label="商机负责人信息"
      title={<span style={{ fontSize: 14, fontWeight: 600 }}>商机负责人与支撑专家</span>}
      extra={
        editable ? (
          <Button
            size="small"
            icon={<TeamOutlined aria-hidden="true" />}
            onClick={() => {
              setRows(project.responsiblePersons.map((person) => ({ ...person })));
              setKeyword('');
              setSearch('');
              setError('');
              setOpen(true);
            }}
          >
            配置人员
          </Button>
        ) : undefined
      }
      style={{ borderColor: '#EAECEF' }}
    >
      <Space orientation="horizontal" size={[8, 8]} wrap>
        {project.responsiblePersons.map((person) => (
          <div
            key={person.id ?? person.name}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              border: '1px solid #EAECEF',
              borderRadius: 6,
              backgroundColor: '#FAFAFB',
            }}
          >
            <Typography.Text strong>{person.name}</Typography.Text>
            <Tag style={{ marginInlineEnd: 0 }}>
              {person.responsibility ? responsibilityLabels[person.responsibility] : '未分配职责'}
            </Tag>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {person.userId
                ? `关联账号：${person.accountName ?? '账号不可用'}${person.accountEnabled ? '' : '（已停用）'}`
                : '未关联账号'}
            </Typography.Text>
          </div>
        ))}
      </Space>

      <FormModalShell
        values={rows}
        open={open}
        title="配置项目负责人"
        width={720}
        okText={busy ? '保存中…' : '保存人员配置'}
        cancelText="取消"
        submitting={busy}
        okDisabled={loading || !rows.length}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
      >
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          <Typography.Text type="secondary">
            每人至多一种职责，省分负责人至多一位。省分负责人只能关联本省已启用的省分角色账号。
          </Typography.Text>

          <Space.Compact style={{ width: '100%' }}>
            <Input
              data-search
              aria-label="搜索系统账号"
              maxLength={100}
              value={keyword}
              placeholder="按系统账号姓名搜索"
              onChange={(event) => setKeyword(event.target.value)}
              onPressEnter={() => setSearch(keyword.trim())}
            />
            <Button
              icon={<SearchOutlined />}
              disabled={loading || busy}
              onClick={() => setSearch(keyword.trim())}
            >
              查找账号
            </Button>
          </Space.Compact>

          {error && <Alert type="error" showIcon title={error} />}
          {loading && <Spin size="small" description="正在加载可关联账号…" />}

          {rows.map((row, index) => {
            const choices = row.responsibility === 'PROVINCE_LEADER' ? leaders : accounts;
            const accountOptions = [
              ...(row.userId && !choices.some((user) => user.id === row.userId)
                ? [
                    {
                      value: row.userId,
                      label: `${row.accountName ?? '原关联账号'}（请核对有效性）`,
                      disabled: true,
                    },
                  ]
                : []),
              ...choices.map((user) => ({
                value: user.id,
                label: `${user.displayName} · ${user.id.slice(0, 8)}`,
                disabled: rows.some((person, i) => i !== index && person.userId === user.id),
              })),
            ];

            return (
              <Card
                key={row.id ?? `new-${index}`}
                size="small"
                variant="outlined"
                title={`负责人 ${index + 1}`}
                extra={
                  <Button
                    type="link"
                    size="small"
                    danger
                    disabled={rows.length <= 1 || busy}
                    data-dirty
                    onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                  >
                    移除负责人 {index + 1}
                  </Button>
                }
                style={{ borderColor: '#EAECEF' }}
              >
                <Row gutter={10}>
                  <Col span={8}>
                    <Input
                      aria-label={`负责人 ${index + 1} 姓名`}
                      placeholder="姓名（必填）"
                      maxLength={100}
                      disabled={busy}
                      value={row.name}
                      onChange={(event) => change(index, { name: event.target.value })}
                    />
                  </Col>
                  <Col span={8}>
                    <Select
                      aria-label={`负责人 ${index + 1} 项目职责`}
                      allowClear
                      disabled={busy}
                      style={{ width: '100%' }}
                      placeholder="未分配职责"
                      value={row.responsibility ?? undefined}
                      options={Object.entries(responsibilityLabels).map(([code, label]) => ({
                        value: code,
                        label,
                        disabled:
                          code === 'PROVINCE_LEADER' &&
                          rows.some((person, i) => i !== index && person.responsibility === code),
                      }))}
                      onChange={(val) =>
                        change(index, {
                          responsibility: (val ??
                            null) as ProjectResponsiblePerson['responsibility'],
                        })
                      }
                    />
                  </Col>
                  <Col span={8}>
                    <Select
                      aria-label={`负责人 ${index + 1} 关联系统账号`}
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      disabled={loading || busy}
                      style={{ width: '100%' }}
                      placeholder="不关联账号"
                      value={row.userId ?? undefined}
                      options={accountOptions}
                      onChange={(val) =>
                        change(index, {
                          userId: val ?? null,
                          accountName: choices.find((u) => u.id === val)?.displayName ?? null,
                          accountEnabled: Boolean(val),
                        })
                      }
                    />
                  </Col>
                </Row>
              </Card>
            );
          })}

          <Button
            icon={<PlusOutlined aria-hidden="true" />}
            disabled={busy || rows.length >= 100}
            data-dirty
            onClick={() =>
              setRows((current) => [
                ...current,
                {
                  id: null,
                  name: '',
                  responsibility: null,
                  userId: null,
                  accountName: null,
                  accountEnabled: false,
                },
              ])
            }
          >
            添加负责人
          </Button>
        </Space>
      </FormModalShell>
    </Card>
  );
}
