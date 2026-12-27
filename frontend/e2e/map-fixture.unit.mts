import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
test('离线边界服务返回三省多边形', async () => {
  let handler;
  const source = readFileSync(
    new URL('../../scripts/e2e-map-boundary-server.mjs', import.meta.url),
    'utf8',
  ).replace(/import .*?from "node:http";/, '');
  runInNewContext(source, {
    createServer: (next) => {
      handler = next;
      return { listen() {}, close() {} };
    },
    process: { on() {} },
  });
  let body;
  handler(
    { method: 'GET', url: '/100000_full.json' },
    {
      writeHead(status) {
        assert.equal(status, 200);
        return this;
      },
      end(value) {
        body = JSON.parse(value);
      },
    },
  );
  assert.equal(body.features.length, 3);
  assert.deepEqual(
    body.features.map((f) => f.properties.name),
    ['广东省', '浙江省', '山东省'],
  );
  for (const feature of body.features) {
    assert.ok(feature.properties.adcode);
    assert.ok(feature.geometry.coordinates[0].every((point) => point[1] >= 18));
  }
  console.log('Offline HTTP map fixture retains named mainland polygons.');
});
