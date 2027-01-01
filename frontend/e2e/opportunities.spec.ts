import {
  selectAntdOption,
  clearAntdSelect,
  getAntdFormItem,
  importSelection,
  resolveAntdSelect,
  accountAction,
  activeSelectDropdown,
  closeAllOverlays,
  getAntdTableRows,
  chooseImportOption,
  assertDesktopLayoutHealth,
  fillAntdDatePicker,
  setAntdUploadFiles,
  getLedgerTable,
  getAntdTableRow,
  selectAntdMultiOptions,
  attachAntdConsoleGuard,
} from './antd-helpers';
import { pickMonth } from './support/monthPicker';
import {
  test,
  expect,
  type Page,
  type Page as BrowserPage,
  type APIRequestContext,
} from '@playwright/test';
import { chooseActor, ids, createProject, get, post } from './support/projects';
import { randomUUID, randomInt, createHash } from 'node:crypto';
import { formatWan } from '../src/shared/cockpit/moneyFormat';
import { importWorkbook } from './support/importWorkbook';
import {
  type ProjectDetail,
  type ReferenceData,
  type ImportTask,
  type ImportBatch,
  type ProjectProgress,
} from '../src/shared/projects/types';
import {
  assertStageReachable,
  inspectChart,
  verifyRoam,
  installNationalBoundary,
  mountAnalysis,
} from './support/workbench';
import { chooseListOptions } from './support/listFilters';
import { readFileSync } from 'node:fs';
import { expectImportRules } from './support/importRules';
import { type Dashboard } from '../src/features/workbench/dashboardApi';
import { closeOpenDialogs } from './support/modals';
import { readFile } from 'node:fs/promises';

test.describe('attribution-workbench', () => {
  test('当前经营总览按所属月份和阶段统计，空结果和网络失败可刷新恢复', async ({
    page,
    request,
  }, info) => {
    await createProject(request, '归属统计-' + randomUUID());
    await page.goto('/workbench');
    await chooseActor(page, ids.leader);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    const panel = page.getByTestId('project-dashboard');
    const months = page.getByRole('form', { name: '经营总览时间筛选', exact: true });
    const month = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date());
    await page.getByTitle('切换全局统计月份区间').click();
    await pickMonth(months.getByLabel('所属月份起始', { exact: true }), month);
    await pickMonth(months.getByLabel('所属月份结束', { exact: true }), month);
    await months.getByRole('button', { name: '应用月份范围', exact: true }).click();
    await page
      .getByRole('tablist', { name: '商机阶段切换', exact: true })
      .getByRole('tab', { name: '方案交流', exact: true })
      .click();
    const data = await get<{ current: { projectCount: number; totalAmount: number } }>(
      request,
      ids.leader,
      `/workbench/dashboard?from=${month}&to=${month}&stage=SOLUTION_EXCHANGE&part=OVERVIEW`,
    );
    expect(data.current.projectCount).toBeGreaterThan(0);
    const readings = panel.getByTestId('dashboard-kpi').first().getByTestId('reading');
    await expect(readings.nth(0)).toHaveText(
      data.current.projectCount.toLocaleString('zh-CN') + '个',
    );
    await expect(readings.nth(1)).toHaveText(formatWan(data.current.totalAmount) + '万元');
    await selectAntdOption(
      page,
      page.getByTestId('dashboard-trend').getByRole('combobox', { name: '产品类别' }),
      '5G工业专网',
    );
    await expect(
      page.getByTestId('dashboard-trend').getByTestId('stage-trend-legend').getByRole('button'),
    ).toHaveCount(1);
    await expect(
      page
        .getByTestId('dashboard-trend')
        .getByTestId('stage-trend-legend')
        .getByRole('button', { name: '方案交流', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await page.getByTitle('切换全局统计月份区间').click();
    await pickMonth(months.getByLabel('所属月份起始', { exact: true }), '1999-01');
    await pickMonth(months.getByLabel('所属月份结束', { exact: true }), '1999-02');
    await months.getByRole('button', { name: '应用月份范围', exact: true }).click();
    await expect(readings.first()).toHaveText('0个');
    await page.route('**/workbench/dashboard?*', (route) =>
      new URL(route.request().url()).searchParams.get('part') === 'OVERVIEW'
        ? route.fulfill({ status: 503, body: '{}' })
        : route.continue(),
    );
    await panel.getByRole('button', { name: '刷新驾驶舱', exact: true }).click();
    await expect(panel.getByRole('alert')).toBeVisible();
    await expect(readings).toHaveCount(0);
    await page.unroute('**/workbench/dashboard?*');
    await panel.getByRole('button', { name: '刷新驾驶舱', exact: true }).click();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await expect(readings.first()).toHaveText('0个');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await panel.screenshot({ path: info.outputPath('attribution-workbench.png') });
  });
});

test.describe('collaboration-province', () => {
  test('协作省份可单选清空，新增与导入只在详情展示协作信息', async ({ page, request }) => {
    const reference = await get<ReferenceData>(request, ids.reporter, '/reference-data');
    const jiangxi = reference.provinces.find((province) => province.name === '江西省')!;
    const name = `协作项目-${randomUUID()}`;
    await page.goto('/opportunities/new');
    await chooseActor(page, ids.reporter);
    const creation = page.getByRole('dialog', { name: /^新建商机/ });
    const collaboration = getAntdFormItem(creation, '协作省份').locator('.ant-select');
    await selectAntdOption(page, collaboration, jiangxi.name);
    await expect(collaboration).toContainText(jiangxi.name);
    await clearAntdSelect(page, collaboration);
    await expect(collaboration).toContainText('请选择');
    await selectAntdOption(page, collaboration, jiangxi.name);
    await creation.getByPlaceholder('请输入商机名称（至少 2 个字符）').fill(name);
    await getAntdFormItem(creation, '客户名称').locator('input').fill(name);
    await selectAntdOption(
      page,
      getAntdFormItem(creation, '所属行业').locator('.ant-select'),
      '装备',
    );
    await getAntdFormItem(creation, '预计总金额（万元）').locator('input').fill('100');
    await getAntdFormItem(creation, '客户需求').locator('textarea').fill('跨省协作项目验收');
    await getAntdFormItem(creation, '商机负责人').locator('textarea').fill('验收负责人');
    await creation.getByRole('checkbox', { name: '5G工业专网', exact: true }).check();
    await getAntdFormItem(creation, '预计金额（万元）').locator('input').fill('50');
    await getAntdFormItem(creation, '商机进展').locator('textarea').fill('需求已确认');
    await getAntdFormItem(creation, '下一步动作').locator('textarea').fill('交流方案');
    await creation.getByRole('button', { name: '创建商机', exact: true }).click();
    await expect(page).toHaveURL(/\/opportunities\/[0-9a-f-]{36}$/);
    const detail = await get<ProjectDetail>(
      request,
      ids.reporter,
      `/${page.url().split('/').at(-1)}`,
    );
    expect(detail.provinceId).toBe(ids.province);
    expect(detail.collaborationProvinceId).toBe(jiangxi.id);
    await expect(page.getByText('协作省份', { exact: true }).locator('..')).toContainText('江西省');
    await page.goto('/opportunities?keyword=' + encodeURIComponent(name));
    const listRow = page.getByRole('row').filter({ hasText: name });
    await expect(listRow).toContainText('本地演示省');
    await expect(listRow).toContainText('本地演示市');
    await expect(listRow).not.toContainText('江西省');
    await page.goto('/opportunities/new');
    await creation.getByRole('button', { name: '关闭新建商机' }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    const importedName = `数据传输工程-${randomUUID()}`;
    const row = {
      省分: '本地演示省',
      地市: '本地演示市',
      项目名称: importedName,
      项目负责人: '导入负责人',
      客户需求: '导入协作项目',
      项目阶段: '方案交流',
      '项目总金额（万）': '100',
      '网络化预计金额（万）': '50',
      协作省份: '江西',
    };
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '协作省份.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook([
        row,
        { ...row, 项目名称: '接口校验-' + randomUUID(), 协作省份: '无效地区' },
      ]),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：协作省份', exact: true })),
    ).toHaveAttribute('data-import-value', '协作省份');
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(page.getByText(/协作省份未匹配已启用的省份/)).toBeVisible();
    await page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    const projects = await get<{ items: { id: string }[] }>(
      request,
      ids.reporter,
      `?keyword=${encodeURIComponent(importedName)}`,
    );
    expect(projects.items).toHaveLength(1);
    await page.goto('/opportunities/' + projects.items[0].id);
    await expect(page.getByText('协作省份', { exact: true }).locator('..')).toContainText('江西省');
  });
});

test.describe('dashboard', () => {
  test('驾驶舱五阶段、真实统计、产品筛选与项目清单即时筛选', async ({
    page,
    request,
  }, testInfo) => {
    await page.route('**/workbench/map/boundaries/100000', (route) =>
      route.fulfill({
        json: JSON.parse(
          readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
        ),
      }),
    );
    const name = `驾驶舱-${randomUUID()}`;
    await createProject(request, name);
    await post(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `联网设备接入-${randomUUID()}`,
      customerNeed: '驾驶舱产品趋势验收',
      totalAmount: '100',
      responsiblePersonNames: ['验收负责人'],
      categoryAmounts: [
        { categoryCode: 'GEWU', expectedAmount: '60' },
        { categoryCode: 'BIG_DATA', expectedAmount: '20' },
        { categoryCode: 'WANGWU', expectedAmount: '10' },
      ],
      initialProgress: '完成调研',
      nextAction: '交流方案',
    });
    await page.goto('/workbench');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    const tabs = page.getByRole('tablist', { name: '商机阶段切换', exact: true });
    await expect(tabs.getByRole('tab')).toHaveCount(6);
    await expect(page).toHaveTitle(/商机驾驶舱/);
    const heading = page.getByRole('heading', { name: '商机驾驶舱', exact: true });
    await expect(
      page
        .getByTestId('project-dashboard')
        .getByRole('tablist', { name: '商机阶段切换', exact: true }),
    ).toBeVisible();
    const buttonBox = await tabs.getByRole('tab').first().boundingBox();
    expect(buttonBox!.height).toBeLessThanOrEqual(36);
    if (testInfo.project.name === 'desktop') {
      const titleBox = await page
        .locator('.ndi-ck-header-center')
        .filter({ has: heading })
        .boundingBox();
      const tabsBox = await tabs.boundingBox();
      expect(tabsBox!.x).toBeGreaterThan(titleBox!.x + titleBox!.width);
      expect(
        Math.abs(tabsBox!.y + tabsBox!.height / 2 - titleBox!.y - titleBox!.height / 2),
      ).toBeLessThan(3);
    }
    await expect(tabs.getByRole('tab', { name: '全部', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByTestId('dashboard-kpi')).toHaveCount(4);
    await expect(
      page.getByTestId('dashboard-stage-distribution').getByTestId('opportunity-product-card'),
    ).toHaveCount(4);
    await expect(page.getByTestId('dashboard-distribution-grid')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '阶段分布概览', exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '近期商机变动情况', exact: true }),
    ).toBeVisible();
    const activity = page
      .getByTestId('dashboard-activities')
      .getByRole('listitem')
      .filter({ hasText: name });
    await activity.click();
    const detail = page.getByRole('dialog', { name, exact: true });
    await expect(detail.getByRole('link', { name: '查看商机台账' })).toHaveAttribute(
      'href',
      /^\/opportunities\//,
    );
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    const originalViewport = testInfo.project.use.viewport!;
    for (const viewport of [
      originalViewport,
      ...(testInfo.project.name === 'desktop'
        ? [
            { width: 1366, height: 900 },
            { width: 1280, height: 900 },
          ]
        : []),
    ]) {
      await page.setViewportSize(viewport);
      await assertStageReachable(page, 'project-dashboard');
      const stageBox = await page.getByTestId('project-dashboard').boundingBox();
      const controls = await page
        .locator('.ndi-ck-header-right button:visible')
        .evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect();
            return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
          }),
        );
      expect(controls.length).toBeGreaterThanOrEqual(6);
      controls.forEach((control, index) => {
        expect(control.left).toBeGreaterThanOrEqual(stageBox!.x);
        expect(control.right).toBeLessThanOrEqual(stageBox!.x + stageBox!.width);
        controls.slice(index + 1).forEach((other) => {
          expect(
            control.right <= other.left ||
              other.right <= control.left ||
              control.bottom <= other.top ||
              other.bottom <= control.top,
          ).toBeTruthy();
        });
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBeTruthy();
    }
    await page.setViewportSize(originalViewport);
    const trend = page.getByTestId('dashboard-trend');
    await expect(
      resolveAntdSelect(page, trend.getByRole('combobox', { name: '产品类别', exact: true })),
    ).toContainText('格物工业互联网平台');
    const legend = trend.getByTestId('stage-trend-legend');
    await expect(legend.getByRole('button')).toHaveCount(5);
    const lineToggle = legend.getByRole('button', { name: '方案交流', exact: true });
    await lineToggle.click();
    await expect(lineToggle).toHaveAttribute('aria-pressed', 'false');
    await expect
      .poll(async () => (await inspectChart(trend.getByRole('img', { name: /趋势/ }))).names)
      .toHaveLength(4);
    await lineToggle.click();
    const rank = page.getByRole('region', { name: '省分分布排行', exact: true });
    await expect(rank.getByTestId('dashboard-ranking')).toContainText('本地演示');
    const map = page.getByTestId('dashboard-map');
    const canvas = map.getByRole('group', { name: '省分商机分布地图' });
    await verifyRoam(page, canvas);
    const point = await canvas.evaluate(async (el) => {
      const url = '/e2e/support/chartProbe.ts';
      const probe: typeof import('./support/chartProbe') = await import(url);
      return probe.mapPoint(el as HTMLElement, [116.405285, 39.904989]);
    });
    await page.mouse.move(point.x, point.y);
    await expect(map.getByTestId('dashboard-map-readout')).toContainText(
      /北京市.*(万元|无数据或不在授权范围)/,
    );
    await expect(map.getByRole('button', { name: '返回全国' })).toHaveCount(0);
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: testInfo.outputPath('dashboard-all.png'), fullPage: true });
    for (const [code, label] of [
      ['SOLUTION_EXCHANGE', '方案交流'],
      ['BIDDING', '招投标'],
      ['CONVERTED', '已转签约'],
      ['LEGACY_SIGNED', '已签约（旧）'],
      ['TERMINATED', '已终止'],
    ]) {
      const loaded = page.waitForResponse(
        (response) =>
          response.url().includes('/workbench/dashboard?') &&
          response.url().includes(`stage=${code}`),
      );
      await tabs.getByRole('tab', { name: label, exact: true }).click();
      expect((await loaded).ok()).toBeTruthy();
      for (const heading of ['三化分类分布', '产品金额分布']) {
        await expect(page.getByText(`${heading}（${label}阶段）`, { exact: true })).toBeVisible();
      }
      await expect(page.getByTestId('dashboard-stage-distribution')).toHaveCount(0);
      await expect(
        page.getByTestId('dashboard-distribution-grid').getByTestId('dashboard-donut'),
      ).toHaveCount(2);
      await expect(
        page.getByRole('heading', { name: `趋势分析（${label}阶段）`, exact: true }),
      ).toBeVisible();
      const now = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 7);
      const stats = await get<{ current: { projectCount: number } }>(
        request,
        ids.admin,
        `/workbench/dashboard?from=${now.slice(0, 4)}-01&to=${now}&stage=${code}&includeTerminated=${code === 'TERMINATED'}`,
      );
      await expect(
        page.getByTestId('dashboard-kpi').first().getByTestId('reading').first(),
      ).toHaveText(stats.current.projectCount.toLocaleString('zh-CN') + '个');
    }
    await tabs.getByRole('tab', { name: '方案交流', exact: true }).click();
    const regionFilters = page.getByRole('region', { name: /^区域经营分布/ });
    await selectAntdOption(
      page,
      regionFilters.getByRole('combobox', { name: '三化类别', exact: true }),
      '智能化',
    );
    await selectAntdOption(
      page,
      regionFilters.getByRole('combobox', { name: '产品', exact: true }),
      '工业大数据平台',
    );
    await expect(
      resolveAntdSelect(page, regionFilters.getByRole('combobox', { name: '产品', exact: true })),
    ).toContainText('工业大数据平台');
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: testInfo.outputPath('dashboard-solution.png'), fullPage: true });
    await page.goto('/opportunities?stage=SOLUTION_EXCHANGE');
    await expect(page.getByRole('heading', { name: '商机列表', exact: true })).toBeVisible();
    const stages = resolveAntdSelect(page, '当前阶段');
    await expect(stages).toContainText('方案交流');
    await chooseListOptions(page, '当前阶段', ['招投标'], true);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).toHaveURL(/stage=BIDDING/);
    await chooseListOptions(page, '当前阶段', [], true);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).not.toHaveURL(/stage=/);
  });
});

