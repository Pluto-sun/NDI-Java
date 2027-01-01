import { test, expect } from '@playwright/test';
import { expandSidebarGroup, fillAntdDatePicker, selectAntdOption } from './antd-helpers';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { chooseActor, createProject, get, ids } from './support/projects';
import type { Page } from '../src/shared/api/http';
import type { LogRow } from '../src/features/admin/operationLogs/types';

const route = '/admin/operation-logs';
const api = '/api/v1' + route;
test('普通账号隐藏操作日志且拒绝深链', async ({ page }) => {
  await page.goto('/');
  await chooseActor(page, ids.reporter);
  await page.goto(route);
  await expect(page.getByTestId('app-nav-menu')).toBeVisible();
  await expect(page).not.toHaveURL(/\/admin\/operation-logs/);
  await expect(page.getByTestId('operation-logs-nav-link')).toHaveCount(0);
  await expect(page.getByTestId('operation-logs-table')).toHaveCount(0);
});

test('管理员操作日志组合查询、已应用条件导出、矮屏翻页返回与只读详情', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 850 });
  const headers = { 'X-NDI-Actor-Id': ids.admin };
  const root = 'http://127.0.0.1:18080' + api;
  // 独立运行时通过真实空集导出补足第二页，无需依赖其他旅程。
  const list = async () => {
    const response = await request.get(
      root + '?module=ADMIN&actionType=EXPORT&keyword=导出操作日志',
      { headers },
    );
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data as Page<LogRow>;
  };
  const count = (await list()).totalElements;
  for (let i = Math.min(count, 20); i < 21; i++) {
    expect(
      (await request.get(root + '/export?keyword=no-matching-operation-log', { headers })).ok(),
    ).toBeTruthy();
  }
  const sample = (await list()).items[0];
  const actor = sample.actorLogin || sample.actorName;
  if (!actor) throw new Error('缺少导出操作人快照');
  await page.goto('/');
  await chooseActor(page, ids.admin);
  await expandSidebarGroup(page, '系统管理');
  const control = (name: string) => page.getByTestId('operation-logs-' + name);
  const filters = {
    actor,
    keyword: '导出操作日志',
    module: 'ADMIN',
    actionType: 'EXPORT',
    result: 'SUCCESS',
    allTime: 'true',
  };
  // 路由先于列表更新，旧页也可能恰好有 20 行。
  async function refresh(trigger: () => Promise<unknown>, index = 0, defaults = false) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => {
        const { pathname, searchParams: params } = new URL(r.url());
        if (r.request().method() !== 'GET' || pathname !== api) return false;
        if (params.get('page') !== String(index) || params.get('size') !== '20') return false;
        if (defaults) {
          return (
            params.size === 4 &&
            ['from', 'to'].every((key) => /^\d{4}-\d{2}-\d{2}$/.test(params.get(key) ?? ''))
          );
        }
        const entries = Object.entries(filters);
        return (
          params.size === entries.length + 2 &&
          entries.every(([key, value]) => params.get(key) === value)
        );
      }),
      trigger(),
    ]);
    expect(response.status()).toBe(200);
    const { data } = (await response.json()) as { data: Page<LogRow> };
    expect(data.page).toBe(index);
    expect(data.items.length).toBeGreaterThan(0);
    await expect(control('export-btn')).toBeEnabled();
    await expect(control('row-' + data.items[0].id)).toBeVisible();
    await expect(control('pagination')).toContainText('共 ' + data.totalElements + ' 条');
  }
  await refresh(() => control('nav-link').click(), 0, true);
  const start = page.getByLabel('开始日期', { exact: true });
  const end = page.getByLabel('结束日期', { exact: true });
  await expect(start).toHaveValue(/^[0-9]{4}-/);
  await fillAntdDatePicker(page, start, '');
  await fillAntdDatePicker(page, end, '');
  await control('field-actor').fill(actor);
  await control('field-keyword').fill('导出操作日志');
  await control('toggle-btn').click();
  await selectAntdOption(page, '所属模块', '系统管理');
  await selectAntdOption(page, '操作类型', '导出');
  await selectAntdOption(page, '操作结果', '成功');
  await refresh(() => control('query-btn').click());
  await expect(page).toHaveURL(/allTime=true/);
  const applied = page.url();
  await expect(control('view-btn')).toHaveCount(20);
  const region = control('table-region');
  expect(await region.evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(320);
  expect(
    await region.evaluate((el) =>
      Array.from(el.querySelectorAll('div')).some((node) => {
        if (
          node.scrollWidth <= node.clientWidth ||
          !['auto', 'scroll'].includes(getComputedStyle(node).overflowX)
        )
          return false;
        node.scrollLeft = 100;
        return node.scrollLeft > 0;
      }),
    ),
  ).toBeTruthy();
  await control('view-btn').last().scrollIntoViewIfNeeded();
  await expect(control('view-btn').last()).toBeInViewport();
  const scrollPosition = () =>
    region.evaluate((el) => ({
      top: document.querySelector('#main-content')?.scrollTop,
      left: Math.max(...Array.from(el.querySelectorAll('div'), (node) => node.scrollLeft)),
    }));
  const position = await scrollPosition();
  expect(position.top).toBeGreaterThan(0);
  expect(position.left).toBeGreaterThan(0);
  await control('view-btn').last().click();
  await expect(control('history')).toContainText('导出操作日志');
  await control('cancel-btn').click();
  await expect(control('drawer')).toHaveCount(0);
  expect(await scrollPosition()).toEqual(position);
  await expect(control('pagination-page-2')).toBeVisible();
  await control('pagination').scrollIntoViewIfNeeded();
  await expect(control('pagination')).toBeInViewport();
  expect(await page.locator('#main-content').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await refresh(() => control('pagination-page-2').click(), 1);
  await expect(page).toHaveURL(/page=1/);
  const secondPage = page.url();
  await control('view-btn').first().click();
  await expect(control('current')).toContainText('当前业务详情不可用');
  await expect(control('current-record')).toHaveCount(0);
  await expect(control('detail-json')).toContainText('count');
  await control('cancel-btn').click();
  await expect(control('drawer')).toHaveCount(0);
  await expect(page).toHaveURL(secondPage);
  await expect(control('field-keyword')).toHaveValue(filters.keyword);
  await expect(control('view-btn').first()).toBeVisible();
  await refresh(() => page.goBack());
  await expect(page).toHaveURL(applied);
  await expect(control('field-actor')).toHaveValue(actor);
  await control('view-btn').first().click();
  await expect(control('drawer')).toContainText('CSV_EXPORTED');
  await expect(control('drawer')).toContainText('请求 ID');
  await control('detail-json').scrollIntoViewIfNeeded();
  await expect(control('detail-json')).toBeInViewport();
  await expect(control('detail-json')).toContainText('count');
  await page.mouse.click(100, 200);
  await expect(control('drawer')).toHaveCount(0);
  await control('field-keyword').fill('尚未提交');
  const [download, response] = await Promise.all([
    page.waitForEvent('download'),
    page.waitForResponse((r) => new URL(r.url()).pathname === api + '/export'),
    control('export-btn').click(),
  ]);
  expect(download.suggestedFilename()).toBe('operation-logs.csv');
  expect(await download.failure()).toBeNull();
  expect(Object.fromEntries(new URL(response.url()).searchParams)).toEqual(filters);
  // 服务端在列表加载后达到上限，模拟接口边界验证错误反馈。
  await page.route(
    '**/api/v1/admin/operation-logs/export?**',
    (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        json: { status: 400, code: 'OPERATION_LOG_EXPORT_LIMIT', requestId: 'limit-test' },
      }),
    { times: 1 },
  );
  await control('export-btn').click();
  await expect(page.getByText(/单次最多导出 10,000 条操作日志，请缩小筛选范围/)).toBeVisible();
  await refresh(() => control('reset-btn').click(), 0, true);
  await expect(page).toHaveURL(route);
  await expect(start).toHaveValue(/^[0-9]{4}-/);
  await expect(end).toHaveValue(/^[0-9]{4}-/);
  await expect(control('field-keyword')).toHaveValue('');
});

