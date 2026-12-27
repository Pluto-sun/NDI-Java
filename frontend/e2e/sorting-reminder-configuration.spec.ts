import { accountAction, openColumnSettingsPopover, waitForAntdModal } from './antd-helpers';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { requiredRevenueFields } from './support/revenue';
import { chooseActor, ids } from './support/projects';
const root = 'http://127.0.0.1:18080/api/v1';
const headers = { 'X-NDI-Actor-Id': ids.admin };
test('管理员配置排序和默认顺序，排产按真实金额排序并保留 URL', async ({ page, request }, info) => {
  const tag = randomUUID();
  const configResponse = await request.get(root + '/admin/list-columns', { headers });
  const list = (await configResponse.json()).data.lists.find(
    (item: { id: string }) => item.id === 'PRODUCTION',
  );
  const configured = await request.put(root + '/admin/list-columns/PRODUCTION', {
    headers,
    data: {
      fixedFields: ['project'],
      defaultOrder: list.defaultOrder,
      sortableFields: ['GEWU', 'month'],
      version: list.version,
    },
  });
  expect(configured.ok(), await configured.text()).toBe(true);
  for (const [name, amount] of [
    ['small', '2'],
    ['large', '100'],
    ['null', null],
  ]) {
    const result = await request.post(root + '/production/plans', {
      headers,
      data: {
        reviewerName: '排序验收',
        planMonth: '2026-11',
        provinceId: ids.province,
        cityId: ids.city,
        projectName: tag + name,
        networkOrderAmount: '1',
        gewuOrderAmount: amount,
      },
    });
    expect(result.ok(), await result.text()).toBe(true);
  }
  await page.goto('/scheduling?search=' + tag);
  await chooseActor(page, ids.admin);
  await page.getByRole('button', { name: /^排序：/ }).click();
  const dialog = page.getByRole('dialog', { name: '列表排序' });
  await dialog.getByLabel('搜索排序字段').fill('格物');
  await dialog.getByRole('radio', { name: '格物工业互联网平台（万元）', exact: true }).check();
  await dialog.getByRole('button', { name: '应用排序' }).click();
  const table = page.getByRole('table', { name: '排产计划清单' });
  await expect(table.locator('tbody td[data-column-id=project]')).toHaveText([
    tag + 'large',
    tag + 'small',
    tag + 'null',
  ]);
  await page.reload();
  await expect(page.getByRole('button', { name: /^排序：格物/ })).toBeVisible();
  const forged = await request.get(
    root + '/production/plans?sortField=p.id%20DESC&sortDirection=ASC',
    { headers },
  );
  expect(forged.status()).toBe(400);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('button', { name: /^排序：格物/ })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('sorting-' + width + '.png') });
  }
  await page.getByRole('button', { name: /^排序：格物/ }).click();
  await dialog.getByRole('radio', { name: '正序 ↑', exact: true }).check();
  await dialog.getByRole('button', { name: '应用排序' }).click();
  await expect(table.locator('tbody td[data-column-id=project]')).toHaveText([
    tag + 'small',
    tag + 'large',
    tag + 'null',
  ]);
  await page.goBack();
  await expect(table.locator('tbody td[data-column-id=project]')).toHaveText([
    tag + 'large',
    tag + 'small',
    tag + 'null',
  ]);
  await page.getByRole('button', { name: /^排序：格物/ }).click();
  await dialog.getByLabel('搜索排序字段').press('Escape');
  await expect(dialog).toHaveCount(0);
});
test('督办配置支持集团和省分多人候选、保存和非管理员拦截', async ({ page, request }, info) => {
  await page.goto('/admin/reminder-recipients');
  await chooseActor(page, ids.admin);
  const group = page
    .locator('.ant-table-wrapper')
    .filter({ has: page.getByRole('table', { name: '集团督办配置' }) })
    .first();
  await group.getByRole('button', { name: '配置' }).click();
  const dialog = await waitForAntdModal(page, '配置督办接收人');
  await dialog.getByLabel('搜索账号或姓名').fill('e2e_group');
  await expect(dialog.getByRole('checkbox')).toHaveCount(1);
  // 等待 Antd Modal 入场动画稳定后再记录基线高度
  await expect
    .poll(async () => {
      const a = (await dialog.boundingBox())?.height ?? 0;
      await dialog.evaluate(async (element) => {
        await Promise.all(element.getAnimations().map((animation) => animation.finished));
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      });
      const b = (await dialog.boundingBox())?.height ?? 0;
      return Math.abs(a - b) < 1 && b > 0;
    })
    .toBe(true);
  const initialBounds = (await dialog.boundingBox())!;
  await dialog.getByLabel('搜索账号或姓名').fill('no-match-for-modal-size');
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  const filteredBounds = (await dialog.boundingBox())!;
  expect(filteredBounds.height).toBe(initialBounds.height);
  expect(filteredBounds.width).toBe(initialBounds.width);
  await dialog.getByLabel('搜索账号或姓名').fill('e2e_group');
  await expect(dialog.getByRole('checkbox')).toHaveCount(1);
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: '保存接收人' }).click();
  await expect(group).toContainText('验收集团用户');
  const denied = await request.get(root + '/admin/reminder-recipients/GROUP', {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
  });
  expect(denied.status()).toBe(403);
  for (const width of [1440, 1120]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(group.getByRole('button', { name: '配置' })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('reminder-config-' + width + '.png') });
  }
});