test.describe('design-changes', () => {
  test('四区月份同步，阶段切换保留时间，地图禁止缩放和平移', async ({ page }, testInfo) => {
    await installNationalBoundary(page.context());
    await page.goto('/workbench');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('button', { name: '刷新驾驶舱', exact: true })).toBeEnabled();
    const range = page.getByTitle('切换全局统计月份区间');
    const main = page.getByRole('form', { name: '经营总览时间筛选', exact: true });
    const loaded = (month: string, stage: string | null) =>
      Promise.all(
        ['OVERVIEW', 'REGIONS', 'TREND', 'ACTIVITIES'].map(async (part) => {
          const response = await page.waitForResponse((response) => {
            const { pathname, searchParams: q } = new URL(response.url());
            return (
              (part === 'ACTIVITIES'
                ? pathname.endsWith('/workbench/dashboard/activities')
                : pathname.endsWith('/workbench/dashboard') && q.get('part') === part) &&
              q.get('from') === month &&
              q.get('to') === month &&
              q.get('stage') === stage
            );
          });
          expect(response.ok(), response.url()).toBeTruthy();
          expect((await response.json()).data).toBeDefined();
        }),
      );
    for (const month of ['2000-01', '2001-01', '2002-01', '2003-01']) {
      await range.click();
      const start = main.getByLabel('所属月份起始', { exact: true });
      const end = main.getByLabel('所属月份结束', { exact: true });
      if (month === '2000-01') await pickMonth(start, month);
      await pickMonth(end, month);
      if (month !== '2000-01') await pickMonth(start, month);
      await Promise.all([
        loaded(month, null),
        main.getByRole('button', { name: '应用月份范围', exact: true }).click(),
      ]);
      await expect(range).toHaveText(month + ' 至 ' + month);
      await expect(
        page.getByTestId('dashboard-kpi').first().getByTestId('reading').first(),
      ).toHaveText('0个');
    }
    await Promise.all([
      loaded('2003-01', 'BIDDING'),
      page
        .getByRole('tablist', { name: '商机阶段切换', exact: true })
        .getByRole('tab', { name: '招投标', exact: true })
        .click(),
    ]);
    await expect(range).toHaveText('2003-01 至 2003-01');
    await expect(page.getByText(/较上期|上期为/)).toHaveCount(0);
    const canvas = page.getByRole('group', { name: '省分商机分布地图', exact: true });
    await verifyRoam(page, canvas);
    const initial = await inspectChart(canvas);
    const point = await canvas.evaluate(async (el) => {
      const url = '/e2e/support/chartProbe.ts';
      const probe: typeof import('./support/chartProbe') = await import(url);
      return probe.mapPoint(el as HTMLElement, [113.264385, 23.129112]);
    });
    await page.mouse.move(point.x, point.y);
    await expect(page.getByTestId('dashboard-map-readout')).toContainText('广东省');
    await page.mouse.down();
    await page.mouse.move(point.x + 45, point.y + 25, { steps: 10 });
    await page.mouse.up();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    const after = await inspectChart(canvas);
    expect(after.zoom).toBe(initial.zoom);
    expect(after.center).toEqual(initial.center);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await page.screenshot({
      path: testInfo.outputPath('synchronized-dashboard-ranges.png'),
      fullPage: true,
    });
  });

  test('负责人自由名单在详情弹窗配置职责与账号，省分负责人唯一且允许多人解决方案支撑', async ({
    page,
    request,
  }, testInfo) => {
    const project = await post<{ id: string }>(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `自由人员-${randomUUID()}`,
      customerName: '客户',
      industryCode: 'P07',
      customerNeed: '人员配置验收',
      totalAmount: '100',
      responsiblePersonNames: ['负责人甲', '负责人乙'],
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
      initialProgress: '开始交流',
      nextAction: '配置人员',
    });
    await page.goto(`/opportunities/${project.id}`);
    const reviewer = '55555555-5555-4555-8555-555555555555';
    await chooseActor(page, reviewer);
    await expect(
      page.locator('[aria-label="商机负责人信息"]').getByText('负责人甲', { exact: true }),
    ).toBeVisible();
    const initial = await get<ProjectDetail>(request, ids.reporter, `/${project.id}`);
    expect(
      initial.responsiblePersons.every(
        (person) => person.userId === null && person.responsibility === null,
      ),
    ).toBeTruthy();
    await page.getByRole('button', { name: '配置人员', exact: true }).click();
    const modal = page.getByRole('dialog', { name: '配置项目负责人', exact: true });
    const duty = (index: number) =>
      modal.getByRole('combobox', { name: `负责人 ${index} 项目职责`, exact: true });
    const account = (index: number) =>
      modal.getByRole('combobox', { name: `负责人 ${index} 关联系统账号`, exact: true });
    await selectAntdOption(page, duty(1), '省分负责人', { scope: modal });
    await expect(account(1)).toBeEnabled();
    const users = await get<{ id: string; displayName: string }[]>(
      request,
      reviewer,
      `/${project.id}/people/accounts?keyword=&provinceOnly=false`,
    );
    const accountLabel = (id: string) => {
      const user = users.find((candidate) => candidate.id === id);
      if (!user) throw new Error(`缺少人员账号 ${id}`);
      return `${user.displayName} · ${id.slice(0, 8)}`;
    };
    await selectAntdOption(page, account(1), accountLabel(ids.leader), {
      scope: modal,
      search: ids.leader.slice(0, 8),
    });
    await duty(2).click();
    const duties = await activeSelectDropdown(page, duty(2));
    await expect(
      duties.locator('.ant-select-item-option').filter({ hasText: '省分负责人' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await duty(2).press('Escape');
    await selectAntdOption(page, duty(2), '解决方案支撑', { scope: modal });
    await account(2).click();
    const accounts = await activeSelectDropdown(page, account(2));
    await expect(accounts.getByText(accountLabel(reviewer), { exact: true })).toBeVisible();
    await account(2).fill(ids.admin.slice(0, 8));
    await expect(accounts.locator('.ant-select-item-option')).toHaveCount(0);
    await account(2).press('Escape');
    await selectAntdOption(page, account(2), accountLabel(reviewer), {
      scope: modal,
      search: reviewer.slice(0, 8),
    });
    await modal.getByRole('button', { name: '添加负责人', exact: true }).click();
    await modal.getByRole('textbox', { name: '负责人 3 姓名', exact: true }).fill('负责人丙');
    await selectAntdOption(page, duty(3), '解决方案支撑', { scope: modal });
    await page.screenshot({
      path: testInfo.outputPath('people-configuration-modal.png'),
      fullPage: false,
    });
    await modal.getByRole('button', { name: '保存人员配置', exact: true }).click();
    await expect(modal).toHaveCount(0);
    const configured = await get<ProjectDetail>(request, ids.reporter, `/${project.id}`);
    expect(configured.responsiblePersons).toHaveLength(3);
    expect(
      configured.responsiblePersons.filter(
        (person) => person.responsibility === 'SOLUTION_SUPPORT',
      ),
    ).toHaveLength(2);
    expect(configured.responsiblePersons[0].userId).toBe(ids.leader);
    expect(configured.responsiblePersons[1].userId).toBe(reviewer);
    expect(configured.versionNo).toBeGreaterThan(initial.versionNo);
    await page.getByRole('button', { name: '配置人员', exact: true }).click();
    await modal.getByRole('textbox', { name: '负责人 1 姓名', exact: true }).fill('未保存的名字');
    await modal.getByRole('button', { name: '取消', exact: true }).click();
    await page.getByRole('button', { name: '放弃修改', exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByRole('dialog', { name: '商机详情', exact: true })).toBeVisible();
    expect((await get<ProjectDetail>(request, ids.reporter, `/${project.id}`)).versionNo).toBe(
      configured.versionNo,
    );
  });

  test('列表详情往返保留已应用条件、第二页及未查询输入草稿', async ({ page, request }) => {
    test.setTimeout(90_000);
    const prefix = `返回-${randomUUID()}`;
    await Promise.all(
      Array.from({ length: 21 }, (_, index) =>
        post(request, ids.reporter, '', {
          provinceId: ids.province,
          cityId: ids.city,
          projectName: `${prefix}-${String(index).padStart(2, '0')}`,
          customerName: '客户',
          industryCode: 'P07',
          customerNeed: '列表返回验收',
          totalAmount: '100',
          responsiblePersonNames: ['返回验收负责人'],
          categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
          initialProgress: '首次交流',
          nextAction: '核对筛选',
          confirmNew: true,
          duplicateReason: '独立分页验收数据',
        }),
      ),
    );
    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);
    const filters = page.getByTestId('projects-filter-form');
    await expect(filters.getByRole('button', { name: '查询', exact: true })).toBeEnabled();
    await filters.getByLabel(/^商机名称/).fill(prefix);
    await filters.getByRole('button', { name: '展开', exact: true }).click();
    await expect(page.getByText('更多筛选条件', { exact: true })).toHaveCount(0);
    await filters.getByLabel(/^商机负责人/).fill('返回验收负责人');
    const filtered = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/v1/opportunities' &&
        url.searchParams.get('projectName') === prefix &&
        url.searchParams.get('responsiblePersonName') === '返回验收负责人' &&
        url.searchParams.get('page') === '0'
      );
    });
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    const response = await filtered;
    expect(response.ok()).toBeTruthy();
    const result = (await response.json()).data;
    expect(result.totalElements).toBe(21);
    expect(result.items).toHaveLength(20);
    await expect(page).toHaveURL(new RegExp(`projectName=${encodeURIComponent(prefix)}`));
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '商机清单', exact: true })),
    ).toHaveCount(20);
    await page
      .getByRole('navigation', { name: '商机列表分页' })
      .getByText('2', { exact: true })
      .click();
    await expect(page).toHaveURL(/page=1/);
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '商机清单', exact: true })),
    ).toHaveCount(1);
    const appliedUrl = page.url();
    const horizontal = page
      .getByRole('region', { name: '商机清单表格，可横向滚动', exact: true })
      .locator('.ant-table-content, .ant-table-body')
      .first();
    const left = await horizontal.evaluate((el) => {
      el.scrollLeft = 160;
      return el.scrollLeft;
    });
    expect(left).toBeGreaterThan(0);
    await filters.getByLabel(/^商机名称/).fill(`${prefix}-未查询`);
    await page
      .getByRole('table', { name: '商机清单', exact: true })
      .getByRole('button', { name: '详情', exact: true })
      .click();
    await expect(page.getByRole('button', { name: '配置人员', exact: true })).toBeVisible();
    const edit = page.getByRole('button', { name: '编辑普通信息', exact: true });
    await edit.click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click();
    await expect(edit).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(appliedUrl);
    await expect.poll(() => horizontal.evaluate((el) => el.scrollLeft)).toBe(left);
    const expand = filters.getByRole('button', { name: '展开', exact: true });
    if (await expand.isVisible()) await expand.click();
    await expect(filters.getByLabel(/^商机名称/)).toHaveValue(`${prefix}-未查询`);
    await expect(filters.getByLabel(/^商机负责人/)).toHaveValue('返回验收负责人');
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '商机清单', exact: true })),
    ).toHaveCount(1);
    await page
      .getByRole('table', { name: '商机清单', exact: true })
      .getByRole('button', { name: '详情', exact: true })
      .click();
    await expect(page.getByRole('button', { name: '配置人员', exact: true })).toBeVisible();
    await closeAllOverlays(page);
    await expect(page).toHaveURL(appliedUrl);
    await expect(filters.getByLabel(/^商机名称/)).toHaveValue(`${prefix}-未查询`);
    expect(new URL(page.url()).searchParams.get('projectName')).toBe(
      new URL(appliedUrl).searchParams.get('projectName'),
    );
    await expect(page).toHaveURL(appliedUrl);
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '商机清单', exact: true })),
    ).toHaveCount(1);
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).not.toHaveURL(appliedUrl);
    await expect(filters.getByLabel(/^商机名称/)).toHaveValue(`${prefix}-未查询`);
    await expect(
      getAntdTableRows(page.getByRole('table', { name: '商机清单', exact: true })),
    ).toHaveCount(0);
    await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
    await expect(filters.getByLabel(/^商机名称/)).toHaveValue('');
  });

  test('相同列表 URL 的草稿按测试账号隔离，重置清除本账号草稿', async ({ page }) => {
    const url = `/opportunities?projectName=隔离-${randomUUID()}`;
    await page.goto(url);
    await chooseActor(page, ids.reporter);
    const name = page.getByTestId('projects-filter-form').getByLabel(/^商机名称/);
    const applied = new URL(page.url()).searchParams.get('projectName') ?? '';
    await name.fill('账号 A 未查询');
    await page.reload();
    await expect(name).toHaveValue('账号 A 未查询');
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.leader);
    await expect(page.getByTestId('app-account-menu')).toBeVisible();
    await page.goto(url);
    await expect(name).toHaveValue(applied);
    await name.fill('账号 B 未查询');
    await page.reload();
    await expect(name).toHaveValue('账号 B 未查询');
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await expect(page.getByTestId('app-account-menu')).toBeVisible();
    await page.goto(url);
    await expect(name).toHaveValue('账号 A 未查询');
    await page
      .getByTestId('projects-filter-form')
      .getByRole('button', { name: '重置筛选', exact: true })
      .click();
    await expect(name).toHaveValue('');
    await page.reload();
    await expect(name).toHaveValue('');
  });
});

test.describe('disabled-leader', () => {
  test('停用负责人保留项目姓名和责任信息，维护时仍须改选启用账号', async ({ page, request }) => {
    const name = `责任人-${randomUUID()}`;
    const created = await request.post('http://127.0.0.1:18080/api/v1/admin/users', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        account: {
          loginName: `1${randomInt(3000000000, 10000000000)}`,
          displayName: name,
          email: null,
          roleCodes: ['PROVINCE_REPORTER'],
          provinceId: ids.province,
          cityId: null,
        },
        password: 'E2eTest@2026',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const leader = (await created.json()).data as { id: string; version: number };
    const project = await post<{ id: string }>(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `负责人保留-${randomUUID()}`,
      customerName: '客户',
      industryCode: 'P07',
      customerNeed: '验证账号停用不隐藏责任信息',
      totalAmount: 100,
      provinceLeaderUserId: leader.id,
      cityAccountManagerName: '客户经理',
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: 50 }],
      initialProgress: '完成交流',
      nextAction: '继续沟通',
      confirmNew: true,
      duplicateReason: '隔离责任人验收',
    });
    const disabled = await request.patch(
      `http://127.0.0.1:18080/api/v1/admin/users/${leader.id}/enabled`,
      {
        headers: { 'X-NDI-Actor-Id': ids.admin },
        data: { version: leader.version, enabled: false },
      },
    );
    expect(disabled.ok(), await disabled.text()).toBeTruthy();
    await page.goto(`/opportunities/${project.id}`);
    await chooseActor(page, ids.reporter);
    await expect(
      page.locator('[aria-label=商机负责人信息]').getByText(name, { exact: true }),
    ).toBeVisible();
    const list = await request.get(
      `http://127.0.0.1:18080/api/v1/opportunities?provinceLeaderName=${encodeURIComponent(name)}`,
      {
        headers: { 'X-NDI-Actor-Id': ids.reporter },
      },
    );
    expect(list.ok(), await list.text()).toBeTruthy();
    const rows = (await list.json()).data.items as { id: string; provinceLeaderName: string }[];
    expect(rows.find((row) => row.id === project.id)?.provinceLeaderName).toBe(name);
    await page.getByRole('button', { name: '配置人员', exact: true }).click();
    const form = page.getByRole('dialog', { name: '配置项目负责人', exact: true });
    const account = form.getByRole('combobox', { name: '负责人 1 关联系统账号', exact: true });
    await expect(resolveAntdSelect(form, account)).toContainText(name);
    const save = form.getByTestId('modal-submit-btn');
    await expect(save).toHaveText('保存人员配置');
    await save.click();
    await expect(form.getByRole('alert')).toContainText('省分负责人');
    await selectAntdOption(page, account, '演示省分负责人 · ' + ids.leader.slice(0, 8), {
      scope: form,
      search: ids.leader.slice(0, 8),
    });
    await expect(save).toHaveText('保存人员配置');
    await save.click();
    await expect(page.getByText('关联账号：演示省分负责人', { exact: true }).first()).toBeVisible();
  });
});

test.describe('historical-snapshots', () => {
  const route = '/admin/historical-snapshots';
  const root = 'http://127.0.0.1:18080/api/v1/admin/historical-snapshots';
  const row = (month: string, amount: string) => ({
    快照月份: month,
    月末阶段: '计收',
    月末归属省分: '本地演示省',
    地市: '本地演示市',
    月末项目总金额: '100',
    '5G工业专网月末金额': '0',
    格物工业互联网平台月末金额: amount,
    工业大数据平台月末金额: '0',
    万悟工业智能体平台月末金额: '0',
  });
  async function preview(page: Page, rows: Record<string, string>[]) {
    await page.goto(route);
    await page.getByRole('link', { name: /Excel 导入/ }).click();
    await expectImportRules(
      page,
      'upload',
      '无需项目编号，每行计一个项目且不去重。支持已结束月份导入；若命中已有真实快照月份，须由系统管理员在预检页确认红色覆盖预警并通过二次强确认。四项产品金额必填，未使用填 0。',
    );
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '历史快照.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook(rows, { 快照月份: '快照月份（必填，例：2026-05）' }),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(page.getByText('系统项目编号', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expectImportRules(
      page,
      'preview',
      '按整月全量替换，须修正并选中该月全部记录。若命中真实快照月份须显式勾选覆盖确认项。',
    );
  }
  async function confirm(page: Page, count: number, screenshotPath?: string) {
    await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '确认整月替换', exact: true });
    await expect(dialog).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
    if (screenshotPath) await page.screenshot({ path: screenshotPath });
    await expect(
      dialog.getByRole('button', { name: '确认替换并导入', exact: true }),
    ).toBeInViewport();
    await dialog.getByRole('button', { name: '确认替换并导入', exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  }

  test('补录无需项目编号、重复行分别计数、重导整月替换并展示来源', async ({
    page,
    request,
  }, testInfo) => {
    const month = '2023-01';
    const trend = () =>
      get<Dashboard>(
        request,
        ids.reporter,
        `/workbench/dashboard?part=TREND&product=GEWU&from=${month}&to=${month}`,
      );
    const denied = await request.get(root + '/imports/task', {
      headers: { 'X-NDI-Actor-Id': ids.reporter },
    });
    expect(denied.status()).toBe(403);
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
    await preview(page, [row(month, '35'), row(month, '35'), row(month, '0')]);
    await confirm(page, 3, testInfo.outputPath('whole-month-confirmation-desktop.png'));
    const first = (await trend()).trend[0];
    expect(first.source).toBe('IMPORTED');
    expect(first.productStages).toEqual([{ stageCode: 'COLLECTION', count: 2, amount: 70 }]);
    await preview(page, [{ ...row(month, '9'), 月末阶段: '待计收' }]);
    await confirm(page, 1);
    expect((await trend()).trend[0].productStages).toEqual([
      { stageCode: 'COLLECTION', count: 1, amount: 9 },
    ]);
    await page.goto(route);
    const active = page
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: month, exact: true }) });
    await expect(active).toContainText('补录导入（非系统计算）');
    await expect(active.getByRole('cell', { name: '100', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '确认整月完整', exact: true })).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath('imported-months-desktop.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1100, height: 800 });
    await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
    await expect(active).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('imported-months-narrow-pc.png'),
      fullPage: true,
    });
    await page.goto('/workbench');
    await page.getByRole('button', { name: /\d{4}-\d{2} 至 \d{4}-\d{2}/ }).click();
    await pickMonth(page.getByLabel('所属月份起始', { exact: true }), month);
    await pickMonth(page.getByLabel('所属月份结束', { exact: true }), month);
    const trendLoaded = page.waitForResponse(
      (response) =>
        response.url().includes('/workbench/dashboard') &&
        response.url().includes('part=TREND') &&
        response.url().includes(`from=${month}`) &&
        response.url().includes(`to=${month}`),
    );
    await page.getByRole('button', { name: '应用月份范围', exact: true }).click();
    const trendResp = await trendLoaded;
    expect(trendResp.ok()).toBeTruthy();
    const trendPayload = (await trendResp.json()).data as Dashboard;
    expect(trendPayload.trend[0]?.source).toBe('IMPORTED');
    await expect(
      page.getByRole('button', { name: `${month} 至 ${month}`, exact: true }),
    ).toBeVisible();
    await page
      .getByTestId('dashboard-trend')
      .screenshot({ path: testInfo.outputPath('imported-trend-narrow-pc.png') });
  });

  test('同月失败或漏选不能覆盖，修正与暂存恢复沿用最新预检', async ({
    page,
    request,
  }, testInfo) => {
    const month = '2023-02';
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto(route);
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('link', { name: /Excel 导入/ })).toBeVisible();
    await preview(page, [row(month, '30'), row(month, 'bad')]);
    await expect(
      page.getByRole('button', { name: '确认导入 1 行并结束任务', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByText(`${month} 须修正全部失败行并选中该月全部记录，不能部分覆盖。`, {
        exact: true,
      }),
    ).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出预检失败原始数据', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(/预检失败原始数据\.xlsx$/);
    await page.getByRole('button', { name: '查看／修正第 4 行', exact: true }).click();
    const editor = page.getByRole('dialog', { name: '修正第 4 行', exact: true });
    await expect(
      editor
        .getByRole('group', { name: '月末金额（万元）', exact: true })
        .getByTestId('import-group-title'),
    ).toHaveText('月末金额（万元）');
    await expect(
      importSelection(editor.getByRole('combobox', { name: '月末归属省分', exact: true })),
    ).toHaveAttribute('data-import-value', '本地演示省');
    await expect(
      importSelection(editor.getByRole('combobox', { name: '地市', exact: true })),
    ).toHaveAttribute('data-import-value', '本地演示市');
    await editor.getByLabel('格物工业互联网平台月末金额', { exact: true }).fill('10');
    await expect(
      editor.getByRole('textbox', { name: '格物工业互联网平台月末金额', exact: true }),
    ).toHaveValue('10');
    await page.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '确认导入 2 行并结束任务', exact: true }),
    ).toBeEnabled();
    await page.reload();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    await page.getByRole('button', { name: '选择全部通过行', exact: true }).click();
    await page.screenshot({ path: testInfo.outputPath('whole-month-preview.png'), fullPage: true });
    await confirm(page, 2, testInfo.outputPath('whole-month-confirmation-narrow-pc.png'));
    const result = await get<Dashboard>(
      request,
      ids.reporter,
      `/workbench/dashboard?part=TREND&product=GEWU&from=${month}&to=${month}`,
    );
    expect(result.trend[0].productStages).toEqual([
      { stageCode: 'COLLECTION', count: 2, amount: 40 },
    ]);
  });
});

