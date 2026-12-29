import { StatusTabs } from '../ui/StatusTabs';
import { Button, Table, Checkbox, Tag, Space, type TableColumnsType } from 'antd';
import { useRef, useState, useMemo, type ComponentProps } from 'react';
import { useImportWizard } from './context';
import type { ImportBatch } from './types';
import { canImportRow, nameAccepted, rowErrors, sourceCells, type ImportRow } from './importWizard';

function PreviewTable(props: ComponentProps<'table'>) {
  const config = useImportWizard();
  return <table {...props} aria-label={`${config.title}导入预检结果`} />;
}

const pageSize = 10;
/** 按状态筛选后分页；选择集合仍覆盖所有页，原始行号保持不变。 */
export function ImportPreviewTable({
  batch,
  selected,
  onSelect,
  onEdit,
  onName,
  disabled,
}: {
  batch: ImportBatch;
  selected: Set<number>;
  onSelect: (value: Set<number>) => void;
  onEdit: (row: ImportRow) => void;
  onName: (row: ImportRow) => void;
  disabled: boolean;
}) {
  const config = useImportWizard();
  const [filter, setFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const passed = canImportRow;
  const passedCount = batch.rows.filter(passed).length;
  const rows = batch.rows.filter(
    (row) => filter === 'ALL' || (filter === 'PASSED' ? passed(row) : !passed(row)),
  );
  const pages = Math.ceil(rows.length / pageSize);
  const safePage = Math.min(page, Math.max(0, pages - 1));
  const start = safePage * pageSize;
  const changePage = (value: number) => {
    setPage(value);
    if (scroll.current) scroll.current.closest('.import-step-content')?.scrollTo(0, 0);
  };

  const columns = useMemo<TableColumnsType<ImportRow>>(
    () => [
      {
        title: '选择',
        key: 'select',
        width: 62,
        render: (_, row) => (
          <Checkbox
            data-testid="import-preview-select"
            aria-label={`选择第 ${row.rowNumber} 行`}
            checked={selected.has(row.rowNumber)}
            disabled={disabled || !canImportRow(row)}
            onChange={(event) => {
              const next = new Set(selected);
              if (event.target.checked) next.add(row.rowNumber);
              else next.delete(row.rowNumber);
              onSelect(next);
            }}
          />
        ),
      },
      { title: '原行号', dataIndex: 'rowNumber', width: 80 },
      {
        title: config.templateKey === 'ACCOUNTS' ? '账号与归属' : '项目与归属',
        key: 'source',
        width: 320,
        render: (_, row) => {
          const cells = sourceCells(row.sourceCellsJson);
          const title =
            (config.rowTitleFields ?? ['项目名称'])
              .map((field) => config.displayCell?.(field, cells[field] ?? '') ?? cells[field])
              .filter((value) =>
                config.emptyValueLabel
                  ? value?.trim() && value.trim() !== config.emptyValueLabel
                  : Boolean(value),
              )
              .join(' · ') ||
            config.emptyValueLabel ||
            '未填写标识';
          return (
            <Space orientation="vertical" size={2}>
              {' '}
              <strong className="import-row-title" title={title}>
                {title}
              </strong>
              <small>
                {(config.rowLocationFields ?? ['省分', '地市'])
                  .map((field) =>
                    config.emptyValueLabel
                      ? cells[field]?.trim() || config.emptyValueLabel
                      : cells[field] || '—',
                  )
                  .join(' / ')}
              </small>
              {config.amountFields.length > 0 && (
                <small>
                  {config.amountFields
                    .map((field) =>
                      config.emptyValueLabel
                        ? cells[field]?.trim() || config.emptyValueLabel
                        : cells[field],
                    )
                    .filter((value) => value?.trim())
                    .map((value) => config.formatAmount?.(value) ?? value)
                    .join(' / ') || '未填金额'}{' '}
                  {config.amountUnit ?? '万元'}
                </small>
              )}
            </Space>
          );
        },
      },
      {
        title: '预检结果',
        key: 'status',
        render: (_, row) => {
          const pending = !nameAccepted(row.nameReview);
          const errors = rowErrors(row.errorsJson);
          return (
            <Space orientation="vertical" size={2}>
              <Tag color={row.status === 'FAILED' ? 'error' : pending ? 'warning' : 'success'}>
                {' '}
                {row.status === 'FAILED'
                  ? '字段校验不通过'
                  : pending
                    ? '待确认相似项目'
                    : row.status === 'READY'
                      ? '通过预检'
                      : row.status === 'IMPORTED'
                        ? '已导入'
                        : row.status === 'SKIPPED'
                          ? '已跳过'
                          : '失败'}
              </Tag>{' '}
              <small>
                {row.warnings?.length ? <Tag color="warning">{row.warnings.join('；')}</Tag> : null}
                {errors.length
                  ? errors.join('；')
                  : row.nameReview?.level !== 'NONE' && row.nameReview
                    ? `最高相似度 ${(row.nameReview.score * 100).toFixed(1)}%${row.nameReview.confirmed ? ' · 已确认' : ''}`
                    : config.noDuplicateMessage}
              </small>
            </Space>
          );
        },
      },
      {
        title: '操作',
        key: 'action',

        width: 210,
        render: (_, row) => (
          <div className="import-row-actions">
            <Button
              type="link"
              data-testid="import-preview-edit"
              disabled={disabled}
              onClick={() => onEdit(row)}
            >
              查看／修正第 {row.rowNumber} 行
            </Button>
            {row.nameReview && row.nameReview.level !== 'NONE' && (
              <Button
                type="link"
                disabled={disabled || row.status !== 'READY'}
                onClick={() => onName(row)}
                data-testid="import-preview-review"
              >
                处理相似项目
              </Button>
            )}
          </div>
        ),
      },
    ],
    [selected, disabled, onSelect, config, onEdit, onName],
  );
  return (
    <>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 16 }}
        data-testid="import-preview-filter"
      >
        <StatusTabs
          label="预检状态筛选"
          activeKey={filter}
          items={[
            { key: 'ALL', label: '全部' + batch.rows.length },
            { key: 'PASSED', label: '预检通过' + passedCount },
            { key: 'FAILED', label: '失败' + (batch.rows.length - passedCount) },
          ].map((item) => ({ ...item, disabled }))}
          onChange={(key) => {
            setFilter(key);
            changePage(0);
          }}
        />
        <span className="subtle">每页 10 条，筛选及翻页保留已选行</span>
      </div>
      <p className="subtle">失败筛选包含字段错误及待确认的相似项目；修正或确认后重新归类。</p>
      <div
        className="import-preview"
        data-testid="import-preview-table"
        ref={scroll}
        tabIndex={0}
        aria-label="预检结果，可滚动"
      >
        <Table<ImportRow>
          rowKey="rowNumber"
          size="small"
          columns={columns}
          dataSource={rows.slice(start, start + pageSize)}
          pagination={false}
          tableLayout="fixed"
          components={{ table: PreviewTable }}
          locale={{ emptyText: '暂无符合筛选条件的数据' }}
          onRow={(row, index) => ({
            'data-testid': 'import-preview-row-' + row.rowNumber,
            'aria-rowindex': start + (index ?? 0) + 2,
          })}
        />
      </div>
      <nav
        className="import-pagination"
        data-testid="import-preview-pagination"
        aria-label={`${config.title}导入预检分页`}
        style={{
          display: 'flex',
          gap: 12,
          justifyContent: 'flex-end',
          alignItems: 'center',
          marginTop: 8,
        }}
      >
        共 {rows.length} 条
        <Button
          disabled={disabled || safePage === 0}
          onClick={() => changePage(safePage - 1)}
          data-testid="import-preview-prev"
        >
          上一页
        </Button>
        第 {safePage + 1} / {Math.max(1, pages)} 页
        <Button
          disabled={disabled || safePage + 1 >= pages}
          onClick={() => changePage(safePage + 1)}
          data-testid="import-preview-next"
        >
          下一页
        </Button>
      </nav>
    </>
  );
}
