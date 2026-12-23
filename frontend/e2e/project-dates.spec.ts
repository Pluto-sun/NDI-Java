import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  fillAntdRangePicker,
  getAntdTableRows,
  getLedgerTable,
} from './antd-helpers';
import { chooseActor, createProject, get, ids } from './support/projects';

test('商机日期范围校验、空结果、恢复当前日期与真实 CSV 下载', async ({
  page,
  request,
}, testInfo) => {
  const name = `日期-${randomUUID()}`;
  const project = await createProject(request, name);
  const detail = await get<{ opportunityDate: string }>(request, ids.reporter, `/${project.id}`);
  expect(detail.opportunityDate).toBeTruthy();
  const day = new Date(detail.opportunityDate).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Shanghai',
  });
  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);

  const filters = page.getByTestId('projects-filter-form');
  await filters.getByLabel('商机名称', { exact: true }).fill(name);
  await filters.getByRole('button', { name: '展开', exact: true }).click();

  const rangeContainer = filters.locator('.ant-picker-range').first();
  await expect(rangeContainer).toBeVisible();
  const start = rangeContainer.locator('input').nth(0);
  const end = rangeContainer.locator('input').nth(1);

  // Empty result for future date range
  await fillAntdRangePicker(page, rangeContainer, '2030-12-01', '2030-12-01');
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(getAntdTableRows(getLedgerTable(page))).toHaveCount(0);

  // Matching result for actual opportunity date
  await fillAntdRangePicker(page, rangeContainer, day, day);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page.getByTestId(`project-detail-${project.id}`)).toBeVisible();
  await expect(page.getByRole('columnheader', { name: '商机日期', exact: true })).toHaveCount(0);

  const submitted = page.waitForResponse(
    (response) => response.url().endsWith('/exports') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '按当前条件导出 CSV', exact: true }).click();
  await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
  const response = await submitted;
  expect(response.ok(), await response.text()).toBeTruthy();
  expect(response.request().postDataJSON()).toMatchObject({
    opportunityDateStart: day,
    opportunityDateEnd: day,
  });

  await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 CSV', exact: true }).click();
  const download = await downloading;
  expect(await download.failure()).toBeNull();
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain(name);
  expect(csv.trim().split(/\r?\n/)).toHaveLength(2);

  await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(start).toHaveValue('');
  await expect(end).toHaveValue('');
  await assertDesktopLayoutHealth(page);
  await page.screenshot({ path: testInfo.outputPath('project-dates.png'), fullPage: true });
});
