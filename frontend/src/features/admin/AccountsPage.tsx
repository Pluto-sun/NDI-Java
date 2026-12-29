import { DetailDrawerShell, FormModalShell } from '../../shared/ui/OverlayShell';
import { useFeedback } from '../../shared/ui/feedbackService';
import { ActionButton, ActionLink } from '../../shared/ui/ActionButton';
import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Input } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Page } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';

import { Select } from '../../shared/ui/Select';
import { AccountEditor } from './AccountEditor';
import { adminApi, type AdminAccount, type AdminConfiguration } from './api';
import { PasswordResetForm } from './PasswordResetForm';

import { AccountTable, type Action } from './AccountTable';

export function AccountsPage({
  myId,
  onReferenceChanged,
}: {
  myId: string;
  onReferenceChanged: () => Promise<void>;
}) {
  const { success } = useFeedback();
  const ledger = useManagementLedger(myId, {
    role: 'id',
    provinceId: 'id',
    cityId: 'id',
    appliedSearch: 'text',
    enabled: ['true', 'false'],
  });
  const params = ledger.params;
  const setParams = ledger.change;
  const role = params.get('role') || 'CITY_REPORTER';
  const [configuration, setConfiguration] = useState<AdminConfiguration | null>(null);
  const scope = configuration?.roles.find((item) => item.code === role)?.scope;
  const showProvince = scope === 'PROVINCE' || scope === 'CITY';
  const provinceId = ledger.get('provinceId');
  const cityId = ledger.get('cityId');
  const cities = configuration?.cities.filter((city) => city.provinceId === provinceId);
  function changeFilters(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }
  function changeRole(nextRole: string) {
    const nextScope = configuration?.roles.find((item) => item.code === nextRole)?.scope;
    changeFilters({
      role: nextRole,
      provinceId: nextScope === 'PROVINCE' || nextScope === 'CITY' ? provinceId : '',
      cityId: nextScope === 'CITY' ? cityId : '',
    });
  }
  const [result, setResult] = useState<Page<AdminAccount> | null>(null);
  const appliedSearch = ledger.get('appliedSearch');
  const setAppliedSearch = (value: string) => ledger.set('appliedSearch', value);
  const enabled = ledger.get('enabled');
  const setEnabled = (value: string) => ledger.set('enabled', value);
  const page = Number(ledger.get('page', '0'));
  const setPage = (value: number) => ledger.set('page', value);
  const [search, setSearch] = useState(appliedSearch);
  useEffect(() => setSearch(appliedSearch), [appliedSearch]);
  const [error, setError] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorSummary.current?.focus();
  }, [error]);
  const fetchAccounts = useCallback(
    () =>
      adminApi.accounts(appliedSearch, enabled, page, role, ledger.pageSize, provinceId, cityId),
    [appliedSearch, enabled, page, role, ledger.pageSize, provinceId, cityId],
  );
  const load = useCallback(async () => {
    const accounts = await fetchAccounts();
    setResult(accounts);
    setError('');
  }, [fetchAccounts]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    async function refresh() {
      if (!active) return;
      try {
        const config = await adminApi.configuration();
        if (!active) return;
        setConfiguration(config);
        const currentScope = config.roles.find((item) => item.code === role)?.scope;
        const validProvince =
          (currentScope === 'PROVINCE' || currentScope === 'CITY') &&
          config.provinces.some((province) => province.id === provinceId);
        const validCity =
          validProvince &&
          currentScope === 'CITY' &&
          config.cities.some((city) => city.id === cityId && city.provinceId === provinceId);
        if ((provinceId && !validProvince) || (cityId && !validCity)) {
          changeFilters({ provinceId: validProvince ? provinceId : '', cityId: '' });
          return;
        }
        const accounts = await fetchAccounts();
        if (active) setResult(accounts);
      } catch (cause) {
        if (active) {
          setResult(null);
          setError(cause instanceof Error ? cause.message : '管理数据加载失败');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    queueMicrotask(refresh);
    return () => {
      active = false;
    };
  }, [fetchAccounts]);

  async function changeStatus(user: AdminAccount) {
    if (busy || user.id === myId) return;

    setBusy(true);
    setError('');
    try {
      await adminApi.enabled(user);
      await complete(user.enabled ? '账号已停用，旧会话已失效。' : '账号已启用，请重新登录。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '账号状态更新失败');
    } finally {
      setBusy(false);
    }
  }
  async function complete(message: string) {
    setAction(null);
    success(message);
    try {
      await load();
      await onReferenceChanged();
    } catch (cause) {
      setError(`操作已成功，但刷新失败：${cause instanceof Error ? cause.message : '请重新加载'}`);
    }
  }
  function begin(next: Action) {
    setAction(next);

    setError('');
  }
  return (
    <LedgerPageShell
      title="账号与组织"
      headerExtra={
        <>
          <ActionButton
            kind="create"
            data-testid="admin-accounts-create-button"
            disabled={!configuration || busy}
            onClick={() => begin({ type: 'edit', user: null })}
          >
            新建账号
          </ActionButton>
          <ActionLink
            kind="import"
            to="/admin/accounts/import"
            data-testid="admin-accounts-import-button"
          >
            批量导入
          </ActionLink>
        </>
      }
      compact
      className="settings-ledger management-ledger"
    >
      {ledger.tools(() => {
        void load().catch((c) => setError(c.message));
      }, loading)}
      <div className="page-heading">
        <div className="title-with-stage">
          <label className="role-view-picker" style={{ whiteSpace: 'nowrap' }}>
            角色
            <Select
              aria-label="管理角色"
              style={{ width: 210 }}
              value={role}
              disabled={!configuration || busy}
              onChange={(event) => changeRole(event.target.value)}
            >
              {configuration?.roles.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          <InfoTooltip
            content="省市采用预置行政区划目录，配置账号时从目录选择，不再允许自行新增省市。管理员不参与业务审批。"
            label="账号与省市配置说明"
            align="left"
          />
        </div>
      </div>
      {error && (
        <div ref={errorSummary} tabIndex={-1}>
          <Feedback tone="error">
            {error}
            <Button type="link" htmlType="button" onClick={() => window.location.reload()}>
              重新加载
            </Button>
          </Feedback>
        </div>
      )}
      <form
        style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', marginBottom: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          setAppliedSearch(search);
        }}
      >
        <label className="filter-w-md">
          搜索账号
          <Input
            maxLength={100}
            placeholder="手机号、姓名或邮箱"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="filter-w-sm">
          账号状态
          <Select
            aria-label="账号状态"
            value={enabled}
            onChange={(event) => setEnabled(event.target.value)}
          >
            <option value="">全部状态</option>
            <option value="true">已启用</option>
            <option value="false">已停用</option>
          </Select>
        </label>
        {showProvince && (
          <label className="filter-w-sm">
            省份
            <Select
              aria-label="筛选省份"
              data-testid="admin-accounts-province-select"
              value={provinceId}
              onChange={(event) => changeFilters({ provinceId: event.target.value, cityId: '' })}
            >
              <option value="">全部省份</option>
              {configuration?.provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {province.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        {scope === 'CITY' && (
          <label className="filter-w-sm">
            地市
            <Select
              aria-label="筛选地市"
              data-testid="admin-accounts-city-select"
              disabled={!provinceId}
              value={cityId}
              onChange={(event) => ledger.set('cityId', event.target.value)}
            >
              <option value="">全部地市</option>
              {cities?.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div className="filter-actions">
          <ActionButton kind="query" htmlType="submit" disabled={loading}>
            查询账号
          </ActionButton>
        </div>
      </form>
      {loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        result && (
          <section className="panel table-panel" aria-label="账号列表">
            <div
              className="table-scroll"
              role="region"
              aria-label="可横向滚动的账号表格"
              tabIndex={0}
            >
              <AccountTable
                resetEmpty={
                  appliedSearch || enabled || provinceId || cityId
                    ? () => {
                        setSearch('');
                        changeFilters({
                          enabled: '',
                          appliedSearch: '',
                          provinceId: '',
                          cityId: '',
                        });
                      }
                    : undefined
                }
                items={result.items}
                configuration={configuration}
                busy={busy}
                begin={begin}
                myId={myId}
                changeStatus={changeStatus}
              />
            </div>
            <LedgerPagination
              label="账号"
              page={page}
              pageSize={ledger.pageSize}
              onSizeChange={ledger.setPageSize}
              totalElements={result.totalElements}
              onPageChange={setPage}
            />
          </section>
        )
      )}
      {configuration && action?.type === 'edit' && (
        <DetailDrawerShell
          open
          title={action.user ? '编辑账号' : '创建账号'}
          onClose={() => setAction(null)}
        >
          <AccountEditor
            defaultRole={role}
            key={action.user?.id ?? 'new'}
            user={action.user}
            configuration={configuration}
            onSaved={() =>
              complete(action.user ? '账号已更新，角色或范围变化时原会话已撤销。' : '账号已创建。')
            }
            onCancel={() => setAction(null)}
          />
        </DetailDrawerShell>
      )}
      {action?.type === 'reset' && (
        <FormModalShell open footer={null} title="设置账号密码" onCancel={() => setAction(null)}>
          <PasswordResetForm
            key={action.user.id}
            user={action.user}
            isSelf={action.user.id === myId}
            onSaved={() => complete('密码已重置，所有旧会话已失效。')}
            onCancel={() => setAction(null)}
          />
        </FormModalShell>
      )}
    </LedgerPageShell>
  );
}
