import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanLedgerQuery,
  viewStorageKey,
  readViews,
  pageAmount,
} from '../src/shared/ui/ledgerState.ts';
test('URL keeps valid month/multiple/text and drops unknown or invalid parameters', () => {
  const result = cleanLedgerQuery(
    'month=2026-12&month=2026-13&category=A&search=hi&page=-1&evil=x',
    { month: 'month', category: ['A', 'B'], search: 'text' },
  );
  assert.equal(result.params.toString(), 'month=2026-12&category=A&search=hi');
  assert.equal(result.invalid, true);
});
test('saved views isolate account and route, reject corrupt storage', () => {
  assert.notEqual(viewStorageKey('a', '/revenue'), viewStorageKey('b', '/revenue'));
  assert.notEqual(viewStorageKey('a', '/revenue'), viewStorageKey('a', '/scheduling'));
  assert.deepEqual(readViews(null), []);
  assert.throws(() => readViews('{bad'));
  assert.throws(() => readViews('[{"name":"bad","query":42}]'));
});
test('page amount skips unknown values, rounds individual amounts, and preserves all-empty', () => {
  assert.equal(pageAmount([null, '', undefined]), '—');
  assert.equal(pageAmount(['1.23', '2.34', null]), '3.57');
  assert.equal(pageAmount(['0']), '0.00');
});
test('legacy comma-separated multi filters still restore', () => {
  assert.equal(
    cleanLedgerQuery('month=2026-11,2026-12', { month: 'month' }).params.toString(),
    'month=2026-11&month=2026-12',
  );
});
test('large monetary values retain cents', () => {
  assert.equal(pageAmount(['9999999999999999.99', '-9999999999999999.98']), '0.01');
});
test('calendar day filters reject impossible dates and retain leap days', () => {
  const rules = { start: 'date' };
  assert.equal(cleanLedgerQuery('start=2026-02-30', rules).params.size, 0);
  assert.equal(cleanLedgerQuery('start=2024-02-29', rules).params.get('start'), '2024-02-29');
});
test('empty filter values from reset are ignored without an invalid-URL warning', () => {
  const result = cleanLedgerQuery('keyword=&status=', { keyword: 'text', status: ['assigned'] });
  assert.equal(result.params.size, 0);
  assert.equal(result.invalid, false);
});

test('业务页无自动刷新，驾驶舱间隔三十分钟', async () => {
  const { refreshPolicy, scheduleRefresh } = await import('../src/shared/api/refreshPolicy.ts');
  assert.equal(refreshPolicy.ledger, null);
  const stop = scheduleRefresh('ledger', () => assert.fail('列表不应自动拉取'));
  stop();
  assert.equal(refreshPolicy.cockpit, 1800000);
});
