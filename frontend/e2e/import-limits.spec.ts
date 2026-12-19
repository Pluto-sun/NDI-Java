import { importSelection, selectLocalActor } from './antd-helpers';
import { clearRevenueImportTask } from './support/revenue';
import { expect, test } from '@playwright/test';
import { importWorkbook } from './support/importWorkbook';
import { ids } from './support/projects';

test('项目 Excel 的 multipart 上限包含边界工作簿和额外字段', async ({ request }) => {
  const url = 'http://127.0.0.1:18080/api/v1/projects/imports/inspect';
  const max = 20 * 1024 * 1024;
  for (const length of [max, max + 1]) {
    const workbook = importWorkbook([{ 项目名称: '边界验收' }], {}, length);
    expect(workbook.length).toBe(length);
    const response = await request.post(url, {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      multipart: {
        file: {
          name: '边界验收.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          buffer: workbook,
        },
        extra: '随工作簿提交的附加字段',
      },
    });
    expect(response.status(), await response.text()).toBe(length === max ? 200 : 413);
    if (length > max) expect(await response.text()).toContain('20 MB');
  }
});

test('计收导入关闭返回列表，管理员可恢复且地市上报账号无计收导入权限', async ({
  page,
  request,
}) => {
  await clearRevenueImportTask(request, ids.admin);
  const base = 'http://127.0.0.1:18080/api/v1/revenue/entries';
  const reviewer = { 'X-NDI-Actor-Id': ids.reporter };
  expect((await request.post(base, { headers: reviewer, data: { source: {} } })).status()).toBe(
    403,
  );
  expect((await request.get(base + '/imports/task', { headers: reviewer })).status()).toBe(403);
  expect(
    (await request.get(base + '/reference-data?purpose=import', { headers: reviewer })).status(),
  ).toBe(403);
  await page.goto('/revenue/import');
  await selectLocalActor(page, ids.admin);
  await page.getByRole('button', { name: '进入项目管理', exact: true }).click();
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '计收返回验收.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook([{ 月账期: '202611', 三化分类: '数字化' }], {
      三化分类: '三化分类（必填，例：数字化）',
    }),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await expect(page.getByRole('heading', { name: '第二步：字段映射' })).toBeVisible();
  await page.getByRole('button', { name: '关闭Excel 计收导入', exact: true }).click();
  await expect(page).toHaveURL(/\/revenue$/);
  await page.goto('/revenue/import');
  await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
  await expect(page.getByRole('heading', { name: '第二步：字段映射' })).toBeVisible();
  await expect(
    importSelection(page.getByRole('combobox', { name: '映射：三化分类', exact: true })),
  ).toHaveAttribute('data-import-value', '三化分类（必填，例：数字化）');
  const headers = { 'X-NDI-Actor-Id': ids.admin };
  const path = base + '/imports/task';
  const active = (await (await request.get(path, { headers })).json()).data;
  expect(
    (
      await request.delete(path, {
        headers,
        params: { expectedTaskId: active.id, expectedVersion: active.version },
      })
    ).ok(),
  ).toBeTruthy();
});