test('十一张列表所有可配置字段均在服务端执行，并验证撤销和未知方向', async ({ request }) => {
  const catalog = await request.get(root + '/admin/list-columns', { headers });
  const lists = (await catalog.json()).data.lists;
  const paths: Record<string, string> = {
    FORMAL_PROJECTS: '/formal-projects',
    PROJECTS: '/projects',
    REVENUE: '/revenue/entries',
    PRODUCTION: '/production/plans',
    BENCHMARKS: '/benchmarks',
    GEWU_DEVICE: '/capability/gewu-devices',
    GEWU: '/capability/gewu-deployments',
    WANGWU: '/capability/wangwu',
    AGENTS_LIVE: '/capability/agents-live',
    AGENTS_DEVELOPMENT: '/capability/agents-development',
    AGENT_REVIEWS: '/capability/agent-reviews',
  };
  for (const list of lists.filter((item: { id: string }) => item.id in paths)) {
    const enabled = await request.put(root + '/admin/list-columns/' + list.id, {
      headers,
      data: { ...list, sortableFields: list.sortCandidates },
    });
    expect(enabled.ok(), await enabled.text()).toBe(true);
    for (const field of list.sortCandidates) {
      const result = await request.get(
        root +
          paths[list.id] +
          '?' +
          new URLSearchParams({ sortField: field, sortDirection: 'ASC' }),
        { headers },
      );
      expect(result.ok(), list.id + '/' + field + ' ' + (await result.text())).toBe(true);
    }
    const bad = await request.get(
      root +
        paths[list.id] +
        '?' +
        new URLSearchParams({ sortField: list.sortCandidates[0], sortDirection: 'BAD' }),
      { headers },
    );
    expect(bad.status()).toBe(400);
    const current = (await enabled.json()).data;
    const revoked = await request.put(root + '/admin/list-columns/' + list.id, {
      headers,
      data: { ...current, sortableFields: [] },
    });
    expect(revoked.ok(), await revoked.text()).toBe(true);
    const fallback = await request.get(
      root +
        paths[list.id] +
        '?' +
        new URLSearchParams({ sortField: list.sortCandidates[0], sortDirection: 'DESC' }),
      { headers },
    );
    expect(fallback.ok(), await fallback.text()).toBe(true);
  }
});

