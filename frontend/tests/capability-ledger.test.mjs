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
    for (const [key, value] of new URLSearchParams(query)) assert.equal(result.params.get(key), value);
  }
});
test('capability months, review states and deployment boolean reject malformed URL values', () => {
  assert.equal(cleanLedgerQuery('from=2026-13', capabilityRules['gewu-devices']).params.size, 0);
  assert.equal(cleanLedgerQuery('view=ADMIN', capabilityRules['agent-reviews']).params.size, 0);
  assert.equal(cleanLedgerQuery('connected=maybe', capabilityRules.gewu).params.size, 0);
  assert.equal(pageAmount(['12', '', '3', undefined]), '15.00');
  assert.equal(pageAmount(['', undefined]), '—');
});
