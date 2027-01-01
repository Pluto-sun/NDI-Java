import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { accountAction, activeSelectDropdown } from './antd-helpers';
import { chooseActor, ids } from './support/projects';
import { createFormalPair, createFormalBatch, workbook } from './support/formalPair';
import { importWorkbook } from './support/importWorkbook';
import { requiredRevenueFields } from './support/revenue';

import { revenueStatuses } from '../src/features/formal-projects/types';

const root = 'http://127.0.0.1:18080/api/v1/formal-projects';
const admin = { 'X-NDI-Actor-Id': ids.admin };
test('正式项目单条审批冻结异省来源，审批后按编号重查', async ({ page, request }) => {
  const headers = { 'X-NDI-Actor-Id': ids.reporter };
  const reference = await request.get(root + '/reference', { headers });
  expect(reference.ok()).toBeTruthy();
  const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
  const source = provinces.find((p) => p.id !== ids.province);
  if (!source) throw new Error('验收库缺少异省来源');
  const refNo = 'FORMAL-' + randomUUID();
  const data = {
    action: 'CREATE',
    refType: 'CONTRACT',
    refNo,
    sourceOrg: '异省来源组织',
    sourceProvince: source.name,
    provinceId: ids.province,
    cityId: ids.city,
    unifiedName: refNo,
    contractAmount: 100,
    products: { gewu: 80 },
  };
  const created = await request.post(root, { headers, data });
  expect(created.ok(), await created.text()).toBeTruthy();
  expect((await created.json()).data.status).toBe('PENDING');
  await page.goto('/approvals?sourceType=FORMAL_PROJECT');
  await chooseActor(page, ids.admin);
  const row = page.getByRole('row').filter({ hasText: refNo });
  await row.getByRole('button', { name: '查看详情' }).click();
  const drawer = page.getByRole('dialog').filter({ hasText: refNo });
  await expect(drawer).toContainText(source.name);
  await expect(drawer).toContainText('异省来源组织');
  await page.getByTestId('approval-drawer-approve-btn').click();
  await page.getByRole('button', { name: '确认通过', exact: true }).click();
  await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
  await expect(row).toHaveCount(0);
  await page.goto('/projects?keyword=' + refNo);
  await page.reload();
  await row.getByRole('button', { name: '详情', exact: true }).click();
  const detail = page.getByTestId('formal-project-detail-drawer');
  await expect(detail).toContainText(source.name);
  await expect(page.getByTestId('formal-project-detail-merge-btn')).toBeEnabled();
  await expect(detail).toContainText('未计收');
  await expect(detail.getByTestId('formal-project-linked-revenue')).toContainText('共 0 条');
  await expect(detail).toContainText('无负向冲销');
  await expect(detail.getByTestId('formal-project-attribution-conflict')).toHaveCount(0);
});

test('正式项目两条导入只生成一单，审批前不可见，审批后整批生效', async ({ page, request }) => {
  const prefix = randomUUID();
  await page.goto('/projects');
  await chooseActor(page, ids.reporter);
  await page.getByRole('link', { name: /项目导入$/ }).click();
  const wizard = page.getByTestId('formal-import');
  await wizard
    .locator('input[type=file]')
    .setInputFiles(await workbook(request, prefix, '本地演示市'));
  await expect(wizard.getByText('校验通过', { exact: true })).toHaveCount(2);
  const response = page.waitForResponse('**/formal-projects/imports/*/confirm');
  await page.getByRole('button', { name: /暂存批次表/ }).click();
  const result = (await (await response).json()).data;
  expect(result).toMatchObject({ status: 'PENDING', affected: 0, skipped: 0 });
  await expect(wizard).toContainText(result.approvalId);
  const list = async () =>
    (await (await request.get(root + '?keyword=' + prefix, { headers: admin })).json()).data;
  expect((await list()).totalElements).toBe(0);
  await page
    .getByRole('dialog', { name: 'Excel 正式项目导入' })
    .getByRole('button', { name: /完\s*成/ })
    .click();
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await page.goto('/approvals?sourceType=FORMAL_PROJECT');
  const row = page.getByTestId('approval-detail-' + result.approvalId);
  await row.click();
  const table = page.getByTestId('approval-detail-drawer');
  for (const suffix of ['A', 'B']) await expect(table).toContainText(prefix + suffix);
  await expect(table).toContainText('新增');
  await page.getByTestId('approval-drawer-approve-btn').click();
  await page.getByRole('button', { name: '确认通过', exact: true }).click();
  await expect(page.getByTestId('approval-detail-drawer')).toBeHidden();
  await expect(row).toHaveCount(0);
  const approved = await list();
  expect(approved.totalElements).toBe(2);
  expect(approved.items).toHaveLength(2);
  for (const item of approved.items) {
    expect(item).toMatchObject({
      revenueStatus: '未计收',
      revenueEntryCount: 0,
      attributionConflict: false,
      autoCreated: false,
    });
  }
});

