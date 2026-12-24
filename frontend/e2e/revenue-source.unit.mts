import assert from 'node:assert/strict';
import test from 'node:test';
import { networkBusinessNumberError } from '../src/features/revenue/sourceOptions.ts';

test('网络化业务号码拒绝空白及占位符，补录或切换分类后解除校验', () => {
  const fields = { 三化分类: '网络化' };
  const message = '业务号码/项目编号必填（网络化）';
  assert.equal(networkBusinessNumberError(fields), message);
  for (const value of ['', '  \t　', '--', '—', '－', ' n/a ']) {
    assert.equal(networkBusinessNumberError({ ...fields, '业务号码/项目编号': value }), message);
  }
  assert.equal(
    networkBusinessNumberError({ ...fields, '业务号码/项目编号': ' 000042 ' }),
    undefined,
  );
  for (const category of ['数字化', '智能化', '']) {
    assert.equal(networkBusinessNumberError({ 三化分类: category }), undefined);
  }
});