test.describe('import-projects', () => {
  async function sourceRow(request: APIRequestContext, name: string) {
    const reference = await get<ReferenceData>(request, ids.reporter, '/reference-data');
    return {
      省分: reference.provinces.find((p) => p.id === ids.province)!.name,
      地市: reference.cities.find((c) => c.id === ids.city)!.name,
      客户名称: '导入验收客户',
      客户所属行业: reference.industries.find((i) => i.code === 'P07')!.label,
      项目名称: name,
      项目建设内容: '导入建设内容',
      项目负责人: '外部负责人甲；外部负责人乙',
      首条项目进展: '已完成首次交流',
      下一步动作: '安排下一轮沟通',
      项目阶段: '方案交流',
      '项目总金额（万）': '100',
      '网络化预计金额（万）': '50',
      '格物预计金额（万）': '',
      '大数据预计金额（万）': '',
      '万悟预计金额（万）': '',
      行业版产品: '',
    };
  }
  async function enter(page: BrowserPage, actor: string = ids.reporter) {
    await page.goto('/opportunities');
    await chooseActor(page, actor);
    await expect(
      page.getByRole('navigation').getByRole('link', { name: /^(?:upload )?商机导入$/ }),
    ).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^(?:upload )?商机导入$/ })).toHaveAttribute(
      'href',
      '/opportunities/import',
    );
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Excel 商机导入', exact: true })).toBeVisible();
    await discardPriorImport(page);
  }
  async function discardPriorImport(page: BrowserPage) {
    const fresh = page.getByRole('button', { name: '从头导入', exact: true });
    await expect(fresh.or(page.getByTestId('import-upload-prompt'))).toBeVisible();
    if (await fresh.isVisible()) await fresh.click();
  }

  async function upload(page: BrowserPage, rows: Record<string, string>[]) {
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '项目数据.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook(rows),
    });
    await expect(page.getByRole('button', { name: '下一步：字段映射', exact: true })).toBeEnabled();
  }
  async function preview(page: BrowserPage) {
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '第二步：字段映射', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '第三步：预检与导入', exact: true }),
    ).toBeVisible();
  }
  async function finish(page: BrowserPage, count: number) {
    const button = page.getByRole('button', {
      name: `确认导入 ${count} 行并结束任务`,
      exact: true,
    });
    await expect(button).toBeEnabled();
    const [response] = await Promise.all([
      page.waitForResponse(
        (result) =>
          result.url().includes('/imports/') &&
          result.url().endsWith('/confirm') &&
          result.request().method() === 'POST',
        { timeout: 30_000 },
      ),
      button.click(),
    ]);
    expect(response.ok(), await response.text()).toBeTruthy();
    const result = (await response.json()).data as ImportBatch;
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
    return result;
  }

  test('从创建页进入三步导入，修正旧阶段和行业版后一次完成，下一次必须重新上传', async ({
    page,
    request,
  }) => {
    const name = `商机导入-${randomUUID()}`;
    const row = {
      ...(await sourceRow(request, name)),
      项目阶段: '待计收',
      行业版产品: '钢铁版',
      是否共创标杆: '是',
    };
    await enter(page);
    await expectImportRules(
      page,
      'upload',
      '直辖市的省分填写市名，地市填写区县。项目负责人可用分号分隔；三化类别按预计金额自动识别，有值（含 0）即包含该类别，至少填写一项。',
    );
    await upload(page, [row]);
    await preview(page);
    await expectImportRules(
      page,
      'preview',
      '同省同地市内比对项目名称。文件内完全同名仅保留首条；库内同名及高度相似须差异说明，其他相似项目需确认。',
    );
    await expect(page.getByText(/行业版产品未识别.*项目阶段未识别/)).toBeVisible();
    await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
    const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
    await expect(
      importSelection(editor.getByRole('combobox', { name: '项目阶段', exact: true })),
    ).toHaveAttribute('data-import-value', '待计收');
    const basics = editor.getByRole('group', { name: '基础与归属', exact: true });
    await expect(basics.getByRole('alert')).toHaveText(['行业版产品未识别', '项目阶段未识别']);
    for (const [name, value] of [
      ['项目阶段', '招投标'],
      ['行业版产品', '汽车版'],
    ]) {
      const control = basics.getByRole('combobox', { name, exact: true });
      await expect(control).toHaveAttribute('aria-invalid', 'true');
      await chooseImportOption(page, control, value);
    }
    await expect(editor.getByLabel('是否标杆项目')).toHaveCount(0);
    await page.route('**/projects/imports/*/rows/3', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.continue();
    });
    await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '正在处理' })).toContainText(
      '正在保存修正并重新预检…',
    );
    await page.keyboard.press('Enter');
    await expect(editor).toHaveCount(0);
    await page.getByRole('checkbox', { name: '选择第 3 行', exact: true }).check();
    const result = await finish(page, 1);
    expect(result.importedRows).toBe(1);
    expect(await get<ImportTask | null>(request, ids.reporter, '/imports/task')).toBeNull();
    const detail = await get<ProjectDetail>(request, ids.reporter, `/${result.rows[0].projectId}`);
    expect(detail.currentStageCode).toBe('BIDDING');
    expect(detail.industryProduct).toBe('汽车版');
    expect(detail.coCreationBenchmark).toBe(false);
    expect(detail.contractNo).toBeNull();
    expect(detail.signedAmount).toBeNull();
    expect(detail.responsiblePersons).toHaveLength(2);
    const progress = await get<{ items: ProjectProgress[] }>(
      request,
      ids.reporter,
      `/${detail.id}/progress`,
    );
    expect(progress.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          progressContent: '已完成首次交流',
          nextAction: '安排下一轮沟通',
        }),
      ]),
    );
    await page.getByRole('button', { name: '返回商机列表', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await expect(page.getByLabel('Excel 文件', { exact: true })).toHaveValue('');
    await expect(
      page.getByRole('heading', { name: '存在未完成的导入任务', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText('我的导入计划', { exact: true })).toHaveCount(0);
    await upload(page, [
      {
        ...(await sourceRow(request, '新阶段名称-' + randomUUID())),
        项目阶段: '已终止',
        行业版产品: '其他',
      },
    ]);
    await preview(page);
    const newLabel = await finish(page, 1);
    const imported = await get<ProjectDetail>(
      request,
      ids.reporter,
      `/${newLabel.rows[0].projectId}`,
    );
    expect(imported.currentStageCode).toBe('TERMINATED');
    expect(imported.industryProduct).toBe('其他');
  });

  test('省分简称打开即归一，保留地市并只提交省分重检', async ({ page, request }) => {
    const row = await sourceRow(request, randomUUID());
    await enter(page);
    await upload(page, [{ ...row, 省分: '本地演示' }]);
    await preview(page);
    const batch = (await get<ImportTask>(request, ids.reporter, '/imports/task')).batch!;
    const original = batch.rows.find((item) => item.rowNumber === 3)!;
    expect(JSON.parse(original.sourceCellsJson ?? '{}').省分).toBe('本地演示');
    await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
    const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
    await expect(
      importSelection(editor.getByRole('combobox', { name: '省分', exact: true })),
    ).toHaveAttribute('data-import-value', row.省分);
    const city = editor.getByRole('combobox', { name: '地市', exact: true });
    await expect(importSelection(city)).toHaveAttribute('data-import-value', row.地市);
    await city.click();
    await expect(page.getByRole('option', { name: row.地市, exact: true })).toBeEnabled();
    await city.press('Escape');
    const saved = page.waitForResponse(
      (r) =>
        r.request().method() === 'PUT' &&
        new URL(r.url()).pathname === `/api/v1/projects/imports/${batch.batchId}/rows/3`,
    );
    await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    const response = await saved;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toEqual({
      expectedRevision: original.revisionNo,
      changes: { 省分: row.省分 },
    });
    await expect(editor).toHaveCount(0);
    await page.getByRole('checkbox', { name: '选择第 3 行', exact: true }).check();
    expect((await finish(page, 1)).importedRows).toBe(1);
  });

  test('预检修正使用字典选项并联动省市', async ({ page, request }) => {
    const ref = await get<ReferenceData>(request, ids.reporter, '/reference-data?purpose=import');
    const row = await sourceRow(request, `修正枚举-${randomUUID()}`);
    const scenario = ref.applicationScenarios.find(({ code }) => code === 'FLEXIBLE_PRODUCTION')!;
    await enter(page);
    await upload(page, [
      {
        ...row,
        省分: '无效省分',
        协作省份: '无效省份',
        客户所属行业: '无效行业',
        项目阶段: '无效阶段',
        签约主体: '无效主体',
        应用场景: '无效场景',
        '项目进展（2026年10月1日）': '十月进展',
        '项目进展（2026年2月1日）': '二月进展',
      },
    ]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    const mappingFields = page.getByRole('region', { name: '字段映射设置' }).locator('tbody th');
    await expect(mappingFields.first()).toBeVisible();
    const mappingOrder = await mappingFields.allTextContents();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
    const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
    const groups = [
      [
        '基础与归属',
        [
          '省分',
          '地市',
          '协作省份',
          '项目名称',
          '客户名称',
          '客户所属行业',
          '行业版产品',
          '项目阶段',
          '签约主体',
          '项目负责人',
          '拟招标月份',
          '应用场景',
        ],
      ],
      [
        '预计金额',
        [
          '项目总金额（万）',
          '5G工业专网预计金额（万）',
          '格物工业互联网平台预计金额（万）',
          '工业大数据平台预计金额（万）',
          '万悟工业智能体平台预计金额（万）',
        ],
      ],
      ['需求与进展', ['客户需求', '首条项目进展', '下一步动作', '备注']],
      ['其他字段', ['项目进展（2026年2月1日）', '项目进展（2026年10月1日）']],
    ] as const;
    await expect(editor.getByTestId('import-group-title')).toHaveText(
      groups.map(([title]) => title),
    );
    const actual: string[] = [];
    for (const [title, expected] of groups) {
      const group = editor.getByRole('group', { name: title, exact: true });
      const controls = group.locator('input[aria-label], textarea[aria-label]');
      await expect(controls).toHaveCount(expected.length);
      const names = await controls.evaluateAll((items) =>
        items.map((item) => item.getAttribute('aria-label') ?? ''),
      );
      expect(names).toEqual(expected);
      actual.push(...names);
    }
    expect(mappingOrder.length).toBeGreaterThan(5);
    expect(new Set(actual).size).toBe(actual.length);
    expect(actual.slice(0, -2).sort()).toEqual([...mappingOrder].sort());
    await expect(editor.locator('input[aria-label="项目名称"]')).toHaveValue(row.项目名称);
    const narrative = editor.getByRole('group', { name: '需求与进展', exact: true });
    await expect(narrative.locator('textarea[aria-label]')).toHaveCount(4);
    const demand = narrative.getByRole('textbox', { name: '客户需求', exact: true });
    await expect(demand).toHaveValue(row.项目建设内容);
    await demand.fill('修正后的客户需求');
    const progress = editor.getByRole('group', { name: '其他字段', exact: true });
    await expect(progress.locator('textarea').nth(0)).toHaveValue('二月进展');
    await expect(progress.locator('textarea').nth(1)).toHaveValue('十月进展');
    const field = (name: string) => editor.getByRole('combobox', { name, exact: true });
    const popup = page.locator('.ant-select-dropdown:visible');
    const search = field('省分');
    await search.click();
    await expect(search).toHaveValue('无效省分');
    await expect(popup.getByRole('option')).toHaveCount(0);
    await search.fill('');
    await expect(importSelection(search)).toHaveAttribute('data-import-value', '无效省分');
    await expect(popup.getByRole('option', { name: '无效省分' })).toHaveCount(0);
    await expect(popup.getByRole('option')).toHaveText([
      '未填写',
      ...ref.provinces.map((p) => p.name),
    ]);
    await expect(popup.getByRole('option', { name: row.省分, exact: true })).toBeVisible();
    await search.fill(row.省分);
    await search.press('Enter');
    await expect(popup).toHaveCount(0);
    await expect(importSelection(search)).toHaveAttribute('data-import-value', row.省分);
    await expect(importSelection(field('地市'))).toHaveAttribute('data-import-value', '');
    await chooseImportOption(page, field('地市'), row.地市);
    const secondary = field('协作省份');
    await secondary.click();
    await expect(secondary).toHaveValue('无效省份');
    await secondary.fill('');
    const secondaryPopup = await activeSelectDropdown(page, secondary);
    await secondaryPopup.getByRole('option', { name: '未填写', exact: true }).click();
    await expect(popup).toHaveCount(0);
    await expect(importSelection(field('地市'))).toHaveAttribute('data-import-value', row.地市);
    await chooseImportOption(page, field('客户所属行业'), '未填写');
    await chooseImportOption(page, field('项目阶段'), '方案交流');
    await chooseImportOption(page, field('签约主体'), '数科签约');
    const scenarios = field('应用场景');
    await scenarios.click();
    const choices = await activeSelectDropdown(page, scenarios);
    const original = choices.getByRole('option').filter({ hasText: /^无效场景（原值）$/ });
    await expect(original).toHaveAttribute('aria-selected', 'true');
    await original.click();
    await expect(original).toHaveCount(0);
    await choices.getByRole('option', { name: scenario.label, exact: true }).click();
    await page.keyboard.press('Escape');
    const revision = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        /\/projects\/imports\/[^/]+\/rows\/3$/.test(new URL(response.url()).pathname),
    );
    await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    const saved = await revision;
    expect(saved.ok()).toBe(true);
    expect(saved.request().postDataJSON().changes).toMatchObject({
      客户需求: '修正后的客户需求',
      协作省份: '',
      客户所属行业: '',
      应用场景: 'FLEXIBLE_PRODUCTION',
    });
    expect((await saved.json()).data).toMatchObject({
      status: 'PREVIEWED',
      validRows: 1,
      failedRows: 0,
      rows: [{ rowNumber: 3, status: 'READY' }],
    });
    await expect(editor).toHaveCount(0);
    const corrected = page.getByRole('checkbox', { name: '选择第 3 行', exact: true });
    await expect(corrected).toBeEnabled();
    await corrected.check();
    const result = await finish(page, 1);
    expect(result.importedRows).toBe(1);
  });

  test('首条进展和下一步动作均可不映射，导入后不生成空进展', async ({ page, request }) => {
    const source = await sourceRow(request, `无进展导入-${randomUUID()}`);
    const { 首条项目进展: omittedProgress, 下一步动作: omittedAction, ...row } = source;
    void omittedProgress;
    void omittedAction;
    await enter(page);
    await upload(page, [row]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    for (const field of ['首条项目进展', '下一步动作'])
      await expect(
        importSelection(page.getByRole('combobox', { name: `映射：${field}`, exact: true })),
      ).toHaveAttribute('data-import-value', '');
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '第三步：预检与导入', exact: true }),
    ).toBeVisible();
    const done = await finish(page, 1);
    const progress = await get<{ items: ProjectProgress[] }>(
      request,
      ids.reporter,
      `/${done.rows[0].projectId}/progress`,
    );
    expect(progress.items).toHaveLength(0);
  });

  test('自动字段匹配、必选标识、逐级返回、阶段恢复、首条去重和一次性选择导入', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(75_000);
    const base = await sourceRow(request, `车间温度-${randomUUID()}`);
    const { 项目名称, ...fields } = base;
    const row = { ...fields, 商机名称: 项目名称 };
    const rows = [
      row,
      { ...row, '项目总金额（万）': '999' },
      { ...row, 商机名称: `大坝水位-${randomUUID()}`, 客户名称: '' },
      { ...row, 商机名称: `道路照明-${randomUUID()}` },
    ];
    await enter(page);
    await upload(page, rows);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：项目名称', exact: true })),
    ).toHaveAttribute('data-import-value', '商机名称');
    const mapping = page.getByRole('region', { name: '字段映射设置', exact: true });
    await expect(mapping.getByText('必填', { exact: true }).first()).toBeVisible();
    await expect(mapping.getByText('条件必填', { exact: true }).first()).toBeAttached();
    await expect(mapping.getByText('选填', { exact: true }).first()).toBeAttached();
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await expect(page.getByText(/上次停留在第 2 步/)).toBeVisible();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '第二步：字段映射', exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('Excel 文件', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(page.getByText(/重复项目：仅保留文件中首条/)).toBeVisible();
    const task = await get<ImportTask>(request, ids.reporter, '/imports/task');
    await page.getByRole('button', { name: '上一步', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '第二步：字段映射', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    expect((await get<ImportTask>(request, ids.reporter, '/imports/task')).batch!.batchId).toBe(
      task.batch!.batchId,
    );
    await page.getByRole('button', { name: '查看／修正第 5 行', exact: true }).click();
    const editor = page.getByRole('dialog', { name: '修正第 5 行', exact: true });
    await editor.getByLabel('客户名称', { exact: true }).fill('修正客户');
    await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await page.getByRole('checkbox', { name: '选择第 5 行', exact: true }).check();
    await page.getByRole('checkbox', { name: '选择第 6 行', exact: true }).uncheck();
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await expect(page.getByText(/上次停留在第 3 步/)).toBeVisible();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    await expect(
      page.getByRole('checkbox', { name: '选择第 6 行', exact: true }),
    ).not.toBeChecked();
    await page.screenshot({
      path: testInfo.outputPath('import-preview-wizard.png'),
      fullPage: false,
    });
    const done = await finish(page, 2);
    expect(done.importedRows).toBe(2);
    expect(done.skippedRows).toBe(2);
    const retry = await request.post(
      `http://127.0.0.1:18080/api/v1/projects/imports/${done.batchId}/confirm`,
      { headers: { 'X-NDI-Actor-Id': ids.reporter }, data: { selectedRowNumbers: [6] } },
    );
    expect(retry.status()).toBe(409);
  });

  test('库内高相似项目须弹窗确认和差异说明，未处理前不能导入', async ({
    page,
    request,
  }, testInfo) => {
    const prefix = `精密制造-${randomUUID()}`;
    await post(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `${prefix}温度采集一期项目`,
      customerName: '客户',
      industryCode: 'P07',
      customerNeed: '一期建设',
      totalAmount: '100',
      responsiblePersonNames: ['负责人'],
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
      initialProgress: '首次交流',
      nextAction: '跟进',
    });
    await enter(page);
    await upload(page, [await sourceRow(request, `${prefix}温度采集二期项目`)]);
    await preview(page);
    await expect(page.getByText('待确认相似项目', { exact: true })).toBeVisible();
    const candidate = page.getByRole('checkbox', { name: '选择第 3 行', exact: true });
    await expect(candidate).not.toBeChecked();
    await expect(candidate).toBeDisabled();
    await page.getByRole('button', { name: '全选可导入', exact: true }).click();
    await expect(candidate).not.toBeChecked();
    await page.getByRole('button', { name: '处理相似项目', exact: true }).click();
    const modal = page.getByRole('dialog', { name: '第 3 行相似项目确认', exact: true });
    await expect(modal.getByText(`${prefix}温度采集一期项目`, { exact: true })).toBeVisible();
    await modal
      .getByLabel('差异说明（必填，至少 5 字）', { exact: true })
      .fill('二期新增另一条生产线，与一期范围不同');
    await modal.getByRole('checkbox', { name: '确认不是同一项目', exact: true }).check();
    await page.screenshot({ path: testInfo.outputPath('import-name-review.png'), fullPage: false });
    await modal.getByRole('button', { name: '确认并记录', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(candidate).not.toBeChecked();
    await candidate.check();
    const result = await finish(page, 1);
    expect(result.importedRows).toBe(1);
    expect(result.rows[0].nameReview!.confirmed).toBeTruthy();
  });

  test('首步也可恢复，九十行预检按10条分页，从头导入放弃原任务', async ({ page, request }) => {
    test.setTimeout(90_000);
    const base = await sourceRow(request, '临时');
    await enter(page);
    await upload(
      page,
      Array.from({ length: 90 }, (_, i) => ({ ...base, 项目名称: `${randomUUID()}-${i}` })),
    );
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await expect(page.getByText(/上次停留在第 1 步/)).toBeVisible();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    await expect(page.getByText('已上传：')).toBeVisible();
    await preview(page);
    const table = page.getByRole('table', { name: '商机导入预检结果', exact: true });
    await expect(table.locator('tbody tr[data-row-key]')).toHaveCount(10);
    const pager = page.getByRole('navigation', { name: '商机导入预检分页', exact: true });
    for (let index = 0; index < 8; index++)
      await pager.getByRole('button', { name: '下一页', exact: true }).click();
    await expect(pager).toContainText('第 9 / 9 页');
    const viewport = page.getByLabel('预检结果，可滚动', { exact: true });
    await viewport.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(page.getByRole('checkbox', { name: '选择第 92 行', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await page.getByRole('button', { name: '从头导入', exact: true }).click();
    await expect(page.getByLabel('Excel 文件', { exact: true })).toHaveValue('');
    expect(await get<ImportTask | null>(request, ids.reporter, '/imports/task')).toBeNull();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
  });

  test('迟到的首次任务读取不会覆盖用户已经恢复的步骤', async ({ page, request }) => {
    await enter(page);
    await upload(page, [await sourceRow(request, `恢复竞态-${randomUUID()}`)]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    let count = 0;
    let release!: () => void;
    let delivered!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const done = new Promise<void>((resolve) => {
      delivered = resolve;
    });
    await page.route('**/api/v1/projects/imports/task', async (route) => {
      if (route.request().method() !== 'GET' || ++count !== 1) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
      delivered();
    });
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    release();
    await done;
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(
      page.getByRole('heading', { name: '第二步：字段映射', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '存在未完成的导入任务', exact: true }),
    ).toHaveCount(0);
    await page.unroute('**/api/v1/projects/imports/task');
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await page.getByRole('button', { name: '从头导入', exact: true }).click();
  });

  test('分类按金额自动识别，零金额计入且不再映射类别，唯一关闭入口仍可暂存', async ({
    page,
    request,
  }, testInfo) => {
    const name = `金额识别-${randomUUID()}`;
    const row = {
      ...(await sourceRow(request, name)),
      三化类别: '旧类别内容忽略',
      '网络化预计金额（万）': '0',
      '格物预计金额（万）': '25.50',
    };
    await enter(page);
    await expect(page.getByRole('button', { name: '关闭并暂存', exact: true })).toHaveCount(0);
    await upload(page, [row]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(page.getByRole('combobox', { name: '映射：三化类别', exact: true })).toHaveCount(
      0,
    );
    const network = page.getByRole('combobox', {
      name: '映射：5G工业专网预计金额（万）',
      exact: true,
    });
    const gewu = page.getByRole('combobox', {
      name: '映射：格物工业互联网平台预计金额（万）',
      exact: true,
    });
    for (const field of [
      '5G工业专网预计金额（万）',
      '格物工业互联网平台预计金额（万）',
      '工业大数据平台预计金额（万）',
      '万悟工业智能体平台预计金额（万）',
    ])
      await chooseImportOption(
        page,
        page.getByRole('combobox', { name: `映射：${field}`, exact: true }),
        '不映射',
      );
    await expect(
      page.getByRole('button', { name: '下一步：开始预检', exact: true }),
    ).toBeDisabled();
    await chooseImportOption(page, network, '网络化预计金额（万）');
    await chooseImportOption(page, gewu, '格物预计金额（万）');
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await page.getByRole('button', { name: '继续完成导入', exact: true }).click();
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await expect(page.getByRole('heading', { name: '第三步：预检与导入' })).toBeVisible();
    const task = await get<ImportTask>(request, ids.reporter, '/imports/task');
    expect(JSON.parse(task.batch!.rows[0].sourceCellsJson!)).not.toHaveProperty('三化类别');
    await page.screenshot({
      path: testInfo.outputPath('amount-derived-import.png'),
      fullPage: false,
    });
    const result = await finish(page, 1);
    const detail = await get<ProjectDetail>(request, ids.reporter, `/${result.rows[0].projectId}`);
    expect(detail.categoryAmounts.map((c) => c.categoryCode).sort()).toEqual(['GEWU', 'NETWORK']);
    expect(
      Number(detail.categoryAmounts.find((c) => c.categoryCode === 'NETWORK')!.expectedAmount),
    ).toBe(0);
  });

  test('导入字段与模板统一，项目创建和维护只保留备注', async ({ page, request }, testInfo) => {
    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);
    await page.getByRole('link', { name: /^(?:plus )?新建商机$/ }).click();
    const createDialog = page.getByRole('dialog', { name: /^新建商机/ });
    const product = createDialog.getByTestId('opportunity-create-industry-product');
    await product.click();
    const popup = await activeSelectDropdown(page, product.getByRole('combobox'));
    for (const label of [
      '能源版',
      '化工版',
      '电子版',
      '轻工版',
      '矿山版',
      '汽车版',
      '装备版',
      '其他',
    ])
      await expect(popup.getByTitle(label, { exact: true })).toBeAttached();
    await expect(popup.getByTitle('钢铁版', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(createDialog.getByText('是否标杆项目')).toHaveCount(0);
    await expect(page.getByText('其他项目资料（选填）', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('原始项目建设内容', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('产品推广内容', { exact: true })).toHaveCount(0);
    await expect(
      getAntdFormItem(page.getByRole('dialog', { name: /^新建商机/ }), '备注').locator('textarea'),
    ).toBeVisible();
    await closeOpenDialogs(page);
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await discardPriorImport(page);
    const { 项目负责人: omitted, ...legacy } = await sourceRow(request, `旧人员-${randomUUID()}`);
    void omitted;
    await upload(page, [
      {
        ...legacy,
        省分负责人: '旧省分人员',
        地市客户经理: '旧地市人员',
        产品单位支撑专家: '旧专家',
      },
    ]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：项目负责人', exact: true })),
    ).toHaveAttribute('data-import-value', '');
    await expect(
      page.getByRole('button', { name: '下一步：开始预检', exact: true }),
    ).toBeDisabled();
    await page.getByRole('button', { name: '上一步', exact: true }).click();
    await upload(page, [await sourceRow(request, `字段一致-${randomUUID()}`)]);
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
    for (const field of [
      '省分负责人',
      '地市客户经理',
      '产品单位支撑专家',
      '产品推广内容',
      '重要度',
      '支撑行业专家',
    ])
      await expect(page.getByRole('combobox', { name: `映射：${field}`, exact: true })).toHaveCount(
        0,
      );
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：客户需求', exact: true })),
    ).toHaveAttribute('data-import-value', '项目建设内容');
    await expect(
      page.getByRole('combobox', { name: '映射：拟招标月份', exact: true }),
    ).toBeAttached();
    const people = page.getByRole('combobox', { name: '映射：项目负责人', exact: true });
    await chooseImportOption(page, people, '不映射');
    await expect(
      page.getByRole('button', { name: '下一步：开始预检', exact: true }),
    ).toBeDisabled();
    await chooseImportOption(page, people, '项目负责人');
    for (const field of ['首条项目进展', '下一步动作']) {
      const mapping = page.getByRole('combobox', { name: `映射：${field}`, exact: true });
      await expect(importSelection(mapping)).toHaveAttribute('data-import-value', field);
      await chooseImportOption(page, mapping, '不映射');
      await expect(
        page.getByRole('button', { name: '下一步：开始预检', exact: true }),
      ).toBeEnabled();
      await chooseImportOption(page, mapping, field);
    }
    await page.screenshot({
      path: testInfo.outputPath('current-import-fields.png'),
      fullPage: false,
    });
    await page.getByRole('button', { name: '关闭Excel 商机导入', exact: true }).click();
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    await page.getByRole('button', { name: '从头导入', exact: true }).click();
    const created = await createProject(request, `备注维护-${randomUUID()}`);
    await page.goto(`/opportunities/${created.id}`);
    const modal = page.getByRole('dialog', { name: '商机详情', exact: true });
    await modal.getByRole('button', { name: '编辑普通信息', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '编辑商机普通信息', exact: true })).toHaveCount(
      0,
    );
    await expect(modal.getByLabel('原始项目建设内容', { exact: true })).toHaveCount(0);
    await expect(modal.getByLabel('产品推广内容', { exact: true })).toHaveCount(0);
    await modal.getByLabel('备注', { exact: true }).fill('保留备注的验证');
    await modal.getByRole('button', { name: '保存普通信息', exact: true }).click();
    await expect(modal.getByRole('button', { name: '编辑普通信息' })).toBeVisible();
    await expect(page.getByText('保留备注的验证', { exact: true })).toBeVisible();
  });

  test('直辖市地市须填写实际区县，预检修正可选择区县', async ({ page, request }, testInfo) => {
    const reference = await get<ReferenceData>(request, ids.admin, '/reference-data');
    const municipalities = reference.provinces.filter((province) => province.municipality);
    expect(municipalities.map((province) => province.name)).toEqual(
      expect.arrayContaining(['北京市', '天津市', '上海市', '重庆市']),
    );
    for (const [name, count] of Object.entries({
      北京市: 16,
      天津市: 16,
      上海市: 16,
      重庆市: 37,
    })) {
      const province = municipalities.find((item) => item.name === name)!;
      const cities = reference.cities.filter((city) => city.provinceId === province.id);
      expect(cities.filter((city) => !city.legacyMunicipalityCity)).toHaveLength(count);
      expect(cities.filter((city) => city.legacyMunicipalityCity)).toHaveLength(1);
    }

    const adminHeaders = { 'X-NDI-Actor-Id': ids.admin };
    const adminUrl = 'http://127.0.0.1:18080/api/v1/admin/users';
    const account = await request.post(adminUrl, {
      headers: adminHeaders,
      data: {
        account: {
          loginName: `137${randomInt(10000000, 100000000)}`,
          displayName: '直辖市验收接口人',
          roleCodes: ['INTERFACE_REVIEWER'],
        },
        password: 'District-E2e-2026!',
      },
    });
    expect(account.ok(), await account.text()).toBeTruthy();
    const reviewer = (await account.json()).data as { id: string; version: number };
    let version = reviewer.version;
    try {
      const [municipalityName, districtName, fullDistrictName] =
        testInfo.project.name === 'firefox'
          ? ['上海市', '浦东', '浦东新区']
          : testInfo.project.name === 'edge'
            ? ['天津市', '和平', '和平区']
            : ['北京市', '昌平', '昌平区'];
      const municipality = municipalities.find((province) => province.name === municipalityName)!;
      const assignment = await request.put(`${adminUrl}/${reviewer.id}/reviewer-provinces`, {
        headers: adminHeaders,
        data: { version: reviewer.version, provinceIds: [municipality.id] },
      });
      expect(assignment.ok(), await assignment.text()).toBeTruthy();
      const assigned = (await assignment.json()).data;
      version = assigned.version;
      expect(assigned.reviewerProvinceIds).toEqual([municipality.id]);
      const legacy = reference.cities.find(
        (city) => city.provinceId === municipality.id && city.legacyMunicipalityCity,
      )!;
      const rejected = await request.post('http://127.0.0.1:18080/api/v1/projects', {
        headers: { 'X-NDI-Actor-Id': reviewer.id },
        data: {
          provinceId: municipality.id,
          cityId: legacy.id,
          projectName: `直辖市创建校验-${randomUUID()}`,
          customerNeed: '验证实际区县',
          responsiblePersonNames: ['验收负责人'],
          totalAmount: '100',
          categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
          initialProgress: '已交流',
          nextAction: '跟进',
        },
      });
      expect(rejected.status()).toBe(400);
      expect((await rejected.json()).code).toBe('PROJECT_MUNICIPALITY_DISTRICT_REQUIRED');

      const row = await sourceRow(request, `直辖市区县-${randomUUID()}`);
      await page.goto('/opportunities');
      await chooseActor(page, reviewer.id);
      await page.getByRole('link', { name: /^(?:plus )?新建商机$/ }).click();
      const creation = page.getByRole('dialog', { name: /^新建商机/ });
      const district = getAntdFormItem(creation, '归属区县').getByRole('combobox');
      await district.click();
      const popup = page.locator('.ant-select-dropdown:visible');
      const active = popup.locator(
        '.ant-select-item-option-active .ant-select-item-option-content',
      );
      // The placeholder is separate from the 16 districts. Traverse the virtual list through wraparound.
      const expected = reference.cities
        .filter((city) => city.provinceId === municipality.id && !city.legacyMunicipalityCity)
        .map((city) => city.name);
      expect(expected).toHaveLength(16);
      await expect(active).toBeVisible();
      const first = await active.innerText();
      const seen: string[] = [];
      for (const _city of expected) {
        const current = await active.innerText();
        seen.push(current);
        await district.press('ArrowDown');
        await expect(active).not.toHaveText(current);
      }
      await expect(active).toHaveText(first);
      expect(seen.sort()).toEqual(expected.sort());
      expect(seen).not.toContain(municipalityName);
      await district.press('Escape');
      await expect(creation).toBeVisible();
      await closeOpenDialogs(page);
      await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
      await upload(page, [{ ...row, 省分: municipalityName, 地市: municipalityName }]);
      await preview(page);
      await expect(page.getByText('直辖市的地市字段须填写实际区县', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: '查看／修正第 3 行', exact: true }).click();
      const editor = page.getByRole('dialog', { name: '修正第 3 行', exact: true });
      const city = editor.getByRole('combobox', { name: '地市', exact: true });
      await chooseImportOption(page, city, districtName);
      await expect(importSelection(city)).toHaveAttribute('data-import-value', districtName);
      await city.click();
      await expect(page.getByRole('option', { name: municipalityName, exact: true })).toHaveCount(
        0,
      );
      await city.press('Escape');
      await editor.getByRole('button', { name: '保存并重新校验', exact: true }).click();
      await expect(editor).toHaveCount(0);
      await page.getByRole('checkbox', { name: '选择第 3 行', exact: true }).check();
      const result = await finish(page, 1);
      await page.getByRole('button', { name: '返回商机列表', exact: true }).click();
      await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
      await upload(page, [
        {
          ...row,
          项目名称: `旧表区县全称-${randomUUID()}`,
          省分: municipalityName,
          地市: fullDistrictName,
        },
      ]);
      await preview(page);
      const fullNameResult = await finish(page, 1);
      expect(fullNameResult.importedRows).toBe(1);
      const detail = await get<ProjectDetail>(request, reviewer.id, `/${result.rows[0].projectId}`);
      expect(detail.provinceId).toBe(municipality.id);
      const fullNameDetail = await get<ProjectDetail>(
        request,
        reviewer.id,
        `/${fullNameResult.rows[0].projectId}`,
      );
      expect(fullNameDetail.cityId).toBe(detail.cityId);
      expect(reference.cities.find((item) => item.id === detail.cityId)?.name).toBe(districtName);
    } finally {
      // Disabling this test's new reviewer also releases its province mapping.
      const disabled = await request.patch(`${adminUrl}/${reviewer.id}/enabled`, {
        headers: adminHeaders,
        data: { version, enabled: false },
      });
      expect(disabled.ok(), await disabled.text()).toBeTruthy();
      expect((await disabled.json()).data).toMatchObject({
        id: reviewer.id,
        enabled: false,
        reviewerProvinceIds: [],
      });
    }
  });

  test('预检失败原始数据可在确认导入前下载', async ({ page, request }) => {
    const row = await sourceRow(request, `原始数据导出-${randomUUID()}`);
    await enter(page);
    await upload(page, [
      { ...row, 项目阶段: '未知阶段', 自定义编号: '000007' },
      { ...row, 项目名称: `通过项目-${randomUUID()}`, 自定义编号: '000009' },
    ]);
    await preview(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出预检失败原始数据', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('商机导入预检失败原始数据.xlsx');
    await expect(page.getByRole('heading', { name: '第三步：预检与导入' })).toBeVisible();
    expect((await finish(page, 1)).importedRows).toBe(1);
  });
});

test.describe('lifecycle', () => {
  const timelines = new WeakMap<Page, object[]>();
  test.afterEach(async ({ page }, info) => {
    await info.attach('local-actor-timeline', {
      body: JSON.stringify(timelines.get(page) ?? [], null, 2),
      contentType: 'application/json',
    });
  });

  const reviewer = '55555555-5555-4555-8555-555555555555';
  const submittedLink = (page: Page) => page.getByRole('link', { name: '查看申请', exact: true });

  async function switchActor(page: Page, actor: string) {
    const destination = page.url();
    await closeOpenDialogs(page);
    if (await page.getByTestId('app-account-menu').isVisible())
      await accountAction(page, '切换测试账号');
    const belongsToActor = (response: import('@playwright/test').Response) =>
      response.request().headers()['x-ndi-actor-id'] === actor;
    const meReady = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/projects/me' && belongsToActor(response),
    );
    const referenceReady = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/projects/reference-data' &&
        belongsToActor(response),
    );
    const [me, reference] = await Promise.all([meReady, referenceReady, chooseActor(page, actor)]);
    expect(me.ok()).toBeTruthy();
    expect(reference.ok()).toBeTruthy();
    const current: { data: { id: string; displayName: string } } = await me.json();
    expect(current.data.id).toBe(actor);
    await expect(page.getByTestId('app-account-menu')).toHaveAttribute(
      'aria-label',
      `账号菜单 ${current.data.displayName}`,
    );
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem('ndi.local.actor')))
      .toBe(actor);
    await page.goto(destination);
    await expect(page.getByTestId('app-account-menu')).toHaveAttribute(
      'aria-label',
      `账号菜单 ${current.data.displayName}`,
    );
    await expect(page.getByRole('heading', { name: '选择账号', exact: true })).toHaveCount(0);
  }

  async function approve(page: Page, actor: string) {
    await submittedLink(page).click();
    await expect(page).toHaveURL(/\/approvals\/[0-9a-f-]{36}$/);
    await switchActor(page, actor);
    await page.getByRole('button', { name: '审批通过', exact: true }).click();
    await expect(page.getByText('审批已通过，项目正式数据已更新。', { exact: true })).toBeVisible();
    await switchActor(page, ids.reporter);
  }

  test('浏览器创建、材料上传、推进、转签、多合同及回退与终止只读', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    const timeline: object[] = [];
    const started = Date.now();
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (/\/(me|reference-data)$/.test(path))
        timeline.push({
          ms: Date.now() - started,
          event: 'request',
          path,
          actor: request.headers()['x-ndi-actor-id'],
        });
    });
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname;
      if (/\/(me|reference-data)$/.test(path) || response.status() === 401)
        timeline.push({
          ms: Date.now() - started,
          event: 'response',
          path,
          status: response.status(),
          actor: response.request().headers()['x-ndi-actor-id'],
        });
    });
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame())
        timeline.push({
          ms: Date.now() - started,
          event: 'navigation',
          path: new URL(frame.url()).pathname,
        });
    });
    await page.exposeFunction('recordLocalDrawerMount', (mounted: boolean, path: string) => {
      timeline.push({ ms: Date.now() - started, event: 'drawer-mount', mounted, path });
    });
    await page.addInitScript(() => {
      let previous = false;
      new MutationObserver(() => {
        const mounted = document.querySelector('[data-testid="project-detail-drawer"]') !== null;
        if (mounted === previous) return;
        previous = mounted;
        const record: unknown = Reflect.get(window, 'recordLocalDrawerMount');
        if (typeof record === 'function') void record(mounted, location.pathname);
      }).observe(document, { childList: true, subtree: true });
    });
    timelines.set(page, timeline);
    const name = `闭环-${randomUUID()}`;
    await page.goto('/opportunities/new');
    await chooseActor(page, ids.reporter);

    const createPage = page.getByTestId('create-project-page');
    await expect(createPage).toBeVisible();
    await getAntdFormItem(createPage, '商机名称').locator('input').fill(name);
    await getAntdFormItem(createPage, '客户名称').locator('input').fill(name);
    await selectAntdOption(
      page,
      getAntdFormItem(createPage, '所属行业').locator('.ant-select'),
      '装备',
    );
    await getAntdFormItem(createPage, '预计总金额（万元）').locator('input').fill('100');
    await getAntdFormItem(createPage, '客户需求').locator('textarea').fill('验证完整项目生命周期');
    await getAntdFormItem(createPage, '商机负责人')
      .locator('textarea')
      .fill('闭环验收经理；演示省分负责人');
    await createPage.getByRole('checkbox', { name: '5G工业专网', exact: true }).check();
    await getAntdFormItem(createPage, '预计金额（万元）').locator('input').fill('50');
    await getAntdFormItem(createPage, '商机进展').locator('textarea').fill('客户需求已明确');
    await getAntdFormItem(createPage, '下一步动作').locator('textarea').fill('提交客户交流方案');
    await page
      .getByRole('dialog', { name: /^新建商机/ })
      .getByRole('button', { name: '创建商机', exact: true })
      .click();

    await expect(page).toHaveURL(/\/opportunities\/[0-9a-f-]{36}$/);
    const drawer = page.getByTestId('project-detail-drawer');
    await expect(drawer).toBeVisible();
    await expect(
      drawer
        .locator('.ant-descriptions-item-label')
        .filter({ hasText: '协作省份' })
        .locator('xpath=following-sibling::*[1]'),
    ).toContainText(/—|-/);

    const projectId = page.url().split('/').at(-1)!;
    const detail = () =>
      get<{
        currentStageCode: string;
        contractNo: string | null;
        signedAmount: number | null;
        linkedProjects: { refNo: string; contractAmount: number }[];
      }>(request, ids.reporter, `/${projectId}`);

    async function advance(target: string, purpose: string, upload = true) {
      const activeDrawer = page.getByTestId('project-detail-drawer');
      await expect(activeDrawer).toBeVisible();
      await expect(activeDrawer).toContainText(name);
      timeline.push({
        ms: Date.now() - started,
        event: 'drawer-ready',
        target,
        path: new URL(page.url()).pathname,
        actor: await page.evaluate(() => sessionStorage.getItem('ndi.local.actor')),
      });

      if (purpose && upload) {
        await activeDrawer.getByRole('tab', { name: '商机资料', exact: true }).click();
        const purposeLabel = purpose === 'CUSTOMER_SOLUTION' ? '客户侧交流方案' : '中标通知书';
        await selectAntdOption(page, '资料用途', purposeLabel, { scope: activeDrawer });
        await setAntdUploadFiles(activeDrawer, {
          name: `${purpose}.pdf`,
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.7\n隔离验收材料\n%%EOF'),
        });
        await activeDrawer.getByRole('button', { name: '上传资料', exact: true }).click();
        await expect(
          activeDrawer.getByText('资料上传完成，可用于阶段推进。').first(),
        ).toBeVisible();
      }

      const converting = target === 'CONVERTED';
      await page
        .getByRole('dialog', { name: '商机详情', exact: true })
        .getByRole('button', { name: converting ? '转正式项目' : '发起阶段推进', exact: true })
        .click();
      const stageModal = page.locator('.ant-modal-wrap:visible [role="dialog"]').last();
      await expect(stageModal).toBeVisible();

      // Select first available reviewer in 指定审批人
      const approverSelect = getAntdFormItem(stageModal, '指定审批人').locator('.ant-select');
      await approverSelect.click();
      const firstOption = page
        .locator('.ant-select-dropdown:visible .ant-select-item-option')
        .first();
      await expect(firstOption).toBeVisible();
      await firstOption.click();

      if (target === 'BIDDING') {
        await fillAntdDatePicker(
          page,
          stageModal.getByLabel('拟招标月份', { exact: true }),
          '2026-01',
        );
      }
      if (purpose && (upload || converting)) {
        const label = purpose === 'CUSTOMER_SOLUTION' ? '客户侧交流方案' : '中标通知书';
        await selectAntdOption(
          page,
          getAntdFormItem(stageModal, label).locator('.ant-select'),
          `${purpose}.pdf`,
        );
      }
      if (converting) {
        await stageModal.getByTestId('conversion-number-input').fill(`YW-${randomUUID()}`);
        await getAntdFormItem(stageModal, '签约项目来源组织').locator('input').fill('商机验收来源');
        await getAntdFormItem(stageModal, /^合同签约总金额/)
          .locator('input')
          .fill('80');
      }

      const before = await detail();
      const submitted = page.waitForResponse(
        (response) =>
          response.url().endsWith(converting ? '/convert-to-project' : '/stage-advancements') &&
          response.request().method() === 'POST',
      );
      await stageModal
        .getByRole('button', {
          name: converting ? '提交转正式项目审批' : '提交阶段推进申请',
          exact: true,
        })
        .click();
      const response = await submitted;
      expect(response.ok(), await response.text()).toBeTruthy();
      const application = (await response.json()).data;
      await expect(submittedLink(page)).toHaveAttribute(
        'href',
        `/approvals/${converting ? application.approvalId : application.id}`,
      );
      expect((await detail()).currentStageCode).toBe(before.currentStageCode);
      await approve(page, reviewer);
      expect((await detail()).currentStageCode).toBe(target);
      await page.goto(`/opportunities/${projectId}`);
    }

    await advance('BIDDING', 'CUSTOMER_SOLUTION', false);
    await advance('CONVERTED', 'AWARD_NOTICE');

    async function changeStage(targetLabel: string) {
      await page.getByRole('button', { name: '发起重大变更', exact: true }).click();
      const form = page.getByRole('form', { name: '重大变更申请', exact: true });
      await expect(form).toBeVisible();
      await form.getByRole('checkbox', { name: '变更项目名称', exact: true }).uncheck();
      await form.getByRole('checkbox', { name: '变更项目阶段', exact: true }).check();
      await selectAntdOption(
        page,
        getAntdFormItem(form, /^调整后项目阶段/).locator('.ant-select'),
        targetLabel,
      );
      await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
      const approverSelect = getAntdFormItem(form, '重大变更审批人').locator('.ant-select');
      await approverSelect.click();
      const approverOption = page
        .locator('.ant-select-dropdown:visible')
        .last()
        .locator('.ant-select-item-option')
        .first();
      await expect(approverOption).toBeVisible();
      await approverOption.click();
      await getAntdFormItem(form, '变更原因').locator('textarea').fill('隔离验收阶段边界');
      await page
        .getByRole('dialog', { name: '重大变更申请', exact: true })
        .getByRole('button', { name: '提交重大变更申请', exact: true })
        .click();
      await approve(page, ids.leader);
      await page.goto(`/opportunities/${projectId}`);
    }

    expect((await detail()).linkedProjects).toMatchObject([{ contractAmount: 80 }]);
    await changeStage('招投标');
    expect(await detail()).toMatchObject({
      currentStageCode: 'BIDDING',
      contractNo: null,
      signedAmount: null,
    });
    await advance('CONVERTED', 'AWARD_NOTICE', false);

    const contracted = await detail();
    expect(new Set(contracted.linkedProjects.map((row) => row.refNo)).size).toBe(2);
    await expect(drawer.getByRole('link', { name: /合同编号/ })).toHaveCount(2);
    await changeStage('已终止');
    expect(await detail()).toMatchObject({
      currentStageCode: 'TERMINATED',
      contractNo: contracted.contractNo,
      signedAmount: null,
      linkedProjects: contracted.linkedProjects,
    });

    const termDrawer = page.getByTestId('project-detail-drawer');
    await expect(termDrawer.getByText('项目已终止，历史进展只读。', { exact: true })).toBeVisible();
    await expect(termDrawer.getByRole('button', { name: '追加进展', exact: true })).toHaveCount(0);
    await expect(termDrawer.getByRole('button', { name: '上传资料', exact: true })).toHaveCount(0);
    await expect(termDrawer.getByRole('form', { name: '重大变更申请', exact: true })).toHaveCount(
      0,
    );

    await termDrawer.getByRole('tab', { name: '审批与意见', exact: true }).click();
    await expect(getAntdTableRows(termDrawer).first()).toBeVisible();
    await expect(termDrawer).toContainText('已通过');
    await assertDesktopLayoutHealth(page, {
      checkPagination: false,
      checkFixedRightActions: false,
    });
    await page.screenshot({
      path: testInfo.outputPath('lifecycle-terminated.png'),
      fullPage: true,
    });
  });

  test('五类导入深链接只有一个浮窗且关闭回对应列表', async ({ page }) => {
    await page.goto('/opportunities');
    await chooseActor(page, ids.admin);
    for (const list of [
      '/opportunities',
      '/projects',
      '/revenue',
      '/scheduling',
      '/capability/gewu-devices',
    ]) {
      await page.goto(list + '/import');
      const modal = page.locator('.ant-modal-wrap:visible [role="dialog"]');
      await expect(modal).toHaveCount(1);
      await expect(modal.locator('[aria-busy="true"]')).toHaveCount(0);
      await closeAllOverlays(page);
      await expect(page).toHaveURL(new RegExp(list + '$'));
      await expect(page.locator('.ant-modal-wrap:visible')).toHaveCount(0);
    }
  });
});

