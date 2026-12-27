import { expandSidebarGroup, selectAntdOption } from '../antd-helpers';
import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { expectRule } from '../support/ledgerLayout';
import { ids } from '../support/projects';

test.describe('inactivity-administration', () => {
  async function mutate<T>(request: APIRequestContext, path: string, data: unknown): Promise<T> {
    const csrf = await request.get('/api/v1/auth/csrf');
    const response = await request.post(`/api/v1${path}`, {
      headers: { 'X-XSRF-TOKEN': (await csrf.json()).data.token },
      data,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data as T;
  }

  test('管理员确认演练三个督办层级、重复发送去重，业务账号只读审计并通过进展闭环', async ({
    page,
    browser,
  }, testInfo) => {
    await page.goto('/admin/inactivity');
    await page.getByLabel('账号', { exact: true }).fill('e2e_admin');
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '督办管理', exact: true, level: 1 }),
    ).toBeVisible();
    await expectRule(page, '演练规则说明', '会发送真实站内通知');
    const request = page.context().request;
    const csrf = (await (await request.get('/api/v1/auth/csrf')).json()).data.token;
    for (const [key, target] of [
      [ids.province, ids.leader],
      ['GROUP', '77777777-7777-4777-8777-777777777777'],
    ]) {
      const config = (await (await request.get('/api/v1/admin/reminder-recipients/' + key)).json())
        .data;
      const saved = await request.put('/api/v1/admin/reminder-recipients/' + key, {
        headers: { 'X-XSRF-TOKEN': csrf },
        data: { version: config.version, recipientIds: [target] },
      });
      expect(saved.ok(), await saved.text()).toBe(true);
    }

    const phone = `139${randomInt(10000000, 99999999)}`;
    const password = 'Inactivity-E2e-Password!';
    await mutate(request, '/admin/users', {
      account: {
        loginName: phone,
        displayName: '督办验收地市',
        email: '',
        roleCodes: ['CITY_REPORTER'],
        provinceId: ids.province,
        cityId: ids.city,
      },
      password,
    });
    const city = await browser.newContext({ baseURL: 'http://127.0.0.1:15173' });
    try {
      await mutate(city.request, '/auth/sessions', { loginName: phone, password });
      const name = `督办管理验收-${randomUUID()}`;
      const project = await mutate<{ id: string }>(city.request, '/opportunities', {
        provinceId: ids.province,
        cityId: ids.city,
        projectName: name,
        customerName: '验收客户',
        industryCode: 'P07',
        customerNeed: '验证管理员演练与审计',
        totalAmount: '100.00',
        provinceLeaderUserId: ids.leader,
        cityAccountManagerName: '客户经理',
        categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50.00' }],
        initialProgress: '首次交流',
        nextAction: '跟进需求',
        confirmNew: true,
        duplicateReason: '独立验收',
      });
      const before = (await (await city.request.get(`/api/v1/opportunities/${project.id}`)).json())
        .data;
      await expect(page.getByRole('button', { name: /^(?:plus )?手动发起督办$/ })).toBeDisabled();
      await page.getByLabel('项目名称', { exact: true }).fill(name);
      await page.getByRole('button', { name: /^(?:search )?查询督办项目$/ }).click();
      const select = page.getByRole('combobox', { name: '测试项目', exact: true });
      await expect(page.getByRole('navigation', { name: '督办项目分页' })).toContainText('共 1 条');
      await select.press('ArrowDown');
      const popup = page.locator('.ant-select-dropdown:visible');
      await expect(popup.locator('.ant-select-item-option')).toHaveCount(2);
      await popup.locator('.ant-select-item-option').filter({ hasText: name }).click();
      let writes = 0;
      let requests = 0;
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().endsWith('/inactivity-reminders/trigger'))
          requests++;
      });
      page.on('response', (response) => {
        if (
          response.request().method() === 'POST' &&
          response.url().endsWith('/inactivity-reminders/trigger') &&
          response.ok()
        )
          writes++;
      });
      await page.getByRole('button', { name: /^(?:plus )?手动发起督办$/ }).click();
      await expect(page.getByRole('heading', { name: '确认发送督办', exact: true })).toBeFocused();
      await page.getByRole('button', { name: '取消发送', exact: true }).click();
      expect(requests).toBe(0);
      for (const [index, days] of [30, 30, 33, 36].entries()) {
        await selectAntdOption(
          page,
          '模拟未变动天数',
          days === 30
            ? '30 天：通知省分负责人'
            : days === 33
              ? '33 天：通知接口人'
              : '36 天：通知集团',
        );
        await page.getByRole('button', { name: /^(?:plus )?手动发起督办$/ }).click();
        await page.getByRole('button', { name: '确认发送', exact: true }).click();
        if (index === 1)
          await expect(
            page.getByText('本次未发送：同一周期的该层级提醒已发送，或督办已处理。', {
              exact: true,
            }),
          ).toBeVisible();
        else await expect(page.getByText(/^督办已发送，接收人数：/)).toBeVisible();
      }
      expect(writes).toBe(4);
      const audit = page.getByRole('region', { name: '督办审计记录', exact: true });
      await expect(audit).toBeVisible();
      await expect(audit.getByText('管理员手动演练', { exact: true })).toHaveCount(4);
      for (const text of ['通知省分负责人', '通知接口人', '通知集团'])
        await expect(audit.getByText(text, { exact: true })).toBeVisible();
      const after = (await (await city.request.get(`/api/v1/opportunities/${project.id}`)).json())
        .data;
      expect(after.updatedAt).toBe(before.updatedAt);
      expect(after.versionNo).toBe(before.versionNo);
      await page.screenshot({
        path: testInfo.outputPath('inactivity-administration.png'),
        fullPage: true,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBeTruthy();

      const csrf = (await (await city.request.get('/api/v1/auth/csrf')).json()).data.token;
      const denied = await city.request.post(
        '/api/v1/projects/admin/inactivity-reminders/trigger',
        {
          headers: { 'X-XSRF-TOKEN': csrf },
          data: { projectId: project.id, days: 30 },
        },
      );
      expect(denied.status()).toBe(403);
      await mutate(city.request, `/projects/${project.id}/progress`, {
        progressContent: '客户反馈已跟进',
        nextAction: '继续方案交流',
      });
      const userPage = await city.newPage();
      await userPage.goto('/admin/inactivity');
      await expect(userPage).toHaveURL(/\/projects$/);
      await expandSidebarGroup(userPage, '个人中心');
      await expect(userPage.getByRole('link', { name: '督办管理', exact: true })).toHaveCount(0);
      await userPage.goto(`/opportunities/${project.id}`);
      const auditTab = userPage.getByRole('tab', { name: '审计记录', exact: true });
      await auditTab.click();
      await expect(auditTab).toHaveAttribute('aria-selected', 'true');
      await expect(
        userPage
          .getByRole('region', { name: '督办审计记录', exact: true })
          .getByText('督办闭环', { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    } finally {
      await city.close();
    }
  });
});

test.describe('role-permission-messages', () => {
  const config = '/api/v1/admin/role-permissions/CITY_REPORTER';
  const counts = '/api/v1/projects/notification-counts';

  async function zeroCounts(page: Page) {
    await page.route('**/api/v1/projects/notification-counts', (route) =>
      route.fulfill({ json: { code: 'OK', data: { count: 0, pendingApprovalCount: 0 } } }),
    );
  }
  async function signIn(page: Page, account: string) {
    await page.goto('/account');
    await page.getByLabel('账号', { exact: true }).fill(account);
    await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByLabel('姓名', { exact: true })).toBeVisible();
  }

  async function save(context: BrowserContext, method: 'PUT' | 'POST', path: string, data: object) {
    const token = (await (await context.request.get('/api/v1/auth/csrf')).json()).data.token;
    const response = await context.request.fetch(path, {
      method,
      data,
      headers: { 'X-XSRF-TOKEN': token },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()).data as { version: number };
  }

  test('顶栏按权限展示两类入口、零值、溢出和加载失败', async ({ page, browser }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await zeroCounts(page);
    await signIn(page, 'local_city');
    const trigger = page.getByRole('button', { name: /^消息与审批/ });
    await expect(trigger).toHaveAccessibleName('消息与审批，共 0 项待处理或未读');
    await expect(
      page.getByRole('navigation').getByRole('button', { name: '消息与审批' }),
    ).toHaveCount(0);
    await trigger.click();
    const menu = page.getByRole('menu', { name: '消息与审批入口' });
    await expect(menu.getByRole('menuitem')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // Exercise the visual overflow boundary separately from the live API and permission assertions.
    await page.route('**' + counts, async (route) => {
      const upstream = await route.fetch();
      const envelope = await upstream.json();
      envelope.data.count = 100;
      await route.fulfill({ response: upstream, json: envelope });
    });
    await page.reload();
    await expect(trigger.getByTestId('message-count')).toHaveText('99+');
    await trigger.click();
    await expect(menu.getByRole('menuitem', { name: /消息通知/ })).toContainText('99+');
    await page.screenshot({ path: testInfo.outputPath('messages-overflow.png') });
    await page.getByLabel('姓名', { exact: true }).click();
    await expect(menu).toHaveCount(0);

    await page.unroute('**' + counts);
    await page.route('**' + counts, (route) => route.abort());
    await page.reload();
    await expect(trigger.getByTestId('message-count')).toHaveText('!');
    await trigger.click();
    await expect(menu.getByRole('alert')).toContainText('数量暂不可用');
    await page.screenshot({ path: testInfo.outputPath('messages-unavailable.png') });

    const baseURL = 'http://127.0.0.1:15173';
    const admin = await browser.newContext({ baseURL });
    try {
      await signIn(await admin.newPage(), 'e2e_admin');
      const record = (await (await admin.request.get(config)).json()).data as {
        version: number;
        permissions: string[];
      };
      let version = record.version;
      try {
        for (const allowed of ['approvals:view', 'notifications:view', null]) {
          const permissions = record.permissions.filter(
            (key) => !['approvals:view', 'notifications:view'].includes(key) || key === allowed,
          );
          version = (await save(admin, 'PUT', config, { version, permissions })).version;
          const fresh = await browser.newContext({
            baseURL,
            viewport: { width: 1280, height: 800 },
          });
          try {
            const current = await fresh.newPage();
            const requests: string[] = [];
            current.on('request', (request) => {
              if (request.url().endsWith(counts)) requests.push(request.url());
            });
            await zeroCounts(current);
            await signIn(current, 'local_city');
            const bell = current.getByRole('button', { name: /^消息与审批/ });
            if (allowed === null) {
              await expect(bell).toHaveCount(0);
              expect(requests).toHaveLength(0);
              continue;
            }
            await expect(bell.getByTestId('message-count')).toHaveText('0');
            await bell.click();
            const entries = current.getByRole('menu', { name: '消息与审批入口', exact: true });
            const visible = entries.getByRole('menuitem', {
              name: allowed === 'approvals:view' ? /审批待办/ : /消息通知/,
            });
            await expect(visible).toBeVisible();
            await expect(entries.getByRole('menuitem')).toHaveCount(1);
            await current.screenshot({
              path: testInfo.outputPath(allowed.replace(':view', '') + '.png'),
            });
            await visible.click();
            await expect(current).toHaveURL(
              allowed === 'approvals:view' ? /\/approvals$/ : /\/notifications$/,
            );
          } finally {
            await fresh.close();
          }
        }
      } finally {
        await save(admin, 'POST', config + '/reset', { version });
      }
    } finally {
      await admin.close();
    }
  });
});
