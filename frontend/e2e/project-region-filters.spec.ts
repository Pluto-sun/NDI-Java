import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { chooseActor, createProject, ids } from './support/projects';

test('项目筛选支持多省单省多市，清空无效地市并恢复 URL', async ({ page }) => {
  await page.goto('/opportunities');
  await chooseActor(page, ids.admin);
  const province = page.getByRole('button', { name: '归属省分', exact: true });
  const city = page.getByRole('button', { name: '归属地市／区县', exact: true });
  await expect(city).toBeDisabled();
  await expect(page.getByPlaceholder('输入商机编号')).toBeVisible();

  await province.click();
  const provinces = page.getByRole('group', { name: '归属省分', exact: true });
  const guangdong = provinces.getByRole('checkbox', { name: '广东省', exact: true });
  await provinces.getByText('广东省', { exact: true }).click();
  await expect(guangdong).toBeChecked();
  await expect(provinces).toBeVisible();
  await guangdong.press('Escape');
  await city.click();
  const cities = page.getByRole('group', { name: '归属地市／区县', exact: true });
  const guangzhou = cities.getByRole('checkbox', { name: '广州市', exact: true });
  const shenzhen = cities.getByRole('checkbox', { name: '深圳市', exact: true });
  await cities.getByText('广州市', { exact: true }).click();
  await expect(guangzhou).toBeChecked();
  await expect(cities).toBeVisible();
  await shenzhen.check();
  await shenzhen.press('Escape');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.getAll('cityIds').length === 2);
  await page.reload();
  await expect(city).toHaveText('广州市；深圳市');

  await province.click();
  const other = provinces.getByRole('checkbox', { name: '江西省', exact: true });
  await provinces.getByText('江西省', { exact: true }).click();
  await expect(other).toBeChecked();
  await other.press('Escape');
  await expect(city).toBeDisabled();
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.getAll('provinceIds').length === 2 && !url.searchParams.has('cityIds'),
  );
  const exporting = page.waitForResponse(
    (response) =>
      response.url().endsWith('/opportunities/exports') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '按当前条件导出 CSV', exact: true }).click();
  await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
  const exportResponse = await exporting;
  expect(exportResponse.ok(), await exportResponse.text()).toBeTruthy();
  const exportBody = exportResponse.request().postDataJSON();
  expect(exportBody.provinceIds).toHaveLength(2);
  expect(exportBody).not.toHaveProperty('cityIds');
  await province.click();
  await provinces.getByText('广东省', { exact: true }).click();
  await expect(guangdong).not.toBeChecked();
  await guangdong.press('Escape');
  await city.click();
  await expect(cities.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await expect(guangzhou).toHaveCount(0);
});

test('矮屏地图及区域明细末行整页可达，横滚限于表内', async ({ page, request }) => {
  await createProject(request, `分布验收-${randomUUID()}`);
  await page.goto('/workbench');
  await chooseActor(page, ids.admin);
  const map = page.getByRole('group', { name: '省分商机分布地图' });
  const rank = page.getByTestId('dashboard-ranking');
  for (const [width, height] of [
    [1440, 1000],
    [1440, 850],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(map).toBeVisible();
    const last = rank
      .getByRole('row')
      .filter({ has: page.getByRole('button') })
      .last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(last.getByRole('cell').first()).toHaveCSS('position', 'sticky');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBeTruthy();
  }
});