async function setDashboardRange(page: Page, from: string, to: string) {
  await page.getByTitle('切换全局统计月份区间').click();
  const form = page.getByRole('form', { name: '经营总览时间筛选', exact: true });
  await pickMonth(form.getByLabel('所属月份起始', { exact: true }), from);
  await pickMonth(form.getByLabel('所属月份结束', { exact: true }), to);
  const [response] = await Promise.all([
    page.waitForResponse((r) => {
      const { pathname, searchParams: q } = new URL(r.url());
      return (
        pathname.endsWith('/workbench/dashboard') &&
        q.get('part') === 'TREND' &&
        q.get('from') === from &&
        q.get('to') === to
      );
    }),
    form.getByRole('button', { name: '应用月份范围', exact: true }).click(),
  ]);
  await expect(page.getByTitle('切换全局统计月份区间')).toHaveText(from + ' 至 ' + to);
  return response;
}

type MapResult = {
  level: string;
  month: string | null;
  attributionFrom: string | null;
  attributionTo: string | null;
  includeTerminated: boolean;
  stageCodes: string[];
  regions: {
    id: string;
    name: string;
    projectCount: number;
    expectedAmount: number;
    categoryTotals: { network: number };
  }[];
};

test.describe('map-attribution-range', () => {
  test('地图所属月份与总览同口径，全国图固定，地市查询保留区间且空区间不读取月末快照', async ({
    page,
    request,
  }, testInfo) => {
    await createProject(request, `区间地图-${randomUUID()}`);
    const current = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date());
    const expected = await get<{ projectCount: number; totalExpectedAmount: number }>(
      request,
      ids.leader,
      `/workbench/attribution?from=${current}&to=${current}`,
    );
    const regions = (from: string, to: string, provinceId = '') =>
      get<MapResult>(
        request,
        ids.admin,
        `/workbench/map?from=${from}&to=${to}` + (provinceId ? '&provinceId=' + provinceId : ''),
      );
    const national = await regions(current, current);
    expect(national.regions.find((r) => r.id === ids.province)).toMatchObject({
      name: '本地演示省',
      projectCount: expected.projectCount,
      expectedAmount: expected.totalExpectedAmount,
    });
    expect(await regions(current, current, ids.province)).toMatchObject({
      level: 'PROVINCE',
      attributionFrom: current,
      attributionTo: current,
      month: null,
    });
    const empty = await regions('1999-01', '1999-02', ids.province);
    expect(empty).toMatchObject({
      month: null,
      attributionFrom: '1999-01',
      attributionTo: '1999-02',
    });
    expect(empty.regions.find((r) => r.id === ids.city)).toMatchObject({
      name: '本地演示市',
      projectCount: 0,
      expectedAmount: 0,
    });
    await mountAnalysis(page);
    await chooseActor(page, ids.admin);
    expect((await setDashboardRange(page, current, current)).ok()).toBeTruthy();
    const rank = page.getByTestId('dashboard-ranking');
    await expect(
      rank.getByTitle(
        `本地演示省：${expected.projectCount} 个 / ${formatWan(expected.totalExpectedAmount)} 万元`,
        { exact: true },
      ),
    ).toBeVisible();
    const map = page.getByTestId('dashboard-map');
    await map.getByRole('group', { name: '省分商机分布地图' }).click();
    await expect(page.getByTitle('切换全局统计月份区间')).toHaveText(current + ' 至 ' + current);
    await expect(map.getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '地市统计' })).toHaveCount(0);
    expect((await setDashboardRange(page, '1999-01', '1999-02')).ok()).toBeTruthy();
    await expect(
      page.getByTestId('dashboard-kpi').first().getByTestId('reading').first(),
    ).toHaveText('0个');
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await map.screenshot({ path: testInfo.outputPath('map-attribution-range.png') });
  });
});

