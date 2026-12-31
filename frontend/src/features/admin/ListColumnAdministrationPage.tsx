import { ManagementTable } from '../../shared/list-columns/ResizableTable';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  LockOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Flex,
  Select as AntSelect,
  Skeleton,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../shared/api/http';
import { moveColumn } from '../../shared/list-columns/ColumnChoices';
import {
  listColumnsApi,
  type Catalog,
  type Field,
  type ListId,
} from '../../shared/list-columns/api';
import { Feedback } from '../../shared/ui/Feedback';
import { useFeedback } from '../../shared/ui/feedbackService';
import { InfoTooltip } from '../../shared/ui/InfoTooltip';
import { LedgerPageShell } from '../../shared/ui/LedgerPageShell';
import '../../shared/ui/managementLedger.css';
import { ImportTemplateConfigTab } from './ImportTemplateConfigTab';

function defaultFieldsOrder(fields: Field[]): string[] {
  return fields.map((f) => f.id);
}

function formatAdminError(cause: unknown, actionLabel: string): string {
  if (cause instanceof ApiError && cause.status === 409) {
    return `配置已被其他管理员更新（版本冲突 409），请点击「刷新配置」获取最新配置后再${actionLabel}。`;
  }
  return cause instanceof Error ? cause.message : `${actionLabel}失败，请重试。`;
}

type ColumnRow = Field & {
  locked: boolean;
  hidden: boolean;
  defaultHidden: boolean;
  fixed: boolean;
  canSort: boolean;
  sortable: boolean;
  unsortableReason?: string;
};

