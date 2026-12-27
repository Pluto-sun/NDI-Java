import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testDir, '..', '..');

const compiled = await build({
  entryPoints: [resolve(repoRoot, 'frontend/src/shared/list-columns/useTableHeaderSort.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  plugins: [
    {
      name: 'stub-react-deps',
      setup(pluginBuild) {
        pluginBuild.onResolve({ filter: /^(react|react-router-dom)$/ }, (args) => ({
          path: args.path,
          namespace: 'stub',
        }));
        pluginBuild.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents:
            'export const useCallback = (fn) => fn; export const useMemo = (fn) => fn(); export const useSearchParams = () => [new URLSearchParams(), () => {}];',
          loader: 'js',
        }));
      },
    },
  ],
  write: false,
});

const {
  applyHeaderSortToParams,
  buildColumnSortProps,
  fromAntdSortOrder,
  nextHeaderSortOrder,
  readSortParams,
  toAntdSortOrder,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
);

function readRepoFile(relativePath) {
  return readFileSync(resolve(repoRoot, relativePath), 'utf8');
}

test('useTableHeaderSort 循环顺序与方向双向映射正确（ascend -> descend -> null）', () => {
  assert.equal(nextHeaderSortOrder(null), 'ascend');
  assert.equal(nextHeaderSortOrder('ascend'), 'descend');
  assert.equal(nextHeaderSortOrder('descend'), null);

  assert.equal(toAntdSortOrder('ASC'), 'ascend');
  assert.equal(toAntdSortOrder('asc'), 'ascend');
  assert.equal(toAntdSortOrder('DESC'), 'descend');
  assert.equal(toAntdSortOrder('desc'), 'descend');
  assert.equal(toAntdSortOrder(''), null);

  assert.equal(fromAntdSortOrder('ascend'), 'ASC');
  assert.equal(fromAntdSortOrder('descend'), 'DESC');
  assert.equal(fromAntdSortOrder(null), null);
  assert.equal(fromAntdSortOrder(undefined), null);
});

test('仅对管理员开启 sortableFields 的列启用表头排序，未放开列禁用且忽略点击', () => {
  const sortable = ['contractAmount', 'signDate'];

  assert.deepEqual(buildColumnSortProps('fourProducts', '', '', sortable), {});
  assert.deepEqual(buildColumnSortProps('scenario', 'scenario', 'ASC', sortable), {});
  assert.deepEqual(buildColumnSortProps('contractAmount', '', '', undefined), {});
  assert.deepEqual(buildColumnSortProps('contractAmount', '', '', []), {});

  assert.deepEqual(buildColumnSortProps('contractAmount', '', '', sortable), {
    sorter: true,
    sortDirections: ['ascend', 'descend'],
    sortOrder: null,
  });
  assert.deepEqual(buildColumnSortProps('contractAmount', 'contractAmount', 'ASC', sortable), {
    sorter: true,
    sortDirections: ['ascend', 'descend'],
    sortOrder: 'ascend',
  });
  assert.deepEqual(buildColumnSortProps('signDate', 'contractAmount', 'ASC', sortable), {
    sorter: true,
    sortDirections: ['ascend', 'descend'],
    sortOrder: null,
  });

  const base = new URLSearchParams('keyword=test&page=3');
  assert.equal(
    applyHeaderSortToParams(base, { columnKey: 'fourProducts', order: 'ascend' }, sortable),
    null,
  );
  assert.equal(
    applyHeaderSortToParams(base, { columnKey: 'contractAmount', order: 'ascend' }, []),
    null,
  );
});

