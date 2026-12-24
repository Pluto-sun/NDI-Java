import { expectLedgerLayout, expectRule } from './support/ledgerLayout';
import { selectAntdMultiOptions } from './antd-helpers';
import { requiredRevenueFields } from './support/revenue';
import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { chooseActor, createProject, ids, post } from './support/projects';

const api = 'http://127.0.0.1:18080/api/v1';
const admin = { 'X-NDI-Actor-Id': ids.admin };
const reporter = { 'X-NDI-Actor-Id': ids.reporter };
type Versioned = { id: string; version: number };

function registers(prefix: string) {
  const location = { provinceId: ids.province, cityId: ids.city };
  return [
    [
      'REVENUE',
      '/revenue/entries',
      {
        source: {
          ...requiredRevenueFields,
          月账期: '202611',
          自然客户名称: '验收客户',
          省份名称: '本地演示省',
          合同编号: prefix,
          条款编号: '1',
          三化分类: '数字化',
          条款金额: '100',
          '产品本月计收不含税额/标品含税收入': '10',
        },
      },
    ],
    [
      'PRODUCTION',
      '/production/plans',
      {
        ...location,
        reviewerName: '验收',
        planMonth: '2026-11',
        projectName: prefix,
        customerName: '验收客户',
        categories: ['GEWU'],
        gewuOrderAmount: '12',
      },
    ],
    [
      'GEWU',
      '/capability/gewu-deployments',
      {
        ...location,
        fields: {
          接口人: '验收',
          客户名称: '验收客户',
          项目名称: prefix,
          制造类型: '流程制造',
          国民经济行业分类: '食品制造业',
          所属行业: '食品',
          部署版本: '1',
          上一周期是否已接设备: '否',
        },
      },
    ],
    [
      'WANGWU',
      '/capability/wangwu',
      {
        provinceId: ids.province,
        fields: {
          接口人: prefix,
          部署地点: '本地',
          具体名称: prefix,
          部署进度: '已部署',
        },
      },
    ],
    [
      'AGENTS_LIVE',
      '/capability/agents-live',
      {
        provinceId: ids.province,
        fields: {
          接口人: prefix,
          省分智能化接口人: prefix,
          环节: '生产制造',
          智能体名称: prefix,
          应用项目名称: prefix,
          最终客户名称: '验收客户',
          智能体功能简述: '验收',
          是否为三方生态迁移: '否',
          是否计收: '未计收',
          是否在计收表中出现: '否',
        },
      },
    ],
    [
      'AGENTS_DEVELOPMENT',
      '/capability/agents-development',
      {
        provinceId: ids.province,
        fields: {
          接口人: prefix,
          智能体名称: prefix,
          应用项目名称: prefix,
        },
      },
    ],
  ] as const;
}