test.describe('map-stage-filter', () => {
  test('地图阶段组合筛选、终止联动及历史金额不受当前主档影响', async ({
    page,
    request,
  }, testInfo) => {
    const month = '2020-01';
    const check = async (stages: string[], projectCount: number, expectedAmount: number) => {
      const includeTerminated = stages.includes('TERMINATED');
      const params = new URLSearchParams({ month, includeTerminated: String(includeTerminated) });
      stages.forEach((stage) => params.append('stage', stage));
      const result = await get<MapResult>(request, ids.leader, '/workbench/map?' + params);
      expect(result.includeTerminated).toBe(includeTerminated);
      expect(result.stageCodes.sort()).toEqual([...stages].sort());
      expect(
        result.regions.filter(
          (r) => r.projectCount === projectCount && r.expectedAmount === expectedAmount,
        ),
      ).toHaveLength(1);
      return result.regions.find((r) => r.id === ids.city);
    };
    const pair = ['SOLUTION_EXCHANGE', 'BIDDING'];
    await check([], 2, 300);
    await check(['SOLUTION_EXCHANGE'], 1, 100);
    await check(pair, 2, 300);
    await check([...pair, 'TERMINATED'], 3, 600);
    expect((await check(pair, 2, 300))?.categoryTotals.network).toBe(60);
    await mountAnalysis(page);
    await chooseActor(page, ids.leader);
    const response = await setDashboardRange(page, month, month);
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).data.trend[0].source).toBe('SNAPSHOT');
    const terminated = page.getByRole('tab', { name: '已终止', exact: true });
    await terminated.click();
    await page.getByTitle('切换全局统计月份区间').click();
    const checkbox = page.getByRole('checkbox', { name: '含已终止商机' });
    await expect(checkbox).toBeChecked();
    await expect(checkbox).toBeDisabled();
    await page.getByTitle('切换全局统计月份区间').click();
    await page.getByRole('tab', { name: '全部', exact: true }).click();
    await expect(terminated).toHaveAttribute('aria-selected', 'false');
    await page.getByTitle('切换全局统计月份区间').click();
    await expect(checkbox).not.toBeChecked();
    await page.getByTitle('切换全局统计月份区间').click();
    const map = page.getByRole('region', { name: '区域经营分布', exact: true });
    await selectAntdOption(
      page,
      map.getByRole('combobox', { name: '产品', exact: true }),
      '5G工业专网',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await map.screenshot({ path: testInfo.outputPath('map-stage-combination.png') });
  });
});

test.describe('project-dates', () => {
  test('商机日期范围校验、空结果、恢复当前日期与真实 CSV 下载', async ({
    page,
    request,
  }, testInfo) => {
    const name = `日期-${randomUUID()}`;
    const project = await createProject(request, name);
    const detail = await get<{ opportunityDate: string }>(request, ids.reporter, `/${project.id}`);
    expect(detail.opportunityDate).toBeTruthy();
    const day = new Date(detail.opportunityDate).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Shanghai',
    });
    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);

    const filters = page.getByTestId('projects-filter-form');
    await filters.getByLabel('商机名称', { exact: true }).fill(name);
    await filters.getByRole('button', { name: '展开', exact: true }).click();

    const rangeContainer = filters.locator('.ant-picker-range').first();
    await expect(rangeContainer).toBeVisible();
    const start = rangeContainer.locator('input').nth(0);
    const end = rangeContainer.locator('input').nth(1);

    async function chooseDay(date: string) {
      await expect(filters).toBeVisible();
      const expand = filters.getByRole('button', { name: '展开', exact: true });
      if (await expand.isVisible()) await expand.click();
      await rangeContainer.hover();
      const clear = rangeContainer.locator('.ant-picker-clear');
      if (await clear.isVisible()) await clear.click();
      await start.click();
      await start.fill(date);
      const dayCell = page.locator(
        `.ant-picker-dropdown:visible td.ant-picker-cell-in-view[title="${date}"]`,
      );
      await dayCell.click();
      await dayCell.click();
      await expect(start).toHaveValue(date);
      await expect(end).toHaveValue(date);
    }
    // Empty result for future date range
    await chooseDay('2030-12-01');
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(getAntdTableRows(getLedgerTable(page))).toHaveCount(0);

    // Matching result for actual opportunity date
    await chooseDay(day);
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.getByTestId(`project-detail-${project.id}`)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: '商机日期', exact: true })).toHaveCount(0);

    const submitted = page.waitForResponse(
      (response) => response.url().endsWith('/exports') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '导出', exact: true }).click();
    await page.getByRole('radio', { name: 'CSV (.csv)', exact: true }).check();
    await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
    const response = await submitted;
    expect(response.ok(), await response.text()).toBeTruthy();
    expect(response.request().postDataJSON()).toMatchObject({
      opportunityDateStart: day,
      opportunityDateEnd: day,
    });

    await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: '下载 CSV', exact: true }).click();
    const download = await downloading;
    expect(await download.failure()).toBeNull();
    const csv = await readFile((await download.path())!, 'utf8');
    expect(csv).toContain(name);
    expect(csv.trim().split(/\r?\n/)).toHaveLength(2);

    await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
    await expect(page).not.toHaveURL(/opportunityDateStart=/);
    const expand = filters.getByRole('button', { name: '展开', exact: true });
    if (await expand.isVisible()) await expand.click();
    await expect(start).toHaveValue('');
    await expect(end).toHaveValue('');
    await assertDesktopLayoutHealth(page);
    await page.screenshot({ path: testInfo.outputPath('project-dates.png'), fullPage: true });
  });
});

