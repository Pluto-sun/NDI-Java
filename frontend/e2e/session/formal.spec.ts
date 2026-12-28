import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { login, logout } from '../support/account';

test('正式项目筛选删除管理员空筛选与零命中，集团账号无权调用', async ({ page }) => {
  const prefix = 'formal-projects-delete-filtered';
  const keyword = randomUUID();
  await page.goto('/projects');
  await login(page);
  const action = page.getByTestId(prefix + '-action');
  await expect(action).toBeDisabled();
  await action.locator('..').hover();
  await expect(page.getByRole('tooltip')).toContainText('请至少应用一个有效筛选条件');
  await page.getByTestId('filter-field-keyword').fill(keyword);
  await expect(action).toBeDisabled();
  await page.getByTestId('filter-query-btn').click();
  await expect(page).toHaveURL(new RegExp(keyword));
  await action.click();
  const dialog = page.getByTestId(prefix + '-modal');
  await expect(dialog).toContainText('当前筛选条件未命中可删除的正式项目');
  await expect(dialog.getByRole('button', { name: '确认删除' })).toHaveCount(0);
  await dialog.getByTestId(prefix + '-close').click();
  await expect(dialog).toBeHidden();
  await logout(page);
  await login(page, 'e2e_group');
  await expect(page.getByTestId('formal-projects-page')).toBeVisible();
  await expect(action).toHaveCount(0);
  const csrf = await page.request.get('/api/v1/auth/csrf');
  const headers = { 'X-XSRF-TOKEN': (await csrf.json()).data.token };
  for (const path of ['delete-preview', 'delete-filtered']) {
    const denied = await page.request.post(
      '/api/v1/formal-projects/' + path + '?keyword=' + keyword,
      {
        headers,
        data: { token: randomUUID(), confirmation: '确认删除' },
      },
    );
    expect(denied.status()).toBe(403);
    expect((await denied.json()).code).toBe('FORMAL_DENIED');
  }
});
