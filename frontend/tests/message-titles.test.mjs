import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
const result = await build({
  stdin: {
    contents: `
      import { renderToStaticMarkup } from 'react-dom/server';
      import { RevenuePending, RevenueNotices } from './src/features/revenue/RevenueSignals';
      import { ProjectInactivityNotices } from './src/features/projects/ProjectInactivityNotices';
      import assert from 'node:assert/strict';
      import test from 'node:test';

      for (const [Component, title] of [
        [RevenuePending, '计收审核待办'],
        [RevenueNotices, '计收通知'],
        [ProjectInactivityNotices, '项目超时督办'],
      ]) {
        test(title, () => {
          const html = renderToStaticMarkup(<Component />);
          assert.match(html, new RegExp('<h2[^>]*aria-label="' + title + '"'));
          assert.ok(html.includes('aria-label="' + title + '说明"'));
        });
      }
    `,
    loader: 'tsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  jsx: 'automatic',
  loader: { '.css': 'empty', '.svg': 'dataurl' },
});
execFileSync(process.execPath, [], {
  input: result.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
