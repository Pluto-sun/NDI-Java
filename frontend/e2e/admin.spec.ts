import { expect, test, type Locator } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import {
  accountAction,
  getLedgerTable,
  openColumnSettingsPopover,
  selectAntdOption,
} from './antd-helpers';
import { chooseActor, createProject, get, ids, post } from './support/projects';
import { requiredRevenueFields } from './support/revenue';

const api = 'http://127.0.0.1:18080/api/v1';
const admin = { 'X-NDI-Actor-Id': ids.admin };
const reader = { 'X-NDI-Actor-Id': ids.reporter };
const paths = {
  FORMAL_PROJECTS: '/projects',
  PROJECTS: '/opportunities',
  REVENUE: '/revenue',
  PRODUCTION: '/scheduling',
  BENCHMARKS: '/benchmarks',
  GEWU_DEVICE: '/capability/gewu-devices',
  WANGWU: '/capability/wangwu',
  AGENTS_LIVE: '/capability/agents-live',
  AGENTS_DEVELOPMENT: '/capability/agents-development',
  AGENT_REVIEWS: '/capability/agent-reviews',
} as const;

async function scrollToActions(table: Locator) {
  return table.evaluate((root) => {
    const scroll = Array.from(root.querySelectorAll('div')).find(
      (element) =>
        ['auto', 'scroll'].includes(getComputedStyle(element).overflowX) &&
        element.scrollWidth > element.clientWidth,
    );
    if (!scroll) throw new Error('未找到可横向滚动的表格');
    scroll.scrollLeft = scroll.scrollWidth;
    return scroll.getBoundingClientRect().right;
  });
}

function columns(table: Locator) {
  return table
    .locator('th[data-column-id]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-column-id')));
}

for (const route of ['/admin/backups', '/admin/list-columns']) {
  test(`${route} refresh keeps the current route`, async ({ page }) => {
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('button', { name: '刷新列表', exact: true })).toHaveCount(0);
    const refresh = page.getByRole('button', {
      name: route === '/admin/backups' ? '刷新备份记录' : '刷新配置',
      exact: true,
    });
    if (route === '/admin/list-columns') {
      await expect(page.getByTestId('list-columns-version-tag')).toBeVisible();
      await expect(page.getByTestId('list-columns-refresh-btn')).toHaveAccessibleName('刷新配置');
    } else {
      await expect(page.getByRole('button', { name: '刷新备份记录', exact: true })).toBeVisible();
    }
    const refreshed = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === '/api/v1' + route,
    );
    await refresh.click();
    expect((await refreshed).status()).toBe(200);
    await expect(page).toHaveURL((url) => url.pathname === route);
  });
}

test('账号筛选按角色和省份联动，刷新保留省市，切换清除隐藏条件', async ({ page }) => {
  await page.goto('/admin/accounts');
  await chooseActor(page, ids.admin);
  await page.goto('/admin/accounts?page=2');
  const province = page.getByTestId('admin-accounts-province-select');
  const city = page.getByTestId('admin-accounts-city-select');
  await expect(city).toBeDisabled();
  await selectAntdOption(page, '筛选省份', '广东省');
  await expect(page).toHaveURL((url) => !url.searchParams.has('page'));
  const loaded = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/admin/users' && url.searchParams.has('cityId');
  });
  await selectAntdOption(page, '筛选地市', '广州市');
  const response = await loaded;
  expect(response.status()).toBe(200);
  const request = new URL(response.url());
  const provinceId = request.searchParams.get('provinceId')!;
  const cityId = request.searchParams.get('cityId')!;
  await page.reload();
  await expect(province).toHaveValue(provinceId);
  await expect(city).toHaveValue(cityId);
  await selectAntdOption(page, '筛选省份', '本地演示省');
  await expect(city).toHaveValue('');
  await expect(city.locator('option').filter({ hasText: '广州市' })).toHaveCount(0);
  await expect(page).toHaveURL((url) => !url.searchParams.has('cityId'));
  await selectAntdOption(page, '筛选地市', '本地演示市');
  await selectAntdOption(page, '管理角色', '省分三化负责人');
  await expect(city).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => url.searchParams.has('provinceId') && !url.searchParams.has('cityId'),
  );
  await selectAntdOption(page, '管理角色', '系统管理员');
  await expect(province).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => !url.searchParams.has('provinceId') && !url.searchParams.has('cityId'),
  );
});

