import { pasteWithShortcut, transferImage } from './support/imageInput';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { randomUUID, createHash } from 'node:crypto';
import { chooseActor, ids, get } from './support/projects';
import {
  setAntdUploadFiles,
  expandSidebarGroup,
  assertDesktopLayoutHealth,
  selectAntdOption,
  importSelection,
  attachAntdConsoleGuard,
  fillAntdDatePicker,
} from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { expectDescription } from './support/ledgerLayout';
import { verifyStickyAction } from './support/stickyActions';
import { deviceRow, devicesFor, importDevices } from './support/gewuDevices';
import { importWorkbook } from './support/importWorkbook';
import {
  installNationalBoundary,
  assertStageReachable,
  assertFrozenCockpit,
} from './support/workbench';
import { type WangwuOverview } from '../src/features/wangwu-cockpit/api';
import { type ReferenceData } from '../src/shared/projects/types';

test.describe('capability-ledger-views', () => {
  // Each browser owns its view name and browser storage; no shared business rows are changed.
  for (const [kind, key] of [
    ['gewu-devices', 'project'],
    ['agent-reviews', 'search'],
    ['wangwu', 'reviewer'],
    ['agents-live', 'reviewer'],
    ['agents-development', 'reviewer'],
  ] as const) {
    test(`${kind} URL, saved views, filter values and local refresh`, async ({ page }, info) => {
      const value = `ledger-${info.project.name}-${randomUUID().slice(0, 8)}`;
      const route = '/capability/' + kind;
      await page.goto(route);
      await chooseActor(page, ids.admin);
      await page.goto(`${route}?${key}=${value}&unknown=ignored`);
      const list = page.getByTestId('capability-list');
      async function verifyValue() {
        const expand = list.getByRole('button', { name: '展开', exact: true });
        if (await expand.isVisible()) await expand.click();
        await expect(list.getByRole('form').locator('input[value="' + value + '"]')).toHaveCount(1);
      }
      await expect(list.getByText('已忽略未知或非法的筛选参数。')).toBeVisible();
      await verifyValue();
      await expect(list.locator('.ant-card .ant-card')).toHaveCount(0);
      await page
        .getByRole('group', { name: '列表视图工具' })
        .getByRole('button', { name: '保存视图', exact: true })
        .click();
      await page.getByRole('textbox', { name: '视图名称' }).fill(value);
      await page.getByRole('button', { name: '保存', exact: true }).click();
      await page.reload();
      await expect(list.getByRole('form')).toBeVisible();
      await verifyValue();
      await expect(
        page
          .getByRole('group', { name: '列表视图工具' })
          .getByRole('button', { name: '刷新列表', exact: true }),
      ).toHaveCount(0);
      await page.reload();
      await expect(page).toHaveURL((url) => url.searchParams.get(key) === value);
      await list.getByRole('form').getByRole('button', { name: '重置', exact: true }).click();
      await expect(page).toHaveURL((url) => !url.searchParams.has(key));
      await page
        .getByRole('group', { name: '列表视图工具' })
        .getByRole('combobox', { name: '保存的视图', exact: true })
        .click();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(
        (url) => url.searchParams.get(key) === value && !url.searchParams.has('page'),
      );
      await page
        .getByRole('group', { name: '列表视图工具' })
        .getByRole('button', { name: '删除视图', exact: true })
        .click();
      await page.goBack();
      await expect(page).toHaveURL((url) => !url.searchParams.has(key));
    });
  }
});

test.describe('gewu-archives', () => {
  const root = 'http://127.0.0.1:18080/api/v1/capability/gewu-archives';
  const emptyZip = Buffer.from('504b0506000000000000000000000000000000000000', 'hex');
  const group = '77777777-7777-4777-8777-777777777777';
  test('页面级压缩包待上传、删除、正式上传、权限与带时间戳下载，正常及较窄PC可用', async ({
    page,
    request,
  }, info) => {
    await page.goto('/capability/gewu-devices');
    await chooseActor(page, ids.reporter);
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
    const modal = page.getByRole('dialog', {
      name: '待解密压缩包上传（不解析 Excel 条目）',
      exact: true,
    });
    await expect(modal).toBeVisible();
    const name = `待解密-${randomUUID()}.zip`;
    await setAntdUploadFiles(modal, [
      { name, mimeType: 'application/zip', buffer: emptyZip },
      { name: '不上传.zip', mimeType: 'application/zip', buffer: emptyZip },
    ]);
    await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(2);
    let response = await request.get(root, { headers: { 'X-NDI-Actor-Id': ids.reporter } });
    expect((await response.json()).data.total).toBe(0);
    await modal.getByRole('button', { name: '移除待上传文件 不上传.zip' }).click();
    await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(1);
    await modal.getByRole('button', { name: '关闭待解密压缩包上传（不解析 Excel 条目）' }).click();
    await page
      .getByRole('dialog', { name: '放弃未保存的修改？', exact: true })
      .getByRole('button', { name: '放弃修改', exact: true })
      .click();
    await expect(modal).toBeHidden();
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包（待上传 1）$/ }).click();
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(modal.getByRole('button', { name: '正式上传', exact: true })).toBeInViewport();
      const box = await modal.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`archive-pending-${width}.png`) });
    }
    await modal.getByRole('button', { name: '正式上传', exact: true }).click();
    const table = modal.getByRole('table', { name: '已上传待解密压缩包' });
    const row = table.getByRole('row').filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(modal.getByRole('region', { name: '待上传文件（0）', exact: true })).toBeVisible();
    await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(0);
    const download = page.waitForEvent('download');
    await row.getByRole('button', { name: '下载', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(
      new RegExp('^\\d{8}_\\d{6}_' + name.replaceAll('.', '\\.') + '$'),
    );
    expect(page.context().pages()).toHaveLength(1);
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 1000 });
      await row.getByRole('button', { name: '删除', exact: true }).focus();
      await page.screenshot({ path: info.outputPath(`archive-uploaded-${width}.png`) });
    }
    response = await request.get(root, { headers: { 'X-NDI-Actor-Id': ids.reporter } });
    const uploaded = (await response.json()).data.items[0];
    expect(
      (
        await request.get(root + '/' + uploaded.id + '/download', {
          headers: { 'X-NDI-Actor-Id': ids.leader },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.delete(root + '/' + uploaded.id, { headers: { 'X-NDI-Actor-Id': group } })
      ).status(),
    ).toBe(403);
    const groupList = await request.get(root, { headers: { 'X-NDI-Actor-Id': group } });
    expect(
      (await groupList.json()).data.items.find((f: { id: string }) => f.id === uploaded.id)
        .canDelete,
    ).toBe(false);
    expect(
      (
        await request.get(root + '/' + uploaded.id + '/download', {
          headers: { 'X-NDI-Actor-Id': group },
        })
      ).ok(),
    ).toBeTruthy();
    expect((await request.get(root)).status()).toBe(401);
    await row.getByRole('button', { name: '删除', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: '确认删除压缩包', exact: true });
    await confirmation.getByRole('button', { name: '取消', exact: true }).click();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: '删除', exact: true }).click();
    await confirmation.getByRole('button', { name: '确认删除', exact: true }).click();
    await expect(row).toHaveCount(0);
    await setAntdUploadFiles(modal, {
      name: '不允许.xlsx',
      mimeType: 'application/octet-stream',
      buffer: emptyZip,
    });
    await expect(modal.getByRole('alert')).toContainText('仅支持');
    await setAntdUploadFiles(modal, {
      name: '刷新清空.zip',
      mimeType: 'application/zip',
      buffer: emptyZip,
    });
    await page.reload();
    await page.getByRole('button', { name: /^(?:upload )?上传压缩包$/ }).click();
    await expect(modal.getByRole('region', { name: '待上传文件（0）', exact: true })).toBeVisible();
    await expect(modal.getByRole('region', { name: '待上传文件' }).locator('li')).toHaveCount(0);
  });
});