async function create(request: APIRequestContext, path: string, data: unknown): Promise<Versioned> {
  const response = await request.post(api + path, { headers: admin, data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data;
}

test('管理员可批量删除六个台账，非管理员与过期版本被拒绝', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop');
  const first = registers(randomUUID());
  const second = registers(randomUUID());
  for (const [index, [register, path, data]] of first.entries()) {
    const a = await create(request, path, data);
    const b = await create(request, path, second[index][2]);
    const records = [a, b]
      .map(({ id, version }) => ({ id, version }))
      .sort((x, y) => x.id.localeCompare(y.id));
    const endpoint = api + '/admin/record-deletions/' + register;
    expect((await request.post(endpoint, { headers: reporter, data: { records } })).status()).toBe(
      403,
    );
    const stale = [records[0], { ...records[1], version: records[1].version + 1 }];
    const rejected = await request.post(endpoint, { headers: admin, data: { records: stale } });
    expect(rejected.status(), await rejected.text()).toBe(409);
    const accepted = await request.post(endpoint, { headers: admin, data: { records } });
    expect(accepted.ok(), await accepted.text()).toBeTruthy();
    expect((await accepted.json()).data).toBe(2);
    await create(request, path, data);
  }
});

const allRows = (page: Page) => page.getByRole('checkbox', { name: '选择本页全部记录' });
const batchButton = (page: Page, count: number) =>
  page.getByRole('button', { name: count ? `批量删除（${count}）` : '批量删除', exact: true });

async function openConfirmation(page: Page, count: number) {
  await batchButton(page, count).click();
  const dialog = page.getByRole('dialog', { name: '确认批量删除' });
  await expect(dialog).toContainText(`选中的 ${count} 条记录`);
  return dialog.getByRole('button', { name: '确认删除', exact: true });
}

for (const actor of [ids.admin, '55555555-5555-4555-8555-555555555555']) {
  test(`九台账按删除权展示勾选操作 ${actor}`, async ({ page }) => {
    await page.goto('/opportunities');
    await chooseActor(page, actor);
    await expect(page.getByRole('table').first()).toBeVisible();
    for (const url of [
      '/opportunities',
      '/revenue',
      '/scheduling',
      '/capability/gewu',
      '/capability/gewu-devices',
      '/capability/wangwu',
      '/capability/agents-live',
      '/capability/agents-development',
      '/capability/agent-reviews?view=DRAFT',
    ]) {
      await page.goto(url);
      await expect(page.getByRole('table').first()).toBeVisible();
      await expect(page).toHaveURL((u) => u.pathname === url.split('?')[0]);
      const filteredDelete = page.getByRole('button', { name: /删除筛选结果|删除所有筛选后条目/ });
      if (url === '/revenue' && actor === ids.admin) {
        await expect(filteredDelete).toBeVisible();
        await expect(filteredDelete).toHaveAccessibleName('删除筛选结果');
        await expect(filteredDelete).toBeDisabled();
      } else {
        await expect(filteredDelete).toHaveCount(0);
      }
      if (actor === ids.admin) {
        await expect(allRows(page)).toBeVisible();
        await expect(batchButton(page, 0)).toBeDisabled();
        for (const [width, height] of [
          [1280, 850],
          [1440, 850],
          [1440, 1000],
        ]) {
          await page.setViewportSize({ width, height });
          await expectLedgerLayout(page);
        }
        if (url === '/capability/gewu-devices')
          await expectRule(page, '导出范围说明', '包含两端月份及当前筛选，附件不导出');
      } else {
        await expect(allRows(page)).toHaveCount(0);
        await expect(page.getByRole('checkbox', { name: /^选择记录 / })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^批量删除/ })).toHaveCount(0);
      }
    }
    await page.getByRole('tab', { name: '正式评审结果' }).click();
    await expect(page.getByRole('tab', { name: '正式评审结果' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(allRows(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^批量删除/ })).toHaveCount(0);
  });
}

test('排产跨页只删除当前页勾选项且不拉取分页快照', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop');
  const prefix = '跨页删除-' + randomUUID();
  const [, path, input] = registers(prefix)[1];
  const untouched = await create(request, path, { ...input, projectName: randomUUID() });
  for (let i = 0; i < 101; i++) {
    await create(request, path, { ...input, projectName: prefix + '-' + i });
  }
  await page.goto('/scheduling');
  await chooseActor(page, ids.admin);
  await expect(batchButton(page, 0)).toBeDisabled();
  const list = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/v1' + path &&
      new URL(r.url()).searchParams.get('page') === '1' &&
      r.ok(),
  );
  await page.goto('/scheduling?search=' + encodeURIComponent(prefix) + '&page=1');
  const rows: Versioned[] = (await (await list).json()).data.items;
  expect(rows).toHaveLength(20);
  const reads: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/v1' + path) reads.push(r.url());
  });
  await page.getByRole('checkbox', { name: '选择记录 1', exact: true }).check();
  const confirm = await openConfirmation(page, 1);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/record-deletions/PRODUCTION', async (route) => {
    await gate;
    await route.continue();
  });
  const sending = page.waitForRequest('**/api/v1/record-deletions/PRODUCTION');
  await confirm.click();
  const sent = await sending;
  try {
    expect(sent.postDataJSON()).toEqual({
      records: [{ id: rows[0].id, version: rows[0].version }],
    });
    await expect(page.getByRole('dialog', { name: '正在处理' })).toContainText('正在批量删除记录…');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '正在处理' })).toBeVisible();
    expect(reads).toEqual([]);
  } finally {
    release();
  }
  await expect(page.getByRole('status').filter({ hasText: '已删除 1 条记录' })).toBeVisible();
  const remaining = await request.get(api + path + '?search=' + encodeURIComponent(prefix), {
    headers: admin,
  });
  expect((await remaining.json()).data.totalElements).toBe(100);
  expect((await request.get(api + path + '/' + rows[0].id, { headers: admin })).status()).toBe(404);
  for (const item of [untouched, rows[1]])
    expect((await request.get(api + path + '/' + item.id, { headers: admin })).ok()).toBe(true);
});

