import { selectAntdOption, setAntdUploadFiles, importSelection } from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { expectDescription } from './support/ledgerLayout';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
const root = 'http://127.0.0.1:18080/api/v1';
const reviewer = '55555555-5555-4555-8555-555555555555';
const headers = (actor = ids.admin) => ({ 'X-NDI-Actor-Id': actor });
async function post(request: APIRequestContext, path: string, data: unknown, actor = ids.admin) {
  const response = await request.post(root + path, { headers: headers(actor), data });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).data;
}
async function parent(request: APIRequestContext) {
  return post(request, '/capability/gewu-deployments', {
    provinceId: ids.province,
    cityId: ids.city,
    fields: {
      接口人: '设备验收',
      客户名称: '测试客户',
      项目名称: '格物设备验收-' + randomUUID(),
      制造类型: '离散制造',
      国民经济行业分类: '制造业',
      所属行业: '装备制造',
      部署版本: '标准版',
      上一周期是否已接设备: '是',
      接入设备总数量: '99',
    },
  });
}
const application = () => ({
  provinceId: ids.province,
  fields: {
    接口人: '验收接口人',
    合同编号: randomUUID(),
    智能体应用项目名称: '与合同一致的应用项目',
    最终客户名称: '最终客户全称',
    项目状态: '已立项',
    '申请认定金额（万元）': '20.50',
  },
});
const device = (month = '2026-09') => ({
  month,
  fields: {
    接入设备名称: '数控设备长名称验收',
    当月新增接入设备数量: '2',
    设备是否可直接连网: '是',
    设备连网方式: '工业网关',
    '接入协议（平台侧）': 'MQTT',
    '接入协议（设备侧）': 'Modbus',
    '日均数据采集量（条）': '1000',
    使用物模型名称: '标准设备物模型',
  },
});

