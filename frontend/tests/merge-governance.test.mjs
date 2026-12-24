import assert from 'node:assert/strict';
import { build } from 'esbuild';
async function load(path) {
  const result = await build({
    entryPoints: ['src/features/' + path + '.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  return import(
    'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
  );
}
globalThis.sessionStorage = { getItem: () => null };
let data;
const calls = [];
globalThis.fetch = async (path, init) => {
  calls.push({ path, body: init.body && JSON.parse(init.body) });
  return Response.json({ code: 'OK', data });
};
const { mergeApi } = await load('formal-projects/mergeApi');
const pair = { targetId: 'a', sourceId: 'b', adoptSourceName: true };
data = { blockingErrors: ['不可合并'], warnings: [] };
assert.equal((await mergeApi.previewMerge(pair)).mergedPreview, undefined);
assert.deepEqual(calls.at(-1).body, pair);
data = { status: 'PENDING', approvalId: 'ticket' };
assert.equal((await mergeApi.submitMerge({ ...pair, mergeReason: '原因' })).approvalId, 'ticket');
assert.deepEqual(calls.at(-1).body, { ...pair, mergeReason: '原因' });
const { formalApprovals } = await load('approvals/formalProjectApprovalsApi');
const total = '9999999999999999.0000000000000000001';
const target = {
  id: 'a',
  refNo: 'A',
  unifiedName: '保留',
  revenueTotal: '0',
  revenueStatus: '未计收',
};
const source = { ...target, id: 'b', refNo: 'B', unifiedName: '来源' };
data = {
  id: 'ticket',
  type: 'MERGE',
  mergeReason: '去重',
  version: 3,
  mergePreview: {
    target,
    source,
    mergedPreview: { ...target, aliasRoute: { refNo: 'B' }, revenueTotal: total },
    migratedOpportunities: [],
    recalculatedRevenues: [],
  },
};
const approval = await formalApprovals.detail('ticket');
assert.equal(approval.mergePreview.revenueAfter, total + ' 万元');
await formalApprovals.decide(approval, 'APPROVED', '同意');
assert.deepEqual(calls.at(-1).body, { version: 3, decision: 'APPROVED', opinion: '同意' });
const before = {
  target,
  source,
  opportunities: [
    { projectId: 'b', opportunityId: 'source-opp' },
    { projectId: 'a', opportunityId: 'existing' },
  ],
  revenues: [],
};
data = {
  items: [
    {
      id: 'm',
      target,
      source,
      aliasRoutedEntryCount: 2,
      status: 'MERGED',
      snapshot: { before, after: { ...before, target: { ...target, revenueTotal: total } } },
    },
  ],
};
const history = data.items[0];
const fresh = await mergeApi.currentMerge('m', 'M-m');
assert.equal(fresh.aliasRoutedEntryCount, 2);
assert.equal(fresh.snapshot.mergedResult.revenueTotal, total);
assert.deepEqual(
  fresh.snapshot.migratedOpportunities.map((o) => o.opportunityId),
  ['source-opp'],
);
assert.match(calls.at(-1).path, /keyword=M-m/);
const { governanceApi } = await load('formal-projects/governanceApi');
data = {
  counts: { invalidBizNo: 1, missingProvince: 0, attributionConflict: 0, negativeNet: 1 },
  invalidBizNo: [{ entryId: 'entry', recognizedAmountYuan: '1.000000000000001' }],
  missingProvince: [],
  attributionConflict: [],
  negativeNet: [{ project: { ...target, revenueTotal: '-' + total }, entries: [] }],
};
const overview = await governanceApi.getGovernanceOverview({ province: 'uuid', keyword: 'A' });
assert.match(calls.at(-1).path, /province=uuid/);
assert.equal(overview.negativeNets[0].revenueTotal, '-' + total);
assert.equal(overview.invalidBizNos[0].rawBizNo, '');
assert.equal(overview.lastBackfill, undefined);
data = { cleared: false };
assert.equal((await governanceApi.recalculateNegativeNet('a')).cleared, false);
await governanceApi.fixInvalidBizNo('entry', ' B ');
assert.deepEqual(calls.at(-1).body, { businessNo: 'B' });
await governanceApi.fixMissingProvince('entry', 'pid');
assert.deepEqual(calls.at(-1).body, { provinceId: 'pid' });
await governanceApi.resolveAttributionConflict('a', 'pid');
assert.match(calls.at(-1).path, /attribution-conflict\/a\/resolve$/);

assert.throws(() => governanceApi.fixInvalidBizNo('entry', ' -- '), /有效业务号/);
data = { cleared: true };
assert.deepEqual(await governanceApi.fixMissingProvince('entry', 'pid'), { cleared: true });
data = {
  status: 'SUCCEEDED',
  finishedAt: '2026-12-23T09:00:00Z',
  scannedCount: 3,
  syncedProjectCount: 2,
  skippedCount: 1,
};
assert.equal(
  (await governanceApi.triggerFullBackfill()).summary,
  '扫描 3 条，同步 2 个项目，跳过 1 条',
);
assert.match(calls.at(-1).path, /governance\/backfill$/);
for (const code of ['SUBSEQUENT_MERGE', 'TARGET_MANUALLY_EDITED']) {
  data = { items: [{ ...history, rollbackBlockCode: code, rollbackBlockReason: '业务冲突' }] };
  assert.equal((await mergeApi.currentMerge('m', 'M-m')).rollbackBlockReason, '业务冲突');
}
data = { items: [{ ...history, status: 'ROLLED_BACK' }] };
await assert.rejects(mergeApi.currentMerge('m', 'M-m'), /已变更/);
data = { status: 'APPLIED', mergeNo: 'M-m' };
assert.equal((await mergeApi.submitMerge({ ...pair, mergeReason: '去重' })).mergeNo, 'M-m');
data = { status: 'ROLLED_BACK' };
await mergeApi.rollbackMerge('m', '回源');
assert.deepEqual(calls.at(-1).body, { reason: '回源' });
data = { items: [{ ...history, rollbackBlockCode: 'TARGET_MANUALLY_EDITED' }] };
assert.match((await mergeApi.currentMerge('m', 'M-m')).rollbackBlockReason, /人工编辑/);
