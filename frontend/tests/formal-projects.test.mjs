import assert from 'node:assert/strict';
import { build } from 'esbuild';
const compiled = await build({
  entryPoints: ['src/features/formal-projects/api.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { formalApi } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
);
globalThis.sessionStorage = { getItem: () => null };
const calls = [];
globalThis.fetch = async (path, init) => {
  calls.push({ path, init });
  return Response.json({ code: 'OK', data: { status: 'PENDING' } });
};
await formalApi.list(
  {
    province: 'uuid',
    numberStatus: 'BIZ_FALLBACK',
    industry: 'P03',
    benchmark: 'false',
    signYear: '',
    revenueYear: '2025',
    sortField: 'contractAmount',
    sortDirection: 'ASC',
  },
  2,
  50,
);
const url = new URL(calls[0].path, 'http://localhost');
assert.equal(url.pathname, '/api/v1/formal-projects');
assert.deepEqual(Object.fromEntries(url.searchParams), {
  provinceId: 'uuid',
  industryCode: 'P03',
  numberStatus: 'BIZ_FALLBACK',
  benchmark: 'false',
  revenueYear: '2025',
  sortField: 'contractAmount',
  sortDirection: 'ASC',
  page: '2',
  size: '50',
});
await formalApi.lockUnifiedName('id', 3, '人工确认');
assert.equal(calls[1].init.method, 'PATCH');
assert.deepEqual(JSON.parse(calls[1].init.body), { version: 3, unifiedName: '人工确认' });
globalThis.fetch = async () =>
  Response.json({ code: 'CONFLICT', message: '编号冲突' }, { status: 409 });
await assert.rejects(formalApi.findConflict('CONTRACT', 'A1'), /编号冲突/);
for (const [inScope, canMerge] of [
  [true, true],
  [true, false],
  [false, false],
]) {
  const target = { id: 'a', unifiedName: '项目', refNo: 'A' };
  globalThis.fetch = async () =>
    Response.json(
      { code: 'FORMAL_NUMBER_EXISTS', inScope, canMerge, ...(inScope ? { target } : {}) },
      { status: 409 },
    );
  await assert.rejects(formalApi.edit('b', 1, { refNo: ' A ' }), (e) => {
    if (!inScope) assert.match(e.message, /联系管理员/);
    assert.deepEqual(e.numberConflict, inScope ? { target, canMerge } : undefined);
    return true;
  });
}

globalThis.fetch = async (path, init) => {
  calls.push({ path, init });
  return Response.json({
    code: 'OK',
    data: { status: 'PENDING', approvalId: 'ticket', skipped: 1 },
  });
};
const file = new File(['test'], '正式项目.xlsx');
await formalApi.preview(file);
assert.equal(calls.at(-1).path, '/api/v1/formal-projects/imports/preview');
assert.equal(calls.at(-1).init.body.get('file').name, file.name);
assert.equal(calls.at(-1).init.headers.has('Content-Type'), false);
const decisions = [
  { rowNo: 2, action: 'SKIP' },
  { rowNo: 3, action: 'OVERWRITE' },
];
const result = await formalApi.confirm(
  { id: 'draft', version: 4, rows: [{ incoming: { refNo: 'ignored' } }] },
  decisions,
);
assert.equal(result.approvalId, 'ticket');
assert.equal(calls.at(-1).path, '/api/v1/formal-projects/imports/draft/confirm');
assert.deepEqual(JSON.parse(calls.at(-1).init.body), { version: 4, decisions });
await formalApi.batchSoftDelete([{ id: 'target', version: 8, benchmark: true }]);
assert.equal(calls.at(-1).path, '/api/v1/formal-projects/batch-delete');
assert.deepEqual(JSON.parse(calls.at(-1).init.body), [{ id: 'target', version: 8 }]);

globalThis.fetch = async (path, init) => {
  calls.push({ path, init });
  return new Response('xlsx-binary', {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  });
};
await formalApi.export({ province: 'uuid', industry: 'P03' });
const exportDefaultUrl = new URL(calls.at(-1).path, 'http://localhost');
assert.equal(exportDefaultUrl.pathname, '/api/v1/formal-projects/export');
assert.equal(exportDefaultUrl.searchParams.has('fields'), false);

await formalApi.export({ province: 'uuid' }, ['unifiedName', 'contractNo', 'revenueTotal']);
const exportSelectedUrl = new URL(calls.at(-1).path, 'http://localhost');
assert.equal(exportSelectedUrl.pathname, '/api/v1/formal-projects/export');
assert.equal(exportSelectedUrl.searchParams.get('fields'), 'unifiedName,contractNo,revenueTotal');

globalThis.fetch = async () => Response.json({ code: 'FORMAL_ALIAS_LOCKED' }, { status: 409 });
await assert.rejects(formalApi.findConflict('CONTRACT', 'B'), /历史别名，不可复用/);
