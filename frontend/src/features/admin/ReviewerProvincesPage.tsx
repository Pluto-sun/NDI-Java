import { OverlayActions, FormModalShell } from '../../shared/ui/OverlayShell';
import { useFeedback } from '../../shared/ui/feedbackService';
import { ActionButton } from '../../shared/ui/ActionButton';
import { Skeleton } from 'antd';
import { useManagementLedger } from '../../shared/ui/useManagementLedger';
import { Button, Checkbox, Input } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import type { Page } from '../../shared/api/http';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { LedgerPagination } from '../../shared/ui/LedgerPagination';

import { Select } from '../../shared/ui/Select';
import { adminApi, type AdminAccount, type AdminConfiguration } from './api';
import { ReviewerTable } from './ReviewerTable';

/** 全量省份占用信息与账号分页分离，避免分页造成重复分配。 */
export function ReviewerProvincesPage({ accountId }: { accountId: string }) {
  const { success } = useFeedback();
  const ledger = useManagementLedger(accountId, { query: 'text' });
  const [configuration, setConfiguration] = useState<AdminConfiguration | null>(null);
  const [accounts, setAccounts] = useState<Page<AdminAccount> | null>(null);
  const [owners, setOwners] = useState<Awaited<ReturnType<typeof adminApi.owners>>>([]);
  const [unassigned, setUnassigned] = useState<
    Awaited<ReturnType<typeof adminApi.handoverPending>>
  >([]);
  const page = Number(ledger.get('page', '0'));
  const setPage = (v: number) => ledger.set('page', v);
  const query = ledger.get('query');
  const setQuery = (v: string) => ledger.set('query', v);
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [provinceSearch, setProvinceSearch] = useState('');
  const [editor, setEditor] = useState<AdminAccount | null>(null),
    [ids, setIds] = useState<string[]>([]);
  useEffect(() => setProvinceSearch(''), [editor]);
  const [transfer, setTransfer] = useState(false),
    [targets, setTargets] = useState<AdminAccount[]>([]),
    [target, setTarget] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const load = useCallback(async () => {
    const [c, a, o, u] = await Promise.all([
      adminApi.configuration(),
      adminApi.accounts(query, '', page, 'INTERFACE_REVIEWER', ledger.pageSize),
      adminApi.owners(),
      adminApi.handoverPending(),
    ]);
    setConfiguration(c);
    setError('');
    setAccounts(a);
    setOwners(o);
    setUnassigned(u);
  }, [page, query, ledger.pageSize]);
  useEffect(() => {
    load().catch((c) => setError(c.message));
  }, [load]);
  useEffect(() => {
    if (!transfer) return;
    let active = true;
    adminApi
      .accounts(targetSearch, 'true', 0, 'INTERFACE_REVIEWER')
      .then((a) => {
        if (active) setTargets(a.items.filter((u) => u.id !== editor?.id));
      })
      .catch((c) => setError(c.message));
    return () => {
      active = false;
    };
  }, [transfer, targetSearch, editor?.id]);
  function open(user: AdminAccount, isTransfer = false) {
    setEditor(user);
    setIds(isTransfer ? [] : user.reviewerProvinceIds);
    setTransfer(isTransfer);
    setTarget('');
    setTargetSearch('');
    setError('');
  }
  async function save() {
    if (!editor) return;
    setBusy(true);
    setError('');
    try {
      if (transfer) {
        const next = targets.find((u) => u.id === target);
        if (!next) throw new Error('请选择接任接口人');
        await adminApi.transfer(editor, next, ids);
      } else
        await adminApi.saveReviewerMappings([
          { reviewerId: editor.id, version: editor.version, provinceIds: ids },
        ]);
      setEditor(null);
      success(transfer ? '范围及相关待审申请已交接' : '负责范围已保存');
      await load();
    } catch (c) {
      setError(c instanceof Error ? c.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <LedgerPageShell title="接口人范围" compact className="settings-ledger management-ledger">
      {ledger.tools(() => {
        void load().catch((c) => setError(c.message));
      }, !accounts)}
      {error && !editor && <Feedback tone="error">{error}</Feedback>}
      {unassigned.length > 0 && (
        <Feedback tone="error">
          有 {unassigned.length}{' '}
          条待审申请等待接口人交接。请为对应省份配置接口人，保存时将一并交接：
          {[
            ...new Set(
              unassigned.map(
                (u) =>
                  configuration?.provinces.find((p) => p.id === u.provinceId)?.name || u.provinceId,
              ),
            ),
          ].join('、')}
        </Feedback>
      )}
      <form
        style={{ display: 'flex', gap: 12, alignItems: 'end', marginBottom: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setQuery(search);
        }}
      >
        <label className="filter-w-md">
          账号或姓名
          <Input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="filter-actions">
          <ActionButton kind="query" htmlType="submit">
            查询
          </ActionButton>
          <InfoTooltip
            content="每省仅由一名接口人负责。范围变更同步交接相关待审申请，审批期限保持不变。"
            label="接口人范围交接规则"
            align="left"
          />
        </div>
      </form>
      {!accounts ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <section className="panel table-panel">
          <div className="table-scroll">
            <ReviewerTable items={accounts.items} configuration={configuration} open={open} />{' '}
          </div>
          <LedgerPagination
            label="接口人"
            page={page}
            pageSize={ledger.pageSize}
            onSizeChange={ledger.setPageSize}
            totalElements={accounts.totalElements}
            onPageChange={setPage}
          />
        </section>
      )}
      {editor && (
        <FormModalShell
          open
          footer={null}
          title={transfer ? '交接负责省份及待审申请' : '配置接口人范围'}
          onCancel={() => setEditor(null)}
          submitting={busy}
        >
          <form
            id="reviewer-provinces-page"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <p>
              {editor.displayName} · {editor.loginName}
            </p>
            {error && <Feedback tone="error">{error}</Feedback>}
            {transfer && (
              <>
                <label>
                  搜索接任接口人
                  <Input
                    value={targetSearch}
                    onChange={(e) => {
                      setTargetSearch(e.target.value);
                      setTarget('');
                    }}
                    placeholder="输入姓名或登录名"
                  />
                </label>
                <label>
                  接任接口人
                  <Select
                    aria-label="接任接口人"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">请选择</option>
                    {targets.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.displayName}（{u.loginName}）
                      </option>
                    ))}
                  </Select>
                </label>
                <p className="subtle">
                  选择交接省份；只交接接口人节点的待审申请，保留审批期限与原始材料。
                </p>
              </>
            )}
            <label>
              搜索省份
              <Input
                name="provinceSearch"
                value={provinceSearch}
                onChange={(event) => setProvinceSearch(event.target.value)}
                placeholder="输入省份名称筛选…"
                autoComplete="off"
              />
            </label>
            <div
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBlock: 12 }}
            >
              {configuration?.provinces
                .filter(
                  (p) =>
                    (!transfer || editor.reviewerProvinceIds.includes(p.id)) &&
                    p.name.includes(provinceSearch.trim()),
                )
                .map((p) => {
                  const owner = owners.find((o) => o.provinceId === p.id);
                  const disabled = !transfer && !!owner && owner.reviewerId !== editor.id;
                  return (
                    <Checkbox
                      key={p.id}
                      className={disabled ? 'province-choice disabled' : 'province-choice'}
                      disabled={disabled || busy}
                      checked={ids.includes(p.id)}
                      onChange={(e) =>
                        setIds((old) =>
                          e.target.checked ? [...old, p.id] : old.filter((id) => id !== p.id),
                        )
                      }
                    >
                      <span>
                        {p.name}
                        <small>
                          {owner ? `已绑定：${owner.displayName}（${owner.loginName}）` : '未分配'}
                        </small>
                      </span>
                    </Checkbox>
                  );
                })}
            </div>
            <OverlayActions
              values={[[...ids].sort(), transfer, target]}
              busy={busy}
              onCancel={() => setEditor(null)}
            >
              <Button
                form="reviewer-provinces-page"
                htmlType="submit"
                type="primary"
                disabled={busy || (transfer && (!ids.length || !target))}
              >
                {busy ? '保存中…' : transfer ? '确认交接' : '保存配置'}
              </Button>
            </OverlayActions>
          </form>
        </FormModalShell>
      )}
    </LedgerPageShell>
  );
}
