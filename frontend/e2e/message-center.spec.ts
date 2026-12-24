import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { selectAntdOption } from './antd-helpers';
import { chooseActor, createProject, ids, post } from './support/projects';

test('审批与消息统一列表按来源筛选，当前来源刷新保留且没有多个列表堆叠', async ({
  page,
  request,
}, testInfo) => {
  const name = `消息排版-${randomUUID()}`;
  const project = await createProject(request, name);
  await post(request, ids.reporter, `/${project.id}/major-changes`, {
    changeType: 'TOTAL_AMOUNT',
    initiatorLevel: 'CITY',
    approverId: ids.leader,
    reason: '布局验收',
    totalAmount: '120.00',
  });
  await page.goto('/approvals');
  await chooseActor(page, ids.leader);
  await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible();
  for (const [domain, label, key, value] of [
    ['approvals', '计收认定（含来源变更）', 'sourceType', 'REVENUE_RECOGNITION'],
    ['notifications', '计收通知', 'source', 'REVENUE'],
  ]) {
    await page.goto('/' + domain);
    const source = page.getByTestId(domain + '-filter-source');
    await selectAntdOption(page, source, label);
    await page.getByTestId(domain + '-query-btn').click();
    await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
    await page.reload();
    await expect(source).toContainText(label);
    await expect(page.getByTestId(domain + '-page').getByRole('table')).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath(domain + '.png'), fullPage: true });
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});