test.describe('gewu-cockpit-link', () => {
  test('格物入口复用新窗口并保留独立能力驾驶舱，正常及较窄 PC 操作可用', async ({
    page,
    request,
    context,
  }, info) => {
    const access = '/api/v1/auth/gewu-cockpit-access';
    expect(
      (await request.get(access, { headers: { 'X-NDI-Actor-Id': ids.reporter } })).status(),
    ).toBe(204);
    expect([401, 403]).toContain(
      (
        await request.get(access, {
          headers: { 'X-NDI-Actor-Id': '00000000-0000-4000-8000-000000000099' },
        })
      ).status(),
    );
    await page.goto('/workbench/capability');
    await chooseActor(page, ids.reporter);
    await expandSidebarGroup(page, '驾驶舱');
    const link = page.getByRole('link', { name: '格物能力指标驾驶舱', exact: true });
    await expect(link).toHaveAttribute('href', '/external/gewu/');
    const popupEvent = page.waitForEvent('popup');
    await link.click();
    const popup = await popupEvent;
    await expect(popup.getByRole('heading', { name: '格物能力指标驾驶舱暂不可用' })).toBeVisible();
    await popup.getByRole('button', { name: '返回工作台' }).click();
    await expect(popup).toHaveURL('/external/gewu/');
    expect(await popup.evaluate(() => window.name)).toBe('ndi-cockpit-tab');
    const count = context.pages().length;
    await link.click();
    await expect.poll(() => context.pages().length).toBe(count);
    await page.reload();
    await expandSidebarGroup(page, '驾驶舱');
    await link.click();
    await expect.poll(() => context.pages().length).toBe(count);
    await popup.close();
    await page.evaluate(() => {
      window.open = () => null;
    });
    await link.click();
    await expect(page.getByText('浏览器阻止了新标签页。')).toBeVisible();
    await expect(page.getByRole('link', { name: '打开格物能力指标驾驶舱' })).toHaveAttribute(
      'href',
      '/external/gewu/',
    );
    for (const [width, height] of [
      [1440, 1000],
      [1440, 850],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await assertDesktopLayoutHealth(page);
      await expect(link).toBeInViewport();
      await link.click({ trial: true });
      await page.screenshot({
        path: info.outputPath('gewu-menu-' + width + '-' + height + '.png'),
      });
    }
    await expect(page.getByRole('link', { name: '能力指标驾驶舱', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '工业三化排产驾驶舱', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '工业三化计收驾驶舱', exact: true })).toBeVisible();
  });
});

test.describe('gewu-devices-agent-reviews', () => {
  const root = 'http://127.0.0.1:18080/api/v1';
  const reviewer = '55555555-5555-4555-8555-555555555555';
  const headers = (actor = ids.admin) => ({ 'X-NDI-Actor-Id': actor });
  async function post(request: APIRequestContext, path: string, data: unknown, actor = ids.admin) {
    const response = await request.post(root + path, { headers: headers(actor), data });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).data;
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
  test('格物清单旧地址回到明细，侧栏、角色、列和模板配置均退役清单', async ({ page }) => {
    await page.goto('/capability/gewu-devices');
    await chooseActor(page, ids.admin);
    for (const suffix of ['', '/import', '/' + randomUUID()]) {
      await page.goto('/capability/gewu' + suffix);
      await expect(page).toHaveURL('/capability/gewu-devices');
      await expect(page.getByTestId('gewu-device-import-link')).toBeVisible();
      await expect(
        page.getByRole('link', { name: '已部署格物项目明细', exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: '已部署格物项目清单' })).toHaveCount(0);
    }
    await page.goto('/admin/permissions');
    await expect(
      page.getByRole('checkbox', { name: '已部署格物项目明细 - 页面访问', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /已部署格物项目清单/ })).toHaveCount(0);
    const catalog = page.waitForResponse('**/api/v1/admin/list-columns');
    await page.goto('/admin/list-columns');
    await expect(page.getByTestId('list-columns-select')).toBeVisible();
    const lists = (await (await catalog).json()).data.lists.map((list: { id: string }) => list.id);
    expect(lists).toContain('GEWU_DEVICE');
    expect(lists).not.toContain('GEWU');
    const templates = page.waitForResponse('**/api/v1/admin/import-templates');
    await page.getByTestId('list-columns-tab-import-templates').click();
    await expect(page.getByTestId('import-template-select')).toBeVisible();
    const keys = (await (await templates).json()).data.map(
      (tpl: { templateKey: string }) => tpl.templateKey,
    );
    expect(keys).toContain('GEWU_DEVICES');
    expect(keys).not.toContain('GEWU_DEPLOYMENTS');
  });

  test('格物明细导入拦截同名冲突，自动建档、复用补空、批删归零后同名重建', async ({
    page,
    request,
  }) => {
    const name = '独立建档-' + randomUUID();
    const first = deviceRow(name, { 接口人: '', 所属行业: '' });
    const second = deviceRow(name, { 接口人: '首个接口人', 所属行业: '', 接入设备名称: '设备乙' });
    const changed = deviceRow(name, { 客户名称: '修正客户' });
    await importDevices(request, [first, changed], /同批同名项目.*冲突/);
    expect(await devicesFor(request, name)).toHaveLength(0);
    const path = '/capability/gewu-devices?project=' + encodeURIComponent(name);
    await page.goto(path);
    await chooseActor(page, ids.admin);
    await page.getByTestId('gewu-device-import-link').click();
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '同名设备.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook([first, second]),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await page.getByRole('button', { name: '选择全部通过行', exact: true }).click();
    await page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    const initial = await devicesFor(request, name);
    expect(initial).toHaveLength(2);
    const deploymentId = initial[0].deploymentId;
    expect(deploymentId).toBeTruthy();
    for (const row of initial)
      expect(row).toMatchObject({ deploymentId, reviewerName: '首个接口人' });
    await importDevices(request, [changed], /同名项目.*不一致/);
    await importDevices(request, [deviceRow(name, { 接口人: '不同接口人', 所属行业: '新行业' })]);
    const reused = await devicesFor(request, name);
    expect(reused).toHaveLength(3);
    for (const row of reused)
      expect(row).toMatchObject({ deploymentId, reviewerName: '首个接口人', industry: '新行业' });
    await page.goto(path);
    await expect(page.getByRole('heading', { name: /设备明细.*共 3 条/ })).toBeVisible();
    await page.getByRole('checkbox', { name: '选择本页全部记录' }).check();
    await page.getByRole('button', { name: '批量删除（3）', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认批量删除' })
      .getByRole('button', { name: '确认删除', exact: true })
      .click();
    await expect(page.getByRole('status').filter({ hasText: '已删除 3 条记录' })).toBeVisible();
    expect(await devicesFor(request, name)).toHaveLength(0);
    await importDevices(request, [changed]);
    const rebuilt = await devicesFor(request, name);
    expect(rebuilt).toHaveLength(1);
    expect(rebuilt[0].deploymentId).not.toBe(deploymentId);
    expect(rebuilt[0].customerName).toBe('修正客户');
  });

  test('地市导入与外省同名的项目时不泄露外省归属和客户', async ({ request }) => {
    const response = await request.get(
      root + '/capability/gewu-devices/reference-data?purpose=import',
      { headers: headers() },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
    const { cities, provinces }: import('../src/features/capabilities/deviceListModel').Reference =
      (await response.json()).data;
    const city = cities.find((item) => item.provinceId !== ids.province);
    const province = provinces.find((item) => item.id === city?.provinceId);
    if (!city || !province) throw new Error('缺少跨省验收数据');
    const name = '范围验收-' + randomUUID();
    const customer = '外省客户-' + randomUUID();
    await importDevices(request, [
      deviceRow(name, { 所属省分: province.name, 所属地市: city.name, 客户名称: customer }),
    ]);
    const errors = await importDevices(
      request,
      [deviceRow(name)],
      /同名项目不在导入范围内/,
      ids.reporter,
    );
    for (const secret of [customer, city.name, province.name]) expect(errors).not.toContain(secret);
    const [outside] = await devicesFor(request, name);
    const localName = '本地对照-' + randomUUID();
    await importDevices(request, [deviceRow(localName)]);
    const [local] = await devicesFor(request, localName);
    const crossed = await request.get(
      root + '/capability/gewu-deployments/' + local.deploymentId + '/devices/' + outside.id,
      { headers: headers() },
    );
    expect(crossed.status()).toBe(404);
  });

  test('设备附件多图上传、预览与直接下载不打开新页面', async ({ page, request }) => {
    const name = '设备附件-' + randomUUID();
    await importDevices(request, [deviceRow(name)]);
    const [d] = await devicesFor(request, name);
    await page.goto('/capability/gewu-devices/' + d.id);
    await chooseActor(page, ids.reporter);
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
    await setAntdUploadFiles(
      modal
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: '设备说明资料', exact: true }) })
        .last(),
      { name: '设备说明.png', mimeType: 'image/png', buffer: png },
    );
    await expect(modal.getByText('设备说明.png', { exact: true })).toBeVisible();
    const zone = modal.getByTestId('device-photo-upload');
    for (const action of ['paste', 'drop'] as const) {
      await transferImage(zone, action, action + '.png');
      await expect(modal.getByText(action + '.png', { exact: true })).toBeVisible();
    }
    await page.reload();
    for (const file of ['paste.png', 'drop.png', '设备说明.png'])
      await expect(modal.getByText(file, { exact: true })).toBeVisible();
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
    expect(page.url()).toContain(`/capability/gewu-devices/${d.id}`);
    const beyond = await request.post(
      root + `/capability/gewu-deployments/${d.deploymentId}/devices/${d.id}/files/PHOTO`,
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

  test('统一撤回智能体评审后显示已撤销且不可重提', async ({ page, request }) => {
    const data = application();
    const name = '评审撤回-' + randomUUID();
    data.fields.智能体应用项目名称 = name;
    const { entry } = await post(request, '/capability/agent-reviews', data, reviewer);
    const path = '/capability/agent-reviews/' + entry.id;
    await post(request, path + '/submit', { version: entry.version }, reviewer);
    await page.goto('/approvals');
    await chooseActor(page, reviewer);
    await page.goto(
      '/approvals?view=submitted&sourceType=AGENT_REVIEW&keyword=' + encodeURIComponent(name),
    );
    await page.getByTestId('approval-withdraw-' + entry.id).click();
    await page.getByTestId('approval-withdraw-submit-btn').click();
    await expect(page.getByRole('row').filter({ hasText: name })).toContainText('已撤销');
    await page.goto(path);
    await expect(page.getByTestId('capability-detail')).toContainText('已撤销');
    await expect(
      page.getByRole('button', { name: /提交评审|编辑申请|完成评审|退回修改/ }),
    ).toHaveCount(0);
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
    await expectImportRules(
      page,
      'preview',
      '导入不会自动提交评审。历史结果不会伪造数智审核记录。',
    );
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
      editor
        .getByRole('group', { name: '申请信息', exact: true })
        .getByTestId('import-group-title'),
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
    const name = '单删-' + randomUUID();
    await importDevices(request, [deviceRow(name), deviceRow(name, { 接入设备名称: '保留设备' })]);
    const [current, other] = await devicesFor(request, name);
    const path = '/capability/gewu-deployments/' + current.deploymentId + '/devices';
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
    expect(
      (await request.get(root + path + '/' + current.id, { headers: headers() })).status(),
    ).toBe(404);
    expect((await request.get(root + path + '/' + other.id, { headers: headers() })).status()).toBe(
      200,
    );
  });

  test('格物筛选只显示一个标准空态，恢复记录后清空提示', async ({ page, request }) => {
    const name = '空态-' + randomUUID();
    await importDevices(request, [deviceRow(name)]);
    await page.goto('/capability/gewu-devices?project=' + randomUUID());
    await chooseActor(page, ids.admin);
    const region = page.getByTestId('capability-list');
    await expect(region.getByText('当前筛选无匹配')).toHaveCount(1);
    await page.goto('/capability/gewu-devices?project=' + encodeURIComponent(name));
    await expect(region.getByText(name, { exact: true }).first()).toBeVisible();
    await expect(region.getByText('当前筛选无匹配')).toHaveCount(0);
  });
});

test.describe('intelligence-capability', () => {
  const admin = { 'X-NDI-Actor-Id': ids.admin };
  const group = '77777777-7777-4777-8777-777777777777';
  const groupHeaders = { 'X-NDI-Actor-Id': group };
  const city = { 'X-NDI-Actor-Id': ids.reporter };
  const api = 'http://127.0.0.1:18080/api/v1/capability/';
  const province = '本地演示省';

  for (const [kind, fields] of [
    [
      'wangwu',
      { 部署地点: '广东省', 具体名称: '万悟验收', 部署进度: '已部署', 版本更新日期: '2026.04.14' },
    ],
    [
      'agents-live',
      {
        省分智能化接口人: '省分接口',
        环节: '研发设计',
        应用项目名称: '测试应用项目',
        最终客户名称: '测试最终客户',
        智能体功能简述: '生产报表',
        是否为三方生态迁移: '否',
      },
    ],
    [
      'agents-development',
      {
        环节: '2-生产制造',
        状态: '待开发',
        智能体功能简述: '辅助处理服务请求',
        开发进度: '10.00%',
        智能体开发开始时间: '2026-07',
        是否计收: '已计收',
      },
    ],
  ] as const) {
    test(`${kind} 新增、修改、筛选、Excel 和更新时间`, async ({ page, request }) => {
      const reviewer = '验收-' + randomUUID();
      const root = api + kind;
      const row = {
        ...fields,
        接口人: reviewer,
        省分: province,
        ...(kind === 'wangwu' ? { 具体名称: reviewer } : {}),
        ...(kind === 'agents-live' ? { 智能体名称: reviewer } : {}),
      };
      const input = { provinceId: ids.province, fields: row };
      const ref = (await (await request.get(root + '/reference-data', { headers: admin })).json())
        .data;
      const outside = ref.provinces.find((option: { id: string }) => option.id !== ids.province);
      expect(
        (
          await request.post(root, { headers: city, data: { ...input, provinceId: outside.id } })
        ).status(),
      ).toBe(403);
      const created = await request.post(root, { headers: groupHeaders, data: input });
      expect(created.ok(), await created.text()).toBeTruthy();
      const first = (await created.json()).data;
      expect((await request.get(root + '/' + first.id, { headers: city })).status()).toBe(403);
      expect((await request.get(root + '/' + randomUUID(), { headers: admin })).status()).toBe(404);
      const edited = await request.put(root + '/' + first.id, {
        headers: admin,
        data: {
          version: first.version,
          entry:
            kind === 'agents-live'
              ? { ...input, fields: { ...row, 智能体包含组件情况: '' } }
              : input,
        },
      });
      expect(edited.ok(), await edited.text()).toBeTruthy();
      const second = (await edited.json()).data;
      expect(Date.parse(second.updatedAt)).toBeGreaterThan(Date.parse(first.updatedAt));
      if (kind === 'agents-development') {
        expect(ref.fields).toContain('是否计收');
        expect(ref.required).not.toContain('是否计收');
        expect(second.fields.是否计收).toBe('已计收');
        expect(ref.options['环节']).toEqual(['运营管理', '研发设计', '营销服务', '生产制造']);
        expect(ref.options['状态']).toEqual(['开发中', '已完成', '待开发']);
        for (const invalid of [
          { 开发进度: '101%' },
          { 智能体开发开始时间: '7月' },
          { 状态: '营销服务' },
        ]) {
          const response = await request.put(root + '/' + first.id, {
            headers: admin,
            data: { version: second.version, entry: { ...input, fields: { ...row, ...invalid } } },
          });
          expect(response.status()).toBe(400);
        }
      }
      if (kind === 'agents-live') {
        expect((await request.post(root, { headers: admin, data: input })).status()).toBe(409);
        for (const key of [
          '是否计收',
          '是否在计收表中出现',
          '是否在子辉的计收表出现',
          '是否同步到计收表',
        ]) {
          expect(ref.fields).not.toContain(key);
          expect(ref.required).not.toContain(key);
          expect(second.fields).not.toHaveProperty(key);
        }
        expect(ref.fields).toContain('计收月份');
        for (const field of ['环节', '智能体名称', '应用项目名称', '最终客户名称']) {
          expect(ref.required).toContain(field);
          const rejected = await request.post(root, {
            headers: admin,
            data: { ...input, fields: { ...row, [field]: '' } },
          });
          expect(rejected.status()).toBe(400);
          expect(await rejected.text()).toContain(field);
        }
        const tokenPath = root + '/' + first.id + '/tokens';
        const saved = await request.post(tokenPath, {
          headers: admin,
          data: { month: '2026-07', amount: '0' },
        });
        expect(saved.ok(), await saved.text()).toBeTruthy();
        const token = (await saved.json()).data;
        const afterToken = (
          await (await request.get(root + '/' + first.id, { headers: admin })).json()
        ).data;
        expect(Date.parse(afterToken.updatedAt)).toBeGreaterThan(Date.parse(second.updatedAt));
        expect(
          (
            await request.post(tokenPath, {
              headers: admin,
              data: { month: '2026-07', amount: '1' },
            })
          ).status(),
        ).toBe(409);
        const list = (await (await request.get(tokenPath, { headers: admin })).json()).data;
        expect(list).toEqual([{ id: token, month: '2026-07', amount: '0', screenshotId: null }]);
        const shot = tokenPath + '/' + token + '/screenshot';
        expect((await request.get(shot, { headers: city })).status()).toBe(403);
        expect((await request.get(shot, { headers: admin })).status()).toBe(404);
        const png = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lfoAAAAASUVORK5CYII=',
          'base64',
        );
        const init = await request.post(shot, {
          headers: admin,
          data: {
            originalName: 'token.png',
            mediaType: 'image/png',
            byteSize: png.length,
            sha256Hex: createHash('sha256').update(png).digest('hex'),
          },
        });
        expect(init.ok(), await init.text()).toBeTruthy();
        const intent = (await init.json()).data;
        expect(intent.uploadUrl).toMatch(/^\/ndi-documents\/staging\//);
        expect(
          (
            await request.put(intent.uploadUrl, { headers: intent.requiredHeaders, data: png })
          ).ok(),
        ).toBeTruthy();
        expect(
          (await request.post(shot + '/' + intent.documentId, { headers: admin })).ok(),
        ).toBeTruthy();
        const afterShot = (
          await (await request.get(root + '/' + first.id, { headers: admin })).json()
        ).data;
        expect(Date.parse(afterShot.updatedAt)).toBeGreaterThan(Date.parse(afterToken.updatedAt));
        const download = (await (await request.get(shot, { headers: admin })).json()).data;
        expect((await request.get(download.downloadUrl)).ok()).toBeTruthy();
        expect(
          (await (await request.get(root + '/' + first.id, { headers: admin })).json()).data
            .updatedAt,
        ).toBe(afterShot.updatedAt);
      }
      await page.goto('/capability/' + kind);
      await chooseActor(page, group);
      const createLabel =
        kind === 'wangwu'
          ? '新增万悟部署'
          : kind === 'agents-live'
            ? '新增已上线智能体'
            : '新增开发中智能体';
      await expect(
        page.getByRole('button', { name: new RegExp(`^(?:plus )?${createLabel}$`) }),
      ).toBeVisible();
      if (kind === 'agents-live') {
        const retired = /是否计收|是否在计收表中出现|是否在子辉的计收表出现|是否同步到计收表/;
        await page.getByRole('button', { name: /新增已上线智能体$/ }).click();
        const create = page.getByRole('dialog', { name: '新增已上线智能体' });
        await expect(create).toContainText('计收月份');
        await expect(create).not.toContainText(retired);
        await page.goto('/capability/agents-live/' + first.id);
        const edit = page.getByRole('dialog', { name: '已上线智能体指标追踪详情', exact: true });
        await edit
          .locator('.ant-drawer-header')
          .getByRole('button', { name: '编辑', exact: true })
          .click();
        await expect(edit.getByRole('button', { name: '保存智能体' })).toBeVisible();
        await expect(edit).not.toContainText(retired);
        await page.reload();
        await page.getByRole('button', { name: '查看截图', exact: true }).click();
        const screenshot = page.getByRole('dialog', { name: '月度截图' });
        await expect(
          screenshot.getByRole('img', { name: '月度 Token 截图', exact: true }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
        const downloaded = page.waitForEvent('download');
        await page.getByRole('button', { name: '下载截图', exact: true }).click();
        expect((await downloaded).suggestedFilename()).toBe('token.png');
        await page.goto('/capability/' + kind);
      }

      await page.getByRole('link', { name: /^(?:upload )?Excel 导入$/ }).click();
      if (kind === 'agents-live') {
        const tabs = page.getByRole('dialog').getByRole('tab');
        const tabNames = ['Excel 已上线智能体指标追踪导入', '月度 Token 导入'];
        await expect(tabs).toHaveText(tabNames);
        await tabs.nth(1).click();
        await expect(tabs).toHaveText(tabNames);
        await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
        await tabs.nth(0).click();
        await expect(tabs).toHaveText(tabNames);
        await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
      }
      const deployment = { ...row, 版本更新日期: '2026/4/14' };
      const legacyLiveExcelRow = {
        ...row,
        是否计收: '旧值',
        是否同步到计收表: '旧值',
        是否在计收表中出现: '旧值',
        是否在子辉的计收表出现: '否',
        应用项目名称: 'Excel 应用项目',
      };
      const restart = page.getByRole('button', { name: '从头导入', exact: true });
      await expect(restart.or(page.getByTestId('import-upload-prompt'))).toBeVisible();
      if (await restart.isVisible()) await restart.click();
      await expectImportRules(page, 'upload', '选择 Excel 工作表并核对映射。月份请填写 YYYY-MM。');
      await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
        name: '指标.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook(
          kind === 'agents-development'
            ? [
                { ...row, 环节: '4-营销服务' },
                { ...row, 智能体开发开始时间: '7月' },
                { ...row, 开发进度: '101%' },
              ]
            : kind === 'wangwu'
              ? [
                  { ...deployment, 具体名称: reviewer + '-导入' },
                  { ...deployment, 部署地点: '' },
                  deployment,
                  { ...deployment, 具体名称: reviewer + '-缺日', 版本更新日期: '202605' },
                ]
              : [legacyLiveExcelRow, { ...legacyLiveExcelRow, 应用项目名称: '测试应用项目' }],
        ),
      });
      await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
      await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
      await expectImportRules(page, 'preview', '确认后导入选中的通过行。');
      if (kind === 'agents-live') {
        await expect(page.getByText(/系统内已存在相同业务唯一键/)).toBeVisible();
        await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
        const correction = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
        await expect(correction).not.toContainText(
          /是否计收|是否在计收表中出现|是否在子辉的计收表出现|是否同步到计收表/,
        );
        await expect(
          correction
            .getByRole('group', { name: '基础与归属', exact: true })
            .getByTestId('import-group-title'),
        ).toHaveText('基础与归属');
        await expect(
          importSelection(correction.getByRole('combobox', { name: '省分', exact: true })),
        ).toHaveAttribute('data-import-value', province);
        await expect(
          correction.getByRole('textbox', { name: '省分智能化接口人', exact: true }),
        ).toHaveValue('省分接口');
        await page.keyboard.press('Escape');
        await expect(correction).toHaveCount(0);
      }
      if (kind === 'wangwu') {
        await expect(page.getByText(/版本更新日期须为有效日期/)).toBeVisible();
        const preview = page.getByRole('table', { name: '万悟部署情况导入预检结果', exact: true });
        const row = (number: number) =>
          preview.getByRole('row').filter({
            has: page.getByRole('button', { name: `查看／修正第 ${number} 行`, exact: true }),
          });
        await expect(row(4).getByText(/部署地点不能为空/)).toBeVisible();
        await expect(row(5)).toContainText('与文件内前序记录重复');
        for (const number of [4, 5]) {
          await expect(row(number).getByText(/系统内已存在相同业务唯一键/)).toBeVisible();
          await expect(row(number).getByRole('checkbox')).toBeDisabled();
        }
        await page.getByRole('button', { name: '查看／修正第 3 行' }).click();
        const correction = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
        await expect(
          correction
            .getByRole('group', { name: '基础与部署信息', exact: true })
            .getByTestId('import-group-title'),
        ).toHaveText('基础与部署信息');
        await expect(
          importSelection(correction.getByRole('combobox', { name: '省分', exact: true })),
        ).toHaveAttribute('data-import-value', province);
        await expect(correction.getByRole('textbox', { name: '部署地点' })).toHaveValue('广东省');
        await expect(correction.getByRole('combobox', { name: '部署进度' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(correction).toHaveCount(0);
      }
      if (kind === 'agents-development') {
        await expect(page.getByText(/智能体开发开始时间须填写年份和月份/)).toBeVisible();
        await expect(page.getByText(/开发进度须在 0–100%/)).toBeVisible();
        const failureExport = page.waitForEvent('download');
        await page.getByRole('button', { name: '导出预检失败原始数据' }).click();
        expect((await failureExport).suggestedFilename()).toMatch(/导入预检失败原始数据\.xlsx$/);
        await page.getByRole('button', { name: '查看／修正第 3 行' }).click();
        const correction = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
        await expect(
          correction
            .getByRole('group', { name: '基础与归属', exact: true })
            .getByTestId('import-group-title'),
        ).toHaveText('基础与归属');
        await expect(
          importSelection(correction.getByRole('combobox', { name: '省分', exact: true })),
        ).toHaveAttribute('data-import-value', province);
        await expect(
          importSelection(correction.getByRole('combobox', { name: '状态', exact: true })),
        ).toHaveAttribute('data-import-value', '待开发');
        const phase = correction.getByRole('combobox', { name: '环节', exact: true });
        await phase.click();
        await expect(
          page
            .locator('.ant-select-dropdown:visible')
            .getByRole('option', { name: '生产制造', exact: true }),
        ).toBeVisible();
        await phase.press('Escape');
        await expect(phase).toHaveAttribute('aria-expanded', 'false');
        await expect(correction).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(correction).toHaveCount(0);
        expect(
          (await (await request.get(root + '/' + first.id, { headers: admin })).json()).data
            .updatedAt,
        ).toBe(second.updatedAt);
      }
      await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
      await expect(page.getByRole('heading', { name: '导入任务已完成' })).toBeVisible();
      await page.goto('/capability/' + kind);
      await page.getByRole('textbox', { name: '接口人', exact: true }).fill(reviewer);
      if (kind === 'wangwu') {
        await page.getByRole('textbox', { name: '部署地点', exact: true }).fill('广东省');
      }
      await page.getByRole('button', { name: '查询', exact: true }).click();
      const matching = page.locator('tbody tr').filter({ hasText: reviewer });
      await expect(matching).toHaveCount(2);
      if (kind !== 'wangwu') {
        await expect(page.getByRole('columnheader', { name: '智能体功能简述' })).toHaveCount(0);
      }
      if (kind === 'agents-live') {
        await expect(matching.filter({ hasText: 'Excel 应用项目' })).toHaveCount(1);
        await expect(matching.filter({ hasText: '测试应用项目' })).toHaveCount(1);
      }
      if (kind === 'agents-development') {
        await expect(matching.filter({ hasText: '营销服务' })).toHaveCount(1);
        await expect(matching.filter({ hasText: '待开发' })).toHaveCount(2);
      }
      await expect(matching.first()).toContainText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
      const detail = matching.first().getByRole('button', { name: '详情', exact: true });
      const region = page.getByRole('region', { name: '能力指标明细' });
      if (kind === 'agents-development') {
        const cell = matching
          .first()
          .locator('td.ant-table-cell-fix-end,td.ant-table-cell-fix-right');
        await expect(cell.getByRole('button', { name: '转为已上线' })).toBeVisible();
        const header = region.locator('th.ant-table-cell-fix-end,th.ant-table-cell-fix-right');
        expect((await cell.boundingBox())!.width).toBe((await header.boundingBox())!.width);
        expect(await cell.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      await verifyStickyAction(region, detail);
      const content = region.locator('.ant-table-content');
      await content.evaluate((el) => {
        el.scrollLeft = 0;
      });
      const listUrl = page.url();
      const title =
        {
          wangwu: '万悟部署情况',
          'agents-live': '已上线智能体指标追踪',
          'agents-development': '开发中智能体指标追踪',
        }[kind] + '详情';
      const modal = page.getByRole('dialog', { name: title, exact: true });
      const close = modal.locator('.ant-drawer-close');
      const scrollAtClick = await content.evaluateHandle((el) => {
        const measurement = { left: -1 };
        el.addEventListener(
          'click',
          () => {
            measurement.left = el.scrollLeft;
          },
          { capture: true, once: true },
        );
        return measurement;
      });
      await detail.click();
      expect(await scrollAtClick.evaluate((measurement) => measurement.left)).toBe(0);
      await scrollAtClick.dispose();
      await expect(modal).toBeVisible();
      await page.reload();
      await expect(page.getByText('更新时间（北京时间）', { exact: true })).toBeVisible();
      await expectDescription(modal, kind === 'wangwu' ? '部署地点' : '智能体功能简述');
      if (kind === 'agents-live') {
        await expect(modal).not.toContainText(
          /是否计收|是否在计收表中出现|是否在子辉的计收表出现|是否同步到计收表/,
        );
        await expectDescription(modal, '计收月份');
      }
      if (kind !== 'wangwu') {
        const summary = modal
          .locator('.ant-descriptions-item-label')
          .filter({ hasText: '智能体功能简述' });
        await expect(summary.locator('xpath=following-sibling::*[1]')).toHaveText(
          fields.智能体功能简述,
        );
      }
      await close.click();
      await expect(modal).toHaveCount(0);
      await expect(page).toHaveURL(listUrl);
      await detail.click();
      await modal
        .locator('.ant-drawer-header')
        .getByRole('button', { name: '编辑', exact: true })
        .click();
      const editor = page.getByTestId('capability-detail');
      await editor.getByLabel('接口人', { exact: true }).fill(reviewer + '-更新');
      await modal
        .getByRole('button', { name: kind === 'wangwu' ? '保存部署' : '保存智能体' })
        .click();
      await expect(
        modal.getByRole('button', { name: kind === 'wangwu' ? '保存部署' : '保存智能体' }),
      ).toHaveCount(0);
      await close.click();
      await expect(modal).toHaveCount(0);
      await expect(page).toHaveURL(listUrl);
      await page.getByRole('textbox', { name: '接口人', exact: true }).fill(reviewer + '-更新');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await expect(page.locator('tbody tr').filter({ hasText: reviewer + '-更新' })).toHaveCount(1);
      if (kind === 'wangwu')
        await expect(page.locator('tbody tr').filter({ hasText: '2026-04-14' })).toHaveCount(1);
    });
  }
});

test.describe('monthly-token-failure-export', () => {
  test('月度 Token 导出合并失败月份，重新预检后隐藏已通过批次的下载按钮', async ({
    page,
    request,
  }) => {
    const name = '月度失败导出-' + randomUUID();
    const created = await request.post('http://127.0.0.1:18080/api/v1/capability/agents-live', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        provinceId: ids.province,
        fields: {
          省分: '本地演示省',
          接口人: '验收',
          省分智能化接口人: '省分接口',
          智能体名称: name,
          智能体功能简述: '月度用量登记',
          环节: '研发设计',
          应用项目名称: name,
          最终客户名称: '客户',
          是否为三方生态迁移: '否',
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const { id } = (await created.json()).data;
    await page.goto('/capability/agents-live/import?type=monthly-token');
    await chooseActor(page, ids.admin);
    await expectImportRules(
      page,
      'token',
      '上传原有横表，文件最大 20 MB。填写统计年份。按省分、智能体名称和应用项目名称匹配已有记录，也可在 Excel 中填写「系统ID」。导入只读取文字和用量，忽略内嵌图片、截图链接及图片公式；截图可在明细中手动补录。',
    );
    const exportButton = page.getByRole('button', { name: '导出预检失败原始数据', exact: true });
    const chooseFile = (rows: Record<string, string>[]) =>
      setAntdUploadFiles(page.getByRole('dialog'), {
        name: '月度用量.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook(rows, {}, undefined, false),
      });
    await expect(exportButton).toHaveCount(0);
    await page.getByLabel('统计年份', { exact: true }).fill('2026');
    await chooseFile([
      {
        系统ID: id,
        '9月Token量（万）': '格式错误',
        '10月Token量（万）': '1',
        '12月Token量（万）': '0',
      },
      { 系统ID: id, '9月Token量（万）': '', '10月Token量（万）': '2', '12月Token量（万）': '' },
    ]);
    await page.getByRole('button', { name: '开始预检', exact: true }).click();
    const ready = page.getByRole('table', { name: '月度 Token 预检结果' });
    await expect(ready.getByRole('row').filter({ hasText: /2026-09.*失败/ })).toHaveCount(1);
    await expect(ready.getByRole('row').filter({ hasText: /2026-10.*失败/ })).toHaveCount(2);
    await expect(ready.getByRole('row').filter({ hasText: /2026-12.*通过/ })).toHaveCount(1);
    const downloading = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('月度 Token 导入预检失败原始数据.xlsx');
    expect(await download.failure()).toBeNull();
    await expect(ready).toBeVisible();
    await chooseFile([{ '*系统ID（必填，例：12）': id, '12月Token量（万）（选填，例：50）': '0' }]);
    await page.getByRole('button', { name: '开始预检', exact: true }).click();
    await expect(ready.getByRole('row').filter({ hasText: /2026-12.*通过/ })).toHaveCount(1);
    await expect(exportButton).toHaveCount(0);
    await page.getByRole('button', { name: '确认导入 1 条', exact: true }).click();
    await expect(
      page.getByTestId('monthly-token-import').getByText('已处理 1 条月度记录。', { exact: true }),
    ).toBeVisible();
    await expect(ready).toHaveCount(0);
  });
});

test.describe('wangwu-cockpit', () => {
  const year = Number(
    new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(
      new Date(),
    ),
  );
  const annual = {
    year,
    currentMonth: 1,
    availableYears: [year],
    deployments: 0,
    deployedProvinces: 0,
  };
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
    await installNationalBoundary(context);
    const before = await overview(request);
    const reference = await request.get(root + '/agents-live/reference-data', { headers });
    const provinces = (await reference.json()).data.provinces as { id: string; name: string }[];
    const other = provinces.find((p) => p.id !== ids.province)!;
    const suffix = randomUUID();
    const customer = '万悟验收客户' + suffix;
    const fields = {
      接口人: '验收接口人',
      上线月份: before.year + '-01',
      省分智能化接口人: '验收联系人',
      环节: '运营管理',
      智能体名称: '电力安全培训智能体' + suffix,
      应用项目名称: '验收项目' + suffix,
      最终客户名称: customer,
      智能体功能简述: '培训与运维知识问答',
      是否为三方生态迁移: '否',
    };
    const live = await create(
      request,
      'agents-live',
      ids.province,
      { ...fields, 上线月份: before.year - 1 + '-01' },
      ids.reporter,
    );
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
      await create(
        request,
        'agents-development',
        ids.province,
        { ...fields, 智能体开发开始时间: before.year + '-01' },
        ids.reporter,
      );
    await create(request, 'wangwu', other.id, {
      接口人: '部署接口人',
      部署地点: '企业',
      具体名称: '部署验收' + suffix,
      部署进度: '已部署',
    });
    for (const [id, month, amount] of [
      [live.id, before.year + '-01', '100'],
      [live.id, before.year - 1 + '-11', '12.3456'],
      [remote.id, before.year + '-01', '30'],
    ] as const) {
      const response = await request.post(root + '/agents-live/' + id + '/tokens', {
        headers,
        data: { month, amount },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
    }
    const after = await overview(request);
    expect(after.agents - before.agents).toBe(4);
    expect(after.customerRanking.find((row) => row.name === customer)?.count).toBe(1);
    expect(after.deployments - before.deployments).toBe(1);
    expect(Number(after.tokenAmount) - Number(before.tokenAmount)).toBeCloseTo(130, 4);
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
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await expandSidebarGroup(page, '驾驶舱');
    const popupEvent = context
      .waitForEvent('page')
      .then((popup) => ({ popup, guard: attachAntdConsoleGuard(popup) }));
    await page.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true }).click();
    const { popup, guard } = await popupEvent;
    await expect(popup.getByRole('heading', { name: '万悟能力指标驾驶舱' })).toBeVisible();
    await expect(popup).toHaveTitle(/万悟能力指标驾驶舱/);
    await expect(popup.getByRole('navigation', { name: '模块导航' })).toHaveCount(0);
    await page.getByRole('link', { name: '万悟能力指标驾驶舱', exact: true }).click();
    expect(context.pages()).toHaveLength(2);
    await expect(popup.getByRole('group', { name: '省分年度 Token 地图' })).toBeVisible();
    await expect(popup.getByTestId('dashboard-map')).toHaveAttribute('data-boundaries', '34');
    await expect(popup.getByTestId('dashboard-map').getByRole('button')).toHaveCount(0);
    // 裸省分按钮与旧跳转链接已移除；以现存客户展开按钮验证真实键盘能力。
    const keyboardExpand = popup.getByRole('button', { name: '展开' + customer, exact: true });
    await keyboardExpand.focus();
    await popup.keyboard.press('Enter');
    await expect(
      popup.getByRole('button', { name: '收起' + customer, exact: true }),
    ).toHaveAttribute('aria-expanded', 'true');
    await popup.keyboard.press('Enter');
    await expect(keyboardExpand).toHaveAttribute('aria-expanded', 'false');
    for (const [width, height] of [
      [1920, 1080],
      [1440, 1000],
      [1440, 850],
      [1280, 720],
    ]) {
      await popup.setViewportSize({ width, height });
      const board = popup.getByTestId('wangwu-board');
      await assertFrozenCockpit(popup, 'wangwu-board');
      await expect(popup.getByTestId('wangwu-board')).toHaveAttribute('data-theme', 'dark');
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
      await assertStageReachable(popup, 'wangwu-board');
      await popup.screenshot({ path: info.outputPath('wangwu-' + width + '-' + height + '.png') });
    }
    await popup.reload();
    await expect(popup.getByRole('heading', { name: '万悟能力指标驾驶舱' })).toBeVisible();
    await expect(popup).toHaveTitle(/万悟能力指标驾驶舱/);
    await popup.close();
  });
  test('加载失败重试、空态及权限失效清除旧数据', async ({ page }) => {
    await page.goto('/projects');
    await chooseActor(page, ids.admin);
    await page.route('**/api/v1/capability/wangwu-cockpit*', (route) =>
      route.fulfill({ status: 503, json: { detail: '暂时不可用' } }),
    );
    await page.goto('/workbench/wangwu');
    await expect(page.getByRole('alert')).toContainText('暂时不可用');
    await page.unroute('**/api/v1/capability/wangwu-cockpit*');
    const empty: WangwuOverview = {
      ...annual,
      authorizedProvinces: ['广东省'],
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
    await page.route('**/api/v1/capability/wangwu-cockpit*', (route) =>
      route.fulfill({ json: { code: 'OK', data: empty } }),
    );
    await page.getByRole('button', { name: '重新加载' }).click();
    await expect(page.getByText('暂无可见的已上线智能体记录')).toBeVisible();
    await page.unroute('**/api/v1/capability/wangwu-cockpit*');
    await page.route('**/api/v1/capability/wangwu-cockpit*', (route) =>
      route.fulfill({ status: 403, json: { detail: '无读取权限' } }),
    );
    await page.getByRole('button', { name: '刷新数据', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('无读取权限');
    await expect(page.getByRole('region', { name: '能力核心指标' })).toHaveCount(0);
  });

  test('长客户名单独立滚动、固定表头及客户键盘展开', async ({ page, context }) => {
    await installNationalBoundary(context);
    await page.goto('/projects');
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
      ...annual,
      authorizedProvinces: ['广东省', '海南省'],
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
    await page.route('**/api/v1/capability/wangwu-cockpit*', (route) =>
      route.fulfill({ json: { code: 'OK', data: fixture } }),
    );
    await page.goto('/workbench/wangwu');
    // 负责人永久移除省分裸按钮；保留真实客户名单键盘展开场景。
    await expect(
      page.getByRole('group', { name: '省分年度 Token 地图' }).locator('svg'),
    ).toBeVisible();
    await expect(page.getByTestId('dashboard-map').getByRole('button')).toHaveCount(0);
    const scroll = page.getByRole('region', { name: '客户维度 · 年度 Token 使用分析' });
    const last = customers.at(-1)!;
    const button = page.getByRole('button', { name: '展开' + last.name, exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('button', { name: '收起' + last.name, exact: true }),
    ).toHaveAttribute('aria-expanded', 'true');
    const metrics = page.getByRole('region', { name: '能力核心指标' });
    await expect(metrics.getByTestId('dashboard-kpi')).toHaveCount(4);
    for (const label of [
      '年度新增智能体',
      '年度 Token 用量',
      '年度新增智能体客户数',
      '万悟已部署 · 当前存量',
    ])
      await expect(metrics.getByText(label, { exact: true })).toBeVisible();
    await expect(metrics.getByRole('link')).toHaveCount(0);
    await expect(metrics.getByRole('button')).toHaveCount(0);
    await expect(metrics.locator('[tabindex], [role=button], [onclick]')).toHaveCount(0);
    await metrics.scrollIntoViewIfNeeded();
    await expect(metrics).toBeInViewport();
    expect(await page.pageErrors({ filter: 'since-navigation' })).toEqual([]);
    const messages = await page.consoleMessages({ filter: 'since-navigation' });
    expect(messages.filter((m) => m.type() === 'error').map((m) => m.text())).toEqual([]);
    await assertFrozenCockpit(page, 'wangwu-board');
  });
});

test.describe('import-revenue-device-dec07', () => {
  const root = 'http://127.0.0.1:18080/api/v1';
  async function post(request: APIRequestContext, path: string, data: unknown, actor = ids.admin) {
    const response = await request.post(root + path, {
      headers: { 'X-NDI-Actor-Id': actor },
      data,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data;
  }
  test('设备独立明细筛选、详情往返、编辑与当前筛选下载，PC固定操作可用', async ({
    page,
    request,
  }, info) => {
    const name = '设备独立页-' + randomUUID();
    const deviceFields = {
      接入设备名称: '长设备名称'.repeat(12),
      当月新增接入设备数量: '2',
      设备是否可直接连网: '是',
      设备连网方式: '工业网关',
      '接入协议（平台侧）': 'MQTT',
      '接入协议（设备侧）': 'Modbus',
      '日均数据采集量（条）': '1000',
      使用物模型名称: '标准设备物模型',
      '物模型 TDL': '{code:00001}',
    };
    await importDevices(request, [deviceRow(name, deviceFields)]);
    const [device] = await devicesFor(request, name);
    await page.goto(
      '/capability/gewu-devices?project=' + encodeURIComponent(name) + '&from=2026-10&to=2026-10',
    );
    await chooseActor(page, ids.admin);
    const table = page.getByRole('table', { name: '已部署格物项目明细' });
    await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await table.locator('..').evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      const button = table.getByRole('button', { name: '详情', exact: true });
      await expect(button).toBeInViewport();
      const rect = await button.boundingBox();
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`devices-${width}.png`) });
    }
    await table.getByRole('button', { name: '详情', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(device.id));
    await page.reload();
    await page.locator('.ant-drawer-body').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const detailDialog = page.getByRole('dialog', { name: '设备明细详情' });
    await expect(detailDialog.locator('.ant-drawer-close')).toBeInViewport();
    await expect(detailDialog.getByText('客户全称', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '编辑明细' }).click();
    const editor = detailDialog;
    await expect(page.getByRole('dialog', { name: '修改设备明细' })).toHaveCount(0);
    await editor.getByLabel('接入设备名称', { exact: false }).fill('已修改设备');
    await editor.getByTestId('gewu-device-save-btn').click();
    await expect(editor.getByTestId('gewu-device-save-btn')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '已修改设备' })).toBeVisible();
    await page.getByRole('dialog').last().locator('.ant-drawer-close').click();
    await expect(page).toHaveURL(/from=2026-10/);
    const download = page.waitForEvent('download');
    await page.getByTestId('gewu-device-export-btn').getByRole('button').click();
    await page.getByRole('button', { name: '确认导出', exact: true }).click();
    expect((await download).suggestedFilename()).toContain('已部署格物项目明细');
    expect(page.context().pages()).toHaveLength(1);
    await page.goto('/capability/gewu-devices/import');
    await expectImportRules(
      page,
      'upload',
      '统计月份为 YYYY-MM；按项目名称匹配已有项目，未命中时自动建档。同名项目须与已有项目的省分、地市、客户名称一致且在导入权限范围内。只导入文字与设备字段，不读取图片、链接及附件。重复导入将新增明细。',
    );
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '设备明细.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook(
        [
          {
            统计月份: '202610',
            所属省分: '本地演示',
            所属地市: '本地演示市',
            客户名称: '客户全称',
            项目名称: name,
            ...deviceFields,
          },
        ],
        { 所属省分: '所属省分（必填，例：广东省）' },
      ),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expectImportRules(page, 'preview', '确认后新增所选设备明细，其他行放弃。');
    await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
    const correction = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
    await expect(
      correction
        .getByRole('group', { name: '归属项目', exact: true })
        .getByTestId('import-group-title'),
    ).toHaveText('归属项目');
    await expect(
      importSelection(correction.getByRole('combobox', { name: '所属省分', exact: true })),
    ).toHaveAttribute('data-import-value', '本地演示省');
    await expect(
      importSelection(correction.getByRole('combobox', { name: '所属地市', exact: true })),
    ).toHaveAttribute('data-import-value', '本地演示市');
    await correction.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    await expect(correction).toHaveCount(0);
    await page.getByRole('button', { name: '选择全部通过行', exact: true }).click();
    await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  });

  test('月度 Token 新增同时补截图，零用量、查看下载和更新时间正常', async ({
    page,
    request,
    browserName,
  }, info) => {
    test.slow();
    const agent = await post(request, '/capability/agents-live', {
      provinceId: ids.province,
      fields: {
        接口人: '测试接口人',
        省分智能化接口人: '本省接口人',
        环节: '研发设计',
        智能体名称: '带截图智能体-' + randomUUID(),
        应用项目名称: '应用项目',
        最终客户名称: '最终客户',
        智能体功能简述: '验证月度 Token',
        是否为三方生态迁移: '否',
      },
    });
    await page.goto('/capability/agents-live/' + agent.id);
    await chooseActor(page, ids.admin);
    await page.getByRole('button', { name: '新增月度记录', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '新增月度记录', exact: true });
    await fillAntdDatePicker(page, dialog.getByLabel('统计月份', { exact: true }), '2026-10');
    await dialog.getByLabel('Token 量（万）', { exact: true }).fill('0');
    for (const action of ['paste', 'drop'] as const) {
      await transferImage(dialog.getByTestId('token-image-upload'), action, action + '.png');
      await expect(dialog.getByRole('img', { name: action + '.png', exact: true })).toBeVisible();
      await dialog.getByTestId('token-image-remove').click();
    }
    if (browserName === 'chromium') {
      await pasteWithShortcut(dialog.getByTestId('token-image-upload'));
      await dialog.getByTestId('token-image-remove').click();
    }
    const tokenFile = {
      name: 'Token验收.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    };
    await setAntdUploadFiles(dialog, tokenFile);
    await dialog.getByRole('button', { name: '保存月度记录' }).click();
    await expect(dialog).toHaveCount(0);
    const table = page.getByRole('table', { name: '月度 Token 记录' });
    await expect(table.getByRole('button', { name: '查看截图', exact: true })).toBeVisible();
    const response = await request.get(root + '/capability/agents-live/' + agent.id + '/tokens', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
    });
    const tokens = (await response.json()).data;
    expect(tokens[0].amount).toBe('0');
    expect(tokens[0].screenshotId).toBeTruthy();
    const updated = await request.get(root + '/capability/agents-live/' + agent.id, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
    });
    expect((await updated.json()).data.updatedAt > agent.updatedAt).toBeTruthy();
    await table.getByRole('button', { name: '查看截图', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '月度截图', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    const download = page.waitForEvent('download');
    await table.getByRole('button', { name: '下载截图', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('Token验收.png');
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: info.outputPath('token-' + width + '.png') });
    }
    const tokenPath = '/api/v1/capability/agents-live/' + agent.id + '/tokens';
    const shot = tokenPath + '/' + tokens[0].id + '/screenshot';
    const headers = { 'X-NDI-Actor-Id': ids.admin };
    async function readTokens() {
      const response = await request.get('http://127.0.0.1:18080' + tokenPath, { headers });
      expect(response.ok()).toBeTruthy();
      return (await response.json()).data;
    }
    const writes: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'DELETE' && r.url().includes(shot + '/')) {
        expect(r.postData()).toBeNull();
        writes.push(new URL(r.url()).pathname);
      }
    });
    const targetRow = table.getByRole('row').filter({ hasText: '2026-10' });
    const remove = targetRow.getByTestId('token-image-delete');
    const confirm = page.getByTestId('token-delete-confirm');
    await remove.click();
    await expect(page.getByText(/仅删除该截图，月度用量保留/)).toBeVisible();
    await page.getByTestId('token-delete-cancel').click();
    await expect(confirm).toHaveCount(0);
    expect(writes).toEqual([]);

    // 模拟只读快照，随后恢复集团编辑账号的真实权限，完成并发替换。
    const other = await page.context().newPage();
    const account = '**/api/v1/projects/me';
    await other.route(account, async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.data.permissions = json.data.permissions.filter(
        (key: string) => key !== 'capability.agents_live:edit',
      );
      await route.fulfill({ response, json });
    });
    await other.goto('/capability/agents-live/' + agent.id);
    await chooseActor(other, '77777777-7777-4777-8777-777777777777');
    await expect(other.getByRole('button', { name: '查看截图' })).toBeVisible();
    await expect(other.getByTestId('token-image-delete')).toHaveCount(0);
    await expect(other.getByTestId('token-image-open')).toHaveCount(0);
    await other.unroute(account);
    await other.reload();
    await remove.click();
    await other.getByTestId('token-image-open').click();
    const zone = other.getByTestId('token-image-upload');
    await zone.locator('input[type=file]').setInputFiles({
      ...tokenFile,
      name: '撤销.png',
    });
    await other.getByTestId('token-image-remove').click();
    await other
      .getByRole('dialog', { name: '上传月度截图', exact: true })
      .getByTestId('modal-cancel-btn')
      .click();
    await expect(zone).toHaveCount(0);
    expect(await readTokens()).toEqual(tokens);
    await other.getByTestId('token-image-open').click();
    await transferImage(zone, 'drop', '失败.png');
    await other.route(
      '**' + shot,
      (route) => route.fulfill({ status: 400, json: { code: 'INVALID', message: '截图上传失败' } }),
      { times: 1 },
    );
    await other
      .getByRole('dialog', { name: '上传月度截图', exact: true })
      .getByTestId('modal-submit-btn')
      .click();
    await expect(other.getByText('截图上传失败')).toBeVisible();
    expect(await readTokens()).toEqual(tokens);
    await other.getByTestId('token-image-remove').click();
    await transferImage(zone, 'paste', '新截图.png');
    await other
      .getByRole('dialog', { name: '上传月度截图', exact: true })
      .getByTestId('modal-submit-btn')
      .click();
    await expect(zone).toHaveCount(0);
    const [latest] = await readTokens();
    expect(latest.screenshotId).toBeTruthy();
    expect(latest.screenshotId).not.toBe(tokens[0].screenshotId);
    const secondId = await post(request, '/capability/agents-live/' + agent.id + '/tokens', {
      month: '2026-11',
      amount: '123',
    });
    await other.reload();
    const secondRow = other.getByRole('row').filter({ hasText: '2026-11' });
    await secondRow.getByTestId('token-image-open').click();
    await transferImage(zone, 'drop', '保留.png');
    await other
      .getByRole('dialog', { name: '上传月度截图', exact: true })
      .getByTestId('modal-submit-btn')
      .click();
    await expect(zone).toHaveCount(0);
    const remaining = (await readTokens()).find((row: { id: string }) => row.id === secondId);
    expect(remaining.screenshotId).toBeTruthy();
    await other.close();

    const refresh = page.waitForResponse(
      (r) => r.url().endsWith(tokenPath) && r.request().method() === 'GET',
    );
    await confirm.click();
    await refresh;
    await expect(page.getByText('截图已变化，请刷新后重试')).toBeVisible();
    await expect(page.getByText('月度 Token 信息已更新')).toHaveCount(0);
    expect(writes).toEqual([shot + '/' + tokens[0].screenshotId]);
    expect(await readTokens()).toEqual(expect.arrayContaining([latest, remaining]));
    await expect(table.getByText('2026-11')).toBeVisible();
    await remove.click();
    await page.route(
      '**' + shot + '/' + latest.screenshotId,
      (route) =>
        route.fulfill({ status: 403, json: { code: 'FORBIDDEN', message: '无权删除截图' } }),
      { times: 1 },
    );
    await confirm.click();
    await expect(page.getByText('无权删除截图')).toBeVisible();
    await page.getByTestId('token-delete-cancel').click();
    await expect(confirm).toHaveCount(0);
    expect(await readTokens()).toEqual(expect.arrayContaining([latest, remaining]));
    expect(writes.pop()).toBe(shot + '/' + latest.screenshotId);
    await remove.click();
    const deleted = page.waitForResponse(
      (r) =>
        r.url().endsWith(shot + '/' + latest.screenshotId) && r.request().method() === 'DELETE',
    );
    await confirm.evaluate((button) => {
      if (button instanceof HTMLButtonElement) {
        button.click();
        button.click();
      }
    });
    expect((await deleted).status()).toBe(200);
    await expect(remove).toHaveCount(0);
    expect(writes).toEqual([shot + '/' + tokens[0].screenshotId, shot + '/' + latest.screenshotId]);
    await page.reload();
    await expect(targetRow.getByTestId('token-image-open')).toHaveText('上传截图');
    await expect(table.getByText('2026-10')).toBeVisible();
    const finalRows = await readTokens();
    expect(finalRows).toHaveLength(2);
    expect(finalRows).toEqual(
      expect.arrayContaining([{ ...tokens[0], screenshotId: null }, remaining]),
    );
    expect((await request.get('http://127.0.0.1:18080' + shot, { headers })).status()).toBe(404);
  });
});

test.describe('draft-deletion-network-import', () => {
  const api = 'http://127.0.0.1:18080/api/v1',
    reviewer = '55555555-5555-4555-8555-555555555555';
  const as = (actor: string) => ({ 'X-NDI-Actor-Id': actor });
  async function draft(request: APIRequestContext) {
    const fields = {
      接口人: '删除验收接口人',
      合同编号: randomUUID(),
      智能体应用项目名称: '删除草稿验收项目',
      最终客户名称: '测试客户',
      项目状态: '未立项',
      '申请认定金额（万元）': '10',
    };
    const response = await request.post(api + '/capability/agent-reviews', {
      headers: as(reviewer),
      data: { provinceId: ids.province, fields },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).data;
  }

  test('草稿列表支持取消与确认删除，保留筛选并释放合同编号', async ({ page, request }, info) => {
    const v = await draft(request),
      contract = v.entry.fields['合同编号'];
    const denied = await request.delete(
      api + '/capability/agent-reviews/' + v.entry.id + '?version=' + v.entry.version,
      { headers: as(reviewer) },
    );
    expect(denied.status()).toBe(403);
    await page.goto('/capability/agent-reviews?view=DRAFT&search=' + contract);
    await chooseActor(page, ids.admin);
    const table = page.getByRole('table', { name: '智能体评审记录' });
    await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
    await table.getByRole('button', { name: '删除草稿', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: '确认删除草稿' });
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(1);
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await table.getByRole('button', { name: '删除草稿', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '确认删除草稿' });
      await expect(dialog.getByRole('button', { name: '确认删除', exact: true })).toBeInViewport();
      await page.screenshot({ path: info.outputPath('draft-delete-confirm-' + width + '.png') });
      if (width === 1440) await dialog.getByRole('button', { name: '取消', exact: true }).click();
    }
    await dialog.getByRole('button', { name: '确认删除', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(contract));
    expect(
      (
        await request.get(api + '/capability/agent-reviews/' + v.entry.id, {
          headers: as(reviewer),
        })
      ).status(),
    ).toBe(404);
    const reused = await request.post(api + '/capability/agent-reviews', {
      headers: as(reviewer),
      data: { provinceId: ids.province, fields: v.entry.fields },
    });
    expect(reused.ok(), await reused.text()).toBe(true);
  });

  test('详情删除返回原列表，待评审记录无删除入口并拒绝直接请求', async ({ page, request }) => {
    let v = await draft(request);
    const query = 'view=DRAFT&search=' + v.entry.fields['合同编号'];
    await page.goto('/capability/agent-reviews/' + v.entry.id + '?' + query);
    await chooseActor(page, ids.admin);
    await page.getByRole('button', { name: '删除草稿', exact: true }).click();
    await page
      .getByRole('dialog', { name: '确认删除草稿' })
      .getByRole('button', { name: '确认删除', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp('/capability/agent-reviews\\?' + query));
    v = await draft(request);
    const submitted = await request.post(
      api + '/capability/agent-reviews/' + v.entry.id + '/submit',
      { headers: as(reviewer), data: { version: v.entry.version } },
    );
    expect(submitted.ok()).toBe(true);
    v = (await submitted.json()).data;
    await page.goto('/capability/agent-reviews/' + v.entry.id);
    await expect(
      page
        .getByRole('dialog', { name: '智能体评审详情', exact: true })
        .getByText('待评审', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '删除草稿', exact: true })).toHaveCount(0);
    expect(
      (
        await request.delete(
          api + '/capability/agent-reviews/' + v.entry.id + '?version=' + v.entry.version,
          { headers: as(reviewer) },
        )
      ).status(),
    ).toBe(403);
  });
});
