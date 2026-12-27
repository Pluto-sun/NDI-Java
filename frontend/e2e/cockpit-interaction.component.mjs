import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
const result = await build({
  stdin: {
    contents: `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from 'antd';
import {MemoryRouter} from 'react-router-dom';
import {CustomerTokens} from './src/features/wangwu-cockpit/WangwuPanels';
import {DashboardActivities} from './src/features/workbench/DashboardActivities';
import {RegionMap} from './src/shared/cockpit/RegionMap';
import {CategoryChart,provinceAxis} from './src/shared/cockpit/Chart';
import {TechPanel} from './src/shared/cockpit/TechPanel';
import {getInstanceByDom} from './src/shared/cockpit/echarts';
window.selected=[];
window.barPoint=()=>{const el=document.querySelector('[aria-label=柱图]');const chart=getInstanceByDom(el);const r=el.getBoundingClientRect();return {x:r.x+chart.convertToPixel({xAxisIndex:0},0),y:r.y+100}};
window.point=()=>{const el=document.querySelector('.ndi-ck-map-canvas'); const chart=getInstanceByDom(el);const p=chart.convertToPixel({seriesIndex:0},[111.5,23]);const r=el.getBoundingClientRect();return {x:r.x+p[0],y:r.y+p[1]}};
createRoot(document.getElementById('root')).render(<App><div style={{height:500,width:800,display:'flex'}}><TechPanel title="地图"><RegionMap code="100000" rows={[]} unit="万元" onSelectName={name=>window.selected.push(name)}/></TechPanel></div><div style={{height:300,width:800,display:'flex'}}><CategoryChart label="柱图" items={[{name:'广东省',detail:'0 万元'},{name:'浙江省',detail:'0 万元'}]} onSelect={name=>window.selected.push(name)} option={{...provinceAxis(['广东省','浙江省']),yAxis:{type:'value'},series:[{type:'bar',data:[0,0]}]}}/></div><MemoryRouter><div style={{height:500,width:800,display:"flex"}}><CustomerTokens data={{quality:{agentsWithoutTokens:0,missingCustomer:0},customerTokens:[{name:"客户",amount:"0",agents:[]}]}}/></div><DashboardActivities filter={{}} stageLabel="全部"/></MemoryRouter></App>);
`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  outdir: '/tmp/ndi-cockpit-unit',
  define: { 'process.env.NODE_ENV': '"development"' },
  loader: { '.css': 'css' },
});
const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = result.outputFiles.find((f) => f.path.endsWith('.css')).text;
const browser = await chromium.launch({
  headless: true,
  channel: process.env.NDI_COMPONENT_CHANNEL,
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('http://qa.local/**', (route) =>
    route.fulfill(
      route.request().url().includes('/boundaries/')
        ? {
            contentType: 'application/json',
            body: JSON.stringify({
              type: 'FeatureCollection',
              features: [
                {
                  properties: { name: '广东省', adcode: 440000 },
                  geometry: {
                    type: 'Polygon',
                    coordinates: [
                      [
                        [109, 20],
                        [117, 20],
                        [117, 26],
                        [109, 26],
                        [109, 20],
                      ],
                    ],
                  },
                },
              ],
            }),
          }
        : route.request().url().includes('/api/')
          ? { contentType: 'application/json', body: JSON.stringify({ code: 'OK', data: [] }) }
          : { contentType: 'text/html', body: '<div id="root"></div>' },
    ),
  );
  await page.goto('http://qa.local/');
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: js });
  await page.waitForSelector('.ndi-ck-map-canvas svg', { timeout: 5000 }).catch((error) => {
    console.log(errors);
    throw error;
  });
  const point = await page.evaluate(() => window.point());
  console.log(
    'Map hit:',
    await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.outerHTML.slice(0, 160), point),
  );
  await page.mouse.click(point.x, point.y);
  assert.deepEqual(
    await page.evaluate(() => window.selected),
    ['广东省'],
    'Zero-data mainland province must retain business navigation',
  );
  console.log('Zero-data map navigation passed');
  const barPoint = await page.evaluate(() => window.barPoint());
  await page.mouse.click(barPoint.x, barPoint.y);
  assert.deepEqual(
    await page.evaluate(() => window.selected),
    ['广东省', '广东省'],
    'Zero bars must respond through their plot band',
  );
  console.log('Zero-data bar navigation passed');
  await page.getByRole('button', { name: '展开客户' }).click();
  await page.getByRole('button', { name: '收起客户' }).waitFor();
  assert.deepEqual(errors, [], 'Real Drawer and customer Table must produce no console errors');
  console.log('Antd Drawer and expandable Table console health passed');
} finally {
  await browser.close();
}
