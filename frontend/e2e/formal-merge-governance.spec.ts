import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { accountAction, activeSelectDropdown } from './antd-helpers';
import { chooseActor, ids } from './support/projects';
import { createFormalPair } from './support/formalPair';
import { requiredRevenueFields } from './support/revenue';

test('双选送审、冻结预览、旧号新增计收、刷新回源笔数、撤销和负净额复查', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const prefix = randomUUID();
  const items = await createFormalPair(request, prefix);
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.reporter);
  const row = (value: string) => page.getByRole('row').filter({ hasText: value });
  for (const item of items) await row(item.refNo).getByRole('checkbox').check();
  await page.getByTestId('formal-projects-merge-btn').click();
  const drawer = page.getByTestId('formal-project-merge-drawer');
  await expect(drawer).toContainText('双方均有签约额');
  await expect(drawer).toContainText('生效别号自动路由预览');
  await page.getByTestId('formal-merge-reason-input').fill('去重' + prefix);
  const submitted = page.waitForRequest(
    (r) => r.url().endsWith('/formal-projects/merges') && r.method() === 'POST',
  );
  await page.getByTestId('formal-merge-submit-btn').click();
  const { sourceId } = (await submitted).postDataJSON();
  const source = items.find((item) => item.id === sourceId);
  if (!source) throw new Error('被合并方不在勾选项目中');
  await expect(drawer).toBeHidden();
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/approvals?business=formal');
  const approval = row(prefix);
  await expect(approval.getByTestId('formal-merge-approval-summary')).toContainText(
    '去重' + prefix,
  );
  await approval.getByTestId('formal-approval-detail-btn').click();
  const card = page.getByTestId('formal-approval-merge-preview');
  for (const item of items) await expect(card).toContainText(item.refNo);
  await page.getByTestId('formal-approval-approve-btn').click();
  await expect(card).toBeHidden();
  await page.goto('/projects/merges?keyword=' + prefix);
  await row(prefix).getByTestId('formal-merge-snapshot-btn').click();
  await expect(page.getByTestId('formal-merge-snapshot-drawer')).toContainText(source.refNo);
  const revenue = await request.post('http://127.0.0.1:18080/api/v1/revenue/entries', {
    headers: { 'X-NDI-Actor-Id': ids.admin },
    data: {
      source: {
        ...requiredRevenueFields,
        三化分类: '数字化',
        合同编号: source.refNo,
        项目名称: prefix,
      },
      recognition: {
        amount: '-1.000000000000001',
        reportedProjectName: prefix,
        projectStatus: '实施中',
        integratedProvinceId: ids.province,
      },
    },
  });
  expect(revenue.ok(), await revenue.text()).toBeTruthy();
  await page.getByTestId('formal-merge-snapshot-rollback-btn').click();
  await expect(page.getByTestId('formal-merge-rollback-routed-warning')).toContainText('1 笔');
  await page.getByTestId('formal-merge-rollback-reason-input').fill('回源核验');
  await page.getByTestId('formal-merge-rollback-confirm-btn').click();
  await expect(row(prefix)).toContainText('已撤销');
  await page.goto('/projects/governance?tab=NEGATIVE_NET&keyword=' + source.refNo);
  await expect(page.getByTestId('governance-category-tabs').getByRole('tab')).toHaveCount(4);
  await expect(page.getByTestId('governance-full-backfill-btn')).toBeVisible();
  await expect(row(source.refNo)).toContainText('-0.0001000000000000001');
  await row(source.refNo).getByTestId('governance-recalculate-btn').click();
  await expect(page.getByTestId('governance-action-drawer')).toContainText('-1.000000000000001');
  await page.getByTestId('governance-drawer-submit-btn').click();
  await expect(page.getByText(/异常仍存在/)).toBeVisible();
  await expect(row(source.refNo)).toBeVisible();
});

test('管理员从详情按编号检索并直通合并', async ({ page, request }) => {
  const prefix = randomUUID();
  const [target, source] = await createFormalPair(request, prefix);
  await page.goto('/projects/' + target.id + '?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  await page.getByTestId('formal-project-detail-merge-btn').click();
  const input = page.getByTestId('formal-merge-source-select').getByRole('combobox');
  await input.click();
  const search = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.endsWith('/formal-projects') &&
      new URL(r.url()).searchParams.get('keyword') === source.refNo,
  );
  await input.fill(source.refNo);
  expect((await search).ok()).toBeTruthy();
  const dropdown = await activeSelectDropdown(page, input);
  await dropdown.getByText(source.refNo + '（' + source.refNo + '）', { exact: true }).click();
  await page.getByTestId('formal-merge-reason-input').fill('核对后合并');
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/formal-projects/merges') && r.request().method() === 'POST',
  );
  await page.getByTestId('formal-merge-submit-btn').click();
  expect((await (await response).json()).data.status).toBe('APPLIED');
  await expect(page.getByRole('row').filter({ hasText: prefix })).toHaveCount(1);
});
