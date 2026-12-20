import { assertDesktopLayoutHealth, attachAntdConsoleGuard } from './antd-helpers';
import { readFileSync } from 'node:fs';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { chooseActor, ids } from './support/projects';
import type { WangwuOverview } from '../src/features/wangwu-cockpit/api';
const root = 'http://127.0.0.1:18080/api/v1/capability';
const headers = { 'X-NDI-Actor-Id': ids.admin };
async function overview(request: APIRequestContext, actor: string = ids.admin) {
  const response = await request.get(root + '/wangwu-cockpit', {
    headers: { 'X-NDI-Actor-Id': actor },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as WangwuOverview;
}
async function create(
  request: APIRequestContext,
  kind: string,
  provinceId: string,
  fields: Record<string, string>,
  actor: string = ids.admin,
) {
  const response = await request.post(root + '/' + kind, {
    headers: { 'X-NDI-Actor-Id': actor },
    data: { provinceId, fields },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as { id: string };
}
test('真实聚合、权限、独立窗口与正常及较窄 PC 交互', async ({ page, request, context }, info) => {
  await context.route('**/workbench/map/boundaries/100000', (route) =>
    route.fulfill({
      json: JSON.parse(
        readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
      ),
    }),
  );
  const before = await overview(request);
  const reference = await request.get(root + '/agents-live/reference-data', { headers });
  const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
  const other = provinces.find((p) => p.id !== ids.province)!;
  const suffix = Date.now();
  const customer = '万悟验收客户' + suffix;
  const fields = {
    接口人: '验收接口人',
    省分智能化接口人: '验收联系人',
    环节: '运营管理',
    智能体名称: '电力安全培训智能体' + suffix,
    应用项目名称: '验收项目' + suffix,
    最终客户名称: customer,
    智能体功能简述: '培训与运维知识问答',
    是否为三方生态迁移: '否',
    是否计收: '未计收',
    是否在计收表中出现: '否',
  };
  const live = await create(request, 'agents-live', ids.province, fields, ids.reporter);
  const remote = await create(request, 'agents-live', other.id, {
    ...fields,
    智能体名称: '跨省智能体' + suffix,
  });
  const developmentRows: Record<string, string>[] = [
    { 最终客户名称: customer, 状态: '待开发', 环节: '研发设计' },
    { 最终客户名称: customer, 状态: '已完成', 环节: '生产制造' },
    {},
  ];
  for (const fields of developmentRows)
    await create(request, 'agents-development', ids.province, fields, ids.reporter);
  await create(request, 'wangwu', other.id, {
    接口人: '部署接口人',
    部署地点: '企业',
    具体名称: '部署验收' + suffix,
    部署进度: '已部署',
  });
  for (const [id, month, amount] of [
    [live.id, '2026-10', '12.3456'],
    [live.id, '2026-11', '0'],
    [remote.id, '2026-11', '5'],
  ] as const) {
    const response = await request.post(root + '/agents-live/' + id + '/tokens', {
      headers,
      data: { month, amount },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  const after = await overview(request);
  expect(after.agents - before.agents).toBe(5);
  expect(Number(after.tokenAmount) - Number(before.tokenAmount)).toBeCloseTo(17.3456, 4);
  expect(after.components).toBe(0);
  for (const actor of [ids.reporter, ids.leader, '55555555-5555-4555-8555-555555555555']) {
    const scoped = await overview(request, actor);
    expect(scoped.regions.every((p) => p.id === ids.province)).toBeTruthy();
    const visible = scoped.customerTokens.flatMap((c) => c.agents).map((a) => a.id);
    expect(visible).not.toContain(remote.id);
    expect(visible).toContain(live.id);
  }
  expect((await overview(request, '77777777-7777-4777-8777-777777777777')).agents).toBe(
    after.agents,
  );
  const denied = await request.get(root + '/wangwu-cockpit', {
    headers: { 'X-NDI-Actor-Id': '00000000-0000-4000-8000-000000000099' },
  });
  expect([401, 403]).toContain(denied.status());
  await page.goto('/workbench/capability');
  await chooseActor(page, ids.admin);
  const popupEvent = context
    .waitForEvent('page')
    .then((popup) => ({ popup, guard: attachAntdConsoleGuard(popup) }));
  await page.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true }).click();
  const { popup, guard } = await popupEvent;
  await expect(popup.getByRole('heading', { name: '万悟工业智能体平台' })).toBeVisible();
  await expect(popup).toHaveTitle(/万悟能力指标驾驶舱/);
  await expect(popup.getByRole('navigation', { name: '模块导航' })).toHaveCount(0);
  await page.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true }).click();
  expect(context.pages()).toHaveLength(2);
  await expect(popup.getByRole('group', { name: '省分累计 Token 地图' })).toBeVisible();
  await expect(popup.getByTestId('dashboard-map')).toHaveAttribute('data-boundaries', '35');
  await expect(popup.getByTestId('silent-region')).toHaveCount(4);
  await popup.getByRole('link', { name: '跳至客户用量分析' }).focus();
  await popup.keyboard.press('Enter');
  await expect(popup.getByRole('region', { name: '客户累计 Token 使用分析' })).toBeFocused();
  for (const [width, height] of [
    [1440, 1000],
    [1440, 850],
    [1280, 720],
  ]) {
    await popup.setViewportSize({ width, height });
    const board = popup.getByTestId('wangwu-board');
    await assertDesktopLayoutHealth(popup);
    await popup.getByText('深色大屏', { exact: true }).click();
    await expect(popup.getByTestId('cockpit')).toHaveAttribute('data-theme', 'dark');
    await popup.getByText('浅色办公', { exact: true }).click();
    const button = popup.getByRole('button', { name: '展开' + customer, exact: true });
    await button.click();
    await expect(
      popup.getByRole('button', { name: '收起' + customer, exact: true }),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(popup.getByText('电力安全培训智能体' + suffix, { exact: true })).toBeVisible();
    await popup.getByRole('button', { name: '收起' + customer, exact: true }).click();
    await popup.getByRole('button', { name: '刷新数据', exact: true }).click();
    await expect(popup.getByRole('button', { name: '刷新数据', exact: true })).toBeEnabled();
    guard.assertClean();
    const bounds = await board.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(-1);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    await popup.screenshot({ path: info.outputPath('wangwu-' + width + '-' + height + '.png') });
  }
  await popup.reload();
  await expect(popup.getByRole('heading', { name: '万悟工业智能体平台' })).toBeVisible();
  await expect(popup).toHaveTitle(/万悟能力指标驾驶舱/);
  await popup.close();
});
test('加载失败重试、空态及权限失效清除旧数据', async ({ page }) => {
  await page.goto('/workbench/capability');
  await chooseActor(page, ids.admin);
  await page.route('**/api/v1/capability/wangwu-cockpit', (route) =>
    route.fulfill({ status: 503, json: { detail: '暂时不可用' } }),
  );
  await page.goto('/workbench/wangwu');
  await expect(page.getByRole('alert')).toContainText('暂时不可用');
  await page.unroute('**/api/v1/capability/wangwu-cockpit');
  const empty: WangwuOverview = {
    scope: 'CITY',
    generatedAt: new Date().toISOString(),
    agents: 0,
    components: 0,
    tokenAmount: '0',
    customers: 0,
    provinces: 0,
    statuses: ['已上线', '已完成', '开发中', '未填写'].map((name) => ({ name, count: 0 })),
    stages: [],
    regions: [],
    customerTokens: [],
    customerRanking: [],
    quality: {
      missingStatus: 0,
      missingStage: 0,
      missingCustomer: 0,
      pending: 0,
      agentsWithoutTokens: 0,
    },
  };
  await page.route('**/api/v1/capability/wangwu-cockpit', (route) =>
    route.fulfill({ json: { code: 'OK', data: empty } }),
  );
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.getByText('暂无可见的已上线智能体记录')).toBeVisible();
  await page.unroute('**/api/v1/capability/wangwu-cockpit');
  await page.route('**/api/v1/capability/wangwu-cockpit', (route) =>
    route.fulfill({ status: 403, json: { detail: '无读取权限' } }),
  );
  await page.getByRole('button', { name: '刷新数据', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('无读取权限');
  await expect(page.getByRole('region', { name: '能力核心指标' })).toHaveCount(0);
});

test('长客户名单独立滚动、固定表头及地图键盘查看', async ({ page, context }) => {
  await context.route('**/workbench/map/boundaries/100000', (route) =>
    route.fulfill({
      json: JSON.parse(
        readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
      ),
    }),
  );
  await page.goto('/workbench/capability');
  await chooseActor(page, ids.admin);
  const customers = Array.from({ length: 30 }, (_, i) => ({
    name: '布局测试客户' + i + '某某工业互联网应用与智能制造研究有限公司',
    count: 1,
    amount: '1',
    agents: [
      {
        id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'),
        name: '布局测试智能体' + i,
        stage: '运营管理',
        amount: '1',
        tokenRecords: 1,
      },
    ],
  }));
  const fixture: WangwuOverview = {
    scope: 'NATIONAL',
    generatedAt: new Date().toISOString(),
    agents: 30,
    components: 0,
    tokenAmount: '30',
    customers: 30,
    provinces: 1,
    statuses: ['已上线', '已完成', '开发中', '未填写'].map((name, i) => ({
      name,
      count: i ? 0 : 30,
    })),
    stages: [{ name: '运营管理', live: 30, completed: 0, developing: 0, unspecified: 0 }],
    regions: [
      { id: ids.province, name: '广东省', adcode: '440000', amount: '30', tokenRecords: 30 },
    ],
    customerTokens: customers,
    customerRanking: customers.map((c) => ({ name: c.name, count: 1 })),
    quality: {
      missingStatus: 0,
      missingStage: 0,
      missingCustomer: 0,
      pending: 0,
      agentsWithoutTokens: 0,
    },
  };
  await page.route('**/api/v1/capability/wangwu-cockpit', (route) =>
    route.fulfill({ json: { code: 'OK', data: fixture } }),
  );
  await page.goto('/workbench/wangwu');
  const province = page
    .getByRole('group', { name: '地图区域' })
    .getByRole('button', { name: '广东省', exact: true });
  await province.focus();
  await expect(page.getByTestId('dashboard-map-readout')).toHaveText('广东省 30 万 Token');
  const scroll = page.getByRole('region', { name: '客户累计 Token 使用分析' });
  const last = customers.at(-1)!;
  const button = page.getByRole('button', { name: '展开' + last.name, exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '收起' + last.name, exact: true })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const metrics = page.getByRole('region', { name: '能力核心指标' });
  await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(4);
  for (const label of ['智能体总数', '累计 Token 总量', '服务客户数', '参与省份数'])
    await expect(metrics.getByRole('heading', { name: label, exact: true })).toBeVisible();
  await expect(metrics.getByRole('link')).toHaveCount(0);
  await expect(metrics.getByRole('button')).toHaveCount(0);
  await expect(metrics.locator('[tabindex], [role=button], [onclick]')).toHaveCount(0);
  await metrics.scrollIntoViewIfNeeded();
  await expect(metrics).toBeInViewport();
  await assertDesktopLayoutHealth(page);
});
