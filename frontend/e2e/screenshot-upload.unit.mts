import { deleteLiveAgentTokenScreenshot } from '../src/features/capabilities/tokenScreenshot.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareImages, photoRule } from '../src/shared/ui/imageBatch.ts';
import { validateImage } from '../src/features/feedback/rules.ts';

const png = new File(['x'], 'photo.png', { type: 'image/png' });
test('反馈累计计数，整批拒绝混合文件，匿名粘贴补后缀', () => {
  assert.throws(() => prepareImages([png, png], 4, validateImage), /最多上传 5/);
  assert.throws(
    () =>
      prepareImages([png, new File(['text'], 'x.txt', { type: 'text/plain' })], 0, validateImage),
    /仅支持/,
  );
  const [named] = prepareImages([new File(['x'], '', { type: 'image/webp' })], 4, validateImage);
  assert.match(named.name, /\.webp$/);
  assert.equal(named.type, 'image/webp');
});
test('设备不限张数，Token 禁止多图及覆盖待传图，大小含边界', () => {
  const device = photoRule(10),
    token = photoRule(20, 1);
  assert.equal(prepareImages([png, png], 10, device).length, 2);
  assert.throws(() => prepareImages([png, png], 0, token), /1 张/);
  assert.throws(() => prepareImages([png], 1, token), /移除/);
  for (const [rule, mb] of [
    [device, 10],
    [token, 20],
  ] as const) {
    const file = { type: 'image/jpeg', size: mb * 1024 * 1024 };
    assert.equal(rule(file, 0), '');
    assert.ok(rule({ ...file, size: file.size + 1 }, 0));
    assert.ok(rule({ ...file, size: 0 }, 0));
    assert.ok(rule({ ...file, type: 'image/webp' }, 0));
  }
});

test('删除锁定原截图，无请求体，409 不重试并保留状态码', async (t) => {
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: { getItem: () => null },
    configurable: true,
  });
  const send = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'CONFLICT', message: '截图已替换' }, { status: 409 }),
  );
  await assert.rejects(deleteLiveAgentTokenScreenshot('agent', 'month', 'old'), { status: 409 });
  assert.equal(send.mock.callCount(), 1);
  const [url, init] = send.mock.calls[0].arguments;
  assert.equal(url, '/api/v1/capability/agents-live/agent/tokens/month/screenshot/old');
  assert.ok(init);
  assert.equal(init.method, 'DELETE');
  assert.equal(init.body, undefined);
});