test.describe('project-filters', () => {
  test('高级筛选与真实 CSV 导出保持一致，重置后恢复其他项目', async ({
    page,
    request,
  }, testInfo) => {
    const prefix = `筛选-${randomUUID()}`;
    async function create(suffix: string, subject: string) {
      return post<{ id: string }>(request, ids.reporter, '', {
        provinceId: ids.province,
        cityId: ids.city,
        projectName: `${prefix}-${suffix}`,
        customerName: '筛选验收客户',
        industryCode: 'P07',
        customerNeed: '高级筛选及导出验收',
        totalAmount: '100',
        provinceLeaderUserId: ids.leader,
        cityAccountManagerName: '客户%_经理',
        categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
        initialProgress: '开始交流',
        nextAction: '核对预算',
        confirmNew: true,
        duplicateReason: '隔离验收项目',
        signingSubjectCode: subject,
        productSupportExpertNames: ['架构%_专家甲', '架构%_专家乙'],
      });
    }
    const targetProject = await create('目标', 'DS_SIGN');
    const otherProject = await create('其他', 'PROVINCE_SIGN');
    const terminated = await create('已结束', 'DS_SIGN');
    const approval = await post<{ id: string }>(
      request,
      ids.reporter,
      `/${terminated.id}/major-changes`,
      {
        changeType: 'TERMINATE',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: '验收项目列表终止项目筛选',
      },
    );
    await post(request, ids.leader, `/approvals/${approval.id}/decision`, {
      approved: true,
      opinion: '同意终止',
    });

    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);
    const filters = page.getByTestId('projects-filter-form');
    const ledger = getLedgerTable(page);
    await filters.getByLabel('商机名称', { exact: true }).fill(prefix);
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(getAntdTableRows(ledger)).toHaveCount(2);
    await expect(getAntdTableRow(ledger, prefix + '-已结束')).toHaveCount(0);
    await page.getByText('全部阶段', { exact: true }).last().click();
    await expect(page).toHaveURL((url) => url.searchParams.get('stageMode') === 'all');
    await expect(getAntdTableRows(ledger)).toHaveCount(3);
    await expect(getAntdTableRow(ledger, prefix + '-已结束')).toContainText('已终止');
    await expect(page.getByRole('checkbox', { name: '含已终止项目', exact: true })).toHaveCount(0);

    await selectAntdMultiOptions(page, '当前阶段', ['方案交流'], { scope: filters });
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(getAntdTableRows(ledger)).toHaveCount(2);

    await selectAntdMultiOptions(page, '当前阶段', [], { clear: true, scope: filters });
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(getAntdTableRows(ledger)).toHaveCount(3);

    // Expand collapsed FilterForm fields to access 商机负责人
    await filters.getByRole('button', { name: '展开', exact: true }).click();
    await selectAntdMultiOptions(page, '签约主体', ['数科签约'], { scope: filters });
    await filters.getByLabel('商机负责人', { exact: true }).fill('%_专家');
    await filters.getByLabel('商机名称', { exact: true }).fill(prefix);
    await filters.getByRole('button', { name: '查询', exact: true }).click();
    await expect(getAntdTableRows(ledger)).toHaveCount(2);
    await expect(page.getByTestId(`project-detail-${targetProject.id}`)).toBeVisible();
    await expect(page.getByTestId(`project-detail-${otherProject.id}`)).toHaveCount(0);

    const submitted = page.waitForResponse(
      (response) => response.url().endsWith('/exports') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '导出', exact: true }).click();
    await page.getByRole('radio', { name: 'CSV (.csv)', exact: true }).check();
    await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
    const response = await submitted;
    expect(response.ok(), await response.text()).toBeTruthy();
    expect(response.request().postDataJSON()).not.toHaveProperty('stage');
    expect(response.request().postDataJSON()).not.toHaveProperty('cityId');
    expect(response.request().postDataJSON()).toHaveProperty('includeTerminated', true);
    expect(response.request().postDataJSON()).toMatchObject({
      stageMode: 'all',
      signingSubjectCodes: ['DS_SIGN'],
      responsiblePersonName: '%_专家',
      projectName: prefix,
    });

    await expect(page.getByText(/^导出任务：COMPLETED/)).toBeVisible({ timeout: 20_000 });
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: '下载 CSV', exact: true }).click();
    const download = await downloading;
    expect(await download.failure()).toBeNull();
    const csv = await readFile((await download.path())!, 'utf8');
    expect(csv).toContain(`${prefix}-目标`);
    expect(csv).not.toContain(`${prefix}-其他`);
    expect(csv).toContain(`${prefix}-已结束`);
    expect(csv.trim().split(/\r?\n/)).toHaveLength(3);

    await filters.getByRole('button', { name: '重置筛选', exact: true }).click();
    await expect(page.getByRole('button', { name: '下载 CSV', exact: true })).toHaveCount(0);
    const expand = filters.getByRole('button', { name: '展开', exact: true });
    if (await expand.isVisible()) await expand.click();
    await expect(filters.getByLabel('商机负责人', { exact: true })).toHaveValue('');
    await expect(page.getByTestId(`project-detail-${otherProject.id}`)).toBeVisible();

    // Verify skip link doesn't obstruct inputs and layout is healthy
    expect(
      await page
        .getByRole('link', { name: '跳到主内容', exact: true })
        .evaluate((element) => element.getBoundingClientRect().bottom),
    ).toBeLessThanOrEqual(0);
    await assertDesktopLayoutHealth(page);
    await page.screenshot({
      path: testInfo.outputPath('advanced-project-filters.png'),
      fullPage: true,
    });
  });
});

test.describe('project-list-summary', () => {
  test('项目列表展示归属、类别、签约主体、负责人和唯一所属月份，表格可键盘横向滚动', async ({
    page,
    request,
  }, testInfo) => {
    const name = `清单摘要-${randomUUID()}`;
    const project = await post<{
      id: string;
      attributionMonth: string;
      provinceLeaderName: string;
    }>(request, ids.reporter, '', {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: name,
      customerName: '清单客户',
      industryCode: 'P07',
      industryProduct: '能源版',
      coCreationBenchmark: true,
      customerNeed: '验证清单摘要',
      totalAmount: 100,
      provinceLeaderUserId: ids.leader,
      cityAccountManagerName: '客户经理',
      signingSubjectCode: 'DS_SIGN',
      categoryAmounts: [
        { categoryCode: 'NETWORK', expectedAmount: 60 },
        { categoryCode: 'GEWU', expectedAmount: 30 },
      ],
      initialProgress: '首次沟通',
      nextAction: '继续跟进',
      confirmNew: true,
      duplicateReason: '独立清单验收',
    });
    expect(project.provinceLeaderName).toBe('演示省分负责人');
    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);
    await page
      .getByTestId('projects-filter-form')
      .getByLabel('商机名称', { exact: true })
      .fill(name);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    const table = page.getByRole('table', { name: '商机清单', exact: true });
    const row = table.getByRole('row').filter({ hasText: name });
    await expect(row).toHaveCount(1);
    for (const text of [
      '本地演示省',
      '本地演示市',
      '能源版',
      '数科签约',
      '演示省分负责人',
      project.attributionMonth.slice(0, 7),
    ]) {
      await expect(row).toContainText(text);
    }
    await expect(row.locator('[data-column-id="category"]')).toHaveText(/^(5G、格物|格物、5G)$/);
    const scroller = page
      .getByRole('region', { name: '商机清单表格，可横向滚动', exact: true })
      .locator('.ant-table-content, .ant-table-body')
      .first();
    await scroller.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({
      path: testInfo.outputPath('project-list-summary.png'),
      fullPage: true,
    });
  });
});

test.describe('project-list-viewport', () => {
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
        '/capability/gewu-devices',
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
});

test.describe('project-region-filters', () => {
  test('项目筛选支持多省单省多市，清空无效地市并恢复 URL', async ({ page }) => {
    await page.goto('/opportunities');
    await chooseActor(page, ids.admin);
    const form = page.getByTestId('projects-filter-form');
    const expand = async () => {
      const toggle = form.getByRole('button', { name: '展开', exact: true });
      await expect(form).toBeVisible();
      if (await toggle.isVisible()) await toggle.click();
    };
    await expand();
    const province = form.getByLabel('归属省分', { exact: true });
    const city = form.getByLabel('归属地市', { exact: true });
    await expect(city).toBeDisabled();
    await expect(page.getByPlaceholder('输入商机编号')).toBeVisible();
    async function toggleOption(input: typeof city, name: string, enabled = true) {
      await input.fill(name);
      const popup = await activeSelectDropdown(page, input);
      const option = popup.getByTitle(name, { exact: true });
      await option.click();
      await expect(popup).toBeVisible();
      await input.fill(name);
      if (enabled) await expect(option).toHaveClass(/ant-select-item-option-selected/);
      else await expect(option).not.toHaveClass(/ant-select-item-option-selected/);
      await input.fill('');
    }
    await province.click();
    await toggleOption(province, '广东省');
    await province.press('Escape');
    await city.click();
    await toggleOption(city, '广州市');
    await toggleOption(city, '深圳市');
    await city.press('Escape');
    await form.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page).toHaveURL((url) => url.searchParams.getAll('cityIds').length === 2);
    await page.reload();
    await expand();
    await city.click();
    for (const name of ['广州市', '深圳市']) {
      await city.fill(name);
      await expect(
        (await activeSelectDropdown(page, city)).getByTitle(name, { exact: true }),
      ).toHaveClass(/ant-select-item-option-selected/);
    }
    await city.press('Escape');
    await province.click();
    await toggleOption(province, '江西省');
    await province.press('Escape');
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
    await page.getByRole('button', { name: '导出', exact: true }).click();
    await page.getByRole('radio', { name: 'CSV (.csv)', exact: true }).check();
    await page.getByRole('button', { name: '生成导出文件', exact: true }).click();
    const exportResponse = await exporting;
    expect(exportResponse.ok(), await exportResponse.text()).toBeTruthy();
    const exportBody = exportResponse.request().postDataJSON();
    expect(exportBody.provinceIds).toHaveLength(2);
    expect(exportBody).not.toHaveProperty('cityIds');
    await closeAllOverlays(page);
    await expand();
    await province.click();
    await toggleOption(province, '广东省', false);
    await province.press('Escape');
    await city.click();
    const cities = await activeSelectDropdown(page, city);
    await expect(cities.locator('.ant-select-item-option-selected')).toHaveCount(0);
    await city.fill('广州市');
    await expect(cities.getByTitle('广州市', { exact: true })).toHaveCount(0);
    await expect(cities.locator('.ant-empty')).toBeVisible();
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
      await assertStageReachable(page, 'project-dashboard');
      const last = rank.locator('.ndi-ck-rank-item').last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      await expect(last.locator('.ndi-ck-medal')).toBeInViewport();
      expect(await rank.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBeTruthy();
    }
  });
});

test.describe('project-ui-layout', () => {
  const nationalBoundary = JSON.parse(
    readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
  );

  // 简化后的公开行政边界仅用于地图交互验收，不提供业务统计。
  test('全国地图仅悬停显示省名、陆地边界与三地静默，99.4%样本按金额排行且禁止下钻', async ({
    page,
  }, testInfo) => {
    await page.route('**/workbench/map/boundaries/100000', (route) =>
      route.fulfill({ json: nationalBoundary }),
    );
    await page.route('**/workbench/dashboard?*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data.current.totalAmount = 1000;
      body.data.provinces = [
        {
          id: 'guangdong',
          adcode: '440000',
          name: '广东省',
          cities: [],
          summary: { ...body.data.current, totalAmount: 994 },
        },
        {
          id: 'zhejiang',
          adcode: '330000',
          name: '浙江省',
          cities: [],
          summary: { ...body.data.current, totalAmount: 6 },
        },
      ];
      for (const { properties } of nationalBoundary.features) {
        const code = String(properties.adcode);
        if (
          !/^\d{6}$/.test(code) ||
          ['710000', '810000', '820000', '440000', '330000'].includes(code)
        )
          continue;
        body.data.provinces.push({
          id: code,
          adcode: code,
          name: properties.name,
          cities: [],
          summary: { ...body.data.current, totalAmount: 0 },
        });
      }
      await route.fulfill({ json: body });
    });
    await page.goto('/workbench');
    await chooseActor(page, ids.admin);
    const map = page.getByTestId('dashboard-map');
    const canvas = map.getByRole('group', { name: '省分商机分布地图' });
    const rank = page.getByTestId('dashboard-ranking');
    const rows = rank.locator('.ndi-ck-rank-item');
    await expect(rows).toHaveCount(31);
    await expect(rank.locator('.ndi-ck-bar-track')).toHaveCount(31);
    const state = await inspectChart(canvas);
    const mainland = nationalBoundary.features.filter(
      (f: { properties: { adcode: number | string } }) => f.properties.adcode !== '100000_JD',
    );
    expect(mainland).toHaveLength(34);
    const provinceNames = mainland.map(
      ({ properties: { name } }: { properties: { name: string } }) =>
        name.replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/, ''),
    );
    const labels = canvas
      .locator('svg text:visible')
      .filter({ hasText: new RegExp(provinceNames.join('|')) });
    const tooltip = canvas.locator('div').filter({ hasText: /^广东省$/ });
    await page.mouse.move(0, 0);
    await expect(labels).toHaveCount(0);
    await expect(tooltip).toBeHidden();
    await verifyRoam(page, canvas);
    expect(state.geo).toEqual({
      type: 'FeatureCollection',
      features: mainland.map(
        (feature: { geometry: { type: string; coordinates: number[][][][] } }) => {
          const { geometry } = feature;
          if (geometry.type !== 'MultiPolygon') return feature;
          return {
            ...feature,
            geometry: {
              ...geometry,
              coordinates: geometry.coordinates.filter((poly) =>
                poly[0].some((point) => point[1] >= 18),
              ),
            },
          };
        },
      ),
    });
    await expect(map.getByText('南海诸岛', { exact: true })).toBeVisible();
    expect(state.data).toHaveLength(34);
    for (const feature of mainland) {
      const { name, adcode } = feature.properties;
      const silent = ['710000', '810000', '820000'].includes(String(adcode));
      expect(state.data).toContainEqual(
        expect.objectContaining({
          name,
          emphasis: expect.objectContaining({ disabled: silent }),
          tooltip: expect.objectContaining({ show: !silent }),
          select: expect.objectContaining({ disabled: true }),
        }),
      );
      if (!silent) await expect(rank.getByTitle(new RegExp('^' + name + '：'))).toBeVisible();
    }
    const point = (coords: number[]) =>
      canvas.evaluate(async (el, coordinates) => {
        const url = '/e2e/support/chartProbe.ts';
        const probe: typeof import('./support/chartProbe') = await import(url);
        return probe.mapPoint(el as HTMLElement, coordinates);
      }, coords);
    const readout = map.getByTestId('dashboard-map-readout');
    for (const coords of [
      [120.96, 23.69],
      [114.17, 22.32],
      [113.55, 22.19],
    ]) {
      const target = await point(coords);
      const before = await readout.innerText();
      await page.mouse.move(target.x, target.y);
      await page.mouse.click(target.x, target.y);
      await expect(readout).toHaveText(before);
      await expect(page.getByRole('button', { name: '返回全国' })).toHaveCount(0);
    }
    const row = rows.first();
    await expect(row.locator('.ndi-ck-rank-name')).toHaveText('广东');
    await expect(row).toContainText('994.00万元');
    await expect(rows.nth(1)).toContainText('6.00万元');
    const widths = await rank
      .locator('.ndi-ck-bar-track > div')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).style.width));
    expect(widths).toEqual(['100%', ...Array(30).fill('3%')]);
    const guangdong = await point([113.264385, 23.129112]);
    await page.mouse.move(guangdong.x, guangdong.y);
    await expect(labels).toHaveText(['广东省']);
    await expect(tooltip).toBeVisible();
    await expect(readout).toContainText('广东省994.00 万元');
    await map.screenshot({ path: testInfo.outputPath('dashboard-regions.png') });
    await page.mouse.click(guangdong.x, guangdong.y);
    await expect(page.getByRole('heading', { name: '地市分布' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '返回全国' })).toHaveCount(0);
    await expect(canvas).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();
    await expect(labels).toHaveCount(0);
    await expect(row).toBeVisible();
  });

  test('商机清单省略长文本、固定详情入口并保留详情标题', async ({ page, request }, testInfo) => {
    const name = `完整显示-${randomUUID()}-超长项目名称用于验证横向滚动与省略号超长项目名称用于验证横向滚动与省略号超长项目名称用于验证横向滚动与省略号`;
    await createProject(request, name);
    await page.goto('/opportunities');
    await chooseActor(page, ids.reporter);
    await page
      .getByTestId('projects-filter-form')
      .getByLabel('商机名称', { exact: true })
      .fill(name);
    const queried = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/v1/opportunities' && url.searchParams.get('projectName') === name
      );
    });
    await page.getByRole('button', { name: '查询', exact: true }).click();
    expect((await queried).ok()).toBeTruthy();
    const table = page.getByRole('table', { name: '商机清单', exact: true });
    const row = getAntdTableRows(table).filter({
      has: page.getByRole('cell').getByText(name, { exact: true }),
    });
    const action = row.getByRole('button', { name: '详情', exact: true });
    await expect(action).toBeVisible();
    await expect(row.getByRole('link', { name, exact: true })).toHaveCount(0);
    await expect(table.getByRole('columnheader', { name: '商机名称', exact: true })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: '行业', exact: true })).toBeVisible();
    const projectName = row.getByRole('cell').getByText(name, { exact: true });
    await projectName.hover();
    await expect(page.getByRole('tooltip')).toHaveText(name);
    await projectName.press('Escape');
    const scroll = page
      .getByRole('region', { name: '商机清单表格，可横向滚动' })
      .locator('.ant-table-content, .ant-table-body')
      .first();
    const originalX = (await action.boundingBox())!.x;
    await scroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    expect((await action.boundingBox())!.x).toBeCloseTo(originalX, 0);
    await scroll.screenshot({ path: testInfo.outputPath('project-table.png') });
    await action.click();
    const title = page.getByRole('heading', { name, exact: true });
    await expect(title).toBeVisible();
    await expect(
      page.getByRole('dialog', { name: '商机详情' }).locator('.ant-drawer-title'),
    ).toContainText('方案交流');
    await page.getByRole('region', { name: '商机主档', exact: true }).scrollIntoViewIfNeeded();
    await expect(title).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('project-header.png') });
    const overview = page.getByRole('dialog', { name: '商机详情' });
    await expect(overview.getByRole('region', { name: '商机主档', exact: true })).toBeVisible();
    const summary = page.getByRole('region', { name: '三化分类金额', exact: true });
    expect((await summary.boundingBox())!.height).toBeLessThan(200);
    expect((await overview.boundingBox())!.width).toBeGreaterThan(
      testInfo.project.name === 'desktop' ? 900 : 280,
    );
    await overview.screenshot({ path: testInfo.outputPath('project-overview.png') });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
  });

  test('近期变动固定单行并可聚焦查看完整项目名称', async ({ page, request }, testInfo) => {
    const name = `动态表验收-${randomUUID()}-${'较长项目名称'.repeat(14)}`;
    const latinName = randomUUID();
    await createProject(request, latinName);
    const project = await createProject(request, name);
    await page.goto('/workbench');
    await chooseActor(page, ids.admin);
    const table = page.getByRole('list', { name: '近期商机变动', exact: true });
    const rows = table.getByRole('listitem');
    await expect(rows.getByTitle(latinName, { exact: true })).toBeVisible();
    const link = rows.filter({ hasText: name });
    await expect(link).toBeVisible();
    await expect(link.getByTitle(name, { exact: true })).toHaveText(name);
    await expect
      .poll(() =>
        rows.evaluateAll((nodes) =>
          Array.from(new Set(nodes.map((n) => n.getBoundingClientRect().height))),
        ),
      )
      .toHaveLength(1);
    await link.focus();
    await expect(link).toBeFocused();
    await link.press('Enter');
    const detail = page.getByRole('dialog', { name, exact: true });
    await expect(detail).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await table.locator('..').screenshot({ path: testInfo.outputPath('dashboard-activity.png') });
    await link.click();
    expect(await page.pageErrors({ filter: 'since-navigation' })).toEqual([]);
    const messages = await page.consoleMessages({ filter: 'since-navigation' });
    expect(messages.filter((m) => m.type() === 'error').map((m) => m.text())).toEqual([]);
    await detail.getByRole('link', { name: '查看商机台账' }).click();
    await expect(page).toHaveURL(new RegExp('/opportunities/' + project.id + '$'));
  });
});