test('正式项目批量软删只提交勾选项及其版本', async ({ page, request }) => {
  const prefix = randomUUID();
  const items = await createFormalPair(request, prefix);
  const { id, version, refNo } = items[0];
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  const row = page.getByRole('row').filter({ hasText: refNo });
  const statusInput = page.getByRole('combobox', { name: '计收状态' });
  await statusInput.click();
  const dropdown = await activeSelectDropdown(page, statusInput);
  for (const status of revenueStatuses) {
    await expect(
      dropdown.getByText(status, { exact: true }).filter({ visible: true }),
    ).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await row.getByRole('checkbox').check();
  await expect(page.getByTestId('formal-projects-delete-filtered-action')).toBeEnabled();
  await expect(page.getByTestId('formal-projects-merge-btn')).toBeDisabled();
  await page.getByRole('button', { name: /批量软删（免审直通）/ }).click();
  const deletion = page.waitForRequest('**/formal-projects/batch-delete');
  await page
    .getByRole('dialog', { name: '确认批量软删' })
    .getByRole('button', { name: '确认软删' })
    .click();
  expect((await deletion).postDataJSON()).toEqual([{ id, version }]);
  await expect(row).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: items[1].refNo })).toBeVisible();
  expect((await request.get(root + '/' + id, { headers: admin })).status()).toBe(404);
});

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
  await expect(page.getByTestId('formal-projects-delete-filtered-action')).toHaveCount(0);
  await page.getByTestId('formal-projects-merge-btn').click();
  const drawer = page.getByTestId('formal-project-merge-drawer');
  await expect(drawer).toContainText('双方均有签约额');
  await expect(drawer).toContainText('生效别名自动路由预览');
  await page.getByTestId('formal-merge-reason-input').fill('去重' + prefix);
  const submitted = page.waitForRequest(
    (r) => r.url().endsWith('/formal-projects/merges') && r.method() === 'POST',
  );
  await page.getByTestId('formal-merge-submit-btn').click();
  const selection = (await submitted).postDataJSON();
  const sourceId = selection.sourceIds[0];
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
  await page.mouse.click(10, 10);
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
  await page.getByTestId('formal-merge-submit-btn').click();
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

test('/projects saved view, URL history, filters and refresh', async ({ page }, info) => {
  const value = `management-${info.project.name}-${randomUUID().slice(0, 8)}`;
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  const ledger = page.getByTestId('formal-projects-page');
  const tools = ledger.getByRole('group', { name: '列表视图工具', exact: true });
  const filtered = () =>
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/v1/formal-projects' && url.searchParams.get('keyword') === value
      );
    });
  const first = filtered();
  await page.goto(`/projects?keyword=${value}&unknown=ignored`);
  expect((await (await first).json()).data.totalElements).toBe(0);
  await expect(ledger.getByTestId('formal-project-table')).toContainText('暂无数据');
  await expect(tools).toHaveCount(1);
  const warning = tools.getByText('已忽略未知或非法的筛选参数。', { exact: true });
  await expect(warning).toHaveCount(1);
  await expect(warning).toBeVisible();
  await expect(ledger.locator('.ant-card .ant-card')).toHaveCount(0);
  await tools.getByRole('button', { name: '保存视图', exact: true }).click();
  await page.getByRole('textbox', { name: '视图名称' }).fill(value);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  const reload = filtered();
  await page.reload();
  expect((await reload).ok()).toBeTruthy();
  const refresh = filtered();
  await expect(tools.getByRole('button', { name: '刷新列表', exact: true })).toHaveCount(0);
  await page.reload();
  expect((await refresh).ok()).toBeTruthy();
  await expect(page).toHaveURL((url) => url.searchParams.get('keyword') === value);
  await expect(tools.locator('.ant-tag')).toHaveCount(0);
  await expect(tools.getByRole('button', { name: '清空筛选' })).toHaveCount(0);
  await ledger.getByTestId('filter-reset-btn').click();
  const cleared = (url: URL) => !url.searchParams.has('keyword');
  await expect(page).toHaveURL(cleared);
  await tools.getByRole('combobox', { name: '保存的视图', exact: true }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    (url) => url.searchParams.get('keyword') === value && !url.searchParams.has('page'),
  );
  await tools.getByRole('button', { name: '删除视图', exact: true }).click();
  await page.goBack();
  await expect(page).toHaveURL(cleared);
  await page.goForward();
  await expect(page).toHaveURL((url) => url.searchParams.get('keyword') === value);
});

