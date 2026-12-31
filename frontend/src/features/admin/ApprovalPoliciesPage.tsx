import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import { LockOutlined, SafetyCertificateOutlined, UndoOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { useDirtyFormGuard } from '../../shared/ui/OverlayShell';
import { dateTime } from '../../shared/ui/format';
import {
  APPROVAL_OPERATIONS,
  getApprovalPolicies,
  saveApprovalPolicies,
  type ApprovalMode,
  type ApprovalOperationMeta,
  type ApprovalOperationType,
  type ApprovalPolicyAccountOption,
  type ApprovalPolicyRoleOption,
  type ApprovalPolicyRule,
  type ApprovalPolicySnapshot,
  type ApproverTargetType,
} from './approvalPoliciesApi';
import { scopeLabels } from './usePermissionDraft';

function ruleKey(operationType: ApprovalOperationType, initiatorRoleCode: string): string {
  return `${operationType}::${initiatorRoleCode}`;
}

function serializeRules(rules: ApprovalPolicyRule[]): string {
  return JSON.stringify(
    [...rules]
      .sort((a, b) =>
        ruleKey(a.operationType, a.initiatorRoleCode).localeCompare(
          ruleKey(b.operationType, b.initiatorRoleCode),
        ),
      )
      .map((r) => ({
        op: r.operationType,
        role: r.initiatorRoleCode,
        mode: r.mode,
        targetType: r.mode === 'EXEMPT' ? null : r.targetType,
        targetRoleCodes: r.mode === 'EXEMPT' ? [] : [...r.targetRoleCodes].sort(),
        targetAccountIds: r.mode === 'EXEMPT' ? [] : [...r.targetAccountIds].sort(),
      })),
  );
}

interface PolicyRow {
  role: ApprovalPolicyRoleOption;
  rule: ApprovalPolicyRule;
  validationError: string | null;
}

export function ApprovalPoliciesPage() {
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const [snapshot, setSnapshot] = useState<ApprovalPolicySnapshot | null>(null);
  const [draftRules, setDraftRules] = useState<ApprovalPolicyRule[]>([]);
  const [selectedOp, setSelectedOp] = useState<ApprovalOperationType>('PROJECT_STAGE');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    getApprovalPolicies(abort.signal)
      .then((data) => {
        if (abort.signal.aborted) return;
        setSnapshot(data);
        setDraftRules(structuredClone(data.rules));
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) {
          setError(cause instanceof Error ? cause.message : '加载审批规则配置失败，请重试');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, []);

  const isDirty = useMemo(() => {
    if (!snapshot) return false;
    return serializeRules(draftRules) !== serializeRules(snapshot.rules);
  }, [draftRules, snapshot]);

  // 未保存离开拦截（复用公共 useDirtyFormGuard，拦截浏览器回退与菜单切换）
  useDirtyFormGuard(isDirty, saving, () => undefined, true);

  const accountMap = useMemo(() => {
    const map = new Map<string, ApprovalPolicyAccountOption>();
    for (const acc of snapshot?.accounts ?? []) {
      map.set(acc.id, acc);
    }
    return map;
  }, [snapshot]);

  const roleMap = useMemo(() => {
    const map = new Map<string, ApprovalPolicyRoleOption>();
    for (const role of snapshot?.roles ?? []) {
      map.set(role.code, role);
    }
    return map;
  }, [snapshot]);

  const ruleMap = useMemo(() => {
    const map = new Map<string, ApprovalPolicyRule>();
    for (const rule of draftRules) {
      map.set(ruleKey(rule.operationType, rule.initiatorRoleCode), rule);
    }
    return map;
  }, [draftRules]);

  const savedRuleMap = useMemo(() => {
    const map = new Map<string, ApprovalPolicyRule>();
    for (const rule of snapshot?.rules ?? []) {
      map.set(ruleKey(rule.operationType, rule.initiatorRoleCode), rule);
    }
    return map;
  }, [snapshot]);

  function validateRule(rule: ApprovalPolicyRule): string | null {
    if (rule.initiatorRoleCode === 'SYSTEM_ADMIN' || rule.mode === 'EXEMPT') return null;
    if (!rule.targetType) return '请选择审批对象类型';
    if (rule.targetType === 'ROLE') {
      if (rule.targetRoleCodes.length === 0) return '请至少选择 1 个审批角色';
      return null;
    }
    if (rule.targetAccountIds.length === 0) return '请至少选择 1 个有效审批账号';
    const invalidAcc = rule.targetAccountIds.find((id) => {
      const acc = accountMap.get(id);
      return !acc || !acc.enabled;
    });
    if (invalidAcc) return '包含已禁用或不存在的账号，请移除';
    return null;
  }

  const allValidationErrors = useMemo(() => {
    const errs: { op: ApprovalOperationType; roleCode: string; msg: string }[] = [];
    for (const rule of draftRules) {
      const msg = validateRule(rule);
      if (msg) errs.push({ op: rule.operationType, roleCode: rule.initiatorRoleCode, msg });
    }
    return errs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftRules, accountMap]);

  const currentOperation: ApprovalOperationMeta =
    APPROVAL_OPERATIONS.find((item) => item.code === selectedOp) ?? APPROVAL_OPERATIONS[0];

  const rows: PolicyRow[] = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.roles.map((role) => {
      const rule = ruleMap.get(ruleKey(selectedOp, role.code)) ?? {
        operationType: selectedOp,
        initiatorRoleCode: role.code,
        mode: role.code === 'SYSTEM_ADMIN' ? 'EXEMPT' : 'REQUIRED',
        targetType: role.code === 'SYSTEM_ADMIN' ? null : 'ROLE',
        targetRoleCodes: role.code === 'SYSTEM_ADMIN' ? [] : ['GROUP_REVIEWER'],
        targetAccountIds: [],
      };
      return {
        role,
        rule,
        validationError: validateRule(rule),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, ruleMap, selectedOp, accountMap]);

  function updateRule(
    operationType: ApprovalOperationType,
    initiatorRoleCode: string,
    patch: Partial<ApprovalPolicyRule>,
  ) {
    if (initiatorRoleCode === 'SYSTEM_ADMIN' || saving) return;
    setError('');
    setDraftRules((prev) => {
      const key = ruleKey(operationType, initiatorRoleCode);
      let found = false;
      const next = prev.map((item) => {
        if (ruleKey(item.operationType, item.initiatorRoleCode) !== key) return item;
        found = true;
        return { ...item, ...patch };
      });
      if (!found) {
        next.push({
          operationType,
          initiatorRoleCode,
          mode: 'REQUIRED',
          targetType: 'ROLE',
          targetRoleCodes: [],
          targetAccountIds: [],
          ...patch,
        });
      }
      return next;
    });
  }

  function handleModeChange(roleCode: string, mode: ApprovalMode) {
    const existing = ruleMap.get(ruleKey(selectedOp, roleCode));
    if (mode === 'EXEMPT') {
      updateRule(selectedOp, roleCode, {
        mode: 'EXEMPT',
        targetType: null,
        targetRoleCodes: [],
        targetAccountIds: [],
      });
    } else {
      updateRule(selectedOp, roleCode, {
        mode: 'REQUIRED',
        targetType: existing?.targetType ?? 'ROLE',
        targetRoleCodes: existing?.targetRoleCodes.length
          ? existing.targetRoleCodes
          : ['GROUP_REVIEWER'],
        targetAccountIds: existing?.targetAccountIds ?? [],
      });
    }
  }

  function handleTargetTypeChange(roleCode: string, targetType: ApproverTargetType) {
    updateRule(selectedOp, roleCode, {
      targetType,
      targetRoleCodes: targetType === 'ROLE' ? ['GROUP_REVIEWER'] : [],
      targetAccountIds: targetType === 'ACCOUNT' ? [] : [],
    });
  }

  function handleResetDraft() {
    if (!snapshot || saving) return;
    setDraftRules(structuredClone(snapshot.rules));
    setError('');
  }

  async function handleSave() {
    if (!snapshot || saving || !isDirty) return;
    if (allValidationErrors.length > 0) {
      const first = allValidationErrors[0];
      const opLabel = APPROVAL_OPERATIONS.find((o) => o.code === first.op)?.label ?? first.op;
      const roleLabel = roleMap.get(first.roleCode)?.label ?? first.roleCode;
      setSelectedOp(first.op);
      setError(`无法保存：「${opLabel} / ${roleLabel}」${first.msg}`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await saveApprovalPolicies(snapshot.version, draftRules);
      setSnapshot(updated);
      setDraftRules(structuredClone(updated.rules));
      message.success('审批规则已保存并记录审计日志；新发起操作即时生效，不影响在途待审单');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '保存审批规则失败，请重试');
    } finally {
      setSaving(false);
    }
  }

  const roleSelectOptions = useMemo(
    () =>
      (snapshot?.roles ?? []).map((r) => ({
        value: r.code,
        label: `${r.label}（${scopeLabels[r.scope] ?? r.scope}）`,
      })),
    [snapshot],
  );

  const accountSelectOptions = useMemo(
    () =>
      (snapshot?.accounts ?? []).map((acc) => ({
        value: acc.id,
        label: `${acc.displayName}（${acc.loginName}）· ${acc.orgName}${acc.enabled ? '' : ' [已禁用]'}`,
        disabled: !acc.enabled,
      })),
    [snapshot],
  );

  const columns: ColumnsType<PolicyRow> = [
    {
      title: '发起角色',
      key: 'role',
      width: 220,
      fixed: 'left',
      render: (_, { role }) => (
        <div>
          <Space size={6} wrap={false}>
            <Typography.Text strong>{role.label}</Typography.Text>
            <Tag style={{ marginInlineEnd: 0 }}>{scopeLabels[role.scope] ?? role.scope}</Tag>
          </Space>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {role.code}
            </Typography.Text>
          </div>
        </div>
      ),
    },
    {
      title: '审批模式',
      key: 'mode',
      width: 220,
      render: (_, { role, rule }) => {
        if (role.code === 'SYSTEM_ADMIN') {
          return (
            <Tooltip title="系统管理员发起任何业务操作永远兜底免审直通，不可关闭">
              <Tag
                color="green"
                icon={<LockOutlined />}
                data-testid="policy-system-admin-exempt"
                style={{ marginInlineEnd: 0 }}
              >
                系统兜底免审直通（不可关闭）
              </Tag>
            </Tooltip>
          );
        }
        return (
          <Space orientation="vertical" size={2}>
            <Segmented<ApprovalMode>
              size="small"
              value={rule.mode}
              disabled={saving}
              data-testid={`policy-mode-${selectedOp}-${role.code}`}
              options={[
                { label: '免审直通', value: 'EXEMPT' },
                { label: '需审批', value: 'REQUIRED' },
              ]}
              onChange={(val) => handleModeChange(role.code, val)}
            />
            {rule.mode === 'EXEMPT' && currentOperation.exemptHint && (
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                {currentOperation.exemptHint}
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
    {
      title: '审批对象类型',
      key: 'targetType',
      width: 155,
      render: (_, { role, rule }) => {
        if (role.code === 'SYSTEM_ADMIN' || rule.mode === 'EXEMPT') {
          return <Typography.Text type="secondary">—</Typography.Text>;
        }
        return (
          <Select<ApproverTargetType>
            size="small"
            style={{ width: '100%' }}
            allowClear={false}
            disabled={saving}
            value={rule.targetType ?? 'ROLE'}
            data-testid={`policy-target-type-${selectedOp}-${role.code}`}
            options={[
              { value: 'ROLE', label: '指定角色' },
              { value: 'ACCOUNT', label: '指定具体账号' },
            ]}
            onChange={(val) => handleTargetTypeChange(role.code, val)}
          />
        );
      },
    },
    {
      title: '审批人配置',
      key: 'targets',
      width: 340,
      render: (_, { role, rule, validationError }) => {
        if (role.code === 'SYSTEM_ADMIN' || rule.mode === 'EXEMPT') {
          return <Typography.Text type="secondary">无需配置审批人</Typography.Text>;
        }
        if (rule.targetType === 'ACCOUNT') {
          return (
            <div>
              <Select
                mode="multiple"
                size="small"
                style={{ width: '100%' }}
                showSearch
                optionFilterProp="label"
                allowClear
                disabled={saving}
                status={validationError ? 'error' : undefined}
                placeholder="请选择具体审批账号（多选或签）"
                value={rule.targetAccountIds}
                options={accountSelectOptions}
                maxTagCount="responsive"
                data-testid={`policy-accounts-${selectedOp}-${role.code}`}
                onChange={(ids) => updateRule(selectedOp, role.code, { targetAccountIds: ids })}
              />
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                多账号或签 · 跨组织 Scope 生效（已禁用账号不可选）
              </Typography.Text>
            </div>
          );
        }
        return (
          <div>
            <Select
              mode="multiple"
              size="small"
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              allowClear
              disabled={saving}
              status={validationError ? 'error' : undefined}
              placeholder="请选择审批角色（支持多选）"
              value={rule.targetRoleCodes}
              options={roleSelectOptions}
              maxTagCount="responsive"
              data-testid={`policy-roles-${selectedOp}-${role.code}`}
              onChange={(codes) => updateRule(selectedOp, role.code, { targetRoleCodes: codes })}
            />
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              按所选角色固有组织 Scope 过滤覆盖单据
            </Typography.Text>
          </div>
        );
      },
    },
    {
      title: '生效摘要 / 校验',
      key: 'status',
      width: 170,
      render: (_, { role, rule, validationError }) => {
        if (validationError) {
          return (
            <Tag color="error" style={{ marginInlineEnd: 0 }}>
              {validationError}
            </Tag>
          );
        }
        if (role.code === 'SYSTEM_ADMIN' || rule.mode === 'EXEMPT') {
          return (
            <Tag color="success" style={{ marginInlineEnd: 0 }}>
              免审直通
            </Tag>
          );
        }
        if (rule.targetType === 'ACCOUNT') {
          return (
            <Tag color="purple" style={{ marginInlineEnd: 0 }}>
              或签 · {rule.targetAccountIds.length} 个账号
            </Tag>
          );
        }
        return (
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            角色 · {rule.targetRoleCodes.length} 项
          </Tag>
        );
      },
    },
  ];

  return (
    <LedgerPageShell
      compact
      title="审批规则配置"
      subtitle="按「业务操作类型 × 发起角色」统一配置免审直通与审批对象，替代原角色权限中的审批流转区块与计收直接认定"
      data-testid="approval-policies-page"
      aria-label="审批规则配置"
      headerExtra={
        <>
          <InfoTooltip
            content="规则变更即时对新发起操作生效，不影响在途待审单；指定具体账号支持多选或签并跨组织 Scope 生效；指定角色严格叠加角色组织 Scope。"
            label="审批规则生效说明"
            align="right"
          />
          <Button
            htmlType="button"
            icon={<UndoOutlined />}
            disabled={!isDirty || saving || loading}
            data-testid="approval-policies-reset-btn"
            onClick={handleResetDraft}
          >
            撤销未保存修改
          </Button>
          <Button
            htmlType="button"
            color="primary"
            variant="outlined"
            loading={saving}
            disabled={!isDirty || loading}
            data-testid="approval-policies-save-btn"
            onClick={() => void handleSave()}
          >
            {saving ? '保存中…' : '保存配置'}
          </Button>
        </>
      }
      feedback={
        <>
          {error && (
            <Alert
              type="error"
              showIcon
              closable
              onClose={() => setError('')}
              title={error}
              style={{ marginBottom: 8 }}
              data-testid="approval-policies-error-alert"
            />
          )}
          <Alert
            type="info"
            showIcon
            icon={<SafetyCertificateOutlined />}
            title="生效语义：SYSTEM_ADMIN 永远兜底免审直通；「计收认定」设为免审直通即等同原计收直接认定；多具体账号采用或签且跨组织 Scope 生效；变更强制记录系统审计日志。"
          />
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 16 }}>
          <Skeleton active paragraph={{ rows: 10 }} />
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '250px minmax(0, 1fr)',
            gap: 12,
            padding: 12,
          }}
        >
          <aside
            aria-label="业务操作类型列表"
            style={{
              borderInlineEnd: `1px solid ${token.colorBorderSecondary}`,
              paddingInlineEnd: 12,
            }}
          >
            <div style={{ marginBottom: 8 }}>
              <Typography.Text strong style={{ fontSize: 13 }}>
                业务操作类型（{APPROVAL_OPERATIONS.length}）
              </Typography.Text>
            </div>
            <ul
              style={{ listStyle: 'none', padding: 0, margin: 0 }}
              role="listbox"
              aria-label="选择业务操作类型"
            >
              {APPROVAL_OPERATIONS.map((op) => {
                const active = op.code === selectedOp;
                const opRules = draftRules.filter((r) => r.operationType === op.code);
                const exemptCount = opRules.filter((r) => r.mode === 'EXEMPT').length;
                const requiredCount = opRules.length - exemptCount;
                const opDirty = opRules.some((r) => {
                  const saved = savedRuleMap.get(ruleKey(r.operationType, r.initiatorRoleCode));
                  return !saved || serializeRules([r]) !== serializeRules([saved]);
                });
                const opHasErr = allValidationErrors.some((e) => e.op === op.code);
                return (
                  <li key={op.code}>
                    <Button
                      htmlType="button"
                      role="option"
                      aria-selected={active}
                      data-testid={`approval-policy-op-${op.code}`}
                      style={{
                        width: '100%',
                        height: 'auto',
                        marginBottom: 6,
                        textAlign: 'left',
                        display: 'block',
                        borderColor: active ? token.colorPrimary : 'transparent',
                        background: active ? token.colorPrimaryBg : undefined,
                        boxShadow: 'none',
                        padding: '8px 10px',
                      }}
                      onClick={() => setSelectedOp(op.code)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Typography.Text
                          strong
                          style={{ fontSize: 13, whiteSpace: 'normal', lineHeight: 1.35 }}
                        >
                          {op.label}
                        </Typography.Text>
                        {opHasErr ? (
                          <Tag color="error" style={{ marginInlineEnd: 0 }}>
                            待补全
                          </Tag>
                        ) : opDirty ? (
                          <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                            未保存
                          </Tag>
                        ) : null}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginTop: 4,
                          fontSize: 12,
                          color: token.colorTextSecondary,
                        }}
                      >
                        <span>{op.module}</span>
                        <span>
                          免审 {exemptCount} · 需审 {requiredCount}
                        </span>
                      </div>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 10,
                paddingBottom: 10,
                borderBottom: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <div>
                <Space size={8} align="center">
                  <Typography.Title level={5} style={{ margin: 0 }}>
                    {currentOperation.label}
                  </Typography.Title>
                  <Tag style={{ marginInlineEnd: 0 }}>{currentOperation.module}</Tag>
                  <Tag
                    color={currentOperation.selfApproveAllowed ? 'default' : 'orange'}
                    style={{ marginInlineEnd: 0 }}
                  >
                    {currentOperation.selfApproveAllowed
                      ? '满足规则时允许本人审批'
                      : '禁止提交人自审'}
                  </Tag>
                  {isDirty && (
                    <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                      存在未保存修改
                    </Tag>
                  )}
                </Space>
                <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 12 }}>
                  {currentOperation.description}
                </Typography.Paragraph>
              </div>
              {snapshot && (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  最近更新：{dateTime(snapshot.updatedAt)}（{snapshot.updatedBy}）
                </Typography.Text>
              )}
            </div>

            <ManagementTable<PolicyRow>
              scope="ApprovalPoliciesPage"
              size="small"
              rowKey={(row) => row.role.code}
              columns={columns}
              dataSource={rows}
              pagination={false}
              scroll={{ x: 1020 }}
              data-testid="approval-policies-table"
            />
          </div>
        </div>
      )}
    </LedgerPageShell>
  );
}

export default ApprovalPoliciesPage;