test('2001和4200条排产数据按服务端每批最多确认2000行分批完整导入', async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  const headers = { 'X-NDI-Actor-Id': ids.admin };
  await page.goto('/scheduling/import');
  await selectLocalActor(page, ids.admin);
  await page.getByRole('button', { name: '进入项目管理', exact: true }).click();
  const ref = (
    await (
      await request.get('http://127.0.0.1:18080/api/v1/projects/reference-data', { headers })
    ).json()
  ).data;
  await page.route('**/production/plans/imports/task', async (route) => {
    if (route.request().method() === 'PUT' && route.request().postDataJSON().step === 3)
      await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.route('**/production/plans/imports/*/confirm', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  const province = ref.provinces.find((p: { id: string }) => p.id === ids.province).name;
  const city = ref.cities.find((p: { id: string }) => p.id === ids.city).name;
  // 排产限制在确认选择，不是上传/预检；先用2001条通过行验证整批确认拒绝。
  await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
    name: '超限确认.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: importWorkbook(
      Array.from({ length: 2001 }, (_, i) => ({
        接口人: '验收接口人',
        排产月份: '2099-11',
        省分: province,
        地市: city,
        项目名称: '超限确认-' + info.testId + '-' + i,
        工业专网产品收入排产: '1',
      })),
    ),
  });
  await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
  await expect(page.getByText(/总计 2001 行.*字段通过 2001 行.*失败 0 行/)).toBeVisible({
    timeout: 60000,
  });
  const taskUrl = 'http://127.0.0.1:18080/api/v1/production/plans/imports/task';
  const active = (await (await request.get(taskUrl, { headers })).json()).data;
  const rejected = await request.post(
    'http://127.0.0.1:18080/api/v1/production/plans/imports/' + active.batch.batchId + '/confirm',
    {
      headers,
      data: {
        selectedRowNumbers: active.batch.rows.map((row: { rowNumber: number }) => row.rowNumber),
      },
    },
  );
  expect(rejected.status()).toBe(400);
  expect(
    (
      await (
        await request.get(
          'http://127.0.0.1:18080/api/v1/production/plans?search=' +
            encodeURIComponent('超限确认-' + info.testId),
          { headers },
        )
      ).json()
    ).data.totalElements,
  ).toBe(0);
  expect(
    (
      await request.delete(taskUrl, {
        headers,
        params: { expectedTaskId: active.id, expectedVersion: active.version },
      })
    ).ok(),
  ).toBeTruthy();
  for (const total of [2001, 4200]) {
    const tag = '排产规模-' + Date.now() + '-';
    let imported = 0;
    for (let start = 0; start < total; start += 2000) {
      const count = Math.min(2000, total - start);
      const failed = start + count === total ? 1 : 0;
      await page.goto('/scheduling/import');
      const wizard = page.getByRole('dialog', { name: 'Excel 排产导入', exact: true });
      const restart = wizard.getByRole('button', { name: '从头导入', exact: true });
      const file = wizard.getByLabel('Excel 文件', { exact: true });
      await expect(restart.or(wizard.getByTestId('import-upload-prompt'))).toBeVisible();
      if (await restart.isVisible()) await restart.click();
      const rows = Array.from({ length: count + failed }, (_, i) => ({
        接口人: '验收接口人',
        排产月份: '2099-11',
        省分: province,
        地市: city,
        项目名称: tag + (start + i),
        工业专网产品收入排产: i === count ? '0' : '1',
      }));
      const buffer = importWorkbook(rows);
      expect(buffer.length).toBeLessThan(20 * 1024 * 1024);
      await expect(file).toBeEnabled();
      await file.setInputFiles({
        name: '排产分批.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer,
      });
      await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
      await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
      await expect(page.getByRole('dialog', { name: '正在处理' })).toContainText('正在预检 Excel…');
      await expect(
        page.getByRole('button', { name: '处理中…', exact: true, includeHidden: true }),
      ).toBeDisabled();
      await expect(
        page.getByText(
          new RegExp(
            '总计 ' + (count + failed) + ' 行.*字段通过 ' + count + ' 行.*失败 ' + failed + ' 行',
          ),
        ),
      ).toBeVisible({ timeout: 60000 });
      if (failed) {
        await expect(page.getByRole('button', { name: '导出预检失败原始数据' })).toBeVisible();
        await page
          .getByRole('group', { name: '预检状态筛选' })
          .getByRole('button', { name: '失败', exact: true })
          .click();
        await expect(page.getByRole('table', { name: '排产导入预检结果' })).toContainText('大于 0');
      }
      await page.getByRole('button', { name: '选择全部通过行', exact: true }).click();
      const done = page.waitForResponse(
        (r) => /\/production\/plans\/imports\/[^/]+\/confirm$/.test(r.url()),
        { timeout: 90000 },
      );
      await page
        .getByRole('button', { name: '确认导入 ' + count + ' 行并结束任务', exact: true })
        .click();
      await expect(page.getByRole('dialog', { name: '正在处理' })).toContainText('正在确认导入…');
      await expect(
        page.getByRole('button', {
          name: '正在导入…',
          exact: true,
          includeHidden: true,
        }),
      ).toBeDisabled();
      const response = await done;
      expect(response.ok(), await response.text()).toBeTruthy();
      expect((await response.json()).data).toMatchObject({
        importedRows: count,
        failedRows: failed,
      });
      imported += count;
      await expect(
        page.getByRole('heading', { name: '导入任务已完成', exact: true }),
      ).toBeVisible();
      const task = await request.get(
        'http://127.0.0.1:18080/api/v1/production/plans/imports/task',
        { headers },
      );
      expect((await task.json()).data).toBeNull();
    }
    expect(imported).toBe(total);
    const listing = await request.get(
      'http://127.0.0.1:18080/api/v1/production/plans?search=' + tag,
      { headers },
    );
    expect((await listing.json()).data.totalElements).toBe(total);
  }
  await page.screenshot({ path: info.outputPath('production-large-import.png') });
});

