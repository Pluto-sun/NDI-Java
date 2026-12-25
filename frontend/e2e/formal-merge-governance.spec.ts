import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { accountAction, activeSelectDropdown } from './antd-helpers';
import { chooseActor, ids } from './support/projects';
import { createFormalPair } from './support/formalPair';
import { importWorkbook } from './support/importWorkbook';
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
  const selection = (await submitted).postDataJSON();
  const sourceId = selection.sourceIds?.[0] ?? selection.sourceId;
  const source = items.find((item) => item.id === sourceId);
  if (!source) throw new Error('被合并方不在勾选项目中');
  await expect(drawer).toBeHidden();
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/approvals?sourceType=FORMAL_PROJECT');
  const approval = row(prefix);

  await approval.getByRole('button', { name: '查看详情' }).click();
  const card = page.getByTestId('formal-approval-merge-preview');
  await expect(card).toContainText('去重' + prefix);
  for (const item of items) await expect(card).toContainText(item.refNo);
  await page.getByTestId('approval-drawer-approve-btn').click();
  await page.getByRole('button', { name: '确认通过', exact: true }).click();
  await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
  await expect(card).toBeHidden();
  const maskWarnings: string[] = [];
  page.on('console', (message) => {
    if (/\[antd: Modal\].*maskClosable.*deprecated/.test(message.text())) {
      maskWarnings.push(message.text());
    }
  });
  await page.goto('/projects/merges?keyword=' + prefix);
  const mergeRow = page
    .getByTestId('formal-merges-table')
    .getByRole('row')
    .filter({ hasText: prefix });
  await mergeRow.getByTestId('formal-merge-snapshot-btn').click();
  await expect(page.getByTestId('formal-merge-snapshot-drawer')).toContainText(source.refNo);
  // 手工认定仅允许正数。在另一页导入冲销，保持原快照打开，以验证撤销前重新取数。
  const revenue = await page.context().newPage();
  await revenue.goto('/revenue/import');
  await chooseActor(revenue, ids.admin);
  await revenue.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '旧号冲销.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([
      {
        ...requiredRevenueFields,
        三化分类: '数字化',
        合同编号: source.refNo,
        项目名称: prefix,
        认定金额: '-1.000000000000001',
        通报项目名称: prefix,
        项目状态: '已上线',
        '对应省分（集成）': '本地演示省',
      },
    ]),
  });
  await revenue.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await revenue.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await revenue.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
  await expect(revenue.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  await revenue.close();
  const readProjects = async () => {
    const result = await request.get(
      'http://127.0.0.1:18080/api/v1/formal-projects?keyword=' + prefix,
      {
        headers: { 'X-NDI-Actor-Id': ids.admin },
      },
    );
    expect(result.ok(), await result.text()).toBeTruthy();
    return (await result.json()).data.items as { id: string; revenueTotal: string }[];
  };
  const target = items.find((item) => item.id !== sourceId);
  if (!target) throw new Error('主项目不在勾选项目中');
  const offset = '-0.0001000000000000001';
  expect(await readProjects()).toMatchObject([{ id: target.id, revenueTotal: offset }]);
  await page.getByTestId('formal-merge-snapshot-rollback-btn').click();
  await expect(page.getByTestId('formal-merge-rollback-routed-warning')).toContainText('1 笔');
  await page.locator('.ant-modal-wrap:visible').click({ position: { x: 10, y: 10 } });
  await expect(page.getByTestId('formal-merge-rollback-reason-input')).toBeVisible();
  expect(maskWarnings).toEqual([]);
  await page.getByTestId('formal-merge-rollback-reason-input').fill('回源核验');
  await page.getByTestId('formal-merge-rollback-confirm-btn').click();
  await expect(mergeRow).toContainText('已撤销');
  const restored = await readProjects();
  expect(restored).toHaveLength(2);
  expect(restored.find((item) => item.id === sourceId)?.revenueTotal).toBe(offset);
  expect(restored.find((item) => item.id === target.id)?.revenueTotal).toMatch(/^0(?:\.0+)?$/);
  await page.goto('/projects/governance?tab=NEGATIVE_NET&keyword=' + source.refNo);
  await expect(page.getByTestId('governance-category-tabs').getByRole('tab')).toHaveCount(4);
  await expect(page.getByTestId('governance-full-backfill-btn')).toBeVisible();
  const negativeRow = page
    .getByTestId('governance-negative-table')
    .getByRole('row')
    .filter({ hasText: source.refNo });
  await expect(negativeRow).toContainText('-0.0001000000000000001');
  await negativeRow.getByTestId('governance-recalculate-btn').click();
  await expect(page.getByTestId('governance-action-drawer')).toContainText('-1.000000000000001');
  await page.getByTestId('governance-drawer-submit-btn').click();
  await expect(page.getByText(/异常仍存在/)).toBeVisible();
  await expect(negativeRow).toBeVisible();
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
