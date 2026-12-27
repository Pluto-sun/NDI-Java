import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { defaultPreferences, resolveColumnState } from '../src/shared/list-columns/columnState.ts';

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testDir, '..', '..');

const compiledPrefs = await build({
  entryPoints: [resolve(repoRoot, 'frontend/src/shared/list-columns/preferences.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { readPreferences, resetStoredPreferences, writePreferences } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiledPrefs.outputFiles[0].text).toString('base64')
);

function readRepoFile(relativePath) {
  return readFileSync(resolve(repoRoot, relativePath), 'utf8');
}

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
}

function parseBackendCatalog() {
  const source = readRepoFile(
    'src/main/java/com/pluto/ndi/administration/domain/ListColumnCatalog.java',
  );
  const catalog = new Map();
  const entryRegex = /([A-Z_]+)\("([^"]+)",\s*columns\(\s*"([^"]+)"\)/g;
  for (const match of source.matchAll(entryRegex)) {
    const [, listId, , rawColumns] = match;
    const ids = rawColumns.split('|').map((item) => item.split(':', 2)[0]);
    catalog.set(listId, ids);
  }
  assert.equal(catalog.size, 11, 'ListColumnCatalog.java must define 11 ledgers');
  return catalog;
}

function extractRegexMatches(source, regex) {
  return [...source.matchAll(regex)].map((match) => match[1]);
}

test('defaultHiddenFields 在首屏自动折叠、保留导出可选（不进入 adminHidden），并受 hiddenCustomized 保护老缓存', () => {
  const ids = [
    'unifiedName',
    'contractNo',
    'bizNoFallback',
    'industry',
    'customerName',
    'updatedAt',
  ];

  // 1. 首次访问：默认折叠列首屏隐藏，但仍属于 allowedIds（导出可选、列设置可勾选）
  const initial = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: ['customerName'],
    defaultHiddenFields: ['bizNoFallback', 'industry', 'updatedAt'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 3,
    preferences: defaultPreferences,
  });
  assert.deepEqual(initial.adminHidden, ['customerName']);
  assert.deepEqual(initial.defaultHidden, ['bizNoFallback', 'industry', 'updatedAt']);
  assert.deepEqual(initial.allowedIds, [
    'unifiedName',
    'contractNo',
    'bizNoFallback',
    'industry',
    'updatedAt',
  ]);
  assert.deepEqual(initial.visibleIds, ['unifiedName', 'contractNo']);

  // 2. 存量老缓存无 hiddenCustomized：保留用户原隐藏项，同时自动折叠新增 defaultHiddenFields
  const legacy = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: [],
    defaultHiddenFields: ['bizNoFallback', 'industry', 'updatedAt'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 3,
    preferences: { order: [], hidden: ['contractNo'], widths: {}, version: 3 },
  });
  assert.deepEqual(legacy.visibleIds, ['unifiedName', 'customerName']);

  // 3. 用户点击应用（hiddenCustomized: true）后可自行勾选开启默认折叠列
  const customized = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: ['customerName'],
    defaultHiddenFields: ['bizNoFallback', 'industry', 'updatedAt'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 3,
    preferences: {
      order: [],
      hidden: ['bizNoFallback', 'industry'],
      widths: {},
      version: 3,
      hiddenCustomized: true,
    },
  });
  assert.deepEqual(customized.visibleIds, ['unifiedName', 'contractNo', 'updatedAt']);

  // 4. 管理员版本递增后清空 hiddenCustomized，重新折叠 defaultHiddenFields
  const stale = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: [],
    defaultHiddenFields: ['updatedAt'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 4,
    preferences: {
      order: [],
      hidden: [],
      widths: {},
      version: 3,
      hiddenCustomized: true,
    },
  });
  assert.equal(stale.versionStale, true);
  assert.equal(stale.effectivePreferences.hiddenCustomized, undefined);
  assert.deepEqual(stale.visibleIds, [
    'unifiedName',
    'contractNo',
    'bizNoFallback',
    'industry',
    'customerName',
  ]);
});

