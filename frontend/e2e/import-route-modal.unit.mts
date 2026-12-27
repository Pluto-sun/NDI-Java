import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { inlineRequire } from './inline-antd.mjs';
test('五类导入深链只打开一个弹窗并保留列表', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { MemoryRouter } from 'react-router-dom';
      import assert from 'node:assert/strict';
      import { LedgerRouteModal } from './src/shared/ui/LedgerRouteModal';
      import { ImportWizardPage } from './src/shared/imports/ImportWizardPage';
      for (const title of ['项目','计收','排产','格物','格物设备']) {
        const html = renderToStaticMarkup(<MemoryRouter>
          <LedgerRouteModal contentOwnsModal title={title+'导入'} fallbackPath='/projects' background={<div>列表</div>}>
            <ImportWizardPage config={{title,backTo:'/projects',api:{}}} />
          </LedgerRouteModal>
        </MemoryRouter>);
        assert.equal((html.match(/role="dialog"/g)||[]).length, 1, title+'导入必须只渲染一个浮窗');
        assert.match(html, /列表/);
      }
    `,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    packages: 'external',
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    loader: { '.css': 'empty', '.svg': 'dataurl' },
    jsx: 'automatic',
  });
  new Function('require', result.outputFiles[0].text)(inlineRequire());
});