test('格物部署非空明细抽屉仅通过关闭操作返回', async ({ page, request }) => {
  const p = await parent(request);
  await post(request, `/capability/gewu-deployments/${p.id}/devices`, device());
  await page.goto(`/capability/gewu/${p.id}`);
  await chooseActor(page, ids.admin);
  const drawer = page.getByRole('dialog', { name: /^格物部署详情/ });
  await expect(
    drawer.getByRole('table', { name: '格物设备明细' }).getByText('数控设备长名称验收'),
  ).toBeVisible();
  await expect(drawer.getByText('返回列表')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL('/capability/gewu');
});

test('格物设备从操作区新增，明细修改、月份筛选和主汇总隔离', async ({ page, request }, info) => {
  const p = await parent(request);
  await page.goto('/capability/gewu?search=' + encodeURIComponent(p.fields['项目名称']));
  await chooseActor(page, ids.admin);
  const entry = page.getByRole('table', { name: '已部署格物项目清单' });
  await entry.getByRole('button', { name: '新增明细', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增设备明细', exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(dialog).toBeHidden();
  const drawer = page.getByRole('dialog', { name: /^格物部署详情/ });
  await expect(drawer).toBeInViewport();
  await expect(drawer.locator('.ant-empty, .empty-state')).toHaveCount(1);
  await post(request, `/capability/gewu-deployments/${p.id}/devices`, device());
  const second = await post(request, `/capability/gewu-deployments/${p.id}/devices`, device());
  await post(request, `/capability/gewu-deployments/${p.id}/devices`, device('2026-10'));
  await page.reload();
  await expect(drawer).toBeInViewport();
  const table = drawer.getByRole('table', { name: '格物设备明细' });
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(3);
  await table.getByRole('button', { name: '修改', exact: true }).first().click();
  const edit = page.getByRole('dialog', { name: '修改设备明细' });
  await edit.getByLabel('接入设备名称', { exact: false }).fill('修改后的设备');
  await edit.getByRole('button', { name: '保存明细' }).click();
  await expect(edit).toHaveCount(0);
  await expect(table.getByText('修改后的设备')).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await table.scrollIntoViewIfNeeded();
    const scroll = table.locator('..');
    await scroll.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect(table.getByRole('button', { name: '查看', exact: true }).first()).toBeInViewport();
    await table.getByRole('button', { name: '查看', exact: true }).first().click({ trial: true });
    await page.screenshot({ path: info.outputPath('device-detail-' + width + '.png') });
  }
  const detail = await request.get(root + `/capability/gewu-deployments/${p.id}`, {
    headers: headers(),
  });
  expect((await detail.json()).data.fields['接入设备总数量']).toBe('99');
  const crossed = await parent(request);
  expect(
    (
      await request.get(root + `/capability/gewu-deployments/${crossed.id}/devices/${second.id}`, {
        headers: headers(),
      })
    ).status(),
  ).toBe(404);
});

test('设备附件多图上传、预览与直接下载不打开新页面', async ({ page, request }) => {
  const p = await parent(request),
    d = await post(request, `/capability/gewu-deployments/${p.id}/devices`, device());
  await page.goto(`/capability/gewu/${p.id}`);
  await chooseActor(page, ids.reporter);
  const detail = page.getByRole('dialog', { name: /^格物部署详情/ });
  await expectDescription(detail, '备注', '—');
  await page
    .getByRole('table', { name: '格物设备明细' })
    .getByRole('button', { name: '查看', exact: true })
    .click();
  const modal = page.getByRole('dialog', { name: '设备明细详情' });
  await expectDescription(modal, '物模型 TDL', '—');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9S8AAAAASUVORK5CYII=',
    'base64',
  );
  await setAntdUploadFiles(
    modal
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '设备照片', exact: true }) })
      .last(),
    [
      { name: '设备照片一.png', mimeType: 'image/png', buffer: png },
      { name: '设备照片二.png', mimeType: 'image/png', buffer: png },
    ],
  );
  await expect(modal.getByText('设备照片二.png', { exact: true })).toBeVisible();
  const row = modal.locator('li').filter({ hasText: '设备照片一.png' });
  await row.getByRole('button', { name: '预览' }).click();
  await expect(
    page
      .getByRole('dialog', { name: '设备照片一.png' })
      .getByRole('img', { name: '设备照片一.png', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '关闭设备照片一.png' }).click();
  const tabs = page.context().pages().length;
  const event = page.waitForEvent('download');
  await row.getByRole('button', { name: '下载' }).click();
  expect((await event).suggestedFilename()).toBe('设备照片一.png');
  expect(page.context().pages().length).toBe(tabs);
  expect(page.url()).toContain(`/capability/gewu/${p.id}`);
  const beyond = await request.post(
    root + `/capability/gewu-deployments/${p.id}/devices/${d.id}/files/PHOTO`,
    {
      headers: headers(),
      data: {
        originalName: '超限.png',
        mediaType: 'image/png',
        byteSize: 10 * 1024 * 1024 + 1,
        sha256Hex: '0'.repeat(64),
      },
    },
  );
  expect(beyond.status()).toBe(400);
});

test('评审草稿、无材料提交、退回重提与未通过正式结果', async ({ page, request }, info) => {
  const ds = await post(request, '/admin/users', {
    account: {
      loginName: '139' + Date.now().toString().slice(-8),
      displayName: '验收数智评审人',
      email: '',
      provinceId: null,
      cityId: null,
      roleCodes: ['DS_INTELLIGENCE'],
    },
    password: 'ReviewTest123!',
  });
  let v = await post(request, '/capability/agent-reviews', application(), reviewer);
  v = await post(
    request,
    `/capability/agent-reviews/${v.entry.id}/submit`,
    { version: v.entry.version },
    reviewer,
  );
  expect(v.materialSubmitted).toBe(false);
  await page.goto(`/capability/agent-reviews/${v.entry.id}`);
  await chooseActor(page, ds.id);
  await expect(page.getByRole('button', { name: '完成评审', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '退回修改', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: '退回修改', exact: true });
  await dialog.getByLabel('退回意见').fill('补充最终客户名称');
  await dialog.getByRole('button', { name: '确认退回' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('退回修改', { exact: true }).first()).toBeVisible();
  const current = (
    await (
      await request.get(root + `/capability/agent-reviews/${v.entry.id}`, {
        headers: headers(reviewer),
      })
    ).json()
  ).data;
  v = await post(
    request,
    `/capability/agent-reviews/${v.entry.id}/submit`,
    { version: current.entry.version },
    reviewer,
  );
  await page.reload();
  await page.getByRole('button', { name: '完成评审', exact: true }).click();
  dialog = page.getByRole('dialog', { name: '完成评审', exact: true });
  await selectAntdOption(page, '是否通过评阅', '否', { scope: dialog });
  await selectAntdOption(page, '智能体状态', '开发中', { scope: dialog });
  await dialog.getByLabel('评审说明').fill('暂不符合评审要求');
  await expect(dialog.getByLabel('认定金额（万元）')).toHaveCount(0);
  await dialog.getByRole('button', { name: '确认完成评审' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '正式评审结果' })).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });

    await expect(page.getByRole('dialog').last().locator('.ant-drawer-close')).toBeInViewport();
    await page.screenshot({ path: info.outputPath('review-detail-' + width + '.png') });
  }
  const city = await request.get(root + `/capability/agent-reviews/${v.entry.id}`, {
    headers: headers(ids.reporter),
  });
  expect(city.status()).toBe(403);
  const leader = await request.get(root + `/capability/agent-reviews/${v.entry.id}`, {
    headers: headers(ids.leader),
  });
  expect(leader.ok()).toBe(true);
});

