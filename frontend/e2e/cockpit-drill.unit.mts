import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerDrillUrl } from '../src/shared/cockpit/ledgerDrill.ts';

test('下钻使用台账真实参数，保留年度范围和组织 UUID，拒绝无匹配及歧义匹配', () => {
  const provinces = [{ id: 'uuid-gd', name: '广东省' }];
  const url = ledgerDrillUrl('scheduling', '广东', provinces, 2026);
  const params = new URL(url!, 'http://local').searchParams;
  assert.equal(params.get('provinceId'), 'uuid-gd');
  assert.equal(params.getAll('month').length, 12);
  assert.equal(params.getAll('month')[0], '2026-01');
  assert.equal(params.getAll('month')[11], '2026-12');
  assert.equal(ledgerDrillUrl('scheduling', '缺失', provinces, 2026), null);
  assert.equal(
    ledgerDrillUrl('scheduling', '广东', [...provinces, { id: 'duplicate', name: '广东' }], 2026),
    null,
  );
  const revenue = new URL(ledgerDrillUrl('revenue', '广东省', provinces, 2026)!, 'http://local');
  assert.equal(revenue.searchParams.get('province'), 'uuid-gd');
  assert.equal(revenue.pathname, '/revenue');
  assert.equal(
    ledgerDrillUrl('wangwu', '广东省', provinces),
    '/capability/agents-live?provinceId=uuid-gd',
  );
});