export default function ListColumnAdministrationPage() {
  const { success } = useFeedback();
  const [activeTab, setActiveTab] = useState<'lists' | 'templates'>('lists');
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [listId, setListId] = useState<ListId>('FORMAL_PROJECTS');
  const [draftFixed, setDraftFixed] = useState<string[]>([]);
  const [draftHidden, setDraftHidden] = useState<string[]>([]);
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [draftSortable, setDraftSortable] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listColumnsApi
      .manage()
      .then((result) => {
        if (!active) return;
        setCatalog(result);
        const target = result.lists.find(({ id }) => id === listId) ?? result.lists[0];
        if (target) {
          setListId(target.id);
          setDraftFixed(target.fixedFields ?? []);
          setDraftHidden(target.hiddenFields ?? []);
        }
        setDraftOrder(null);
        setDraftSortable(null);
        setError('');
      })
      .catch((cause) => {
        if (active) setError((cause as Error).message);
      });
    return () => {
      active = false;
    };
  }, [revision]);

  const list = useMemo(
    () => catalog?.lists.find(({ id }) => id === listId) ?? null,
    [catalog, listId],
  );

  const lockedSet = useMemo(() => new Set(list?.lockedFields ?? []), [list?.lockedFields]);
  const defaultHiddenSet = useMemo(
    () => new Set(list?.defaultHiddenFields ?? []),
    [list?.defaultHiddenFields],
  );
  const sortCandidateSet = useMemo(
    () => new Set(list?.sortCandidates ?? []),
    [list?.sortCandidates],
  );

  const currentOrder = useMemo(() => {
    if (!list) return [];
    const base = draftOrder ?? list.defaultOrder ?? defaultFieldsOrder(list.fields);
    const known = new Set(base);
    return [...base, ...list.fields.map((f) => f.id).filter((id) => !known.has(id))];
  }, [list, draftOrder]);

  const currentSortable = useMemo(
    () => draftSortable ?? list?.sortableFields ?? [],
    [draftSortable, list?.sortableFields],
  );

  const rows = useMemo<ColumnRow[]>(() => {
    if (!list) return [];
    const map = new Map(list.fields.map((f) => [f.id, f]));
    return currentOrder.flatMap((id) => {
      const field = map.get(id);
      if (!field) return [];
      return [
        {
          ...field,
          locked: lockedSet.has(id),
          hidden: draftHidden.includes(id),
          defaultHidden: defaultHiddenSet.has(id),
          fixed: draftFixed.includes(id),
          canSort: sortCandidateSet.has(id),
          sortable: currentSortable.includes(id),
          unsortableReason: list.unsortableReasons?.[id],
        },
      ];
    });
  }, [
    list,
    currentOrder,
    lockedSet,
    defaultHiddenSet,
    draftHidden,
    draftFixed,
    sortCandidateSet,
    currentSortable,
  ]);

  if (!catalog) {
    return error ? (
      <Feedback tone="error">{error}</Feedback>
    ) : (
      <Skeleton active paragraph={{ rows: 8 }} />
    );
  }
  if (!list) return null;

  const baseHidden = list.hiddenFields ?? [];
  const changed =
    draftFixed.join('|') !== list.fixedFields.join('|') ||
    draftHidden.join('|') !== baseHidden.join('|') ||
    draftOrder !== null ||
    draftSortable !== null;

  function selectList(id: ListId) {
    const next = catalog?.lists.find((item) => item.id === id);
    setListId(id);
    setDraftFixed(next?.fixedFields ?? []);
    setDraftHidden(next?.hiddenFields ?? []);
    setDraftOrder(null);
    setDraftSortable(null);
    setError('');
  }

  async function resetDefault() {
    if (!list) return;
    setBusy(true);
    setError('');
    try {
      const result = await listColumnsApi.resetDefault(listId, list.version ?? 0);
      setCatalog(
        (current) =>
          current && {
            ...current,
            lists: current.lists.map((item) =>
              item.id === listId ? { ...item, ...result } : item,
            ),
          },
      );
      setDraftFixed(result.fixedFields ?? []);
      setDraftHidden(result.hiddenFields ?? []);
      setDraftOrder(null);
      setDraftSortable(null);
      success(`${list.title}的列配置已恢复默认。`);
    } catch (cause) {
      setError(formatAdminError(cause, '恢复默认'));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!list) return;
    setBusy(true);
    setError('');
    const orderedFixed = currentOrder.filter((id) => draftFixed.includes(id));
    const nextOrder = [...orderedFixed, ...currentOrder.filter((id) => !orderedFixed.includes(id))];

    try {
      const result = await listColumnsApi.save(listId, orderedFixed, {
        defaultOrder: nextOrder,
        sortableFields: currentSortable,
        hiddenFields: draftHidden,
        version: list.version ?? 0,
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
      setDraftFixed(result.fixedFields);
      setDraftHidden(result.hiddenFields ?? []);
      setDraftOrder(null);
      setDraftSortable(null);
      success(`${list.title}的列配置已保存。`);
    } catch (cause) {
      setError(formatAdminError(cause, '保存'));
    } finally {
      setBusy(false);
    }
  }

  const columns: ColumnsType<ColumnRow> = [
    {
      title: '默认列序',
      key: 'order',
      width: 100,
      render: (_value, record, index) => (
        <Space size={2}>
          <Typography.Text type="secondary" className="tabular-nums" style={{ minWidth: 20 }}>
            {index + 1}
          </Typography.Text>
          <Button
            type="text"
            size="small"
            aria-label={`上移 ${record.label}`}
            data-testid={`list-column-move-up-${record.id}`}
            icon={<ArrowUpOutlined />}
            disabled={busy || index === 0}
            onClick={() =>
              setDraftOrder(moveColumn(currentOrder, record.id, currentOrder[index - 1]))
            }
          />
          <Button
            type="text"
            size="small"
            aria-label={`下移 ${record.label}`}
            data-testid={`list-column-move-down-${record.id}`}
            icon={<ArrowDownOutlined />}
            disabled={busy || index === rows.length - 1}
            onClick={() =>
              setDraftOrder(moveColumn(currentOrder, record.id, currentOrder[index + 1]))
            }
          />
        </Space>
      ),
    },
    {
      title: '字段名称',
      dataIndex: 'label',
      key: 'label',
      render: (label: string, record) => (
        <Space size={6} wrap>
          <Typography.Text strong={record.locked || record.fixed}>{label}</Typography.Text>
          {record.locked && (
            <Tag icon={<LockOutlined />} color="red" style={{ marginInlineEnd: 0 }}>
              主键锁定必显
            </Tag>
          )}
          {record.fixed && !record.hidden && (
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              默认固定
            </Tag>
          )}
          {record.defaultHidden && !record.hidden && (
            <Tooltip title="默认折叠：首屏不默认展示，用户可在表格「列设置」自行勾选开启，默认保留导出可选">
              <Tag
                color="gold"
                data-testid={`list-column-default-hidden-${record.id}`}
                style={{ marginInlineEnd: 0 }}
              >
                默认折叠
              </Tag>
            </Tooltip>
          )}
          {record.hidden && (
            <Tooltip title="全局隐藏：管理员禁用，全员列表不可见且导出强制剔除">
              <Tag
                data-testid={`list-column-global-hidden-${record.id}`}
                style={{ marginInlineEnd: 0 }}
              >
                全局隐藏
              </Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: '全局显示（硬约束）',
      key: 'visible',
      width: 150,
      align: 'center',
      render: (_value, record) => (
        <Tooltip
          title={
            record.locked
              ? '主键与操作列锁定必显，不可隐藏'
              : record.hidden
                ? '已全局隐藏，普通用户在列设置中也不可见'
                : '允许显示'
          }
        >
          <Switch
            size="small"
            checked={!record.hidden}
            disabled={busy || record.locked}
            aria-label={`全局显示 ${record.label}`}
            data-testid={`list-column-visible-${record.id}`}
            onChange={(visible) => {
              setError('');
              if (visible) {
                setDraftHidden((prev) => prev.filter((id) => id !== record.id));
              } else {
                setDraftHidden((prev) => (prev.includes(record.id) ? prev : [...prev, record.id]));
                setDraftFixed((prev) => prev.filter((id) => id !== record.id));
              }
            }}
          />
        </Tooltip>
      ),
    },
    {
      title: `默认固定列（${draftFixed.length}/${catalog.maxFixed}）`,
      key: 'fixed',
      width: 160,
      align: 'center',
      render: (_value, record) => (
        <Switch
          size="small"
          checked={record.fixed}
          disabled={busy || record.hidden}
          aria-label={`固定列 ${record.label}`}
          data-testid={`list-column-fixed-${record.id}`}
          onChange={(checked) => {
            if (checked && draftFixed.length >= catalog.maxFixed) {
              setError(`最多固定 ${catalog.maxFixed} 列，请先取消其他固定列。`);
              return;
            }
            setError('');
            setDraftFixed((prev) =>
              checked ? [...prev, record.id] : prev.filter((id) => id !== record.id),
            );
          }}
        />
      ),
    },
    {
      title: '允许用户排序',
      key: 'sortable',
      width: 130,
      align: 'center',
      render: (_value, record) =>
        record.canSort ? (
          <Tooltip
            title={
              record.hidden
                ? '该列已全局隐藏，开启显示后可配置排序'
                : record.sortable
                  ? '已允许用户在表头及排序菜单中按此列排序'
                  : '开启后允许用户在表头及排序菜单中按此列排序'
            }
          >
            <Switch
              size="small"
              checked={record.sortable}
              disabled={busy || record.hidden}
              aria-label={`允许排序 ${record.label}`}
              data-testid={`list-column-sortable-${record.id}`}
              onChange={(checked) =>
                setDraftSortable(
                  checked
                    ? [...currentSortable, record.id]
                    : currentSortable.filter((id) => id !== record.id),
                )
              }
            />
          </Tooltip>
        ) : (
          <Tooltip title={record.unsortableReason ?? '该列不支持服务端排序'}>
            <span
              data-testid={`list-column-unsortable-${record.id}`}
              style={{ display: 'inline-flex', cursor: 'not-allowed' }}
            >
              <Switch
                size="small"
                checked={false}
                disabled
                aria-label={`不可排序 ${record.label}：${record.unsortableReason ?? '该列不支持服务端排序'}`}
                data-testid={`list-column-sortable-${record.id}`}
              />
            </span>
          </Tooltip>
        ),
    },
  ];

  const listColumnsTabContent = (
    <div className="list-column-tab-content" data-testid="list-columns-tab-panel">
      <Flex
        align="center"
        justify="space-between"
        wrap="wrap"
        gap={12}
        className="column-admin-header"
      >
        <Space size={12} wrap align="center">
          <span className="title-with-tip">
            <Typography.Text strong>选择台账列表（共 {catalog.lists.length} 张）</Typography.Text>
            <InfoTooltip
              content={`每个列表最多固定 ${catalog.maxFixed} 列。操作列固定在最右侧且系统锁定必显，无需单独配置。`}
              label="固定列配置说明"
              align="left"
            />
          </span>
          <AntSelect<ListId>
            aria-label="选择列表"
            data-testid="list-columns-select"
            value={listId}
            disabled={busy}
            style={{ width: 260 }}
            onChange={selectList}
            options={catalog.lists.map((item) => ({
              value: item.id,
              label: item.title,
            }))}
          />
          <Tag data-testid="list-columns-version-tag" style={{ marginInlineEnd: 0 }}>
            版本 v{list.version ?? 0}
          </Tag>
          {listId === 'BENCHMARKS' && (
            <Tag color="default" style={{ marginInlineEnd: 0 }}>
              配置页（无导入/导出）
            </Tag>
          )}
        </Space>
        <Button
          icon={<RollbackOutlined />}
          disabled={busy}
          data-testid="list-columns-reset-default-btn"
          onClick={() => void resetDefault()}
        >
          一键恢复默认
        </Button>
      </Flex>

      {listId === 'FORMAL_PROJECTS' && (
        <Typography.Text data-testid="formal-column-number-hint">
          合同编号列同时展示正式合同号和带有「业务编号兜底」标签的编号。
        </Typography.Text>
      )}
      <Alert
        type="info"
        showIcon
        title="列配置两层解耦优先级与折叠/隐藏语义（已锁定规范）"
        description="「默认折叠」列首屏不默认展示，但用户可在表格「列设置」自行勾选开启，且默认保留导出可选；管理员「全局隐藏」为硬约束（全员列表不可见、不可在个人列设置勾选，且导出强制剔除）；主键/操作列锁定必显。默认顺序与默认固定列作为初始基线，全局配置版本递增时个人偏好自动回退最新基线。"
      />

      <ManagementTable<ColumnRow>
        scope="ListColumnAdministrationPage"
        size="small"
        rowKey="id"
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        data-testid="list-columns-config-table"
      />

      <footer className="column-settings-actions column-admin-footer">
        <div className="column-admin-save-context">
          <strong>当前列表：{list.title}</strong>
          <span>
            共 {rows.length} 列 · 全局显示 {rows.length - draftHidden.length} 列 · 默认折叠{' '}
            {rows.filter((r) => r.defaultHidden && !r.hidden).length} 列 · 默认固定{' '}
            {draftFixed.length}/{catalog.maxFixed} 列 · 操作列系统锁定必显。
          </span>
          {error && <Feedback tone="error">{error}</Feedback>}
        </div>
        <Space size={8}>
          <Button
            disabled={!changed || busy}
            data-testid="list-columns-discard-btn"
            onClick={() => selectList(listId)}
          >
            放弃修改
          </Button>
          <Button
            type="primary"
            loading={busy}
            disabled={!changed || busy}
            data-testid="list-columns-save-btn"
            onClick={() => void submit()}
          >
            {busy ? '正在保存…' : '保存当前列表'}
          </Button>
        </Space>
      </footer>
    </div>
  );

  return (
    <LedgerPageShell
      title="列表列配置"
      subtitle="统一维护全站 10 张业务台账列配置与 11 套导入模板字段及三色表头规范（仅系统管理员可见）"
      headerExtra={
        activeTab === 'lists' ? (
          <Button data-testid="list-columns-refresh-btn" onClick={() => setRevision((v) => v + 1)}>
            刷新配置
          </Button>
        ) : undefined
      }
      compact
      className="settings-ledger management-ledger list-column-admin"
      aria-label="列表列配置"
      data-testid="list-column-admin-page"
    >
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'lists' | 'templates')}
        items={[
          {
            key: 'lists',
            label: <span data-testid="list-columns-tab-lists">台账列表列配置（10 张）</span>,
            children: listColumnsTabContent,
          },
          {
            key: 'templates',
            label: (
              <span data-testid="list-columns-tab-import-templates">导入模板字段配置（11 套）</span>
            ),
            children: <ImportTemplateConfigTab />,
          },
        ]}
      />
    </LedgerPageShell>
  );
}
