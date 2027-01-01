import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveColumnState, type Preferences } from '../src/shared/list-columns/columnState.ts';

const ids = ['unifiedName', 'contractNo', 'sourceOrg', 'customerName', 'benchmark'];

test('管理员全局隐藏为硬约束且锁定列始终必显', () => {
  const preferences: Preferences = {
    order: ['benchmark', 'sourceOrg', 'unifiedName'],
    hidden: ['unifiedName', 'sourceOrg'],
    widths: { sourceOrg: 200 },
    version: 2,
  };
  const state = resolveColumnState({
    ids,
    fixedFields: ['contractNo'],
    hiddenFields: ['unifiedName', 'customerName'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 2,
    preferences,
  });

  assert.equal(state.versionStale, false);
  assert.deepEqual(state.locked, ['unifiedName']);
  assert.deepEqual(state.adminHidden, ['customerName']);
  assert.deepEqual(state.allowedIds, ['unifiedName', 'contractNo', 'sourceOrg', 'benchmark']);
  assert.deepEqual(state.fixed, ['contractNo']);
  // unifiedName 被锁定必显，不受 admin hiddenFields 或 personal hidden 影响；sourceOrg 被个人隐藏
  assert.deepEqual(state.visibleIds, ['contractNo', 'benchmark', 'unifiedName']);
});

test('全局配置版本递增时个人偏好自动回退最新全局基线', () => {
  const preferences: Preferences = {
    order: ['benchmark', 'sourceOrg'],
    hidden: ['sourceOrg'],
    widths: { benchmark: 180 },
    version: 1,
  };
  const state = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: ['customerName'],
    lockedFields: ['unifiedName'],
    defaultOrder: ['unifiedName', 'sourceOrg', 'contractNo', 'benchmark', 'customerName'],
    version: 2,
    preferences,
  });

  assert.equal(state.versionStale, true);
  assert.deepEqual(state.effectivePreferences, { order: [], hidden: [], widths: {}, version: 2 });
  assert.deepEqual(state.visibleIds, ['unifiedName', 'sourceOrg', 'contractNo', 'benchmark']);
});

test('无 version 的历史本地偏好保持兼容不被清空', () => {
  const legacy: Preferences = {
    order: ['bizNo', 'benchmark'],
    hidden: ['old-col', 'sourceOrg'],
    widths: { benchmark: 160 },
  };
  const state = resolveColumnState({
    ids,
    fixedFields: [],
    hiddenFields: [],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 0,
    preferences: legacy,
  });

  assert.equal(state.versionStale, false);
  assert.deepEqual(state.visibleIds, ['benchmark', 'unifiedName', 'contractNo', 'customerName']);
});

test('默认折叠列在首次访问、旧缓存无 hiddenCustomized 及版本递增时自动折叠，显式保存后允许开启', () => {
  const firstVisit = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: [],
    defaultHiddenFields: ['sourceOrg', 'benchmark'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 1,
    preferences: { order: [], hidden: [], widths: {} },
  });
  assert.deepEqual(firstVisit.defaultHidden, ['sourceOrg', 'benchmark']);
  assert.deepEqual(firstVisit.adminHidden, []);
  assert.deepEqual(firstVisit.allowedIds, ids);
  assert.deepEqual(firstVisit.visibleIds, ['unifiedName', 'contractNo', 'customerName']);

  const legacyCache = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: [],
    defaultHiddenFields: ['benchmark'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 1,
    preferences: { order: [], hidden: ['sourceOrg'], widths: {}, version: 1 },
  });
  assert.deepEqual(legacyCache.visibleIds, ['unifiedName', 'contractNo', 'customerName']);

  const customized = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: [],
    defaultHiddenFields: ['sourceOrg', 'benchmark'],
    lockedFields: ['unifiedName'],
    defaultOrder: ids,
    version: 1,
    preferences: {
      order: [],
      hidden: ['sourceOrg'],
      widths: {},
      version: 1,
      hiddenCustomized: true,
    },
  });
  assert.deepEqual(customized.visibleIds, [
    'unifiedName',
    'contractNo',
    'customerName',
    'benchmark',
  ]);
});
test('调宽限幅且保留个人顺序和显隐', async () => {
  const { resizeColumn } = await import('../src/shared/list-columns/columnState.ts');
  const initial = { order: ['b', 'a'], hidden: ['c'], widths: { b: 155 } };
  assert.deepEqual(resizeColumn(initial, 'a', -10), { ...initial, widths: { b: 155, a: 72 } });
  assert.equal(resizeColumn(initial, 'a', 900).widths.a, 520);
  assert.equal(resizeColumn(initial, 'content', 760, 2048).widths.content, 760);
  assert.equal(resizeColumn(initial, 'content', 2100, 2048).widths.content, 2048);
  assert.deepEqual(initial.widths, { b: 155 });
});