test('点击表头排序与 URL 及 ListSortingControl 双向同步，且切换排序始终重置 page=0', () => {
  const sortable = ['contractAmount', 'signDate', '申请认定金额（万元）'];
  const start = new URLSearchParams('province=gd&page=4&size=50');

  // 第 1 次点击：升序并重置 page
  const ascParams = applyHeaderSortToParams(
    start,
    { columnKey: 'contractAmount', order: 'ascend' },
    sortable,
  );
  assert.ok(ascParams);
  assert.equal(ascParams.get('province'), 'gd');
  assert.equal(ascParams.get('size'), '50');
  assert.equal(ascParams.has('page'), false);
  assert.equal(ascParams.get('sortField'), 'contractAmount');
  assert.equal(ascParams.get('sortDirection'), 'ASC');

  // 反向同步：从 URL 读取后，对应列 sortOrder 为 ascend
  const ascState = readSortParams(ascParams, sortable);
  assert.deepEqual(ascState, { sortField: 'contractAmount', sortDirection: 'ASC' });
  assert.equal(
    buildColumnSortProps('contractAmount', ascState.sortField, ascState.sortDirection, sortable)
      .sortOrder,
    'ascend',
  );

  // 第 2 次点击：降序并重置 page
  ascParams.set('page', '2');
  const descParams = applyHeaderSortToParams(
    ascParams,
    { columnKey: 'contractAmount', order: 'descend' },
    sortable,
  );
  assert.ok(descParams);
  assert.equal(descParams.has('page'), false);
  assert.equal(descParams.get('sortField'), 'contractAmount');
  assert.equal(descParams.get('sortDirection'), 'DESC');

  // 第 3 次点击：恢复默认排序并重置 page
  descParams.set('page', '1');
  const clearedParams = applyHeaderSortToParams(
    descParams,
    { columnKey: 'contractAmount', order: undefined },
    sortable,
  );
  assert.ok(clearedParams);
  assert.equal(clearedParams.has('page'), false);
  assert.equal(clearedParams.has('sortField'), false);
  assert.equal(clearedParams.has('sortDirection'), false);
  assert.equal(clearedParams.get('province'), 'gd');

  // 支持中文列键名（如能力台账）
  const zhParams = applyHeaderSortToParams(
    start,
    { columnKey: '申请认定金额（万元）', order: 'descend' },
    sortable,
  );
  assert.ok(zhParams);
  assert.equal(zhParams.get('sortField'), '申请认定金额（万元）');
  assert.equal(zhParams.get('sortDirection'), 'DESC');
});

test('readSortParams 在配置加载中保留 URL 参数、配置撤销后自动清零', () => {
  const params = new URLSearchParams('sortField=signDate&sortDirection=ASC');
  // 加载中（undefined）保留原始参数避免首屏二次请求
  assert.deepEqual(readSortParams(params, undefined), {
    sortField: 'signDate',
    sortDirection: 'ASC',
  });
  // 已撤销（不在 sortableFields 中）回退为空
  assert.deepEqual(readSortParams(params, ['contractAmount']), {
    sortField: '',
    sortDirection: '',
  });
  // 缺少 sortDirection 时与 ListSortingControl 保持一致默认 DESC
  assert.deepEqual(readSortParams(new URLSearchParams('sortField=signDate'), ['signDate']), {
    sortField: 'signDate',
    sortDirection: 'DESC',
  });
});

test('PersonalizedTable、FormalProjectsPage、BenchmarksPage 及列配置管理页均已接入表头排序与不可排序原因提示', () => {
  for (const file of [
    'frontend/src/shared/list-columns/PersonalizedTable.tsx',
    'frontend/src/features/formal-projects/FormalProjectsPage.tsx',
    'frontend/src/features/benchmarks/BenchmarksPage.tsx',
  ]) {
    const src = readRepoFile(file);
    assert.match(src, /useTableHeaderSort/, `${file} must use useTableHeaderSort`);
    assert.match(src, /getColumnSortProps/, `${file} must bind getColumnSortProps`);
    assert.match(src, /handleTableChange/, `${file} must bind handleTableChange`);
    assert.match(src, /ListSortingControl/, `${file} must render ListSortingControl`);
  }

  const adminSrc = readRepoFile('frontend/src/features/admin/ListColumnAdministrationPage.tsx');
  assert.match(adminSrc, /unsortableReasons/, 'Admin page must consume unsortableReasons');
  assert.match(
    adminSrc,
    /list-column-unsortable-/,
    'Admin page must render disabled switch with tooltip for unsortable columns',
  );
});
