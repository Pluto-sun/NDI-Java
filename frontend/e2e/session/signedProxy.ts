import { expect, type Browser } from '@playwright/test';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { closeEntries, entries, startEntries } from './fileEntries';

// 仅针对 run-project-e2e 的隔离 MinIO。构造短期夹具，避免等待业务链接自然到期。
function presign(method: 'PUT' | 'GET', path: string, host = '127.0.0.1:19000', age = 0) {
  const date = new Date(Date.now() - age).toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = date.slice(0, 8);
  const scope = day + '/us-east-1/s3/aws4_request';
  const query = [
    'X-Amz-Algorithm=AWS4-HMAC-SHA256',
    'X-Amz-Credential=' + encodeURIComponent('ndi_e2e_admin/' + scope),
    'X-Amz-Date=' + date,
    'X-Amz-Expires=120',
    'X-Amz-SignedHeaders=host',
  ].join('&');
  const canonical = [method, path, query, 'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join(
    '\n',
  );
  const digest = createHash('sha256').update(canonical).digest('hex');
  const key = [day, 'us-east-1', 's3', 'aws4_request'].reduce<Buffer>(
    (previous, part) => createHmac('sha256', previous).update(part).digest(),
    Buffer.from('AWS4ndi_e2e_minio_password'),
  );
  const signature = createHmac('sha256', key)
    .update(['AWS4-HMAC-SHA256', date, scope, digest].join('\n'))
    .digest('hex');
  return path + '?' + query + '&X-Amz-Signature=' + signature;
}

export async function signedProxy({ browser }: { browser: Browser }) {
  const context = await browser.newContext();
  try {
    await startEntries();
    const base = '/ndi-documents/staging/' + randomUUID() + '/';
    const large = base + 'large.bin';
    const bytes = Buffer.alloc(26 * 1024 * 1024, 42);
    const put = await context.request.put(entries[0] + presign('PUT', large), { data: bytes });
    expect(put.status()).toBe(200);
    const range = await context.request.get(entries[1] + presign('GET', large), {
      headers: { Range: 'bytes=-8' },
    });
    expect(range.status()).toBe(206);
    expect(await range.body()).toEqual(bytes.subarray(-8));

    const path = base + encodeURIComponent('预览 + 设备.png');
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9S8AAAAASUVORK5CYII=',
      'base64',
    );
    const image = await context.request.put(entries[1] + presign('PUT', path), {
      headers: { 'Content-Type': 'image/png' },
      data: png,
    });
    expect(image.status()).toBe(200);
    const link = presign('GET', path);
    const page = await context.newPage();
    await page.goto(entries[0] + '/login');
    const opened = context.waitForEvent('page');
    await page.evaluate((url) => window.open(url, '_blank', 'noopener,noreferrer'), link);
    const preview = await opened;
    await expect(preview.locator('img')).toHaveJSProperty('naturalWidth', 1);
    const response = await context.request.get(entries[1] + link);
    expect(await response.body()).toEqual(png);
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(response.headers()['referrer-policy']).toBe('no-referrer');
    expect(response.headers()['content-security-policy']).toContain("default-src 'none'");
    const expired = await context.request.get(entries[0] + presign('GET', path, undefined, 300000));
    expect(expired.status()).toBe(403);
    expect(await expired.text()).toMatch(/expired/i);
    const wrong = await context.request.get(entries[1] + presign('GET', path, '127.0.0.1:16174'));
    expect(wrong.status()).toBe(403);
    expect((await context.request.get(entries[0] + path)).status()).toBeGreaterThanOrEqual(400);
  } finally {
    await context.close();
    await closeEntries();
  }
}
