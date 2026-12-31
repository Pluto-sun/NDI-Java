import { expandSidebarGroup } from '../antd-helpers';
import { expectRule } from '../support/ledgerLayout';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

export async function backupDownload(
  { page, browser }: { page: Page; browser: Browser },
  testInfo: TestInfo,
) {
  await page.goto('/admin/backups');
  await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '备份管理', exact: true, level: 1 }),
  ).toBeVisible();
  await expectRule(page, '备份刷新规则', '失败不会自动重建');
  const create = page.getByRole('button', { name: /^(?:plus )?创建备份$/ });
  let posts = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/admin/backups') && request.method() === 'POST') posts++;
  });
  const warning = '归档包含敏感业务数据和密码摘要';
  const alerts = page.getByRole('alert');
  await expect(alerts.filter({ hasText: warning })).toBeVisible();
  await create.click();
  await expect(page.getByText(/将读取完整数据库和已完成的正式对象/)).toBeVisible();
  await expect(page.getByRole('heading', { name: '确认创建完整备份', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '取消创建', exact: true }).click();
  expect(posts).toBe(0);
  await create.click();
  const accepted = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/admin/backups') &&
      response.request().method() === 'POST' &&
      response.status() === 202,
  );
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  const task = (await (await accepted).json()).data;
  const row = page.getByRole('listitem').filter({ hasText: task.backupCode });
  await expect(async () => {
    await page.getByTestId('admin-backups-refresh').click();
    await expect(row).toContainText('状态：已完成', { timeout: 1500 });
  }).toPass({ timeout: 30000 });
  const response = await page.request.get(`/api/v1/admin/backups/${task.id}`);
  expect(response.ok()).toBeTruthy();
  const ready = (await response.json()).data;
  expect(ready.sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(ready).not.toHaveProperty('workerToken');
  let downloads = 0;
  page.on('download', () => downloads++);
  const event = page.waitForEvent('download');
  await row.getByRole('button', { name: '下载归档', exact: true }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toBe(`ndi-backup-${task.id}.zip`);
  const path = await download.path();
  expect(path).not.toBeNull();
  expect(
    createHash('sha256')
      .update(await readFile(path!))
      .digest('hex'),
  ).toBe(ready.sha256);
  await page.route(`**/api/v1/admin/backups/${task.id}/download-check`, (route) =>
    route.fulfill({
      status: 410,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'BACKUP_UNAVAILABLE', detail: '归档校验失败，请核查存储' }),
    }),
  );
  await row.getByRole('button', { name: '下载归档', exact: true }).click();
  const failure = alerts.filter({ hasText: '归档校验失败，请核查存储' });
  await expect(failure).toBeVisible();
  expect(downloads).toBe(1);
  await page.unroute(`**/api/v1/admin/backups/${task.id}/download-check`);
  await page.getByRole('button', { name: '刷新备份记录', exact: true }).click();
  await expect(failure).toHaveCount(0);
  await expect(alerts).toHaveCount(1);
  await expect(alerts).toContainText(warning);
  expect(downloads).toBe(1);
  await expect(row).toContainText(ready.sha256);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('backup-completed.png'), fullPage: true });

  const outsider = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
  try {
    expect((await outsider.request.get(`/api/v1/admin/backups/${task.id}/download`)).status()).toBe(
      401,
    );
    const csrf = (await (await outsider.request.get('/api/v1/auth/csrf')).json()).data.token;
    const login = await outsider.request.post('/api/v1/auth/sessions', {
      headers: { 'X-XSRF-TOKEN': csrf },
      data: { loginName: 'e2e_group', password: 'e2e-session-password' },
    });
    expect(login.status()).toBe(201);
    expect((await outsider.request.get('/api/v1/admin/backups')).status()).toBe(403);
    expect((await outsider.request.get(`/api/v1/admin/backups/${task.id}/download`)).status()).toBe(
      403,
    );
    const otherPage = await outsider.newPage();
    await otherPage.goto('/admin/backups');
    await expect(otherPage).toHaveURL(/\/projects$/);
    await expect(
      otherPage.getByRole('heading', { name: '项目列表', exact: true, level: 1 }),
    ).toBeVisible();
    await expandSidebarGroup(otherPage, '个人中心');
    await expect(otherPage.getByRole('link', { name: '备份管理', exact: true })).toHaveCount(0);
  } finally {
    await outsider.close();
  }
}
