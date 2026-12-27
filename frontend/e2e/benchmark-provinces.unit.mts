import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from './support/unitBuild.mts';
test('标杆省分选项、排序与拒绝响应', async () => {
  const compiled = await build({
    entryPoints: ['src/features/benchmarks/api.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const { benchmarksApi } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
  );
  globalThis.sessionStorage = { getItem: () => null };
  const calls = [];
  let provinces = [{ id: 'gd-id', name: '广东' }];
  globalThis.fetch = async (path) => {
    calls.push(new URL(path, 'http://localhost'));
    return Response.json({
      code: 'OK',
      data: { items: [], totalPages: 0, totalElements: 0, page: 0, size: 20, provinces },
    });
  };
  const { signal } = new AbortController();
  const empty = await benchmarksApi.list(new URLSearchParams(), signal);
  assert.deepEqual(empty.provinceOptions, [{ value: 'gd-id', label: '广东' }]);
  provinces = [];
  const filtered = await benchmarksApi.list(
    new URLSearchParams({
      provinceId: empty.provinceOptions[0].value,
      sortField: 'updatedAt',
      sortDirection: 'ASC',
    }),
    signal,
  );
  assert.deepEqual(filtered.provinceOptions, []);
  assert.deepEqual(
    calls.map((url) => url.pathname),
    ['/api/v1/benchmarks', '/api/v1/benchmarks'],
  );
  assert.equal(calls[1].searchParams.get('provinceId'), 'gd-id');
  assert.equal(calls[1].searchParams.get('sortField'), 'updatedAt');
  assert.equal(calls[1].searchParams.get('sortDirection'), 'ASC');
  globalThis.fetch = async () =>
    Response.json({ code: 'FORBIDDEN', message: '无权查看标杆' }, { status: 403 });
  await assert.rejects(benchmarksApi.list(new URLSearchParams(), signal), /无权查看标杆/);
});
