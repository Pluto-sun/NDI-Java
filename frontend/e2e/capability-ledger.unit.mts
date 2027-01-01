import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capabilityRules } from '../src/features/capabilities/capabilityLedger.ts';
import { cleanLedgerQuery } from '../src/shared/ui/ledgerState.ts';
import { currentLiveReference, liveValues } from '../src/shared/liveAgentFields.ts';

test('five capability ledgers whitelist only their own filters and preserve pagination', () => {
  const samples = {
    'gewu-devices': 'from=2026-12&project=测试',
    wangwu: 'reviewer=测试&progress=已部署',
    'agents-live': 'provinceId=gd&reviewer=测试',
    'agents-development': 'provinceId=gd&reviewer=测试',
    'agent-reviews': 'view=DRAFT&search=测试',
  };
  assert.deepEqual(Object.keys(capabilityRules).sort(), Object.keys(samples).sort());
  for (const [kind, query] of Object.entries(samples)) {
    const result = cleanLedgerQuery(query + '&page=2&unknown=x', capabilityRules[kind]);
    assert.equal(result.invalid, true);
    assert.equal(result.params.get('page'), '2');
    assert.equal(result.params.has('unknown'), false);
    for (const [key, value] of new URLSearchParams(query))
      assert.equal(result.params.get(key), value);
  }
});
test('capability months and review states reject malformed URL values', () => {
  assert.equal(cleanLedgerQuery('from=2026-13', capabilityRules['gewu-devices']).params.size, 0);
  assert.equal(cleanLedgerQuery('view=ADMIN', capabilityRules['agent-reviews']).params.size, 0);
});

test('all five capability ledgers preserve sortField (including Chinese field ids) and sortDirection', () => {
  const sortSamples = {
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

test('上线字典、转上线预填和旧配置丢弃两项计收字段及别名，保留月份和 Token', () => {
  const current = ['计收月份', '月度Token', '上线月份'];
  const fields = [
    ...current,
    '是否计收',
    '是否在计收表中出现',
    '是否在子辉的计收表出现',
    '是否同步到计收表',
  ];
  const options = Object.fromEntries(fields.map((field) => [field, ['选项']]));
  const ref = currentLiveReference({ fields, required: fields, options });
  assert.deepEqual(ref.fields, current);
  assert.deepEqual(ref.required, current);
  assert.deepEqual(Object.keys(ref.options), current);
  assert.deepEqual(Object.keys(liveValues(options)), current);
  assert.equal(fields.length, 7);
});

test('智能体列表和导出保留合法年度和口径，部署只保留省分及进度', () => {
  for (const basis of ['token', 'live', 'development']) {
    const rules = capabilityRules[basis === 'development' ? 'agents-development' : 'agents-live'];
    const query = 'year=2025&yearBasis=' + basis;
    assert.equal(cleanLedgerQuery(query, rules).params.toString(), query);
    assert.equal(cleanLedgerQuery('year=0202', rules).params.size, 0);
  }
  assert.equal(
    cleanLedgerQuery(
      'provinceId=gd&year=2025&yearBasis=token',
      capabilityRules.wangwu,
    ).params.toString(),
    'provinceId=gd',
  );
});