test('preferences 读写与重置正确保留及清除 hiddenCustomized 标记', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const key = 'ndi.list-columns:u1:FORMAL_PROJECTS';
    // 模拟旧缓存
    globalThis.localStorage.setItem(
      key,
      JSON.stringify({ hidden: ['owner'], widths: {}, version: 1 }),
    );
    const legacy = readPreferences(key);
    assert.equal(legacy.hiddenCustomized, undefined);
    assert.deepEqual(legacy.hidden, ['owner']);

    // 保存显式配置
    writePreferences(
      key,
      { order: ['unifiedName'], hidden: ['owner'], widths: {}, hiddenCustomized: true },
      1,
    );
    const saved = readPreferences(key);
    assert.equal(saved.hiddenCustomized, true);
    assert.equal(saved.version, 1);

    // 版本重置清空 hiddenCustomized
    const reset = resetStoredPreferences(key, 2);
    assert.equal(reset.hiddenCustomized, undefined);
    assert.equal(readPreferences(key).hiddenCustomized, undefined);
    assert.equal(readPreferences(key).version, 2);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('全站 11 张台账前端列定义与后端 ListColumnCatalog 键名严格一致', () => {
  const catalog = parseBackendCatalog();

  // 1. FORMAL_PROJECTS
  const formalSrc = readRepoFile('frontend/src/features/formal-projects/FormalProjectColumns.tsx');
  const formalIds = extractRegexMatches(formalSrc, /key:\s*'([^']+)',\s*\n\s*titleText:/g).filter(
    (id) => id !== 'actions',
  );
  assert.deepEqual(formalIds, catalog.get('FORMAL_PROJECTS'));

  // 2. PROJECTS
  const projectSrc = readRepoFile('frontend/src/features/projects/components/ProjectColumns.tsx');
  const projectIds = extractRegexMatches(projectSrc, /^\s*id:\s*'([^']+)',$/gm);
  assert.deepEqual(projectIds, catalog.get('PROJECTS'));

  // 3. REVENUE
  const revenueSrc = readRepoFile('frontend/src/features/revenue/components/RevenueColumns.tsx');
  const revenueIds = [
    ...revenueSrc.matchAll(/(?:^\s*id:\s*'([^']+)',|sourceTextColumn\('([^']+)',)/gm),
  ].map((m) => m[1] || m[2]);
  assert.deepEqual(revenueIds, catalog.get('REVENUE'));

  // 4. PRODUCTION
  const prodSrc = readRepoFile('frontend/src/features/production/components/ProductionColumns.tsx');
  const prodIds = [];
  for (const match of prodSrc.matchAll(/^\s*id:\s*'([^']+)',|(\.\.\.categories\.map)/gm)) {
    if (match[1]) prodIds.push(match[1]);
    else if (match[2]) prodIds.push('NETWORK', 'GEWU', 'BIG_DATA', 'WANGWU');
  }
  assert.deepEqual(prodIds, catalog.get('PRODUCTION'));

  // 5. BENCHMARKS
  const benchmarkSrc = readRepoFile('frontend/src/features/benchmarks/BenchmarksPage.tsx');
  const benchmarkIds = extractRegexMatches(
    benchmarkSrc,
    /key:\s*'([^']+)',\s*\n\s*titleText:/g,
  ).filter((id) => id !== 'actions');
  assert.deepEqual(benchmarkIds, catalog.get('BENCHMARKS'));

  // 6. GEWU
  const deploymentModelSrc = readRepoFile('frontend/src/features/capabilities/deploymentModel.ts');
  const gewuDeploySrc = readRepoFile('frontend/src/features/capabilities/GewuDeployments.tsx');
  const primaryMatch = deploymentModelSrc.match(/export const primary = \[([\s\S]*?)\];/);
  const countersMatch = deploymentModelSrc.match(/export const counters = \[([\s\S]*?)\];/);
  const optionalMatch = deploymentModelSrc.match(/export const optional = \[([\s\S]*?)\];/);
  assert.ok(primaryMatch && countersMatch && optionalMatch);
  const primaryList = extractRegexMatches(primaryMatch[1], /'([^']+)'/g);
  const countersList = extractRegexMatches(countersMatch[1], /'([^']+)'/g);
  const optionalList = extractRegexMatches(optionalMatch[1], /'([^']+)'/g);
  const gewuIds = [
    '项目名称',
    '客户名称',
    '省份',
    '地市',
    '接口人',
    ...primaryList.slice(5),
    ...countersList,
    ...optionalList,
  ];
  assert.match(gewuDeploySrc, /id:\s*'updated-at'/);
  gewuIds.push('updated-at');
  assert.deepEqual(gewuIds, catalog.get('GEWU'));

  // 7. GEWU_DEVICE
  const deviceModelSrc = readRepoFile('frontend/src/features/capabilities/deviceModel.ts');
  const deviceColsSrc = readRepoFile('frontend/src/features/capabilities/deviceColumns.tsx');
  const deviceFieldsMatch = deviceModelSrc.match(/export const deviceFields = \[([\s\S]*?)\];/);
  assert.ok(deviceFieldsMatch);
  const deviceIds = [
    '统计月份',
    '接口人',
    '所属省分',
    '所属地市',
    '客户名称',
    '项目名称',
    '所属行业',
    ...extractRegexMatches(deviceFieldsMatch[1], /'([^']+)'/g),
  ];
  assert.match(deviceColsSrc, /id:\s*'updated-at'/);
  deviceIds.push('updated-at');
  assert.deepEqual(deviceIds, catalog.get('GEWU_DEVICE'));

  // 8-10. WANGWU / AGENTS_LIVE / AGENTS_DEVELOPMENT (RecordList uses reference.fields + updated-at without filtering 智能体功能简述)
  const recordListSrc = readRepoFile('frontend/src/features/capabilities/RecordList.tsx');
  assert.doesNotMatch(recordListSrc, /filter\([^)]*智能体功能简述/);
  assert.match(recordListSrc, /id:\s*'updated-at'/);
  assert.ok(catalog.get('WANGWU').includes('updated-at'));
  assert.ok(catalog.get('AGENTS_LIVE').includes('智能体功能简述'));
  assert.ok(catalog.get('AGENTS_DEVELOPMENT').includes('智能体功能简述'));

  // 11. AGENT_REVIEWS
  const reviewModelSrc = readRepoFile('frontend/src/features/capabilities/reviewModel.ts');
  const resultFieldsMatch = reviewModelSrc.match(/export const resultFields = \[([\s\S]*?)\];/);
  assert.ok(resultFieldsMatch);
  const reviewIds = [
    '接口人',
    '省分',
    '合同编号',
    '智能体应用项目名称',
    '最终客户名称',
    '项目状态',
    '申请认定金额（万元）',
    '评审材料是否提交',
    ...extractRegexMatches(resultFieldsMatch[1], /'([^']+)'/g),
    '状态',
    '更新时间',
  ];
  assert.deepEqual(reviewIds, catalog.get('AGENT_REVIEWS'));
});
