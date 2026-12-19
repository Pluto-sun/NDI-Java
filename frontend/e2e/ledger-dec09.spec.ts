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
  await pager.getByRole('button', { name: '末页', exact: true }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(pager).toContainText('第 2 / 2 页');
  await expect(pager.getByRole('button', { name: '末页', exact: true })).toBeDisabled();
  await pager.getByRole('textbox').fill('1');
  await pager.getByRole('textbox').press('Enter');
  await expect(pager).toContainText('第 1 / 2 页');
  await pager.getByRole('textbox').fill('99');
  await expect(pager.getByRole('button', { name: '跳转', exact: true })).toBeDisabled();
  await pager.getByRole('textbox').fill('2');
  await pager.getByRole('button', { name: '跳转', exact: true }).click();
  await expect(pager).toContainText('第 2 / 2 页');
  await pager.getByRole('button', { name: '首页', exact: true }).click();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    const button = pager.getByRole('button', { name: '跳转', exact: true });
    await expect(button).toBeInViewport();
    await button.click({ trial: true });
    const bounds = await pager.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath('pagination-' + width + '.png') });
  }
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 CSV', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('排产计划.csv');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text.split('\r\n').filter(Boolean)).toHaveLength(22);
  expect(text).toContain(prefix + '20');
  expect(text).toContain('验收备注');
  expect(page.context().pages()).toHaveLength(1);
  await page.goto('/workbench/capability');
  await expect(page).toHaveURL(/\/workbench$/);
  await expect(page.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '格物能力指标驾驶舱', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true })).toBeVisible();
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
  await expect(page.getByRole('link', { name: '返回明细列表' })).toBeVisible();
  await expect(
    page.getByTestId('capability-detail').getByText('主档接口人', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByTestId('capability-detail').getByText('装备制造', { exact: true }),
  ).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('link', { name: '返回明细列表' })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('device-parent-fields-' + width + '.png') });
  }
});
