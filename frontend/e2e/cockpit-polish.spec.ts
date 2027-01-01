import { installNationalBoundary, assertStageReachable, inspectChart } from './support/workbench';
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chooseActor, ids } from './support/projects';

for (const [kind, board, label, target, parameter] of [
  ['revenue', 'revenue-board', '三化累计计收省分地图', '/revenue', 'province'],
  ['scheduling', 'scheduling-board', '全国省分排产计收地图', '/scheduling', 'provinceId'],
  ['wangwu', 'wangwu-board', '省分年度 Token 地图', '/capability/agents-live', 'provinceId'],
] as const) {
  for (const [width, height] of [
    [1920, 1080],
    [1440, 850],
  ]) {
    for (const surface of kind === 'wangwu' ? ['map'] : ['map', 'bar']) {
      test(`精修收尾 ${kind} ${surface} ${width}x${height} 高清 PNG 与省分下钻`, async ({
        page,
        request,
        context,
      }, info) => {
        await installNationalBoundary(context);
        await page.setViewportSize({ width, height });
        await page.goto('/projects');
        await chooseActor(page, ids.admin);
        await page.goto(`/workbench/${kind}`);
        await assertStageReachable(page, board);
        const stage = page.getByTestId(board);
        await expect(stage).toHaveAttribute('data-theme', 'dark');
        await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
        await expect
          .poll(async () =>
            stage.evaluate((el) => Math.abs(el.clientWidth / el.clientHeight - 16 / 9)),
          )
          .toBeLessThan(0.01);
        const exportButton = page.getByRole('button', { name: /导出高清 PNG$/ }).first();
        const downloaded = page.waitForEvent('download');
        await exportButton.click();
        const download = await downloaded;
        expect(download.suggestedFilename()).toMatch(/\.png$/);
        const file = info.outputPath('chart.png');
        await download.saveAs(file);
        const bytes = readFileSync(file);
        expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
        expect(bytes.readUInt32BE(16)).toBeGreaterThan(600);
        const root =
          kind === 'revenue'
            ? '/api/v1/revenue/entries'
            : kind === 'scheduling'
              ? '/api/v1/production/plans'
              : '/api/v1/capability/agents-live';
        const reference = await request.get(root + '/reference-data', {
          headers: { 'X-NDI-Actor-Id': ids.admin },
        });
        expect(reference.ok()).toBeTruthy();
        const ref = (await reference.json()).data;
        const province = (ref.filterProvinces ?? ref.provinces).find(
          (value: { id: string; name: string }) => value.name === '广东省',
        );
        expect(province).toBeTruthy();
        {
          const empty = kind === 'revenue' && width === 1440;
          if (empty) {
            const overview = await request.get(root + '/annual-overview', {
              headers: { 'X-NDI-Actor-Id': ids.admin },
            });
            expect(overview.ok()).toBeTruthy();
            const result = await overview.json();
            result.data.regions = [];
            result.data.nationalProvinces = [];
            await page.route('**/revenue/cockpit/annual-overview*', (route) =>
              route.fulfill({ json: result }),
            );
          }
          await page.goto(`/workbench/${kind}`);
          const chart =
            surface === 'map'
              ? page.getByRole('group', { name: label, exact: true })
              : page.getByRole('img', {
                  name: kind === 'revenue' ? '全国各省计收金额柱状图' : '各省排产与计收双柱折线图',
                  exact: true,
                });
          await expect(chart.locator('svg')).toBeVisible();
          if (empty && surface === 'bar')
            expect((await inspectChart(chart)).data).toEqual(Array(31).fill(0));
          const point = await chart.evaluate(async (el, surface) => {
            const url = '/e2e/support/chartProbe.ts';
            const probe: typeof import('./support/chartProbe') = await import(url);
            return surface === 'map'
              ? probe.mapPoint(el as HTMLElement, [113.280637, 23.125178])
              : probe.categoryPoint(el as HTMLElement, '广东省');
          }, surface);
          const hit = await page.evaluate(({ x, y }) => {
            const el = document.elementFromPoint(x, y);
            return {
              tag: el?.tagName,
              className: el?.getAttribute('class'),
              svg: !!el?.closest('svg'),
            };
          }, point);
          await info.attach(`${surface}-hit`, {
            body: JSON.stringify({ point, hit }),
            contentType: 'application/json',
          });
          expect(hit.svg, '真实点击必须命中可见SVG图形').toBe(true);
          await page.screenshot({ path: info.outputPath(`${kind}-${surface}-before.png`) });
          const listing = page.waitForResponse((response) => {
            const url = new URL(response.url());
            return (
              url.pathname === root &&
              url.searchParams.get(parameter) === province.id &&
              response.request().method() === 'GET'
            );
          });
          // Always settle the listener when a real click fails to navigate.
          const responseResult = listing.catch(() => null);
          // 每次下钻先查一次省分。台账挂载后的引用数据请求不计入点击。
          let drills = 0;
          if (empty) {
            const source = page.url();
            page.on('request', (req) => {
              if (page.url() === source && new URL(req.url()).pathname === root + '/reference-data')
                drills++;
            });
          }
          await page.mouse.click(point.x, point.y);
          await expect(page).toHaveURL(new RegExp(target + '\\?'));
          const params = new URL(page.url()).searchParams;
          expect(params.get(parameter)).toBe(province.id);
          const shanghai = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(
            new Date(),
          );
          if (kind === 'wangwu') {
            expect(params.get('year')).toBe(shanghai.slice(0, 4));
            expect(params.get('yearBasis')).toBe('token');
          } else
            expect(params.getAll('month')).toEqual(
              Array.from(
                { length: kind === 'revenue' ? Number(shanghai.slice(5, 7)) : 12 },
                (_, i) =>
                  `${kind === 'revenue' ? shanghai.slice(0, 4) : new Date().getFullYear()}-${String(i + 1).padStart(2, '0')}`,
              ),
            );
          const response = await responseResult;
          expect(response?.ok()).toBe(true);
          if (empty) expect(drills).toBe(1);
          await expect(page.getByTestId('app-shell')).toBeVisible();
        }
        await page.reload();
        await expect(page.getByTestId('app-shell')).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${kind}-ledger.png`) });
      });
    }
  }
}