test.describe('read-only-documents', () => {
  test('全国只读角色查看和下载真实资料，但无上传删除及业务维护权限', async ({ page, request }) => {
    const project = await createProject(request, `只读资料-${randomUUID()}`);
    const bytes = Buffer.from('%PDF-1.7\n只读角色隔离验收\n%%EOF');
    await page.clock.install({ time: new Date('2026-10-31T12:00:00Z') });
    await page.goto(`/opportunities/${project.id}`);
    await chooseActor(page, ids.reporter);

    const drawer = page.getByTestId('project-detail-drawer');
    await expect(drawer).toBeVisible();
    await drawer.getByRole('tab', { name: '商机资料', exact: true }).click();
    await setAntdUploadFiles(drawer, {
      name: '只读验收.pdf',
      mimeType: 'application/pdf',
      buffer: bytes,
    });
    await drawer.getByRole('button', { name: '上传资料', exact: true }).click();
    await expect(drawer.getByText('资料上传完成，可用于阶段推进。').first()).toBeVisible();

    const documents = await get<{ id: string }[]>(
      request,
      ids.reporter,
      `/${project.id}/documents`,
    );
    const documentId = documents[0].id;
    const group = '77777777-7777-4777-8777-777777777777';

    await closeAllOverlays(page);
    await accountAction(page, '切换测试账号');
    await chooseActor(page, group);
    await page.goto(`/opportunities/${project.id}`);

    const roDrawer = page.getByTestId('project-detail-drawer');
    await expect(roDrawer).toBeVisible();
    await roDrawer.getByRole('tab', { name: '商机资料', exact: true }).click();
    await expect(roDrawer.getByTestId('project-documents-card')).toBeVisible();
    await expect(roDrawer.getByText('只读验收.pdf', { exact: true })).toBeVisible();
    await expect(
      roDrawer.getByText('当前账号或项目状态为只读，可查看和下载已有资料。', { exact: true }),
    ).toBeVisible();
    await expect(roDrawer.getByRole('button', { name: '上传资料', exact: true })).toHaveCount(0);
    await expect(roDrawer.getByRole('button', { name: /^删除资料/ })).toHaveCount(0);
    await expect(roDrawer.getByRole('button', { name: '追加进展', exact: true })).toHaveCount(0);
    await expect(roDrawer.getByRole('form', { name: '重大变更申请', exact: true })).toHaveCount(0);

    const signEvent = page.waitForResponse((response) =>
      response.url().endsWith(`/documents/${documentId}/download-url`),
    );
    const address = page.url();
    let popups = 0;
    page.on('popup', () => popups++);
    const browserDownload = page.waitForEvent('download');
    await roDrawer.getByRole('button', { name: '下载', exact: true }).click();
    expect((await browserDownload).suggestedFilename()).toBe('只读验收.pdf');
    expect(popups).toBe(0);
    expect(page.context().pages()).toEqual([page]);
    await expect(page).toHaveURL(address);

    const signed = await signEvent;
    expect(signed.ok(), await signed.text()).toBeTruthy();
    const { downloadUrl, attachmentUrl } = (await signed.json()).data;
    expect(downloadUrl).toMatch(/^\/ndi-documents\/objects\//);
    expect(attachmentUrl).toContain('response-content-disposition=');
    const download = await request.get(downloadUrl);
    expect(download.ok()).toBeTruthy();
    expect(await download.body()).toEqual(bytes);

    const root = `http://127.0.0.1:18080/api/v1/projects/${project.id}/documents`;
    const headers = { 'X-NDI-Actor-Id': group };
    expect((await request.delete(`${root}/${documentId}`, { headers })).status()).toBe(403);
    expect(
      (
        await request.post(`${root}/uploads`, {
          headers,
          data: {
            purpose: 'GENERAL',
            originalName: '越权.pdf',
            mediaType: 'application/pdf',
            byteSize: bytes.length,
            sha256Hex: createHash('sha256').update(bytes).digest('hex'),
          },
        })
      ).status(),
    ).toBe(403);

    await assertDesktopLayoutHealth(page, {
      checkPagination: false,
      checkFixedRightActions: false,
    });
  });
});

test.describe('recent-activities', () => {
  test('近期动态遵守地市和省分范围，待审驳回撤销不展示，生效后才追加动态', async ({
    page,
    request,
  }) => {
    const suffix = randomUUID();
    const own = await createProject(request, `动态甲-${suffix}`);
    const account = await request.post('http://127.0.0.1:18080/api/v1/admin/users', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        account: {
          loginName: `136${randomInt(10000000, 99999999)}`,
          displayName: '动态乙市用户',
          email: '',
          roleCodes: ['CITY_REPORTER'],
          provinceId: ids.province,
          cityId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        },
        password: 'Recent-E2e-2026!',
      },
    });
    expect(account.ok(), await account.text()).toBeTruthy();
    const otherActor: string = (await account.json()).data.id;
    const other = await post<{ id: string }>(request, otherActor, '', {
      provinceId: ids.province,
      cityId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      projectName: `动态乙-${suffix}`,
      customerName: '动态范围客户',
      industryCode: 'P07',
      customerNeed: '核对动态权限',
      totalAmount: '100',
      provinceLeaderUserId: ids.leader,
      cityAccountManagerName: '乙市经理',
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
      initialProgress: '开始交流',
      nextAction: '跟进',
      confirmNew: true,
      duplicateReason: '隔离验收',
    });
    const recent = () =>
      get<{ projectId: string; summary: string }[]>(
        request,
        ids.reporter,
        '/workbench/recent-activities',
      );
    const count = async () => (await recent()).filter((item) => item.projectId === own.id).length;
    const initial = await count();
    expect(initial).toBe(1);
    async function submit(name: string) {
      return post<{ id: string }>(request, ids.reporter, `/${own.id}/major-changes`, {
        changeType: 'PROJECT_NAME',
        initiatorLevel: 'CITY',
        approverId: ids.leader,
        reason: '核对动态生效时机',
        projectName: name,
      });
    }
    const rejected = await submit(`驳回-${suffix}`);
    expect(await count()).toBe(initial);
    await post(request, ids.leader, `/approvals/${rejected.id}/decision`, {
      approved: false,
      opinion: '需补充信息',
    });
    expect(await count()).toBe(initial);
    const withdrawn = await submit(`撤销-${suffix}`);
    await post(request, ids.reporter, `/approvals/${withdrawn.id}/withdraw`, {});
    expect(await count()).toBe(initial);
    const approvedName = `生效-${suffix}`;
    const approved = await submit(approvedName);
    await page.goto('/workbench');
    await chooseActor(page, ids.reporter);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    const activities = page.getByTestId('dashboard-activities');
    const rows = activities.getByRole('listitem');
    const ownRows = rows.filter({ hasText: suffix }).filter({ hasNotText: '动态乙-' });
    const otherRows = rows.filter({ hasText: `动态乙-${suffix}` });
    await expect(ownRows).toHaveCount(initial);
    await expect(otherRows).toHaveCount(0);
    await expect(ownRows.filter({ hasText: '重大变更' })).toHaveCount(0);
    await post(request, ids.leader, `/approvals/${approved.id}/decision`, {
      approved: true,
      opinion: '',
    });
    await page.reload();
    await expect(ownRows).toHaveCount(initial + 1);
    await expect(ownRows.filter({ hasText: '重大变更' })).toBeVisible();
    await expect(ownRows.getByText(approvedName, { exact: true })).toHaveCount(2);
    expect(await count()).toBe(initial + 1);
    for (const row of await ownRows.all()) {
      await row.click();
      await expect(page.getByRole('link', { name: '查看商机台账' })).toHaveAttribute(
        'href',
        '/opportunities/' + own.id,
      );
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    await expect(page.getByText('返回工作台', { exact: true })).toHaveCount(0);
    await page.goto('/projects');
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.leader);
    await page.goto('/workbench');
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    await expect(ownRows).toHaveCount(2);
    await expect(otherRows).toHaveCount(1);
    await otherRows.click();
    const detail = page.getByRole('dialog', { name: `动态乙-${suffix}`, exact: true });
    await expect(detail).toBeVisible();
    await detail.getByRole('link', { name: '查看商机台账' }).click();
    await expect(page).toHaveURL(new RegExp('/opportunities/' + other.id + '$'));
    await expect(
      page
        .getByRole('dialog', { name: '商机详情' })
        .getByRole('heading', { name: `动态乙-${suffix}`, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('workbench', () => {
  test('封板工作台固定地图、分类筛选与项目详情跳转', async ({ page, request }, info) => {
    const guard = attachAntdConsoleGuard(page);
    const name = '动态-' + randomUUID();
    const project = await createProject(request, name);
    if (process.env.NDI_E2E_LIVE_MAP !== '1')
      await page.route('**/workbench/map/boundaries/100000', (route) =>
        route.fulfill({
          json: JSON.parse(
            readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
          ),
        }),
      );
    await page.goto('/workbench');
    await chooseActor(page, ids.admin);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    const map = page.getByTestId('dashboard-map');
    const canvas = map.getByRole('group', { name: '省分商机分布地图', exact: true });
    await expect(canvas).toBeVisible();
    await verifyRoam(page, canvas);
    await expect(map.getByRole('button')).toHaveCount(0);
    const filters = page.getByRole('region', { name: '区域经营分布', exact: true });
    await selectAntdOption(
      page,
      filters.getByRole('combobox', { name: '三化类别', exact: true }),
      '网络化',
    );
    await selectAntdOption(
      page,
      filters.getByRole('combobox', { name: '产品', exact: true }),
      '5G工业专网',
    );
    await expect(
      resolveAntdSelect(page, filters.getByRole('combobox', { name: '产品', exact: true })),
    ).toContainText('5G工业专网');
    await expect(page.getByTestId('dashboard-kpi')).toHaveCount(4);
    if (process.env.NDI_E2E_LIVE_MAP === '1') {
      const response = await request.get(
        'http://127.0.0.1:18080/api/v1/projects/workbench/map/boundaries/100000',
        { headers: { 'X-NDI-Actor-Id': ids.admin } },
      );
      expect(response.ok()).toBeTruthy();
      const boundary = await response.json();
      expect(boundary.type).toBe('FeatureCollection');
      const provinces = boundary.features.filter((f: { properties: { adcode: string | number } }) =>
        /^\d{6}$/.test(String(f.properties.adcode)),
      );
      expect(provinces).toHaveLength(34);
      expect((await inspectChart(canvas)).geo).toEqual(boundary);
      await expect(map.getByText(/图形暂不可用/)).toHaveCount(0);
      expect(
        boundary.features.some(
          (f: { geometry: { type: string } }) => f.geometry.type === 'MultiPolygon',
        ),
      ).toBeTruthy();
    }
    await expect(map.getByRole('button', { name: '返回全国', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('project-dashboard')).toHaveAttribute('data-theme', 'dark');
    guard.assertClean();
    const activity = page.getByTestId('dashboard-activities');
    await expect(activity.getByRole('listitem').filter({ hasText: name })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await page.screenshot({ path: info.outputPath('workbench-current.png'), fullPage: true });
    await activity.getByRole('listitem').filter({ hasText: name }).click();
    await page.getByRole('link', { name: '查看商机台账' }).click();
    await expect(page).toHaveURL(new RegExp(`/opportunities/${project.id}$`));
    await expect(
      page
        .getByRole('dialog', { name: '商机详情', exact: true })
        .getByRole('heading', { name, exact: true }),
    ).toBeVisible();
  });
});

test.describe('workbench-history', () => {
  // 独立高级分析面板已下线，历史维度与组合仍由月末查询提供。
  type History = {
    projectCount: number;
    cities: { cityName: string; expectedAmount: number }[];
    industries: { industryName: string }[];
  };
  type StagePoint = {
    month: string;
    stageCode: string;
    projectCount: number;
    totalExpectedAmount: number;
    categoryTotals: Record<string, number>;
  };
  const history = (request: APIRequestContext, actor: string, month: string, terminated = false) =>
    get<History>(
      request,
      actor,
      `/workbench/history?month=${month}&includeTerminated=${terminated}`,
    );
  test('历史月报六指标、阶段组合、终止口径及冻结属地和行业', async ({
    page,
    request,
  }, testInfo) => {
    await page.clock.install({ time: new Date('2026-10-31T12:00:00Z') });
    await mountAnalysis(page);
    await chooseActor(page, ids.leader);
    await expect(page.getByRole('button', { name: '展开高级分析' })).toHaveCount(0);
    await expect(page.getByTitle('切换全局统计月份区间')).toHaveText('2026-01 至 2026-10');
    const january = await history(request, ids.leader, '2020-01');
    expect(january.projectCount).toBe(2);
    expect(january.cities).toEqual([
      expect.objectContaining({ cityName: '历史甲市', expectedAmount: 300 }),
    ]);
    const stages =
      '/workbench/stage-trend?from=2020-01&to=2020-02&stage=SOLUTION_EXCHANGE&stage=BIDDING';
    const points = await get<StagePoint[]>(request, ids.leader, stages);
    expect(points).toEqual([
      {
        month: '2020-01',
        stageCode: 'SOLUTION_EXCHANGE',
        projectCount: 1,
        totalExpectedAmount: 100,
        categoryTotals: { network: 20, gewu: 10, bigData: 5, wangwu: 1 },
      },
      {
        month: '2020-01',
        stageCode: 'BIDDING',
        projectCount: 1,
        totalExpectedAmount: 200,
        categoryTotals: { network: 40, gewu: 20, bigData: 10, wangwu: 2 },
      },
      expect.objectContaining({
        month: '2020-02',
        stageCode: 'SOLUTION_EXCHANGE',
        totalExpectedAmount: 0,
      }),
      expect.objectContaining({ month: '2020-02', stageCode: 'BIDDING', totalExpectedAmount: 110 }),
    ]);
    const february = await history(request, ids.leader, '2020-02');
    expect(february.projectCount).toBe(2);
    expect(february.cities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cityName: '历史甲市', expectedAmount: 220 }),
        expect.objectContaining({ cityName: '历史乙市', expectedAmount: 110 }),
      ]),
    );
    expect(february.industries.map((item) => item.industryName)).toContain(
      '化学原料和化学制品制造业',
    );
    expect((await history(request, ids.leader, '2020-02', true)).projectCount).toBe(3);
    const inclusive = await get<StagePoint[]>(
      request,
      ids.leader,
      stages + '&includeTerminated=true&stage=TERMINATED',
    );
    expect(
      inclusive.filter((p) => p.month === '2020-02').map((p) => p.totalExpectedAmount),
    ).toEqual([0, 110, 330]);
    for (const [query, code] of [
      [stages + '&stage=TERMINATED', 'PROJECT_INVALID_SNAPSHOT_FILTER'],
      [stages.replace('from=2020-01', 'from=2020-03'), 'PROJECT_INVALID_SNAPSHOT_MONTH'],
    ]) {
      const error = await request.get('http://127.0.0.1:18080/api/v1/projects' + query, {
        headers: { 'X-NDI-Actor-Id': ids.leader },
      });
      expect(error.status()).toBe(400);
      expect((await error.json()).code).toBe(code);
    }
    const trend = await setDashboardRange(page, '2020-01', '2020-02');
    expect(trend.ok()).toBeTruthy();
    expect(((await trend.json()).data as Dashboard).trend.map((m) => [m.month, m.source])).toEqual([
      ['2020-01', 'SNAPSHOT'],
      ['2020-02', 'SNAPSHOT'],
    ]);
    // The end-month popup can still be leaving when the trend response arrives.
    const monthPopup = page.locator('.ant-picker-dropdown:visible');
    await expect(monthPopup).toHaveCount(0);
    await page.getByTitle('切换全局统计月份区间').click();
    const from = page.getByLabel('所属月份起始', { exact: true });
    await from.click();
    await expect(monthPopup).toHaveCount(1);
    await expect(monthPopup.locator('td[title="2020-03"]:visible')).toHaveClass(/disabled/);
    await from.press('Escape');
    await page.getByTitle('切换全局统计月份区间').click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('monthly-dimensions.png'), fullPage: true });
    await expect(page.getByText('返回工作台', { exact: true })).toHaveCount(0);
    await page.goto('/projects');
    await accountAction(page, '切换测试账号');
    await chooseActor(page, ids.reporter);
    await mountAnalysis(page);
    expect((await setDashboardRange(page, '2020-01', '2020-01')).ok()).toBeTruthy();
    expect((await history(request, ids.reporter, '2020-01')).projectCount).toBe(2);
    expect((await setDashboardRange(page, '2020-01', '2020-02')).ok()).toBeTruthy();
    expect((await history(request, ids.reporter, '2020-02')).projectCount).toBe(1);
  });

  test('跨年按经营时区计算，历史趋势加载失败后重试恢复', async ({ page, request }) => {
    await page.clock.install({ time: new Date('2025-12-31T16:30:00Z') });
    await mountAnalysis(page);
    await chooseActor(page, ids.leader);
    await expect(page.getByTitle('切换全局统计月份区间')).toHaveText('2026-01 至 2026-01');
    await page.route('**/workbench/dashboard?*', (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get('part') === 'TREND' && params.get('from') === '2020-01')
        return route.fulfill({
          status: 503,
          json: {
            code: 'SERVICE_UNAVAILABLE',
            message: '历史月报暂不可用',
            detail: '历史月报暂不可用',
          },
        });
      return route.continue();
    });
    expect((await setDashboardRange(page, '2020-01', '2020-01')).status()).toBe(503);
    await expect(page.getByRole('alert')).toHaveText('历史月报暂不可用');
    await page.unroute('**/workbench/dashboard?*');
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('part=TREND') && r.url().includes('from=2020-01'),
      ),
      page.getByRole('button', { name: '刷新驾驶舱', exact: true }).click(),
    ]);
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).data.trend[0].source).toBe('SNAPSHOT');
    expect((await history(request, ids.leader, '2020-01')).projectCount).toBe(2);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('workbench-refresh', () => {
  test('当前工作台定时刷新且失败清除旧值，隐藏及离开页面不请求下线的高级分析', async ({
    page,
    request,
  }, testInfo) => {
    // 本地演示省不在驾驶舱标准区划内。用隔离库固定的浙江省和乙市验证单省刷新。
    const provinceId = '88888888-8888-4888-8888-888888888888';
    const created = await request.post('http://127.0.0.1:18080/api/v1/admin/users', {
      headers: { 'X-NDI-Actor-Id': ids.admin },
      data: {
        account: {
          loginName: `136${randomInt(10000000, 99999999)}`,
          displayName: '浙江刷新验收',
          email: null,
          roleCodes: ['PROVINCE_REPORTER'],
          provinceId,
          cityId: null,
        },
        password: 'E2eTest@2026',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const leader: string = (await created.json()).data.id;
    await page.clock.install();
    let overviewRequests = 0;
    let historyRequests = 0;
    let fail = true;
    let forbidden = false;
    await page.route('**/workbench/dashboard?*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('part') !== 'OVERVIEW') {
        await route.continue();
        return;
      }
      overviewRequests += 1;
      if (forbidden) {
        await route.fulfill({
          status: 403,
          contentType: 'application/problem+json',
          body: JSON.stringify({ code: 'PROJECT_ACCESS_FORBIDDEN', detail: '读取权限已撤销' }),
        });
        return;
      }
      if (fail) await route.fulfill({ status: 503, body: '{}' });
      else await route.continue();
    });
    page.on('request', (req) => {
      if (
        /\/workbench\/(history|stage-trend|overview|breakdown|attribution)(?:\?|$)/.test(req.url())
      )
        historyRequests += 1;
    });
    await page.goto('/workbench');
    await chooseActor(page, leader);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    await expect(page.getByRole('alert')).toBeVisible();
    fail = false;
    const refresh = page.getByRole('button', { name: '刷新驾驶舱', exact: true });
    await refresh.click();
    const count = page.getByTestId('dashboard-kpi').first().getByTestId('reading').first();
    await expect(count).toBeVisible();
    await expect(page.getByTestId('cockpit-province-scope-locked')).toHaveText('浙江省');
    expect(historyRequests).toBe(0);
    const before = Number((await count.innerText()).replaceAll(',', '').replace('个', ''));
    const name = `自动刷新-${randomUUID()}`;
    await post(request, leader, '', {
      provinceId,
      cityId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      projectName: name,
      customerName: '验收客户',
      industryCode: 'P07',
      customerNeed: '验证单省商机刷新',
      totalAmount: '100.00',
      provinceLeaderUserId: leader,
      cityAccountManagerName: '验收客户经理',
      categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50.00' }],
      initialProgress: '已开展客户交流',
      nextAction: '跟进客户反馈',
      confirmNew: true,
      duplicateReason: '隔离浏览器验收的独立项目',
    });
    await expect(refresh).toBeEnabled();
    await page.clock.fastForward(1_800_000);
    await expect(count).toHaveText((before + 1).toLocaleString('zh-CN') + '个');
    const activities = page.getByTestId('dashboard-activities');
    await expect(
      activities.getByRole('heading', { name: '近期商机变动情况', exact: true }),
    ).toBeVisible();
    await expect(activities.getByRole('listitem').filter({ hasText: name })).toBeVisible();
    // 区域和趋势请求也结束后，下一轮定时刷新才会执行。
    await expect(refresh).toBeEnabled();
    fail = true;
    await page.clock.fastForward(1_800_000);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(count).toHaveCount(0);
    fail = false;
    await refresh.click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(refresh).toBeEnabled();
    await page.evaluate(() =>
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }),
    );
    const calls = overviewRequests;
    await page.clock.fastForward(60_000);
    expect(overviewRequests).toBe(calls);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(overviewRequests).toBe(calls);
    await page.clock.fastForward(1_800_000);
    await expect.poll(() => overviewRequests).toBe(calls + 1);
    await expect(refresh).toBeEnabled();
    expect(historyRequests).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath('workbench-live-refresh.png'),
      fullPage: false,
    });
    await page.route('**/workbench/dashboard/activities?*', (route) =>
      route.fulfill({
        status: 403,
        json: { code: 'PROJECT_ACCESS_FORBIDDEN', detail: '读取权限已撤销' },
      }),
    );
    forbidden = true;
    await refresh.click();
    await expect(page.getByRole('alert')).toContainText('读取权限已撤销');
    await expect(count).toHaveCount(0);
    await expect(page.getByTestId('dashboard-activities')).toHaveCount(0);
    await expect(
      page
        .getByTestId('project-dashboard')
        .locator('a[href^="/projects/"],a[href^="/opportunities/"]'),
    ).toHaveCount(0);
    await page.clock.fastForward(1_800_000);
    await expect(activities.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
    await expect(page.getByText('返回工作台', { exact: true })).toHaveCount(0);
    await page.goto('/projects');
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
    const ended = overviewRequests;
    await page.clock.fastForward(1_800_000);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(overviewRequests).toBe(ended);
  });

  test('概览刷新未结束时不叠加请求，离开后迟到响应不覆盖新页面', async ({ page }) => {
    await page.clock.install();
    await page.goto('/workbench');
    await chooseActor(page, ids.reporter);
    await expect(page.getByRole('button', { name: /展开高级分析/ })).toHaveCount(0);
    const refresh = page.getByRole('button', { name: '刷新驾驶舱', exact: true });
    await expect(refresh).toBeEnabled();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/workbench/dashboard?*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('part') !== 'OVERVIEW') {
        await route.continue();
        return;
      }
      calls += 1;
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    });
    await refresh.click();
    await expect(page.getByRole('button', { name: '刷新驾驶舱', exact: true })).toBeDisabled();
    await expect.poll(() => calls).toBe(1);
    await page.clock.fastForward(1_800_000);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(calls).toBe(1);
    await expect(page.getByText('返回工作台', { exact: true })).toHaveCount(0);
    await page.goto('/projects');
    release();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('heading', { name: '项目列表', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '刷新驾驶舱', exact: true })).toHaveCount(0);
  });
});