test('评审列表列配置、筛选恢复与三种视图区分', async ({ page, request }, info) => {
  const app = application(),
    v = await post(request, '/capability/agent-reviews', app, reviewer);
  await page.goto('/capability/agent-reviews?view=DRAFT&search=' + app.fields['合同编号']);
  await chooseActor(page, reviewer);
  const table = page.getByRole('table', { name: '智能体评审记录' });
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
  await table.getByRole('button', { name: '详情' }).click();
  await expect(page.getByRole('button', { name: '编辑申请' })).toBeVisible();
  await expectDescription(page, '智能体应用项目名称', app.fields.智能体应用项目名称);
  await page.getByRole('dialog').last().locator('.ant-drawer-close').click();
  await expect(page).toHaveURL(new RegExp('view=DRAFT'));
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await table.locator('..').evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect(table.getByRole('button', { name: '详情' })).toBeInViewport();
    await table.getByRole('button', { name: '详情' }).click({ trial: true });
    await page.screenshot({ path: info.outputPath('review-list-' + width + '.png') });
  }
  await page.getByRole('tab', { name: '正式评审结果', exact: true }).click();
  await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(0);
  expect(v.entry.status).toBe('DRAFT');
});

test('评审导入复用预检、失败原因导出、行修正和暂存恢复', async ({ page, request }, info) => {
  const { importWorkbook } = await import('./support/importWorkbook');
  const contract = randomUUID();
  const row = {
    接口人: '导入接口人',
    省分: '本地演示省',
    合同编号: contract,
    智能体应用项目名称: '导入草稿项目',
    最终客户名称: '导入客户全称',
    项目状态: '已立项',
    '申请认定金额（万元）': '12.50',
  };
  const bytes = importWorkbook(
    [row, { ...row, 合同编号: randomUUID(), '申请认定金额（万元）': '0' }],
    {},
    undefined,
    false,
  );
  await page.goto('/capability/agent-reviews/import');
  await chooseActor(page, reviewer);
  await expectImportRules(
    page,
    'upload',
    '单次最多 2000 行、20 MB。材料状态由实际附件计算，无需映射。接口人导入申请草稿；管理员可导入完整历史结果。',
  );
  const uploaded = await request.post(root + '/capability/agent-reviews/imports/task', {
    headers: headers(reviewer),
    multipart: {
      file: {
        name: '评审申请.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: bytes,
      },
    },
  });
  expect(uploaded.ok(), await uploaded.text()).toBe(true);
  let task = (await uploaded.json()).data;
  const configuration = {
    sheetName: '验收工作表',
    headerRowNo: 1,
    fieldMapping: Object.fromEntries(Object.keys(row).map((k) => [k, k])),
  };
  for (const step of [2, 3]) {
    const response = await request.put(root + '/capability/agent-reviews/imports/task', {
      headers: headers(reviewer),
      data: {
        expectedTaskId: task.id,
        expectedVersion: task.version,
        step,
        configuration,
        selectedRowNumbers: [],
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    task = (await response.json()).data;
  }
  expect(task.batch.failedRows).toBe(1);
  await page.reload();
  await page.getByRole('button', { name: '继续完成导入' }).click();
  await expect(page.getByRole('heading', { name: '第三步：预检与导入' })).toBeVisible();
  await expectImportRules(page, 'preview', '导入不会自动提交评审。历史结果不会伪造数智审核记录。');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出预检失败原始数据' }).click();
  expect((await download).suggestedFilename()).toContain('失败原始数据');
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: info.outputPath('review-import-' + width + '.png') });
  }
  await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
  await expect(
    editor.getByRole('group', { name: '申请信息', exact: true }).getByTestId('import-group-title'),
  ).toHaveText('申请信息');
  await expect(
    importSelection(editor.getByRole('combobox', { name: '省分', exact: true })),
  ).toHaveAttribute('data-import-value', row.省分);
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  const corrected = await request.put(
    root + `/capability/agent-reviews/imports/${task.batch.batchId}/rows/3`,
    {
      headers: headers(reviewer),
      data: { expectedRevision: 0, changes: { '申请认定金额（万元）': '1' } },
    },
  );
  expect(corrected.ok(), await corrected.text()).toBe(true);
  expect((await corrected.json()).data.failedRows).toBe(0);
  const confirmed = await request.post(
    root + `/capability/agent-reviews/imports/${task.batch.batchId}/confirm`,
    { headers: headers(reviewer), data: { selectedRowNumbers: [2, 3] } },
  );
  expect(confirmed.ok(), await confirmed.text()).toBe(true);
  for (const r of (await confirmed.json()).data.rows) {
    const found = await request.get(root + '/capability/agent-reviews/' + r.recordId, {
      headers: headers(reviewer),
    });
    expect((await found.json()).data.entry.status).toBe('DRAFT');
  }
  const adminTemplate = await request.get(root + '/capability/agent-reviews/imports/template', {
    headers: headers(),
  });
  expect(adminTemplate.ok()).toBe(true);
  expect(
    (
      await request.get(root + '/capability/agent-reviews/imports/task', {
        headers: headers(ids.reporter),
      })
    ).status(),
  ).toBe(403);
});