test('后台权限恢复取消保留当前角色', async ({ page }) => {
  await page.goto('/admin/permissions');
  await chooseActor(page, ids.admin);
  const role = page.getByRole('option').filter({ hasText: 'CITY_REPORTER' });
  await role.click();
  await page.getByRole('button', { name: '恢复默认', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认恢复默认权限' });
  await expect(dialog.getByRole('button', { name: '确认恢复默认', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(role).toHaveAttribute('aria-selected', 'true');
});

test('普通操作审计含操作人、分页、审批与撤销事实，并支持错误恢复', async ({
  page,
  request,
}, testInfo) => {
  const project = await createProject(request, `审计-${randomUUID()}`);
  for (let index = 0; index < 21; index++)
    await post(request, ids.reporter, `/${project.id}/progress`, {
      progressContent: `审计进展-${index}`,
      nextAction: '继续跟进',
    });
  const submitted = await post<{ id: string }>(
    request,
    ids.reporter,
    `/${project.id}/major-changes`,
    {
      changeType: 'PROJECT_NAME',
      initiatorLevel: 'CITY',
      approverId: ids.leader,
      reason: '核对审计',
      projectName: `待审-${randomUUID()}`,
    },
  );
  await post(request, ids.reporter, `/approvals/${submitted.id}/withdraw`, {});
  const reporter = await get<{ displayName: string }>(request, ids.reporter, '/me');
  await page.goto(`/opportunities/${project.id}`);
  await chooseActor(page, ids.reporter);
  await page.getByRole('tab', { name: '审计记录', exact: true }).click();
  const panel = page.getByLabel('项目操作审计', { exact: true });
  await expect(panel.getByText('项目操作审计', { exact: true })).toBeVisible();
  const pager = panel.getByRole('navigation', { name: '操作审计分页' });
  await expect(pager).toContainText('共 24 条');
  await expect(panel.getByRole('cell', { name: '撤销审批申请', exact: true })).toBeVisible();
  await expect(panel.getByRole('cell', { name: '提交重大变更申请', exact: true })).toBeVisible();
  await expect(panel.getByRole('cell', { name: reporter.displayName, exact: true })).toHaveCount(
    20,
  );
  await pager.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(panel.getByRole('cell', { name: '创建项目', exact: true })).toBeVisible();
  await expect(panel.getByRole('cell', { name: reporter.displayName, exact: true })).toHaveCount(4);
  await page.route(`**/api/v1/projects/${project.id}/operation-audit?*`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: '操作审计暂不可用' }),
    }),
  );
  await pager.getByRole('button', { name: '上一页', exact: true }).click();
  await expect(panel.getByRole('alert')).toContainText('操作审计暂不可用');
  await page.unroute(`**/api/v1/projects/${project.id}/operation-audit?*`);
  await panel.getByRole('button', { name: '重试操作审计', exact: true }).click();
  await expect(panel.getByRole('cell', { name: '撤销审批申请', exact: true })).toBeVisible();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  expect(
    await panel.getByRole('table').evaluate((table) => {
      for (let element: Element | null = table; element; element = element.parentElement) {
        if (element.scrollWidth > element.clientWidth) return false;
        if (element.getAttribute('aria-label') === '项目操作审计') return true;
      }
      return false;
    }),
  ).toBeTruthy();
  await panel.screenshot({ path: testInfo.outputPath('operation-audit.png') });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
});

test('切换本地账号刷新权限快照，并按可访问页或个人设置落地', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin/permissions');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('heading', { name: '系统角色（10）' })).toBeVisible();

  const config = '/api/v1/admin/role-permissions/CITY_REPORTER';
  const options = { headers: { 'X-NDI-Actor-Id': ids.admin } };
  const existing = (await (await page.request.get(config, options)).json()).data;
  expect(existing.permissions).toEqual(
    expect.arrayContaining(['projects:view', 'opportunities:view']),
  );
  const replaced = await page.request.put(config, {
    ...options,
    data: { version: existing.version, permissions: ['production:view'] },
  });
  expect(replaced.ok()).toBeTruthy();
  let version = (await replaced.json()).data.version;
  try {
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await expect(page).toHaveURL(/\/scheduling$/);
    await expect(page.getByRole('heading', { name: '排产计划', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^(?:plus )?新增排产$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '导出', exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('local-actor-first-accessible-page.png') });

    const emptied = await page.request.put(config, {
      ...options,
      data: { version, permissions: [] },
    });
    expect(emptied.ok()).toBeTruthy();
    version = (await emptied.json()).data.version;
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByLabel('姓名', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '角色权限配置' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '排产计划' })).toHaveCount(0);
    const me = await page.request.get('/api/v1/projects/me', {
      headers: { 'X-NDI-Actor-Id': ids.reporter },
    });
    const identity = (await me.json()).data;
    expect(identity.permissions).toEqual([]);
    expect(identity.roleLabels).toEqual(['地市三化负责人']);
    expect(identity.organizationScopeLabel).toBe('本地演示省 / 本地演示市');
    await expect(page.getByTestId('account-tag')).toHaveText([
      '地市三化负责人',
      identity.organizationScopeLabel,
    ]);
    await page.screenshot({ path: testInfo.outputPath('local-actor-empty-permissions.png') });
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('link', { name: '角色权限配置' })).toBeVisible();
  } finally {
    const restored = await page.request.post(config + '/reset', { ...options, data: { version } });
    expect(restored.ok()).toBeTruthy();
  }
});

