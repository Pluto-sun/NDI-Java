import {
  accountAction,
  activeSelectDropdown,
  closeAllOverlays,
  getAntdTableRows,
  selectAntdOption,
} from './antd-helpers';
import { installSyntheticBoundary, verifyRoam } from './support/workbench';
import { pickMonth } from './support/monthPicker';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { ids, chooseActor, get, post } from './support/projects';
import type { ProjectDetail } from '../src/shared/projects/types';

test('四区月份独立，阶段切换保留时间，地图支持缩放和键盘平移', async ({ page }, testInfo) => {
  await installSyntheticBoundary(page);
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('button', { name: '刷新驾驶舱', exact: true })).toBeEnabled();
  const main = page.getByRole('form', { name: '经营总览时间筛选', exact: true });
  const region = page.getByRole('form', { name: '区域时间筛选', exact: true });
  const trend = page.getByRole('form', { name: '趋势时间筛选', exact: true });
  const activity = page.getByRole('form', { name: '近期变动时间筛选', exact: true });
  const original = await activity.getByLabel('变动月份起始', { exact: true }).inputValue();
  if (!original) throw new Error('缺少变动月份起始值');
  const requests: URL[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/workbench/dashboard?')) requests.push(new URL(request.url()));
  });
  await pickMonth(main.getByLabel('所属月份起始', { exact: true }), '2000-01');
  await pickMonth(main.getByLabel('所属月份结束', { exact: true }), '2000-01');
  await main.getByRole('button', { name: '应用月份', exact: true }).click();
  await expect(page.getByTestId('dashboard-kpi').first().getByTestId('reading').first()).toHaveText(
    '0',
  );
  await expect(region.getByLabel('区域月份起始', { exact: true })).toHaveValue(original);
  await expect(trend.getByLabel('趋势月份起始', { exact: true })).toHaveValue(original);
  await expect(activity.getByLabel('变动月份起始', { exact: true })).toHaveValue(original);
  expect(
    requests
      .filter((url) => url.searchParams.get('from') === '2000-01')
      .every((url) => url.searchParams.get('part') === 'OVERVIEW'),
  ).toBeTruthy();
  for (const [form, label, year] of [
    [region, '区域', '2001'],
    [trend, '趋势', '2002'],
  ] as const) {
    await pickMonth(form.getByLabel(`${label}月份起始`, { exact: true }), `${year}-01`);
    await pickMonth(form.getByLabel(`${label}月份结束`, { exact: true }), `${year}-01`);
    await form.getByRole('button', { name: `应用${label}月份`, exact: true }).click();
  }
  await pickMonth(activity.getByLabel('变动月份起始', { exact: true }), '2003-01');
  await pickMonth(activity.getByLabel('变动月份结束', { exact: true }), '2003-01');
  await activity.getByRole('button', { name: '查询变动', exact: true }).click();
  await page
    .getByRole('group', { name: '项目阶段快捷筛选', exact: true })
    .getByRole('button', { name: '招投标', exact: true })
    .click();
  await expect(main.getByLabel('所属月份起始', { exact: true })).toHaveValue('2000-01');
  await expect(region.getByLabel('区域月份起始', { exact: true })).toHaveValue('2001-01');
  await expect(trend.getByLabel('趋势月份起始', { exact: true })).toHaveValue('2002-01');
  await expect(activity.getByLabel('变动月份起始', { exact: true })).toHaveValue('2003-01');
  await expect(page.getByText(/较上期|上期为/)).toHaveCount(0);
  const svg = page.getByRole('group', {
    name: '省分项目分布地图',
    exact: true,
  });
  await expect(
    page.getByTestId('dashboard-map').getByRole('button', { name: /^广东省/ }),
  ).toBeVisible();
  await verifyRoam(page, svg);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({
    path: testInfo.outputPath('independent-dashboard-ranges.png'),
    fullPage: true,
  });
});

