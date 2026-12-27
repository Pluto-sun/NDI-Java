import { selectAntdOption, selectAntdMultiOptions, resolveAntdSelect } from './antd-helpers';
import { expectDescription } from './support/ledgerLayout';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
import { chooseListOptions, submitRecognition } from './support/listFilters';
import { requiredRevenueFields } from './support/revenue';

const api = 'http://127.0.0.1:18080/api/v1';
const reviewer = '55555555-5555-4555-8555-555555555555';

test('筛选搜索、键盘、独立清空与多值 URL 恢复', async ({ page }, info) => {
  // 在筛选已打开时交付指标，覆盖加载提示被多行阶段卡片替换的布局变化。
  let releaseSummary!: () => void;
  const summaryReady = new Promise<void>((resolve) => {
    releaseSummary = resolve;
  });
  await page.route('**/api/v1/opportunities/national-summary', async (route) => {
    await summaryReady;
    await route.continue();
  });
  await page.goto('/opportunities');
  await chooseActor(page, ids.admin);
  await page.setViewportSize({ width: 1140, height: 800 });
  const filter = page.getByTestId('projects-filter-form');
  await filter.getByRole('button', { name: /展开/ }).click();
  const province = resolveAntdSelect(filter, filter.getByRole('combobox', { name: /^归属省分/ }));
  const search = province.getByRole('combobox');
  await search.click();
  releaseSummary();
  await expect(page.getByTestId('projects-national-kpis')).toBeVisible();
  await search.fill('粤粤');
  await expect(page.getByText('暂无数据', { exact: true }).last()).toBeVisible();
  await search.dispatchEvent('compositionstart', { data: '广' });
  await search.fill('广东');
  await search.dispatchEvent('compositionend', { data: '广东' });
  await search.press('ArrowDown');
  await search.press('Enter');
  await search.press('Escape');
  await expect(province).toContainText('广东省');
  await selectAntdMultiOptions(page, province, ['广东省', '江西省'], { clear: true });
  await expect(resolveAntdSelect(page, '归属地市').getByRole('combobox')).toBeDisabled();
  await chooseListOptions(page, '当前阶段', ['方案交流', '已签约（旧）']);
  await filter.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.getAll('stage').join() === 'SOLUTION_EXCHANGE,LEGACY_SIGNED',
  );
  await page.reload();
  await filter.getByRole('button', { name: /展开/ }).click();
  await expect(province).toContainText('广东省');
  await expect(province).toContainText('江西省');
  await expect(resolveAntdSelect(page, '当前阶段')).toContainText('方案交流');
  await expect(resolveAntdSelect(page, '当前阶段')).toContainText('已签约（旧）');
  await selectAntdMultiOptions(page, province, [], { clear: true });
  await expect(province).not.toContainText(/广东省|江西省/);
  await expect(resolveAntdSelect(page, '当前阶段')).toContainText('方案交流');
  await page.screenshot({ path: info.outputPath('multiselect-desktop.png') });
  for (const [path, label, value, param, expected] of [
    ['/scheduling', '排产月份', '2026-10', 'month', '2026-10'],
    ['/capability/gewu', '上一周期设备接入', '是', 'connected', '是'],
    ['/capability/wangwu', '部署进度', '已部署', 'progress', '已部署'],
    ['/capability/agents-live', '省分', '广东省', 'provinceId', ''],
    ['/capability/agents-development', '省分', '江西省', 'provinceId', ''],
  ]) {
    await page.goto(path);
    if (path.startsWith('/capability/')) await selectAntdMultiOptions(page, label, [value]);
    else await chooseListOptions(page, label, [value]);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).toHaveURL((url) =>
      expected ? url.searchParams.get(param) === expected : url.searchParams.has(param),
    );
    await page.reload();
    if (path.startsWith('/capability/'))
      await expect(resolveAntdSelect(page, label).getByTitle(value, { exact: true })).toHaveText(
        value,
      );
    else await expect(page.locator('.ant-picker-multiple')).toContainText(value);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
});

