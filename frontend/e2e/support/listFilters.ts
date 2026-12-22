import { expect, type Locator, type Page } from '@playwright/test';
import { selectAntdMultiOptions } from '../antd-helpers';

export async function chooseListOptions(
  page: Page,
  label: string,
  values: string[],
  clear = false,
) {
  if (label === '排产月份' || label === '费用账期') {
    const picker = page
      .locator('.ant-form-item')
      .filter({ has: page.locator('label').filter({ hasText: new RegExp('^' + label + '$') }) })
      .locator('.ant-picker-multiple');
    if (clear) {
      await picker.hover();
      await picker.locator('.ant-picker-clear').click();
    }
    if (!values.length) return;
    await picker.click();
    const panel = page.locator('.ant-picker-month-panel:visible');
    for (const value of values) {
      const [year, month] = value.split('-').map(Number);
      const header = panel.locator('.ant-picker-year-btn');
      await expect(header).toBeVisible();
      const current = parseInt(await header.innerText(), 10);
      for (let i = 0; i < Math.abs(year - current); i++)
        await panel
          .locator(
            year > current
              ? '.ant-picker-header-super-next-btn'
              : '.ant-picker-header-super-prev-btn',
          )
          .click();
      await expect(header).toContainText(String(year));
      await panel.getByText(month + '月', { exact: true }).click();
    }
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    return;
  }
  await selectAntdMultiOptions(page, label, values, { clear });
}

export async function submitRecognition(dialog: Locator) {
  await dialog.getByRole('button', { name: '提交认定申请', exact: true }).click();
  await dialog.getByRole('button', { name: '确认提交', exact: true }).click();
}
