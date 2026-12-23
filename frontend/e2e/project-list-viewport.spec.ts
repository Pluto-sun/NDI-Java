import { expect, test } from '@playwright/test';
import { assertDesktopLayoutHealth, attachAntdConsoleGuard } from './antd-helpers';
import { chooseActor, ids } from './support/projects';

test('七张列表在桌面视口下保持布局健康、无整页横滚且分页与列设置可达', async ({ page }, info) => {
  const guard = attachAntdConsoleGuard(page);
  await page.goto('/opportunities');
  await chooseActor(page, ids.admin);
  await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
  await expect(page.locator('.ant-table').first()).toBeVisible();

  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of [
      '/opportunities',
      '/revenue',
      '/scheduling',
      '/capability/gewu',
      '/capability/wangwu',
      '/capability/agents-live',
      '/capability/agents-development',
    ]) {
      await page.goto(path);
      await expect(page.locator('.ant-table').first()).toBeVisible();
      const settings = page.getByRole('button', { name: '列设置', exact: true });
      await expect(settings).toBeVisible();

      if (path === '/opportunities') {
        const filterForm = page.getByTestId('projects-filter-form');
        await expect(filterForm).toBeVisible();
        await expect(filterForm.getByRole('button', { name: '查询', exact: true })).toBeVisible();
        await expect(
          filterForm.getByRole('button', { name: '重置筛选', exact: true }),
        ).toBeVisible();
        const expandBtn = filterForm.getByRole('button', { name: '展开', exact: true });
        await expect(expandBtn).toBeVisible();
        await expandBtn.click();
        await expect(filterForm.getByRole('button', { name: '收起', exact: true })).toBeVisible();
        await filterForm.getByRole('button', { name: '收起', exact: true }).click();
      }

      await assertDesktopLayoutHealth(page);
      await page.screenshot({
        path: info.outputPath(path.replaceAll('/', '-') + '-' + width + '.png'),
      });
    }
  }
  guard.assertClean();
});
