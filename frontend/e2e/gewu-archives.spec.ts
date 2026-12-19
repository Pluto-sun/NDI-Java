import { setAntdUploadFiles } from './antd-helpers';
import { test, expect } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
import { randomUUID } from 'node:crypto';
const root = 'http://127.0.0.1:18080/api/v1/capability/gewu-archives';
const emptyZip = Buffer.from('504b0506000000000000000000000000000000000000', 'hex');
const group = '77777777-7777-4777-8777-777777777777';
test('页面级压缩包待上传、删除、正式上传、权限与带时间戳下载，正常及较窄PC可用', async ({
  page,
  request,
}, info) => {
  await page.goto('/capability/gewu-devices');
  await chooseActor(page, ids.reporter);
  await page.getByRole('button', { name: '上传压缩包', exact: true }).click();
  const modal = page.getByRole('dialog', {
    name: '待解密压缩包上传（不解析 Excel 条目）',
    exact: true,
  });
  await expect(modal).toBeVisible();
  const name = `待解密-${randomUUID()}.zip`;
  await setAntdUploadFiles(modal, [
    { name, mimeType: 'application/zip', buffer: emptyZip },
    { name: '不上传.zip', mimeType: 'application/zip', buffer: emptyZip },
  ]);
  await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(2);
  let response = await request.get(root, { headers: { 'X-NDI-Actor-Id': ids.reporter } });
  expect((await response.json()).data.total).toBe(0);
  await modal.getByRole('button', { name: '移除待上传文件 不上传.zip' }).click();
  await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(1);
  await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
  await page.getByRole('button', { name: '上传压缩包（待上传 1）' }).click();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(modal.getByRole('button', { name: '正式上传', exact: true })).toBeInViewport();
    const box = await modal.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath(`archive-pending-${width}.png`) });
  }
  await modal.getByRole('button', { name: '正式上传', exact: true }).click();
  const table = modal.getByRole('table', { name: '已上传待解密压缩包' });
  const row = table.getByRole('row').filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await row.getByRole('button', { name: '下载', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(
    new RegExp('^\\d{8}_\\d{6}_' + name.replaceAll('.', '\\.') + '$'),
  );
  expect(page.context().pages()).toHaveLength(1);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 1000 });
    await row.getByRole('button', { name: '删除', exact: true }).focus();
    await page.screenshot({ path: info.outputPath(`archive-uploaded-${width}.png`) });
  }
  response = await request.get(root, { headers: { 'X-NDI-Actor-Id': ids.reporter } });
  const uploaded = (await response.json()).data.items[0];
  expect(
    (
      await request.get(root + '/' + uploaded.id + '/download', {
        headers: { 'X-NDI-Actor-Id': ids.leader },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.delete(root + '/' + uploaded.id, { headers: { 'X-NDI-Actor-Id': group } })
    ).status(),
  ).toBe(403);
  const groupList = await request.get(root, { headers: { 'X-NDI-Actor-Id': group } });
  expect(
    (await groupList.json()).data.items.find((f: { id: string }) => f.id === uploaded.id).canDelete,
  ).toBe(false);
  expect(
    (
      await request.get(root + '/' + uploaded.id + '/download', {
        headers: { 'X-NDI-Actor-Id': group },
      })
    ).ok(),
  ).toBeTruthy();
  expect((await request.get(root)).status()).toBe(401);
  await row.getByRole('button', { name: '删除', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: '确认删除压缩包', exact: true });
  await confirmation.getByRole('button', { name: '取消', exact: true }).click();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: '删除', exact: true }).click();
  await confirmation.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(row).toHaveCount(0);
  await setAntdUploadFiles(modal, {
    name: '不允许.xlsx',
    mimeType: 'application/octet-stream',
    buffer: emptyZip,
  });
  await expect(modal.getByRole('alert')).toContainText('仅支持');
  await setAntdUploadFiles(modal, {
    name: '刷新清空.zip',
    mimeType: 'application/zip',
    buffer: emptyZip,
  });
  await page.reload();
  await page.getByRole('button', { name: '上传压缩包', exact: true }).click();
  await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(0);
});