const filtered = 'formal-projects-delete-filtered';

test('正式项目按已应用筛选强确认软删后刷新列表，1440×850 跨页', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const prefix = randomUUID();
  await createFormalBatch(request, prefix, false, 21);
  await page.goto('/projects?size=20&keyword=' + prefix);
  await chooseActor(page, ids.admin);
  const table = page.getByTestId('formal-project-table');
  const rows = table.getByRole('row').filter({ hasText: prefix });
  await expect(rows).toHaveCount(20);
  const content = page.locator('#main-content');
  await expect
    .poll(() =>
      table.getByRole('table').evaluate((el) => {
        for (
          let parent = el.parentElement;
          parent && parent.id !== 'main-content';
          parent = parent.parentElement
        ) {
          if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowX)) {
            parent.scrollLeft = parent.scrollWidth;
            if (parent.scrollLeft > 0) return parent.scrollLeft;
          }
        }
        return 0;
      }),
    )
    .toBeGreaterThan(0);
  await content.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const next = page.getByTestId('ledger-pagination-next');
  await expect(next).toBeInViewport();
  await next.click();
  await expect(rows).toHaveCount(1);
  await rows.getByRole('checkbox').check();
  await page.getByTestId('filter-field-keyword').fill('尚未应用');
  const action = page.getByTestId(filtered + '-action');
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport({ ratio: 1 });
  await action.click();
  const dialog = page.getByTestId(filtered + '-modal');
  await expect(dialog).toContainText('共命中 21 条');
  await expect(dialog).toContainText(prefix);
  await expect(dialog).toContainText('预检有效期为 5 分钟');
  const submit = dialog.getByRole('button', { name: '确认删除' });
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(submit).toBeDisabled();
  const input = dialog.getByTestId(filtered + '-confirmation');
  await input.fill('确认删除!');
  await expect(submit).toBeDisabled();
  await input.fill('确认删除');
  const refresh = page.waitForResponse('**/formal-projects/national-kpis');
  await submit.click();
  await expect(page.getByText('已软删 21 条正式项目')).toBeVisible();
  await expect(dialog).toBeHidden();
  expect((await refresh).ok()).toBeTruthy();
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(page.getByTestId('ledger-pagination')).toContainText('共 0 条');
  await expect(rows).toHaveCount(0);
  await expect(page.getByTestId('formal-projects-merge-btn')).toHaveCount(0);
  const remaining = await request.get(root + '?keyword=' + prefix, { headers: admin });
  expect((await remaining.json()).data.totalElements).toBe(0);
});

test('正式项目筛选删除遇在途审批整批阻断', async ({ page, request }) => {
  const prefix = randomUUID();
  const [target, source] = await createFormalBatch(request, prefix, false, 3);
  const pending = await request.post(root + '/merges', {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
    data: {
      targetId: target.id,
      sourceIds: [source.id],
      adoptSourceName: false,
      mergeReason: '同一项目',
    },
  });
  expect((await pending.json()).data.status).toBe('PENDING');
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  await page.getByTestId(filtered + '-action').click();
  const dialog = page.getByTestId(filtered + '-modal');
  await expect(dialog).toContainText('共命中 3 条');
  await expect(dialog).toContainText('整批不可删除');
  await expect(dialog).toContainText('计收完成 0 条，在途审批 2 条');
  await expect(dialog.getByRole('button', { name: '确认删除' })).toBeDisabled();
  await expect(dialog.getByTestId(filtered + '-confirmation')).toHaveCount(0);
  await dialog.getByTestId(filtered + '-cancel-btn').click();
  await expect(page.getByRole('row').filter({ hasText: prefix })).toHaveCount(3);
});

test('正式项目筛选删除命中变化后保留弹窗并重新预检', async ({ page, request }) => {
  const prefix = randomUUID();
  await createFormalPair(request, prefix + '1');
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  await page.getByTestId(filtered + '-action').click();
  const dialog = page.getByTestId(filtered + '-modal');
  await expect(dialog).toContainText('共命中 2 条');
  await createFormalPair(request, prefix + '2');
  const input = dialog.getByTestId(filtered + '-confirmation');
  await input.fill('确认删除');
  const conflict = page.waitForResponse('**/formal-projects/delete-filtered?**');
  await dialog.getByRole('button', { name: '确认删除' }).click();
  expect((await conflict).status()).toBe(409);
  await expect(dialog).toContainText('预检已失效或命中记录有变化');
  await dialog.getByRole('button', { name: '重新预检' }).click();
  await expect(dialog).toContainText('共命中 4 条');
  await expect(input).toHaveValue('');
  const submit = dialog.getByRole('button', { name: '确认删除' });
  await expect(submit).toBeDisabled();
  await input.fill('确认删除');
  await submit.click();
  await expect(page.getByText('已软删 4 条正式项目')).toBeVisible();
  await expect(page.getByTestId('ledger-pagination')).toContainText('共 0 条');
});

