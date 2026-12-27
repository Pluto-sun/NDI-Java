import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('路由异常重试和认证页结构', async () => {
  const result = await build({
    stdin: {
      contents: `
      import assert from 'node:assert/strict';
      import { RouteErrorBoundary } from './src/app/RouteErrorBoundary';
      import { AuthSplitShell } from './src/shared/ui/AuthSplitShell';
      import { renderToStaticMarkup } from 'react-dom/server';
      import React from 'react';
      const page = <span>模块内容</span>;
      const boundary = new RouteErrorBoundary({ children: page });
      assert.equal(boundary.render(), page);
      boundary.state = RouteErrorBoundary.getDerivedStateFromError(new Error('render failed'));
      const fallback = boundary.render();
      assert.equal(fallback.props.status, 'error');
      assert.equal(fallback.props.title, '页面加载失败');
      boundary.setState = (state) => { boundary.state = state; };
      fallback.props.extra.props.onClick();
      assert.equal(boundary.render(), page);
      const html = renderToStaticMarkup(<AuthSplitShell testId="actor-picker" titleId="entry-title" headline="品牌标题" description="品牌说明"><h2 id="entry-title">选择账号</h2></AuthSplitShell>);
      assert.match(html, /data-testid="actor-picker"/);
      assert.match(html, /aria-labelledby="entry-title"/);
      assert.match(html, /品牌标题/);
      assert.match(html, /选择账号/);
    `,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    packages: 'external',
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log('Route fallback/retry and shared authentication shell checks passed.');
});
