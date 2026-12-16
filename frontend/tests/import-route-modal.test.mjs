import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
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
        assert.equal((html.match(/<dialog/g)||[]).length, 1, title+'导入必须只渲染一个浮窗');
        assert.match(html, /列表/);
      }
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  loader: { '.css': 'empty', '.svg': 'dataurl' },
  jsx: 'automatic',
  plugins: [
    {
      name: 'native-dialog-boundary',
      setup(b) {
        b.onLoad({ filter: /[/\\]ui[/\\]Modal.tsx$/ }, () => ({
          contents:
            'import React from "react"; export function Modal({children}) {return <dialog>{children}</dialog>}',
          loader: 'tsx',
          resolveDir: process.cwd() + '/src/shared/ui',
        }));
      },
    },
  ],
});
execFileSync(process.execPath, [], {
  input: result.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log('Five import routes render one modal.');
