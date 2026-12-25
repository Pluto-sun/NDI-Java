import assert from 'node:assert/strict';
import test from 'node:test';
import { stripNumber, contractRule } from '../src/shared/contractNumber.ts';
import { revenueNumberError, cleanRevenueNumbers } from '../src/features/revenue/sourceOptions.ts';

for (const 三化分类 of ['网络化', '数字化', '智能化'])
  test(三化分类 + '合同优先，两号至少一项且按码点限长', () => {
    const fields = { 三化分类, 合同编号: '　-- ', '业务号码/项目编号': '\u0085 00042　' };
    assert.equal(revenueNumberError(fields), undefined);
    assert.deepEqual(cleanRevenueNumbers(fields), {
      三化分类,
      合同编号: '',
      '业务号码/项目编号': '00042',
    });
    assert.match(revenueNumberError({ 三化分类, 合同编号: ' -- ' }) ?? '', /至少/);
    assert.equal(revenueNumberError({ 三化分类, 合同编号: '　' + '𠮷'.repeat(100) }), undefined);
    assert.match(
      revenueNumberError({ ...fields, 合同编号: 'A', '业务号码/项目编号': 'b'.repeat(101) }) ?? '',
      /100/,
    );
  });
test('正式合同编号先清洗后按码点校验，保留内部空格与前导零', async () => {
  assert.equal(stripNumber(null), '');
  assert.equal(stripNumber('　000 42\t'), '000 42');
  await contractRule.validator(null, '　' + '𠮷'.repeat(100) + ' ');
  await assert.rejects(contractRule.validator(null, '　 '), /100/);
  await assert.rejects(contractRule.validator(null, '𠮷'.repeat(101)), /100/);
});
