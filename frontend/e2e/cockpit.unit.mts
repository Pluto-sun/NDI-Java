import { formatWan, formatSmartMoney } from '../src/shared/cockpit/moneyFormat.ts';
import { OPPORTUNITY_COCKPIT_TABS } from '../src/shared/projects/stageMeta.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBoundary, latestBoundary, canDrill } from '../src/shared/cockpit/boundary.ts';
import { query } from '../src/features/workbench/dashboardQuery.ts';
import { init, registerMap } from '../src/shared/cockpit/echarts.ts';
import { nationalLabels } from '../src/shared/cockpit/mapLabels.ts';

const source = readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8');
test('原始多面边界完整，港澳台与南海诸岛不可下钻', () => {
  const regions = parseBoundary(source);
  assert.deepEqual(regions, JSON.parse(source));
  assert.equal(regions.features.filter((f) => canDrill(String(f.properties.adcode))).length, 31);
  for (const code of ['710000', '810000', '820000', '100000_JD'])
    assert.equal(canDrill(code), false);
});
test('切省后迟到的边界不覆盖当前省', async () => {
  const seen: string[] = [];
  const read = latestBoundary(async (code) => {
    if (code === '110000') await new Promise<void>((resolve) => queueMicrotask(resolve));
    return new Blob([source]);
  });
  await Promise.all(
    ['110000', '440000'].map((code) =>
      read(
        code,
        () => seen.push(code),
        (error) => {
          throw error;
        },
      ),
    ),
  );
  assert.deepEqual(seen, ['440000']);
});
test('区域筛选保留区间、阶段和终止口径，不传空类别', () => {
  assert.equal(
    query({
      from: '2020-01',
      to: '2020-02',
      includeTerminated: false,
      stage: 'CONVERTED',
      part: 'REGIONS',
      category: '',
      product: 'GEWU',
    }).toString(),
    'from=2020-01&to=2020-02&includeTerminated=false&stage=CONVERTED&part=REGIONS&product=GEWU',
  );
});
test('双主题全国地图保留全部边界与 34 个省级名称，缩放可复位', () => {
  const boundary = parseBoundary(source);
  registerMap('100000', source);
  for (const theme of ['light', 'dark']) {
    const chart = init(null, theme, { renderer: 'svg', ssr: true, width: 900, height: 460 });
    try {
      const option = {
        animation: false,
        series: [
          {
            type: 'map' as const,
            map: '100000',
            roam: true,
            layoutCenter: ['50%', '50%'] as [string, string],
            layoutSize: '96%',
            label: { show: true, fontSize: 11 },
            labelLayout: nationalLabels(boundary.features.map((f) => String(f.properties.adcode))),
            data: boundary.features.map((f) => ({ name: f.properties.name })),
          },
        ],
      };
      chart.setOption(option, true);
      const svg = chart.renderToSVGString();
      for (const f of boundary.features)
        if (f.properties.name) assert.ok(svg.includes(f.properties.name), f.properties.name);
      chart.dispatchAction({
        type: 'geoRoam',
        seriesIndex: 0,
        zoom: 1.3,
        originX: 450,
        originY: 230,
      });
      assert.equal((chart.getOption().series as { zoom: number }[])[0].zoom, 1.3);
      chart.setOption(option, true);
      assert.equal((chart.getOption().series as { zoom: number }[])[0].zoom, 1);
    } finally {
      chart.dispose();
    }
  }
});

test('商机驾驶舱阶段含已终止，保留旧签约', () => {
  assert.deepEqual(
    OPPORTUNITY_COCKPIT_TABS.map(({ label }) => label),
    ['全部', '方案交流', '招投标', '已转签约', '已签约（旧）', '已终止'],
  );
});
test('驾驶舱万元固定两位，跨万进位、负值与零均不换单位', () => {
  assert.equal(formatWan(1234.5), '1,234.50');
  assert.equal(formatWan('9999.995'), '10,000.00');
  assert.equal(formatWan('-0.0049'), '0.00');
  assert.equal(formatWan('-0.005'), '-0.01');
  assert.deepEqual(formatSmartMoney('10000'), {
    value: '10,000.00',
    unit: '万元',
    wanText: '10,000.00 万元',
  });
});
