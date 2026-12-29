import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestAt } from '../src/shared/api/http.ts';
test('删除图片和意见接受 204 空体', async (t) => {
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: { getItem: () => null },
    configurable: true,
  });
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  assert.equal(
    await requestAt<void>('/api/v1', '/feedback/uploads/id/images/image', { method: 'DELETE' }),
    undefined,
  );
});
import { validateImage, handleBody } from '../src/features/feedback/rules.ts';
test('图片支持 WebP、大小与数量上限', () => {
  const image = { type: 'image/webp', size: 5242880 };
  assert.equal(validateImage(image, 4), '');
  assert.ok(validateImage(image, 5));
  assert.ok(validateImage({ ...image, size: 5242881 }, 0));
  assert.ok(validateImage({ ...image, type: 'image/svg+xml' }, 0));
});
test('行内清空状态省略回复，详情允许清空回复', () => {
  assert.deepEqual(handleBody(5, null), { status: null, versionNo: 5 });
  assert.deepEqual(handleBody(6, 'RESOLVED', ' '), {
    status: 'RESOLVED',
    versionNo: 6,
    adminReply: null,
  });
});