test('负责人自由名单在详情弹窗配置职责与账号，省分负责人唯一且允许多人解决方案支撑', async ({
  page,
  request,
}, testInfo) => {
  const project = await post<{ id: string }>(request, ids.reporter, '', {
    provinceId: ids.province,
    cityId: ids.city,
    projectName: `自由人员-${randomUUID()}`,
    customerName: '客户',
    industryCode: 'P07',
    customerNeed: '人员配置验收',
    totalAmount: '100',
    responsiblePersonNames: ['负责人甲', '负责人乙'],
    categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
    initialProgress: '开始交流',
    nextAction: '配置人员',
  });
  await page.goto(`/projects/${project.id}`);
  const reviewer = '55555555-5555-4555-8555-555555555555';
  await chooseActor(page, reviewer);
  await expect(
    page.locator('[aria-label="项目负责人信息"]').getByText('负责人甲', { exact: true }),
  ).toBeVisible();
  const initial = await get<ProjectDetail>(request, ids.reporter, `/${project.id}`);
  expect(
    initial.responsiblePersons.every(
      (person) => person.userId === null && person.responsibility === null,
    ),
  ).toBeTruthy();
  await page.getByRole('button', { name: '配置人员', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '配置项目负责人', exact: true });
  const duty = (index: number) =>
    modal.getByRole('combobox', { name: `负责人 ${index} 项目职责`, exact: true });
  const account = (index: number) =>
    modal.getByRole('combobox', { name: `负责人 ${index} 关联系统账号`, exact: true });
  await selectAntdOption(page, duty(1), '省分负责人', { scope: modal });
  await expect(account(1)).toBeEnabled();
  const users = await get<{ id: string; displayName: string }[]>(
    request,
    reviewer,
    `/${project.id}/people/accounts?keyword=&provinceOnly=false`,
  );
  const accountLabel = (id: string) => {
    const user = users.find((candidate) => candidate.id === id);
    if (!user) throw new Error(`缺少人员账号 ${id}`);
    return `${user.displayName} · ${id.slice(0, 8)}`;
  };
  await selectAntdOption(page, account(1), accountLabel(ids.leader), {
    scope: modal,
    search: ids.leader.slice(0, 8),
  });
  await duty(2).click();
  const duties = await activeSelectDropdown(page, duty(2));
  await expect(
    duties.locator('.ant-select-item-option').filter({ hasText: '省分负责人' }),
  ).toHaveAttribute('aria-disabled', 'true');
  await duty(2).press('Escape');
  await selectAntdOption(page, duty(2), '解决方案支撑', { scope: modal });
  await account(2).click();
  const accounts = await activeSelectDropdown(page, account(2));
  await expect(accounts.getByText(accountLabel(reviewer), { exact: true })).toBeVisible();
  await account(2).fill(ids.admin.slice(0, 8));
  await expect(accounts.locator('.ant-select-item-option')).toHaveCount(0);
  await account(2).press('Escape');
  await selectAntdOption(page, account(2), accountLabel(reviewer), {
    scope: modal,
    search: reviewer.slice(0, 8),
  });
  await modal.getByRole('button', { name: '添加负责人', exact: true }).click();
  await modal.getByRole('textbox', { name: '负责人 3 姓名', exact: true }).fill('负责人丙');
  await selectAntdOption(page, duty(3), '解决方案支撑', { scope: modal });
  await page.screenshot({
    path: testInfo.outputPath('people-configuration-modal.png'),
    fullPage: false,
  });
  await modal.getByRole('button', { name: '保存人员配置', exact: true }).click();
  await expect(modal).toHaveCount(0);
  const configured = await get<ProjectDetail>(request, ids.reporter, `/${project.id}`);
  expect(configured.responsiblePersons).toHaveLength(3);
  expect(
    configured.responsiblePersons.filter((person) => person.responsibility === 'SOLUTION_SUPPORT'),
  ).toHaveLength(2);
  expect(configured.responsiblePersons[0].userId).toBe(ids.leader);
  expect(configured.responsiblePersons[1].userId).toBe(reviewer);
  expect(configured.versionNo).toBeGreaterThan(initial.versionNo);
  await page.getByRole('button', { name: '配置人员', exact: true }).click();
  await modal.getByRole('textbox', { name: '负责人 1 姓名', exact: true }).fill('未保存的名字');
  await modal.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByRole('dialog', { name: '项目详情', exact: true })).toBeVisible();
  expect((await get<ProjectDetail>(request, ids.reporter, `/${project.id}`)).versionNo).toBe(
    configured.versionNo,
  );
});