test('格物设备详情单删只提交当前版本并保留同部署设备', async ({ page, request }) => {
  const p = await parent(request);
  const path = `/capability/gewu-deployments/${p.id}/devices`;
  const current = await post(request, path, device());
  const other = await post(request, path, device());
  await page.goto('/capability/gewu-devices/' + current.id);
  await chooseActor(page, ids.admin);
  await expectDescription(page, '物模型 TDL', '—');
  await page.getByRole('button', { name: '删除明细', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认批量删除' });
  await expect(dialog).toContainText('选中的 1 条记录');
  const sent = page.waitForRequest('**/api/v1/record-deletions/GEWU_DEVICE');
  await dialog.getByRole('button', { name: '确认删除', exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({
    records: [{ id: current.id, version: current.version }],
  });
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/capability\/gewu-devices$/);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect((await request.get(root + path + '/' + current.id, { headers: headers() })).status()).toBe(
    404,
  );
  expect((await request.get(root + path + '/' + other.id, { headers: headers() })).status()).toBe(
    200,
  );
});

test('格物筛选只显示一个标准空态，恢复记录后清空提示', async ({ page, request }) => {
  const p = await parent(request);
  await page.goto('/capability/gewu?search=' + randomUUID());
  await chooseActor(page, ids.admin);
  const region = page.getByRole('region', { name: '格物部署记录' });
  await expect(region.locator('.ant-empty')).toHaveCount(1);
  await expect(region.locator('.ant-empty, .empty-state')).toHaveCount(1);
  await page.goto('/capability/gewu?search=' + encodeURIComponent(p.fields['项目名称']));
  await expect(region.getByText(p.fields['项目名称'], { exact: true }).first()).toBeVisible();
  await expect(region.locator('.ant-empty, .empty-state')).toHaveCount(0);
});
