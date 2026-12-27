import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
test('Antd 台账空表与有数据表显示操作列且不锁定纵向滚动', async () => {
  const result = await build({
    stdin: {
      contents: `import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {PersonalizedTable} from './src/shared/list-columns/PersonalizedTable';
for(const rows of [[],[{id:'one'}]]) {
 const html=renderToStaticMarkup(<PersonalizedTable list="PROJECTS" accountId="test" label="项目" scrollLabel="项目表格" columns={[]} rows={rows} actions={()=>null}/>);
 assert.match(html,/操作/);
 assert.match(html,/width:72px/);
 assert.equal(html.includes('data-row-key="one"'), rows.length === 1);
 if (!rows.length) assert.match(html,/ant-table-placeholder/);
 const wrapper=html.match(/<div[^>]*role="region"[^>]*>/)?.[0];
 assert.ok(wrapper);
 assert.doesNotMatch(wrapper,/height:100vh|overflow-y:hidden/);
}`,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    packages: 'external',
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    loader: { '.css': 'empty' },
  });
  execFileSync(process.execPath, ['-e', result.outputFiles[0].text], {
    cwd: frontendRoot,
    stdio: 'pipe',
  });
});

// 评审视图组的实际计算边距由 e2e/pack2-antd-health.spec.ts 在三视口断言。