async function rejectMixedThenDelete(
  page: Page,
  register: string,
  removable: string,
  pending: string,
) {
  const row = (id: string) => page.locator(`tbody tr[data-row-key="${id}"]`);
  await expect(row(removable)).toBeVisible();
  await expect(row(pending)).toBeVisible();
  await allRows(page).check();
  const confirm = await openConfirmation(page, 2);
  const endpoint =
    register === 'PROJECTS'
      ? '**/api/v1/opportunities/batch-delete'
      : '**/api/v1/record-deletions/' + register;
  const result = page.waitForResponse(endpoint);
  await confirm.click();
  const failure = await result;
  expect(failure.status()).toBe(409);
  expect((await failure.json()).code).toBe('BATCH_DELETE_PENDING');
  await expect(page.getByRole('dialog', { name: '确认批量删除' })).toContainText(
    '存在待审批的记录',
  );
  await page
    .getByRole('dialog', { name: '确认批量删除' })
    .getByRole('button', { name: '取消' })
    .click();
  await allRows(page).uncheck();
  await row(removable).getByRole('checkbox').check();
  const accepted = page.waitForRequest(endpoint);
  await (await openConfirmation(page, 1)).click();
  const payload = (await accepted).postDataJSON();
  expect(register === 'PROJECTS' ? payload : payload.records).toEqual([
    expect.objectContaining({ id: removable }),
  ]);
  await expect(page.getByRole('status').filter({ hasText: '已删除 1 条记录' })).toBeVisible();
  await expect(row(removable)).toHaveCount(0);
  await expect(row(pending)).toBeVisible();
}

test('商机与计收混合勾选整批阻断，重新勾选后仅删除可删项', async ({ page, request }) => {
  const prefix = '待审批保留-' + randomUUID();
  const pending = await createProject(request, prefix + '-待审');
  const removable = await createProject(request, prefix + '-可删除');
  await post(request, ids.reporter, `/${pending.id}/major-changes`, {
    changeType: 'PROJECT_NAME',
    initiatorLevel: 'CITY',
    approverId: ids.leader,
    reason: '验证勾选删除阻断待审项目',
    projectName: prefix + '-调整',
  });
  await page.goto('/opportunities?projectName=' + encodeURIComponent(prefix));
  await chooseActor(page, ids.admin);
  await rejectMixedThenDelete(page, 'PROJECTS', removable.id, pending.id);
  expect(
    (await request.get(api + '/opportunities/' + removable.id, { headers: admin })).status(),
  ).toBe(404);
  expect((await request.get(api + '/opportunities/' + pending.id, { headers: admin })).ok()).toBe(
    true,
  );

  const [, path, input] = registers(prefix)[0];
  const pendingRevenue = await create(request, path, input);
  const removableRevenue = await create(request, path, {
    source: { ...input.source, 合同编号: prefix + '-可删除' },
  });
  const otherFeeMonth = await create(request, path, {
    source: { ...input.source, 合同编号: prefix + '-其他费用账期', 费用账期: '2026-10' },
  });
  const requestRecognition = await request.post(
    api + path + '/' + pendingRevenue.id + '/recognition',
    {
      headers: { 'X-NDI-Actor-Id': '55555555-5555-4555-8555-555555555555' },
      data: {
        version: pendingRevenue.version,
        approverId: '77777777-7777-4777-8777-777777777777',
        recognition: {
          amount: '25',
          reportedProjectName: prefix,
          integratedProvinceId: ids.province,
        },
      },
    },
  );
  expect(requestRecognition.ok(), await requestRecognition.text()).toBe(true);
  await page.goto('/revenue?month=2026-09&search=' + encodeURIComponent(prefix));
  await rejectMixedThenDelete(page, 'REVENUE', removableRevenue.id, pendingRevenue.id);
  expect(
    (await request.get(api + path + '/' + removableRevenue.id, { headers: admin })).status(),
  ).toBe(404);
  expect((await request.get(api + path + '/' + pendingRevenue.id, { headers: admin })).ok()).toBe(
    true,
  );
  expect((await request.get(api + path + '/' + otherFeeMonth.id, { headers: admin })).ok()).toBe(
    true,
  );
});