test('长表的表头、固定操作和横轴同步，行内提交计收认定', async ({ page, request }, info) => {
  const prefix = '固定表格验收-' + randomUUID();
  const entries = await Promise.all(
    Array.from({ length: 24 }, async (_, i) => {
      const response = await request.post(api + '/revenue/entries', {
        headers: { 'X-NDI-Actor-Id': ids.admin },
        data: {
          source: {
            ...requiredRevenueFields,
            月账期: '202610',
            项目名称: prefix + i,
            合同编号: prefix + i,
            三化分类: i % 2 ? '数字化' : '智能化',
            条款编号: '1',
            条款金额: '100',
            '产品本月计收不含税额/标品含税收入': '30',
          },
        },
      });
      expect(response.ok(), await response.text()).toBe(true);
      return (await response.json()).data.id as string;
    }),
  );
  await page.goto('/revenue?search=' + encodeURIComponent(prefix));
  await chooseActor(page, reviewer);
  await chooseListOptions(page, '三化分类', ['数字化', '智能化']);
  await chooseListOptions(page, '费用账期', ['2026-09', '2026-10']);
  const table = page.getByRole('table', { name: '计收明细清单' });
  const scroller = page
    .getByRole('region', { name: '计收明细横向滚动区域' })
    .locator('.ant-table-body');
  // 旧表也有 20 行，必须等本次查询替换表格后再滚动。
  const previousBody = await scroller.elementHandle();
  const filteredList = page.waitForResponse((response) => {
    const { pathname, searchParams } = new URL(response.url());
    const matches = (key: string, ...expected: string[]) => {
      const values = searchParams.getAll(key);
      return values.length === expected.length && expected.every((value) => values.includes(value));
    };
    return (
      response.request().method() === 'GET' &&
      pathname === '/api/v1/revenue/entries' &&
      matches('search', prefix) &&
      matches('category', '数字化', '智能化') &&
      matches('feeMonth', '2026-09', '2026-10')
    );
  });
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.getAll('month').length === 2 &&
      url.searchParams.getAll('category').length === 2,
  );
  expect((await filteredList).ok()).toBe(true);
  await expect.poll(() => previousBody.evaluate((el) => el.isConnected)).toBe(false);
  const content = page.locator('#main-content');
  const header = page
    .getByRole('region', { name: '计收明细横向滚动区域' })
    .getByRole('columnheader', { name: '操作', exact: true });
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 880 });
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(20);
    await expect(scroller).toBeInViewport();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeGreaterThan(0);
    await scroller.hover();
    await scroller.focus();
    await scroller.press('ArrowRight');
    await scroller.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await content.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect
      .poll(async () =>
        Math.abs((await header.boundingBox())!.y - (await content.boundingBox())!.y),
      )
      .toBeLessThan(3);
    const bounds = (await scroller.boundingBox())!;
    const head = (await header.boundingBox())!;
    expect(Math.abs(head.x + head.width - bounds.x - bounds.width)).toBeLessThan(24);
    await expect(scroller).toBeInViewport();
    await page.screenshot({ path: info.outputPath('ledger-scroll-' + width + '.png') });
  }
  await content.evaluate((el) => {
    el.scrollTop = 0;
  });
  const first = table.locator('tbody tr.ant-table-row').first();
  const id = (
    await first.getByRole('button', { name: '详情' }).getAttribute('data-testid')
  )?.replace('revenue-detail-', '');
  expect(entries).toContain(id);
  await first.getByRole('button', { name: '认定', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '首次认定' });
  await selectAntdOption(page, '审核人', '验收集团用户', { scope: dialog, search: '验收集团用户' });
  await dialog.getByLabel('认定金额（元）').fill('25');
  await dialog.getByLabel('通报项目名称').fill(prefix);
  await selectAntdOption(page, '项目状态', '已上线', { scope: dialog });
  await selectAntdOption(page, '对应省分（集成）', '本地演示省', { scope: dialog });
  const location = page.url();
  await submitRecognition(dialog);
  await expect(page.getByRole('status').filter({ hasText: '认定申请已提交' })).toBeVisible();
  expect(page.url()).toBe(location);
  await expect(first.getByRole('button', { name: '认定', exact: true })).toHaveCount(0);
  await first.getByRole('button', { name: '详情' }).click();
  await expectDescription(page, '项目名称', prefix + entries.indexOf(id!));
  const detail = page
    .getByRole('dialog')
    .filter({ has: page.getByTestId('revenue-detail-drawer') });
  const action = detail.locator('.ant-drawer-close');
  const before = (await action.boundingBox())!.y;
  const body = detail.locator('.ant-drawer-body');
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await action.boundingBox())!.y).toBeCloseTo(before, 0);
  await action.click();
  await expect(detail).toHaveCount(0);
  await expect(page).toHaveURL(location);
});
