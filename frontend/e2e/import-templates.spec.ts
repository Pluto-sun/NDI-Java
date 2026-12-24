import { expect, test } from '@playwright/test';
import { selectAntdOption } from './antd-helpers';
import { chooseActor, ids } from './support/projects';

test('导入模板字段配置页与导入页自定义备注区核心展示正常', async ({ page }) => {
  await page.goto('/admin/list-columns');
  await chooseActor(page, ids.admin);

  await page.getByTestId('list-columns-tab-import-templates').click();
  const tab = page.getByTestId('import-template-config-tab');
  await expect(tab).toBeVisible();
  await expect(tab.getByTestId('import-template-version-tag')).toBeVisible();
  await expect(tab.getByTestId('import-template-preview')).toBeVisible();
  await expect(tab.getByTestId('import-template-fields-table')).toBeVisible();

  const lockedSwitch = tab.getByTestId('import-template-enabled-统一项目名称');
  await expect(lockedSwitch).toBeChecked();
  await expect(lockedSwitch).toBeDisabled();

  await selectAntdOption(page, tab.getByTestId('import-template-select'), '商机导入');
  await expect(tab.getByTestId('import-template-preview')).toContainText('项目名称');
  await expect(tab.getByTestId('import-template-fields-table')).toContainText('项目名称');

  await page.goto('/projects/import');
  const guide = page.getByTestId('import-template-guide-alert');
  await expect(guide).toBeVisible();
  await guide.locator('summary').click();
  const notes = page.getByTestId('import-template-field-notes');
  await expect(notes).toBeVisible();
  await expect(notes).toContainText('统一项目名称');
});
