import {
  deletionQuery,
  mayDeleteFiltered,
  previewState,
  takeConfirmation,
} from '../src/features/formal-projects/deletion.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanNumber, numberError } from '../src/shared/contractNumber.ts';
import { revenueStatuses } from '../src/features/formal-projects/types.ts';

test('正式项目补录去除全角和半角边空白，缺少合同编号时接受业务编号', () => {
  assert.equal(cleanNumber('　FORMAL-B '), 'FORMAL-B');
  const missing = cleanNumber('　-- ');
  assert.equal(missing, '');
  assert.equal(numberError(missing, 'FORMAL-A'), undefined);
  assert.equal(numberError(missing, ''), '合同编号与业务号码/项目编号至少填写一项');
});

test('正式项目合同编号和业务编号各按 Unicode 字符限制长度', () => {
  const limit = '𠀀'.repeat(100);
  assert.equal(numberError(limit, limit), undefined);
  for (const [contract, business] of [
    [limit + 'A', ''],
    ['', limit + 'B'],
  ]) {
    assert.equal(numberError(contract, business), '合同编号和业务编号各不能超过 100 字符');
  }
});

test('正式项目计收筛选完整保留五态', () => {
  assert.deepEqual(revenueStatuses, [
    '未计收',
    '部分计收',
    '计收完成',
    '已计收（无签约额）',
    '计收异常',
  ]);
});

test('仅管理员同时具备查看与删除权可按筛选删除', () => {
  assert.ok(mayDeleteFiltered(true, true, true));
  assert.ok(!mayDeleteFiltered(false, true, true));
  assert.ok(!mayDeleteFiltered(true, false, true));
  assert.ok(!mayDeleteFiltered(true, true, false));
});

test('删除范围只取已应用条件，排除空白、空产品、排序并保留 false 和多选', () => {
  assert.equal(deletionQuery({ keyword: '　 ', products: [], sortField: 'refNo' }), '');
  const applied = {
    keyword: 'A',
    benchmark: 'false',
    province: 'P',
    industry: 'I',
    sortDirection: 'asc',
  };
  const snapshot = deletionQuery({ ...applied, products: ['GEWU', 'NET5G'] });
  applied.keyword = '草稿';
  assert.equal(
    snapshot,
    'keyword=A&benchmark=false&provinceId=P&industryCode=I&products=GEWU&products=NET5G',
  );
});

test('空集与受限整批阻断，五分钟到期，口令精确匹配且同票仅能提交一次', () => {
  const preview = {
    total: 21,
    completed: 0,
    pending: 0,
    token: 'ticket',
    expiresAt: new Date(300000).toISOString(),
  };
  assert.equal(previewState({ ...preview, total: 0 }, 0), 'empty');
  assert.equal(previewState({ ...preview, completed: 1 }, 0), 'blocked');
  assert.equal(previewState({ ...preview, pending: 1 }, 0), 'blocked');
  assert.equal(previewState(preview, 300000), 'expired');
  const used = { current: false };
  assert.equal(takeConfirmation(preview, '确认删除 ', used, 299999), undefined);
  assert.equal(takeConfirmation(preview, '确认删除', used, 299999), 'ticket');
  assert.equal(takeConfirmation(preview, '确认删除', used, 299999), undefined);
});
