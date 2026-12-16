import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';

const result = await build({
  stdin: {
    contents: String.raw`
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import assert from 'node:assert/strict';
      import { NationalRevenueBarChart } from './src/features/revenue-cockpit/NationalRevenueBarChart';
      import { ProvinceComboChart } from './src/features/scheduling-cockpit/ProvinceComboChart';
      const revenue = renderToStaticMarkup(<NationalRevenueBarChart regions={[
        {name:'广东省', geographic:true, total:{total:'-20'}}
      ]} />);
      assert.match(revenue, /广东省：-20 万元/, 'Revenue adjustments must retain their sign');
      assert.match(revenue, />-20<\/text>/, 'Negative revenue must have a visible value label');
      const scheduling = renderToStaticMarkup(<ProvinceComboChart provinces={[
        {name:'广东省', province:true, total:{planned:'10000',recognized:'-2000',rate:'-20'}}
      ]} />);
      assert.match(scheduling, />-0.20<\/text>/, 'Negative recognition must remain visible in the combo chart');
      assert.match(scheduling, /class="sc-combo-prov"[^>]*>广东省<\/text>/, 'Province labels retain the full reference name');
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
});
execFileSync(process.execPath, [], {
  input: result.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log('Negative revenue and scheduling chart checks passed.');
