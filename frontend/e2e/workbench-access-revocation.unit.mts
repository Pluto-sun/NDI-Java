import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('工作台撤权后清除缓存中的项目链接', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MemoryRouter } from 'react-router-dom';
    import assert from 'node:assert/strict';
    import { WorkbenchPage } from './src/features/workbench/WorkbenchPage';
    globalThis.document = { fullscreenElement: null };
    const html = renderToStaticMarkup(<MemoryRouter><WorkbenchPage reference={{stages:[]}} /></MemoryRouter>);
    assert.ok(!html.includes('/projects/revoked'), '403 must remove dependent project links even if another query retained cached data');
    assert.match(html, /读取权限已撤销/);
  `,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    loader: { '.css': 'empty', '.svg': 'dataurl' },
    plugins: [
      {
        name: 'query-boundaries',
        setup(b) {
          b.onLoad({ filter: /[/\\]useLiveQuery.ts$/ }, () => ({
            contents:
              'export function useLiveQuery(){return {data:null,busy:false,error:"读取权限已撤销",accessDenied:true,refresh:async()=>{}}}',
            loader: 'ts',
          }));
          b.onLoad({ filter: /[/\\]DashboardActivities.tsx$/ }, () => ({
            contents:
              'import React from "react";export function DashboardActivities(){return <a href="/projects/revoked">缓存项目</a>}',
            loader: 'tsx',
            resolveDir: frontendRoot,
          }));
        },
      },
    ],
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log('Workbench 403 clears dependent links.');
});