test('正式项目按四大产品签约额的94%判定计收状态并展示原完成率', async ({ page, request }) => {
  const prefix = 'tax-' + randomUUID();
  const projects = await createFormalBatch(request, prefix, false, 3);
  // 三个项目的四大产品签约额均为 60 万元，门槛为 56.40 万元。
  const cases = [
    ['563949', '部分计收', '94.0%'],
    ['563950', '计收完成', '94.0%'],
    ['570000', '计收完成', '95.0%'],
  ];
  for (const [i, { refNo }] of projects.entries()) {
    const response = await request.post('http://127.0.0.1:18080/api/v1/revenue/entries', {
      headers: admin,
      data: {
        source: {
          ...requiredRevenueFields,
          '业务号码/项目编号': refNo,
          合同编号: refNo,
          项目名称: refNo,
          三化分类: '数字化',
        },
        recognition: {
          amount: cases[i][0],
          reportedProjectName: refNo,
          projectStatus: '已上线',
          integratedProvinceId: ids.province,
        },
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  await page.goto('/projects?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  for (const [i, { refNo }] of projects.entries()) {
    await page.goto('/projects?keyword=' + refNo);
    const row = page.getByRole('row').filter({ hasText: refNo });
    await row.getByRole('button', { name: '详情', exact: true }).click();
    const drawer = page.getByTestId('formal-project-detail-drawer');
    await expect(drawer).toContainText(cases[i][1]);
    await expect(drawer).toContainText(cases[i][2]);
  }
});

test('统一列表撤回正式项目新增后可用同一编号重新送审', async ({ page, request }) => {
  const refNo = 'WD-' + randomUUID();
  const headers = { 'X-NDI-Actor-Id': ids.reporter };
  const reference = await request.get(root + '/reference', { headers });
  const source = (await reference.json()).data.provinces.find(
    (p: { id: string }) => p.id !== ids.province,
  );
  const submit = async () => {
    const created = await request.post(root, {
      headers,
      data: {
        action: 'CREATE',
        refType: 'CONTRACT',
        refNo,
        sourceOrg: '异省组织',
        sourceProvince: source.name,
        provinceId: ids.province,
        cityId: ids.city,
        unifiedName: refNo,
        contractAmount: 100,
        products: { gewu: 80 },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const result = (await created.json()).data;
    expect(result.status).toBe('PENDING');
    return result.approvalId as string;
  };
  const first = await submit();
  const url = '/approvals?view=submitted&sourceType=FORMAL_PROJECT&keyword=' + refNo;
  await page.goto(url);
  await chooseActor(page, ids.reporter);
  await page.goto(url);
  await page.getByTestId('approval-withdraw-' + first).click();
  await page.getByTestId('approval-withdraw-submit-btn').click();
  await expect(page.getByRole('row').filter({ hasText: refNo })).toContainText('已撤销');
  const second = await submit();
  expect(second).not.toBe(first);
  const cleanup = await request.post(
    'http://127.0.0.1:18080/api/v1/approvals/unified/' + second + '/withdraw',
    { headers, data: { sourceType: 'FORMAL_PROJECT' } },
  );
  expect(cleanup.status()).toBe(200);
});

test('正式项目详情关闭、后退保留草稿勾选和滚动，锁名成功才刷新一次，末页删除回退', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const prefix = randomUUID();
  await createFormalBatch(request, prefix, false, 21);
  const api = 'http://127.0.0.1:18080/api/v1';
  const original = await request.get(api + '/list-columns/FORMAL_PROJECTS', { headers: admin });
  expect(original.ok()).toBeTruthy();
  const config = (await original.json()).data;
  const configure = async (sortableFields: string[], version: number) => {
    const result = await request.put(api + '/admin/list-columns/FORMAL_PROJECTS', {
      headers: admin,
      data: { ...config, sortableFields, version },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    return (await result.json()).data.version;
  };
  const version = await configure(
    [...new Set<string>([...config.sortableFields, 'unifiedName'])],
    config.version,
  );
  try {
    const query = '?size=20&page=1&sortField=unifiedName&sortDirection=ASC&keyword=' + prefix;
    await page.goto('/projects' + query);
    await chooseActor(page, ids.admin);
    const table = page.getByTestId('formal-project-table');
    const row = table.getByRole('row').filter({ hasText: prefix });
    await expect(row).toHaveCount(1);
    const applied = page.url();
    const selected = row.getByRole('checkbox');
    await selected.check();
    const draft = page.getByTestId('filter-field-keyword');
    await draft.fill('未提交-' + prefix);
    const open = row.getByRole('button', { name: '详情', exact: true });
    const close = page.getByTestId('formal-project-cancel-btn');
    const edit = page.getByTestId('formal-name-edit');
    const calls: string[] = [];
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname;
      if (
        r.method() === 'GET' &&
        ['/api/v1/formal-projects', '/api/v1/formal-projects/national-kpis'].includes(path)
      )
        calls.push(path);
    });
    const scroll = () =>
      table.getByRole('table').evaluate((el) => {
        for (let p = el.parentElement; p && p.id !== 'main-content'; p = p.parentElement)
          if (
            p.scrollWidth > p.clientWidth &&
            ['auto', 'scroll'].includes(getComputedStyle(p).overflowX)
          )
            return p.scrollLeft;
        return 0;
      });
    await table.getByRole('table').evaluate((el) => {
      for (let p = el.parentElement; p && p.id !== 'main-content'; p = p.parentElement)
        if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX)) p.scrollLeft = 120;
    });
    const left = await scroll();
    expect(left).toBeGreaterThan(0);
    for (const back of [false, true]) {
      await open.click();
      await expect(edit).toBeEnabled();
      expect(calls).toEqual([]);
      await edit.click();
      await page.getByTestId('formal-name-cancel').click();
      await expect(edit).toBeVisible();
      if (back) await page.goBack();
      else await close.click();
      await expect(page).toHaveURL(applied);
      await expect(selected).toBeChecked();
      await expect(draft).toHaveValue('未提交-' + prefix);
      await expect.poll(scroll).toBe(left);
      expect(calls).toEqual([]);
    }
    await open.click();
    await edit.click();
    const input = page.getByTestId('formal-name-input');
    const saved = prefix + 'Z';
    await input.fill(saved);
    const save = page.getByTestId('formal-name-save');
    await page.route(
      '**/formal-projects/*/unified-name',
      (route) => route.fulfill({ status: 409, json: { code: 'CONFLICT', message: '验收冲突' } }),
      { times: 1 },
    );
    const failed = page.waitForResponse(
      (r) => r.url().endsWith('/unified-name') && r.status() === 409,
    );
    await save.click();
    await failed;
    await expect(save).toBeEnabled();
    expect(calls).toEqual([]);
    const refreshed = Promise.all([
      page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/v1/formal-projects' && r.ok(),
      ),
      page.waitForResponse('**/formal-projects/national-kpis'),
    ]);
    await save.click();
    await refreshed;
    await expect(edit).toBeVisible();
    await close.click();
    await expect(row).toContainText(saved);
    await expect(selected).toBeChecked();
    expect(calls.sort()).toEqual([
      '/api/v1/formal-projects',
      '/api/v1/formal-projects/national-kpis',
    ]);
    await page.getByRole('button', { name: /批量软删（免审直通）/ }).click();
    await page.getByRole('button', { name: '确认软删', exact: true }).click();
    await expect(row).toHaveCount(20);
    await expect(page).toHaveURL((url) => Number(url.searchParams.get('page')) === 0);
    await expect(row.getByRole('checkbox', { checked: true })).toHaveCount(0);
  } finally {
    await configure(config.sortableFields, version);
  }
});

test('正式项目冷直达关闭后显示匹配列表，列表与全国指标各请求一次', async ({ page, request }) => {
  const prefix = randomUUID();
  const [target] = await createFormalPair(request, prefix);
  const calls: string[] = [];
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (
      req.method() === 'GET' &&
      ['/api/v1/formal-projects', '/api/v1/formal-projects/national-kpis'].includes(path)
    )
      calls.push(path);
  });
  await page.goto('/projects/' + target.id + '?keyword=' + prefix);
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('dialog')).toContainText(target.refNo);
  await page.getByTestId('formal-project-cancel-btn').click();
  await expect(page).toHaveURL('/projects?keyword=' + prefix);
  await expect(
    page.getByTestId('formal-project-table').getByRole('row').filter({ hasText: target.refNo }),
  ).toBeVisible();
  expect(calls.sort()).toEqual([
    '/api/v1/formal-projects',
    '/api/v1/formal-projects/national-kpis',
  ]);
});
