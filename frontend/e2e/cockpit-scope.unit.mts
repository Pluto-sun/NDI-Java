import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProvince, provinceEnabled } from '../src/shared/cockpit/provincePolicy.ts';
import { query } from '../src/features/workbench/dashboardQuery.ts';

import { revenueRows } from '../src/features/revenue-cockpit/revenueRows.ts';
import { formatWan } from '../src/shared/cockpit/moneyFormat.ts';

test('只有显式单省重查可展示锁定数据，多省默认全部，撤权不降级', () => {
  const names = ['广东省', '海南省'];
  assert.equal(resolveProvince(names, ''), '');
  assert.equal(resolveProvince(names, '海南省'), '海南省');
  assert.equal(resolveProvince(['广东省'], ''), '广东省');
  assert.equal(resolveProvince(['广东省'], '广东省'), '广东省');
  for (const scope of [[], undefined, ['海南省'], ['海南省', '浙江省']])
    assert.throws(() => resolveProvince(scope, '广东省'));
  const filter = { from: '2026-01', to: '2026-12', stage: '', includeTerminated: false };
  assert.equal(query({ ...filter, province: '' }).has('province'), false);
  assert.deepEqual(query({ ...filter, province: '广东省' }).getAll('province'), ['广东省']);
});

test('按原始万元降序、同额按区划码，历史合计独立，负数在零柱之后', () => {
  const row = (adcode: string, gewu: string, total: string) => ({
    name: adcode,
    adcode,
    total: { total },
    products: { gewu, net5g: '1', bigData: '2', wangwu: '3' },
  });
  const data = [
    row('440000', '-0.005', '90'),
    row('330000', '0', '80'),
    row('110000', '0.00', '60'),
    row('510000', '9007199254740992.0049', '30'),
    row('130000', '9007199254740992.0048', '40'),
  ];
  assert.deepEqual(
    revenueRows(data, 'GEWU').map((r) => r.name),
    ['510000', '130000', '110000', '330000', '440000'],
  );
  assert.equal(revenueRows(data, 'ALL')[0].selected, '90');
  assert.equal(formatWan(revenueRows(data, 'GEWU').at(-1)!.selected), '-0.01');
  assert.deepEqual(
    (['NET5G', 'BIG_DATA', 'WANGWU'] as const).map((k) => revenueRows(data, k)[0].selected),
    ['1', '2', '3'],
  );
  assert.equal(data[0].name, '440000');
});

test('全国允许空省下钻，选省后只响应当前省分', () => {
  assert.equal(provinceEnabled('', '海南省'), true);
  assert.equal(provinceEnabled('广东省', '广东'), true);
  assert.equal(provinceEnabled('广东省', '海南省'), false);
});
