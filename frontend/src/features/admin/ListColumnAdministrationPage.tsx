import '../../shared/ui/managementLedger.css';
import { Skeleton } from 'antd';
import { Button } from 'antd';
import { useEffect, useState } from 'react';
import { ColumnChoices, moveColumn } from '../../shared/list-columns/ColumnChoices';
import { listColumnsApi, type ListId } from '../../shared/list-columns/api';
import { Feedback } from '../../shared/ui/Feedback';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import { Select } from '../../shared/ui/Select';

type Catalog = Awaited<ReturnType<typeof listColumnsApi.manage>>;

export default function ListColumnAdministrationPage() {
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [listId, setListId] = useState<ListId>('REVENUE');
  const [draft, setDraft] = useState<string[]>([]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [sortable, setSortable] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    listColumnsApi
      .manage()
      .then((result) => {
        if (!active) return;
        setCatalog(result);
        setDraft(result.lists.find(({ id }) => id === listId)?.fixedFields ?? []);
        setOrder(null);
        setSortable(null);
      })
      .catch((cause) => {
        if (active) setError((cause as Error).message);
      });
    return () => {
      active = false;
    };
  }, [revision]);

  if (!catalog)
    return error ? (
      <Feedback tone="error">{error}</Feedback>
    ) : (
      <Skeleton active paragraph={{ rows: 8 }} />
    );
  const list = catalog.lists.find(({ id }) => id === listId);
  if (!list) return null;
  const fixed = draft.flatMap((id) => list.fields.find((field) => field.id === id) ?? []);
  const remaining = list.fields.filter(({ id }) => !draft.includes(id));
  const currentOrder = order ?? list.defaultOrder ?? list.fields.map(({ id }) => id);
  const currentSortable = sortable ?? list.sortableFields ?? [];
  const changed =
    draft.join('|') !== list.fixedFields.join('|') || order !== null || sortable !== null;
  async function submit() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await listColumnsApi.save(listId, draft, {
        defaultOrder: [...draft, ...currentOrder.filter((id) => !draft.includes(id))],
        sortableFields: currentSortable,
        version: list?.version ?? 0,
      });
      setCatalog(
        (current) =>
          current && {
            ...current,
            lists: current.lists.map((item) =>
              item.id === listId ? { ...item, ...result } : item,
            ),
          },
      );
      setDraft(result.fixedFields);
      setOrder(null);
      setSortable(null);
      setNotice(`${list?.title}的列配置已保存。`);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <LedgerPageShell
      compact
      className="management-ledger list-column-admin"
      aria-label="列表列配置"
    >
      <Button size="small" onClick={() => setRevision((v) => v + 1)}>
        刷新列表
      </Button>
      <header className="column-admin-header">
        <div className="title-with-tip">
          <label className="column-list-select">
            选择列表
            <Select
              aria-label="选择列表"
              value={listId}
              disabled={busy}
              onChange={(event) => {
                const id = event.target.value as ListId;
                setListId(id);
                setOrder(null);
                setSortable(null);
                setDraft(catalog.lists.find((item) => item.id === id)?.fixedFields ?? []);
                setNotice('');
                setError('');
              }}
            >
              {catalog.lists.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </Select>
          </label>
          <InfoTooltip
            content={`每个列表最多固定 ${catalog.maxFixed} 列。用户打开列表时，固定列按下方顺序显示在左侧。`}
            label="固定列配置说明"
            align="left"
          />
        </div>
      </header>
      <div
        className="column-admin-body"
        style={{ maxHeight: 'max(180px,calc(100dvh - 350px))', overflowY: 'auto' }}
        tabIndex={0}
        aria-label="列配置内容"
      >
        <div className="column-admin-columns">
          <section aria-label="可固定的业务列">
            <h2 className="column-section-title">可固定的业务列</h2>
            {remaining.length > 0 && (
              <ColumnChoices
                fields={remaining}
                selected={() => false}
                toggle={(id) => {
                  setNotice('');
                  if (busy) return;
                  if (draft.length >= catalog.maxFixed) {
                    setError(`最多固定 ${catalog.maxFixed} 列，请先取消一列。`);
                    return;
                  }
                  setError('');
                  setDraft([...draft, id]);
                }}
              />
            )}
          </section>
          <section aria-label="固定列顺序">
            <h2 className="column-section-title">固定列顺序（{draft.length}）</h2>
            {fixed.length ? (
              <ColumnChoices
                fields={fixed}
                selected={() => true}
                toggle={(id) => {
                  if (busy) return;
                  setNotice('');
                  setError('');
                  setDraft(draft.filter((item) => item !== id));
                }}
                move={(from, to) => {
                  if (!busy) setDraft(moveColumn(draft, from, to));
                }}
              />
            ) : (
              <p className="subtle">尚未固定业务列。</p>
            )}
          </section>
        </div>
        <section aria-label="默认业务列顺序">
          <h2 className="column-section-title">每次登录的默认列顺序</h2>
          <ColumnChoices
            fields={currentOrder.flatMap(
              (id) => list.fields.find((field) => field.id === id) ?? [],
            )}
            selected={() => true}
            move={(from, to) => setOrder(moveColumn(currentOrder, from, to))}
          />
        </section>
        <section aria-label="允许排序字段">
          <h2 className="column-section-title">允许用户排序的字段</h2>
          <ColumnChoices
            fields={list.fields.filter(({ id }) => list.sortCandidates?.includes(id))}
            selected={(id) => currentSortable.includes(id)}
            toggle={(id) =>
              setSortable(
                currentSortable.includes(id)
                  ? currentSortable.filter((value) => value !== id)
                  : [...currentSortable, id],
              )
            }
          />
          {!list.sortCandidates?.length && <p>当前没有可排序字段。</p>}
        </section>
      </div>
      <footer className="column-settings-actions column-admin-footer">
        <div className="column-admin-save-context">
          <strong>当前列表：{list.title}</strong>
          <span>仅保存当前列表的固定列、默认顺序和排序字段。</span>
          {error && <Feedback tone="error">{error}</Feedback>}
          {notice && <Feedback tone="success">{notice}</Feedback>}
        </div>
        <Button
          htmlType="button"
          type="primary"
          disabled={!changed || busy}
          onClick={() => void submit()}
        >
          {busy ? '正在保存…' : '保存当前列表'}
        </Button>
      </footer>
    </LedgerPageShell>
  );
}
