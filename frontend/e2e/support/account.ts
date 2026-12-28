import { expect, type Page } from '@playwright/test';
import { accountAction } from '../antd-helpers';
import { closeOpenDialogs } from './modals';

export async function login(page: Page, loginName = 'e2e_admin') {
  await page.getByLabel('账号', { exact: true }).fill(loginName);
  await page.getByLabel('密码', { exact: true }).fill('e2e-session-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

export async function logout(page: Page) {
  await closeOpenDialogs(page);
  await accountAction(page, '退出登录');
  await page
    .getByRole('dialog', { name: '确认退出登录' })
    .getByRole('button', { name: '确认退出', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
}
