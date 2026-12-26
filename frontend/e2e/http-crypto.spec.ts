import { expect, test } from '@playwright/test';

test('普通 HTTP IP 页面的真实浏览器可计算摘要并生成请求编号', async ({ page, request }) => {
  // 仅代理本地工具模块，不访问该示例 IP，也不连接业务接口或数据库。
  await page.route('http://192.0.2.10/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') {
      await route.fulfill({
        contentType: 'text/html',
        body: `<script type="module">import { sha256Hex, requestUuid } from '/src/shared/util/crypto.ts'; window.httpCrypto = {sha256Hex, requestUuid};</script>`,
      });
    } else {
      const response = await request.get(`http://127.0.0.1:15173${url.pathname}${url.search}`);
      await route.fulfill({ response });
    }
  });
  await page.goto('http://192.0.2.10/');
  await page.waitForFunction(() => 'httpCrypto' in window);
  const result = await page.evaluate(() => {
    const helpers = (
      window as unknown as {
        httpCrypto: { sha256Hex: (b: ArrayBuffer) => string; requestUuid: () => string };
      }
    ).httpCrypto;
    return {
      secure: isSecureContext,
      subtle: typeof crypto.subtle,
      digest: helpers.sha256Hex(new TextEncoder().encode('abc').buffer),
      id: helpers.requestUuid(),
    };
  });
  expect(result.secure).toBe(false);
  expect(result.subtle).toBe('undefined');
  expect(result.digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  expect(result.id).toMatch(
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  );
});
