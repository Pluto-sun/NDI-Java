import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const config = '/api/v1/admin/role-permissions/CITY_REPORTER';
const counts = '/api/v1/projects/notification-counts';

async function zeroCounts(page: Page) {
  await page.route('**/api/v1/projects/notification-counts', (route) =>
    route.fulfill({ json: { code: 'OK', data: { count: 0, pendingApprovalCount: 0 } } }),
  );
  await page.route('**/api/v1/revenue/entries/counts', (route) =>
    route.fulfill({ json: { code: 'OK', data: { unread: 0, pending: 0 } } }),
  );
  await page.route('**/api/v1/capability/agent-reviews/counts', (route) =>
    route.fulfill({ json: { code: 'OK', data: { unread: 0, pending: 0 } } }),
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
        const fresh = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 } });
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
