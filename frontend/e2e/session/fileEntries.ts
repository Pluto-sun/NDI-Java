import { setAntdUploadFiles } from '../antd-helpers';
import { expect, type Browser, type TestInfo } from '@playwright/test';
import { createServer, request as proxyRequest, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';

export const entries = ['http://127.0.0.1:16173', 'http://127.0.0.1:16174'];
const servers: Server[] = [];
// 隔离夹具模拟两套同源入口；生产由 Nginx 转发，凭据不转发给对象存储。
export async function startEntries() {
  for (const entry of entries) {
    const server = createServer((req, res) => {
      // 两个入口共用 Vite 的桶代理，覆盖真实的 Host 改写和请求头过滤。
      const target = req.url?.startsWith('/api/')
        ? 18080
        : process.env.NDI_E2E_NGINX === '1' && req.url?.startsWith('/ndi-documents/')
          ? 19173
          : 15173;
      const headers = { ...req.headers, 'x-forwarded-proto': 'http' };
      const upstream = proxyRequest(
        { hostname: '127.0.0.1', port: target, path: req.url, method: req.method, headers },
        (response) => {
          res.writeHead(response.statusCode ?? 502, response.headers);
          response.pipe(res);
        },
      );
      upstream.on('error', () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      req.pipe(upstream);
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(Number(new URL(entry).port), '127.0.0.1', resolve);
    });
    servers.push(server);
  }
}
export async function closeEntries() {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        }),
    ),
  );
}

export async function fileEntries({ browser }: { browser: Browser }, info: TestInfo) {
  try {
    await startEntries();
    await checkEntries(browser, info);
  } finally {
    await closeEntries();
  }
}
async function checkEntries(browser: Browser, info: TestInfo) {
  const name = `双入口-${randomUUID()}.zip`;
  let taskId = '',
    taskVersion = 0;
  const contexts = await Promise.all(
    entries.map((entry) => browser.newContext({ baseURL: entry })),
  );
  try {
    for (const [index, entry] of entries.entries()) {
      const context = contexts[index],
        page = await context.newPage();
      const fileRequests: { url: string; method: string }[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/ndi-documents/'))
          fileRequests.push({ url: r.url(), method: r.method() });
      });
      await page.goto(entry + '/capability/gewu-devices');
      await page.getByLabel('账号', { exact: true }).fill('local_city');
      await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
      const modal = page.getByRole('dialog', {
        name: '待解密压缩包上传（不解析 Excel 条目）',
        exact: true,
      });
      const filename = index === 0 ? name : '内网-' + name;
      await setAntdUploadFiles(modal, {
        name: filename,
        mimeType: 'application/zip',
        buffer: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
      });
      await modal.getByRole('button', { name: '正式上传', exact: true }).click();
      const row = modal.getByRole('row').filter({ has: page.getByText(filename, { exact: true }) });
      await expect(row).toBeVisible();
      const download = page.waitForEvent('download');
      await row.getByRole('button', { name: '下载', exact: true }).click();
      const file = await download;
      expect(file.suggestedFilename()).toContain(filename);
      expect(await file.failure()).toBeNull();
      // Chromium may dispatch attachment downloads without a page request event.
      expect(file.url().startsWith(entry + '/ndi-documents/')).toBeTruthy();
      const signed = new URL(file.url());
      const other = entries[1 - index] + signed.pathname + signed.search;
      const replay = await context.request.get(other);
      expect(replay.status()).toBe(200);
      expect((await replay.body()).subarray(0, 2).toString()).toBe('PK');
      expect(fileRequests.map((r) => r.method)).toContain('PUT');
      expect(
        fileRequests.every(({ url }) => url.startsWith(entry + '/ndi-documents/')),
      ).toBeTruthy();
      await page.setViewportSize({ width: index === 0 ? 1440 : 1120, height: 900 });
      await page.screenshot({ path: info.outputPath(`files-entry-${index + 1}.png`) });
      const listing = await context.request.get(entry + '/api/v1/capability/gewu-archives');
      const id = (await listing.json()).data.items[0].id;
      const anonymous = await browser.newContext();
      try {
        const denied = await anonymous.request.get(
          entry + '/api/v1/capability/gewu-archives/' + id + '/download',
        );
        expect(denied.status()).toBe(401);
      } finally {
        await anonymous.close();
      }
      const hostile = await context.request.get(
        entry + '/api/v1/capability/gewu-archives/' + id + '/download',
        { headers: { Host: 'unregistered.example:16173' } },
      );
      expect(hostile.status()).toBe(403);
      const importRoot = entry + '/api/v1/capability/gewu-deployments';
      const csrf = await context.request.get(entry + '/api/v1/auth/csrf');
      const token = (await csrf.json()).data.token;
      if (index === 0) {
        const template = await context.request.get(importRoot + '/imports/template');
        expect(template.ok()).toBeTruthy();
        const bytes = await template.body();
        expect(bytes.subarray(0, 2).toString()).toBe('PK');
        const upload = await context.request.post(importRoot + '/imports/task', {
          headers: { 'X-XSRF-TOKEN': token },
          multipart: {
            file: {
              name: '双入口模板.xlsx',
              mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              buffer: bytes,
            },
          },
        });
        expect(upload.ok(), await upload.text()).toBeTruthy();
        const task = (await upload.json()).data;
        taskId = task.id;
        taskVersion = task.version;
      } else {
        const resume = await context.request.get(importRoot + '/imports/task');
        expect((await resume.json()).data.id).toBe(taskId);
        const discarded = await context.request.delete(
          importRoot + `/imports/task?expectedTaskId=${taskId}&expectedVersion=${taskVersion}`,
          { headers: { 'X-XSRF-TOKEN': token } },
        );
        expect(discarded.ok(), await discarded.text()).toBeTruthy();
        const exported = await context.request.get(importRoot + '/export');
        expect(exported.ok()).toBeTruthy();
        expect((await exported.body()).subarray(0, 2).toString()).toBe('PK');
      }
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
}