test('按编号和资源 UUID 查询创建事件，历史与两次修改后的当前商机分区展示，失败可原位重试', async ({
  page,
  request,
}) => {
  const { id } = await createProject(request, '追溯-' + randomUUID());
  const { projectCode, versionNo } = await get<{ projectCode: string; versionNo: number }>(
    request,
    ids.reporter,
    '/' + id,
  );
  let version = versionNo;
  for (const customerNeed of ['首次修改需求', '再次修改需求']) {
    const update = await request.put(
      'http://127.0.0.1:18080/api/v1/opportunities/' + id + '/profile',
      {
        headers: { 'X-NDI-Actor-Id': ids.reporter },
        data: {
          expectedVersion: version,
          customerName: '验收客户',
          industryCode: 'P07',
          customerNeed,
        },
      },
    );
    expect(update.ok(), await update.text()).toBeTruthy();
    version = (await update.json()).data.versionNo;
  }

  await page.goto('/');
  await chooseActor(page, ids.admin);
  await page.goto(route);
  const control = (name: string) => page.getByTestId('operation-logs-' + name);
  await expect(control('export-btn')).toBeEnabled();
  async function search(keyword: string) {
    await control('field-keyword').fill(keyword);
    const [response] = await Promise.all([
      page.waitForResponse((r) => {
        const url = new URL(r.url());
        return url.pathname === api && url.searchParams.get('keyword') === keyword;
      }),
      control('query-btn').click(),
    ]);
    expect(response.ok()).toBeTruthy();
    const data: Page<LogRow> = (await response.json()).data;
    await expect(control('pagination')).toContainText('共 ' + data.totalElements + ' 条');
    await expect(control('export-btn')).toBeEnabled();
    return data.items;
  }
  const created = (await search(projectCode)).find((row) => row.eventType === 'PROJECT_CREATED');
  if (!created) throw new Error('业务编号未命中创建事件');
  expect(created.resourceId).toBe(id);
  expect(created.id).not.toBe(id);
  const row = control('row-' + created.id);
  for (const keyword of ['商机', '创建商机', 'PROJECT_CREATED', id]) {
    expect((await search(keyword)).map((item) => item.id)).toContain(created.id);
    await expect(row).toBeVisible();
  }
  for (const text of ['商机', '创建商机', projectCode, id, created.id]) {
    await expect(row).toContainText(text);
  }
  const view = row.getByTestId('operation-logs-view-btn');
  await expect(view).toHaveAccessibleName('查询');
  await view.click();
  const history = control('history');
  const current = control('current');
  for (const text of ['本次操作记录', '事件 ID', created.id, '业务记录 ID', id, '创建商机']) {
    await expect(history).toContainText(text);
  }
  await expect(control('detail-json')).toContainText(projectCode);
  await expect(history).not.toContainText('再次修改需求');
  await expect(current).toContainText('当前业务详情');
  await expect(control('current-record')).toHaveCount(1);
  await expect(current).toContainText(id);
  await expect(current).toContainText('再次修改需求');
  await control('cancel-btn').click();
  await expect(control('drawer')).toHaveCount(0);

  const [csv] = await Promise.all([page.waitForEvent('download'), control('export-btn').click()]);
  const content = await readFile(await csv.path(), 'utf8');
  for (const value of ['事件 ID', '业务记录 ID', created.id, id, '创建商机', '商机', projectCode]) {
    expect(content).toContain(value);
  }

  // 同一事件依次遇到请求失败、业务回查失败，最后恢复真实响应。
  const detailUrl = '**' + api + '/' + created.id;
  // StrictMode 挂载时可能取消首个请求，按可见失败状态切换故障，避免取消请求消耗模拟次数。
  await page.route(detailUrl, (route) =>
    route.fulfill({ status: 503, json: { status: 503, code: 'UNAVAILABLE' } }),
  );
  await view.click();
  await expect(control('drawer')).toContainText('操作日志详情加载失败');
  await page.unroute(detailUrl);
  await page.route(
    detailUrl,
    async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        response,
        json: { ...body, data: { ...body.data, lookupFailed: true, currentRecords: [] } },
      });
    },
    { times: 1 },
  );
  await control('retry-btn').click();
  await expect(history).toContainText(projectCode);
  await expect(current).toContainText('当前业务详情加载失败');
  await expect(control('current-record')).toHaveCount(0);
  await control('retry-btn').click();
  await expect(current).toContainText('再次修改需求');
  await expect(control('retry-btn')).toHaveCount(0);
  await expect(history).toContainText(created.id);
});

