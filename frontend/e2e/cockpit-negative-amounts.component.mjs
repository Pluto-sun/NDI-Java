import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

// Reuse cockpit-interaction's real browser mounting seam: ECharts paints in an effect.
const result = await build({
  stdin: {
    contents: `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {App} from 'antd';
      import {MemoryRouter} from 'react-router-dom';
      import {NationalRevenueBarChart} from './src/features/revenue-cockpit/NationalRevenueBarChart';
      import {ProvinceComboChart} from './src/features/scheduling-cockpit/ProvinceComboChart';
      import {getInstanceByDom} from './src/shared/cockpit/echarts';
      window.negativeBar = (label, seriesIndex) => {
        const chart = getInstanceByDom(document.querySelector('[aria-label="'+label+'"]'));
        const series = chart.getModel().getSeriesByIndex(seriesIndex);
        const data = series.getData();
        const index = data.indexOfName('广东');
        const shape = data.getItemGraphicEl(index).shape;
        return {value: data.get('y', index), height: shape.height,
          zero: chart.convertToPixel({yAxisIndex:0}, 0), y: shape.y};
      };
      createRoot(document.getElementById('root')).render(<App><MemoryRouter>
        <section id="revenue" style={{height:400,width:1200,display:'flex'}}>
          <NationalRevenueBarChart data={{year:2026,nationalProvinces:[
            {name:'广东省',geographic:true,total:{total:'-20'}}
          ]}} />
        </section>
        <section id="scheduling" style={{height:400,width:1200,display:'flex'}}>
          <ProvinceComboChart provinces={[
            {name:'广东省',province:true,total:{planned:'10000',recognized:'-2000',rate:'-20'}}
          ]} />
        </section>
      </MemoryRouter></App>);
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  outdir: '/tmp/ndi-negative-amounts-test',
  define: { 'process.env.NODE_ENV': '"development"' },
  loader: { '.css': 'css' },
});
const browser = await chromium.launch({
  headless: true,
  channel: process.env.NDI_COMPONENT_CHANNEL,
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<div id="root"></div>');
  await page.addStyleTag({ content: result.outputFiles.find((f) => f.path.endsWith('.css')).text });
  await page.addScriptTag({ content: result.outputFiles.find((f) => f.path.endsWith('.js')).text });
  for (const id of ['revenue', 'scheduling']) {
    await expect(page.locator(`#${id} svg`).first()).toBeVisible();
    await page.locator(`#${id}`).getByRole('button', { name: '广东省', exact: true }).focus();
  }
  await expect(page.locator('#revenue [aria-live=polite]')).toHaveText('广东省 · -20.00 万元');
  await expect(page.locator('#scheduling [aria-live=polite]')).toContainText('计收 -2,000.00 万元');
  const revenue = await page.evaluate(() => window.negativeBar('全国各省计收金额柱状图', 0));
  const scheduling = await page.evaluate(() => window.negativeBar('各省排产与计收双柱折线图', 1));
  assert.equal(revenue.value, -20, 'Revenue adjustments must retain their sign');
  assert.equal(scheduling.value, -2000, 'Negative recognition retains its wan-yuan value');
  for (const bar of [revenue, scheduling]) {
    assert.ok(Math.abs(bar.height) > 0, 'Negative amount has a rendered bar');
    assert.ok(Math.max(bar.y, bar.y + bar.height) > bar.zero, 'Negative bar extends below zero');
  }
  assert.deepEqual(errors, [], 'Real chart effects complete without errors');
  console.log('Negative revenue and scheduling chart checks passed.');
} finally {
  await browser.close();
}