test('默认列顺序随登录恢复，临时顺序只在本次登录保留', async ({ page, request }) => {
  const response = await request.get(root + '/admin/list-columns', { headers });
  const list = (await response.json()).data.lists.find(
    (item: { id: string }) => item.id === 'REVENUE',
  );
  const defaults = [...list.defaultOrder].reverse();
  const saved = await request.put(root + '/admin/list-columns/REVENUE', {
    headers,
    data: { ...list, fixedFields: [], defaultOrder: defaults },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  await page.goto('/revenue');
  await chooseActor(page, ids.admin);
  const table = page.getByRole('table', { name: '计收明细清单' });
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    defaults[0],
  );
  const dialog = await openColumnSettingsPopover(page);
  const second = list.fields.find((field: { id: string }) => field.id === defaults[1]);
  await dialog.getByRole('button', { name: second.label + '上移', exact: true }).click();
  await dialog.getByRole('button', { name: '应用', exact: true }).click();
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    defaults[1],
  );
  await page.reload();
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    defaults[1],
  );
  await accountAction(page, '切换测试账号');
  await chooseActor(page, ids.admin);
  await expect(table.locator('th[data-column-id]').first()).toHaveAttribute(
    'data-column-id',
    defaults[0],
  );
});

test('管理员五类工作区在两种 PC 宽度下保持标题与配置操作可用', async ({ page, request }, info) => {
  const created = await request.post(root + '/revenue/entries', {
    headers,
    data: {
      source: {
        ...requiredRevenueFields,
        月账期: '202610',
        省份名称: '具体组织',
        '地市/组织名称': '管理员工作区长组织名称验收-' + randomUUID(),
        合同编号: randomUUID(),
        三化分类: '数字化',
        条款金额: '30',
        '产品本月计收不含税额/标品含税收入': '0',
      },
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  await page.goto('/admin/accounts');
  await chooseActor(page, ids.admin);
  for (const path of [
    '/admin/accounts',
    '/admin/reviewer-provinces',
    '/admin/list-columns',
    '/revenue/organizations',
    '/admin/reminder-recipients',
  ]) {
    for (const width of [1440, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const main = page.locator('#main-content');
      await expect(main).toHaveClass(/admin-workspace/);
      if (path === '/admin/list-columns') {
        await expect(main.getByRole('button', { name: '保存当前列表', exact: true })).toBeVisible();
      } else {
        await expect(main.getByRole('table').first()).toBeVisible();
      }
      await expect(main.getByText('正在加载…', { exact: true })).toHaveCount(0);
      if (path === '/admin/list-columns') {
        await expect(main.getByRole('button', { name: '清空固定列' })).toHaveCount(0);
        const header = main.locator('.column-admin-header');
        const footer = main.locator('.column-admin-footer');
        const table = main.getByTestId('list-columns-config-table');
        await expect(header).toBeVisible();
        await expect(table).toBeVisible();
        await expect(footer).toBeVisible();
        await footer.scrollIntoViewIfNeeded();
        await expect(
          main.getByRole('button', { name: '保存当前列表', exact: true }),
        ).toBeInViewport();
      }
      const heading = page.getByRole('banner').locator('h1');
      await expect(heading).toBeVisible();
      const box = (await heading.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThan(90);
      await page.screenshot({
        path: info.outputPath(path.replaceAll('/', '-') + '-' + width + '.png'),
      });
    }
  }
});

test('集团失败告警后并发重试幂等，项目重新活动后拒绝过期重试', async ({ request }) => {
  const { createProject } = await import('./support/projects');
  async function configure(targets: string[]) {
    const current = (
      await (await request.get(root + '/admin/reminder-recipients/GROUP', { headers })).json()
    ).data;
    const result = await request.put(root + '/admin/reminder-recipients/GROUP', {
      headers,
      data: { version: current.version, recipientIds: targets },
    });
    expect(result.ok(), await result.text()).toBe(true);
  }
  await configure([]);
  const entry = await createProject(request, '重试验收-' + randomUUID());
  const trigger = await request.post(root + '/projects/admin/inactivity-reminders/trigger', {
    headers,
    data: { projectId: entry.id, days: 36 },
  });
  expect(trigger.ok(), await trigger.text()).toBe(true);
  const failed = (await trigger.json()).data;
  expect(failed.delivered).toBe(false);
  await configure(['77777777-7777-4777-8777-777777777777']);
  const retries = await Promise.all(
    [1, 2].map(() =>
      request.post(
        root + '/projects/admin/inactivity-reminders/' + failed.caseId + '/retry-group',
        { headers },
      ),
    ),
  );
  expect(retries.map((response) => response.status()).sort()).toEqual([200, 409]);
  const updated = await request.post(root + '/projects/' + entry.id + '/progress', {
    headers: { 'X-NDI-Actor-Id': ids.reporter },
    data: { progressContent: '客户更新', nextAction: '跟进' },
  });
  expect(updated.ok(), await updated.text()).toBe(true);
  const stale = await request.post(
    root + '/projects/admin/inactivity-reminders/' + failed.caseId + '/retry-group',
    { headers },
  );
  expect(stale.status()).toBe(409);
});

test('集团配置部分失效时保留成功通知，恢复账号后只补发未成功目标', async ({ request }) => {
  const { createProject } = await import('./support/projects');
  const created = await request.post(root + '/admin/users', {
    headers,
    data: {
      account: {
        loginName: '138' + String(Math.floor(10000000 + Math.random() * 89999999)),
        displayName: '集团补发验收',
        email: 'retry@example.test',
        roleCodes: ['GROUP_REVIEWER'],
      },
      password: 'Retry-Test-Password123',
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const user = (await created.json()).data;
  const previous = (
    await (await request.get(root + '/admin/reminder-recipients/GROUP', { headers })).json()
  ).data;
  const saved = await request.put(root + '/admin/reminder-recipients/GROUP', {
    headers,
    data: {
      version: previous.version,
      recipientIds: ['77777777-7777-4777-8777-777777777777', user.id],
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const disabled = await request.patch(root + '/admin/users/' + user.id + '/enabled', {
    headers,
    data: { version: user.version, enabled: false },
  });
  expect(disabled.ok(), await disabled.text()).toBe(true);
  const entry = await createProject(request, '部分补发-' + randomUUID());
  const triggered = await request.post(root + '/projects/admin/inactivity-reminders/trigger', {
    headers,
    data: { projectId: entry.id, days: 36 },
  });
  expect(triggered.ok(), await triggered.text()).toBe(true);
  const partial = (await triggered.json()).data;
  expect(partial.status).toBe('PARTIAL_FAILURE');
  const enabled = await request.patch(root + '/admin/users/' + user.id + '/enabled', {
    headers,
    data: { version: (await disabled.json()).data.version, enabled: true },
  });
  expect(enabled.ok(), await enabled.text()).toBe(true);
  const retry = await request.post(
    root + '/projects/admin/inactivity-reminders/' + partial.caseId + '/retry-group',
    { headers },
  );
  expect(retry.ok(), await retry.text()).toBe(true);
  expect((await retry.json()).data.status).toBe('DELIVERED');
  for (const actor of ['77777777-7777-4777-8777-777777777777', user.id]) {
    const notices = await request.get(root + '/projects/inactivity-notices', {
      headers: { 'X-NDI-Actor-Id': actor },
    });
    expect(notices.ok(), await notices.text()).toBe(true);
    expect(
      (await notices.json()).data.items.filter(
        (item: { id: string }) => item.id === partial.caseId,
      ),
    ).toHaveLength(1);
  }
});

test('未开放排序字段时隐藏排序入口和空提示', async ({ page, request }) => {
  const endpoint = root + '/list-columns/PRODUCTION';
  const original = await request.get(endpoint, { headers });
  expect(original.ok()).toBeTruthy();
  const config = (await original.json()).data;
  const save = async (sortableFields: string[], version: number) => {
    const response = await request.put(root + '/admin/list-columns/PRODUCTION', {
      headers,
      data: { ...config, sortableFields, version },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data.version;
  };
  const version = await save([], config.version);
  try {
    await page.goto('/scheduling');
    await chooseActor(page, ids.admin);
    const loaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/v1/list-columns/PRODUCTION' && r.ok(),
    );
    await page.reload();
    expect((await (await loaded).json()).data.sortableFields).toEqual([]);
    await expect(page.getByRole('button', { name: '列设置', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /排序：/ })).toHaveCount(0);
    await expect(page.getByText('暂无可排序字段')).toHaveCount(0);
  } finally {
    await save(config.sortableFields, version);
  }
});