test('计收列个性化与管理员固定列/全局隐藏跨账号生效，横向滚动保持详情入口', async ({
  page,
  context,
  request,
}, info) => {
  test.setTimeout(90_000);
  const project = '列设置验收-' + randomUUID();
  const created = await request.post(api + '/revenue/entries', {
    headers: admin,
    data: {
      source: {
        ...requiredRevenueFields,
        月账期: '202610',
        项目名称: project,
        合同编号: project,
        三化分类: '数字化',
        条款金额: '800.00',
        '产品本月计收不含税额/标品含税收入': '222.00',
      },
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const route = '/revenue?search=' + encodeURIComponent(project);
  await page.goto(route);
  await chooseActor(page, ids.reporter);
  const table = getLedgerTable(page);
  await expect(table).toBeVisible();
  const settings = page.getByRole('button', { name: '列设置', exact: true });

  let panel = await openColumnSettingsPopover(page);
  const check = (name: string) => panel.getByRole('checkbox', { name, exact: true });
  await expect(check('来源项目')).toBeChecked();
  await expect(check('来源项目')).toBeDisabled();
  await check('三化分类').uncheck();
  await panel.getByRole('button', { name: '省份上移', exact: true }).click();
  await panel.getByRole('button', { name: '省份上移', exact: true }).click();
  await panel.getByRole('button', { name: '应用', exact: true }).click();
  await expect
    .poll(() => columns(table))
    .toEqual([
      'province',
      'fee-month',
      'city',
      'source-project',
      'customer',
      'contract',
      'clause',
      'clause-amount',
      'source-amount',
      'recognized-amount',
      'reported-project',
      'integrated-province',
      'state',
    ]);

  panel = await openColumnSettingsPopover(page);
  await panel.getByRole('button', { name: '恢复默认', exact: true }).click();
  await panel.getByRole('button', { name: '取消', exact: true }).click();
  await expect(table.locator('th[data-column-id="category"]')).toHaveCount(0);

  const management = await context.newPage();
  try {
    await management.goto('/admin/list-columns');
    await chooseActor(management, ids.admin);
    await selectAntdOption(management, management.getByTestId('list-columns-select'), '计收列表');
    const save = management.getByTestId('list-columns-save-btn');
    await expect(management.getByTestId('list-column-visible-source-project')).toBeChecked();
    await expect(management.getByTestId('list-column-visible-source-project')).toBeDisabled();
    await management.getByTestId('list-column-fixed-fee-month').click();
    await management.getByTestId('list-column-fixed-source-project').click();
    await management.getByTestId('list-column-visible-category').click();
    await save.click();
    await expect(management.getByText(/的列配置已保存/)).toBeVisible();
    await management.screenshot({ path: info.outputPath('list-columns-admin.png') });

    await management.goto(route);
    await expect(management.getByRole('checkbox', { name: '选择本页全部记录' })).toBeVisible();
    const adminTable = getLedgerTable(management);
    await expect(adminTable.locator('thead th[data-column-id]').first()).toHaveAttribute(
      'data-column-id',
      'fee-month',
    );
    await expect(adminTable.locator('thead th[data-column-id="category"]')).toHaveCount(0);
    await management.getByRole('button', { name: '导出', exact: true }).click();
    await expect(
      management.getByRole('dialog').getByRole('checkbox', { name: '三化分类' }),
    ).toHaveCount(0);
    await management.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();

    await page.reload();
    panel = await openColumnSettingsPopover(page);
    await expect(check('费用账期')).toBeDisabled();
    await expect(check('来源项目')).toBeChecked();
    await expect(check('来源项目')).toBeDisabled();
    await expect(check('三化分类')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: '来源项目上移', exact: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('list-columns-personal.png') });
    await panel.getByRole('button', { name: '取消', exact: true }).click();
    await expect(table.locator('tbody td[data-column-id="source-project"]').first()).toContainText(
      project,
    );

    await scrollToActions(table);
    await page.screenshot({ path: info.outputPath('list-columns-scrolled.png') });
    await table.getByRole('button', { name: '详情', exact: true }).first().click();
    await expect(page).toHaveURL(/\/revenue\/[a-f0-9-]+/);
    await page.goBack();
    await expect(table.locator('th[data-column-id="fee-month"]')).toBeVisible();

    await management.goto('/admin/list-columns');
    await selectAntdOption(management, management.getByTestId('list-columns-select'), '计收列表');
    await management.getByTestId('list-column-move-up-source-project').click();
    await save.click();
    await expect(management.getByText(/的列配置已保存/)).toBeVisible();
    await page.reload();
    await expect
      .poll(async () => (await columns(table)).slice(0, 2))
      .toEqual(['source-project', 'fee-month']);

    await management.getByTestId('list-columns-reset-default-btn').click();
    await expect(management.getByText(/的列配置已恢复默认/)).toBeVisible();
    await page.reload();
    await expect(settings).toBeEnabled();
    await expect(table.locator('th[data-column-id="category"]')).toBeVisible();
    await expect(table.locator('th[data-column-id="source-project"]')).toBeVisible();

    const forbidden = await request.put(api + '/admin/list-columns/REVENUE', {
      headers: reader,
      data: { fixedFields: ['fee-month'] },
    });
    expect(forbidden.status()).toBe(403);
  } finally {
    await request.post(api + '/admin/list-columns/REVENUE/reset-default', {
      headers: admin,
      data: {},
    });
  }
});

test('十张表使用独立的列偏好，已有偏好容忍失效字段并显示新增列', async ({ page, request }) => {
  test.setTimeout(90_000);
  const response = await request.get(api + '/admin/list-columns', { headers: admin });
  expect(response.ok(), await response.text()).toBe(true);
  const { lists } = (await response.json()).data as {
    lists: {
      id: keyof typeof paths;
      fields: { id: string; label: string }[];
      defaultHiddenFields?: string[];
    }[];
  };
  expect(lists).toHaveLength(10);
  await page.goto('/projects');
  await chooseActor(page, ids.admin);
  for (const { id, fields, defaultHiddenFields = [] } of lists) {
    await page.goto(paths[id]);
    const table = page
      .getByRole('table')
      .filter({ has: page.locator('th[data-column-id]') })
      .first();
    const settings = page.getByRole('button', { name: '列设置', exact: true });
    await expect(settings).toBeEnabled();
    await expect
      .poll(() => columns(table))
      .toEqual(
        fields.map((field) => field.id).filter((fieldId) => !defaultHiddenFields.includes(fieldId)),
      );
  }
  await page.evaluate(
    ({ account }) => {
      localStorage.setItem(
        'ndi.list-columns:' + account + ':REVENUE',
        JSON.stringify({
          order: ['old-column', 'contract', 'contract'],
          hidden: ['old-column', 'category'],
          widths: { 'old-column': 400, contract: 240, 'fee-month': 'bad' },
        }),
      );
    },
    { account: ids.admin },
  );
  await page.goto('/revenue');
  await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeEnabled();
  const table = page
    .getByRole('table')
    .filter({ has: page.locator('th[data-column-id]') })
    .first();
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    'fee-month',
  );
  await expect(table.locator('th[data-column-id="category"]')).toHaveCount(0);
  await expect(table.locator('th[data-column-id="source-project"]')).toBeVisible();
  await expect(table.locator('th[data-column-id="fee-month"]')).toBeVisible();
  await page.goto('/scheduling');
  await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeEnabled();
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    'reviewer',
  );
});

