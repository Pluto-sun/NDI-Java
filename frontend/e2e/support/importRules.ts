import { expect, type Page } from '@playwright/test';

const summaries = {
  upload: '导入规则与模板填写说明（支持 .xlsx，最大 20 MB）',
  preview: '预检与入库规则说明',
  token: '导入规则与匹配说明（最大 20 MB）',
};

export async function expectImportRules(page: Page, step: keyof typeof summaries, text: string) {
  const details = page
    .locator('[role=dialog] details')
    .filter({ has: page.getByText(summaries[step], { exact: true }) });
  const paragraph = details.locator('p');
  await expect(details).toHaveJSProperty('open', false);
  await expect(paragraph).toBeHidden();
  const toggle = details.locator('summary');
  await expect(toggle).toHaveText(summaries[step]);
  await toggle.click();
  await expect(paragraph).toBeVisible();
  await expect(paragraph).toHaveText(
    step === 'preview' ? text + ' 确认导入后本次任务结束，其余行放弃。' : text,
  );
  await toggle.click();
  await expect(details).toHaveJSProperty('open', false);
  await expect(paragraph).toBeHidden();
}