test('四个能力指标列表只删除显式勾选记录', async ({ page, request }) => {
  const prefix = randomUUID();
  const entries = registers(prefix).slice(2);
  const untouched = registers(randomUUID()).slice(2);
  await page.goto('/capability/gewu');
  await chooseActor(page, ids.admin);
  for (const [index, [kind, path, input]] of entries.entries()) {
    const selected = await create(request, path, input);
    const other = await create(request, path, untouched[index][2]);
    const url = kind === 'GEWU' ? '/capability/gewu?search=' : path + '?reviewer=';
    await page.goto(url + prefix);
    await allRows(page).check();
    const outgoing = page.waitForRequest('**/api/v1/record-deletions/' + kind);
    await (await openConfirmation(page, 1)).click();
    expect((await outgoing).postDataJSON()).toEqual({
      records: [{ id: selected.id, version: selected.version }],
    });
    await expect(page.getByRole('status').filter({ hasText: '已删除 1 条记录' })).toBeVisible();
    expect((await request.get(api + path + '/' + other.id, { headers: admin })).ok()).toBe(true);
  }
});

test('管理员勾选并删除，项目标题与阶段切换置于固定栏', async ({ page, request }) => {
  const prefix = randomUUID();
  const [, path, input] = registers(prefix)[3];
  await create(request, path, input);
  await page.goto(`/capability/wangwu?reviewer=${prefix}`);
  await chooseActor(page, ids.admin);
  const header = page.getByRole('banner');
  await expect(header.getByText('工业三化运营管理平台')).toBeVisible();
  await expect(header.getByRole('heading', { name: '万悟部署情况' })).toBeVisible();
  await page.getByRole('checkbox', { name: '选择本页全部记录' }).check();
  await page.getByRole('button', { name: '批量删除（1）' }).click();
  await page
    .getByRole('dialog', { name: '确认批量删除' })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(page.getByRole('status').filter({ hasText: '已删除 1 条记录' })).toBeVisible();
  await expect(page.getByText('当前筛选无匹配')).toBeVisible();
  let releaseProjectQuery = () => {};
  const projectQueryGate = new Promise<void>((resolve) => {
    releaseProjectQuery = resolve;
  });
  await page.route(
    (url) =>
      url.pathname === '/api/v1/opportunities' && url.searchParams.get('stage') === 'BIDDING',
    async (route) => {
      await projectQueryGate;
      await route.continue();
    },
  );
  await page.goto('/opportunities');
  await expect(header.getByRole('heading', { name: '商机列表' })).toBeVisible();
  const filters = page.getByTestId('projects-filter-form');
  await selectAntdMultiOptions(page, '当前阶段', ['招投标'], { scope: filters });
  await filters.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(/stage=BIDDING/);
  const content = page.locator('#main-content');
  await content.evaluate((el) => {
    const spacer = document.createElement('div');
    spacer.style.cssText = 'height:200vh;flex-shrink:0';
    el.append(spacer);
    el.scrollTop = 1500;
  });
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(500);
  releaseProjectQuery();
  // Antd sticky 将同名固定表头与数据表分开渲染，只有数据表包含 tbody。
  const tables = page.getByRole('table', { name: '商机清单', exact: true });
  await expect(tables.filter({ has: page.locator('tbody') })).toBeVisible();
  await expect(tables.filter({ hasNot: page.locator('tbody') })).toBeVisible();
  await expect(
    content
      .locator('span')
      .filter({ hasText: /^共\s*\d+\s*条商机$/ })
      .first(),
  ).toBeVisible();
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(500);
  await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);

  await page.goto('/workbench');
  const cockpit = page.getByTestId('project-dashboard');
  const title = cockpit.getByRole('heading', { name: /商机驾驶舱/ });
  const tab = cockpit
    .getByRole('tablist', { name: '商机阶段切换' })
    .getByRole('tab', { name: '招投标' });
  await expect(title).toBeVisible();
  const position = await title.boundingBox();
  const stagePosition = await tab.boundingBox();
  await tab.click();
  await expect(page).toHaveURL(/stage=BIDDING/);
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(title).toContainText('招投标');
  await page.mouse.wheel(0, 1500);
  await expect.poll(async () => (await title.boundingBox())?.y).toBe(position?.y);
  await expect.poll(async () => (await tab.boundingBox())?.y).toBe(stagePosition?.y);
});