test('较窄 PC 窗口有四列固定时保留滚动区域及两侧功能列', async ({ page, request }, info) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  const fields = ['source-project', 'reported-project', 'source-amount', 'recognized-amount'];
  const url = api + '/admin/list-columns/REVENUE';
  const previous = (
    await (await request.get(api + '/admin/list-columns', { headers: admin })).json()
  ).data.lists.find((item: { id: string }) => item.id === 'REVENUE');
  const saved = await request.put(url, {
    headers: admin,
    data: {
      ...previous,
      fixedFields: fields,
      hiddenFields: [],
      defaultOrder: [
        ...fields,
        ...previous.defaultOrder.filter((id: string) => !fields.includes(id)),
      ],
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  try {
    await page.goto('/revenue');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeEnabled();
    const table = getLedgerTable(page);
    const right = await scrollToActions(table);
    const actionsTh = table.getByRole('columnheader', { name: '操作', exact: true });
    await expect(actionsTh).toHaveCSS('position', 'sticky');
    expect(
      Math.abs((await actionsTh.evaluate((th) => th.getBoundingClientRect().right)) - right),
    ).toBeLessThanOrEqual(3);
    await page.screenshot({ path: info.outputPath('list-columns-1280px.png') });
  } finally {
    await request.post(api + '/admin/list-columns/REVENUE/reset-default', {
      headers: admin,
      data: {},
    });
  }
});
