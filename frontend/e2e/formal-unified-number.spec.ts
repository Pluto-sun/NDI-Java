import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
import { createFormalBatch } from './support/formalPair';
import { activeSelectDropdown } from './antd-helpers';

test('业务编号兜底筛选、补录冲突预填、两源合并与整批撤销', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const prefix = randomUUID();
  const items = await createFormalBatch(request, prefix, true);
  const id = (suffix: string) => items.find((item) => item.refNo === prefix + suffix)?.id;
  await page.goto('/projects?numberStatus=BIZ_FALLBACK&keyword=' + prefix);
  await chooseActor(page, ids.admin);
  const table = page.getByTestId('formal-project-table');
  await expect(table.getByTestId('formal-number-fallback-tag')).toHaveCount(1);
  await expect(table).not.toContainText(prefix + 'B');
  await table.getByRole('button', { name: '详情', exact: true }).click();
  await page.getByTestId('formal-number-edit-btn').click();
  await page.getByTestId('formal-number-input').fill('　' + prefix + 'B ');
  await page.getByTestId('formal-project-submit-btn').click();
  await page.getByTestId('formal-number-merge-btn').click();
  const drawer = page.getByTestId('formal-project-merge-drawer');
  await expect(drawer.getByTestId('formal-merge-target-select')).toContainText(prefix + 'B');
  await expect(drawer.getByTestId('formal-merge-source-select')).toContainText(prefix + 'A');
  const input = drawer.getByTestId('formal-merge-source-select').getByRole('combobox');
  await input.click();
  await input.fill(prefix + 'C');
  await (
    await activeSelectDropdown(page, input)
  )
    .getByText(prefix + 'C（' + prefix + 'C）', { exact: true })
    .click();
  await drawer.getByText('主保留项目', { exact: true }).click();
  await expect(drawer.getByTestId('formal-merge-source-list')).toContainText(prefix + 'C');
  await expect(drawer.getByTestId('formal-merge-adopt-source-name')).toHaveCount(0);
  await drawer.getByTestId('formal-merge-reason-input').fill(prefix);
  const merged = page.waitForResponse('**/formal-projects/merges');
  await drawer.getByTestId('formal-merge-submit-btn').click();
  const response = await merged;
  expect(response.ok()).toBeTruthy();
  const body = response.request().postDataJSON();
  expect(body.targetId).toBe(id('B'));
  expect(body.sourceIds.sort()).toEqual([id('A'), id('C')].sort());
  await expect(drawer).toBeHidden();
  await page.goto('/projects/merges?keyword=' + prefix);
  await expect(page.getByTestId('formal-merge-source-count')).toHaveText('2 个源项目');
  await page.getByTestId('formal-merge-rollback-btn').click();
  await page.getByTestId('formal-merge-rollback-reason-input').fill(prefix);
  const restored = page.waitForResponse('**/formal-projects/merges/*/rollback');
  await page.getByTestId('formal-merge-rollback-confirm-btn').click();
  expect((await (await restored).json()).data.sources).toHaveLength(2);
});
