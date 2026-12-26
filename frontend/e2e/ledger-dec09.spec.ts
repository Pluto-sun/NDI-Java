import { expandSidebarGroup } from './antd-helpers';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chooseActor, ids } from './support/projects';
const root = 'http://127.0.0.1:18080/api/v1';
const headers = { 'X-NDI-Actor-Id': ids.admin };
async function post(request: APIRequestContext, path: string, data: unknown) {
  const response = await request.post(root + path, { headers, data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data;
}
test('分页首页末页、键盘跳转和跨页CSV遵循筛选，PC操作可用', async ({ page, request }, info) => {
  const prefix = '分页导出-' + randomUUID();
  for (let i = 0; i < 21; i++)
    await post(request, '/production/plans', {
      provinceId: ids.province,
      cityId: ids.city,
      reviewerName: '接口人',
      planMonth: '2026-12',
      projectName: prefix + i,
      customerName: '客户',
      gewuOrderAmount: '20',
      gewuRevenueAmount: '8',
      remark: '验收备注',
    });
  await page.goto('/scheduling?search=' + encodeURIComponent(prefix) + '&month=2026-12');
  await chooseActor(page, ids.admin);
  const pager = page.getByRole('navigation', { name: '排产计划分页' });
  await expect(pager).toContainText('共 21 条');
  const size = pager.getByRole('combobox', { name: '每页条数' });
  await expect(size).toBeVisible();
  const current = pager.locator('.ant-pagination-item-active');
  const jump = pager.getByRole('textbox');
  await expect(pager).toContainText('跳至');
  await pager.getByText('2', { exact: true }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(current).toHaveText('2');
  const original = page.url();
  const table = page.getByRole('table', { name: '排产计划清单' });
  const edit = table.getByRole('button', { name: '编辑', exact: true });
  await expect(edit).toBeVisible();
  const remove = table.getByRole('button', { name: '删除', exact: true });
  await expect(remove).toHaveCSS('border-top-width', '0px');
  await expect(remove).toHaveCSS('color', /rgb\(2\d\d, \d{1,2}, \d{1,2}\)/);
  const reads: URL[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (req.method() === 'GET' && url.pathname === '/api/v1/production/plans') reads.push(url);
  });
  await edit.click();
  await expect(page.getByTestId('production-detail-drawer')).toBeVisible();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get('mode') === 'edit' &&
      url.searchParams.get('page') === '1' &&
      url.searchParams.get('search') === prefix,
  );
  await expect(page.locator('.ledger-modal-backdrop-list tr.ant-table-row')).toHaveCount(1);
  // 首次关闭结束编辑，第二次才从同一条详情返回列表。
  const detailPath = new URL(page.url()).pathname;
  expect(detailPath).toMatch(/^\/scheduling\/[^/]+$/);
  await page.getByRole('dialog').locator('.ant-drawer-close').click();
  await expect(page).toHaveURL(
    (url) => url.pathname === detailPath && url.search === new URL(original).search,
  );
  await page.getByRole('dialog').locator('.ant-drawer-close').click();
  await expect(page).toHaveURL(original);
  await expect(edit).toBeVisible();
  expect(reads.length).toBeGreaterThan(0);
  for (const url of reads) {
    expect(url.searchParams.get('search')).toBe(prefix);
    expect(url.searchParams.get('page')).toBe('1');
    expect(url.searchParams.get('month')).toBe('2026-12');
  }
  await expect(pager.getByRole('button', { name: '下一页', exact: true })).toBeDisabled();
  await jump.fill('1');
  await jump.press('Enter');
  await expect(current).toHaveText('1');
  await jump.fill('99');
  await jump.press('Enter');
  await expect(current).toHaveText('2');
  await pager.getByText('1', { exact: true }).click();
  await expect(current).toHaveText('1');
  await jump.fill('2');
  await jump.press('Enter');
  await expect(current).toHaveText('2');
  for (const value of [50, 100, 20]) {
    await expect(size).toBeEnabled();
    const loaded = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        response.request().method() === 'GET' &&
        url.pathname === '/api/v1/production/plans' &&
        url.searchParams.get('search') === prefix &&
        url.searchParams.get('month') === '2026-12' &&
        url.searchParams.get('size') === String(value)
      );
    });
    await size.click();
    await page
      .getByText(value + ' 条/页', { exact: true })
      .filter({ visible: true })
      .click();
    const response = await loaded;
    expect(response.ok()).toBe(true);
    expect(await response.finished()).toBeNull();
    await expect(size).toBeEnabled();
    await expect(table.locator('tbody tr.ant-table-row')).toHaveCount(Math.min(value, 21));
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has('page') &&
        url.searchParams.get('size') === String(value) &&
        url.searchParams.get('search') === prefix,
    );
  }
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await jump.scrollIntoViewIfNeeded();
    await expect(jump).toBeInViewport({ ratio: 1 });
    await jump.click({ trial: true });
    const bounds = await pager.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath('pagination-' + width + '.png') });
  }
  await page.getByTestId('ledger-export-csv-btn-production').click();
  const exportModal = page.getByTestId('ledger-export-csv-modal-production');
  await expect(exportModal).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await exportModal.getByRole('button', { name: '确认导出 CSV', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('排产计划.csv');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text.split('\r\n').filter(Boolean)).toHaveLength(22);
  expect(text).toContain(prefix + '20');
  expect(text).toContain('验收备注');
  expect(page.context().pages()).toHaveLength(1);
  await page.goto('/workbench/capability');
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveCount(0);
  await page.goto('/workbench');
  // 独立驾驶舱没有侧栏，返回工作台后核对模块导航。
  await page.getByRole('link', { name: '返回工作台', exact: true }).click();
  const nav = page.getByRole('navigation', { name: '模块导航', exact: true });
  await expect(nav).toBeVisible();
  await expandSidebarGroup(page, '驾驶舱');
  await expect(nav.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveCount(0);
  const gewu = nav.getByRole('link', { name: '格物能力指标驾驶舱', exact: true });
  const wangwu = nav.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true });
  await expect(gewu).toBeVisible();
  await expect(gewu).toHaveAttribute('href', '/external/gewu/');
  await expect(wangwu).toBeVisible();
  await expect(wangwu).toHaveAttribute('href', '/workbench/wangwu');
});
test('全部台账CSV入口、重复参数与无权限账号拦截', async ({ request }) => {
  for (const path of [
    '/revenue/entries',
    '/production/plans',
    '/capability/gewu-deployments',
    '/capability/gewu-devices',
    '/capability/wangwu',
    '/capability/agents-live',
    '/capability/agents-development',
    '/capability/agent-reviews',
  ]) {
    const response = await request.get(root + path + '/export.csv', { headers });
    expect(response.ok(), path + ': ' + (await response.text())).toBeTruthy();
    expect(response.headers()['content-type']).toContain('text/csv');
    expect(await response.text()).toContain(',');
    const denied = await request.get(root + path + '/export.csv', {
      headers: { 'X-NDI-Actor-Id': '00000000-0000-4000-8000-000000000099' },
    });
    expect([401, 403]).toContain(denied.status());
  }
  const chosen = await request.get(
    root + '/revenue/entries/export.csv?category=数字化&category=智能化',
    { headers },
  );
  expect(chosen.ok(), await chosen.text()).toBeTruthy();
});
test('设备父项接口人、行业、详情与CSV字段完整', async ({ page, request }, info) => {
  const name = '父项字段-' + randomUUID();
  const parent = await post(request, '/capability/gewu-deployments', {
    provinceId: ids.province,
    cityId: ids.city,
    fields: {
      接口人: '主档接口人',
      客户名称: '客户',
      项目名称: name,
      制造类型: '离散制造',
      国民经济行业分类: '制造业',
      所属行业: '装备制造',
      部署版本: '标准版',
      上一周期是否已接设备: '是',
    },
  });
  await post(request, `/capability/gewu-deployments/${parent.id}/devices`, {
    month: '2026-12',
    fields: {
      接入设备名称: '设备',
      当月新增接入设备数量: '1',
      设备是否可直接连网: '是',
      设备连网方式: '工业网关',
      '接入协议（平台侧）': 'MQTT',
      '接入协议（设备侧）': 'Modbus',
      '日均数据采集量（条）': '1',
      使用物模型名称: '模型',
    },
  });
  await page.goto('/capability/gewu-devices?project=' + encodeURIComponent(name));
  await chooseActor(page, ids.admin);
  const table = page.getByRole('table', { name: '已部署格物项目明细' });
  await expect(table.getByRole('columnheader', { name: /接口人/ })).toBeVisible();
  await expect(table.getByText('主档接口人', { exact: true })).toBeVisible();
  const result = await request.get(
    root + '/capability/gewu-devices/export.csv?project=' + encodeURIComponent(name),
    { headers },
  );
  expect(await result.text()).toContain('装备制造');
  expect(await result.text()).toContain('主档接口人');
  await table.getByRole('button', { name: '详情', exact: true }).click();
  await expect(page).toHaveURL(/\/capability\/gewu-devices\/[a-f0-9-]+/);
  await expect(page.getByRole('link', { name: '返回明细列表' })).toHaveCount(0);
  await expect(
    page.getByTestId('capability-detail').getByText('主档接口人', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByTestId('capability-detail').getByText('装备制造', { exact: true }),
  ).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole('dialog', { name: /设备明细详情/ }).locator('.ant-drawer-close'),
    ).toBeInViewport();
    await page.screenshot({ path: info.outputPath('device-parent-fields-' + width + '.png') });
  }
});
