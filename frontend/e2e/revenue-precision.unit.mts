import assert from 'node:assert/strict';
import { revenueAmount, revenueSmartMoney } from '../src/features/revenue-cockpit/format.ts';
import test from 'node:test';
import { money, pageRevenue, revenueKpi, precisionError } from '../src/shared/revenue/format.ts';

test('计收台账金额小数精度、跨整数进位、冲减及换算单位', () => {
  assert.equal(money('123.450000000000000'), '123.45');
  assert.equal(money('12.123456789012345'), '12.123456789012345');
  assert.equal(
    pageRevenue(['9999999999999999.999999999999999', '0.000000000000001', null]),
    '10,000,000,000,000,000',
  );
  assert.equal(pageRevenue(['12.123456789012345', '-12.123456789012344']), '0.000000000000001');
  assert.equal(pageRevenue([undefined, null]), '—');
  assert.deepEqual(revenueKpi('0.0012123456789012345', 3), {
    value: '12.123456789012345',
    unit: '元',
  });
  assert.deepEqual(revenueKpi('-12345.50', 3), { value: '-12.3455', unit: '千万元' });
  assert.match(precisionError({ 条款金额: '12.1234567890123456' }), /15位小数/);
  assert.equal(precisionError({ 认定金额: '12.123456789012345' }), '');
});

test('计收驾驶舱仅展示时舍入，保留原始计收精度', () => {
  const original = '9999999999999999.994999999999999';
  assert.equal(revenueAmount(original), '9,999,999,999,999,999.99');
  assert.equal(revenueAmount('9999999999999999.995000000000000'), '10,000,000,000,000,000.00');
  assert.equal(revenueSmartMoney('-12345.505').wanText, '-12,345.51 万元');
  assert.equal(revenueSmartMoney('0.0012123456789012345').wanText, '0.00 万元');
  assert.equal(pageRevenue([original]), '9,999,999,999,999,999.994999999999999');
});
