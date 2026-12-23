import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import {
  assertDesktopLayoutHealth,
  getAntdTableRow,
  getAntdTableRows,
  getLedgerTable,
  selectAntdMultiOptions,
} from './antd-helpers';
import { ids, chooseActor, post } from './support/projects';

test('高级筛选与真实 CSV 导出保持一致，重置后恢复其他项目', async ({ page, request }, testInfo) => {
  const prefix = `筛选-${randomUUID()}`;
  async function create(suffix: string, subject: string) {
    return post<{ id: string }>(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `${prefix}-${suffix}`,
      customerName: '筛选验收客户',
      industryCode: 'P07',
      customerNeed: '高级筛选及导出验收',
      totalAmount: '100',
      provinceLeaderUserId: ids.leader,
      cityAccountManagerName: '客户%_经理',
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
      initialProgress: '开始交流',
      nextAction: '核对预算',
      confirmNew: true,
      duplicateReason: '隔离验收项目',
      signingSubjectCode: subject,
      productSupportExpertNames: ['架构%_专家甲', '架构%_专家乙'],
    });
  }
  const targetProject = await create('目标', 'DS_SIGN');
  const otherProject = await create('其他', 'PROVINCE_SIGN');
  const terminated = await create('已结束', 'DS_SIGN');
  const approval = await post<{ id: string }>(
    request,
    ids.reporter,
    `/${terminated.id}/major-changes`,
    {
      changeType: 'TERMINATE',
      initiatorLevel: 'CITY',
      approverId: ids.leader,
      reason: '验收项目列表终止项目筛选',
    },
  );
  await post(request, ids.leader, `/approvals/${approval.id}/decision`, {
    approved: true,
    opinion: '同意终止',
  });

  await page.goto('/opportunities');
  await chooseActor(page, ids.reporter);
  const filters = page.getByTestId('projects-filter-form');
  const ledger = getLedgerTable(page);
  await filters.getByLabel('商机名称', { exact: true }).fill(prefix);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(getAntdTableRows(ledger)).toHaveCount(2);
  await expect(getAntdTableRow(ledger, prefix + '-已结束')).toHaveCount(0);
  await page.getByText('全部阶段', { exact: true }).last().click();
  await expect(page).toHaveURL((url) => url.searchParams.get('stageMode') === 'all');
  await expect(getAntdTableRows(ledger)).toHaveCount(3);
  await expect(getAntdTableRow(ledger, prefix + '-已结束')).toContainText('已终止');
  await expect(page.getByRole('checkbox', { name: '含已终止项目', exact: true })).toHaveCount(0);

  await selectAntdMultiOptions(page, '当前阶段', ['方案交流'], { scope: filters });
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(getAntdTableRows(ledger)).toHaveCount(2);

  await selectAntdMultiOptions(page, '当前阶段', [], { clear: true, scope: filters });
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(getAntdTableRows(ledger)).toHaveCount(3);

  // Expand collapsed FilterForm fields to access 商机负责人
  await filters.getByRole('button', { name: '展开', exact: true }).click();
  await selectAntdMultiOptions(page, '签约主体', ['数科签约'], { scope: filters });
  await filters.getByLabel('商机负责人', { exact: true }).fill('%_专家');
  await filters.getByLabel('商机名称', { exact: true }).fill(prefix);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(getAntdTableRows(ledger)).toHaveCount(2);
  await expect(page.getByTestId(`project-detail-${targetProject.id}`)).toBeVisible();
  await expect(page.getByTestId(`project-detail-${otherProject.id}`)).toHaveCount(0);

  const submitted = page.waitForResponse(
    (response) => response.url().endsWith('/exports') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '按当前条件导出 CSV', exact: true }).click();
  await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
  const response = await submitted;
  expect(response.ok(), await response.text()).toBeTruthy();
  expect(response.request().postDataJSON()).not.toHaveProperty('stage');
  expect(response.request().postDataJSON()).not.toHaveProperty('cityId');
  expect(response.request().postDataJSON()).toHaveProperty('includeTerminated', true);
  expect(response.request().postDataJSON()).toMatchObject({
    stageMode: 'all',
    signingSubjectCodes: ['DS_SIGN'],
    responsiblePersonName: '%_专家',
    projectName: prefix,
  });

  await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 CSV', exact: true }).click();
  const download = await downloading;
  expect(await download.failure()).toBeNull();
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain(`${prefix}-目标`);
  expect(csv).not.toContain(`${prefix}-其他`);
  expect(csv).toContain(`${prefix}-已结束`);
  expect(csv.trim().split(/\r?\n/)).toHaveLength(3);

  await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(page.getByRole('button', { name: '下载 CSV', exact: true })).toHaveCount(0);
  const expand = filters.getByRole('button', { name: '展开', exact: true });
  if (await expand.isVisible()) await expand.click();
  await expect(filters.getByLabel('商机负责人', { exact: true })).toHaveValue('');
  await expect(page.getByTestId(`project-detail-${otherProject.id}`)).toBeVisible();

  // Verify skip link doesn't obstruct inputs and layout is healthy
  expect(
    await page
      .getByRole('link', { name: '跳到主内容', exact: true })
      .evaluate((element) => element.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(0);
  await assertDesktopLayoutHealth(page);
  await page.screenshot({
    path: testInfo.outputPath('advanced-project-filters.png'),
    fullPage: true,
  });
});
