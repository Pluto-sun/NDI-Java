import { setAntdUploadFiles, accountAction } from '../antd-helpers';
import { test, expect } from '@playwright/test';
import { entries, startEntries, closeEntries } from './fileEntries';

test.use({ baseURL: entries[0] });
test.beforeAll(startEntries);
test.afterAll(closeEntries);

test('退出并重新登录后待上传文件清空，退出期间无法读取上传区', async ({ page }) => {
  await page.goto('/capability/gewu-devices');
  await page.getByLabel('账号', { exact: true }).fill('local_city');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/capability\/gewu-devices$/);
  await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
  const modal = page.getByRole('dialog', {
    name: '待解密压缩包上传（不解析 Excel 条目）',
    exact: true,
  });
  await setAntdUploadFiles(modal, {
    name: '待退出清空.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
  });
  await expect(modal.getByText('待退出清空.zip', { exact: true })).toBeVisible();
  await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
  await page
    .getByRole('dialog', { name: '放弃未保存的修改？', exact: true })
    .getByRole('button', { name: '放弃修改', exact: true })
    .click();
  await expect(modal).toBeHidden();
  await expect(
    page.getByRole('button', { name: /^(?:upload )?上传压缩包（待上传 1）$/ }),
  ).toBeVisible();
  await accountAction(page, '退出登录');
  await page.getByRole('button', { name: '确认退出', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get('/api/v1/capability/gewu-archives')).status()).toBe(401);
  await page.getByLabel('账号', { exact: true }).fill('local_city');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/capability\/gewu-devices$/);
  await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
  await expect(modal.getByRole('region', { name: '待上传文件（0）', exact: true })).toBeVisible();
  await expect(
    modal.getByRole('region', { name: '待上传文件（0）', exact: true }).locator('li'),
  ).toHaveCount(0);
  await setAntdUploadFiles(modal, {
    name: '会话保留.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
  });
  await modal.getByRole('button', { name: '正式上传', exact: true }).click();
  await expect(modal.getByRole('table').getByText('会话保留.zip', { exact: true })).toBeVisible();
  await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
  await accountAction(page, '退出登录');
  await page.getByRole('button', { name: '确认退出', exact: true }).click();
  await page.getByLabel('账号', { exact: true }).fill('local_city');
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
  const row = modal.getByRole('row').filter({ hasText: '会话保留.zip' });
  await expect(row).toBeVisible();
  const download = page.waitForEvent('download');
  await row.getByRole('button', { name: '下载', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^\d{8}_\d{6}_会话保留.zip$/);
  await row.getByRole('button', { name: '删除', exact: true }).click();
  await page
    .getByRole('dialog', { name: '确认删除压缩包', exact: true })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(row).toHaveCount(0);
});