test('批量事件只列回查可见条目，缺失历史不从当前值补齐', async ({ page }) => {
  const eventId = randomUUID();
  const batchId = randomUUID();
  const visible = [randomUUID(), randomUUID()];
  const row = {
    id: eventId,
    occurredAt: new Date().toISOString(),
    actorName: '验收管理员',
    actorLogin: null,
    actorRoles: null,
    module: 'OPPORTUNITY',
    actionType: 'IMPORT',
    result: 'SUCCESS',
    targetLabel: batchId,
    clientIp: null,
    resourceType: 'PROJECT_IMPORT',
    resourceId: batchId,
    resourceLabel: '商机导入',
    eventType: 'PROJECT_IMPORT_COMPLETED',
    summary: '批量导入 3 条',
    displaySummary: '批量导入 3 条',
  } satisfies LogRow;
  await page.goto('/');
  await chooseActor(page, ids.admin);
  await page.route('**' + api + '?**', (route) =>
    route.fulfill({
      json: {
        code: 'OK',
        data: {
          items: [row],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        },
      },
    }),
  );
  await page.route('**' + api + '/' + eventId, (route) =>
    route.fulfill({
      json: {
        code: 'OK',
        data: {
          ...row,
          requestId: null,
          actorId: null,
          detail: { importedRows: 3, records: visible, before: null },
          currentRecords: visible.map((resourceId) => ({
            resourceType: 'PROJECT',
            resourceId,
            data: { projectName: '现有商机' },
          })),
          lookupFailed: true,
        },
      },
    }),
  );
  await page.goto(route);
  await page.getByTestId('operation-logs-view-btn').click();
  const history = page.getByTestId('operation-logs-history');
  await expect(history).toContainText('批量导入 3 条');
  await expect(page.getByTestId('operation-logs-detail-json')).toContainText('未记录');
  await expect(history).not.toContainText('现有商机');
  const records = page.getByTestId('operation-logs-current-record');
  await expect(records).toHaveCount(2);
  for (const id of visible) {
    await expect(records.filter({ hasText: id })).toContainText('现有商机');
  }
  await expect(page.getByTestId('operation-logs-retry-btn')).toBeVisible();
});
