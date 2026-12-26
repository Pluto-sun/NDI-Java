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
