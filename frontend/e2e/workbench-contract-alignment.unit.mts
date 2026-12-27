import { build, frontendRoot } from './support/unitBuild.mts';
import { theme } from 'antd';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

function opportunityCase(title: string) {
  const source = readFileSync(new URL('./opportunities.spec.ts', import.meta.url), 'utf8');
  const matches = source
    .split(/^  test\('/m)
    .slice(1)
    .filter((block) => block.startsWith(title));
  assert.equal(matches.length, 1, title);
  return matches[0];
}

test('selected stage and all-stage trend legends preserve their distinct contracts', async () => {
  const result = await build({
    stdin: {
      contents: `import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StageTrendChart} from './src/features/workbench/StageTrendChart';
const stages=['SOLUTION_EXCHANGE','BIDDING','CONVERTED','LEGACY_SIGNED','TERMINATED'];
const points=stages.map(stageCode=>({month:'2026-12',stageCode,projectCount:1,totalExpectedAmount:100,categoryTotals:{network:100,gewu:0,bigData:0,wangwu:0}}));
for(const selected of [stages.slice(0,1),stages]) {
 const html=renderToStaticMarkup(<StageTrendChart points={points} stages={selected} stageName={s=>s} metric='network' metricLabel='专网' interactive/>);
 console.log((html.match(/aria-pressed="true"/g)||[]).length);
}`,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    bundle: true,
    loader: { '.css': 'empty' },
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
  });
  const counts = execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map(Number);
  assert.deepEqual(counts, [1, 5]);
  const spec = opportunityCase('当前经营总览按所属月份和阶段统计');
  const legend = spec.match(
    /getByTestId\('stage-trend-legend'\)\.getByRole\('button'\),?\s*\)\.toHaveCount\((\d+)\)/,
  );
  assert.ok(legend, 'single-stage E2E must assert the legend button count');
  const expected = Number(legend[1]);
  assert.equal(expected, counts[0], 'single-stage E2E must agree with rendered NETWORK legend');
});

test('creation E2E follows the frozen modal action height', async () => {
  const { outputFiles } = await build({
    entryPoints: ['src/app/theme.ts'],
    format: 'esm',
    write: false,
  });
  const { ndiTheme } = await import(
    'data:text/javascript,' + encodeURIComponent(outputFiles[0].text)
  );
  const height = String(theme.getDesignToken(ndiTheme).controlHeight);
  assert.equal(height, '32');
  const spec = readFileSync(new URL('./design-consistency.spec.ts', import.meta.url), 'utf8');
  assert.ok(spec.includes(`toHaveCSS('height', '${height}px')`));
});

test('map readout E2E selects a geographic shape instead of the synthetic seed province', () => {
  const boundary = JSON.parse(
    readFileSync(new URL('./fixtures/national-boundary.json', import.meta.url), 'utf8'),
  );
  const beijing = boundary.features.find((f) => f.properties.name === '北京市');
  assert.ok(beijing, 'boundary fixture must contain 北京市');
  assert.ok(!boundary.features.some((f) => f.properties.name === '本地演示省'));
  const spec = opportunityCase('驾驶舱五阶段、真实统计');
  assert.ok(spec.includes("legend.getByRole('button')).toHaveCount(5)"));
  const coordMatch = spec.match(/probe\.mapPoint\([^,]+,\s*\[([0-9.]+),\s*([0-9.]+)\]\)/);
  assert.ok(coordMatch, 'readout selection must probe a geographic coordinate on the ECharts map');
  assert.deepEqual(
    [Number(coordMatch[1]), Number(coordMatch[2])],
    beijing.properties.center,
    'readout selection coordinates must match 北京市 center in national-boundary.json',
  );
  assert.ok(
    spec.includes('await page.mouse.move(point.x, point.y);') &&
      spec.includes('/北京市.*(万元|无数据或不在授权范围)/'),
    'readout E2E must hover the probed 北京市 coordinate and assert its readout',
  );
});