test.describe('省分建档与导入', () => {
  const group = '77777777-7777-4777-8777-777777777777';
  const reviewer = '55555555-5555-4555-8555-555555555555';
  const server = 'http://127.0.0.1:18080/api/v1';

  async function upload(page: Page, rows: Record<string, string>[]) {
    await page.getByLabel('Excel 文件', { exact: true }).setInputFiles({
      name: '隔离验收.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: importWorkbook(rows),
    });
    await page.getByRole('button', { name: '下一步：字段映射', exact: true }).click();
  }

  async function confirm(page: Page, count: number) {
    await page.getByRole('button', { name: '下一步：开始预检', exact: true }).click();
    await page.getByRole('button', { name: `确认导入 ${count} 行并结束任务`, exact: true }).click();
    await expect(page.getByRole('heading', { name: '导入任务已完成', exact: true })).toBeVisible();
  }

  test('接口人按省份创建商机，项目导入客户可空并转换负责人及签约主体', async ({
    page,
    request,
  }) => {
    const reference = await get<ReferenceData>(request, ids.admin, '/reference-data');
    const local = reference.cities.find((city) => city.id === ids.city)!;
    const outside = reference.cities.find((city) => city.provinceId !== ids.province)!;
    const input = {
      provinceId: ids.province,
      cityId: ids.city,
      projectName: `设备协同-${randomUUID()}`,
      customerNeed: '客户需求验收',
      responsiblePersonNames: ['项目成员'],
      totalAmount: '5',
      categoryAmounts: [{ categoryCode: 'GEWU', expectedAmount: '5' }],
      initialProgress: '完成调研',
      nextAction: '交流方案',
    };
    const project = await post<{ id: string; industryCode: string | null }>(
      request,
      reviewer,
      '',
      input,
    );
    expect(project.industryCode).toBe('P09');
    const denied = await request.post(`${server}/projects`, {
      headers: { 'X-NDI-Actor-Id': reviewer },
      data: {
        ...input,
        projectName: `跨省-${randomUUID()}`,
        provinceId: outside.provinceId,
        cityId: outside.id,
      },
    });
    expect(denied.status()).toBe(403);
    await page.goto('/opportunities/new');
    await chooseActor(page, reviewer);
    const province = getAntdFormItem(
      page.getByRole('dialog', { name: /^新建商机/ }),
      '归属省分',
    ).locator('.ant-select');
    await expect(province).toContainText('本地演示省');
    await province.click();
    await expect(
      page.locator('.ant-select-dropdown:visible .ant-select-item-option-content'),
    ).toHaveText(['本地演示省']);
    await province.getByRole('combobox').press('Escape');
    await page.getByRole('button', { name: '关闭新建商机', exact: true }).click();
    await expect(page).toHaveURL(/\/opportunities$/);
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    const name = `工业采集-${randomUUID()}`;
    await upload(page, [
      {
        省分: reference.provinces.find((item) => item.id === ids.province)!.name,
        地市: local.name,
        项目名称: name,
        项目负责人: '省分负责人：成员甲;经理:成员乙；成员丙',
        客户需求: '导入需求',
        项目阶段: '方案交流',
        首条项目进展: '导入验收',
        下一步动作: '跟进交流',
        '项目总金额（万）': '5',
        '格物预计金额（万）': '5',
        是否数科总投总签: '是',
        拟招标时间: '2026/07/20',
      },
    ]);
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：签约主体', exact: true })),
    ).toHaveAttribute('data-import-value', '是否数科总投总签');
    await expect(
      importSelection(page.getByRole('combobox', { name: '映射：拟招标月份', exact: true })),
    ).toHaveAttribute('data-import-value', '拟招标时间');
    await confirm(page, 1);
    const list = await get<{ items: { id: string }[] }>(
      request,
      reviewer,
      `?keyword=${encodeURIComponent(name)}`,
    );
    expect(list.items).toHaveLength(1);
    const detail = await get<{
      signingSubjectCode: string;
      industryCode: string | null;
      responsiblePersons: { name: string }[];
    }>(request, reviewer, `/${list.items[0].id}`);
    expect(detail.industryCode).toBe('P09');
    expect(detail.signingSubjectCode).toBe('DS_SIGN');
    expect(detail.responsiblePersons.map((person) => person.name)).toEqual([
      '成员甲',
      '成员乙',
      '成员丙',
    ]);
  });

  test('集团可在不同省份新增和导入项目', async ({ page, request }) => {
    const reference = await get<ReferenceData>(request, group, '/reference-data');
    const outside = reference.cities.find(
      (city) => city.provinceId !== ids.province && !city.legacyMunicipalityCity,
    )!;
    const selectedProvince = reference.provinces.find((item) => item.id === outside.provinceId)!;
    const name = '集团商机-' + randomUUID();
    const result = await post<{ id: string }>(request, group, '', {
      provinceId: outside.provinceId,
      cityId: outside.id,
      projectName: name,
      customerNeed: '集团新增需求',
      responsiblePersonNames: ['项目负责人'],
      totalAmount: '5',
      categoryAmounts: [{ categoryCode: 'GEWU', expectedAmount: '5' }],
      initialProgress: '已调研',
      nextAction: '准备材料',
    });
    expect(result.id).toBeTruthy();
    await page.goto('/opportunities/new');
    await chooseActor(page, group);
    const provinceSelect = getAntdFormItem(
      page.getByRole('dialog', { name: /^新建商机/ }),
      '归属省分',
    ).locator('.ant-select');
    await selectAntdOption(page, provinceSelect, selectedProvince.name);
    await expect(provinceSelect).toContainText(selectedProvince.name);
    await selectAntdOption(page, provinceSelect, '本地演示省');
    await expect(provinceSelect).toContainText('本地演示省');
    await page.getByRole('button', { name: '关闭新建商机', exact: true }).click();
    await page.getByRole('button', { name: '放弃修改', exact: true }).click();
    await expect(page).toHaveURL(/\/opportunities$/);
    await page.getByRole('link', { name: /^(?:upload )?商机导入$/ }).click();
    const excel = (province: string, city: string) => ({
      省分: province,
      地市: city,
      项目名称: '集团导入-' + randomUUID(),
      项目负责人: '负责人',
      首条项目进展: '已交流',
      下一步动作: '继续跟进',
      项目建设内容: '集团导入需求',
      项目阶段: '方案交流',
      '项目总金额（万）': '5',
      '格物预计金额（万）': '5',
    });
    await upload(page, [
      excel(selectedProvince.name, outside.name),
      excel(
        reference.provinces.find((p) => p.id === ids.province)!.name,
        reference.cities.find((c) => c.id === ids.city)!.name,
      ),
    ]);
    await confirm(page, 2);
  });
});

test('商机勾选和草稿往返不重查，新增省分负责人按空词候选预选且手清后不回填', async ({
  page,
  request,
}) => {
  const projectName = '人员隔离-' + randomUUID();
  const project = await post<{ id: string }>(request, ids.reporter, '', {
    provinceId: ids.province,
    cityId: ids.city,
    projectName,
    customerName: '客户',
    industryCode: 'P07',
    customerNeed: '人员配置验收',
    totalAmount: '100',
    responsiblePersonNames: ['姓名保留'],
    categoryAmounts: [{ categoryCode: 'NETWORK', expectedAmount: '50' }],
    initialProgress: '开始交流',
    nextAction: '配置人员',
    confirmNew: true,
    duplicateReason: '独立配置验收',
  });
  const path = '/opportunities?projectName=' + encodeURIComponent(projectName);
  await page.goto(path);
  await chooseActor(page, ids.admin);
  const row = page.getByRole('row').filter({ hasText: projectName });
  await row.getByRole('checkbox').check();
  const draft = page.getByTestId('projects-filter-form').getByLabel(/^商机名称/);
  await draft.fill('未查询');
  const calls: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (
      r.method() === 'GET' &&
      ['/api/v1/opportunities', '/api/v1/opportunities/national-summary'].includes(path)
    )
      calls.push(path);
  });
  await row.getByRole('button', { name: '详情', exact: true }).click();
  await expect(page.getByTestId('project-detail-drawer')).toContainText('姓名保留');
  await page.goBack();
  await expect(row.getByRole('checkbox')).toBeChecked();
  await expect(draft).toHaveValue('未查询');
  expect(calls).toEqual([]);
  const editor = await page.context().newPage();
  try {
    await editor.goto('/opportunities/' + project.id);
    const reviewer = '55555555-5555-4555-8555-555555555555';
    await chooseActor(editor, reviewer);
    const candidates = await get<{ id: string; displayName: string }[]>(
      request,
      reviewer,
      '/' + project.id + '/people/accounts?keyword=&provinceOnly=true',
    );
    expect(candidates.length).toBeGreaterThan(0);
    const label = candidates[0].displayName + ' · ' + candidates[0].id.slice(0, 8);
    await editor.getByTestId('project-people-open').click();
    const modal = editor.getByRole('dialog', { name: '配置项目负责人', exact: true });
    await expect(modal.getByRole('textbox', { name: '负责人 1 姓名' })).toHaveValue('姓名保留');
    const existing = modal.getByRole('combobox', { name: '负责人 1 关联系统账号' });
    await expect(existing).toBeEnabled();
    await expect(resolveAntdSelect(modal, existing)).toContainText('不关联账号');
    const existingDuty = modal.getByRole('combobox', { name: '负责人 1 项目职责' });
    await selectAntdOption(editor, existingDuty, '省分负责人', { scope: modal });
    await expect(resolveAntdSelect(modal, existing)).toContainText('不关联账号');
    await expect(modal.getByRole('textbox', { name: '负责人 1 姓名' })).toHaveValue('姓名保留');
    await selectAntdOption(editor, existingDuty, '解决方案支撑', { scope: modal });
    await modal.getByTestId('project-person-add').click();
    const duty = modal.getByRole('combobox', { name: '负责人 2 项目职责' });
    const account = modal.getByRole('combobox', { name: '负责人 2 关联系统账号' });
    await selectAntdOption(editor, duty, '省分负责人', { scope: modal });
    await expect(resolveAntdSelect(modal, account)).toContainText(label);
    await clearAntdSelect(editor, account, modal);
    await expect(resolveAntdSelect(modal, account)).not.toContainText(label);
    await selectAntdOption(editor, duty, '解决方案支撑', { scope: modal });
    await selectAntdOption(editor, duty, '省分负责人', { scope: modal });
    await expect(resolveAntdSelect(modal, account)).not.toContainText(label);
    // 挂起旧搜索，清空关键词后从完整目录手选，再释放旧响应。
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const stale = '过期搜索';
    const oldSearch = (url: URL) =>
      url.pathname.endsWith('/people/accounts') &&
      url.searchParams.get('keyword') === stale &&
      url.searchParams.get('provinceOnly') === 'true';
    await editor.route(oldSearch, async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    const search = modal.getByRole('textbox', { name: '搜索系统账号' });
    const started = editor.waitForRequest((r) => oldSearch(new URL(r.url())));
    await search.fill(stale);
    await search.press('Enter');
    await started;
    await expect(account).toBeDisabled();
    await search.clear();
    await search.press('Enter');
    await expect(account).toBeEnabled();
    const manual = candidates[candidates.length - 1];
    const selected = manual.displayName + ' · ' + manual.id.slice(0, 8);
    await selectAntdOption(editor, account, selected, { scope: modal });
    const finished = editor.waitForEvent('requestfinished', (r) => oldSearch(new URL(r.url())));
    release();
    await finished;
    await account.click();
    await expect(
      (await activeSelectDropdown(editor, account)).getByText(label, { exact: true }),
    ).toBeVisible();
    await account.press('Escape');
    await expect(resolveAntdSelect(modal, account)).toContainText(selected);
  } finally {
    await editor.close();
  }
});

test('新增省分负责人零候选保留空值并提示', async ({ page, request }) => {
  const project = await createProject(request, '无候选-' + randomUUID());
  await page.route(
    (url) =>
      url.pathname.endsWith('/' + project.id + '/people/accounts') &&
      url.searchParams.get('provinceOnly') === 'true',
    async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBeTruthy();
      await route.fulfill({ response, json: { ...(await response.json()), data: [] } });
    },
  );
  await page.goto('/opportunities/' + project.id);
  await chooseActor(page, '55555555-5555-4555-8555-555555555555');
  await page.getByTestId('project-people-open').click();
  const modal = page.getByRole('dialog', { name: '配置项目负责人' });
  const duties = modal.getByTestId('project-person-duty');
  const count = await duties.count();
  for (let i = 0; i < count; i++) {
    await selectAntdOption(page, duties.nth(i), '解决方案支撑', { scope: modal });
  }
  await modal.getByTestId('project-person-add').click();
  await selectAntdOption(page, duties.last(), '省分负责人', { scope: modal });
  await expect(modal.getByText('暂无可选省分负责人', { exact: true })).toBeVisible();
  await expect(modal.getByTestId('project-person-account').last()).toContainText('不关联账号');
});

test('阶段推进仅一个审批候选仍须手动指派', async ({ page, request }) => {
  const project = await createProject(request, '手动指派-' + randomUUID());
  await page.route('**/projects/stage-approvers?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    expect(body.data.length).toBeGreaterThan(0);
    await route.fulfill({ response, json: { ...body, data: body.data.slice(0, 1) } });
  });
  await page.goto('/opportunities/' + project.id);
  await chooseActor(page, ids.reporter);
  await page.getByRole('button', { name: '发起阶段推进', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '阶段推进申请' });
  await expect(modal.getByRole('button', { name: '提交阶段推进申请' })).toBeEnabled();
  const field = getAntdFormItem(modal, '指定审批人');
  await expect(field).toContainText('请选择接口人');
  const input = field.getByRole('combobox');
  await input.click();
  const options = await activeSelectDropdown(page, input);
  await expect(options.locator('.ant-select-item-option')).toHaveCount(1);
});
