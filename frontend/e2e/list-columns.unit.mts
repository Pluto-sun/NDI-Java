import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveColumnState, type Preferences } from '../src/shared/list-columns/columnState.ts';

const ids = ['unifiedName', 'contractNo', 'bizNo', 'customerName', 'benchmark'];

test('管理员全局隐藏为硬约束且锁定列始终必显', () => {
  const preferences: Preferences = {
    order: ['benchmark', 'bizNo', 'unifiedName'],
    hidden: ['unifiedName', 'bizNo'],
    widths: { bizNo: 200 },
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
  assert.deepEqual(state.allowedIds, ['unifiedName', 'contractNo', 'bizNo', 'benchmark']);
  assert.deepEqual(state.fixed, ['contractNo']);
  // unifiedName 被锁定必显，不受 admin hiddenFields 或 personal hidden 影响；bizNo 被个人隐藏
  assert.deepEqual(state.visibleIds, ['contractNo', 'benchmark', 'unifiedName']);
});

test('全局配置版本递增时个人偏好自动回退最新全局基线', () => {
  const preferences: Preferences = {
    order: ['benchmark', 'bizNo'],
    hidden: ['bizNo'],
    widths: { benchmark: 180 },
    version: 1,
  };
  const state = resolveColumnState({
    ids,
    fixedFields: ['unifiedName'],
    hiddenFields: ['customerName'],
    lockedFields: ['unifiedName'],
    defaultOrder: ['unifiedName', 'bizNo', 'contractNo', 'benchmark', 'customerName'],
    version: 2,
    preferences,
  });

  assert.equal(state.versionStale, true);
  assert.deepEqual(state.effectivePreferences, { order: [], hidden: [], widths: {}, version: 2 });
  assert.deepEqual(state.visibleIds, ['unifiedName', 'bizNo', 'contractNo', 'benchmark']);
});

test('无 version 的历史本地偏好保持兼容不被清空', () => {
  const legacy: Preferences = {
    order: ['old-col', 'benchmark'],
    hidden: ['old-col', 'bizNo'],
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
