import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capabilityRules } from '../src/features/capabilities/capabilityLedger.ts';
import { cleanLedgerQuery, pageAmount } from '../src/shared/ui/ledgerState.ts';

test('six capability ledgers whitelist only their own filters and preserve pagination', () => {
  const samples = {
    gewu: 'connected=是&deploymentVersion=1.0',
    'gewu-devices': 'from=2026-12&project=测试',
    wangwu: 'reviewer=测试&progress=已部署',
    'agents-live': 'provinceId=gd&reviewer=测试',
    'agents-development': 'provinceId=gd&reviewer=测试',
    'agent-reviews': 'view=DRAFT&search=测试',
  };
  for (const [kind, query] of Object.entries(samples)) {
    const result = cleanLedgerQuery(query + '&page=2&unknown=x', capabilityRules[kind]);
    assert.equal(result.invalid, true);
    assert.equal(result.params.get('page'), '2');
    assert.equal(result.params.has('unknown'), false);
    for (const [key, value] of new URLSearchParams(query))
      assert.equal(result.params.get(key), value);
  }
});
test('capability months, review states and deployment boolean reject malformed URL values', () => {
  assert.equal(cleanLedgerQuery('from=2026-13', capabilityRules['gewu-devices']).params.size, 0);
  assert.equal(cleanLedgerQuery('view=ADMIN', capabilityRules['agent-reviews']).params.size, 0);
  assert.equal(cleanLedgerQuery('connected=maybe', capabilityRules.gewu).params.size, 0);
  assert.equal(pageAmount(['12', '', '3', undefined]), '15.00');
  assert.equal(pageAmount(['', undefined]), '—');
});

test('all six capability ledgers preserve sortField (including Chinese field ids) and sortDirection', () => {
  const sortSamples = {
    gewu: '项目名称',
    'gewu-devices': '当月新增接入设备数量',
    wangwu: 'updated-at',
    'agents-live': '智能体名称',
    'agents-development': '开发进度',
    'agent-reviews': '申请认定金额（万元）',
  };
  for (const [kind, field] of Object.entries(sortSamples)) {
    const query = new URLSearchParams({ sortField: field, sortDirection: 'ASC' }).toString();
    const cleaned = cleanLedgerQuery(query, capabilityRules[kind]);
    assert.equal(cleaned.invalid, false, `${kind} should accept sort params`);
    assert.equal(cleaned.params.get('sortField'), field);
    assert.equal(cleaned.params.get('sortDirection'), 'ASC');

    const badDir = cleanLedgerQuery(
      new URLSearchParams({ sortField: field, sortDirection: 'INVALID' }).toString(),
      capabilityRules[kind],
    );
    assert.equal(badDir.invalid, true);
    assert.equal(badDir.params.has('sortDirection'), false);
  }
});