test('月度 Token 拒绝超限源行，分批导入2001行并允许2004条展开记录', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', '真实入库规模在桌面项目运行一次');
  test.setTimeout(180_000);
  const headers = { 'X-NDI-Actor-Id': ids.admin };
  const root = 'http://127.0.0.1:18080/api/v1/capability/agents-live';
  const agents: string[] = [];
  for (let start = 0; start < 167; start += 8) {
    const block = await Promise.all(
      Array.from({ length: Math.min(167 - start, 8) }, async (_, offset) => {
        const name = `Token 行数验收-${start + offset}`;
        const created = await request.post(root, {
          headers,
          data: {
            provinceId: ids.province,
            fields: {
              省分: '本地演示省',
              接口人: '验收',
              省分智能化接口人: '验收',
              智能体名称: name,
              智能体功能简述: '验收',
              环节: '研发设计',
              应用项目名称: name,
              最终客户名称: '验收客户',
              是否为三方生态迁移: '否',
              是否计收: '未计收',
              是否在计收表中出现: '否',
            },
          },
        });
        expect(created.ok(), await created.text()).toBe(true);
        return (await created.json()).data.id as string;
      }),
    );
    agents.push(...block);
  }
  const monthKeys = Array.from({ length: 12 }, (_, i) => i + 1 + '月Token量（万）');
  const monthly = (agent: string, included: number[]) =>
    Object.fromEntries([
      ['系统ID', agent],
      ...monthKeys.map((key, index) => [key, included.includes(index) ? '1' : '']),
    ]);
  const split = agents
    .flatMap((agent) => monthKeys.map((_, index) => monthly(agent, [index])))
    .slice(0, 2001);
  const wide = agents.map((agent) =>
    monthly(
      agent,
      monthKeys.map((_, index) => index),
    ),
  );
  const oversized = await request.post(root + '/token-import/preview', {
    headers,
    multipart: {
      file: {
        name: '超限.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: importWorkbook(split, {}, undefined, false),
      },
      year: '2099',
    },
  });
  expect(oversized.status()).toBe(400);
  expect(await oversized.text()).toContain('单次最多 2000 条数据行');
  for (const { rows, count, year } of [
    { rows: split.slice(0, 2000), count: 2000, year: '2099' },
    { rows: split.slice(2000), count: 1, year: '2099' },
    { rows: wide, count: 2004, year: '2098' },
  ]) {
    const buffer = importWorkbook(
      rows,
      year === '2098' ? { '12月Token量（万）': '12月Token量（万）（选填，例：50）' } : {},
      undefined,
      false,
    );
    expect(buffer.length).toBeLessThan(20 * 1024 * 1024);
    const file = {
      name: 'Token规模验收.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
    const preview = await request.post(root + '/token-import/preview', {
      headers,
      multipart: { file, year },
      timeout: 90_000,
    });
    expect(preview.ok(), await preview.text()).toBe(true);
    const data = (await preview.json()).data;
    const ready = data.rows.filter((row: { status: string }) => row.status === 'READY');
    expect(ready).toHaveLength(count);
    const selection = {
      name: 'selection.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(ready.map((row: { key: string }) => row.key))),
    };
    const saved = await request.post(root + '/token-import/confirm', {
      headers,
      multipart: { file, year, sheet: data.sheet, selection },
      timeout: 90_000,
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    expect((await saved.json()).data).toBe(count);
    const replay = await request.post(root + '/token-import/preview', {
      headers,
      multipart: { file, year },
      timeout: 90_000,
    });
    expect(replay.ok(), await replay.text()).toBe(true);
    expect(
      (await replay.json()).data.rows.filter((row: { status: string }) => row.status === 'SKIPPED'),
    ).toHaveLength(count);
  }
});