test('列表详情往返保留已应用条件、第二页及未查询输入草稿', async ({ page, request }) => {
  test.setTimeout(90_000);
  const prefix = `返回-${randomUUID()}`;
  await Promise.all(
    Array.from({ length: 21 }, (_, index) =>
      post(request, ids.reporter, '', {
        provinceId: ids.province,
        cityId: ids.city,
        projectName: `${prefix}-${String(index).padStart(2, '0')}`,
        customerName: '客户',
        industryCode: 'P07',
        customerNeed: '列表返回验收',
        totalAmount: '100',
        responsiblePersonNames: ['返回验收负责人'],
        categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
        initialProgress: '首次交流',
        nextAction: '核对筛选',
        confirmNew: true,
        duplicateReason: '独立分页验收数据',
      }),
    ),
  );
  await page.goto('/projects');
  await chooseActor(page, ids.reporter);
  const filters = page.getByTestId('projects-filter-form');
  await expect(filters.getByRole('button', { name: '查询', exact: true })).toBeEnabled();
  await filters.getByLabel(/^项目名称/).fill(prefix);
  await filters.getByRole('button', { name: '展开', exact: true }).click();
  await expect(page.getByText('更多筛选条件', { exact: true })).toHaveCount(0);
  await filters.getByLabel(/^项目负责人/).fill('返回验收负责人');
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/api/v1/projects' &&
      url.searchParams.get('projectName') === prefix &&
      url.searchParams.get('responsiblePersonName') === '返回验收负责人' &&
      url.searchParams.get('page') === '0'
    );
  });
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  const response = await filtered;
  expect(response.ok()).toBeTruthy();
  const result = (await response.json()).data;
  expect(result.totalElements).toBe(21);
  expect(result.items).toHaveLength(20);
  await expect(page).toHaveURL(new RegExp(`projectName=${encodeURIComponent(prefix)}`));
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '项目清单', exact: true })),
  ).toHaveCount(20);
  await page
    .getByRole('navigation', { name: '项目列表分页' })
    .getByText('2', { exact: true })
    .click();
  await expect(page).toHaveURL(/page=1/);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '项目清单', exact: true })),
  ).toHaveCount(1);
  const appliedUrl = page.url();
  const horizontal = page
    .getByRole('region', { name: '项目清单表格，可横向滚动', exact: true })
    .locator('.ant-table-content, .ant-table-body')
    .first();
  const left = await horizontal.evaluate((el) => {
    el.scrollLeft = 160;
    return el.scrollLeft;
  });
  expect(left).toBeGreaterThan(0);
  await filters.getByLabel(/^项目名称/).fill(`${prefix}-未查询`);
  await page
    .getByRole('table', { name: '项目清单', exact: true })
    .getByRole('button', { name: '详情', exact: true })
    .click();
  await expect(page.getByRole('button', { name: '配置人员', exact: true })).toBeVisible();
  const edit = page.getByRole('button', { name: '编辑普通信息', exact: true });
  await edit.click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
  await expect(edit).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(appliedUrl);
  await expect.poll(() => horizontal.evaluate((el) => el.scrollLeft)).toBe(left);
  const expand = filters.getByRole('button', { name: '展开', exact: true });
  if (await expand.isVisible()) await expand.click();
  await expect(filters.getByLabel(/^项目名称/)).toHaveValue(`${prefix}-未查询`);
  await expect(filters.getByLabel(/^项目负责人/)).toHaveValue('返回验收负责人');
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '项目清单', exact: true })),
  ).toHaveCount(1);
  await page
    .getByRole('table', { name: '项目清单', exact: true })
    .getByRole('button', { name: '详情', exact: true })
    .click();
  await expect(page.getByRole('button', { name: '配置人员', exact: true })).toBeVisible();
  await closeAllOverlays(page);
  await expect(page).toHaveURL(appliedUrl);
  await expect(filters.getByLabel(/^项目名称/)).toHaveValue(`${prefix}-未查询`);
  expect(new URL(page.url()).searchParams.get('projectName')).toBe(
    new URL(appliedUrl).searchParams.get('projectName'),
  );
  await expect(page).toHaveURL(appliedUrl);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '项目清单', exact: true })),
  ).toHaveCount(1);
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).not.toHaveURL(appliedUrl);
  await expect(filters.getByLabel(/^项目名称/)).toHaveValue(`${prefix}-未查询`);
  await expect(
    getAntdTableRows(page.getByRole('table', { name: '项目清单', exact: true })),
  ).toHaveCount(0);
  await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(filters.getByLabel(/^项目名称/)).toHaveValue('');
});

test('相同列表 URL 的草稿按测试账号隔离，重置清除本账号草稿', async ({ page }) => {
  const url = `/projects?projectName=隔离-${randomUUID()}`;
  await page.goto(url);
  await chooseActor(page, ids.reporter);
  const name = page.getByTestId('projects-filter-form').getByLabel(/^项目名称/);
  const applied = new URL(page.url()).searchParams.get('projectName') ?? '';
  await name.fill('账号 A 未查询');
  await page.reload();
  await expect(name).toHaveValue('账号 A 未查询');
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.leader);
  await expect(page.getByTestId('app-account-menu')).toBeVisible();
  await page.goto(url);
  await expect(name).toHaveValue(applied);
  await name.fill('账号 B 未查询');
  await page.reload();
  await expect(name).toHaveValue('账号 B 未查询');
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.reporter);
  await expect(page.getByTestId('app-account-menu')).toBeVisible();
  await page.goto(url);
  await expect(name).toHaveValue('账号 A 未查询');
  await page
    .getByTestId('projects-filter-form')
    .getByRole('button', { name: '重置筛选', exact: true })
    .click();
  await expect(name).toHaveValue('');
  await page.reload();
  await expect(name).toHaveValue('');
});
