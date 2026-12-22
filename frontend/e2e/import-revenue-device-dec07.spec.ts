import {
  selectAntdOption,
  fillAntdDatePicker,
  setAntdUploadFiles,
  importSelection,
} from './antd-helpers';
import { expectImportRules } from './support/importRules';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { importWorkbook } from './support/importWorkbook';
import { randomUUID } from 'node:crypto';
import { chooseActor, ids } from './support/projects';
const root = 'http://127.0.0.1:18080/api/v1';
async function post(request: APIRequestContext, path: string, data: unknown, actor = ids.admin) {
  const response = await request.post(root + path, { headers: { 'X-NDI-Actor-Id': actor }, data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data;
}
const group = '77777777-7777-4777-8777-777777777777';
test('设备独立明细筛选、详情往返、编辑与当前筛选下载，PC固定操作可用', async ({
  page,
  request,
}, info) => {
  const name = '设备独立页-' + randomUUID();
  const parent = await post(request, '/capability/gewu-deployments', {
    provinceId: ids.province,
    cityId: ids.city,
    fields: {
      接口人: '测试',
      客户名称: '客户全称',
      项目名称: name,
      制造类型: '离散制造',
      国民经济行业分类: '制造业',
      所属行业: '设备',
      部署版本: '标准版',
      上一周期是否已接设备: '是',
    },
  });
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
  const device = await post(request, `/capability/gewu-deployments/${parent.id}/devices`, {
    month: '2026-10',
    fields: deviceFields,
  });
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
  await editor.getByRole('button', { name: '保存明细' }).click();
  await expect(editor.getByRole('button', { name: '保存明细' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '已修改设备' })).toBeVisible();
  await page.getByRole('dialog').last().locator('.ant-drawer-close').click();
  await expect(page).toHaveURL(/from=2026-10/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 Excel' }).click();
  expect((await download).suggestedFilename()).toContain('已部署格物项目明细');
  expect(page.context().pages()).toHaveLength(1);
  await page.goto('/capability/gewu-devices/import');
  await expectImportRules(
    page,
    'upload',
    '统计月份为 YYYY-MM；按省市、客户名称与项目名称精确匹配已有部署项目。只导入文字与设备字段，不读取图片、链接及附件。重复导入将新增明细。',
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
test('计收新建显示新的必填与认定区，未填来源金额可保存', async ({ page }, info) => {
  await page.goto('/revenue/new');
  await chooseActor(page, group);
  const form = page.getByRole('dialog', { name: /^新增计收/ });
  await expect(form.getByText('认定信息', { exact: true })).toBeVisible();
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: info.outputPath(`revenue-create-${width}.png`), fullPage: true });
  }
  await expect(form.getByLabel('产品名称', { exact: true })).toHaveAttribute('required', '');
  await expect(form.getByLabel('业务号码/项目编号', { exact: true })).not.toHaveAttribute(
    'required',
    '',
  );
  const month = form.getByLabel('费用账期', { exact: true });
  await fillAntdDatePicker(page, month, '2099-12');
  await expect(month).toHaveValue('2099-12');
  await selectAntdOption(page, '省份名称', '本地演示省', { scope: form });
  await selectAntdOption(page, '三化分类', '数字化', { scope: form });
  await form.getByLabel('合同编号', { exact: true }).fill('minimal-' + randomUUID());
  await form.getByLabel('产品名称', { exact: true }).fill('最小来源字段');
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/revenue/entries') && r.request().method() === 'POST',
  );
  await form.getByRole('button', { name: '创建计收明细' }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBeTruthy();
  const entry = (await response.json()).data;
  expect(entry.sourceAmount).toBeNull();
  expect(entry.clauseAmount).toBeNull();
  expect(entry.recognition).toBeNull();
  await expect(page).toHaveURL(new RegExp('/revenue/' + entry.id));
});

test('月度 Token 新增同时补截图，零用量、查看下载和更新时间正常', async ({
  page,
  request,
}, info) => {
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
      是否计收: '未计收',
      是否在计收表中出现: '否',
    },
  });
  await page.goto('/capability/agents-live/' + agent.id);
  await chooseActor(page, ids.admin);
  await page.getByRole('button', { name: '新增月度记录', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增月度记录', exact: true });
  await fillAntdDatePicker(page, dialog.getByLabel('统计月份', { exact: true }), '2026-10');
  await dialog.getByLabel('Token 量（万）', { exact: true }).fill('0');
  await setAntdUploadFiles(dialog, {
    name: 'Token验收.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  });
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
});
